import { beforeEach, test } from "node:test"
import assert from "node:assert/strict"
import { FakeAudio, rust, sleep, until } from "./helpers/app.ts"
import type { Track } from "../src/lib/types.ts"

// The real player over a stand-in for Rust: one deck of the native engine, and
// the embed. `sound()` is the song that can be heard, "" when there is none.

const DURATION = 200
let deck = { id: "", token: 0, playing: false, position: 0 }
let embed = { id: "", playing: false }
/** Songs that cannot be fetched, and songs the embed cannot play either. */
const noFetch = new Set<string>()
const noEmbed = new Set<string>()
/** Songs whose fetching takes until the promise resolves. */
const held = new Map<string, Promise<unknown>>()
/** What the sound was, each time it changed. */
let heard: string[] = []
const sound = () => (deck.playing ? deck.id : embed.playing ? embed.id : "")
const note = () => {
  if (heard[heard.length - 1] !== sound()) heard.push(sound())
}

function report(edges: string[]) {
  note()
  const { token, playing, position } = deck
  const state = { token, position, duration: deck.id ? DURATION : 0, paused: !playing, waiting: false, fading: false, hasSource: !!deck.id, ended: false, level: -1, bufferedAhead: 30, effectiveEnd: null, error: null, edges, underruns: 0, device: "test" }
  setTimeout(() => rust.emit("audio:state", state), 1)
}

rust.on("audio_status", () => ({ available: true, disabled: false, device: "test", rate: 48000, channels: 2, format: null, error: null, opus: true }))
rust.on("media_prepare", async ({ videoId }) => {
  await held.get(videoId)
  if (noFetch.has(videoId)) throw "unavailable"
  return { mime: "audio/mp4", size: 1, loudnessDb: null, durationSec: DURATION, cached: true }
})
rust.on("media_on_disk", ({ videoIds }) => videoIds.map(() => true))
rust.on("audio_load", ({ videoId, autoplay, startAt }) => {
  deck = { id: videoId, token: deck.token + 1, playing: autoplay, position: startAt ?? 0 }
  report(autoplay ? ["loaded", "playing"] : ["loaded"])
  return { token: deck.token, superseded: false, duration: DURATION, paused: !autoplay }
})
const deckPlays = (playing: boolean, edge: string[]) => () => {
  if (!deck.id || deck.playing === playing) return
  deck.playing = playing
  report(edge)
}
rust.on("audio_play", deckPlays(true, ["playing"]))
rust.on("audio_pause", deckPlays(false, ["pause"]))
rust.on("audio_hush", deckPlays(false, []))
rust.on("audio_stop", () => {
  deck = { id: "", token: deck.token, playing: false, position: 0 }
  report([])
})
rust.on("fallback_command", ({ command }) => {
  if (command.kind === "load") embed = { id: command.id, playing: command.autoplay && !noEmbed.has(command.id) }
  else if (command.kind === "stop") embed = { id: "", playing: false }
  else if (command.kind === "pause") embed.playing = false
  else if (command.kind === "play") embed.playing = !!embed.id && !noEmbed.has(embed.id)
  note()
  if (!embed.id) return { state: "idle", position: 0, duration: 0 }
  if (noEmbed.has(embed.id)) return { state: "error", id: embed.id, position: 0, duration: 0, error: "unavailable" }
  return { state: embed.playing ? "playing" : "paused", id: embed.id, position: 0, duration: DURATION }
})

/** The answers of Beatra's server, by path; anything else is an empty 200. */
const server: Record<string, (body: any) => unknown> = {}
rust.on("api_request", ({ path, body }) => {
  const answer = server[path]?.(body)
  return answer === undefined ? { status: 404, data: {} } : { status: 200, data: answer }
})
rust.on("local_track", ({ id }) => ({ id, title: "Mine", artist: null, album: null, albumArtist: null, duration: DURATION, cover: null, trackNo: null, discNo: null, year: null, loudnessDb: null }))

