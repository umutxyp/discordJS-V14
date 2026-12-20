import { test } from "node:test"
import assert from "node:assert/strict"
import { HANDOFF_MAX, handoffPayload, handoffReason, handoffSelection, listenAlongPlan, parseHandoff, parseSession } from "../src/lib/discord-core.ts"
import type { Track } from "../src/lib/types.ts"

const song = (n: number, extra: Partial<Track> = {}): Track => ({
  videoId: `vid${String(n).padStart(8, "0")}`,
  trackId: null,
  songId: null,
  title: `Song ${n}`,
  artist: `Artist ${n}`,
  duration: 200,
  artwork: null,
  ...extra,
})

test("handoff: the song playing and what comes after it; songs before it stay", () => {
  const queue = [song(1), song(2), song(3), song(4)]
  const { tracks, local } = handoffSelection(queue, 1, true)
  assert.deepEqual(tracks.map((t) => t.title), ["Song 2", "Song 3", "Song 4"])
  assert.equal(local, 0)
})

test("handoff: one picked song goes alone", () => {
  const { tracks } = handoffSelection([song(1), song(2)], 1, false)
  assert.deepEqual(tracks.map((t) => t.title), ["Song 2"])
})

test("handoff: the listener's own files never leave the device, and are counted", () => {
  const queue = [song(1, { localId: "abc", videoId: null }), song(2), song(3, { localId: "def", videoId: null })]
  const { tracks, local } = handoffSelection(queue, 0, true)
  assert.deepEqual(tracks.map((t) => t.title), ["Song 2"])
  assert.equal(local, 2)
  const alone = handoffSelection(queue, 0, false)
  assert.equal(alone.tracks.length, 0)
  assert.equal(alone.local, 1)
})

test("handoff: nothing playing means nothing to send", () => {
  assert.equal(handoffSelection([song(1)], -1, true).tracks.length, 0)
  assert.equal(handoffSelection([], 0, true).tracks.length, 0)
})

test("handoff: at most HANDOFF_MAX songs", () => {
  const queue = Array.from({ length: 80 }, (_, i) => song(i))
  assert.equal(handoffSelection(queue, 0, true).tracks.length, HANDOFF_MAX)
  assert.equal(handoffPayload(queue).length, HANDOFF_MAX)
})

test("payload: only songs with a real video id, fields bounded", () => {
  const out = handoffPayload([
    song(1),
    song(2, { videoId: null }),
    song(3, { videoId: "bad id" }),
    song(4, { title: "   " }),
    song(5, { title: "x".repeat(300), artist: "  ", duration: Number.NaN }),
  ])
  assert.deepEqual(
    out.map((t) => t.videoId),
    ["vid00000001", "vid00000005"],
  )
  assert.equal(out[1].title.length, 200)
  assert.equal(out[1].artist, null)
  assert.equal(out[1].duration, 0)
  assert.deepEqual(Object.keys(out[0]).sort(), ["artist", "duration", "title", "videoId"])
})

test("parseHandoff: success, with counts kept in range", () => {
  const r = parseHandoff({ ok: true, guildName: "My\nServer", channelName: "General", mode: "next", added: 3, skipped: 999 })
  assert.deepEqual(r, { ok: true, server: "My Server", channel: "General", mode: "next", added: 3, skipped: 0 })
  const started = parseHandoff({ ok: true, guildName: "S", channelName: "C", mode: "weird" })
  assert.equal(started.ok && started.mode, "started")
})

test("parseHandoff: a refusal keeps its code and the bot's sentence; only Discord invite links", () => {
  const r = parseHandoff({ ok: false, code: "not_in_voice", inviteUrl: "https://discord.com/oauth2/authorize?client_id=1&scope=bot" })
  assert.deepEqual(r, { ok: false, code: "not_in_voice", message: null, inviteUrl: "https://discord.com/oauth2/authorize?client_id=1&scope=bot" })
  const evil = parseHandoff({ ok: false, code: "not_in_voice", inviteUrl: "https://evil.example/oauth2/authorize?" })
  assert.equal(!evil.ok && evil.inviteUrl, null)
  const odd = parseHandoff({ ok: false, code: "DROP TABLE", message: "  Ask a DJ.  " })
  assert.deepEqual(odd, { ok: false, code: "failed", message: "Ask a DJ.", inviteUrl: null })
  assert.deepEqual(parseHandoff(null), { ok: false, code: "failed", message: null, inviteUrl: null })
})

test("handoffReason: the app's own words where it has better ones, else the bot's", () => {
  assert.equal(handoffReason("not_in_voice"), "notInVoice")
  assert.equal(handoffReason("no_text_channel"), "noTextChannel")
  assert.equal(handoffReason("bot_unavailable"), "unavailable")
  assert.equal(handoffReason("timeout"), "slow")
  assert.equal(handoffReason("dj_required"), "bot")
  assert.equal(handoffReason("different_channel"), "bot")
})

const normalize = (raw: any): Track | null => (raw && typeof raw.title === "string" ? song(0, { title: raw.title, duration: raw.duration ?? 0 }) : null)

test("parseSession: nothing playing where the listener is", () => {
  assert.equal(parseSession({ session: null }, normalize), null)
  assert.equal(parseSession({}, normalize), null)
  assert.equal(parseSession({ session: { current: null } }, normalize), null)
})

test("parseSession: position bounded by the song, up next kept in order", () => {
  const s = parseSession(
    { session: { guildName: "Srv", channelName: "Lounge", current: { title: "Now", duration: 180 }, position: 9999, isPlaying: false, upNext: [{ title: "A" }, null, { title: "B" }] } },
    normalize,
  )
  assert.ok(s)
  assert.equal(s.position, 180)
  assert.equal(s.playing, false)
  assert.deepEqual(s.upNext.map((t) => t.title), ["A", "B"])
  assert.equal(s.server, "Srv")
  assert.equal(s.channel, "Lounge")
})

test("listen along: the bot's song where it is (a little ahead), then what it plays next", () => {
  const current = song(1, { duration: 240 })
  const upNext = [song(2), song(3)]
  assert.deepEqual(listenAlongPlan({ current, upNext, position: 60 }), { tracks: [current, ...upNext], start: 62 })
  // Only just begun: from the top.
  assert.equal(listenAlongPlan({ current, upNext, position: 3 }).start, 0)
  // About to end: start with the next one.
  assert.deepEqual(listenAlongPlan({ current, upNext, position: 235 }), { tracks: upNext, start: 0 })
  // About to end and nothing after it: the song from the top.
  assert.deepEqual(listenAlongPlan({ current, upNext: [], position: 235 }), { tracks: [current], start: 0 })
  // Unknown length: where the bot is.
  assert.equal(listenAlongPlan({ current: song(4, { duration: 0 }), upNext: [], position: 100 }).start, 102)
})
