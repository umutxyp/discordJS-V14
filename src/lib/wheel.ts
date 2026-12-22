/**
 * Smooth scrolling for a clicking mouse wheel on macOS (see wheel-core.ts for
 * why and how a wheel is told from a trackpad). Elsewhere the system does it:
 * WebView2 on Windows glides on its own, and on Linux WebKitGTK's own smooth
 * scrolling is turned on (windows.rs).
 *
 * A wheel's event is taken over (preventDefault) and the scroller under the
 * pointer glides to where the steps add up to, frame by frame. A trackpad's,
 * a Magic Mouse's, one with Ctrl (zoom) or Shift (sideways), one over the
 * player bar or the volume (whose wheel sets the volume), one something else
 * already handled, and every event when the system asks for less motion, are
 * left to the web view. If anything else moves the scroller meanwhile (its
 * scroll bar, the keyboard, a jump to the song playing), the glide lets go.
 */
import { classify, clampTarget, glide, stepFor, type WheelMemory } from "./wheel-core"

interface Glide {
  target: number
  /** Where the glide last put it, to notice anything else moving it. */
  at: number
  last: number
  frame: number
}

const glides = new Map<HTMLElement, Glide>()
const memory: WheelMemory = { kind: null, time: 0 }
let reduced: MediaQueryList | null = null

/** Parts whose wheel means something else. */
const OWN_WHEEL = ".player-bar, .volume-pop, input, textarea, select, [data-own-wheel]"

function canScroll(el: HTMLElement): boolean {
  if (el.scrollHeight <= el.clientHeight + 1) return false
  const y = getComputedStyle(el).overflowY
  return y === "auto" || y === "scroll" || y === "overlay"
}

/** The scroller under the pointer that can still move this way, inner first (as the web view chains). */
function scrollerFor(start: Element | null, dir: number): HTMLElement | null {
  for (let el = start instanceof HTMLElement ? start : start?.parentElement ?? null; el; el = el.parentElement) {
    if (!canScroll(el)) continue
    const max = el.scrollHeight - el.clientHeight
    const from = glides.get(el)?.target ?? el.scrollTop
    if ((dir > 0 && from < max - 0.5) || (dir < 0 && from > 0.5)) return el
  }
  return null
}

function tick(el: HTMLElement, g: Glide, now: number) {
  // Moved by something else since the last frame: that wins.
  if (Math.abs(el.scrollTop - g.at) > 2) {
    glides.delete(el)
    return
  }
  const max = el.scrollHeight - el.clientHeight
  g.target = clampTarget(g.target, max)
  // The first frame's time can come before the event's: a frame's worth then.
  const next = glide(g.at, g.target, now > g.last ? now - g.last : 16)
  g.last = now
  el.scrollTop = next
  // The web view rounds to its own pixels: what it took is where we are.
  g.at = Math.abs(el.scrollTop - next) <= 1 ? next : el.scrollTop
  // There, or against an end it cannot pass.
  if (next === g.target || (g.target <= 0 && el.scrollTop <= 0) || (g.target >= max && el.scrollTop >= max - 0.5)) {
    glides.delete(el)
    return
  }
  g.frame = requestAnimationFrame((t) => tick(el, g, t))
}

function onWheel(e: WheelEvent) {
  if (e.defaultPrevented || !e.cancelable || e.ctrlKey || e.metaKey || e.shiftKey) return
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
  if (classify({ deltaY: e.deltaY, deltaMode: e.deltaMode, time: e.timeStamp }, memory) !== "wheel") {
    // A trackpad takes over from a glide under way.
    for (const [el, g] of glides) {
      cancelAnimationFrame(g.frame)
      glides.delete(el)
    }
    return
  }
  if (reduced?.matches) return
  const target = e.target instanceof Element ? e.target : null
  if (target?.closest(OWN_WHEEL)) return
  const el = scrollerFor(target, Math.sign(e.deltaY))
  if (!el) return
  e.preventDefault()
  const step = stepFor(e, el.clientHeight)
  const max = el.scrollHeight - el.clientHeight
  const g = glides.get(el)
  if (g) {
    g.target = clampTarget(g.target + step, max)
    return
  }
  const now = performance.now()
  const fresh: Glide = { target: clampTarget(el.scrollTop + step, max), at: el.scrollTop, last: now, frame: 0 }
  glides.set(el, fresh)
  fresh.frame = requestAnimationFrame((t) => tick(el, fresh, t))
}

let installed = false
/** Starts gliding a mouse wheel's steps; once, in the main window, on macOS. */
export function installSmoothWheel() {
  if (installed || typeof window === "undefined") return
  installed = true
  reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null
  // Not passive: a wheel's event is taken over. On the window, after the page's
  // own handlers (which may have taken it already: defaultPrevented).
  window.addEventListener("wheel", onWheel, { passive: false })
}
