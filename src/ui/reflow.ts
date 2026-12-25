/**
 * Smooth reflow of the main area while a side panel opens or closes.
 *
 * The panel grows from 0 to its width over its transition, and the main area
 * shrinks with it. Left alone, everything in it that follows the column's
 * width at a breakpoint (app.css, "Responsive") would switch on the way, one
 * after the other: a card row jumping from 6 to 5 to 4 columns, a song list
 * dropping its length column, Home's tiles going from four across to three,
 * the settings losing their side list, all within a third of a second.
 *
 * So at the start every one of those is decided once, for the final width:
 * the container queries are set aside (.main.reflowing) and the same rules
 * are read from data-cq, written here for the width the column will have;
 * grids that fit as many columns as they can are held at their final count,
 * and so are rows that wrap.
 * Then whatever that moved glides from where it was to its new place (FLIP):
 * cards slide and scale, larger blocks slide, what appears fades in and what
 * goes fades out where it was. A song list's columns ease to their new widths
 * (app.css, .main.reflowing .track-row). After that only widths change, in
 * step with the panel. When the panel has finished, the container queries
 * give the same result and take over again.
 *
 * All of it happens at the start and the end: nothing runs per frame.
 */

import { EASE, reducedMotion } from "./motion"

/** The content column's breakpoints (app.css, "Responsive"), as the words data-cq holds. */
const CONTAINER_STEPS: [token: string, matches: (width: number) => boolean][] = [
  ["min1000", (w) => w >= 1000],
  ["min1250", (w) => w >= 1250],
  ["min1600", (w) => w >= 1600],
  ["min1950", (w) => w >= 1950],
  ["max900", (w) => w <= 900],
  ["max680", (w) => w <= 680],
  ["max480", (w) => w <= 480],
]

/** The data-cq words for a content column this wide. */
export function containerTokens(width: number): string {
  return CONTAINER_STEPS.filter(([, matches]) => matches(width)).map(([token]) => token).join(" ")
}

/** The width a container query measures: the content box. */
export function contentWidth(el: HTMLElement): number {
  const style = getComputedStyle(el)
  return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
}

/** Grids that fit as many columns as they can (auto-fill): held at their final count. */
const AUTO_GRIDS = ".grid, .mood-grid"
/** Rows that wrap, their boxes as wide as --per-row says (app.css): held at their final number per row. */
const WRAP_ROWS = ".premium-perks"
/** Cards in rows and grids: they glide and scale to their new place. */
const CARDS = ".shelf > *, .grid > *, .mood-grid > *, .quick-grid > *"
/** Larger parts a breakpoint moves (a header that stacks, a side list that comes or goes): they glide, unscaled. */
const BLOCKS = [
  ".page > *",
  ".page-inner > *",
  ".collection-head > *",
  ".collection-head .actions > *",
  ".top-result > *",
  ".settings-layout > *",
  ".settings > *",
  ".settings .setting > *",
].join(", ")
/** What a breakpoint shows or hides: faded in, or faded out where it was. */
const TOGGLED = ".quick-grid > *, .settings-nav"
/** How many cards and blocks are animated at most (the ones on screen). */
const MAX_CARDS = 120
const MAX_BLOCKS = 80

interface Moved {
  el: HTMLElement
  box: DOMRect
  scale: boolean
  /** How far it moved on screen (set once measured again). */
  dx: number
  dy: number
}

/** The reflow under way: ended early when another one starts. */
let current: { end: () => void } | null = null

/**
 * The main area is about to change width by `delta` px (negative: narrower)
 * over `ms` milliseconds. Call it when the change starts.
 */
