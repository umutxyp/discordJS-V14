import { test } from "node:test"
import assert from "node:assert/strict"
import { songLinkPlan } from "../src/lib/deeplink-core.ts"

test("a song link starts the song only when nothing plays", () => {
  // Stopped or paused: it starts (from the queue when it is there).
  assert.deepEqual(songLinkPlan({ playing: false, currentIndex: -1, queueIndex: -1 }), { kind: "start" })
  assert.deepEqual(songLinkPlan({ playing: false, currentIndex: 3, queueIndex: 5 }), { kind: "start" })
  assert.deepEqual(songLinkPlan({ playing: false, currentIndex: 3, queueIndex: 3 }), { kind: "start" })
})

test("while music plays, a song link is offered, never forced", () => {
  assert.deepEqual(songLinkPlan({ playing: true, currentIndex: 2, queueIndex: -1 }), { kind: "offer", canQueue: true })
  // Already in the queue: only Play now.
  assert.deepEqual(songLinkPlan({ playing: true, currentIndex: 2, queueIndex: 7 }), { kind: "offer", canQueue: false })
  // The very song that plays: nothing happens.
  assert.deepEqual(songLinkPlan({ playing: true, currentIndex: 2, queueIndex: 2 }), { kind: "none" })
})
