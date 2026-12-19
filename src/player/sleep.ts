import { createStore } from "../lib/store"
import { settingsStore } from "../lib/app"
import { planStore } from "../lib/plan"
import { currentTrack, pause, playerStore, setVolume, timeStore } from "./player"

/**
 * The sleep timer: after a number of minutes, or at the end of the song that
 * is playing, the music fades out over about ten seconds and pauses; then the
 * volume goes back to where it was. Kept only while the app runs. Uses only
 * the player's public controls.
 */

export type SleepChoice = number | "end"

export interface SleepState {
  mode: "off" | "time" | "end"
  /** Mode "time": when it stops (ms since epoch), and the minutes chosen. */
  endsAt: number | null
  minutes: number | null
  /** The volume is going down. */
  fading: boolean
}

export const SLEEP_MINUTES = [15, 30, 45, 60, 90] as const
const FADE_MS = 10_000
const STEP_MS = 200

export const sleepStore = createStore<SleepState>({ mode: "off", endsAt: null, minutes: null, fading: false })

let ticker: number | undefined
/** The fade under way; `index` is the song it is to end (mode "end" only). */
let fade: { from: number; started: number; length: number; last: number; index: number | null } | null = null

export function setSleepTimer(choice: SleepChoice | null) {
  stopFade(true)
  window.clearInterval(ticker)
  ticker = undefined
  if (choice == null) {
    sleepStore.set({ mode: "off", endsAt: null, minutes: null, fading: false })
    return
  }
  sleepStore.set(choice === "end" ? { mode: "end", endsAt: null, minutes: null, fading: false } : { mode: "time", endsAt: Date.now() + choice * 60_000, minutes: choice, fading: false })
  ticker = window.setInterval(tick, 500)
}

/** Seconds until it stops, as far as known (null: off, or a song of unknown length). */
export function sleepRemaining(s: SleepState = sleepStore.get(), now = Date.now()): number | null {
  if (s.mode === "time" && s.endsAt != null) return Math.max(0, (s.endsAt - now) / 1000)
  if (s.mode === "end") {
    const { position, duration } = timeStore.get()
    return duration > 0 ? Math.max(0, duration - position - crossfadeLead()) : null
  }
  return null
}

/** With crossfade the next song starts this long before the end: the timer stops before that. */
function crossfadeLead(): number {
  return planStore.get().limits.crossfade ? (settingsStore.get()?.crossfadeSec ?? 0) : 0
}

function tick() {
  const s = sleepStore.get()
  if (s.mode === "off") return
  if (fade) return // stepped by the faster timer below
  const playing = playerStore.get().playing
  if (s.mode === "time") {
    const left = (s.endsAt ?? 0) - Date.now()
    if (left > FADE_MS) return
    // Time is up while nothing plays: nothing to stop.
    if (!playing) return setSleepTimer(null)
    return startFade(Math.max(STEP_MS, left))
  }
  // End of the song: the fade ends where the song (or its crossfade) does.
  const left = sleepRemaining(s)
  if (!playing || left == null || left * 1000 > FADE_MS) return
  startFade(Math.max(STEP_MS, left * 1000))
}

function startFade(length: number) {
  const { volume, muted, index } = playerStore.get()
  // Muted: nothing to fade; it just pauses.
  if (muted || volume <= 0) return finish(null)
  fade = { from: volume, started: Date.now(), length, last: volume, index: sleepStore.get().mode === "end" ? index : null }
  sleepStore.set((s) => ({ ...s, fading: true }))
}

function stepFade() {
  if (!fade) return
  const p = playerStore.get()
  // The listener moved the volume or muted: they are awake. The timer is off, their volume stays.
  if (Math.abs(p.volume - fade.last) > 0.001 || p.muted) {
    stopFade(false)
    return setSleepTimer(null)
  }
  // Paused meanwhile (by the listener, or the queue ran out): the volume goes back.
  if (!p.playing && !p.waiting) return setSleepTimer(null)
  const progress = (Date.now() - fade.started) / fade.length
  // "End of this song" and the next song came (sooner than the length said): stop now.
  if (progress >= 1 || (fade.index != null && p.index !== fade.index)) return finish(fade.from)
  // Even to the ear: quiet steps get smaller towards the end.
  const v = fade.from * (1 - progress) ** 2
  fade.last = v
  setVolume(v)
}

/** Stops a fade; `restore` puts the volume back. */
function stopFade(restore: boolean) {
  if (fade && restore) setVolume(fade.from)
  fade = null
}

function finish(volume: number | null) {
  fade = null
  window.clearInterval(ticker)
  ticker = undefined
  sleepStore.set({ mode: "off", endsAt: null, minutes: null, fading: false })
  if (currentTrack()) pause()
  // Back to the volume it was, once the pause has taken (silent by then).
  if (volume != null) window.setTimeout(() => setVolume(volume), 400)
}

// Faster than the half-second tick while fading.
let fastTimer: number | undefined
sleepStore.subscribe(() => {
  const fading = sleepStore.get().fading
  if (fading && fastTimer === undefined) fastTimer = window.setInterval(stepFade, STEP_MS)
  if (!fading && fastTimer !== undefined) {
    window.clearInterval(fastTimer)
    fastTimer = undefined
  }
})
