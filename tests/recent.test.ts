import { test } from "node:test"
import assert from "node:assert/strict"
import { MAX_RECENT, addRecent, cleanQuery, parseRecent, removeRecent } from "../src/lib/recent-core.ts"

test("newest first, one entry per search whatever its letter case", () => {
  let list: string[] = []
  list = addRecent(list, "Daft Punk")
  list = addRecent(list, "rainy night drive")
  list = addRecent(list, "daft punk")
  assert.deepEqual(list, ["daft punk", "rainy night drive"])
  list = addRecent(list, "  RAINY   night drive ")
  assert.deepEqual(list, ["RAINY night drive", "daft punk"])
  // Turkish dotted/dotless i and other scripts compare as the same search.
  assert.deepEqual(addRecent(["İstanbul"], "i̇stanbul").length, 1)
})

test("at most ten, too short or empty searches are not kept", () => {
  let list: string[] = []
  for (let i = 0; i < 15; i++) list = addRecent(list, `search ${i}`)
  assert.equal(list.length, MAX_RECENT)
  assert.equal(list[0], "search 14")
  assert.equal(list[9], "search 5")
  assert.deepEqual(addRecent(["abc"], " "), ["abc"])
  assert.deepEqual(addRecent(["abc"], "x"), ["abc"])
})

test("removing ignores letter case; cleaning makes one line", () => {
  assert.deepEqual(removeRecent(["Daft Punk", "abba"], "daft punk"), ["abba"])
  assert.equal(cleanQuery("a\nb\tc\u0000d"), "a b c d")
  assert.equal(cleanQuery("x".repeat(300)).length, 200)
})

test("what was saved is checked", () => {
  assert.deepEqual(parseRecent(null), [])
  assert.deepEqual(parseRecent("abba"), [])
  assert.deepEqual(parseRecent(["abba", 3, null, "ABBA", "x", " queen "]), ["abba", "queen"])
  assert.equal(parseRecent(Array.from({ length: 30 }, (_, i) => `q${i}`)).length, MAX_RECENT)
})
