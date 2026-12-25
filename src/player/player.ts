import { listen } from "@tauri-apps/api/event"
import { createStore } from "../lib/store"
import { ipc, mediaUrl, errorCode, isLocalId, localIpc, localKey } from "../lib/ipc"
import { api, ApiError, isOfflineError } from "../lib/api"
import { trackKey, shuffle as shuffled } from "../lib/format"
import { authStore, isOffline, networkFailed, onBackOnline, settingsStore, toast, updateSettings } from "../lib/app"
import { t } from "../lib/i18n"
import type { LyricLine, Prepared, RepeatMode, Track } from "../lib/types"
import { normalizeGainDb } from "./engine"
import type { EngineEvent } from "./output"
import { HybridEngine } from "./native"
import { OPUS_UNSUPPORTED } from "./codec"
import { RemoteDeck } from "./remote"
import { analyzeCapture, featuresOf } from "../analysis/features"
import { adOver, adPlaying, adStore, playAdIfDue, stopAd, toggleAd } from "./ads"
import { planStore } from "../lib/plan"
import { EQ_PRESETS } from "./dsp"
import { FX_DEFAULT_AMOUNT, isFxMode } from "./dsp-fx"
import { devlog } from "../lib/devlog"
import { getLyricsOffset, lyricsOffsetKey } from "../lib/lyricsOffset"
import { markStale } from "../lib/cache"
import { playReport, type Listening, type PlayEnd } from "../lib/play-report-core"
import { firstPlayable, offlineCandidates } from "../lib/offline-core"

/**
 * The player: queue, transport, radio, and everything that reports what's
 * playing (OS media controls, notifications, the mini player, play history).
 */

/** Where the music being played comes from, shown as "Playing from" (the queue, Now Playing). */
export type PlayContextType = "playlist" | "liked" | "artist" | "mix" | "album" | "search" | "recent" | "radio" | "local" | "recap"
export interface PlayContext {
  type: PlayContextType
  /** The playlist's, artist's or mix's id (a search: none, its words are the name). */
  id?: string
  name: string
}

/**
 * A song in the queue. `queued`: the listener put it there (Play next, Add to
 * queue): it plays before the rest of the list, and shows as "Next in queue".
 */
export type QueueTrack = Track & { queued?: boolean }

export interface PlayerState {
  queue: QueueTrack[]
  index: number
  /** What the queue was started from (null: a single song, or not known). */
  context: PlayContext | null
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
  context: null,
  playing: false,
  loading: false,
  waiting: false,
  position: 0,
  duration: 0,
  shuffle: false,
  repeat: "off",
  radio: true,
  volume: 1,
  muted: false,
  downloaded: 0,
  liked: {},
})

/** Position updates are frequent; they live in their own store so lists don't re-render. */
export const timeStore = createStore({ position: 0, duration: 0 })

/**
 * Songs played this session, the latest last (the queue's History): kept apart
 * from the queue, which a new list replaces. Not saved: a new session starts
 * a new history (the account's own lives in Recently Played).
 */
export const historyStore = createStore<Track[]>([])
const HISTORY_MAX = 50

function remember(track: Track) {
  const list = historyStore.get()
  // The same song again (repeat one, a reload) is one entry.
  if (sameTrack(list[list.length - 1], track)) return
  const plain: QueueTrack = { ...track }
  delete plain.queued
  delete plain.radio
  historyStore.set([...list, plain].slice(-HISTORY_MAX))
}

/** The native engine when the system's audio output works, else the web view's (see native.ts). */
const engine = new HybridEngine()

/**
 * What the music is doing just now, for the cover's motion in Now Playing
 * (ui/coverMotion.ts): read on each frame, nothing is computed unless read.
 */
export const meter = {
  /** The low end, 0–1; -1 when the engine cannot tell (the native one). */
  get bass() {
    return engine.bass
  },
  /** The peak, 0–1; -1 when unknown. */
  get level() {
    return engine.level
  },
}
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
/** The codec to fetch: for the native engine Opus with Premium (no bitrate cap), else AAC; for the web engine what the web view plays best (codec.ts). */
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
/** Songs skipped in a row offline (not on this computer): a full turn of the queue without one that plays stops there. */
let offlineSkips = 0
let refill: Promise<void> | null = null
/**
 * Goes up whenever the queue is replaced as a whole (a list played afresh, the
 * session restored, signing out): radio picks asked for the queue before are
 * not added to the new one, and what waited for them does not move it on.
 */
let queueGen = 0
/** videoIds played this session — the radio shouldn't repeat them. */
const played = new Set<string>()
/** Listening accounting for the song on the deck, reported when it changes. */
let listen_ = newListen(null)
let crossfadeArmed = false
let prefetchedFor = ""
let unshuffled: Track[] | null = null
/** Which song the analysis is listening to, if any. */
let capturing: string | null = null

/** Changes the player's state; a patch that changes nothing leaves it (and everything showing it) as it is. */
const set = (patch: Partial<PlayerState>) =>
  playerStore.set((s) => {
    for (const k in patch) if (!Object.is(s[k as keyof PlayerState], patch[k as keyof PlayerState])) return { ...s, ...patch }
    return s
  })
/** The same song, even after its video id was looked up (which gives the queue a new object). */
function sameTrack(a: Track | null | undefined, b: Track | null | undefined): boolean {
  if (!a || !b) return false
  if (a === b) return true
  if (a.localId || b.localId) return a.localId === b.localId
  if (a.videoId && b.videoId) return a.videoId === b.videoId
  if (a.trackId && b.trackId) return a.trackId === b.trackId
  return a.title === b.title && (a.artist ?? "") === (b.artist ?? "")
}
export const currentTrack = () => {
  const { queue, index } = playerStore.get()
  return index >= 0 ? queue[index] ?? null : null
}

// ── Loading a song ─────────────────────────────────────────────────────────

/** One of the listener's own files (src-tauri/src/local.rs): nothing about it is looked up anywhere. */
const isLocal = (track: Track | null | undefined) => !!track?.localId

