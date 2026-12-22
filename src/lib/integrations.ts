import { currentTrack, playerStore, timeStore } from "../player/player"
import { adStore } from "../player/ads"
import { api } from "./api"
import { authStore, isOffline, settingsStore } from "./app"
import { integrationsIpc, type LastfmTrack, type ListenBrainzTrack, type NowPlayingFileReport } from "./ipc"
import { lastfmStore, watchLastfm } from "./lastfm"
import { LASTFM_MIN_SEC, ListenTracker } from "./scrobble-core"
import { lyricsOffsetKey } from "./lyricsOffset"
import type { Track } from "./types"

/**
 * Settings → Integrations, while the app runs: what the player does goes to
 * ListenBrainz and Last.fm (when connected and on) and to the now playing
 * files (when on).
 * Both only watch the player's stores; Rust does the sending and the writing.
 * Nothing is reported while an option is off.
 *
 * Signed in, the song that plays also shows live on the listener's web
 * profile, as the bot's and the web player's do; whether others see it is the
 * profile's privacy settings' to say. The listener's own files never go.
 */

let started = false

function lbTrack(track: Track, duration: number): ListenBrainzTrack {
  return { title: track.title, artist: track.artist, album: null, duration: duration || track.duration || 0, videoId: track.videoId }
}

function lfTrack(track: Track, duration: number): LastfmTrack {
  return { title: track.title, artist: track.artist, album: null, duration: duration || track.duration || 0 }
}

/** The position alone goes to the files at most this often. */
const FILE_EVERY_MS = 1000

/** While a song plays the profile hears of it again this often (the server forgets it after 150 s). */
const PROFILE_EVERY_MS = 60_000
/** A change waits this long, so quick skipping sends only the song it stops at. */
const PROFILE_SETTLE_MS = 1500
/** After a failed send, the next try. */
const PROFILE_RETRY_MS = 20_000
/** The position moved this far from where it should be (a seek): told again. */
const PROFILE_SEEK_SEC = 10

