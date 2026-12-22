/**
 * Smooth scrolling for a mouse wheel on macOS: the pure parts (see wheel.ts).
 *
 * WebKit on macOS moves a page by a mouse wheel's whole step at once, with no
 * glide: a slow notch moves it 4 px, a fast spin 50, 200, 300 px a jump. A
 * trackpad (or a Magic Mouse) already glides on its own and is left alone.
 *
 * Telling them apart: for a wheel that clicks, macOS reports lines as 16.16
 * fixed-point numbers (0.1 line is 6554/65536) and WebKit turns them into
 * pixels at 40 px a line, so its deltaY is a multiple of 40/65536 with a
 * fraction (4.000244140625 for that 0.1 line). A trackpad's deltas are its
 * own pixels: whole numbers, or fractions of another kind. A whole number on
 * its own says nothing; it takes the kind of the event just before it in the
 * same burst, or, starting one, counts as a wheel when it is a whole number
 * of lines (40 px).
 */

export type WheelKind = "wheel" | "trackpad"

/** Pixels WebKit gives a line, and the fixed-point unit of a line. */
const LINE_PX = 40
const FIXED_ONE = 65536

/** Events closer than this belong to one burst (a trackpad sends one a frame). */
export const BURST_MS = 120

/** Whether deltaY is a whole number of 1/65536 lines with a fraction: a clicking wheel. */
export function isFixedPointLines(delta: number): boolean {
  const a = Math.abs(delta)
  if (a === 0 || Number.isInteger(a)) return false
  const units = (a * FIXED_ONE) / LINE_PX
  return Math.abs(units - Math.round(units)) < 1e-3
}

export interface WheelSample {
  deltaY: number
  /** 0 pixels, 1 lines, 2 pages. */
  deltaMode: number
  time: number
}

/** What the last event was, to read a whole-number delta by. */
export interface WheelMemory {
  kind: WheelKind | null
  time: number
}

/** Which device sent this event; updates `memory`. */
export function classify(e: WheelSample, memory: WheelMemory): WheelKind {
  let kind: WheelKind
  if (e.deltaMode !== 0) kind = "wheel"
  else if (isFixedPointLines(e.deltaY)) kind = "wheel"
  else if (!Number.isInteger(e.deltaY)) kind = "trackpad"
  else if (memory.kind && e.time - memory.time < BURST_MS) kind = memory.kind
  else kind = Math.abs(e.deltaY) % LINE_PX === 0 && e.deltaY !== 0 ? "wheel" : "trackpad"
  memory.kind = kind
  memory.time = e.time
  return kind
}

/** The least a notch moves the page: macOS's slowest notch is a tenth of a line, 4 px, which reads as stuck. */
export const MIN_STEP = 40

/** Pixels this wheel event should move the page by (signed). */
export function stepFor(e: { deltaY: number; deltaMode: number }, pageHeight: number): number {
  const px = e.deltaMode === 1 ? e.deltaY * LINE_PX : e.deltaMode === 2 ? e.deltaY * pageHeight : e.deltaY
  if (px === 0) return 0
  return Math.sign(px) * Math.max(Math.abs(px), MIN_STEP)
}

/** The glide's time constant: about 95% of the way in three of these. */
export const GLIDE_MS = 70

/** One frame of the glide: where to be after `dt` ms, from `at` towards `target`. */
export function glide(at: number, target: number, dt: number): number {
  const left = target - at
  if (Math.abs(left) < 0.5) return target
  const k = 1 - Math.exp(-Math.max(0, dt) / GLIDE_MS)
  return at + left * k
}

/** `target` kept within the scroller's range. */
export function clampTarget(target: number, max: number): number {
  return Math.max(0, Math.min(max, target))
}