async function ensureVideoId(track: Track): Promise<string | null> {
  if (track.videoId) return track.videoId
  // A local song is never looked up on YouTube or Beatra's servers.
  if (!track.artist || isLocal(track)) return null
  const id = await api.resolve(track).catch(() => null)
  if (id) {
    // Remember it in the queue, so a replay or "previous" doesn't resolve again.
    playerStore.set((s) => ({ ...s, queue: s.queue.map((q) => (q === track ? { ...q, videoId: id, lookedUp: true } : q)) }))
    track.videoId = id
    track.lookedUp = true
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
  // Offline there is nothing to look up (and every try would only fail).
  if (isLocal(track) || isOffline()) return
  warmTimer = window.setTimeout(() => {
    const key = trackKey(track)
    if (warmed.has(key)) return
    if (warmed.size > 300) warmed.clear()
    warmed.add(key)
    void ensureVideoId(track).then((id) => {
      // A failed look-up is tried again on a later hover, not on every one.
      if (id) void ipc.resolveStream(id, prefer()).catch(() => window.setTimeout(() => warmed.delete(key), 60_000))
    })
  }, 180)
}

// ── Offline ─────────────────────────────────────────────────────────────────
// With no network only what is on disk plays: songs in the cache (played or
// fetched before) and the listener's own files. A song that is not there is
// skipped without trying the network or the embed (which needs it too), and
// it is not marked as failing: once online it plays the normal way again.

/** The load failed because the song is not on this computer and there is no network. */
const OFFLINE = "offline"
/** Songs looked at ahead for one that plays offline. */
const OFFLINE_LOOKAHEAD = 300
/** The "skipped, not on this computer" toast at most this often. */
const OFFLINE_TOAST_MS = 60_000
let offlineToastAt = 0

/** Whether the song plays with no network (whole in the cache, in a form the engine reads). */
async function onDisk(videoId: string): Promise<boolean> {
  const [here] = await ipc.mediaOnDisk([videoId], prefer()).catch(() => [false])
  return here === true
}

/** The next song in the queue after `from` that plays offline (repeat all goes round), or null. */
async function nextPlayableOffline(from: number): Promise<number | null> {
  const { queue, repeat } = playerStore.get()
  const look = offlineCandidates(from, queue.length, repeat === "all", OFFLINE_LOOKAHEAD)
  const ids = look.map((i) => queue[i]?.videoId).filter((id): id is string => !!id)
  const here = ids.length ? await ipc.mediaOnDisk(ids, prefer()).catch(() => ids.map(() => false)) : []
  const playable = new Set(ids.filter((_, k) => here[k] === true))
  return firstPlayable(look, (i) => isLocal(queue[i]) || (!!queue[i]?.videoId && playable.has(queue[i].videoId!)))
}

export function cancelWarm() {
  window.clearTimeout(warmTimer)
}

/**
 * `auto`: the queue moved on by itself (the song before ended), `fade`: by a
 * crossfade. Either way the song may skip the silence it starts with.
 */
async function loadIndex(index: number, opts: { autoplay?: boolean; fade?: boolean; auto?: boolean } = {}) {
  const { queue } = playerStore.get()
  const track = queue[index]
  if (!track) return
  reportListen("skipped")
  if (capturing) {
    engine.stopCapture()
    capturing = null
  }
  const token = ++loadToken
  switching = token
  wantPlay = opts.autoplay ?? true
  seekOnLoad = null
  window.clearTimeout(offtopicTimer)
  seekedTo = null
  // A song the listener asked for: the one playing goes quiet now, not once the
  // new one is ready. A crossfade keeps it: it fades out under the new song.
  if (!opts.fade) out().hush()
  // An ad playing now is followed by this song, not by the one it interrupted.
  resumeAfterAd = false
  // The song the app was closed on starts again where it was left.
  const startAt = resumeAt && sameTrack(resumeAt.track, track) ? resumeAt.position : 0
  resumeAt = null
  set({ index, loading: true, waiting: !opts.fade, position: startAt, duration: track.duration, downloaded: 0 })
  timeStore.set({ position: startAt, duration: track.duration })
  announce(track)
  devlog.info("load", track.videoId ?? (track.localId ? "(own file)" : "(no video id yet)"))
  let stage = "prepare"

  try {
    if (track.localId) {
      stage = "local"
      await loadLocal(track, token, opts, startAt)
      return
    }
    // An ad, when one is due, plays while the song is being prepared.
    loadingBehindAd = true
    const ad = playAdIfDue(track.videoId)
    const videoId = await ensureVideoId(track)
    if (token !== loadToken) return
    if (!videoId && isOffline()) throw new Error(OFFLINE)
    if (!videoId) devlog.warn("load: no video id found", track.songId ? `for song ${track.songId}` : "")
    if (!videoId) throw new Error("unavailable")
    // Offline: only a song on disk is worth starting.
    if (isOffline() && !(await onDisk(videoId))) throw new Error(OFFLINE)
    if (token !== loadToken) return
    if (keptCurrent !== videoId) {
      keptFading = opts.fade ? keptCurrent : null
      keptCurrent = videoId
    }
    keepDownloads()
    const prepared = await prepareNative(videoId)
    // The embed needs the network as much as a download does.
    if (!prepared && isOffline()) throw new Error(OFFLINE)
    devlog.info("load", videoId, prepared ? `native, ${prepared.cached ? "cached" : "downloading"}, ${prepared.mime}, ${prepared.size} bytes` : "native failed → embed fallback")
    await ad
    // (Or one the server asked for meanwhile.)
    await adOver()
    loadingBehindAd = false
    if (token !== loadToken) return
    played.add(videoId)
    remember(track)
    listen_ = newListen(track)
    // From here on the deck holds this song: its reports count again.
    let at = seekOnLoad ?? startAt
    // A part that is not music at its start, already known (looked up as the
    // song was fetched ahead): the song starts after it.
    const intro = seekOnLoad === null && at === 0 && offtopicOn() ? (offtopic.get(videoId) ?? []).find((s) => s[0] <= 1 && !toEnd(s, prepared?.durationSec || track.duration || 0)) : undefined
    if (intro) {
      at = intro[1]
      devlog.info("sponsorblock:", videoId, `starts at ${at.toFixed(1)} s: the first ${at.toFixed(1)} s are not music`)
    }
    // Only a song that starts by itself from its start skips its leading silence.
    const trimLead = !!(opts.auto || opts.fade) && seekOnLoad === null && at === 0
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
      const loadOpts = { gainDb, fadeSec, autoplay, startAt: at, durationSec: prepared.durationSec, videoId, trimLead, mime: prepared.mime }
      try {
        await engine.load(mediaUrl(videoId), loadOpts)
      } catch (e) {
        if (errorCode(e) !== OPUS_UNSUPPORTED) throw e
        // The native engine could not decode this Opus file: the song is
        // fetched again as AAC (prefer() says AAC from now on).
        const again = await ipc.mediaPrepare(videoId, prefer())
        if (token !== loadToken) return
        devlog.info("load", videoId, `again as ${again.mime}, ${again.cached ? "cached" : "downloading"}`)
        if (!again.cached) downloads.set(videoId, { frac: 0, at: performance.now() })
        await engine.load(mediaUrl(videoId), { ...loadOpts, durationSec: again.durationSec, mime: again.mime })
      }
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
    offlineSkips = 0
    set({ loading: false, waiting: false, playing: autoplay && !out().paused })
    void maybeRefill()
    // The parts of it that are not music, unless the listener moves on at once.
    const length = prepared?.durationSec ?? null
    if (offtopic.has(videoId)) logOfftopic(videoId)
    else offtopicTimer = window.setTimeout(() => token === loadToken && void lookUpOfftopic(videoId, length).then(() => token === loadToken && logOfftopic(videoId)), OFFTOPIC_DELAY_MS)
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
    // The song before may still be on the deck, or a dead embed: with neither, Play tries this song again.
    clearDecks()
    if (code === OFFLINE) {
      set({ loading: false, waiting: false, playing: false })
      void skipOffline(index, token, wantPlay)
      return
    }
    failures++
    set({ loading: false, waiting: false, playing: false })
    if (track.localId) toast(code === LOCAL_NEEDS_NATIVE ? t().localNeedsNative : t().localCantPlay, { kind: "error" })
    else toast(code === "not_signed_in" ? t().somethingWrong : t().unavailable)
    // On to the next song (around to the first with repeat all), never the same broken one again.
    const { queue, repeat } = playerStore.get()
    const after = index + 1 < queue.length ? index + 1 : repeat === "all" && queue.length > 1 ? 0 : null
    if (failures < 3 && after != null && after !== index) {
      setTimeout(() => token === loadToken && void loadIndex(after), 1200)
    } else {
      pushControls(false)
      broadcast(true)
    }
  } finally {
    if (switching === token) switching = 0
  }
}

/** Neither the engine nor the embed holds a song any more. */
function clearDecks() {
  engine.stop()
  remote.stop()
  usingRemote = false
}

/**
 * The song at `index` is not on this computer and there is no network: on to
 * the next one that is, at once (no waiting on each song in between), or a
 * stop when there is none.
 */
async function skipOffline(index: number, token: number, autoplay = true) {
  const next = await nextPlayableOffline(index)
  if (token !== loadToken) return
  // Songs that seem to be on disk but fail one after another (repeat all would go round for ever): stop after a full turn.
  if (next != null && ++offlineSkips > playerStore.get().queue.length) {
    offlineSkips = 0
    engine.stop()
    toast(t().offlineNothing)
    pushControls(false)
    broadcast(true)
    return
  }
  devlog.info("offline:", next == null ? "nothing further in the queue is on this computer" : `skipped to ${next}: not on this computer`)
  if (next == null) {
    engine.stop()
    toast(t().offlineNothing)
    pushControls(false)
    broadcast(true)
    return
  }
  if (Date.now() - offlineToastAt > OFFLINE_TOAST_MS) {
    offlineToastAt = Date.now()
    toast(t().offlineSkipped)
  }
  await loadIndex(next, { autoplay })
}

// ── The listener's own files ────────────────────────────────────────────────
// A local song (src-tauri/src/local.rs) plays from disk through the native
// engine, with the same queue, crossfade, EQ and loudness correction (from its
// ReplayGain tag) as any other. Nothing about it leaves the computer: no
// lookup, no download, no play report, no SponsorBlock, no radio seed.
// Ads: a local song neither plays one nor counts toward when the next is due
// (playAdIfDue is not asked), so streamed songs keep their cadence as before.
// One already under way is waited for, as by any other song.

/** The load failed because only the web engine is there, which cannot read the listener's files. */
const LOCAL_NEEDS_NATIVE = "local_needs_native"

/** The native engine plays this session (it alone can read the listener's files). */
async function nativeAvailable(): Promise<boolean> {
  await engine.ready
  // The web engine was chosen (no working output, or switched off).
  if (!engine.usesNative) return false
  const status = await ipc.audioStatus().catch(() => null)
  return !!status?.available
}

async function loadLocal(track: Track, token: number, opts: { autoplay?: boolean; fade?: boolean; auto?: boolean }, startAt: number) {
  const id = track.localId!
  loadingBehindAd = true
  const [native, info] = await Promise.all([nativeAvailable(), localIpc.track(id).catch(() => null)])
  await adOver()
  loadingBehindAd = false
  if (token !== loadToken) return
  if (!native) throw new Error(LOCAL_NEEDS_NATIVE)
  // No longer in the library: moved, deleted, or its folder was removed.
  if (!info) throw new Error("local_missing")
  // The song fading out keeps its download; nothing else is fetched.
  keptFading = opts.fade ? keptCurrent : null
  keptCurrent = null
  keepDownloads()
  remember(track)
  listen_ = newListen(track)
  const at = seekOnLoad ?? startAt
  const trimLead = !!(opts.auto || opts.fade) && seekOnLoad === null && at === 0
  const autoplay = wantPlay
  seekOnLoad = null
  switching = 0
  crossfadeArmed = false
  if (usingRemote) {
    remote.stop()
    usingRemote = false
  }
  broken = ""
  const settings = settingsStore.get()
  currentLoudness = info.loudnessDb
  const gainDb = settings?.normalize ? normalizeGainDb(info.loudnessDb) : 0
  const fadeSec = opts.fade && autoplay && settings ? crossfadeSec() : 0
  set({ downloaded: 1 })
  if (info.duration && !track.duration) set({ duration: info.duration })
  const key = localKey(id)
  devlog.info("load", key, "local file")
  await engine.load(mediaUrl(key), { gainDb, fadeSec, autoplay, startAt: at, durationSec: null, videoId: key, trimLead })
  // A newer song was asked for meanwhile: it is not this load's to stop or to report.
  if (token !== loadToken) return
  // The native output failed meanwhile and the web engine took over: it cannot read the file.
  if (engine.kind !== "native") {
    engine.stop()
    throw new Error(LOCAL_NEEDS_NATIVE)
  }
  failures = 0
  offlineSkips = 0
  set({ loading: false, waiting: false, playing: autoplay && !out().paused })
}

// ── The last resort ─────────────────────────────────────────────────────────
// A song the app cannot fetch itself plays in YouTube's embedded player
// instead. That says nothing about the next song: it is tried the normal way
// again. A song that failed goes straight to the embed when it comes round
// again for a while (it is still tried in the background, and once that works
// it plays the normal way). Only when the download itself broke off (the
// network went down) do all songs go to the embed, for a short while.

/** How long a song may take to start the normal way before the embed takes over. */
const NATIVE_WAIT_MS = 12_000
/** A song that failed the normal way goes to the embed for this long. */
const NATIVE_RETRY_MS = 5 * 60_000
/** The network went down: every song goes to the embed for this long. */
const NETWORK_BACKOFF_MS = 60_000
/** Songs that failed the normal way, and until when they go to the embed. */
const nativeFailed = new Map<string, number>()
let networkDownUntil = 0

/** Why `videoId` goes to the embed without trying the normal way, if it does. */
function embedOnly(videoId: string | null | undefined): string | null {
  const now = Date.now()
  if (now < networkDownUntil) return `the network went down, every song to the embed for ${Math.ceil((networkDownUntil - now) / 1000)} s more`
  const until = videoId ? nativeFailed.get(videoId) : undefined
  if (until && now < until) return `this song failed natively, embed for it for ${Math.ceil((until - now) / 1000)} s more`
  if (until) nativeFailed.delete(videoId!)
  return null
}

/** The normal way works (again) for this song. */
function nativeWorks(videoId: string) {
  if (nativeFailed.delete(videoId)) devlog.info("prepare", videoId, "works natively again")
  if (networkDownUntil) devlog.info("prepare", videoId, "works: the network is back, songs play natively again")
  networkDownUntil = 0
}

// The network is back: songs that failed while it was going (before the app
// knew it was offline) are tried the normal way again at once.
onBackOnline(() => {
  networkDownUntil = 0
  nativeFailed.clear()
})

/** The download broke off: the network is down (or was). */
function markNetworkDown(why: string) {
  const already = Date.now() < networkDownUntil
  networkDownUntil = Date.now() + NETWORK_BACKOFF_MS
  if (!already) devlog.warn(`network down (${why}): songs go to the embed for ${NETWORK_BACKOFF_MS / 1000} s`)
}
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
  attempt.then(() => nativeWorks(videoId), () => undefined)
  // A song on disk plays from there whatever the network does: never the embed for it.
  const skip = embedOnly(videoId) && !(await onDisk(videoId)) ? embedOnly(videoId) : null
  if (skip) devlog.info("prepare", videoId, "skipped:", skip)
  if (skip) return null
  let timer = 0
  const timeout = new Promise<null>((resolve) => (timer = window.setTimeout(() => resolve(null), NATIVE_WAIT_MS)))
  const prepared = await Promise.race([attempt.catch((e) => {
    devlog.warn("prepare", videoId, "failed:", errorCode(e))
    if (errorCode(e) === "network" || errorCode(e) === "timeout") networkFailed()
    if (import.meta.env.DEV) console.warn("[player] normal playback failed:", errorCode(e))
    return null
  }), timeout])
  clearTimeout(timer)
  // Offline says nothing about the song: it is tried the normal way once online.
  if (!prepared && !isOffline()) {
    devlog.warn("prepare", videoId, `no usable answer within ${NATIVE_WAIT_MS / 1000} s: this song plays in the embed (for ${NATIVE_RETRY_MS / 60_000} min); the next song tries natively again`)
    nativeFailed.set(videoId, Date.now() + NATIVE_RETRY_MS)
    if (nativeFailed.size > 200) nativeFailed.delete(nativeFailed.keys().next().value!)
  }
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
  if (networkDown) markNetworkDown(`the download of ${id} broke off`)
  const token = loadToken
  // Offline the embed cannot carry on either: on to a song that is on disk.
  if (isOffline()) {
    devlog.warn("rescue", id, "offline: on to a song on this computer")
    engine.stop()
    broken = ""
    rescuing = false
    set({ loading: false, waiting: false, playing: false })
    void skipOffline(playerStore.get().index, token)
    return
  }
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
    clearDecks()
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
  loadMiniLyrics()
  broadcast(true)
}

