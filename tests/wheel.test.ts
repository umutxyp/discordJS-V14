import { test } from "node:test"
import assert from "node:assert/strict"
import { BURST_MS, GLIDE_MS, MIN_STEP, clampTarget, classify, glide, isFixedPointLines, stepFor, type WheelMemory } from "../src/lib/wheel-core.ts"

const fresh = (): WheelMemory => ({ kind: null, time: 0 })

test("a clicking wheel's deltas (lines in 16.16 fixed point, 40 px a line) are recognised", () => {
  // Recorded from a real mouse in WKWebView: a slow notch, then a faster spin.
  for (const d of [4.000244140625, 55.4522705078125, 224.8333740234375, 294.6343994140625, -50.8544921875, -203.968505859375]) {
    assert.equal(isFixedPointLines(d), true, String(d))
  }
})

test("a trackpad's deltas are not taken for a wheel", () => {
  for (const d of [0, 1, 7, 12, 40, 0.5, 1.5, 3.25, 10.3]) assert.equal(isFixedPointLines(d), false, String(d))
})

test("whole numbers follow the burst they are in", () => {
  const m = fresh()
  assert.equal(classify({ deltaY: 3, deltaMode: 0, time: 1000 }, m), "trackpad")
  // 40 px inside a trackpad's burst (two frames coalesced) stays the trackpad's.
  assert.equal(classify({ deltaY: 40, deltaMode: 0, time: 1016 }, m), "trackpad")
  assert.equal(classify({ deltaY: 4.000244140625, deltaMode: 0, time: 3000 }, m), "wheel")
  assert.equal(classify({ deltaY: 40, deltaMode: 0, time: 3050 }, m), "wheel")
})

test("a lone whole number starts as a wheel only when it is whole lines", () => {
  assert.equal(classify({ deltaY: 80, deltaMode: 0, time: 5000 }, fresh()), "wheel")
  assert.equal(classify({ deltaY: 12, deltaMode: 0, time: 5000 }, fresh()), "trackpad")
  const m = fresh()
  classify({ deltaY: 2, deltaMode: 0, time: 1000 }, m)
  assert.equal(classify({ deltaY: 120, deltaMode: 0, time: 1000 + BURST_MS + 1 }, m), "wheel")
})

test("line and page deltas are a wheel's", () => {
  assert.equal(classify({ deltaY: 3, deltaMode: 1, time: 0 }, fresh()), "wheel")
  assert.equal(classify({ deltaY: 1, deltaMode: 2, time: 0 }, fresh()), "wheel")
})

test("a step is at least MIN_STEP and keeps the system's speed above it", () => {
  assert.equal(stepFor({ deltaY: 4.000244140625, deltaMode: 0 }, 800), MIN_STEP)
  assert.equal(stepFor({ deltaY: -4.000244140625, deltaMode: 0 }, 800), -MIN_STEP)
  assert.equal(stepFor({ deltaY: 224.5, deltaMode: 0 }, 800), 224.5)
  assert.equal(stepFor({ deltaY: 3, deltaMode: 1 }, 800), 120)
  assert.equal(stepFor({ deltaY: 1, deltaMode: 2 }, 800), 800)
  assert.equal(stepFor({ deltaY: 0, deltaMode: 0 }, 800), 0)
})

test("the glide closes in on its target and lands on it", () => {
  let at = 0
  for (let i = 0; i < 3 * (GLIDE_MS / 16); i++) at = glide(at, 100, 16)
  assert.ok(at > 90 && at < 100, String(at))
  for (let i = 0; i < 60; i++) at = glide(at, 100, 16)
  assert.equal(at, 100)
  assert.equal(glide(50, 50, 16), 50)
  assert.equal(glide(10, 100, 0), 10)
})

test("targets stay inside the scroller", () => {
  assert.equal(clampTarget(-20, 500), 0)
  assert.equal(clampTarget(620, 500), 500)
  assert.equal(clampTarget(250, 500), 250)
})
