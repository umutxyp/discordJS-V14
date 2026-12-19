import { listen } from "@tauri-apps/api/event"
import { createStore } from "../lib/store"
import { ipc, mediaUrl, errorCode } from "../lib/ipc"
import { api, ApiError } from "../lib/api"
import { trackKey, shuffle as shuffled } from "../lib/format"
import { authStore, settingsStore, toast, updateSettings } from "../lib/app"
import { t } from "../lib/i18n"
import type { Prepared, RepeatMode, Track } from "../lib/types"
import { normalizeGainDb } from "./engine"
import type { EngineEvent } from "./output"
import { HybridEngine } from "./native"
import { RemoteDeck } from "./remote"
import { analyzeCapture, featuresOf } from "../analysis/features"
import { adPlaying, adStore, playAdIfDue, stopAd, toggleAd } from "./ads"
import { planStore } from "../lib/plan"
import { EQ_PRESETS } from "./dsp"
import { devlog } from "../lib/devlog"

/**
 * The player: queue, transport, radio, and everything that reports what's
 * playing (OS media controls, notifications, the mini player, play history).
 */

export interface PlayerState {
  queue: Track[]
  index: number
  playing: boolean
  /** Waiting for the first bytes of a song. */
  loading: boolean
  /** The listener is waiting for sound: a song they asked for is loading, or the song waits on its download. */
  waiting: boolean
  position: number
  duration: number
  shuffle: boolean
  repeat: RepeatMode
  /** Keep the music going with recommendations when the queue runs out. */
  radio: boolean
  volume: number
  muted: boolean
  /** Download progress of the current song (0..1), 1 once it's on disk. */
  downloaded: number
  liked: Record<string, boolean>
}

export const playerStore = createStore<PlayerState>({
  queue: [],
  index: -1,
  playing: false,
  loading: false,
  waiting: false,
  position: 0,
  duration: 0,
  shuffle: false,
  repeat: "off",
  radio: true,
  volume: 0.8,
  muted: false,
  downloaded: 0,
  liked: {},
})

/** Position updates are frequent; they live in their own store so lists don't re-render. */
export const timeStore = createStore({ position: 0, duration: 0 })

/** The native engine when the system's audio output works, else the web view's (see native.ts). */
const engine = new HybridEngine()
engine.onCapture((msg) => {
  if (msg.id === capturing) capturing = null
  analyzeCapture(msg)
})
const remote = new RemoteDeck()
/** The song is playing in the last-resort embed (see remote.ts), not the engine. */
let usingRemote = false
/** Whichever of the two is playing the current song. */
const out = () => (usingRemote ? remote : engine)
const sessionId = crypto.randomUUID()
/** The codec to fetch: AAC for the native engine, else what the web view plays best. */
const prefer = () => engine.codec()
void engine.ready.then(() => devlog.info(
  "player: codec",
  prefer(),
  "· webm/opus:",
  document.createElement("audio").canPlayType('audio/webm; codecs="opus"') || "no",
  "· mp4/aac:",
  document.createElement("audio").canPlayType('audio/mp4; codecs="mp4a.40.2"') || "no",
))

let loadToken = 0
/**
 * The load (its token) that has not put its song on the deck yet. Until then
 * the deck still plays the song before, and what it reports is not about the
 * current song: not for the clock, the queue or the guards.
 */
let switching = 0
/** Whether the song being loaded is to start playing (pause may be pressed while it loads). */
let wantPlay = true
/** Where the song being loaded is to start, when the listener moved the slider meanwhile. */
let seekOnLoad: number | null = null
let failures = 0
let refill: Promise<void> | null = null
/** videoIds played this session — the radio shouldn't repeat them. */
const played = new Set<string>()
/** Listening accounting for the song on the deck, reported when it changes. */
let listen_ = { track: null as Track | null, seconds: 0, lastTick: 0 }
let crossfadeArmed = false
let prefetchedFor = ""
let unshuffled: Track[] | null = null
/** Which song the analysis is listening to, if any. */
let capturing: string | null = null

const set = (patch: Partial<PlayerState>) => playerStore.set((s) => ({ ...s, ...patch }))
/** The same song, even after its video id was looked up (which gives the queue a new object). */
function sameTrack(a: Track | null | undefined, b: Track | null | undefined): boolean {
  if (!a || !b) return false
  if (a === b) return true
  if (a.videoId && b.videoId) return a.videoId === b.videoId
  if (a.trackId && b.trackId) return a.trackId === b.trackId
  return a.title === b.title && (a.artist ?? "") === (b.artist ?? "")
}
export const currentTrack = () => {
  const { queue, index } = playerStore.get()
  return index >= 0 ? queue[index] ?? null : null
}

// ── Loading a song ─────────────────────────────────────────────────────────

async function ensureVideoId(track: Track): Promise<string | null> {
  if (track.videoId) return track.videoId
  if (!track.artist) return null
  const id = await api.resolve(track).catch(() => null)
  if (id) {
    // Remember it in the queue, so a replay or "previous" doesn't resolve again.
    playerStore.set((s) => ({ ...s, queue: s.queue.map((q) => (q === track ? { ...q, videoId: id } : q)) }))
    track.videoId = id
  }
  return id
}

// ── Warming ─────────────────────────────────────────────────────────────────
// When the pointer rests on a song for a moment, its stream is looked up in the
// background (a few KB, no download). Clicking it then skips the slowest step.

const warmed = new Set<string>()
let warmTimer = 0

