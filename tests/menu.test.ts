import { test } from "node:test"
import assert from "node:assert/strict"
import { MENU_MARGIN, placeMenu } from "../src/lib/menu-core.ts"

const W = 1200
const H = 800

test("a menu that fits below opens below the point", () => {
  assert.deepEqual(placeMenu(100, 200, undefined, 220, 300, W, H), { x: 100, y: 200, up: false })
})

test("a menu from a button at the bottom (the player bar's ⋯) opens above the button", () => {
  // The button spans 740..772; the menu would start at 776.
  const p = placeMenu(900, 776, 736, 220, 380, W, H)
  assert.equal(p.up, true)
  assert.equal(p.y, 736 - 380)
  assert.equal(p.maxHeight, undefined)
})

test("a right-click near the bottom opens upwards from the point", () => {
  const p = placeMenu(300, 700, undefined, 220, 300, W, H)
  assert.deepEqual(p, { x: 300, y: 400, up: true })
})

test("too tall either way: the roomier side, capped, scrolling", () => {
  const above = placeMenu(300, 600, undefined, 220, 900, W, H)
  assert.equal(above.up, true)
  assert.equal(above.y, MENU_MARGIN)
  assert.equal(above.maxHeight, 600 - MENU_MARGIN)
  const below = placeMenu(300, 150, undefined, 220, 900, W, H)
  assert.equal(below.up, false)
  assert.equal(below.y, 150)
  assert.equal(below.maxHeight, H - MENU_MARGIN - 150)
})

test("kept inside the window sideways", () => {
  assert.equal(placeMenu(1150, 100, undefined, 220, 100, W, H).x, W - 220 - MENU_MARGIN)
  assert.equal(placeMenu(-40, 100, undefined, 220, 100, W, H).x, MENU_MARGIN)
})