// ── Reporting ──────────────────────────────────────────────────────────────

/** A new play of `track` (each one has its own id: Rust keeps it once, see plays.rs). */
function newListen(track: Track | null, loop = false): Listening & { lastTick: number } {
  return { id: crypto.randomUUID(), track, seconds: 0, lastTick: 0, loop, notForMe: false }
}

/**
 * The play on the deck ended: finished, skipped, or cut short by a quit (not a
 * skip). Each play is reported once: the listening is reset here. Local songs
 * are never reported (playReport): Beatra does not learn what is on disk.
 */
function reportListen(end: PlayEnd) {
  const report = playReport(listen_, end, out().position, sessionId)
  listen_ = newListen(null)
  progressSent = false
  if (report) void ipc.playReport(report).catch(() => {})
}

/**
 * Rust is kept told how far the song playing has got, so that however Beatra
 * quits (Cmd+Q ends it before the page could be asked) the song counts as
 * heard up to there (plays.rs). Every 5 s while playing, and on play/pause.
 */
const PROGRESS_EVERY_MS = 5000
let progressAt = 0
let progressSent = false
function reportProgress(force = false) {
  const now = performance.now()
  if (!force && now - progressAt < PROGRESS_EVERY_MS) return
  progressAt = now
  const report = playReport(listen_, "quit", out().position, sessionId)
  // Nothing to keep, and nothing kept before: no call.
  if (!report && !progressSent) return
  progressSent = !!report
  void ipc.playProgress(report, playerStore.get().playing && !playerStore.get().waiting).catch(() => {})
}
// Recently Played and the picks on Home follow every play the server took.
void listen("plays:sent", () => markStale("home:"))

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
    trackId: track?.trackId ?? null,
    listenLabel: t().discordListen,
    getLabel: t().discordGet,
    ownMusicLabel: t().discordOwnMusic,
    pausedLabel: t().discordPaused,
    // For the tray's Like and its Shuffle and Repeat checkboxes.
    liked: track?.videoId ? !!playerStore.get().liked[track.videoId] : null,
    // One of the listener's own files: Discord shows it without Beatra's links (discord.rs).
    local: isLocal(track),
    shuffle: playerStore.get().shuffle,
    repeat: playerStore.get().repeat,
  }
  // The own-files option is decided in Rust, which reads it itself: it is in
  // the signature only so that turning it on or off sends the song again.
  const sig = JSON.stringify({ ...payload, position: Math.round(payload.position / 5), ownFiles: settingsStore.get()?.discordOwnFiles })
  if (sig === lastControls) return
  lastControls = sig
  void ipc.controlsUpdate(payload).catch(() => {})
}

