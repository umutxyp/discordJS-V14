import { useEffect, useRef, type RefObject } from "react"
import { BeatFollower } from "../lib/beat-core"
import { meter } from "../player/player"
import { ipc } from "../lib/ipc"
import { appVisibility } from "../lib/visibility"
import { powerStore, watchFrame } from "../lib/power"
import { isScrolling, onScrolling } from "../lib/scrolling"
import type { Settings } from "../lib/types"

export type CoverMotion = Settings["coverMotion"]
export const COVER_MOTIONS: readonly CoverMotion[] = ["still", "pulse", "glow", "vinyl"]

export function isCoverMotion(v: unknown): v is CoverMotion {
  return typeof v === "string" && (COVER_MOTIONS as readonly string[]).includes(v)
}

/** The system asks for less motion: the cover keeps still whatever was chosen. */
export function prefersLessMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
}

let meterOn = false
const meterUsers = new Set<object>()
/**
 * The native engine reports quicker, with the low end, only while a beat is
 * drawn: here, and focus mode's glow (ui/FocusMode.tsx), each as `user`. On
 * while either wants it, so one closing does not stop the other's.
 */
export function wantMeter(user: object, on: boolean) {
  if (on) meterUsers.add(user)
  else meterUsers.delete(user)
  const want = meterUsers.size > 0
  if (want === meterOn) return
  meterOn = want
  void ipc.audioMeter(want).catch(() => {})
}

/**
 * The big cover's beat in Now Playing ("pulse" and "glow"): on each frame the
 * low end of the music (the peak, on the native engine) goes through a
 * BeatFollower and the result goes straight to the elements' style, without
 * React. The loop runs only while the view is open, the music plays and the
 * window is in view; it then eases the cover back to rest and stops. While the
 * listener scrolls (the lyrics, the songs up next) the cover rests too, so
 * every frame goes to the scrolling, and it picks the beat up again after.
 * "still" and "vinyl" (a CSS animation) run nothing here.
 */
export function useCoverBeat(motion: CoverMotion, playing: boolean, beat: RefObject<HTMLElement | null>, glow: RefObject<HTMLElement | null>) {
  const follower = useRef(new BeatFollower())
  useEffect(() => {
    const beatEl = beat.current
    const clear = () => {
      if (beatEl) beatEl.style.transform = ""
      if (glow.current) {
        glow.current.style.opacity = ""
        glow.current.style.transform = ""
      }
    }
    if ((motion !== "pulse" && motion !== "glow") || prefersLessMotion() || !beatEl) {
      clear()
      return
    }
    const f = follower.current
    let frame = 0
    let last = performance.now()
    let running = playing && !appVisibility.hidden && !isScrolling()
    if (running) f.reset()

    const draw = (v: number) => {
      if (motion === "pulse") {
        beatEl.style.transform = v > 0 ? `scale(${(1 + v * 0.06).toFixed(4)})` : ""
      } else if (glow.current) {
        glow.current.style.opacity = (0.3 + v * 0.7).toFixed(3)
        glow.current.style.transform = `scale(${(0.9 + v * 0.22).toFixed(4)})`
      }
    }
    // A modest device draws the beat at 30 frames a second.
    const minDt = powerStore.get() === "lite" ? 30 : 0
    const tick = (now: number) => {
      frame = 0
      const dt = now - last
      if (dt < minDt) {
        frame = requestAnimationFrame(tick)
        return
      }
      last = now
      if (running && !minDt) watchFrame(dt)
      let v: number
      if (running) {
        const bass = meter.bass
        v = f.step(bass >= 0 ? bass : meter.level, dt)
      } else {
        v = f.decay(dt)
      }
      draw(v)
      // On while playing; once stopped, only until the cover is back at rest.
      if (running || v > 0) frame = requestAnimationFrame(tick)
    }
    const start = () => {
      if (!frame) {
        last = performance.now()
        frame = requestAnimationFrame(tick)
      }
    }
    // Out of view (minimized, hidden in the tray, another tab of the system):
    // no frames at all; back in view, it picks up where the music is.
    const onVisibility = () => {
      running = playing && !appVisibility.hidden && !isScrolling()
      wantMeter(f, playing && !appVisibility.hidden)
      if (appVisibility.hidden) {
        cancelAnimationFrame(frame)
        frame = 0
        f.reset()
        draw(0)
      } else if (running) {
        f.reset()
        start()
      }
    }
    // Scrolling: the cover eases to rest (the loop stops once it is there);
    // afterwards the beat goes on from the music as it is then.
    const offScrolling = onScrolling(() => {
      running = playing && !appVisibility.hidden && !isScrolling()
      if (running) start()
    })
    appVisibility.addEventListener("visibilitychange", onVisibility)
    wantMeter(f, playing && !appVisibility.hidden)
    start()
    return () => {
      offScrolling()
      appVisibility.removeEventListener("visibilitychange", onVisibility)
      wantMeter(f, false)
      cancelAnimationFrame(frame)
      clear()
    }
  }, [motion, playing, beat, glow])
}
