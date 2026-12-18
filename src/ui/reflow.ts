/**
 * Smooth reflow of the main area while a side panel opens or closes.
 *
 * The panel grows from 0 to its width over its transition, and the main area
 * shrinks with it. Left alone, the shelves and grids in it would change their
 * number of columns each time the width crosses a breakpoint on the way (a
 * card row jumping from 6 to 5 to 4 columns within a third of a second). So,
 * at the start, every shelf and grid is set to the column count of the final
 * width, the cards slide and scale from where they were to their new places
 * (FLIP), and the columns then only narrow or widen with the main area, in
 * step with the panel. When the panel has finished, the container queries in
 * app.css give the same counts and take over again.
 */

const EASE = "cubic-bezier(0.32, 0.72, 0, 1)"
/** How many cards are animated at most (the ones on screen). */
const MAX_CARDS = 120

/** The shelf column counts of app.css (@container main), for a main area this wide. */
export function shelfColumns(width: number): number {
  if (width <= 480) return 2
  if (width <= 680) return 3
  if (width <= 900) return 4
  if (width >= 1950) return 8
  if (width >= 1600) return 7
  if (width >= 1250) return 6
  return 5
}

/** Columns of an auto-fill grid with tracks of at least `min` px. */
export function gridColumns(width: number, min: number, gap: number): number {
  return Math.max(1, Math.floor((width + gap) / (min + gap)))
}

/**
 * The main area is about to change width by `delta` px (negative: narrower)
 * over `ms` milliseconds. Call it when the change starts.
 */
export function reflowMain(delta: number, ms: number) {
  const main = document.querySelector<HTMLElement>(".main")
  if (!main || !delta || matchMedia("(prefers-reduced-motion: reduce)").matches) return
  const finalWidth = main.clientWidth + delta
  if (finalWidth <= 0) return
  const view = main.getBoundingClientRect()

  const shelves = [...main.querySelectorAll<HTMLElement>(".shelf")]
  const grids = [...main.querySelectorAll<HTMLElement>(".grid")]
  const tops = [...main.querySelectorAll<HTMLElement>(".top-result")]

  // First: where the cards on screen are now.
  const cards: { el: HTMLElement; box: DOMRect }[] = []
  for (const parent of [...shelves, ...grids]) {
    for (const el of parent.children as HTMLCollectionOf<HTMLElement>) {
      if (cards.length >= MAX_CARDS) break
      const box = el.getBoundingClientRect()
      if (box.bottom < view.top || box.top > view.bottom || box.right < view.left || box.left > view.right) continue
      cards.push({ el, box })
    }
  }

  // Lock every shelf and grid to its column count at the final width.
  const locked: { el: HTMLElement; prop: string }[] = []
  for (const shelf of shelves) {
    shelf.style.setProperty("--cols", String(shelfColumns(finalWidth)))
    locked.push({ el: shelf, prop: "--cols" })
  }
  for (const grid of grids) {
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0
    const min = finalWidth <= 680 ? 130 : 170
    const n = gridColumns(grid.clientWidth + delta, min, gap)
    grid.style.setProperty("grid-template-columns", `repeat(${n}, minmax(0, 1fr))`)
    locked.push({ el: grid, prop: "grid-template-columns" })
  }
  if (finalWidth <= 900) {
    for (const top of tops) {
      top.style.setProperty("grid-template-columns", "1fr")
      locked.push({ el: top, prop: "grid-template-columns" })
    }
  }

  // Last, invert, play: each card glides from its old box to its new one.
  for (const { el, box } of cards) {
    const now = el.getBoundingClientRect()
    if (!now.width || !now.height) continue
    const dx = box.left - now.left
    const dy = box.top - now.top
    const sx = box.width / now.width
    const sy = box.height / now.height
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) continue
    el.animate(
      [
        { transformOrigin: "top left", transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
        { transformOrigin: "top left", transform: "none" },
      ],
      { duration: ms, easing: EASE },
    )
  }

  window.setTimeout(() => {
    for (const { el, prop } of locked) el.style.removeProperty(prop)
  }, ms + 60)
}
