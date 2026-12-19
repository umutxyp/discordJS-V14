/**
 * The sleep timer's rules, apart from the player so they can be tested: when
 * the fade starts, how long is left, and how loud each step of the fade is.
 * src/player/sleep.ts runs them against the player. Nothing here is kept
 * across restarts.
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
/** The music fades out over the last this many milliseconds. */
export const FADE_MS = 10_000
/** A fade is never shorter than one step of it. */
export const FADE_STEP_MS = 200

export const SLEEP_OFF: SleepState = { mode: "off", endsAt: null, minutes: null, fading: false }

export function sleepState(choice: SleepChoice | null, now: number): SleepState {
  if (choice == null) return SLEEP_OFF
  if (choice === "end") return { mode: "end", endsAt: null, minutes: null, fading: false }
  return { mode: "time", endsAt: now + choice * 60_000, minutes: choice, fading: false }
}

/**
 * Seconds until it stops, as far as known (null: off, or a song of unknown
 * length). `lead`: with crossfade the next song starts this many seconds
 * before the end, so "end of this song" stops that much sooner.
 */
export function sleepRemaining(s: SleepState, now: number, time: { position: number; duration: number }, lead = 0): number | null {
  if (s.mode === "time" && s.endsAt != null) return Math.max(0, (s.endsAt - now) / 1000)
  if (s.mode === "end") return time.duration > 0 ? Math.max(0, time.duration - time.position - lead) : null
  return null
}

export type SleepStep = { action: "wait" } | { action: "off" } | { action: "fade"; ms: number }

/**
 * What the timer does now: keep waiting, turn itself off (time ran out while
 * nothing played), or start the fade, lasting `ms` (to the stopping point).
 */
export function sleepStep(s: SleepState, now: number, time: { position: number; duration: number }, playing: boolean, lead = 0): SleepStep {
  if (s.mode === "off" || s.fading) return { action: "wait" }
  const left = sleepRemaining(s, now, time, lead)
  if (s.mode === "time") {
    const ms = (left ?? 0) * 1000
    if (ms > FADE_MS) return { action: "wait" }
    // Time is up while nothing plays: nothing to stop.
    if (!playing) return { action: "off" }
    return { action: "fade", ms: Math.max(FADE_STEP_MS, ms) }
  }
  if (!playing || left == null || left * 1000 > FADE_MS) return { action: "wait" }
  return { action: "fade", ms: Math.max(FADE_STEP_MS, left * 1000) }
}

/** The volume `progress` (0..1) into a fade from `from`: even to the ear, quieter steps get smaller. */
export function fadeLevel(from: number, progress: number): number {
  const p = Math.min(1, Math.max(0, progress))
  return from * (1 - p) ** 2
}
