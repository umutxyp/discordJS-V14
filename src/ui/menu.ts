import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react"
import { placeMenu, type MenuPlace } from "../lib/menu-core"

/** The items the arrow keys go through: the ones that can be chosen. */
const ITEMS = ":is([role=menuitem], [role=menuitemradio], [role=menuitemcheckbox]):not(:disabled):not([aria-disabled=true])"

/**
 * How the app's pop-up menus behave: up and down move through the items (Home
 * and End to the ends), a click outside, Escape, Tab, scrolling, resizing or
 * leaving the window closes the menu, and Escape and Tab give the focus back to
 * what opened it (`opener` when given; else what had the focus as it opened).
 * Escape closes only the menu, not Now Playing or a sheet under it. `onKey`
 * sees every other key first (true: handled).
 */
export function useMenuBehaviour(
  open: unknown,
  ref: RefObject<HTMLElement | null>,
  close: () => void,
  onKey?: (e: KeyboardEvent) => boolean,
  opener?: RefObject<HTMLElement | null>,
) {
  // The latest callbacks, without re-running the effect (which would move the focus).
  const latest = useRef({ close, onKey })
  latest.current = { close, onKey }
  useEffect(() => {
    if (!open) return
    // What opened it from the keyboard (a ⋯ button) gets the focus back on Escape.
    const active = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
    const back = () => opener?.current ?? active
    const handler = (e: Event) => {
      if (e.type === "keydown") {
        const ke = e as KeyboardEvent
        const key = ke.key
        if (key === "ArrowDown" || key === "ArrowUp" || key === "Home" || key === "End") {
          // Home and End in the field that finds a playlist move in its text.
          if ((key === "Home" || key === "End") && e.target instanceof HTMLInputElement) return
          e.preventDefault()
          const items = [...(ref.current?.querySelectorAll<HTMLElement>(ITEMS) ?? [])]
          if (!items.length) return
          const at = items.indexOf(document.activeElement as HTMLElement)
          const next =
            key === "Home" ? 0 : key === "End" ? items.length - 1 : key === "ArrowDown" ? (at + 1) % items.length : at <= 0 ? items.length - 1 : at - 1
          items[next]?.focus()
          return
        }
        if (key !== "Escape" && key !== "Tab") {
          if (latest.current.onKey?.(ke)) e.preventDefault()
          return
        }
        // Escape is the menu's alone (caught before Now Playing's and the page's own).
        if (key === "Escape") {
          e.preventDefault()
          e.stopPropagation()
        }
      }
      // Scrolling or clicking inside the menu is the menu's own; something
      // scrolling by itself (synced lyrics) does not close it either.
      if ((e.type === "pointerdown" || e.type === "wheel") && ref.current?.contains(e.target as Node)) return
      // The button that opened it: its own click closes it (closed here, that click would open it again).
      if (e.type === "pointerdown" && e.target instanceof Element && e.target.closest("[aria-haspopup=menu][aria-expanded=true]")) return
      latest.current.close()
      // Tab then goes on from the button, as from a menu button.
      const to = back()
      if (e.type === "keydown" && to?.isConnected && !ref.current?.contains(to)) to.focus({ preventScroll: true })
    }
    window.addEventListener("pointerdown", handler, true)
    window.addEventListener("keydown", handler, true)
    window.addEventListener("blur", handler)
    window.addEventListener("resize", handler)
    window.addEventListener("wheel", handler, { capture: true, passive: true })
    return () => {
      window.removeEventListener("pointerdown", handler, true)
      window.removeEventListener("keydown", handler, true)
      window.removeEventListener("blur", handler)
      window.removeEventListener("resize", handler)
      window.removeEventListener("wheel", handler, { capture: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ref])
}

/**
 * Where a menu opened at (x, y) goes (see placeMenu): below, or above when
 * it does not fit below (`above`: the top edge of the button that opened
 * it; a click's own point when not given), scrolling inside when it fits
 * neither way. Measured again when `deps` change. The style to give it:
 * left, top, maxHeight and the corner it grows from.
 */
export function useMenuPosition(ref: RefObject<HTMLElement | null>, x: number, y: number, deps: unknown[], above?: number) {
  const [pos, setPos] = useState<MenuPlace>({ x, y, up: false })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    // offsetWidth/Height: its size without the opening animation's scale
    // (measured on its first frame, at 96%). Its own height, not the one a cap
    // from before left it with.
    const h = Math.max(el.offsetHeight, el.scrollHeight)
    setPos(placeMenu(x, y, above, el.offsetWidth, h, window.innerWidth, window.innerHeight))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x, y, above, ...deps])
  return pos
}

/** The style for a menu placed by useMenuPosition. */
export function menuStyle(pos: MenuPlace): CSSProperties {
  return { left: pos.x, top: pos.y, maxHeight: pos.maxHeight, transformOrigin: pos.up ? "bottom left" : undefined }
}