export function warm(track: Track) {
  window.clearTimeout(warmTimer)
  warmTimer = window.setTimeout(() => {
    const key = trackKey(track)
    if (warmed.has(key)) return
    if (warmed.size > 300) warmed.clear()
    warmed.add(key)
    void ensureVideoId(track).then((id) => {
      if (id) void ipc.resolveStream(id, prefer()).catch(() => warmed.delete(key))
    })
  }, 180)
}

export function cancelWarm() {
  window.clearTimeout(warmTimer)
}

async function loadIndex(index: number, opts: { autoplay?: boolean; fade?: boolean } = {}) {
  const { queue } = playerStore.get()
  const track = queue[index]
  if (!track) return
  reportListen(false)
  if (capturing) {
    engine.stopCapture()
    capturing = null
  }
  const token = ++loadToken
  switching = token
  wantPlay = opts.autoplay ?? true
  seekOnLoad = null
  // A song the listener asked for: the one playing goes quiet now, not once the
  // new one is ready. A crossfade keeps it: it fades out under the new song.
  if (!opts.fade) out().hush()
  // The song the app was closed on starts again where it was left.
  const startAt = resumeAt && sameTrack(resumeAt.track, track) ? resumeAt.position : 0
  resumeAt = null
  set({ index, loading: true, waiting: !opts.fade, position: startAt, duration: track.duration, downloaded: 0 })
  timeStore.set({ position: startAt, duration: track.duration })
  announce(track)
  devlog.info("load", track.videoId ?? "(no video id yet)", JSON.stringify(track.title))
  let stage = "prepare"

  try {
    // An ad, when one is due, plays while the song is being prepared.
    loadingBehindAd = true
    const ad = playAdIfDue(track.videoId)
    const videoId = await ensureVideoId(track)
    if (token !== loadToken) return
    if (!videoId) devlog.warn("load: no video id found for", JSON.stringify(track.title))
    if (!videoId) throw new Error("unavailable")
    if (keptCurrent !== videoId) {
      keptFading = opts.fade ? keptCurrent : null
      keptCurrent = videoId
    }
    keepDownloads()
    const prepared = await prepareNative(videoId)
    devlog.info("load", videoId, prepared ? `native, ${prepared.cached ? "cached" : "downloading"}, ${prepared.mime}, ${prepared.size} bytes` : "native failed → embed fallback")
    await ad
    loadingBehindAd = false
    if (token !== loadToken) return
    played.add(videoId)
    listen_ = { track, seconds: 0, lastTick: 0 }
    // From here on the deck holds this song: its reports count again.
    const at = seekOnLoad ?? startAt
    const autoplay = wantPlay
    seekOnLoad = null
    switching = 0
    crossfadeArmed = false
    if (prepared) {
      const settings = settingsStore.get()
      currentLoudness = prepared.loudnessDb
      const gainDb = settings?.normalize ? normalizeGainDb(prepared.loudnessDb) : 0
      const fadeSec = opts.fade && autoplay && settings && !usingRemote ? crossfadeSec() : 0
      if (!prepared.cached && !downloads.has(videoId)) downloads.set(videoId, { frac: 0, at: performance.now() })
      set({ downloaded: prepared.cached ? 1 : (downloads.get(videoId)?.frac ?? 0) })
      if (prepared.durationSec && !track.duration) set({ duration: prepared.durationSec })
      if (usingRemote) {
        remote.stop()
        usingRemote = false
      }
      broken = ""
      // YouTube's own length of this very file: macOS misreads some files' headers.
      // (Not the catalog's song length: a video can run longer than the song.)
      stage = "engine"
      await engine.load(mediaUrl(videoId), { gainDb, fadeSec, autoplay, startAt: at, durationSec: prepared.durationSec, videoId })
    } else {
      // The last resort: YouTube's own player, so the song plays all the same.
      engine.stop()
      usingRemote = true
      set({ downloaded: 0 })
      stage = "embed"
      await remote.load(videoId, { autoplay, startAt: at })
    }
    if (token !== loadToken) return
    failures = 0
    set({ loading: false, waiting: false, playing: autoplay && !out().paused })
    void maybeRefill()
  } catch (err) {
    loadingBehindAd = false
    if (token !== loadToken) return
    const code = errorCode(err)
    const name = err instanceof Error ? err.name : ""
    devlog.error("load failed:", track.videoId ?? "-", "stage", stage, "code", code, "· engine", engine.errorDetail, usingRemote ? "· embed" : `· ${engine.kind}`)
    if (import.meta.env.DEV) console.error("[player]", track.title, code)
    // A play() rejected by the web view (no user gesture yet), or cut short by
    // pause pressed while the song was starting, is not a broken song.
    if (name === "NotAllowedError" || name === "AbortError" || code.includes("NotAllowedError")) {
      set({ loading: false, waiting: false, playing: false })
      return
    }
    failures++
    set({ loading: false, waiting: false, playing: false })
    toast(code === "not_signed_in" ? t().somethingWrong : t().unavailable)
    if (failures < 3 && index < playerStore.get().queue.length - 1) {
      setTimeout(() => token === loadToken && void loadIndex(index + 1), 1200)
    }
  } finally {
    if (switching === token) switching = 0
  }
}

// ── The last resort ─────────────────────────────────────────────────────────
// A song the app cannot fetch itself (this network is being refused, say)
// plays in YouTube's embedded player instead. After a failure, songs go
// straight there for a while, and each is still tried the normal way in the
// background: the first that works brings the normal way back for the next.

