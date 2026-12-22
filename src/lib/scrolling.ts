/**
 * Whether the listener is scrolling right now, with the wheel, a trackpad or a
 * touch screen (and the glide that follows), anywhere in the window.
 *
 * While they do, `<html data-scrolling>` is set, and app.css lets the rows and
 * cards passing under the still pointer go without hover: no highlight, no
 * button fading in and out, no `mouseenter` (which would start looking up the
 * song under it, see `warm` in player.ts) for every row that slides by. The
 * cover's beat in Now Playing rests meanwhile too (coverMotion.ts). It ends
 * 150 ms after the last scroll, or at once when the pointer really moves, so a
 * click right after scrolling still lands.
 *
 * `scrolledRecently` answers for any scrolling, the page's own included (a
 * list brought to the song that plays): a row that comes under the pointer
 * that way was not pointed at either.
 */

/** Quiet this long after the last scroll: scrolling has stopped. */
const IDLE_MS = 150

let active = false
let idle = 0
let lastScroll = -Infinity
let pointer = { x: -1, y: -1 }
const listeners = new Set<(scrolling: boolean) => void>()

function set(on: boolean) {
  if (on === active) return
  active = on
  if (on) document.documentElement.dataset.scrolling = ""
  else delete document.documentElement.dataset.scrolling
  for (const listener of [...listeners]) listener(on)
}

function stopSoon() {
  window.clearTimeout(idle)
  idle = window.setTimeout(() => set(false), IDLE_MS)
}

/** The listener scrolls: on, until it has been quiet a moment. */
function onUser(e: Event) {
  // The wheel over the player bar sets the volume; nothing scrolls.
  if (e.type === "wheel" && e.target instanceof Element && e.target.closest(".player-bar")) return
  lastScroll = performance.now()
  set(true)
  stopSoon()
}

/** Something scrolled: the glide after a wheel or a swipe keeps it on. */
function onScroll() {
  lastScroll = performance.now()
  if (active) stopSoon()
}

/** A real move of the pointer (not the one web views make up after scrolling): it means to point. */
function onPointerMove(e: PointerEvent) {
  const moved = e.clientX !== pointer.x || e.clientY !== pointer.y
  pointer = { x: e.clientX, y: e.clientY }
  if (!moved || !active || e.pointerType === "touch") return
  window.clearTimeout(idle)
  set(false)
}

let installed = false
/** Starts listening; once, in the main window. */
export function installScrollWatch() {
  if (installed || typeof window === "undefined") return
  installed = true
  // Passive, and on the window in the capture phase: never in the way of the
  // scrolling itself, and scroll events (which do not bubble) are heard from
  // every scrolling part.
  const opts = { capture: true, passive: true } as const
  window.addEventListener("wheel", onUser, opts)
  window.addEventListener("touchmove", onUser, opts)
  window.addEventListener("scroll", onScroll, opts)
  window.addEventListener("pointermove", onPointerMove, opts)
}

/** Whether the listener is scrolling now. */
export function isScrolling(): boolean {
  return active
}

/** Whether anything scrolled within the last `ms` milliseconds. */
export function scrolledRecently(ms = 400): boolean {
  return performance.now() - lastScroll < ms
}

/** Called as scrolling starts and stops. */
export function onScrolling(listener: (scrolling: boolean) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