const player = await import("../src/player/player.ts")
const ads = await import("../src/player/ads.ts")
const { playerStore, playTracks, play, next, toggleRadio } = player
const { planStore } = await import("../src/lib/plan.ts")
const { FREE_FOR_ALL } = await import("../src/lib/plan-core.ts")

const song = (n: number): Track => ({ videoId: `song-${n}`.padEnd(11, "_"), trackId: null, songId: null, title: `Song ${n}`, artist: "Band", duration: DURATION, artwork: null })
const id = (n: number) => song(n).videoId!
/** In the catalogue only, and Beatra finds no upload of it. */
const nowhere: Track = { ...song(0), videoId: null, title: "Nowhere" }
const mine: Track = { ...song(0), videoId: null, title: "Mine", localId: "0123456789abcdef0123456789abcdef" }
const reports = () => rust.calls.filter((c) => c.cmd === "plays_report").map((c) => c.args.play)
const at = (n: number) => until(() => sound() === id(n) && playerStore.get().playing, `song ${n} plays`)
/** Was song `n` heard after it had gone quiet? (It may still be sounding as a test starts.) */
const again = (n: number) => heard.slice(heard.indexOf("") + 1).includes(id(n))
const failed = () => until(() => !playerStore.get().loading && !playerStore.get().playing, "the song gave up")

beforeEach(async () => {
  noFetch.clear()
  noEmbed.clear()
  held.clear()
  for (const path in server) delete server[path]
  if (playerStore.get().radio) toggleRadio()
  playerStore.set((s) => ({ ...s, repeat: "off", shuffle: false }))
  planStore.set(FREE_FOR_ALL)
  ads.stopAd()
  // From a song that plays, whatever the test before left behind.
  playTracks([song(9)], 0)
  await at(9)
  await sleep(20)
  heard = []
  rust.calls.length = 0
})

// ── A song that cannot be played ────────────────────────────────────────────

test("a song that fails every way: Play tries it again", async () => {
  noFetch.add(id(1))
  noEmbed.add(id(1))
  playTracks([song(1)], 0)
  await failed()
  assert.equal(sound(), "")
  noFetch.clear()
  noEmbed.clear()
  await play()
  await at(1)
  assert.ok(!again(9), "the song before is not heard again")
})

test("a song nobody has: Play tries it again, not the song before", async () => {
  playTracks([nowhere], 0)
  await failed()
  await play()
  await failed()
  await sleep(30)
  assert.equal(sound(), "")
  assert.ok(!again(9), "the song before is not heard again")
  server["/api/web-player/resolve"] = () => ({ videoId: id(2) })
  await play()
  await at(2)
})

test("a song that fails is passed over for the next one", async () => {
  noFetch.add(id(1))
  noEmbed.add(id(1))
  playTracks([song(1), song(2)], 0)
  await until(() => sound() === id(2), "the next song")
  assert.equal(playerStore.get().index, 1)
})

test("a song whose sound breaks off and that the embed cannot carry on: Play starts it again", async () => {
  playerStore.set((s) => ({ ...s, repeat: "one" }))
  playTracks([song(1)], 0)
  await at(1)
  await sleep(20)
  noEmbed.add(id(1))
  report(["error"])
  await until(() => sound() === "", "it stops")
  await failed()
  await sleep(30)
  await play()
  await at(1)
})

test("one of the listener's own files breaks off, on repeat: Play starts it again", async () => {
  playerStore.set((s) => ({ ...s, repeat: "one" }))
  playTracks([mine], 0)
  await until(() => sound().startsWith("local:") && playerStore.get().playing, "the file")
  await sleep(20)
  rust.calls.length = 0
  // The engine keeps a song that failed, and does not play it again.
  report(["error"])
  await until(() => sound() === "" && !playerStore.get().playing, "it stops")
  await sleep(30)
  await play()
  await until(() => sound().startsWith("local:") && playerStore.get().playing, "the file again")
})