/** How long a song may take to start the normal way before the embed takes over. */
const NATIVE_WAIT_MS = 12_000
const NATIVE_RETRY_MS = 5 * 60_000
let nativeDownUntil = 0
/** A song whose download broke off: when its buffer runs out, the embed carries on. */
let broken = ""
let rescuing = false

/**
 * The downloads still wanted: this song, the next one once it is fetched
 * ahead, and during a crossfade the song fading out. The app stops the rest
 * (songs skipped past), so they do not use the line for nothing.
 */
let keptFading: string | null = null
let keptCurrent: string | null = null
function keepDownloads(next?: string | null) {
  const ids = [...new Set([keptFading, keptCurrent, next].filter((id): id is string => !!id))]
  void ipc.mediaKeep(ids).catch(() => undefined)
}

/** Prepares under way, so the look-ahead and the crossfade of the same song share one. */
const preparing = new Map<string, Promise<Prepared>>()

function prepareOnce(videoId: string): Promise<Prepared> {
  const running = preparing.get(videoId)
  if (running) return running
  // The engine is chosen first: the codec to fetch depends on it.
  const p = engine.ready.then(() => ipc.mediaPrepare(videoId, prefer()))
  preparing.set(videoId, p)
  const done = () => {
    if (preparing.get(videoId) === p) preparing.delete(videoId)
  }
  p.then(done, done)
  return p
}

async function prepareNative(videoId: string): Promise<Prepared | null> {
  const attempt = prepareOnce(videoId)
  attempt.then(() => (nativeDownUntil = 0), () => undefined)
  if (Date.now() < nativeDownUntil) devlog.info("prepare", videoId, "skipped: native playback failed recently, embed for now")
  if (Date.now() < nativeDownUntil) return null
  let timer = 0
  const timeout = new Promise<null>((resolve) => (timer = window.setTimeout(() => resolve(null), NATIVE_WAIT_MS)))
  const prepared = await Promise.race([attempt.catch((e) => {
    devlog.warn("prepare", videoId, "failed:", errorCode(e))
    if (import.meta.env.DEV) console.warn("[player] normal playback failed:", errorCode(e))
    return null
  }), timeout])
  clearTimeout(timer)
  if (!prepared) devlog.warn("prepare", videoId, `no usable answer within ${NATIVE_WAIT_MS / 1000} s; embed for the next ${NATIVE_RETRY_MS / 60_000} min`)
  if (!prepared) nativeDownUntil = Date.now() + NATIVE_RETRY_MS
  return prepared
}

/**
 * The current song broke off in the engine: carry on in the embed from the
 * same spot. `networkDown` (its download failed): the next songs go to the
 * embed too for a while. A song that only got stuck says nothing about them.
 */
async function rescue(networkDown: boolean) {
  const track = currentTrack()
  const id = track?.videoId
  if (!id || usingRemote || rescuing) return
  rescuing = true
  if (networkDown) nativeDownUntil = Date.now() + NATIVE_RETRY_MS
  const token = loadToken
  const at = engine.position
  const autoplay = !engine.paused || playerStore.get().playing
  devlog.warn("rescue", id, "at", at.toFixed(1), "s: the embed carries on · engine", engine.errorDetail)
  try {
    engine.stop()
    usingRemote = true
    broken = ""
    set({ loading: true, waiting: true, downloaded: 0 })
    await remote.load(id, { startAt: at, autoplay })
    if (token === loadToken) set({ loading: false, waiting: false, playing: autoplay })
  } catch {
    devlog.error("rescue", id, "failed: the embed could not play it either")
    if (token !== loadToken) return
    set({ loading: false, waiting: false, playing: false })
    toast(t().unavailable)
    void advance(true)
  } finally {
    rescuing = false
  }
}

function announce(track: Track) {
  const { playing } = playerStore.get()
  void ipc.notifyTrack(track.title, track.artist).catch(() => {})
  pushControls(playing)
  broadcast(true)
}

// ── Reporting ──────────────────────────────────────────────────────────────

function reportListen(finished: boolean) {
  const { track, seconds } = listen_
  listen_ = { track: null, seconds: 0, lastTick: 0 }
  if (!track?.videoId || seconds < 1) return
  void api.trackPlayed(track, seconds, !finished, out().position, sessionId).catch(() => {})
}

let lastControls = ""
function pushControls(playing: boolean) {
  const track = currentTrack()
  const payload = {
    key: track ? trackKey(track) : "",
    title: track?.title ?? "",
    artist: track?.artist ?? null,
    artwork: track?.artwork ?? null,
    duration: playerStore.get().duration || track?.duration || 0,
    position: out().position,
    playing,
    stopped: !track,
  }
  const sig = JSON.stringify({ ...payload, position: Math.round(payload.position / 5) })
  if (sig === lastControls) return
  lastControls = sig
  void ipc.controlsUpdate(payload).catch(() => {})
}

let lastBroadcast = 0
function broadcast(force = false) {
  const now = performance.now()
  if (!force && now - lastBroadcast < 900) return
  lastBroadcast = now
  const s = playerStore.get()
  const track = currentTrack()
  void ipc
    .playerBroadcast({
      track,
      playing: s.playing,
      loading: s.loading,
      position: out().position,
      duration: s.duration,
      liked: track?.videoId ? !!s.liked[track.videoId] : false,
    })
    .catch(() => {})
}

// ── Engine events ──────────────────────────────────────────────────────────

engine.on((type) => {
  if (!usingRemote) onOutput(type)
})
remote.on((type) => {
  if (usingRemote) onOutput(type)
})

