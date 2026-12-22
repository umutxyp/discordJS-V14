import test from "node:test"
import assert from "node:assert/strict"
import { firstPlayable, offlineCandidates } from "../src/lib/offline-core.ts"

test("offline, the queue is looked at from the next song, round again with repeat all", () => {
  assert.deepEqual(offlineCandidates(1, 5, false, 300), [2, 3, 4])
  assert.deepEqual(offlineCandidates(1, 5, true, 300), [2, 3, 4, 0])
  // The last song: nothing after it, unless the queue goes round.
  assert.deepEqual(offlineCandidates(4, 5, false, 300), [])
  assert.deepEqual(offlineCandidates(4, 5, true, 300), [0, 1, 2, 3])
  // Never the song itself, and never past `max`.
  assert.ok(!offlineCandidates(2, 5, true, 300).includes(2))
  assert.deepEqual(offlineCandidates(0, 10_000, false, 3), [1, 2, 3])
  assert.deepEqual(offlineCandidates(-1, 3, false, 300), [0, 1, 2])
  assert.deepEqual(offlineCandidates(0, 0, true, 300), [])
})

test("the first song on this computer is the one that plays", () => {
  const onDisk = new Set([3, 0])
  assert.equal(firstPlayable([2, 3, 4, 0], (i) => onDisk.has(i)), 3)
  assert.equal(firstPlayable([4], (i) => onDisk.has(i)), null)
  assert.equal(firstPlayable([], () => true), null)
})