export function startIntegrations() {
  if (started) return
  started = true

  // ── ListenBrainz ──
  const tracker = new ListenTracker()
  const scrobble = () => {
    if (!settingsStore.get()?.listenbrainzEnabled) return
    const track = currentTrack()
    const { position, duration } = timeStore.get()
    const playing = playerStore.get().playing && !adStore.get()
    const events = tracker.update({ key: track ? lyricsOffsetKey(track) : null, position, duration: duration || track?.duration || 0, playing, now: Date.now() })
    if (!track) return
    for (const e of events) {
      const info = lbTrack(track, duration)
      if (e.type === "playingNow") void integrationsIpc.listenbrainzPlayingNow(info).catch(() => {})
      else void integrationsIpc.listenbrainzListen(info, Math.floor(e.startedAt / 1000)).catch(() => {})
    }
  }

  // ── Last.fm (through Beatra's server; only tracks longer than 30 seconds count) ──
  watchLastfm()
  const lfTracker = new ListenTracker({ minDuration: LASTFM_MIN_SEC })
  const scrobbleLastfm = () => {
    const lf = lastfmStore.get()
    if (!lf?.available || !lf.connected || !settingsStore.get()?.lastfmEnabled) return
    const track = currentTrack()
    const { position, duration } = timeStore.get()
    const playing = playerStore.get().playing && !adStore.get()
    const events = lfTracker.update({ key: track ? lyricsOffsetKey(track) : null, position, duration: duration || track?.duration || 0, playing, now: Date.now() })
    if (!track) return
    for (const e of events) {
      const info = lfTrack(track, duration)
      // A refused connection keeps its scrobbles for after reconnecting; now playing waits.
      if (e.type === "playingNow") {
        if (!lf.invalid) void integrationsIpc.lastfmNowPlaying(info).catch(() => {})
      } else void integrationsIpc.lastfmScrobble(info, Math.floor(e.startedAt / 1000)).catch(() => {})
    }
  }

  // ── The now playing files ──
  let lastShape = ""
  let lastSent = 0
  let wasOn = false
  const writeFile = () => {
    const on = !!settingsStore.get()?.nowPlayingFileEnabled
    if (!on) {
      wasOn = false
      return
    }
    const track = currentTrack()
    const { position, duration } = timeStore.get()
    const report: NowPlayingFileReport = {
      title: track?.title ?? "",
      artist: track?.artist ?? null,
      album: null,
      artwork: track?.artwork ?? null,
      duration: duration || track?.duration || 0,
      position,
      playing: playerStore.get().playing,
      stopped: !track,
    }
    const settings = settingsStore.get()
    // A new song, play or pause, or another template or folder: at once; the position alone, once a second.
    const shape = JSON.stringify({ ...report, position: 0, f: settings?.nowPlayingFormat, d: settings?.nowPlayingDir })
    const now = Date.now()
    if (wasOn && shape === lastShape && now - lastSent < FILE_EVERY_MS) return
    wasOn = true
    lastShape = shape
    lastSent = now
    void integrationsIpc.nowPlayingFileUpdate(report).catch(() => {})
  }

  // ── The live card on the web profile ──
  // What the server was last told: the song's key, or "" for nothing playing.
  let told = ""
  let toldAt = 0
  let toldPos = 0
  let nextTry = 0
  let settle: ReturnType<typeof setTimeout> | null = null
  let sending = false
  const profileSong = () => {
    const auth = authStore.get()
    if (!auth.ready || !auth.signedIn || isOffline()) return null
    const track = currentTrack()
    if (!track?.videoId || track.localId || !playerStore.get().playing || adStore.get()) return null
    const { position, duration } = timeStore.get()
    return { videoId: track.videoId, title: track.title, artist: track.artist, duration: duration || track.duration || 0, position }
  }
  const profileKey = (song: ReturnType<typeof profileSong>) => (song ? song.videoId + "\n" + song.title : "")
  const sendProfile = () => {
    settle = null
    // One at a time: the change that came meanwhile goes right after.
    if (sending) {
      settle = setTimeout(sendProfile, 500)
      return
    }
    const song = profileSong()
    const key = profileKey(song)
    // Nothing playing and nothing told: nothing to take off. Signed out or offline, it cannot be sent anyway.
    if (!key && !told) return
    const auth = authStore.get()
    if (!auth.signedIn || isOffline()) {
      told = ""
      return
    }
    sending = true
    const at = Date.now()
    api
      .nowPlaying(song)
      .then(() => {
        told = key
        toldAt = at
        toldPos = song?.position ?? 0
        nextTry = 0
      })
      .catch(() => {
        nextTry = Date.now() + PROFILE_RETRY_MS
      })
      .finally(() => {
        sending = false
      })
  }
  const reportProfile = () => {
    const song = profileSong()
    const key = profileKey(song)
    const now = Date.now()
    let due = key !== told
    if (!due && song) {
      // The same song still playing: once a minute, or at once after a seek.
      const expected = toldPos + (now - toldAt) / 1000
      due = now - toldAt >= PROFILE_EVERY_MS || Math.abs(song.position - expected) > PROFILE_SEEK_SEC
    }
    if (!due || now < nextTry) {
      if (!due && settle) {
        clearTimeout(settle)
        settle = null
      }
      return
    }
    if (!settle) settle = setTimeout(sendProfile, key !== told ? PROFILE_SETTLE_MS : 0)
  }

  const onChange = () => {
    scrobble()
    scrobbleLastfm()
    writeFile()
    reportProfile()
  }
  playerStore.subscribe(onChange)
  timeStore.subscribe(onChange)
  adStore.subscribe(onChange)
  settingsStore.subscribe(onChange)
  lastfmStore.subscribe(onChange)
  authStore.subscribe(onChange)
  onChange()
}
