import { test } from "node:test"
import assert from "node:assert/strict"
import { shortcutKey } from "../src/lib/keys-core.ts"

test("shortcuts: Latin layouts by character, Caps Lock ignored", () => {
  assert.equal(shortcutKey("f", "KeyF"), "f")
  assert.equal(shortcutKey("F", "KeyF"), "f")
  // AZERTY: the key in Q's place types "a", and means a.
  assert.equal(shortcutKey("a", "KeyQ"), "a")
  assert.equal(shortcutKey("[", "BracketLeft"), "[")
  assert.equal(shortcutKey(",", "Comma"), ",")
  assert.equal(shortcutKey("?", "Slash"), "?")
})

test("shortcuts: non-Latin layouts by the key's place", () => {
  assert.equal(shortcutKey("а", "KeyF"), "f") // Russian
  assert.equal(shortcutKey("л", "KeyK"), "k")
  assert.equal(shortcutKey("х", "BracketLeft"), "[")
  assert.equal(shortcutKey("ъ", "BracketRight"), "]")
  assert.equal(shortcutKey("б", "Comma"), ",")
  assert.equal(shortcutKey("φ", "KeyF"), "f") // Greek
  assert.equal(shortcutKey("ب", "KeyF"), "f") // Arabic
})

test("shortcuts: keys that are not characters mean nothing here", () => {
  assert.equal(shortcutKey("ArrowLeft", "ArrowLeft"), null)
  assert.equal(shortcutKey(" ", "Space"), null)
  assert.equal(shortcutKey("Dead", "BracketLeft"), null)
})
