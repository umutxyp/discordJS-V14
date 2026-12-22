/**
 * The keys of a drop-down list of choices (ui/Select.tsx), as a system's own
 * pop-up button answers them (WAI-ARIA select-only combobox): up and down move
 * one choice and stop at the ends, Home and End jump to them, Page Up and Page
 * Down a page at a time, and typing the start of a choice goes to it. Choices
 * that can't be taken are passed over.
 */

/** The tallest the list grows before it scrolls inside (px). */
export const SELECT_MAX_H = 320
/** How many choices Page Up / Page Down move. */
export const SELECT_PAGE = 10
/** Typed letters longer apart than this start a new search (ms). */
export const TYPEAHEAD_MS = 600

/** The first choice that can be taken from `from` on, going `step` (±1); -1: none. */
export function enabledFrom(disabled: readonly boolean[], from: number, step: 1 | -1): number {
  for (let i = from; i >= 0 && i < disabled.length; i += step) if (!disabled[i]) return i
  return -1
}

/** Where a key moves the highlight in an open list; null: not a key that moves it. */
export function moveIndex(key: string, active: number, disabled: readonly boolean[]): number | null {
  const n = disabled.length
  if (!n) return null
  const stay = (i: number) => (i < 0 ? active : i)
  // Nothing highlighted yet: down starts at the top, up at the bottom.
  const at = active < 0 || active >= n ? -1 : active
  switch (key) {
    case "ArrowDown":
      return stay(enabledFrom(disabled, at + 1, 1))
    case "ArrowUp":
      return stay(enabledFrom(disabled, at < 0 ? n - 1 : at - 1, -1))
    case "Home":
      return stay(enabledFrom(disabled, 0, 1))
    case "End":
      return stay(enabledFrom(disabled, n - 1, -1))
    case "PageDown": {
      // A page on, or the nearest choice that can be taken before it.
      const to = Math.min(n - 1, Math.max(0, at) + SELECT_PAGE)
      const down = enabledFrom(disabled, to, -1)
      return stay(down > at ? down : enabledFrom(disabled, to, 1))
    }
    case "PageUp": {
      const to = Math.max(0, (at < 0 ? n - 1 : at) - SELECT_PAGE)
      const up = enabledFrom(disabled, to, 1)
      return stay(up >= 0 && (at < 0 || up < at) ? up : enabledFrom(disabled, to, -1))
    }
    default:
      return null
  }
}

/**
 * The choice typed letters lead to: the next one (after `from`) starting with
 * them, round to the top; the same letter again and again steps through the
 * choices that start with it. `norm` makes the comparison case- and
 * accent-blind (the caller's fold). -1: nothing starts so.
 */
export function typeAhead(
  labels: readonly string[],
  disabled: readonly boolean[],
  query: string,
  from: number,
  norm: (s: string) => string = (s) => s.toLowerCase(),
): number {
  const q = norm(query)
  if (!q || !labels.length) return -1
  const n = labels.length
  // "eee": the choices starting with "e", one after another.
  const same = [...q].every((c) => c === q[0])
  const prefix = same ? q[0] : q
  // A new letter looks from the next choice on; more of a word, from this one.
  const start = same || q.length === 1 ? from + 1 : Math.max(0, from)
  for (let k = 0; k < n; k++) {
    const i = (((start + k) % n) + n) % n
    if (!disabled[i] && norm(labels[i]).trimStart().startsWith(prefix)) return i
  }
  return -1
}

/**
 * Where a key moves the choice in a group of radio buttons (a segmented
 * control, the theme picker): the arrows one along, round from the end to the
 * start, Home and End to the ends. Left and right follow the reading
 * direction. null: not a key that moves it.
 */
export function radioStep(key: string, at: number, n: number, rtl = false): number | null {
  if (!n) return null
  if (key === "Home") return 0
  if (key === "End") return n - 1
  const step = ({ ArrowRight: rtl ? -1 : 1, ArrowDown: 1, ArrowLeft: rtl ? 1 : -1, ArrowUp: -1 } as Record<string, number>)[key]
  if (step === undefined) return null
  return (((Math.max(0, at) + step) % n) + n) % n
}
