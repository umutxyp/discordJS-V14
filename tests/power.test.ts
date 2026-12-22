import test from "node:test"
import assert from "node:assert/strict"
import { FrameWatch, tierFor } from "../src/lib/power-core.ts"

test("the power tier follows what the device has", () => {
  assert.equal(tierFor({ threads: 4, memoryMib: 16384 }), "lite")
  assert.equal(tierFor({ threads: 8, memoryMib: 4096 }), "lite")
  assert.equal(tierFor({ threads: 8, memoryMib: 8192 }), "normal")
  assert.equal(tierFor({ threads: 6, memoryMib: 32768 }), "normal")
  assert.equal(tierFor({ threads: 12, memoryMib: 16384 }), "rich")
  // Unknown memory (0) is not taken as little memory.
  assert.equal(tierFor({ threads: 8, memoryMib: 0 }), "normal")
  assert.equal(tierFor({ threads: 0, memoryMib: 0 }), "normal")
})

test("frames that come late show a struggling device, smooth ones do not", () => {
  const smooth = new FrameWatch()
  let seen = false
  for (let i = 0; i < 600; i++) seen ||= smooth.frame(16.7)
  assert.equal(seen, false)

  const slow = new FrameWatch()
  seen = false
  for (let i = 0; i < 600; i++) seen ||= slow.frame(45)
  assert.equal(seen, true)

  // A gap (hidden window) and a few hiccups among smooth frames are not struggling.
  const mixed = new FrameWatch()
  seen = false
  for (let i = 0; i < 600; i++) seen ||= mixed.frame(i % 10 === 0 ? 40 : i % 97 === 0 ? 5000 : 16.7)
  assert.equal(seen, false)
})
