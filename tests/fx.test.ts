// Sound effects arithmetic (src/player/dsp-fx.ts).
// Run with `npm test` (Node 22.6+ runs TypeScript directly).

import { test } from "node:test"
import assert from "node:assert/strict"
import {
  BUTTERWORTH_Q_DB,
  FREEVERB_PRESETS,
  FX_MODES,
  biquadMagnitude,
  butterworth,
  freeverbImpulse,
  freeverbTunings,
  fxFraction,
  fxParams,
  isFxMode,
  panStereo,
  softClipCurve,
} from "../src/player/dsp-fx.ts"

const close = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`)

// ── modes and amounts ───────────────────────────────────────────────────────

test("the modes are the fixed list, and nothing else is one", () => {
  assert.deepEqual([...FX_MODES], ["off", "8d", "hall", "wide", "karaoke", "lofi", "nextroom"])
  for (const m of FX_MODES) assert.ok(isFxMode(m))
  for (const bad of ["", "OFF", "8D", "reverb", "toString", null, undefined, 3]) assert.equal(isFxMode(bad), false, String(bad))
})

test("the amount is 0–100, anything odd the default", () => {
  assert.equal(fxFraction(0), 0)
  assert.equal(fxFraction(100), 1)
  assert.equal(fxFraction(60), 0.6)
  assert.equal(fxFraction(-5), 0)
  assert.equal(fxFraction(500), 1)
  assert.equal(fxFraction(Number.NaN), 0.6)
})

test("every effect's numbers follow the spec", () => {
  const a = 0.6
  assert.deepEqual(fxParams("off", a), { mode: "off" })
  const d8 = fxParams("8d", a)
  assert.ok(d8.mode === "8d")
  close(d8.depth, 0.35 + 0.55 * a)
  close(d8.wet, 0.1 + 0.15 * a)
  assert.equal(d8.rateHz, 0.12)
  const hall = fxParams("hall", a)
  assert.ok(hall.mode === "hall")
  close(hall.dry, 1 - 0.25 * a)
  close(hall.wet, 0.55 * a)
  const kar = fxParams("karaoke", a)
  assert.ok(kar.mode === "karaoke")
  close(kar.dry, 1 - a)
  close(kar.wet, 1.4 * a)
  assert.equal(kar.lowpassHz, 200)
  const lofi = fxParams("lofi", a)
  assert.ok(lofi.mode === "lofi")
  close(lofi.highpassHz, 120 + 280 * a)
  close(lofi.lowpassHz, 9000 - 6000 * a)
  close(lofi.drive, 1 + 3 * a)
  assert.equal(lofi.out, 0.9)
  const next = fxParams("nextroom", a)
  assert.ok(next.mode === "nextroom")
  close(next.lowpassHz, 1200 - 850 * a)
  close(next.wet, 0.25 * a)
  // Out of range is kept within 0–1.
  assert.deepEqual(fxParams("hall", 7), fxParams("hall", 1))
  assert.deepEqual(fxParams("hall", -1), fxParams("hall", 0))
})

test("wide stereo: its matrix is the M/S formula, and mono stays as it was", () => {
  for (const a of [0, 0.3, 0.6, 1]) {
    const p = fxParams("wide", a)
    assert.ok(p.mode === "wide")
    const [L, R] = [0.7, -0.2]
    const M = (L + R) / 2
    const S = (L - R) / 2
    close(p.same * L + p.cross * R, p.c * (M + p.k * S), 1e-12)
    close(p.cross * L + p.same * R, p.c * (M - p.k * S), 1e-12)
    // A mono signal (L = R) only gets the level correction c.
    close(p.same + p.cross, p.c, 1e-12)
  }
  const none = fxParams("wide", 0)
  assert.ok(none.mode === "wide")
  assert.equal(none.same, 1)
  assert.equal(none.cross, 0)
})

// ── filters ─────────────────────────────────────────────────────────────────

test("Butterworth: −3 dB at the corner, flat in the pass band, falling 12 dB per octave", () => {
  const rate = 48000
  const lp = butterworth("lowpass", 1000, rate)
  const hp = butterworth("highpass", 1000, rate)
  const dB = (c: typeof lp, f: number) => 20 * Math.log10(biquadMagnitude(c, f, rate))
  close(dB(lp, 1000), -3.0103, 0.01)
  close(dB(hp, 1000), -3.0103, 0.01)
  close(dB(lp, 20), 0, 0.01)
  close(dB(hp, 20000), 0, 0.2)
  close(dB(lp, 4000) - dB(lp, 8000), 12, 1.5)
  // Web Audio takes the lowpass/highpass Q in dB.
  close(BUTTERWORTH_Q_DB, -3.0103, 1e-4)
})

// ── 8D ──────────────────────────────────────────────────────────────────────

test("the 8D panner is Web Audio's equal-power stereo panner", () => {
  // Centre: unchanged.
  assert.deepEqual(panStereo(0.5, -0.25, 0).map((v) => Number(v.toFixed(12))), [0.5, -0.25])
  // Hard left: everything in the left channel.
  const [l, r] = panStereo(0.5, 0.25, -1)
  close(l, 0.75, 1e-12)
  close(r, 0, 1e-12)
  // Hard right.
  const [l2, r2] = panStereo(0.5, 0.25, 1)
  close(l2, 0, 1e-12)
  close(r2, 0.75, 1e-12)
})

// ── Freeverb ────────────────────────────────────────────────────────────────

/** Freeverb as Jezar wrote it, one sample at a time: what freeverbImpulse must match. */
function referenceImpulse(rate: number, room: number, damp: number, length: number) {
  const t = freeverbTunings(rate)
  const feedback = room * 0.28 + 0.7
  const damp1 = damp * 0.4
  const damp2 = 1 - damp1
  const side = (combs: number[], aps: number[]) => {
    const cb = combs.map((n) => ({ buf: new Float64Array(n), i: 0, store: 0 }))
    const ab = aps.map((n) => ({ buf: new Float64Array(n), i: 0 }))
    return (x: number) => {
      let out = 0
      for (const c of cb) {
        const o = c.buf[c.i]
        c.store = o * damp2 + c.store * damp1
        c.buf[c.i] = x + c.store * feedback
        c.i = (c.i + 1) % c.buf.length
        out += o
      }
      for (const a of ab) {
        const b = a.buf[a.i]
        const o = -out + b
        a.buf[a.i] = out + b * 0.5
        a.i = (a.i + 1) % a.buf.length
        out = o
      }
      return out
    }
  }
  const L = side(t.combL, t.allpassL)
  const R = side(t.combR, t.allpassR)
  const l = new Float32Array(length)
  const r = new Float32Array(length)
  for (let n = 0; n < length; n++) {
    const m = n === 0 ? 1 : 0
    l[n] = 3 * L(m * 0.03)
    r[n] = 3 * R(m * 0.03)
  }
  return [l, r]
}

test("the impulse response is Freeverb sample for sample (before its fade-out)", () => {
  const rate = 22050
  const preset = { room: 0.55, damp: 0.5, seconds: 1 }
  const [l, r] = freeverbImpulse(rate, preset)
  const [rl, rr] = referenceImpulse(rate, preset.room, preset.damp, l.length)
  const fadeFrom = l.length - Math.floor(l.length * 0.1)
  for (let n = 0; n < fadeFrom; n++) {
    assert.equal(l[n], rl[n], `left ${n}`)
    assert.equal(r[n], rr[n], `right ${n}`)
  }
})

test("the delays scale with the sample rate; the right side is 23 samples (44.1 kHz) longer", () => {
  const t44 = freeverbTunings(44100)
  assert.deepEqual(t44.combL, [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617])
  assert.deepEqual(t44.combR, [1139, 1211, 1300, 1379, 1445, 1514, 1580, 1640])
  assert.deepEqual(t44.allpassL, [556, 441, 341, 225])
  assert.deepEqual(t44.allpassR, [579, 464, 364, 248])
  const t48 = freeverbTunings(48000)
  assert.deepEqual(t48.combL, [1215, 1293, 1390, 1476, 1548, 1623, 1695, 1760])
  assert.deepEqual(t48.combR, [1240, 1318, 1415, 1501, 1573, 1648, 1720, 1785])
  assert.deepEqual(t48.allpassL, [605, 480, 371, 245])
  assert.deepEqual(t48.allpassR, [630, 505, 396, 270])
})

test("the ROOM impulse at 48 kHz starts with these samples (reference for the Rust twin)", () => {
  // TODO: cross-check against the native engine's Freeverb (src-tauri/src/audio),
  // which runs the same filters live: these are its response to m = unit impulse.
  const [l, r] = freeverbImpulse(48000, FREEVERB_PRESETS.room)
  assert.equal(l.length, 96000)
  const first: [number, number, number][] = []
  for (let i = 0; i < l.length && first.length < 8; i++) if (l[i] !== 0 || r[i] !== 0) first.push([i, l[i], r[i]])
  const g = Math.fround(0.09)
  assert.deepEqual(first, [
    [1215, g, 0],
    [1240, 0, g],
    [1293, g, 0],
    [1318, 0, g],
    [1390, g, 0],
    [1415, 0, g],
    [1460, -g, 0],
    [1476, g, 0],
  ])
  // Further in, where every comb and allpass has had its say.
  close(l[4000], -0.0614929236471653, 1e-7)
  close(r[4000], 0.03144215792417526, 1e-7)
  close(l[24000], -0.0005004022386856377, 1e-7)
  close(r[24000], -0.002737944247201085, 1e-7)
})

test("the impulse response is deterministic, delayed by its pre-delay, and fades out to 0", () => {
  const a = freeverbImpulse(44100, FREEVERB_PRESETS.small)
  const b = freeverbImpulse(44100, FREEVERB_PRESETS.small)
  assert.deepEqual(a, b)
  assert.equal(Math.abs(a[0][a[0].length - 1]), 0)
  assert.equal(Math.abs(a[1][a[1].length - 1]), 0)
  const [hl] = freeverbImpulse(48000, FREEVERB_PRESETS.hall)
  assert.equal(hl.length, 192000)
  // 25 ms of silence (1200 samples), then the shortest comb (1215).
  assert.equal(hl.findIndex((v) => v !== 0), 1200 + 1215)
  for (const [l, r] of [a, freeverbImpulse(48000, FREEVERB_PRESETS.room)]) {
    for (let i = 0; i < l.length; i++) assert.ok(Number.isFinite(l[i]) && Number.isFinite(r[i]) && Math.abs(l[i]) < 1 && Math.abs(r[i]) < 1)
  }
})

// ── lo-fi ───────────────────────────────────────────────────────────────────

test("the soft clip keeps full scale and silence, and is odd and rising", () => {
  for (const d of [1, 2.8, 4]) {
    const c = softClipCurve(d, 4097)
    assert.equal(c.length, 4097)
    close(c[0], -1, 1e-6)
    close(c[4096], 1, 1e-6)
    assert.equal(c[2048], 0)
    for (let i = 1; i < c.length; i++) assert.ok(c[i] > c[i - 1])
    for (let i = 0; i < 2048; i++) close(c[i], -c[4096 - i], 1e-7)
    // Quiet parts are lifted: tanh(d·x)/tanh(d) > x for 0 < x < 1.
    close(c[3072], Math.fround(Math.tanh(d * 0.5) / Math.tanh(d)), 1e-7)
    assert.ok(c[3072] > 0.5)
  }
  const straight = softClipCurve(0, 5)
  assert.deepEqual([...straight], [-1, -0.5, 0, 0.5, 1])
})
