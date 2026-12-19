import { plural, t as dict } from "../lib/i18n"
import type { Track } from "../lib/types"
import { addTracksToPlaylist } from "./PlaylistMenu"

/**
 * Dragging songs: onto a playlist in the sidebar (added to it), or within
 * one of the listener's playlists (moved). Done with pointer events rather
 * than the web's drag and drop, which the app window takes over for files on
 * Windows and which draws its own picture of the row.
 */
export interface DragSession {
  tracks: Track[]
  /** The list's scrolling page, scrolled when the pointer nears its top or bottom. */
  scroller?: HTMLElement | null
  /** The pointer moved (to draw a drop line); not called over a sidebar playlist. */
  onMove?: (x: number, y: number) => void
  /** Dropped elsewhere than on a playlist. */
  onDrop?: (x: number, y: number) => void
  /** The drag ended, dropped or not: take away what onMove drew. */
  onEnd?: () => void
}

/** Pixels the pointer moves before a press becomes a drag (a click stays a click). */
const THRESHOLD = 6
const EDGE = 56

let active = false
/** Whether a drag is under way (rows then do not react to hovering). */
export const dragging = () => active

/**
 * Starts watching a press on a row; it becomes a drag once the pointer moves
 * far enough. `make` is asked for the session only then.
 */
export function pressToDrag(e: React.PointerEvent, make: () => DragSession) {
  if (e.button !== 0 || e.pointerType === "touch" || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  const startX = e.clientX
  const startY = e.clientY
  let session: DragSession | null = null
  let ghost: HTMLDivElement | null = null
  let target: HTMLElement | null = null
  let x = startX
  let y = startY
  let frame = 0

  const setTarget = (el: HTMLElement | null) => {
    if (el === target) return
    target?.classList.remove("drop-target")
    target = el
    target?.classList.add("drop-target")
  }

  // Near the top or bottom edge of the page, the page scrolls on by itself.
  const autoscroll = () => {
    frame = 0
    const el = session?.scroller
    if (!el) return
    const r = el.getBoundingClientRect()
    const speed = y < r.top + EDGE ? -(r.top + EDGE - y) : y > r.bottom - EDGE ? y - (r.bottom - EDGE) : 0
    if (!speed || x < r.left || x > r.right) return
    el.scrollTop += Math.max(-24, Math.min(24, speed / 2))
    session?.onMove?.(x, y)
    frame = requestAnimationFrame(autoscroll)
  }

  const move = (ev: PointerEvent) => {
    x = ev.clientX
    y = ev.clientY
    if (!session) {
      if (Math.hypot(x - startX, y - startY) < THRESHOLD) return
      session = make()
      if (!session.tracks.length) return finish()
      active = true
      document.documentElement.classList.add("dragging-songs")
      ghost = document.createElement("div")
      ghost.className = "drag-ghost"
      ghost.setAttribute("aria-hidden", "true")
      const first = session.tracks[0]
      ghost.textContent = session.tracks.length > 1 ? plural(dict().songCount, session.tracks.length) : [first.title, first.artist].filter(Boolean).join(" · ")
      document.body.appendChild(ghost)
    }
    ev.preventDefault()
    if (ghost) ghost.style.transform = `translate(${x + 14}px, ${y + 10}px)`
    const over = document.elementFromPoint(x, y)
    const playlist = over instanceof Element ? over.closest<HTMLElement>("[data-drop-playlist]") : null
    setTarget(playlist)
    if (playlist) session.onEnd?.()
    else session.onMove?.(x, y)
    if (!frame) frame = requestAnimationFrame(autoscroll)
  }

  const up = (ev: PointerEvent) => {
    if (session && ev.type === "pointerup") {
      // The click that ends the drag must not also play the song under it.
      const swallow = (c: Event) => {
        c.stopPropagation()
        c.preventDefault()
      }
      window.addEventListener("click", swallow, true)
      setTimeout(() => window.removeEventListener("click", swallow, true), 0)
      if (target) {
        const id = target.dataset.dropPlaylist
        const name = target.dataset.dropName ?? ""
        if (id) void addTracksToPlaylist({ id, name }, session.tracks)
      } else {
        session.onDrop?.(ev.clientX, ev.clientY)
      }
    }
    finish()
  }

  const key = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape" || !session) return
    ev.preventDefault()
    ev.stopPropagation()
    finish()
  }

  function finish() {
    window.removeEventListener("pointermove", move)
    window.removeEventListener("pointerup", up)
    window.removeEventListener("pointercancel", up)
    window.removeEventListener("keydown", key, true)
    window.removeEventListener("blur", cancel)
    cancelAnimationFrame(frame)
    frame = 0
    setTarget(null)
    ghost?.remove()
    ghost = null
    session?.onEnd?.()
    if (active) document.documentElement.classList.remove("dragging-songs")
    active = false
  }
  const cancel = () => finish()

  window.addEventListener("pointermove", move)
  window.addEventListener("pointerup", up)
  window.addEventListener("pointercancel", up)
  window.addEventListener("keydown", key, true)
  window.addEventListener("blur", cancel)
}
