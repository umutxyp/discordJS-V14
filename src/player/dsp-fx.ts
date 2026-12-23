/**
 * The arithmetic of the sound effects (8D, concert hall, wide stereo, vocals
 * down, lo-fi radio, party next door), kept free of the DOM and Web Audio so it
 * can be tested on its own (tests/fx.test.ts). The web engine (engine.ts)
 * builds its node graph from these numbers; the native engine
 * (src-tauri/src/audio) computes the same ones, so both sound the same.
 */

export const FX_MODES = ["off", "8d", "hall", "wide", "karaoke", "lofi", "nextroom"] as const

export type FxMode = (typeof FX_MODES)[number]

/** The amount a new install starts with (0–100). */
export const FX_DEFAULT_AMOUNT = 60

export function isFxMode(v: unknown): v is FxMode {
  return typeof v === "string" && (FX_MODES as readonly string[]).includes(v)
}

/** The setting's 0–100 as the 0–1 the formulas use; anything odd is the default. */
export function fxFraction(amount: number): number {
  const v = Number.isFinite(amount) ? amount : FX_DEFAULT_AMOUNT
  return Math.max(0, Math.min(100, v)) / 100
}

export type FxParams =
  | { mode: "off" }
  /** Equal-power panner swinging ±depth at rateHz, plus `wet` of the ROOM reverb. */
  | { mode: "8d"; depth: number; rateHz: number; wet: number }
  /** x·dry + wet·reverb_HALL(x). */
  | { mode: "hall"; dry: number; wet: number }
  /** L' = c(M + kS), R' = c(M − kS); as a matrix: L' = same·L + cross·R, R' = cross·L + same·R. */
  | { mode: "wide"; k: number; c: number; same: number; cross: number }
  /** dry·x + wet·(±S + LP(M)), LP a Butterworth lowpass at lowpassHz. */
  | { mode: "karaoke"; dry: number; wet: number; lowpassHz: number }
  /** Highpass → lowpass → tanh(drive·x)/tanh(drive) → ·out. */
  | { mode: "lofi"; highpassHz: number; lowpassHz: number; drive: number; out: number }
  /** F = lowpass at lowpassHz; F(x) + wet·reverb_SMALL(F(x)). */
  | { mode: "nextroom"; lowpassHz: number; wet: number }

/** Every number an effect needs, for `a` = amount / 100 (0–1; kept within it). */
export function fxParams(mode: FxMode, a: number): FxParams {
  a = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : FX_DEFAULT_AMOUNT / 100
  switch (mode) {
    case "8d":
      return { mode, depth: 0.35 + 0.55 * a, rateHz: 0.12, wet: 0.1 + 0.15 * a }
    case "hall":
      return { mode, dry: 1 - 0.25 * a, wet: 0.55 * a }
    case "wide": {
      const k = 1 + 1.2 * a
      const c = 1 / (1 + 0.25 * (k - 1))
      return { mode, k, c, same: (c * (1 + k)) / 2, cross: (c * (1 - k)) / 2 }
    }
    case "karaoke":
      return { mode, dry: 1 - a, wet: 1.4 * a, lowpassHz: 200 }
    case "lofi":
      return { mode, highpassHz: 120 + 280 * a, lowpassHz: 9000 - 6000 * a, drive: 1 + 3 * a, out: 0.9 }
    case "nextroom":
      return { mode, lowpassHz: 1200 - 850 * a, wet: 0.25 * a }
    default:
      return { mode: "off" }
  }
}

// ── Butterworth filters ──────────────────────────────────────────────────
// Second-order lowpass/highpass from the Audio EQ Cookbook with q = 1/√2.
// Web Audio's BiquadFilterNode takes a lowpass/highpass Q in dB, so the same
// filter there is Q = 20·log10(1/√2) ≈ −3.0103 dB. (WebKit versions that still
// use the older resonance formula clamp a negative Q to 0 dB, which is the
// same Butterworth response: damping √2.)

export const BUTTERWORTH_Q = Math.SQRT1_2
export const BUTTERWORTH_Q_DB = 20 * Math.log10(Math.SQRT1_2)

export interface Biquad {
  /** Normalized: a[0] = 1. */
  b: [number, number, number]
  a: [number, number, number]
}

export function butterworth(kind: "lowpass" | "highpass", f0: number, rate: number): Biquad {
  const w0 = (2 * Math.PI * f0) / rate
  const cos = Math.cos(w0)
  const alpha = Math.sin(w0) / (2 * BUTTERWORTH_Q)
  const a0 = 1 + alpha
  const b =
    kind === "lowpass"
      ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2]
      : [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2]
  return {
    b: [b[0] / a0, b[1] / a0, b[2] / a0],
    a: [1, (-2 * cos) / a0, (1 - alpha) / a0],
  }
}

/** A biquad's gain (linear) at frequency f. */
export function biquadMagnitude(c: Biquad, f: number, rate: number): number {
  const w = (2 * Math.PI * f) / rate
  const re = (k: number[]) => k[0] + k[1] * Math.cos(w) + k[2] * Math.cos(2 * w)
  const im = (k: number[]) => -k[1] * Math.sin(w) - k[2] * Math.sin(2 * w)
  return Math.hypot(re(c.b), im(c.b)) / Math.hypot(re(c.a), im(c.a))
}

// ── 8D panner ────────────────────────────────────────────────────────────