// ── The mini player's lyric line ────────────────────────────────────────────
// Once the mini player has opened (it asks for the state with "sync"), the
// line being sung goes out with the state, from the lyrics already looked up
// for this song (the lyrics view's cached answer). The mini player asks the
// server for nothing: songs whose lyrics were never opened show no line.

let miniOpened = false
let miniLyrics: { key: string; lines: LyricLine[] | null } = { key: "", lines: null }
let miniLine = -1

function loadMiniLyrics() {
  const track = currentTrack()
  if (!miniOpened || !track) return
  const key = trackKey(track)
  // Looked at again while there are none: the lyrics view may have just fetched them.
  if (miniLyrics.key === key && miniLyrics.lines) return
  const l = api.cachedLyrics(track)
  if (miniLyrics.key !== key) miniLine = -1
  miniLyrics = { key, lines: l?.synced?.length ? l.synced : null }
}

/** The line sung at `position` (as the lyrics view reckons it), -1 before the first. */
/** The song's lyrics timing (lyrics view → Timing): its lines show this much later. */
function lyricsShift(): number {
  const track = currentTrack()
  return track ? getLyricsOffset(lyricsOffsetKey(track)) : 0
}

function lineAt(lines: LyricLine[] | null, position: number): number {
  let at = -1
  if (!lines) return at
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= position + 0.25) at = i
    else break
  }
  return at
}

/** The sung line changed: the mini player hears of it at once, not within the second. */
function miniLineMoved(position: number): boolean {
  if (!miniLyrics.lines) return false
  const at = lineAt(miniLyrics.lines, position - lyricsShift())
  if (at === miniLine) return false
  miniLine = at
  return true
}

