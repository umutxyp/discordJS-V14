/**
 * Where a pop-up menu goes, as menus do on the desktop: below the point (or
 * the button) it was opened from when it fits there; above it when it does
 * not and fits above (a ⋯ in the player bar, at the bottom of the window,
 * opens upwards instead of being pushed down onto the bar); and when it fits
 * neither way, on the roomier side, as tall as that side allows, scrolling
 * inside (`maxHeight`).
 */

/** Kept this far from the window's edges. */
export const MENU_MARGIN = 8

export interface MenuPlace {
  x: number
  y: number
  /** It opens upwards (grows from its bottom edge). */
  up: boolean
  /** Its height is capped (it scrolls inside); undefined: its own height. */
  maxHeight?: number
}

/**
 * `x`, `y`: where it opens (a click, or a button's bottom edge). `above`: the
 * edge it opens upwards from (a button's top edge); a click's own point when
 * not given. `w`, `h`: the menu's own size. `vw`, `vh`: the window's.
 */
export function placeMenu(x: number, y: number, above: number | undefined, w: number, h: number, vw: number, vh: number): MenuPlace {
  const m = MENU_MARGIN
  const left = Math.max(m, Math.min(x, vw - w - m))
  const top = Math.min(above ?? y, y)
  const roomBelow = vh - m - y
  const roomAbove = top - m
  if (h <= roomBelow) return { x: left, y: Math.max(m, y), up: false }
  if (h <= roomAbove) return { x: left, y: top - h, up: true }
  // Fits neither way: the roomier side, as tall as it allows, scrolling inside.
  if (roomAbove > roomBelow) return { x: left, y: m, up: true, maxHeight: roomAbove }
  return { x: left, y: Math.max(m, y), up: false, maxHeight: roomBelow }
}
