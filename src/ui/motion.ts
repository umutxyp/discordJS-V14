/**
 * One timing for everything that moves, so what opens and what makes room for
 * it move together: the side panel's curve and length (app.css, .side-panel)
 * for layout, a shorter fade for small pop-ups leaving.
 */

/** The side panel's curve: quick to start, long and soft to settle. */
export const EASE = "cubic-bezier(0.32, 0.72, 0, 1)"
/** Layout changes: a panel opening, the page making room for it. */
export const LAYOUT_MS = 320
/** Now Playing coming over the window or going (app.css, .now-view). */
export const NOW_PLAYING_MS = 380
/** A menu or pop-up fading out (app.css, .leaving). */
export const POP_EXIT_MS = 140

/**
 * The system asks for less motion. CSS transitions and animations are turned
 * off for it in app.css; animations started from script check this.
 */
export function reducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
}

/**
 * Something that comes or goes among others (a toast, a notice over the page):
 * folded to nothing in its place, then as it is. Played forwards it opens up
 * its room, reversed (fill "forwards") it folds away, so what is around it
 * moves smoothly instead of jumping. `gap`: the flex gap it brings with it.
 * The element clips its content (overflow: hidden) meanwhile.
 */
export function foldFrames(el: HTMLElement, gap = 0): Keyframe[] {
  const s = getComputedStyle(el)
  return [
    {
      height: "0px",
      minHeight: "0px",
      paddingTop: "0px",
      paddingBottom: "0px",
      marginTop: `${-gap}px`,
      marginBottom: "0px",
      borderTopWidth: "0px",
      borderBottomWidth: "0px",
      opacity: 0,
      transform: "scale(0.96)",
    },
    {
      height: `${el.offsetHeight}px`,
      minHeight: "0px",
      paddingTop: s.paddingTop,
      paddingBottom: s.paddingBottom,
      marginTop: s.marginTop,
      marginBottom: s.marginBottom,
      borderTopWidth: s.borderTopWidth,
      borderBottomWidth: s.borderBottomWidth,
      opacity: 1,
      transform: "none",
    },
  ]
}
