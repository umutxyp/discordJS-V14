// Focus mode's colours from a cover (src/ui/focus/palette-core.ts).
// Run with `npm test` (Node 22.6+ runs TypeScript directly).

import { test } from "node:test"
import assert from "node:assert/strict"
import { hueGap, paletteFrom, pickPalette } from "../src/ui/focus/palette-core.ts"

/** RGBA pixels: each colour repeated `count` times. */
function pixels(parts: [number, number, number, number][]): number[] {
  const out: number[] = []
  for (const [r, g, b, count] of parts) for (let i = 0; i < count; i++) out.push(r, g, b, 255)
  return out
}

const hueOf = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255)
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  if (!d) return 0
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return h * 60
}

test("a colourful cover gives four distinct colours, the main one first", () => {
  const p = pickPalette(pixels([[230, 40, 60, 400], [250, 160, 30, 200], [30, 160, 200, 150], [120, 50, 220, 100], [20, 20, 20, 300]]))
  assert.ok(p)
  assert.equal(p.colors.length, 4)
  assert.ok(hueGap(hueOf(p.colors[0]), 352) < 12, p.colors[0])
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) assert.ok(hueGap(hueOf(p.colors[i]), hueOf(p.colors[j])) >= 24, `${p.colors[i]} ${p.colors[j]}`)
  assert.match(p.deep, /^#[0-9a-f]{6}$/)
})

test("a cover of one colour is filled up with its neighbours", () => {
  const p = pickPalette(pixels([[40, 90, 220, 500]]))
  assert.ok(p)
  assert.equal(new Set(p.colors).size, 4)
})

test("grey, black and white covers have no palette", () => {
  assert.equal(pickPalette(pixels([[128, 128, 128, 300], [0, 0, 0, 300], [255, 255, 255, 300]])), null)
  assert.equal(pickPalette([]), null)
})

test("the accent makes a palette when there is no cover", () => {
  const p = paletteFrom("#1f72fe")
  assert.equal(p.colors.length, 4)
  assert.ok(p.colors.every((c) => /^#[0-9a-f]{6}$/.test(c)))
  assert.equal(paletteFrom("nonsense").colors.length, 4)
})
