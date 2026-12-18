// Audio engine arithmetic and the tempo/key analysis.
// Run with `npm test` (Node 22.6+ runs TypeScript directly).

import { test } from "node:test"
import assert from "node:assert/strict"
import {
  EQ_PRESETS,
  NORMALIZE_MAX_DB,
  NORMALIZE_MIN_DB,
  db,
  eqPeakDb,
  eqPreampDb,
  fadeCurve,
  normalizeGainDb,
  limiterMakeupDb,
  LIMITER,
} from "../src/player/dsp.ts"
import { analyze, camelot } from "../src/analysis/analyze.ts"

// ── loudness normalization ──────────────────────────────────────────────────

test("normalization turns loud songs down and quiet songs up, within bounds", () => {
  assert.equal(normalizeGainDb(4.5), -4.5)
  assert.equal(normalizeGainDb(-3), 3)
  assert.equal(normalizeGainDb(-20), NORMALIZE_MAX_DB)
  assert.equal(normalizeGainDb(40), NORMALIZE_MIN_DB)
  assert.equal(normalizeGainDb(null), 0)
  assert.equal(normalizeGainDb(undefined), 0)
  assert.equal(normalizeGainDb(Number.NaN), 0)
})

// ── crossfade ───────────────────────────────────────────────────────────────

test("crossfade curves start and end where they should", () => {
  const fadeIn = fadeCurve("in", 0, 0.8)
  const fadeOut = fadeCurve("out", 0.8, 0)
  assert.equal(fadeIn[0], 0)
  assert.ok(Math.abs(fadeIn[fadeIn.length - 1] - 0.8) < 1e-6)
  assert.ok(Math.abs(fadeOut[0] - 0.8) < 1e-6)
  assert.ok(Math.abs(fadeOut[fadeOut.length - 1]) < 1e-6)
})

test("crossfade keeps the total power steady (no dip in the middle)", () => {
  const fadeIn = fadeCurve("in", 0, 1)
  const fadeOut = fadeCurve("out", 1, 0)
  for (let i = 0; i < fadeIn.length; i++) {
    const power = fadeIn[i] ** 2 + fadeOut[i] ** 2
    assert.ok(Math.abs(power - 1) < 1e-5, `power ${power} at point ${i}`)
  }
})

test("crossfade curves only ever move one way", () => {
  const fadeIn = fadeCurve("in", 0, 1)
  const fadeOut = fadeCurve("out", 1, 0)
  for (let i = 1; i < fadeIn.length; i++) {
    assert.ok(fadeIn[i] >= fadeIn[i - 1])
    assert.ok(fadeOut[i] <= fadeOut[i - 1])
  }
})

// ── equalizer ───────────────────────────────────────────────────────────────

test("a flat or disabled EQ changes nothing", () => {
  assert.ok(Math.abs(eqPeakDb(EQ_PRESETS.flat)) < 1e-9)
  assert.equal(eqPreampDb(false, [12, 12, 12, 12, 12, 12, 12, 12, 12, 12]), 0)
  assert.equal(eqPreampDb(true, EQ_PRESETS.flat), 0)
  assert.equal(eqPreampDb(true, [-6, -3, 0, 0, 0, 0, 0, 0, 0, 0]), 0)
})

test("a single band boosts by its own amount at its frequency", () => {
  const bands = [0, 0, 0, 0, 0, 6, 0, 0, 0, 0] // +6 dB at 1 kHz
  const peak = eqPeakDb(bands)
  assert.ok(Math.abs(peak - 6) < 0.3, `peak ${peak}`)
})

test("with its preamp the EQ never raises the level (every preset, and the worst case)", () => {
  const cases = [...Object.values(EQ_PRESETS), Array(10).fill(12), [12, 0, 12, 0, 12, 0, 12, 0, 12, 0]]
  for (const bands of cases) {
    const net = eqPeakDb(bands) + eqPreampDb(true, bands)
    assert.ok(net <= 1e-6, `${bands.join(",")}: ${net.toFixed(2)} dB over`)
  }
})

test("db() converts decibels to gain", () => {
  assert.equal(db(0), 1)
  assert.ok(Math.abs(db(-6) - 0.501) < 0.001)
  assert.ok(Math.abs(db(6) - 1.995) < 0.001)
})

test("the limiter's own makeup gain is taken back (Web Audio spec formula)", () => {
  // threshold -1 dB, ratio 20: the curve gives -0.95 dB at full scale, makeup 0.57 dB
  assert.ok(Math.abs(limiterMakeupDb(LIMITER) - 0.57) < 1e-9)
  assert.ok(Math.abs(limiterMakeupDb({ ...LIMITER, thresholdDb: -6, ratio: 4 }) - 2.7) < 1e-9)
})

// ── tempo and key ───────────────────────────────────────────────────────────

const RATE = 11025

/** Kick drum on every beat, a sustained chord, a little noise. */
function synth(bpm: number, midiNotes: number[], seconds = 30) {
  const x = new Float32Array(seconds * RATE)
  const beat = 60 / bpm
  let seed = 1
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.02
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE
    const phase = t % beat
    const kick = phase < 0.08 ? Math.sin(2 * Math.PI * 60 * phase) * Math.exp(-phase * 40) : 0
    let tone = 0
    for (const m of midiNotes) tone += Math.sin(2 * Math.PI * 440 * 2 ** ((m - 69) / 12) * t)
    x[i] = 0.6 * kick + 0.08 * tone + noise()
  }
  return x
}

const SONGS: [bpm: number, notes: number[], key: string, mode: "major" | "minor", camelot: string][] = [
  [128, [57, 60, 64, 69, 72], "A", "minor", "8A"],
  [95, [48, 52, 55, 60, 64, 67], "C", "major", "8B"],
  [140, [50, 53, 57, 62], "D", "minor", "7A"],
  [174, [55, 59, 62, 67], "G", "major", "9B"],
]

for (const [bpm, notes, key, mode, wheel] of SONGS) {
  test(`analysis: ${bpm} BPM, ${key} ${mode}`, () => {
    const f = analyze(synth(bpm, notes), RATE)
    assert.ok(Math.abs(f.bpm - bpm) <= 1.5, `tempo ${f.bpm}, expected ${bpm}`)
    assert.equal(f.mode, mode)
    assert.equal(["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"][f.key], key)
    assert.equal(f.camelot, wheel)
    assert.ok(f.bpmConfidence > 0 && f.bpmConfidence <= 1)
    assert.ok(f.keyConfidence > 0 && f.keyConfidence <= 1)
  })
}

test("analysis of silence reports no confident tempo", () => {
  const f = analyze(new Float32Array(30 * RATE), RATE)
  assert.ok(!(f.bpmConfidence > 0.5), `confidence ${f.bpmConfidence}`)
})

test("Camelot wheel", () => {
  assert.equal(camelot(0, "major"), "8B") // C
  assert.equal(camelot(9, "minor"), "8A") // A minor
  assert.equal(camelot(7, "major"), "9B") // G
  assert.equal(camelot(4, "minor"), "9A") // E minor
  assert.equal(camelot(11, "major"), "1B") // B
  assert.equal(camelot(8, "minor"), "1A") // A♭ minor
})
