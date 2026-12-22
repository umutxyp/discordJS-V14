import { test } from "node:test"
import assert from "node:assert/strict"
import { SELECT_PAGE, enabledFrom, moveIndex, radioStep, typeAhead } from "../src/lib/select-core.ts"

const none = (n: number) => Array.from({ length: n }, () => false)

test("up and down move one choice and stop at the ends", () => {
  const d = none(4)
  assert.equal(moveIndex("ArrowDown", 1, d), 2)
  assert.equal(moveIndex("ArrowDown", 3, d), 3)
  assert.equal(moveIndex("ArrowUp", 1, d), 0)
  assert.equal(moveIndex("ArrowUp", 0, d), 0)
})

test("with nothing highlighted, down starts at the top and up at the bottom", () => {
  assert.equal(moveIndex("ArrowDown", -1, none(4)), 0)
  assert.equal(moveIndex("ArrowUp", -1, none(4)), 3)
})

test("choices that can't be taken are passed over", () => {
  const d = [false, true, true, false, true]
  assert.equal(moveIndex("ArrowDown", 0, d), 3)
  assert.equal(moveIndex("ArrowUp", 3, d), 0)
  // Nothing further down that can be taken: it stays.
  assert.equal(moveIndex("ArrowDown", 3, d), 3)
  assert.equal(moveIndex("End", 0, d), 3)
  assert.equal(moveIndex("Home", 3, [true, false, false]), 1)
})

test("Page Down and Page Up move a page, or to the end", () => {
  const d = none(30)
  assert.equal(moveIndex("PageDown", 0, d), SELECT_PAGE)
  assert.equal(moveIndex("PageDown", 25, d), 29)
  assert.equal(moveIndex("PageUp", 25, d), 25 - SELECT_PAGE)
  assert.equal(moveIndex("PageUp", 3, d), 0)
  // The choice a page on can't be taken: the nearest before it.
  const gap = none(30)
  gap[SELECT_PAGE] = true
  assert.equal(moveIndex("PageDown", 0, gap), SELECT_PAGE - 1)
})

test("other keys and an empty list don't move", () => {
  assert.equal(moveIndex("a", 0, none(3)), null)
  assert.equal(moveIndex("ArrowDown", -1, []), null)
})

test("enabledFrom finds the next choice that can be taken", () => {
  assert.equal(enabledFrom([true, false], 0, 1), 1)
  assert.equal(enabledFrom([true, true], 0, 1), -1)
  assert.equal(enabledFrom([false, true], 1, -1), 0)
})

const langs = ["English", "Español", "Deutsch", "Dansk", "Eesti", "Türkçe"]
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

test("typing the start of a choice goes to it", () => {
  assert.equal(typeAhead(langs, none(6), "d", 0), 2)
  assert.equal(typeAhead(langs, none(6), "da", 2), 3)
  assert.equal(typeAhead(langs, none(6), "tu", 0, fold), 5)
  assert.equal(typeAhead(langs, none(6), "x", 0), -1)
})

test("the same letter again steps through the choices starting with it, round to the top", () => {
  assert.equal(typeAhead(langs, none(6), "e", 0), 1)
  assert.equal(typeAhead(langs, none(6), "ee", 1), 4)
  assert.equal(typeAhead(langs, none(6), "eee", 4), 0)
})

test("more of a word keeps the choice it is on when it still matches, else looks further", () => {
  assert.equal(typeAhead(langs, none(6), "es", 1), 1)
  assert.equal(typeAhead(langs, none(6), "en", 1), 0)
})

test("typing passes over choices that can't be taken", () => {
  assert.equal(typeAhead(langs, [false, false, true, false, false, false], "d", 0), 3)
})

test("radio buttons: the arrows move along and round, Home and End to the ends", () => {
  assert.equal(radioStep("ArrowRight", 0, 3), 1)
  assert.equal(radioStep("ArrowDown", 2, 3), 0)
  assert.equal(radioStep("ArrowLeft", 0, 3), 2)
  assert.equal(radioStep("ArrowUp", 1, 3), 0)
  assert.equal(radioStep("Home", 2, 3), 0)
  assert.equal(radioStep("End", 0, 3), 2)
  assert.equal(radioStep("Enter", 0, 3), null)
  assert.equal(radioStep("ArrowRight", 0, 0), null)
})

test("radio buttons: left and right follow a right-to-left language", () => {
  assert.equal(radioStep("ArrowRight", 1, 3, true), 0)
  assert.equal(radioStep("ArrowLeft", 1, 3, true), 2)
  // Up and down don't change with the direction.
  assert.equal(radioStep("ArrowDown", 1, 3, true), 2)
})
