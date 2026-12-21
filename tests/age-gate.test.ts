import { test } from "node:test"
import assert from "node:assert/strict"
import { mayBeAgeGated } from "../src/lib/age-gate.ts"

test("age gate: words YouTube checks the age for, inside words and in any case", () => {
  for (const q of ["akiaura pussypodium", "Pussypodium", "lil wayne PUSSY money weed", "nsfw remix"]) assert.ok(mayBeAgeGated(q), q)
  for (const q of ["", "akiaura", "tarkan şımarık", "lo-fi rainy night"]) assert.ok(!mayBeAgeGated(q), q)
})
