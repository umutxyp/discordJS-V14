import { test } from "node:test"
import assert from "node:assert/strict"
import { rowWindow } from "../src/lib/window-core.ts"

test("the rows on screen and the overscan around them are drawn", () => {
  // Scrolled 46 rows down, 20 rows on screen.
  const { start, end } = rowWindow(-46 * 46, 20 * 46, 46, 5000, 12, 8)
  assert.ok(start <= 46 - 12)
  assert.ok(end >= 46 + 20 + 12)
})

test("the range moves in whole steps, not row by row", () => {
  const ranges = new Set<string>()
  for (let px = 0; px < 8 * 46; px += 5) {
    const r = rowWindow(-(400 * 46) - px, 900, 46, 5000, 12, 8)
    ranges.add(`${r.start}-${r.end}`)
  }
  // Eight rows of scrolling cross one step edge at most.
  assert.ok(ranges.size <= 2, [...ranges].join(" "))
  for (const r of ranges) assert.equal(Number(r.split("-")[0]) % 8, 0)
})

test("every row on screen, with the overscan, is always drawn", () => {
  for (let px = 0; px < 3000; px += 7) {
    const top = 120 - px
    const { start, end } = rowWindow(top, 900, 46, 5000, 12, 8)
    const first = Math.max(0, Math.floor(-top / 46))
    const last = Math.min(5000, Math.ceil((900 - top) / 46))
    assert.ok(start <= Math.max(0, first - 12), `${px}: ${start}`)
    assert.ok(end >= Math.min(5000, last + 12), `${px}: ${end}`)
  }
})

test("the range stays within the list", () => {
  assert.deepEqual(rowWindow(0, 900, 46, 10, 12, 8), { start: 0, end: 10 })
  assert.deepEqual(rowWindow(-1_000_000, 900, 46, 300, 12, 8), { start: 300, end: 300 })
  assert.deepEqual(rowWindow(2000, 900, 46, 300, 12, 8), { start: 0, end: 0 })
  assert.deepEqual(rowWindow(0, 900, 46, 0, 12, 8), { start: 0, end: 0 })
})

test("a list further down the page draws from its first row as it comes in", () => {
  // The list starts 300px below the top of the view.
  const { start, end } = rowWindow(300, 900, 46, 1000, 12, 8)
  assert.equal(start, 0)
  assert.ok(end >= Math.ceil(600 / 46) + 12)
})
