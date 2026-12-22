// The equalizer helpers the player bar's quick equalizer and Settings share (src/player/dsp.ts).
// Run with `npm test` (Node 22.6+ runs TypeScript directly).

import { test } from "node:test"
import assert from "node:assert/strict"
import { EQ_FREQUENCIES, EQ_MAX_DB, EQ_PRESETS, eqBandLabel, eqFlat, eqPreampDb, eqPresetShown, eqWithBand } from "../src/player/dsp.ts"

test("a known preset shows as itself; hand-set or unknown bands show as Custom", () => {
  for (const key of Object.keys(EQ_PRESETS)) assert.equal(eqPresetShown(key), key)
  assert.equal(eqPresetShown("custom"), "custom")
  assert.equal(eqPresetShown("party"), "custom")
  assert.equal(eqPresetShown(""), "custom")
  // Not a preset, though every object answers to them.
  assert.equal(eqPresetShown("toString"), "custom")
  assert.equal(eqPresetShown("constructor"), "custom")
  assert.equal(eqPresetShown("__proto__"), "custom")
})

test("flat means every band at 0 dB, and a flat equalizer adds no preamp", () => {
  assert.equal(eqFlat(EQ_PRESETS.flat), true)
  assert.equal(eqFlat([]), true)
  assert.equal(eqFlat([0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5]), false)
  assert.equal(eqFlat(EQ_PRESETS.bass), false)
  // On but flat sounds the same as off: why the equalizer can be on by default.
  assert.equal(eqPreampDb(true, EQ_PRESETS.flat), eqPreampDb(false, EQ_PRESETS.flat))
})

test("setting one band changes only that band, within ±12 dB in half-decibel steps", () => {
  const bass = EQ_PRESETS.bass
  const next = eqWithBand(bass, 9, 3)
  assert.deepEqual(next, [6, 5, 4, 2, 0, 0, 0, 0, 0, 3])
  // A new array: the settings store sees the change, the preset itself is untouched.
  assert.notEqual(next, bass)
  assert.equal(bass[9], 0)
  assert.equal(eqWithBand(bass, 0, 40)[0], EQ_MAX_DB)
  assert.equal(eqWithBand(bass, 0, -40)[0], -EQ_MAX_DB)
  assert.equal(eqWithBand(bass, 2, 1.26)[2], 1.5)
  assert.equal(eqWithBand(bass, 2, Number.NaN)[2], 0)
  assert.ok(Object.is(eqWithBand(bass, 2, -0.1)[2], 0), "no -0 in the saved settings")
  // Short or broken input still gives ten bands; a band out of range changes nothing.
  assert.deepEqual(eqWithBand([1, 2], 1, 4), [1, 4, 0, 0, 0, 0, 0, 0, 0, 0])
  assert.deepEqual(eqWithBand(bass, 10, 4), bass)
  assert.equal(eqWithBand(bass, -1, 4).length, EQ_FREQUENCIES.length)
})

test("band labels: hertz below 1 kHz, kilohertz from there", () => {
  assert.deepEqual(EQ_FREQUENCIES.map(eqBandLabel), ["32", "64", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"])
})