function onOutput(type: EngineEvent) {
  // The song before, still on the deck while the next one loads.
  if (switching) return
  const o = out()
  switch (type) {
    case "time": {
      const position = o.position
      const duration = o.duration || playerStore.get().duration
      timeStore.set({ position, duration })
      if (broken && broken === currentTrack()?.videoId && !usingRemote && engine.bufferedAhead < 3) void rescue(true)
      if (!o.paused) {
        const now = performance.now()
        if (listen_.lastTick) listen_.seconds += Math.min(2, (now - listen_.lastTick) / 1000)
        listen_.lastTick = now
      }
      broadcast()
      watchEnding(position, duration)
      maybeAnalyze(position, duration)
      break
    }
    case "playing":
      listen_.lastTick = performance.now()
      set({ playing: true, loading: false, waiting: false })
      pushControls(true)
      broadcast(true)
      break
    case "pause":
      listen_.lastTick = 0
      set({ playing: false, waiting: false })
      pushControls(false)
      broadcast(true)
      break
    case "waiting":
      listen_.lastTick = 0
      if (!playerStore.get().loading) set({ waiting: true })
      if (broken && broken === currentTrack()?.videoId && !usingRemote) void rescue(true)
      break
    case "loaded":
      if (o.duration) set({ duration: o.duration })
      break
    case "ended":
      reportListen(true)
      void advance(true)
      break
    case "error":
      devlog.error("playback error", currentTrack()?.videoId ?? "-", usingRemote ? "(embed)" : engine.errorDetail, playerStore.get().loading ? "while loading" : "mid-song")
      if (import.meta.env.DEV) console.error("[player] playback error", usingRemote ? "(embed)" : engine.errorDetail)
      if (playerStore.get().loading) return
      // The engine failed mid-song: the embed carries on from the same spot.
      if (!usingRemote && currentTrack()?.videoId) {
        void rescue(false)
        return
      }
      toast(t().unavailable)
      void advance(true)
      break
  }
}

/**
 * Tempo/key: listen to 30 s from the 20 s mark (past most intros), once per
 * song that hasn't been measured on this computer.
 */
function maybeAnalyze(position: number, duration: number) {
  const id = currentTrack()?.videoId
  if (!id || usingRemote || capturing || engine.paused || position < 20 || (duration && duration < 60)) return
  if (featuresOf(id) || analyzed.has(id)) return
  analyzed.add(id)
  if (engine.startCapture(id, 30)) capturing = id
}
const analyzed = new Set<string>()

/** Near the end: download the next song, and start the crossfade on time. */
function watchEnding(position: number, duration: number) {
  if (!duration) return
  const remaining = duration - position
  const next = upcomingIndex()
  const nextTrack = next != null ? playerStore.get().queue[next] : null
  if (nextTrack && remaining < 40) {
    const key = trackKey(nextTrack)
    if (prefetchedFor !== key) {
      prefetchedFor = key
      void ensureVideoId(nextTrack).then((id) => {
        if (!id) return
        keepDownloads(id)
        void prepareOnce(id).then(() => (nativeDownUntil = 0), () => {})
      })
    }
  }
  const fade = crossfadeSec()
  if (fade > 0 && !usingRemote && Date.now() >= nativeDownUntil && nextTrack && !crossfadeArmed && remaining <= fade && remaining > 0.5 && playerStore.get().repeat !== "one") {
    crossfadeArmed = true
    reportListen(true)
    void loadIndex(next!, { fade: true })
  }
}

/**
 * How far each song's download is (0..1) and when it last moved. A song that
 * stands still while its download is still coming in is waiting for it (a seek
 * past the downloaded part, say), not stuck.
 */
const downloads = new Map<string, { frac: number; at: number }>()
/** Download progress older than this: the download is not moving. */
const PROGRESS_FRESH_MS = 10_000

listen<{ videoId: string; downloaded: number; total: number }>("media:progress", ({ payload }) => {
  if (!payload.total) return
  const frac = Math.min(1, payload.downloaded / payload.total)
  if (frac >= 1) downloads.delete(payload.videoId)
  else {
    if (downloads.size > 20) downloads.clear()
    downloads.set(payload.videoId, { frac, at: performance.now() })
  }
  if (payload.videoId === currentTrack()?.videoId) set({ downloaded: frac })
})

/** The playhead is at (or past) the end of what is downloaded, and the download is still moving. */
function waitingOnDownload(): boolean {
  const id = currentTrack()?.videoId
  const d = id ? downloads.get(id) : undefined
  if (!d || performance.now() - d.at > PROGRESS_FRESH_MS) return false
  const duration = engine.duration
  return duration > 0 && engine.position / duration >= d.frac - 0.03
}

