// Focus mode's Cover theme: the cover blurred into soft fields (src/ui/focus/ambient-core.ts).
// Run with `npm test` (Node 22.6+ runs TypeScript directly).

import { test } from "node:test"
import assert from "node:assert/strict"
import { blur, fadeEdges, grade } from "../src/ui/focus/ambient-core.ts"

function image(w: number, h: number, at: (x: number, y: number) => [number, number, number, number]): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set(at(x, y), (y * w + x) * 4)
  return px
}
const pixel = (px: Uint8ClampedArray, w: number, x: number, y: number) => [...px.slice((y * w + x) * 4, (y * w + x) * 4 + 4)]

test("a picture of one colour stays that colour when blurred", () => {
  const px = image(16, 12, () => [40, 120, 200, 255])
  blur(px, 16, 12, 3, 3)
  for (let i = 0; i < px.length; i += 4) assert.deepEqual([...px.slice(i, i + 4)], [40, 120, 200, 255])
})

test("blurring spreads a hard edge into a gentle slope", () => {
  const w = 32
  const px = image(w, 4, (x) => (x < 16 ? [0, 0, 0, 255] : [255, 255, 255, 255]))
  blur(px, w, 4, 3, 3)
  const row = Array.from({ length: w }, (_, x) => pixel(px, w, x, 1)[0])
  // Never darker on the way to the light side, and no jump left at the edge.
  for (let x = 1; x < w; x++) assert.ok(row[x] >= row[x - 1])
  assert.ok(row[16] - row[15] < 40, `step at the edge: ${row[16] - row[15]}`)
  assert.ok(row[0] < 10 && row[w - 1] > 245)
})

test("grading saturates the colours and keeps the light under the ceiling", () => {
  const px = new Uint8ClampedArray([180, 120, 100, 255, 255, 255, 255, 255, 0, 0, 0, 255])
  grade(px, { saturation: 1.6, ceiling: 0.8, floor: 0.05 })
  const [r, g, b] = px
  const spread = (a: number[]) => Math.max(...a) - Math.min(...a)
  assert.ok(spread([r, g, b]) > spread([180, 120, 100]), "more colour")
  // White comes down under the ceiling; black comes up to the floor.
  assert.ok(px[4] <= 0.8 * 255 + 1 && px[4] > 150)
  assert.ok(px[8] >= 0.05 * 255 - 1 && px[8] < 20)
})

test("the soft layer is solid in the middle and gone at the corners", () => {
  const w = 40
  const px = image(w, w, () => [200, 100, 50, 255])
  fadeEdges(px, w, w, 0.2, 0.98)
  assert.equal(pixel(px, w, 20, 20)[3], 255)
  assert.equal(pixel(px, w, 0, 0)[3], 0)
  assert.equal(pixel(px, w, w - 1, w - 1)[3], 0)
  // Half way out, partly there.
  const mid = pixel(px, w, 20, 6)[3]
  assert.ok(mid > 0 && mid < 255, `alpha half way: ${mid}`)
  // The colour itself is left alone.
  assert.deepEqual(pixel(px, w, 0, 0).slice(0, 3), [200, 100, 50])
})