test("paused while it starts: the song stays on the deck, and Play goes on with it", async () => {
  playTracks([song(1)], 0)
  await at(1)
  player.pause()
  await until(() => !playerStore.get().playing, "paused")
  rust.calls.length = 0
  await play()
  await at(1)
  assert.equal(rust.calls.filter((c) => c.cmd === "audio_load").length, 0, "not loaded again")
})

// ── Ads ─────────────────────────────────────────────────────────────────────

/** Has the server ask for an ad now; returns the recording's element once it plays. */
async function adStarts(): Promise<FakeAudio> {
  planStore.set({ ...FREE_FOR_ALL, monetized: true, ads: { intervalMinutes: 30, firstPlay: false } })
  server["/api/desktop/v1/ad/next"] = () => ({ ad: { audioUrl: "https://beatra.app/api/desktop/v1/ad/audio/1", nonce: "nonce-0001", durationSec: 20 } })
  server["/api/desktop/v1/ad/complete"] = () => ({ ok: true })
  void ads.adRequired()
  await until(ads.adPlaying, "the ad")
  await sleep(20)
  return FakeAudio.made[FakeAudio.made.length - 1]
}

test("an ad over a song: the song goes on after it", async () => {
  const ad = await adStarts()
  assert.equal(sound(), "")
  ad.finish()
  await at(9)
  assert.equal(ads.adPlaying(), false)
})

test("another song picked during an ad: the one before does not start again", async () => {
  const ad = await adStarts()
  playTracks([song(1)], 0)
  await sleep(50)
  assert.equal(sound(), "")
  heard = []
  ad.finish()
  await at(1)
  assert.deepEqual(heard, [id(1)])
})

test("an ad the server asks for while a song is being prepared: the song waits for it", async () => {
  let ready!: (p: unknown) => void
  const prepare = new Promise((r) => (ready = r))
  held.set(id(1), prepare)
  playTracks([song(1)], 0)
  await sleep(20)
  const ad = await adStarts()
  heard = []
  ready(null)
  await sleep(50)
  assert.equal(sound(), "", "nothing plays over the ad")
  ad.finish()
  await at(1)
  assert.deepEqual(heard, [id(1)])
})

test("one of the listener's own files waits for the ad, and asks for none", async () => {
  const ad = await adStarts()
  heard = []
  playTracks([mine], 0)
  await sleep(50)
  assert.equal(sound(), "", "nothing plays over the ad")
  ad.finish()
  await until(() => sound() === `local:${mine.localId}`, "the file")
  assert.deepEqual(heard, [`local:${mine.localId}`])
  rust.calls.length = 0
  playTracks([mine], 0)
  await sleep(50)
  assert.equal(rust.calls.filter((c) => c.args?.path?.includes("/ad/")).length, 0)
})

// ── Next ────────────────────────────────────────────────────────────────────

/** `sec` seconds of listening to the song on the deck. */
async function listened(sec: number) {
  for (const end = Date.now() + sec * 1000; Date.now() < end; await sleep(100)) report([])
}

test("Next with nothing after the last song: it goes on playing and is not reported as skipped", async () => {
  await listened(1.2)
  await next()
  await sleep(20)
  assert.equal(sound(), id(9))
  assert.deepEqual(reports(), [])
  // Its listening still counts, once it really ends.
  playTracks([song(1)], 0)
  await at(1)
  assert.deepEqual(reports().map((r) => [r.videoId, r.skipped]), [[id(9), true]])
  assert.ok(reports()[0].listenSec >= 1)
})

test("Next on to another song reports the one before as skipped, once", async () => {
  playTracks([song(1), song(2)], 0)
  await at(1)
  await listened(1.2)
  rust.calls.length = 0
  await next()
  await at(2)
  assert.deepEqual(reports().map((r) => [r.videoId, r.skipped]), [[id(1), true]])
})