// A song that is playing but stands still (the web view stopped asking for
// bytes, say) is nudged, then loaded again, then carried on in the embed: the
// listener never sits in silence.
const STALL_NUDGE_MS = 2000
const STALL_REVIVE_MS = 5000
const STALL_RESCUE_MS = 11_000
let stall = { at: -1, since: 0, step: 0 }
// The other way a song can fail: the clock runs on but no sound comes out (the
// macOS player lost its place in the file). Unbroken digital silence in the
// middle of a song is loaded again from the same spot, at most twice a song.
const SILENCE_MS = 3000
const SILENT_PEAK = 1e-5
let silence = { since: 0, revived: 0, track: "" }
window.setInterval(() => {
  const { loading, waiting } = playerStore.get()
  if (usingRemote || rescuing || loading || switching || engine.paused || !currentTrack()) {
    stall = { at: -1, since: 0, step: 0 }
    silence.since = 0
    return
  }
  const now = performance.now()
  const at = engine.position
  const key = trackKey(currentTrack()!)
  if (silence.track !== key) silence = { since: 0, revived: 0, track: key }
  const moved = Math.abs(at - stall.at) > 0.05
  if (moved && waiting) set({ waiting: false })
  // Waiting for its download, which is still coming in: show it, and leave it be.
  if (waitingOnDownload()) {
    if (!moved && stall.at >= 0 && !waiting) set({ waiting: true })
    stall = { at, since: now, step: 0 }
    silence.since = 0
    return
  }
  const level = engine.level
  const body = at > 1 && engine.duration - at > 4
  if (level >= 0 && level < SILENT_PEAK && body && !engine.fading) {
    if (!silence.since) silence.since = now
    else if (now - silence.since >= SILENCE_MS && silence.revived < 2) {
      silence = { since: 0, revived: silence.revived + 1, track: key }
      devlog.warn("silence guard:", key, "silent at", at.toFixed(1), "s, reloading (revive", silence.revived, "of 2)")
      if (import.meta.env.DEV) console.warn("[player] silent at", at.toFixed(1), "- reloading")
      engine.revive()
    }
  } else {
    silence.since = 0
  }
  if (moved) {
    stall = { at, since: now, step: 0 }
    return
  }
  const still = now - stall.since
  if (still >= 1000 && !waiting) set({ waiting: true })
  if (stall.step === 0 && still >= STALL_NUDGE_MS) {
    stall.step = 1
    devlog.warn("stall:", key, "stalled at", at.toFixed(1), "s, nudging")
    if (import.meta.env.DEV) console.warn("[player] stalled at", at.toFixed(1), "- nudging")
    engine.nudge()
  } else if (stall.step === 1 && still >= STALL_REVIVE_MS) {
    stall.step = 2
    devlog.warn("stall:", key, "still stalled, reloading")
    if (import.meta.env.DEV) console.warn("[player] still stalled - reloading")
    engine.revive()
  } else if (stall.step === 2 && still >= STALL_RESCUE_MS) {
    stall.step = 3
    devlog.warn("stall:", key, "still stalled, the embed carries on")
    if (import.meta.env.DEV) console.warn("[player] still stalled - the embed carries on")
    void rescue(false)
  }
}, 1000)

listen<{ videoId: string }>("media:error", ({ payload }) => {
  if (payload.videoId !== currentTrack()?.videoId || usingRemote) return
  // The download broke off: play what is here, then let the embed carry on.
  broken = payload.videoId
  nativeDownUntil = Date.now() + NATIVE_RETRY_MS
  if (engine.bufferedAhead < 3 && !playerStore.get().loading) void rescue(true)
})

listen<{ action: string; value: number | null }>("controls:action", ({ payload }) => {
  const { action, value } = payload
  if (action === "toggle") toggle()
  else if (action === "play") void play()
  else if (action === "pause") pause()
  else if (action === "next") void next()
  else if (action === "previous") void previous()
  else if (action === "seek" && typeof value === "number") seek(value)
  else if (action === "seekBy" && typeof value === "number") seek(Math.max(0, timeStore.get().position + value))
  else if (action === "like") void like()
  else if (action === "sync") broadcast(true)
})

// Signing out (or another account signing in) ends the music and forgets the
// queue and the hearts: they belong to the account that was signed in.
let account: string | null = null
authStore.subscribe(() => {
  const a = authStore.get()
  if (!a.ready) return
  const id = a.signedIn ? (a.user?.id ?? account) : ""
  if (id === null) return
  // Only a real sign-out or a switch of accounts forgets the saved session (a
  // start that first reports "signed out" and then the account keeps it).
  if (account !== null && id !== account) stopEverything(account !== "")
  account = id
  if (!restored && id) restoreSession(id)
})

function stopEverything(forget = true) {
  ++loadToken
  switching = 0
  keptFading = keptCurrent = null
  keepDownloads()
  cancelWarm()
  engine.stop()
  remote.stop()
  usingRemote = false
  stopAd()
  resumeAt = null
  if (forget) forgetSession()
  playerStore.set({ ...playerStore.get(), queue: [], index: -1, playing: false, loading: false, waiting: false, position: 0, duration: 0, downloaded: 0, liked: {} })
  timeStore.set({ position: 0, duration: 0 })
  pushControls(false)
  broadcast(true)
}

// ── Picking up where the listener left off ──────────────────────────────────
// The queue (with what was already played), the song on the deck, how far into
// it, and shuffle/repeat/radio are kept on this computer for the signed-in
// account, so closing Beatra and opening it again continues from there. Nothing
// starts playing by itself: Play resumes the song at the saved second.

const SESSION_KEY = "beatra.session.v1"
/** Played songs kept before the current one, and songs kept after it. */
const KEEP_BEFORE = 100
const KEEP_AFTER = 400

interface SavedSession {
  account: string
  queue: Track[]
  index: number
  position: number
  shuffle: boolean
  repeat: RepeatMode
  radio: boolean
}

/** The saved second of the restored song, used when that song is first loaded. */
let resumeAt: { track: Track; position: number } | null = null
/** Saving starts only once the saved session (if any) was read back. */
let restored = false

