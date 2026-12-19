import { test } from "node:test"
import assert from "node:assert/strict"
import { compareVersions, versionsToShow } from "../src/lib/versions.ts"

test("versions compare number by number", () => {
  assert.ok(compareVersions("0.3.10", "0.3.9") > 0)
  assert.ok(compareVersions("1.0.0", "0.99.99") > 0)
  assert.equal(compareVersions("0.3.8", "0.3.8"), 0)
  assert.equal(compareVersions("0.4", "0.4.0"), 0)
  assert.ok(compareVersions("0.3.7", "0.3.8") < 0)
})

test("what's new shows the releases missed, never one not installed yet", () => {
  const known = ["0.4.0", "0.3.9", "0.3.8"]
  assert.deepEqual(versionsToShow(known, "0.3.9", "0.3.7"), ["0.3.9", "0.3.8"])
  assert.deepEqual(versionsToShow(known, "0.3.9", "0.3.8"), ["0.3.9"])
  assert.deepEqual(versionsToShow(known, "0.3.9", "0.3.9"), [])
  // Updated from a version before the sheet existed: only this one.
  assert.deepEqual(versionsToShow(known, "0.3.8", null), ["0.3.8"])
  // A version without highlights: nothing.
  assert.deepEqual(versionsToShow(known, "0.3.10", null), [])
})