/**
 * Web Audio's StereoPannerNode for a stereo input (the Web Audio spec's
 * equal-power panning): one side is turned down and moved into the other.
 */
export function panStereo(l: number, r: number, p: number): [number, number] {
  p = Math.max(-1, Math.min(1, p))
  const x = p <= 0 ? p + 1 : p
  const gL = Math.cos((x * Math.PI) / 2)
  const gR = Math.sin((x * Math.PI) / 2)
  return p <= 0 ? [l + r * gL, r * gR] : [l * gL, r + l * gR]
}

// ── Freeverb ─────────────────────────────────────────────────────────────
// Jezar's Freeverb (public domain): eight damped combs in parallel, then four
// allpasses in series, per side; the right side's delays are 23 samples
// longer (at 44.1 kHz) for the stereo spread. The web engine plays it through
// a ConvolverNode with the impulse response computed here; the native engine
// runs the same filters live.

export interface FreeverbPreset {
  room: number
  damp: number
  /** Length of the impulse response (s). */
  seconds: number
  /** Silence before the reverb starts (s). */
  preDelay?: number
}

export const FREEVERB_PRESETS = {
  room: { room: 0.55, damp: 0.5, seconds: 2.0 },
  hall: { room: 0.88, damp: 0.35, seconds: 4.0, preDelay: 0.025 },
  small: { room: 0.5, damp: 0.7, seconds: 1.5 },
} satisfies Record<string, FreeverbPreset>

export type FreeverbPresetName = keyof typeof FREEVERB_PRESETS

const COMBS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]
const ALLPASSES = [556, 441, 341, 225]
const STEREO_SPREAD = 23

/** The delays (samples) at a sample rate: Freeverb's 44.1 kHz tunings, scaled and rounded. */
export function freeverbTunings(rate: number) {
  const t = (n: number) => Math.round((n * rate) / 44100)
  return {
    combL: COMBS.map(t),
    combR: COMBS.map((n) => t(n + STEREO_SPREAD)),
    allpassL: ALLPASSES.map(t),
    allpassR: ALLPASSES.map((n) => t(n + STEREO_SPREAD)),
  }
}

/**
 * One side of the reverb over a whole signal: every comb over all of it (summed
 * in comb order, as Freeverb sums them per sample), then the allpasses in
 * series. The filters are linear and independent, so this is exactly the
 * per-sample loop, only quicker.
 */
function freeverbSide(input: Float64Array, combs: number[], allpasses: number[], room: number, damp: number): Float64Array {
  const feedback = room * 0.28 + 0.7
  const damp1 = damp * 0.4
  const damp2 = 1 - damp1
  const n = input.length
  const sum = new Float64Array(n)
  for (const len of combs) {
    const buf = new Float64Array(len)
    let i = 0
    let store = 0
    for (let t = 0; t < n; t++) {
      const out = buf[i]
      store = out * damp2 + store * damp1
      buf[i] = input[t] + store * feedback
      if (++i === len) i = 0
      sum[t] += out
    }
  }
  for (const len of allpasses) {
    const buf = new Float64Array(len)
    let i = 0
    for (let t = 0; t < n; t++) {
      const b = buf[i]
      const x = sum[t]
      sum[t] = -x + b
      buf[i] = x + b * 0.5
      if (++i === len) i = 0
    }
  }
  return sum
}

/**
 * The reverb's response (left, right) to a unit impulse on its mono input
 * m = (L + R) / 2: Freeverb's input gain (0.03 on m) and wet scale (3)
 * included, `preDelay` as leading silence, `seconds` long, the last 10 %
 * faded out along a half cosine so the tail ends at exactly 0.
 * Deterministic: the same rate and preset always give the same samples.
 */
export function freeverbImpulse(rate: number, preset: FreeverbPreset): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const length = Math.max(1, Math.round(preset.seconds * rate))
  const lead = Math.max(0, Math.round((preset.preDelay ?? 0) * rate))
  const t = freeverbTunings(rate)
  const input = new Float64Array(length)
  if (lead < length) input[lead] = 0.03
  const left = freeverbSide(input, t.combL, t.allpassL, preset.room, preset.damp)
  const right = freeverbSide(input, t.combR, t.allpassR, preset.room, preset.damp)
  const outL = new Float32Array(length)
  const outR = new Float32Array(length)
  const fade = Math.max(1, Math.floor(length * 0.1))
  const fadeFrom = length - fade
  for (let n = 0; n < length; n++) {
    const g = n < fadeFrom ? 1 : 0.5 * (1 + Math.cos((Math.PI * (n - fadeFrom + 1)) / fade))
    outL[n] = 3 * left[n] * g
    outR[n] = 3 * right[n] * g
  }
  return [outL, outR]
}

// ── Lo-fi ────────────────────────────────────────────────────────────────

/**
 * The lo-fi soft clip for a WaveShaperNode: tanh(d·x)/tanh(d) at n points
 * evenly over [−1, 1] (Web Audio holds the end values for inputs beyond, which
 * is the clamp). Full scale stays full scale; d ≤ 0 is a straight line.
 */
export function softClipCurve(d: number, n = 4097): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(Math.max(2, Math.floor(n)))
  const last = curve.length - 1
  const norm = d > 0 ? Math.tanh(d) : 1
  for (let i = 0; i <= last; i++) {
    const x = (2 * i) / last - 1
    curve[i] = d > 0 ? Math.tanh(d * x) / norm : x
  }
  return curve
}