const str = (v: unknown) => (typeof v === "string" ? v : null)
function cleanTrack(v: unknown): Track | null {
  if (!v || typeof v !== "object") return null
  const o = v as Record<string, unknown>
  const title = str(o.title)
  if (!title) return null
  const track: Track = {
    videoId: str(o.videoId),
    trackId: str(o.trackId),
    songId: str(o.songId),
    title,
    artist: str(o.artist),
    duration: typeof o.duration === "number" && Number.isFinite(o.duration) && o.duration > 0 ? o.duration : 0,
    artwork: str(o.artwork),
  }
  if (o.radio === true) track.radio = true
  return track
}

function saveSession() {
  if (!restored || !account) return
  const s = playerStore.get()
  try {
    if (s.index < 0 || !s.queue[s.index]) {
      localStorage.removeItem(SESSION_KEY)
      return
    }
    const from = Math.max(0, s.index - KEEP_BEFORE)
    const pending = resumeAt && sameTrack(resumeAt.track, s.queue[s.index]) ? resumeAt.position : null
    const saved: SavedSession = {
      account,
      queue: s.queue.slice(from, s.index + 1 + KEEP_AFTER),
      index: s.index - from,
      position: Math.max(0, Math.floor(pending ?? timeStore.get().position)),
      shuffle: s.shuffle,
      repeat: s.repeat,
      radio: s.radio,
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(saved))
  } catch {
    // Storage full or unavailable: the session is simply not kept.
  }
}

function forgetSession() {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    // nothing to forget
  }
}

function restoreSession(id: string) {
  restored = true
  if (playerStore.get().index >= 0) return
  let saved: Partial<SavedSession> | null = null
  try {
    saved = JSON.parse(localStorage.getItem(SESSION_KEY) || "null")
  } catch {
    saved = null
  }
  if (!saved || saved.account !== id || !Array.isArray(saved.queue)) return
  const queue = saved.queue.map(cleanTrack).filter((x): x is Track => x !== null)
  if (!queue.length) return
  const index = Math.min(Math.max(0, Math.floor(Number(saved.index) || 0)), queue.length - 1)
  const track = queue[index]
  let position = Number(saved.position)
  if (!Number.isFinite(position) || position < 1 || (track.duration > 0 && position > track.duration - 3)) position = 0
  resumeAt = position ? { track, position } : null
  const repeat: RepeatMode = saved.repeat === "all" || saved.repeat === "one" ? saved.repeat : "off"
  playerStore.set((p) => ({
    ...p,
    queue,
    index,
    position,
    duration: track.duration,
    playing: false,
    loading: false,
    downloaded: 0,
    shuffle: saved.shuffle === true,
    repeat,
    radio: saved.radio !== false,
  }))
  timeStore.set({ position, duration: track.duration })
  pushControls(false)
  broadcast(true)
}

let saveTimer: number | null = null
playerStore.subscribe(() => {
  if (saveTimer !== null) return
  saveTimer = window.setTimeout(() => {
    saveTimer = null
    saveSession()
  }, 800)
})
// The position, while a song plays (and once more as the window goes away).
window.setInterval(() => {
  if (playerStore.get().playing) saveSession()
}, 5000)
window.addEventListener("pagehide", saveSession)
window.addEventListener("beforeunload", saveSession)

// ── Queue movement ─────────────────────────────────────────────────────────

function upcomingIndex(): number | null {
  const { queue, index, repeat } = playerStore.get()
  if (repeat === "one") return index
  if (index + 1 < queue.length) return index + 1
  if (repeat === "all" && queue.length) return 0
  return null
}

async function advance(auto: boolean) {
  const { index } = playerStore.get()
  const nextIndex = upcomingIndex()
  // Repeat one, or repeat all with a single song: the same song again, from the start.
  if (auto && nextIndex === index) {
    void out().seek(0)
    listen_ = { track: currentTrack(), seconds: 0, lastTick: 0 }
    await out().play().catch(() => {})
    return
  }
  if (nextIndex == null) {
    await maybeRefill(true)
    const after = playerStore.get()
    if (after.index + 1 < after.queue.length) return loadIndex(after.index + 1)
    engine.stop()
    remote.stop()
    usingRemote = false
    set({ playing: false })
    pushControls(false)
    broadcast(true)
    return
  }
  await loadIndex(nextIndex)
}

/** Ask the radio for more when two or fewer songs are left. */
function maybeRefill(force = false): Promise<void> {
  // One at a time; a forced one (Next on the last song) waits for the one under way.
  if (refill) return force ? refill : Promise.resolve()
  const s = playerStore.get()
  if (!s.radio || s.repeat !== "off") return Promise.resolve()
  const left = s.queue.length - 1 - s.index
  if (!force && left > 2) return Promise.resolve()
  const current = s.queue[s.index]
  if (!current) return Promise.resolve()
  refill = fetchRadio(s, current).finally(() => {
    refill = null
  })
  return refill
}

async function fetchRadio(s: PlayerState, current: Track) {
  try {
    const recent = s.queue.slice(Math.max(0, s.index - 6), s.index + 1).reverse()
    const seeds = [current, ...recent.filter((x) => x !== current && !x.radio), ...recent.filter((x) => x !== current && x.radio)].slice(0, 8)
    const exclude = [...played, ...s.queue.map((x) => x.videoId).filter(Boolean)] as string[]
    const more = await api.radio(seeds, exclude, 6)
    const known = new Set(playerStore.get().queue.map(trackKey))
    const fresh = more.filter((x) => !known.has(trackKey(x)))
    if (fresh.length) playerStore.set((p) => ({ ...p, queue: [...p.queue, ...fresh] }))
  } catch (err) {
    if (err instanceof ApiError && err.voteRequired) {
      set({ radio: false })
      toast(t().voteRequired)
    }
  }
}

