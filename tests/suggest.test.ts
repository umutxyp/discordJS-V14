import { test } from "node:test"
import assert from "node:assert/strict"
import { SUGGEST_MAX, createSuggestCache, mergeSuggestions, parseSuggestions, popularFor, suggestKey } from "../src/lib/suggest-core.ts"

test("the key: one line, lower case, single spaces; nothing under two letters", () => {
  assert.equal(suggestKey("  Tarkan   KUZU Kuzu "), "tarkan kuzu kuzu")
  assert.equal(suggestKey("a\nb"), "a b")
  assert.equal(suggestKey("a"), "")
  assert.equal(suggestKey("   "), "")
  assert.equal(suggestKey("x".repeat(200)).length, 80)
})

test("the server's answer: strings only, cleaned, no repeats, never the typed words, at most three", () => {
  assert.deepEqual(parseSuggestions(null, "tar"), [])
  assert.deepEqual(parseSuggestions({ queries: "tarkan" }, "tar"), [])
  assert.deepEqual(
    parseSuggestions({ queries: ["tarkan", "Tarkan", "tar", 42, null, " tarkan  şımarık ", "t", "x".repeat(81), "tarkan kuzu kuzu", "tarkan dudu"] }, "TAR"),
    ["tarkan", "tarkan şımarık", "tarkan kuzu kuzu"],
  )
  assert.equal(parseSuggestions({ queries: ["ab", "abc", "abd", "abe", "abf"] }, "a").length, SUGGEST_MAX)
})

test("while a longer text is on its way, the last answer still helps when it fits", () => {
  const answer = { key: "tar", list: ["tarkan", "tarkan şımarık", "tarık akan"] }
  assert.deepEqual(popularFor(answer, "tar"), answer.list)
  assert.deepEqual(popularFor(answer, "tark"), ["tarkan", "tarkan şımarık"])
  assert.deepEqual(popularFor(answer, "ta"), [], "a shorter text needs its own answer")
  assert.deepEqual(popularFor(answer, "duman"), [])
  assert.deepEqual(popularFor({ key: "", list: [] }, "tar"), [])
})

test("recent searches that fit come first (at most two), then popular ones, at most three in all", () => {
  const recent = ["Duman Senden Daha Güzel", "dua lipa", "duman", "Duman Bu Akşam", "sezen aksu"]
  const popular = ["duman bu akşam", "duman köprüaltı", "duman yürek"]
  assert.deepEqual(mergeSuggestions("duman", recent, popular), [
    { query: "Duman Senden Daha Güzel", recent: true },
    { query: "Duman Bu Akşam", recent: true },
    { query: "duman köprüaltı", recent: false },
  ])
  assert.deepEqual(mergeSuggestions("sez", [], ["sezen aksu"]), [{ query: "sezen aksu", recent: false }])
  assert.deepEqual(mergeSuggestions("d", recent, popular), [], "nothing under two letters")
  assert.deepEqual(mergeSuggestions("Duman", ["duman"], ["DUMAN"]), [], "never the typed words")
})

test("the cache keeps the newest entries and forgets old answers", () => {
  let now = 0
  const cache = createSuggestCache<string[]>(2, 1000, () => now)
  cache.set("a", ["1"])
  cache.set("b", ["2"])
  assert.deepEqual(cache.get("a"), ["1"]) // "a" is now the newest
  cache.set("c", ["3"])
  assert.equal(cache.get("b"), undefined, "the least recently used goes")
  assert.deepEqual(cache.get("a"), ["1"])
  cache.set("short", [], 100)
  now = 150
  assert.equal(cache.get("short"), undefined, "a failure is asked again sooner")
  now = 1200
  assert.equal(cache.get("a"), undefined)
  assert.ok(cache.size <= 2)
})
