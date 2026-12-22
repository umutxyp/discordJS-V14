/**
 * Which rows of a long list are drawn (TrackList): those on screen, `overscan`
 * more above and below, the start rounded down to a whole step of `step`
 * rows. The rounding is what keeps scrolling light: the range, and so the
 * list's redraw, changes once every `step` rows instead of on every row that
 * crosses the edge of the screen.
 *
 * `top` is where the list starts, measured from the top of the scrolling page's
 * view (negative once scrolled past), `view` the view's height, both in pixels.
 */
export function rowWindow(top: number, view: number, rowH: number, count: number, overscan: number, step: number): { start: number; end: number } {
  if (count <= 0 || rowH <= 0) return { start: 0, end: 0 }
  const first = Math.floor(-top / rowH) - overscan
  // The start goes by whole steps, and the end keeps one length after it
  // (the screen, the overscan on both sides and a step), so both move at once.
  const start = Math.floor(first / step) * step
  const span = Math.ceil(Math.max(0, view) / rowH) + 2 * overscan + step
  const end = start + span
  const from = Math.min(count, Math.max(0, start))
  return { start: from, end: Math.min(count, Math.max(from, end)) }
}
