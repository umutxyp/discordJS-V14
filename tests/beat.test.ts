import { test } from "node:test"
import assert from "node:assert/strict"
import { BeatFollower } from "../src/lib/beat-core.ts"

const FRAME = 1000 / 60

/** Feeds `seconds` of readings from `at(timeSec)`; returns every output. */
function run(f: BeatFollower, seconds: number, at: (t: number) => number): number[] {
  const out: number[] = []
  for (let i = 0; i < seconds * 60; i++) out.push(f.step(at(i / 60), FRAME))
  return out
}

test("a steady sound settles to nothing, loud or quiet", () => {
  for (const level of [0.95, 0.3]) {
    const out = run(new BeatFollower(), 6, () => level)
    assert.ok(out[out.length - 1] < 0.02, `level ${level}: ${out[out.length - 1]}`)
  }
})

test("kicks over a loud, compressed song still show as kicks", () => {
  // 120 BPM: a 60 ms kick to 1.0 over a bed at 0.8.
  const out = run(new BeatFollower(), 8, (t) => (t % 0.5 < 0.06 ? 1 : 0.8))
  const last = out.slice(-60)
  const high = Math.max(...last)
  const low = Math.min(...last)
  assert.ok(high > 0.4, `peak ${high}`)
  assert.ok(low < 0.15, `between kicks ${low}`)
})

test("a quiet song's kicks show too", () => {
  const out = run(new BeatFollower(), 8, (t) => (t % 0.5 < 0.06 ? 0.35 : 0.12))
  assert.ok(Math.max(...out.slice(-60)) > 0.4)
})

test("no reading, or a pause, brings it back to rest", () => {
  const f = new BeatFollower()
  run(f, 4, (t) => (t % 0.5 < 0.06 ? 1 : 0.5))
  let v = 1
  for (let i = 0; i < 90; i++) v = f.step(-1, FRAME)
  assert.equal(v < 0.01, true)
  for (let i = 0; i < 90; i++) v = f.decay(FRAME)
  assert.equal(v, 0)
})

test("a long gap between frames does not overshoot", () => {
  const f = new BeatFollower()
  run(f, 2, () => 0.5)
  const v = f.step(1, 10_000)
  assert.ok(v >= 0 && v <= 1)
})