// ── Public controls ────────────────────────────────────────────────────────

export function playTracks(tracks: Track[], startIndex = 0, opts: { radio?: boolean } = {}) {
  if (!tracks.length) return
  const s = playerStore.get()
  let queue = tracks.slice()
  let index = Math.max(0, Math.min(startIndex, queue.length - 1))
  unshuffled = null
  resumeAt = null
  if (s.shuffle) {
    const first = queue[index]
    unshuffled = queue.slice()
    queue = [first, ...shuffled(queue.filter((_, i) => i !== index))]
    index = 0
  }
  failures = 0
  playerStore.set((p) => ({ ...p, queue, index: -1, radio: opts.radio ?? p.radio }))
  void loadIndex(index)
}

export function startRadio(seed: Track) {
  playTracks([seed], 0, { radio: true })
}

export function playNext(track: Track) {
  playerStore.set((s) => {
    if (s.index < 0) return { ...s, queue: [track], index: -1 }
    const queue = s.queue.slice()
    queue.splice(s.index + 1, 0, { ...track, radio: undefined })
    return { ...s, queue }
  })
  if (playerStore.get().index < 0) void loadIndex(0)
  else toast(t().addedToQueue)
}

export function addToQueue(track: Track) {
  playerStore.set((s) => {
    if (s.index < 0) return { ...s, queue: [track], index: -1 }
    const queue = s.queue.slice()
    // Ahead of the radio's picks, after what the listener queued.
    let at = queue.findIndex((q, i) => i > s.index && q.radio)
    if (at < 0) at = queue.length
    queue.splice(at, 0, { ...track, radio: undefined })
    return { ...s, queue }
  })
  if (playerStore.get().index < 0) void loadIndex(0)
  else toast(t().addedToQueue)
}

export function removeFromQueue(i: number) {
  playerStore.set((s) => {
    if (i <= s.index || i >= s.queue.length) return s
    const queue = s.queue.slice()
    queue.splice(i, 1)
    return { ...s, queue }
  })
}

export function clearUpcoming() {
  playerStore.set((s) => ({ ...s, queue: s.queue.slice(0, s.index + 1) }))
}

export function jumpTo(i: number) {
  if (i === playerStore.get().index) return
  void loadIndex(i)
}

export async function play() {
  if (adPlaying()) return toggleAd()
  if (!currentTrack()) return
  // While a song loads: it starts once it is ready.
  if (switching) {
    wantPlay = true
    set({ playing: true })
    pushControls(true)
    return
  }
  if (!usingRemote && !engine.hasSource && !playerStore.get().loading) return loadIndex(playerStore.get().index)
  await out().play().catch(() => {})
}

export function pause() {
  if (adPlaying()) return toggleAd()
  // While a song loads: it stays paused once it is ready.
  if (switching) {
    wantPlay = false
    out().pause()
    set({ playing: false })
    pushControls(false)
    broadcast(true)
    return
  }
  out().pause()
}

// ── Ads ─────────────────────────────────────────────────────────────────────
// The music stops while an ad plays. An ad between songs is followed by the
// next song; one that interrupted a song (the server asked for it) resumes it.

let loadingBehindAd = false
let resumeAfterAd = false
let adWasOn = false
adStore.subscribe(() => {
  const on = adStore.get() !== null
  if (on === adWasOn) return
  adWasOn = on
  if (on) {
    resumeAfterAd = !out().paused && !loadingBehindAd
    out().pause()
  } else if (resumeAfterAd) {
    resumeAfterAd = false
    void out().play().catch(() => {})
  }
})

export function toggle() {
  if (adPlaying()) return toggleAd()
  if (playerStore.get().playing) pause()
  else void play()
}

export async function next() {
  if (adPlaying()) return
  reportListen(false)
  const { index, queue, repeat } = playerStore.get()
  if (index + 1 < queue.length) return loadIndex(index + 1)
  if (repeat === "all" && queue.length) return loadIndex(0)
  await maybeRefill(true)
  const after = playerStore.get()
  if (after.index + 1 < after.queue.length) return loadIndex(after.index + 1)
}

export async function previous() {
  if (adPlaying()) return
  const { index, loading } = playerStore.get()
  // More than 3 s into a song, Previous starts it again (a second press goes
  // back). While the next song is still loading, the deck still holds the one
  // before, and its position says nothing: go back at once.
  if (!loading && out().duration > 0 && out().position > 3) {
    seek(0)
    return
  }
  if (index > 0) return loadIndex(index - 1)
  if (!loading) seek(0)
}

export function seek(sec: number) {
  if (adPlaying() || !Number.isFinite(sec)) return
  // While a song loads, or before the restored song was loaded: that is where it starts.
  const track = currentTrack()
  if (track && (switching || (!usingRemote && !engine.hasSource && !playerStore.get().loading))) {
    const position = Math.max(0, sec)
    if (switching) seekOnLoad = position
    else resumeAt = position ? { track, position } : null
    set({ position })
    timeStore.set({ position, duration: timeStore.get().duration })
    return
  }
  // A jump in the middle of a tempo/key measurement would spoil it: drop it,
  // it is tried again from the next quiet stretch past the 20 s mark.
  if (capturing) {
    engine.stopCapture()
    analyzed.delete(capturing)
    capturing = null
  }
  void out().seek(sec)
  pushControls(playerStore.get().playing)
  broadcast(true)
}

