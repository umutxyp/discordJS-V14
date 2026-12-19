import { currentTrack, playerStore, timeStore } from "../player/player"
import { adStore } from "../player/ads"
import { settingsStore } from "./app"
import { integrationsIpc, type ListenBrainzTrack, type NowPlayingFileReport } from "./ipc"
import { ListenTracker } from "./scrobble-core"
import { lyricsOffsetKey } from "./lyricsOffset"
import type { Track } from "./types"

/**
 * Settings → Integrations, while the app runs: what the player does goes to
 * ListenBrainz (when connected and on) and to the now playing files (when on).
 * Both only watch the player's stores; Rust does the sending and the writing.
 * Nothing is reported while an option is off.
 */

let started = false

function lbTrack(track: Track, duration: number): ListenBrainzTrack {
  return { title: track.title, artist: track.artist, album: null, duration: duration || track.duration || 0, videoId: track.videoId }
}

/** The position alone goes to the files at most this often. */
const FILE_EVERY_MS = 1000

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

  const onChange = () => {
    scrobble()
    writeFile()
  }
  playerStore.subscribe(onChange)
  timeStore.subscribe(onChange)
  adStore.subscribe(onChange)
  settingsStore.subscribe(onChange)
  onChange()
}