let lastBroadcast = 0
function broadcast(force = false) {
  // Nothing to tell before the mini player has opened (it asks with "sync").
  if (!miniOpened) return
  const now = performance.now()
  if (!force && now - lastBroadcast < 900) return
  lastBroadcast = now
  const s = playerStore.get()
  const track = currentTrack()
  const position = out().position
  // The song's key changes once its video id is looked up; lyrics may be cached since the last look.
  if (track && miniOpened && (miniLyrics.key !== trackKey(track) || !miniLyrics.lines)) loadMiniLyrics()
  const lines = track && miniLyrics.key === trackKey(track) ? miniLyrics.lines : null
  const line = lines ? lines[lineAt(lines, position - lyricsShift())] : undefined
  void ipc
    .playerBroadcast({
      track,
      playing: s.playing,
      loading: s.loading,
      position,
      duration: s.duration,
      liked: track?.videoId ? !!s.liked[track.videoId] : false,
      // The song has synced lyrics: the mini player keeps a line for them.
      hasLyrics: !!lines,
      lyric: line ? line.text.trim() || "♪" : null,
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
        reportProgress()
      }
      broadcast(miniLineMoved(position))
      skipOfftopic(position, duration)
      watchEnding(position, duration)
      maybeAnalyze(position, duration)
      break
    }
    case "playing":
      listen_.lastTick = performance.now()
      set({ playing: true, loading: false, waiting: false })
      pushControls(true)
      broadcast(true)
      reportProgress(true)
      break
    case "pause":
      listen_.lastTick = 0
      set({ playing: false, waiting: false })
      pushControls(false)
      broadcast(true)
      reportProgress(true)
      break
    case "waiting":
      listen_.lastTick = 0
      if (!playerStore.get().loading) set({ waiting: true })
      reportProgress(true)
      if (broken && broken === currentTrack()?.videoId && !usingRemote) void rescue(true)
      break
    case "loaded":
      if (o.duration) set({ duration: o.duration })
      break
    case "ended":
      reportListen("finished")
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
      toast(isLocal(currentTrack()) ? t().localCantPlay : t().unavailable)
      reportListen("skipped")
      clearDecks()
      set({ playing: false, waiting: false })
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

/**
 * Where the music of the song playing ends: before the silence it ends with
 * (the native engine measures it, and ends the song there), or where a part
 * that is not music runs to the end (SponsorBlock), whichever comes first.
 */
function musicEnd(position: number, duration: number): { at: number; outro: boolean } {
  let at = duration
  const silent = usingRemote ? null : engine.effectiveEnd
  if (silent && silent < at) at = silent
  const outro = outroStart(position, duration)
  if (outro !== null && outro < at) return { at: outro, outro: true }
  return { at, outro: false }
}

/** Near the end: download the next song, and start the crossfade on time. */
function watchEnding(position: number, duration: number) {
  if (!duration) return
  const end = musicEnd(position, duration)
  const remaining = end.at - position
  const next = upcomingIndex()
  const nextTrack = next != null ? playerStore.get().queue[next] : null
  // A local song needs nothing fetched ahead; offline nothing can be.
  if (nextTrack && remaining < 40 && !isLocal(nextTrack) && !isOffline()) {
    const key = trackKey(nextTrack)
    if (prefetchedFor !== key) {
      prefetchedFor = key
      void ensureVideoId(nextTrack).then((id) => {
        if (!id) return
        keepDownloads(id)
        void prepareOnce(id).then((p) => {
          nativeWorks(id)
          void lookUpOfftopic(id, p.durationSec ?? null)
        }, () => {})
      })
    }
  }
  if (crossfadeArmed || out().paused || playerStore.get().loading) return
  const fade = crossfadeSec()
  // Offline the next song may not be on disk: it starts (or is skipped) once this one ends.
  if (fade > 0 && !usingRemote && !isOffline() && !embedOnly(nextTrack?.videoId) && nextTrack && remaining <= fade && remaining > 0.5 && playerStore.get().repeat !== "one" && next !== playerStore.get().index) {
    crossfadeArmed = true
    if (end.at < duration - 0.5) devlog.info("crossfade from", end.at.toFixed(1), "s of", duration.toFixed(1), "s:", end.outro ? "the rest is not music (SponsorBlock)" : "the rest is silence")
    reportListen("finished")
    void loadIndex(next!, { fade: true })
    return
  }
  // No crossfade: a song whose last part is not music moves on where it starts.
  // (A silent end is the engine's: the song ends there by itself.)
  if (end.outro && remaining <= 0) {
    crossfadeArmed = true
    devlog.info("sponsorblock:", currentTrack()?.videoId ?? "-", "skips the end from", end.at.toFixed(1), "s: not music")
    reportListen("finished")
    void advance(true)
  }
}

// ── Parts that are not music ────────────────────────────────────────────────
// SponsorBlock's "music_offtopic" segments: a music video's intro, skit or
// outro. Looked up in Rust (sponsor.rs: a 4-character hash prefix leaves the
// machine, nothing else), a moment after a song starts (a song skipped at once
// is never asked about) or as the next song is fetched ahead. During normal
// playback the playhead jumps over them; one the listener moved into
// themselves plays. Internal switch: localStorage "beatra.sponsorblock" = "off".

const OFFTOPIC_KEY = "beatra.sponsorblock"
const OFFTOPIC_DELAY_MS = 1500
/** Segments of songs looked up this session ([] when none). */
const offtopic = new Map<string, [number, number][]>()
/** Lookups under way, and songs whose lookup failed (and when: asked again after a while). */
const offtopicAsking = new Map<string, Promise<void>>()
const offtopicFailed = new Map<string, number>()
const OFFTOPIC_RETRY_MS = 10 * 60_000
let offtopicTimer = 0
/** Where the listener last moved the playhead in this song (null: they did not). */
let seekedTo: number | null = null
let lastJump = { at: 0, to: -1 }

function offtopicOn(): boolean {
  try {
    return localStorage.getItem(OFFTOPIC_KEY) !== "off"
  } catch {
    return true
  }
}

function lookUpOfftopic(videoId: string, durationSec: number | null): Promise<void> {
  const failed = offtopicFailed.get(videoId)
  if (!offtopicOn() || offtopic.has(videoId) || (failed && Date.now() - failed < OFFTOPIC_RETRY_MS)) return Promise.resolve()
  const running = offtopicAsking.get(videoId)
  if (running) return running
  const length = durationSec && Number.isFinite(durationSec) && durationSec > 0 ? durationSec : null
  const p = ipc
    .sponsorSegments(videoId, length)
    .then((segments) => {
      if (offtopic.size > 500) offtopic.clear()
      offtopic.set(videoId, segments.filter((s) => Array.isArray(s) && s.length === 2 && s.every(Number.isFinite) && s[1] > s[0]))
    })
    .catch((e) => {
      if (offtopicFailed.size > 200) offtopicFailed.clear()
      offtopicFailed.set(videoId, Date.now())
      devlog.info("sponsorblock:", videoId, "no answer:", errorCode(e))
    })
    .finally(() => offtopicAsking.delete(videoId))
  offtopicAsking.set(videoId, p)
  return p
}

function logOfftopic(videoId: string) {
  const segments = offtopic.get(videoId)
  if (segments?.length) devlog.info("sponsorblock:", videoId, "not music:", segments.map(([a, b]) => `${a.toFixed(1)}-${b.toFixed(1)} s`).join(", "))
}

/** The current song's segments, when they are to be skipped. */
function currentOfftopic(): [number, number][] {
  if (!offtopicOn() || adPlaying()) return []
  const id = currentTrack()?.videoId
  return (id && offtopic.get(id)) || []
}

/** The listener moved into this segment themselves: it plays. */
const chosen = (s: [number, number]) => seekedTo !== null && seekedTo >= s[0] && seekedTo < s[1]
/** The segment runs to the song's end. */
const toEnd = (s: [number, number], duration: number) => duration > 0 && s[1] >= duration - 2

/** Where a part that is not music starts and runs to the end, if one does. */
function outroStart(position: number, duration: number): number | null {
  for (const s of currentOfftopic()) {
    if (toEnd(s, duration) && !chosen(s) && position < s[1] && s[0] > 1) return s[0]
  }
  return null
}

/** During normal playback, the playhead entering a part that is not music jumps over it. */
function skipOfftopic(position: number, duration: number) {
  // Not in the middle of a crossfade (it would cut it short): right after it.
  if (switching || rescuing || out().paused || playerStore.get().loading || (!usingRemote && engine.fading)) return
  for (const s of currentOfftopic()) {
    if (position < s[0] || position >= s[1] - 0.25 || chosen(s) || toEnd(s, duration)) continue
    // Once: the playhead may report the old spot for a moment after the jump.
    const now = performance.now()
    if (lastJump.to === s[1] && now - lastJump.at < 2000) return
    lastJump = { at: now, to: s[1] }
    devlog.info("sponsorblock:", currentTrack()?.videoId ?? "-", `skips ${s[0].toFixed(1)}-${s[1].toFixed(1)} s (at ${position.toFixed(1)} s): not music`)
    jump(s[1])
    return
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
  markNetworkDown(`the download of ${payload.videoId} broke off`)
  // Maybe the network is gone: the app looks (and goes offline if so).
  networkFailed()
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
  else if (action === "shuffle") toggleShuffle()
  else if (action === "repeat") cycleRepeat()
  else if (action === "sync") {
    miniOpened = true
    loadMiniLyrics()
    broadcast(true)
  } else if (action === "bye") {
    // The mini player was hidden or closed: nothing goes out to it until it asks again ("sync").
    miniOpened = false
  }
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
  // Nothing of this session carries over to the next account: radio picks on the way, what was played, the order before shuffle.
  queueGen++
  refill = null
  played.clear()
  unshuffled = null
  failures = 0
  offlineSkips = 0
  crossfadeArmed = false
  switching = 0
  keptFading = keptCurrent = null
  keepDownloads()
  cancelWarm()
  clearDecks()
  stopAd()
  resumeAt = null
  if (forget) forgetSession()
  historyStore.set([])
  playerStore.set({ ...playerStore.get(), queue: [], index: -1, context: null, playing: false, loading: false, waiting: false, position: 0, duration: 0, downloaded: 0, liked: {} })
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
  context?: PlayContext | null
}

/** The saved second of the restored song, used when that song is first loaded. */
let resumeAt: { track: Track; position: number } | null = null
/** Saving starts only once the saved session (if any) was read back. */
let restored = false

const str = (v: unknown) => (typeof v === "string" ? v : null)
function cleanTrack(v: unknown): QueueTrack | null {
  if (!v || typeof v !== "object") return null
  const o = v as Record<string, unknown>
  const title = str(o.title)
  if (!title) return null
  const track: QueueTrack = {
    videoId: str(o.videoId),
    trackId: str(o.trackId),
    songId: str(o.songId),
    title,
    artist: str(o.artist),
    duration: typeof o.duration === "number" && Number.isFinite(o.duration) && o.duration > 0 ? o.duration : 0,
    artwork: str(o.artwork),
  }
  if (o.radio === true) track.radio = true
  if (o.queued === true) track.queued = true
  if (isLocalId(o.localId)) track.localId = o.localId
  return track
}

const CONTEXT_TYPES: readonly PlayContextType[] = ["playlist", "liked", "artist", "mix", "album", "search", "recent", "radio", "local", "recap"]
/** A saved (or passed in) context, checked: it becomes a link in the queue. */
export function cleanContext(v: unknown): PlayContext | null {
  if (!v || typeof v !== "object") return null
  const o = v as Record<string, unknown>
  const type = CONTEXT_TYPES.find((x) => x === o.type)
  const name = str(o.name)?.trim().slice(0, 200)
  if (!type || !name) return null
  const id = str(o.id)
  // Ids are the server's: letters, digits and a few marks, never a path.
  return id && /^[\w.:-]{1,128}$/.test(id) ? { type, id, name } : { type, name }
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
      context: s.context,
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
  queueGen++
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
    context: cleanContext(saved.context),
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
    // It could not be played: not over and over by itself. Play tries it again.
    if (!usingRemote && !engine.hasSource) {
      pushControls(false)
      broadcast(true)
      return
    }
    crossfadeArmed = false
    seekedTo = null
    void out().seek(0)
    // The song again: told to Beatra as a loop, not a new play.
    listen_ = newListen(currentTrack(), true)
    await out().play().catch(() => {})
    return
  }
  if (nextIndex == null) {
    const gen = queueGen
    await maybeRefill(true)
    const after = playerStore.get()
    // Another song or list was picked while the radio was asked: that one plays, it is not skipped.
    if (gen !== queueGen || after.index !== index) return
    if (after.index + 1 < after.queue.length) return loadIndex(after.index + 1, { auto })
    clearDecks()
    set({ playing: false })
    pushControls(false)
    broadcast(true)
    return
  }
  await loadIndex(nextIndex, { auto })
}

/** Ask the radio for more when two or fewer songs are left. */
function maybeRefill(force = false): Promise<void> {
  // One at a time; a forced one (Next on the last song) waits for the one under way.
  if (refill) return force ? refill : Promise.resolve()
  const s = playerStore.get()
  // Repeat one goes on to the radio when Next is pressed on the last song (force); repeat all goes around instead.
  if (!s.radio || s.repeat === "all" || (s.repeat === "one" && !force)) return Promise.resolve()
  const left = s.queue.length - 1 - s.index
  if (!force && left > 2) return Promise.resolve()
  const current = s.queue[s.index]
  // The radio is not seeded by the listener's own files: their names stay on this computer.
  // Offline it cannot be asked: it is, on the first song that starts once online.
  if (!current || isLocal(current) || isOffline()) return Promise.resolve()
  refill = fetchRadio(s, current, queueGen).finally(() => {
    refill = null
  })
  return refill
}

async function fetchRadio(s: PlayerState, current: Track, gen: number) {
  try {
    const recent = s.queue.slice(Math.max(0, s.index - 6), s.index + 1).reverse().filter((x) => !isLocal(x))
    const seeds = [current, ...recent.filter((x) => x !== current && !x.radio), ...recent.filter((x) => x !== current && x.radio)].slice(0, 8)
    const exclude = [...played, ...s.queue.map((x) => x.videoId).filter(Boolean)] as string[]
    const more = await api.radio(seeds, exclude, 6)
    // The queue was replaced meanwhile: these picks were for the one before.
    if (gen !== queueGen) return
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

/**
 * Plays `tracks` from `startIndex`. `context`: what they are (a playlist, an
 * artist…), shown as where the music plays from and linked back to it.
 */
export function playTracks(tracks: Track[], startIndex = 0, opts: { radio?: boolean; context?: PlayContext | null } = {}) {
  if (!tracks.length) return
  const s = playerStore.get()
  // A list played afresh: nothing in it was queued by hand.
  let queue: QueueTrack[] = tracks.map((x) => ((x as QueueTrack).queued ? { ...x, queued: undefined } : x))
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
  offlineSkips = 0
  queueGen++
  const context = cleanContext(opts.context)
  playerStore.set((p) => ({ ...p, queue, index: -1, context, radio: opts.radio ?? p.radio }))
  void loadIndex(index)
}

export function startRadio(seed: Track) {
  if (isLocal(seed)) return
  playTracks([seed], 0, { radio: true, context: { type: "radio", id: seed.videoId ?? undefined, name: seed.title } })
}

/** Where the listener's own queue ends: the songs they queued right after the current one. */
function queuedEnd(queue: QueueTrack[], index: number): number {
  let at = index + 1
  while (at < queue.length && queue[at].queued) at++
  return at
}

function enqueue(tracks: Track[], first: boolean) {
  if (!tracks.length) return
  const items: QueueTrack[] = tracks.map((x) => ({ ...x, radio: undefined, queued: true }))
  playerStore.set((s) => {
    if (s.index < 0) return { ...s, queue: items.map((x) => ({ ...x, queued: undefined })), index: -1, context: null }
    const queue = s.queue.slice()
    // Play next: right after this song. Add to queue: after what the listener
    // queued before, ahead of the rest of the list and the radio's picks.
    queue.splice(first ? s.index + 1 : queuedEnd(queue, s.index), 0, ...items)
    return { ...s, queue }
  })
  if (playerStore.get().index < 0) void loadIndex(0)
  else toast(t().addedToQueue)
}

export function playNext(track: Track) {
  enqueue([track], true)
}

/** Several songs (a selection), in their order, with one message: Play next or Add to queue. */
export function queueMany(tracks: Track[], next: boolean) {
  enqueue(tracks, next)
}

export function addToQueue(track: Track) {
  enqueue([track], false)
}

export function removeFromQueue(i: number) {
  playerStore.set((s) => {
    if (i <= s.index || i >= s.queue.length) return s
    const queue = s.queue.slice()
    queue.splice(i, 1)
    return { ...s, queue }
  })
}

/**
 * Clears what is still to come: `queued`, only the songs the listener queued;
 * `rest`, the rest of the list and the radio's picks (their queue stays);
 * nothing given, all of it.
 */
export function clearUpcoming(which?: "queued" | "rest") {
  playerStore.set((s) => {
    const kept = s.queue.slice(0, s.index + 1)
    if (!which) return { ...s, queue: kept }
    const after = s.queue.slice(s.index + 1).filter((x) => (which === "queued" ? !x.queued : !!x.queued))
    return { ...s, queue: [...kept, ...after] }
  })
}

/**
 * Plays the song at `i`. Jumping ahead in the list keeps what the listener
 * queued in between: it plays after the song jumped to.
 */
export function jumpTo(i: number) {
  const { queue, index } = playerStore.get()
  if (i === index || i < 0 || i >= queue.length) return
  if (i > index + 1) {
    const skipped = queue.slice(index + 1, i)
    const kept = skipped.filter((x) => x.queued)
    if (kept.length && !queue[i].queued) {
      const rest = skipped.filter((x) => !x.queued)
      const reordered = [...queue.slice(0, index + 1), ...rest, queue[i], ...kept, ...queue.slice(i + 1)]
      playerStore.set((s) => ({ ...s, queue: reordered }))
      void loadIndex(index + 1 + rest.length)
      return
    }
  }
  void loadIndex(i)
}

/**
 * Moves a song that is still to come from `from` to `to` (both after the
 * current one, the current index stays). Where it lands decides what it is:
 * among the songs the listener queued it joins their queue, among the radio's
 * picks it is one of them, anywhere else it is part of the list.
 */
export function moveInQueue(from: number, to: number) {
  playerStore.set((s) => {
    const { index } = s
    if (from === to || from <= index || to <= index || from >= s.queue.length || to >= s.queue.length) return s
    const queue = s.queue.slice()
    const [moved] = queue.splice(from, 1)
    const before = to - 1 > index ? queue[to - 1] : null
    const after = queue[to] ?? null
    const queued = before ? !!before.queued : !!(moved.queued || after?.queued)
    const radio = !queued && !!before?.radio && (!after || !!after.radio)
    queue.splice(to, 0, { ...moved, queued: queued || undefined, radio: radio || undefined })
    return { ...s, queue }
  })
}

/** Plays `track` now (a song from the History), keeping the queue as it is. */
export function playNow(track: Track) {
  const { index } = playerStore.get()
  if (index < 0) return playTracks([track], 0)
  playerStore.set((s) => {
    const queue = s.queue.slice()
    queue.splice(s.index + 1, 0, { ...track, radio: undefined, queued: undefined })
    return { ...s, queue }
  })
  void loadIndex(index + 1)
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
  // (The song is reported as skipped by the load that replaces it: with nothing to go on to, it plays on.)
  const { index, queue, repeat } = playerStore.get()
  if (index + 1 < queue.length) return loadIndex(index + 1)
  if (repeat === "all" && queue.length) return loadIndex(0)
  const gen = queueGen
  await maybeRefill(true)
  const after = playerStore.get()
  // Another song or list was picked while the radio was asked: that one stays.
  if (gen !== queueGen || after.index !== index) return
  if (after.index + 1 < after.queue.length) return loadIndex(after.index + 1)
  // Repeat one, at the end and without the radio: Next starts the list again.
  if (repeat === "one" && after.queue.length > 1) return loadIndex(0)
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
    seekedTo = position
    if (switching) seekOnLoad = position
    else resumeAt = position ? { track, position } : null
    set({ position })
    timeStore.set({ position, duration: timeStore.get().duration })
    return
  }
  // The listener's own spot: a part that is not music they moved into plays.
  seekedTo = Math.max(0, sec)
  jump(sec)
}

/** Moves the playhead (the listener's seek, or a part that is not music skipped). */
function jump(sec: number) {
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

/**
 * Shuffle mixes the rest of the list; the songs the listener queued stay next,
 * and the radio's picks stay last. Turned off, the list carries on in its own
 * order from the song playing, still after their queue, without the songs
 * taken out of it meanwhile.
 */
export function toggleShuffle() {
  playerStore.set((s) => {
    const shuffle = !s.shuffle
    if (s.index < 0) return { ...s, shuffle }
    const head = s.queue.slice(0, s.index + 1)
    const upcoming = s.queue.slice(s.index + 1)
    const mine = upcoming.filter((x) => x.queued)
    const picks = upcoming.filter((x) => !x.queued && x.radio)
    const list = upcoming.filter((x) => !x.queued && !x.radio)
    if (shuffle) {
      unshuffled = s.queue.filter((x) => !x.queued && !x.radio)
      return { ...s, shuffle, queue: [...head, ...mine, ...shuffled(list), ...picks] }
    }
    const original = unshuffled
    unshuffled = null
    const at = original ? original.findIndex((x) => sameTrack(x, s.queue[s.index])) : -1
    if (!original || at < 0) return { ...s, shuffle }
    // The songs still in the queue (not queued by hand), counted: a song in the list twice stays twice.
    const left = new Map<string, number>()
    for (const x of [...head.slice(0, -1), ...list]) left.set(trackKey(x), (left.get(trackKey(x)) ?? 0) + 1)
    const rest = original.slice(at + 1).filter((x) => {
      const n = left.get(trackKey(x)) ?? 0
      if (n > 0) left.set(trackKey(x), n - 1)
      return n > 0
    })
    // Songs that were not in the list when shuffle came on (none, normally) follow it.
    const known = new Set(original.map(trackKey))
    const others = list.filter((x) => !known.has(trackKey(x)))
    return { ...s, shuffle, queue: [...head, ...mine, ...rest, ...others, ...picks] }
  })
  pushControls(playerStore.get().playing)
}

export function cycleRepeat() {
  playerStore.set((s) => ({ ...s, repeat: s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off" }))
  pushControls(playerStore.get().playing)
}

export function toggleRadio() {
  set({ radio: !playerStore.get().radio })
  void maybeRefill()
}

/**
 * Like toggles. Taking a like back is "unlike": the song leaves Liked Songs and
 * nothing else (it is not "not for me", which keeps it out of mixes and radio).
 */
export async function like(track: Track | null = currentTrack()) {
  // A local song has no place in the account's Liked Songs.
  if (!track || isLocal(track)) return
  const id = await ensureVideoId(track)
  if (!id) return
  const was = !!playerStore.get().liked[id]
  playerStore.set((s) => ({ ...s, liked: { ...s.liked, [id]: !was } }))
  broadcast(true)
  pushControls(playerStore.get().playing)
  try {
    // How far into it, only for the song playing now: a like from a list is not a listen.
    const listen = sameTrack(track, currentTrack()) ? Math.round(out().position) : 0
    if (!was) await api.feedback(id, "like", listen)
    else
      await api.feedback(id, "unlike", listen).catch((e) => {
        // A server from before "unlike" knew only this way to take a like back.
        if (e instanceof ApiError && e.status === 400) return api.feedback(id, "dislike", listen)
        throw e
      })
    if (!was) toast(t().likedToast)
  } catch (e) {
    // Offline the heart goes back and says why (a like is never kept as if the server had it).
    if (isOfflineError(e)) toast(t().offlineAction)
    playerStore.set((s) => ({ ...s, liked: { ...s.liked, [id]: was } }))
    broadcast(true)
    pushControls(playerStore.get().playing)
  }
}

export async function notForMe(track: Track) {
  if (isLocal(track)) return
  const id = await ensureVideoId(track)
  if (!id) return
  playerStore.set((s) => ({ ...s, liked: { ...s.liked, [id]: false } }))
  pushControls(playerStore.get().playing)
  const told = await api.feedback(id, "dislike", sameTrack(track, currentTrack()) ? Math.round(out().position) : 0).then(
    () => true,
    (e) => !isOfflineError(e),
  )
  toast(told ? t().dislikedToast : t().offlineAction)
  // The same song, even as another copy of it (from Home, Search or another list).
  if (sameTrack(track, currentTrack())) {
    // The dislike above already told the server: the skip that follows is not written twice.
    if (sameTrack(listen_.track, track)) listen_.notForMe = true
    void next()
  }
}

/** Known likes (from the Liked Songs list), so hearts show without a lookup per song. */
export function markLiked(ids: string[]) {
  playerStore.set((s) => {
    const fresh = ids.filter((id) => !(id in s.liked))
    // Already known (Liked Songs loads page by page, and again on every visit): nothing to draw again.
    if (!fresh.length) return s
    const liked = { ...s.liked }
    for (const id of fresh) liked[id] = true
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

let appliedEq = ""
let appliedFx = ""
let appliedVolume: number | null = null

export function applyAudioSettings() {
  const s = settingsStore.get()
  if (!s) return
  // Without custom EQ in the plan, the presets still work; hand-set bands play flat.
  const bands = planStore.get().limits.customEq || s.eqPreset in EQ_PRESETS ? s.eqBands : EQ_PRESETS.flat
  // Every setting change comes here (the volume too): the equalizer is told only when it changes.
  const eq = `${s.eqEnabled}:${bands.join(",")}`
  if (eq !== appliedEq) {
    appliedEq = eq
    engine.setEq(s.eqEnabled, bands)
  }
  // Sound effects only when the plan includes them; the choice stays saved either way.
  const fxMode = planStore.get().limits.effects && isFxMode(s.fxMode) ? s.fxMode : "off"
  const fxAmount = Number.isFinite(s.fxAmount) ? s.fxAmount : FX_DEFAULT_AMOUNT
  const fx = `${fxMode}:${fxAmount}`
  if (fx !== appliedFx) {
    appliedFx = fx
    engine.setFx(fxMode, fxAmount)
  }
  if (normalizeOn !== null && normalizeOn !== s.normalize) engine.setTrackGain(s.normalize ? normalizeGainDb(currentLoudness) : 0)
  normalizeOn = s.normalize
  // The saved volume, only when it changes: any other setting (or the plan) coming in
  // must not put back a volume the sleep timer is fading down, or one just dragged and not yet saved.
  if (s.volume !== appliedVolume) {
    appliedVolume = s.volume
    if (!playerStore.get().muted) {
      engine.setVolume(s.volume)
      remote.setVolume(s.volume)
    }
    set({ volume: s.volume })
  }
}

settingsStore.subscribe(applyAudioSettings)
// Show my own files on Discord, turned on or off: Discord hears it now, not at the next song.
settingsStore.subscribe(() => pushControls(playerStore.get().playing))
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

// The page going away (a reload; on a quit Rust keeps the song itself, see
// reportProgress): heard up to here, not skipped.
window.addEventListener("beforeunload", () => reportListen("quit"))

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