export function setVolume(v: number) {
  engine.setVolume(v)
  remote.setVolume(v)
  set({ volume: v, muted: false })
  debounce("vol", () => void updateSettings({ volume: v }), 600)
}

export function toggleMute() {
  const { muted, volume } = playerStore.get()
  engine.setVolume(muted ? volume : 0)
  remote.setVolume(muted ? volume : 0)
  set({ muted: !muted })
}

export function toggleShuffle() {
  playerStore.set((s) => {
    const shuffle = !s.shuffle
    if (s.index < 0) return { ...s, shuffle }
    const current = s.queue[s.index]
    if (shuffle) {
      unshuffled = s.queue.slice()
      const rest = shuffled(s.queue.slice(s.index + 1))
      return { ...s, shuffle, queue: [...s.queue.slice(0, s.index + 1), ...rest] }
    }
    if (unshuffled) {
      const at = unshuffled.findIndex((x) => sameTrack(x, current))
      const queue = unshuffled
      unshuffled = null
      if (at >= 0) return { ...s, shuffle, queue, index: at }
    }
    return { ...s, shuffle }
  })
}

export function cycleRepeat() {
  playerStore.set((s) => ({ ...s, repeat: s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off" }))
}

export function toggleRadio() {
  set({ radio: !playerStore.get().radio })
  void maybeRefill()
}

/** Like toggles: liking again does nothing on the server, and "not for me" takes a like back. */
export async function like(track: Track | null = currentTrack()) {
  if (!track) return
  const id = await ensureVideoId(track)
  if (!id) return
  const was = !!playerStore.get().liked[id]
  playerStore.set((s) => ({ ...s, liked: { ...s.liked, [id]: !was } }))
  broadcast(true)
  try {
    await api.feedback(id, was ? "dislike" : "like", Math.round(out().position))
    if (!was) toast(t().likedToast)
  } catch {
    playerStore.set((s) => ({ ...s, liked: { ...s.liked, [id]: was } }))
    broadcast(true)
  }
}

export async function notForMe(track: Track) {
  const id = await ensureVideoId(track)
  if (!id) return
  playerStore.set((s) => ({ ...s, liked: { ...s.liked, [id]: false } }))
  await api.feedback(id, "dislike", track === currentTrack() ? Math.round(out().position) : 0).catch(() => {})
  toast(t().dislikedToast)
  if (track === currentTrack()) void next()
}

/** Known likes (from the Liked Songs list), so hearts show without a lookup per song. */
export function markLiked(ids: string[]) {
  playerStore.set((s) => {
    const liked = { ...s.liked }
    for (const id of ids) if (!(id in liked)) liked[id] = true
    return { ...s, liked }
  })
}

/** Loudness of the song playing now, relative to the common level (for Settings → normalize). */
let currentLoudness: number | null = null
let normalizeOn: boolean | null = null

/** Crossfade, when the plan includes it. */
function crossfadeSec(): number {
  return planStore.get().limits.crossfade ? (settingsStore.get()?.crossfadeSec ?? 0) : 0
}

export function applyAudioSettings() {
  const s = settingsStore.get()
  if (!s) return
  // Without custom EQ in the plan, the presets still work; hand-set bands play flat.
  const bands = planStore.get().limits.customEq || s.eqPreset in EQ_PRESETS ? s.eqBands : EQ_PRESETS.flat
  engine.setEq(s.eqEnabled, bands)
  if (normalizeOn !== null && normalizeOn !== s.normalize) engine.setTrackGain(s.normalize ? normalizeGainDb(currentLoudness) : 0)
  normalizeOn = s.normalize
  if (!playerStore.get().muted) {
    engine.setVolume(s.volume)
    remote.setVolume(s.volume)
  }
  set({ volume: s.volume })
}

settingsStore.subscribe(applyAudioSettings)
planStore.subscribe(applyAudioSettings)

// A smaller cache allowance in the plan shrinks the setting to fit it.
planStore.subscribe(() => {
  const cap = planStore.get().limits.cacheLimitMb
  const s = settingsStore.get()
  if (s && s.cacheLimitMb > cap) void updateSettings({ cacheLimitMb: cap })
})

const timers: Record<string, number> = {}
function debounce(key: string, fn: () => void, ms: number) {
  clearTimeout(timers[key])
  timers[key] = window.setTimeout(fn, ms)
}

window.addEventListener("beforeunload", () => reportListen(false))

// Development aid (BEATRA_SELFTEST=ui:<id>): play a song muted and report
// which output carries it, and whether sound comes out. Not in release builds.
if (import.meta.env.DEV) {
  void listen<string>("selftest:play", ({ payload }) => {
    if (!playerStore.get().muted) toggleMute()
    playTracks([{ videoId: payload, trackId: null, songId: null, title: "selftest", artist: null, duration: 0, artwork: null }], 0, { radio: false })
    let ticks = 0
    const timer = window.setInterval(() => {
      const o = out()
      const s = playerStore.get()
      console.warn(`[selftest] ${usingRemote ? "embed" : "engine"} peak=${engine.level.toFixed(4)} pos=${o.position.toFixed(1)} dur=${o.duration.toFixed(0)} store=${s.duration} paused=${o.paused} playing=${s.playing} loading=${s.loading} index=${s.index} err=${engine.errorDetail} ${engine.debugState}`)
      if (++ticks >= 8) clearInterval(timer)
    }, 3000)
  })
}
