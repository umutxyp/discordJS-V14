import { test } from "node:test"
import assert from "node:assert/strict"
import { FADE_MS, FADE_STEP_MS, SLEEP_OFF, fadeLevel, sleepRemaining, sleepState, sleepStep } from "../src/lib/sleepTimer.ts"

const T0 = 1_700_000_000_000
const time = (position: number, duration: number) => ({ position, duration })

test("choices: minutes from now, end of the song, or off", () => {
  assert.deepEqual(sleepState(null, T0), SLEEP_OFF)
  assert.deepEqual(sleepState(15, T0), { mode: "time", endsAt: T0 + 15 * 60_000, minutes: 15, fading: false })
  assert.deepEqual(sleepState("end", T0), { mode: "end", endsAt: null, minutes: null, fading: false })
})

test("time left: by the clock, or to the end of the song less the crossfade", () => {
  const s = sleepState(30, T0)
  assert.equal(sleepRemaining(s, T0 + 60_000, time(0, 0)), 29 * 60)
  assert.equal(sleepRemaining(s, T0 + 31 * 60_000, time(0, 0)), 0)
  const end = sleepState("end", T0)
  assert.equal(sleepRemaining(end, T0, time(100, 180)), 80)
  assert.equal(sleepRemaining(end, T0, time(100, 180), 5), 75)
  // A song of unknown length: not known.
  assert.equal(sleepRemaining(end, T0, time(100, 0)), null)
  assert.equal(sleepRemaining(SLEEP_OFF, T0, time(1, 2)), null)
})

test("the fade starts in the last ten seconds and lasts to the stopping point", () => {
  const s = sleepState(15, T0)
  const at = (msLeft: number) => T0 + 15 * 60_000 - msLeft
  assert.deepEqual(sleepStep(s, at(FADE_MS + 1), time(0, 0), true), { action: "wait" })
  assert.deepEqual(sleepStep(s, at(FADE_MS), time(0, 0), true), { action: "fade", ms: FADE_MS })
  assert.deepEqual(sleepStep(s, at(4000), time(0, 0), true), { action: "fade", ms: 4000 })
  // Overdue (the computer slept): the shortest fade.
  assert.deepEqual(sleepStep(s, at(-60_000), time(0, 0), true), { action: "fade", ms: FADE_STEP_MS })
  // Time is up while nothing plays: the timer just goes off.
  assert.deepEqual(sleepStep(s, at(1000), time(0, 0), false), { action: "off" })
  // Already fading, or off: nothing new.
  assert.deepEqual(sleepStep({ ...s, fading: true }, at(1000), time(0, 0), true), { action: "wait" })
  assert.deepEqual(sleepStep(SLEEP_OFF, T0, time(0, 0), true), { action: "wait" })
})

test("end of this song: fades before the end (and before a crossfade)", () => {
  const s = sleepState("end", T0)
  assert.deepEqual(sleepStep(s, T0, time(100, 200), true), { action: "wait" })
  assert.deepEqual(sleepStep(s, T0, time(192, 200), true), { action: "fade", ms: 8000 })
  assert.deepEqual(sleepStep(s, T0, time(180, 200), true, 5), { action: "wait" })
  assert.deepEqual(sleepStep(s, T0, time(186, 200), true, 5), { action: "fade", ms: 9000 })
  // Paused, or a song of unknown length: waits.
  assert.deepEqual(sleepStep(s, T0, time(195, 200), false), { action: "wait" })
  assert.deepEqual(sleepStep(s, T0, time(195, 0), true), { action: "wait" })
})

test("the fade goes down evenly to the ear and ends silent", () => {
  assert.equal(fadeLevel(0.8, 0), 0.8)
  assert.equal(fadeLevel(0.8, 1), 0)
  assert.equal(fadeLevel(1, 0.5), 0.25)
  assert.equal(fadeLevel(1, 2), 0)
  assert.equal(fadeLevel(1, -1), 1)
  let last = 1
  for (let p = 0.1; p <= 1; p += 0.1) {
    const v = fadeLevel(1, p)
    assert.ok(v < last)
    last = v
  }
})
