import { createStore } from "../lib/store"
import { settingsStore } from "../lib/app"
import { planStore } from "../lib/plan"
import { currentTrack, pause, playerStore, setVolume, timeStore } from "./player"
import { FADE_STEP_MS, SLEEP_OFF, fadeLevel, sleepRemaining as remaining, sleepState, sleepStep, type SleepChoice, type SleepState } from "../lib/sleepTimer"

/**
 * The sleep timer: after a number of minutes, or at the end of the song that
 * is playing, the music fades out over about ten seconds and pauses; then the
 * volume goes back to where it was. Kept only while the app runs. Uses only
 * the player's public controls; the rules themselves are src/lib/sleepTimer.ts.
 */

export { SLEEP_MINUTES, type SleepChoice, type SleepState } from "../lib/sleepTimer"
const STEP_MS = FADE_STEP_MS

export const sleepStore = createStore<SleepState>(SLEEP_OFF)

let ticker: number | undefined
/** The fade under way; `index` is the song it is to end (mode "end" only). */
let fade: { from: number; started: number; length: number; last: number; index: number | null } | null = null

export function setSleepTimer(choice: SleepChoice | null) {
  stopFade(true)
  window.clearInterval(ticker)
  ticker = undefined
  sleepStore.set(sleepState(choice, Date.now()))
  if (choice == null) return
  ticker = window.setInterval(tick, 500)
}

/** Seconds until it stops, as far as known (null: off, or a song of unknown length). */
export function sleepRemaining(s: SleepState = sleepStore.get(), now = Date.now()): number | null {
  return remaining(s, now, timeStore.get(), crossfadeLead())
}

/** With crossfade the next song starts this long before the end: the timer stops before that. */
function crossfadeLead(): number {
  return planStore.get().limits.crossfade ? (settingsStore.get()?.crossfadeSec ?? 0) : 0
}

function tick() {
  if (fade) return // stepped by the faster timer below
  // "End of this song": the fade ends where the song (or its crossfade) does.
  const step = sleepStep(sleepStore.get(), Date.now(), timeStore.get(), playerStore.get().playing, crossfadeLead())
  if (step.action === "off") setSleepTimer(null)
  else if (step.action === "fade") startFade(step.ms)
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
  const v = fadeLevel(fade.from, progress)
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
  sleepStore.set(SLEEP_OFF)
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
