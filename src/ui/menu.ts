import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react"

/**
 * How the app's pop-up menus behave: up and down move through the items, a
 * click outside, Escape, scrolling, resizing or leaving the window closes the
 * menu, and Escape gives the focus back to what opened it. `onKey` sees every
 * other key first (true: handled).
 */
export function useMenuBehaviour(open: unknown, ref: RefObject<HTMLElement | null>, close: () => void, onKey?: (e: KeyboardEvent) => boolean) {
  // The latest callbacks, without re-running the effect (which would move the focus).
  const latest = useRef({ close, onKey })
  latest.current = { close, onKey }
  useEffect(() => {
    if (!open) return
    // What opened it from the keyboard (a ⋯ button) gets the focus back on Escape.
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
    const handler = (e: Event) => {
      if (e.type === "keydown") {
        const ke = e as KeyboardEvent
        const key = ke.key
        if (key === "ArrowDown" || key === "ArrowUp") {
          e.preventDefault()
          const items = [...(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])]
          const at = items.indexOf(document.activeElement as HTMLElement)
          const next = key === "ArrowDown" ? (at + 1) % items.length : at <= 0 ? items.length - 1 : at - 1
          items[next]?.focus()
          return
        }
        if (key !== "Escape") {
          if (latest.current.onKey?.(ke)) e.preventDefault()
          return
        }
      }
      // Scrolling or clicking inside the menu is the menu's own; something
      // scrolling by itself (synced lyrics) does not close it either.
      if ((e.type === "pointerdown" || e.type === "wheel") && ref.current?.contains(e.target as Node)) return
      // The button that opened it: its own click closes it (closed here, that click would open it again).
      if (e.type === "pointerdown" && e.target instanceof Element && e.target.closest("[aria-haspopup=menu][aria-expanded=true]")) return
      latest.current.close()
      if (e.type === "keydown" && opener?.isConnected && !ref.current?.contains(opener)) opener.focus({ preventScroll: true })
    }
    window.addEventListener("pointerdown", handler, true)
    window.addEventListener("keydown", handler)
    window.addEventListener("blur", handler)
    window.addEventListener("resize", handler)
    window.addEventListener("wheel", handler, { capture: true, passive: true })
    return () => {
      window.removeEventListener("pointerdown", handler, true)
      window.removeEventListener("keydown", handler)
      window.removeEventListener("blur", handler)
      window.removeEventListener("resize", handler)
      window.removeEventListener("wheel", handler, { capture: true })
    }
  }, [open, ref])
}

/** Keeps a menu opened at (x, y) inside the window; re-measured when `deps` change. */
export function useMenuPosition(ref: RefObject<HTMLElement | null>, x: number, y: number, deps: unknown[]) {
  const [pos, setPos] = useState({ x, y })
  useLayoutEffect(() => {
    if (!ref.current) return
    const r = ref.current.getBoundingClientRect()
    setPos({
      x: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)),
      y: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x, y, ...deps])
  return pos
}
