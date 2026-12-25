import { createStore } from "../lib/store"
import { ipc } from "../lib/ipc"
import { planStore } from "../lib/plan"
import { isOffline, settingsStore } from "../lib/app"
import { langStore } from "../lib/i18n"

/**
 * Short voice ads between songs, only when the server says so: Premium mode on
 * for the listener's country, no Premium, ads switched on in the admin panel.
 * The first song of a session and then at most one every `intervalMinutes`.
 *
 * The server decides whether an ad is due (POST ad/next), hands out the
 * recording, and accepts "finished" (POST ad/complete) only after the ad's
 * length has really passed. When ads were skipped it answers Beatra's own
 * services with 402 "ad_required"; `adRequired()` then plays one at once.
 * An ad never leaves the player broken: if it cannot play, the music goes on.
 */

export interface AdState {
  remaining: number
  duration: number
  paused: boolean
}

export const adStore = createStore<AdState | null>(null)

const AUDIO_PREFIX = "https://beatra.app/api/desktop/v1/ad/audio/"
let lastAdAt = 0
let sessionStarted = false
let forced = false
let running: Promise<void> | null = null
let audio: HTMLAudioElement | null = null

function due(): boolean {
  const ads = planStore.get().ads
  if (!ads) return false
  if (forced) return true
  if (!sessionStarted) {
    if (ads.firstPlay) return true
    // No ad on the first song: the interval starts now.
    sessionStarted = true
    lastAdAt = Date.now()
    return false
  }
  return Date.now() - lastAdAt >= ads.intervalMinutes * 60_000
}

/** Plays an ad first if one is due; resolves when it is over (or there was none). */
export function playAdIfDue(videoId: string | null): Promise<void> {
  if (running) return running
  // Offline an ad can neither be asked for nor streamed: the song (from disk) starts at once.
  if (isOffline()) return Promise.resolve()
  if (!due()) {
    sessionStarted = true
    return Promise.resolve()
  }
  running = run(videoId).finally(() => {
    running = null
    sessionStarted = true
  })
  return running
}

/** Resolves when an ad under way (asked for, or playing) is over; at once when there is none. Asks for none. */
export function adOver(): Promise<void> {
  return running ?? Promise.resolve()
}

/** The server turned a request down until an ad is heard: play one now. */
export function adRequired(): Promise<void> {
  forced = true
  return playAdIfDue(null)
}

export function adPlaying(): boolean {
  return adStore.get() !== null
}

let cancelAd: (() => void) | null = null

/** Ends a playing ad at once, unheard (the listener signed out, say). */
export function stopAd() {
  cancelAd?.()
}

export function toggleAd() {
  if (!audio) return
  if (audio.paused) void audio.play().catch(() => {})
  else audio.pause()
}

async function run(videoId: string | null): Promise<void> {
  // The ad is spoken in the app's language (none when there is no recording in it).
  const body = videoId ? { videoId, locale: langStore.get() } : { locale: langStore.get() }
  const res = await ipc.api("POST", "/api/desktop/v1/ad/next", { body }).catch(() => null)
  const ad = res && res.status === 200 ? res.data?.ad : null
  if (!ad) {
    // Nothing due on the server's clock (an ad was heard recently, maybe in
    // an earlier session): look again in five minutes rather than every song.
    if (res?.status === 200) {
      forced = false
      const interval = (planStore.get().ads?.intervalMinutes ?? 30) * 60_000
      lastAdAt = Date.now() - Math.max(0, interval - 5 * 60_000)
    }
    return
  }
  const url = typeof ad.audioUrl === "string" && ad.audioUrl.startsWith(AUDIO_PREFIX) && ad.audioUrl.length < 400 ? ad.audioUrl : null
  const nonce = typeof ad.nonce === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(ad.nonce) ? ad.nonce : null
  const duration = Number(ad.durationSec)
  if (!url || !nonce || !Number.isFinite(duration) || duration <= 0 || duration > 120) return

  const heard = await listen(url, duration)
  if (!heard) return
  for (let attempt = 0; attempt < 3; attempt++) {
    const done = await ipc.api("POST", "/api/desktop/v1/ad/complete", { body: { nonce } }).catch(() => null)
    if (done?.status === 200) {
      lastAdAt = Date.now()
      forced = false
      return
    }
    if (done?.data?.error !== "too_early") return
    await new Promise((r) => setTimeout(r, 1500))
  }
}

/** Plays the recording; true when it was heard to the end. */
function listen(url: string, duration: number): Promise<boolean> {
  return new Promise((resolve) => {
    const el = new Audio()
    audio = el
    el.preload = "auto"
    const vol = Math.max(0.3, settingsStore.get()?.volume ?? 1)
    el.volume = vol * vol
    let finished = false
    const finish = (heard: boolean) => {
      if (finished) return
      finished = true
      clearTimeout(guard)
      el.pause()
      el.removeAttribute("src")
      el.load()
      audio = null
      cancelAd = null
      adStore.set(null)
      resolve(heard)
    }
    cancelAd = () => finish(false)
    // However it goes, the music comes back: a stalled ad ends on its own.
    let guard = setTimeout(() => finish(false), (duration + 45) * 1000)
    // Every listener checks `finished`: clearing the element at the end (load()
    // below) fires one more timeupdate, which used to put the ad back on the
    // player bar for good, over the song that followed.
    el.addEventListener("timeupdate", () => {
      if (finished) return
      const total = Number.isFinite(el.duration) ? el.duration : duration
      adStore.set({ remaining: Math.max(0, Math.ceil(total - el.currentTime)), duration: Math.round(total), paused: el.paused })
    })
    el.addEventListener("pause", () => {
      if (finished) return
      clearTimeout(guard)
      adStore.set((s) => (s ? { ...s, paused: true } : s))
    })
    el.addEventListener("play", () => {
      if (finished) return
      adStore.set((s) => (s ? { ...s, paused: false } : s))
      // Paused ads do not time out; the guard restarts on play.
      clearTimeout(guard)
      guard = setTimeout(() => finish(false), (duration + 45) * 1000)
    })
    el.addEventListener("ended", () => finish(true))
    el.addEventListener("error", () => finish(false))
    adStore.set({ remaining: Math.ceil(duration), duration: Math.round(duration), paused: false })
    el.src = url
    el.play().catch(() => finish(false))
  })
}