export function reflowMain(delta: number, ms: number) {
  const main = document.querySelector<HTMLElement>(".main")
  if (!main || Math.abs(delta) < 1 || ms <= 0 || reducedMotion()) return
  const finalWidth = contentWidth(main) + delta
  if (finalWidth <= 0) return
  const view = main.getBoundingClientRect()
  const onScreen = (r: DOMRect) => r.width > 0 && r.height > 0 && r.bottom > view.top && r.top < view.bottom && r.right > view.left && r.left < view.right

  // First: where things are now (mid-way through an earlier reflow, where they are seen).
  const moved: Moved[] = []
  let cards = 0
  for (const el of main.querySelectorAll<HTMLElement>(BLOCKS)) {
    if (moved.length >= MAX_BLOCKS) break
    const box = el.getBoundingClientRect()
    if (onScreen(box)) moved.push({ el, box, scale: false, dx: 0, dy: 0 })
  }
  for (const el of main.querySelectorAll<HTMLElement>(CARDS)) {
    if (cards >= MAX_CARDS) break
    const box = el.getBoundingClientRect()
    if (!onScreen(box)) continue
    moved.push({ el, box, scale: true, dx: 0, dy: 0 })
    cards++
  }
  const toggled = [...main.querySelectorAll<HTMLElement>(TOGGLED)].map((el) => {
    const box = el.getBoundingClientRect()
    const shown = el.getClientRects().length > 0
    return { el, box, shown, display: shown ? getComputedStyle(el).display : "" }
  })

  current?.end()

  // Decide every breakpoint for the final width.
  main.classList.add("reflowing")
  main.dataset.cq = containerTokens(finalWidth)
  const locked: { el: HTMLElement; prop: string }[] = []
  const grids = [...main.querySelectorAll<HTMLElement>(AUTO_GRIDS)]
  const wraps = [...main.querySelectorAll<HTMLElement>(WRAP_ROWS)]
  if (grids.length || wraps.length) {
    // Their column counts at the final width, measured with the column at that
    // width for a moment (nothing is drawn in between; scroll positions kept).
    const scrollers = [...main.querySelectorAll<HTMLElement>(".scroll")].map((el) => ({ el, top: el.scrollTop }))
    main.style.width = `${main.getBoundingClientRect().width + delta}px`
    const counts = grids.map((grid) => {
      const tracks = getComputedStyle(grid).gridTemplateColumns
      return tracks && tracks !== "none" ? tracks.trim().split(/\s+/).length : 0
    })
    const perRow = wraps.map((row) => {
      const boxes = [...row.children] as HTMLElement[]
      return boxes.filter((box) => box.offsetTop === boxes[0].offsetTop).length
    })
    main.style.removeProperty("width")
    for (const { el, top } of scrollers) if (el.scrollTop !== top) el.scrollTop = top
    grids.forEach((grid, i) => {
      if (!counts[i]) return
      grid.style.setProperty("grid-template-columns", `repeat(${counts[i]}, minmax(0, 1fr))`)
      locked.push({ el: grid, prop: "grid-template-columns" })
    })
    wraps.forEach((row, i) => {
      if (!perRow[i]) return
      // A little under its share, so rounding never pushes the last one to the next row.
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0
      row.style.setProperty("--per-row", `calc((100% - ${(perRow[i] - 1) * gap}px) / ${perRow[i]} - 1px)`)
      locked.push({ el: row, prop: "--per-row" })
    })
  }

  // Last, invert, play: each part glides from its old place to its new one,
  // less what the part around it already moves.
  // (Everything measured before anything starts to move.)
  const animations: Animation[] = []
  const byEl = new Map<Element, Moved>()
  const placed = moved.map((m) => ({ m, now: m.el.getBoundingClientRect() }))
  // Right to left, things hang from their right edge.
  const rtl = getComputedStyle(main).direction === "rtl"
  const origin = rtl ? "top right" : "top left"
  for (const { m, now } of placed) {
    if (!now.width || !now.height) continue
    m.dx = rtl ? m.box.right - now.right : m.box.left - now.left
    m.dy = m.box.top - now.top
    byEl.set(m.el, m)
  }
  for (const { m, now } of placed) {
    if (!byEl.has(m.el)) continue
    let outer: Moved | undefined
    for (let p = m.el.parentElement; p && p !== main && !outer; p = p.parentElement) outer = byEl.get(p)
    const dx = m.dx - (outer?.dx ?? 0)
    const dy = m.dy - (outer?.dy ?? 0)
    const sx = m.scale ? m.box.width / now.width : 1
    const sy = m.scale ? m.box.height / now.height : 1
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) continue
    const move = `translate(${dx}px, ${dy}px)`
    let frames: Keyframe[]
    if (m.scale && Math.abs(sy - 1) < 0.02 && Math.abs(sx - 1) >= 0.01) {
      // Only wider or narrower (a tile of a fixed height): its width eases to its
      // column's, so its text is never squeezed.
      frames = [
        { transformOrigin: origin, transform: move, width: `${m.box.width}px` },
        { transformOrigin: origin, transform: "none", width: "100%" },
      ]
    } else {
      frames = [
        { transformOrigin: origin, transform: m.scale ? `${move} scale(${sx}, ${sy})` : move },
        { transformOrigin: origin, transform: "none" },
      ]
    }
    animations.push(m.el.animate(frames, { duration: ms, easing: EASE }))
  }
  for (const t of toggled) {
    const shown = t.el.getClientRects().length > 0
    if (shown && !t.shown) {
      animations.push(
        t.el.animate(
          [
            { opacity: 0, transform: "scale(0.96)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: ms, easing: EASE },
        ),
      )
    } else if (!shown && t.shown && onScreen(t.box)) {
      fadeOutWhereItWas(t.el, t.box, t.display, ms)
    }
  }

  const end = () => {
    window.clearTimeout(timer)
    for (const a of animations) a.cancel()
    for (const { el, prop } of locked) el.style.removeProperty(prop)
    main.classList.remove("reflowing")
    // Web views without container queries go on reading data-cq, for the width the column has now.
    if (typeof CSS !== "undefined" && CSS.supports("container-type: inline-size")) delete main.dataset.cq
    else main.dataset.cq = containerTokens(contentWidth(main))
    if (current === mine) current = null
  }
  const mine = { end }
  current = mine
  const timer = window.setTimeout(end, ms + 60)
}

/**
 * Something a breakpoint has just hidden: a copy of it stays where it was for
 * a moment and fades out, instead of it vanishing.
 */
function fadeOutWhereItWas(el: HTMLElement, box: DOMRect, display: string, ms: number) {
  const parent = el.parentElement
  if (!parent) return
  const copy = el.cloneNode(true) as HTMLElement
  copy.removeAttribute("id")
  for (const inner of copy.querySelectorAll("[id]")) inner.removeAttribute("id")
  copy.setAttribute("aria-hidden", "true")
  copy.inert = true
  Object.assign(copy.style, {
    position: "absolute",
    display,
    margin: "0",
    left: "0px",
    top: "0px",
    width: `${box.width}px`,
    height: `${box.height}px`,
    transform: "none",
    pointerEvents: "none",
  })
  // At the end of its parent: the others keep their places (and :nth-child).
  parent.appendChild(copy)
  const host = copy.offsetParent as HTMLElement | null
  const origin = host ? host.getBoundingClientRect() : { left: -window.scrollX, top: -window.scrollY }
  const left = box.left - origin.left - (host?.clientLeft ?? 0) + (host?.scrollLeft ?? 0)
  const top = box.top - origin.top - (host?.clientTop ?? 0) + (host?.scrollTop ?? 0)
  copy.style.left = `${left}px`
  copy.style.top = `${top}px`
  const fade = copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms * 0.5, easing: "ease", fill: "forwards" })
  const remove = () => copy.remove()
  fade.finished.then(remove, remove)
}
