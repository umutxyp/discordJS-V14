/**
 * The arithmetic of the audio engine (src/player/engine.ts), kept free of the
 * DOM and Web Audio so it can be tested on its own (tests/audio.test.ts).
 */

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]

export const EQ_PRESETS: Record<string, number[]> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bass: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
  treble: [0, 0, 0, 0, 0, 0, 2, 4, 5, 6],
  vocal: [-2, -2, -1, 1, 3, 4, 3, 1, 0, -1],
  electronic: [5, 4, 1, 0, -2, 1, 0, 1, 4, 5],
  acoustic: [4, 3, 2, 1, 1, 1, 2, 3, 3, 2],
}

/** Each band's range, in dB (the sliders', the engine's and Rust's). */
export const EQ_MAX_DB = 12

/**
 * The preset the equalizer shows as chosen: its name, or "custom" for bands
 * set by hand (or a name this version does not know). Own keys only: "toString"
 * is not a preset.
 */
export function eqPresetShown(preset: string): string {
  return Object.prototype.hasOwnProperty.call(EQ_PRESETS, preset) ? preset : "custom"
}

/** Every band at 0 dB: the equalizer passes the sound unchanged. */
export function eqFlat(bands: readonly number[]): boolean {
  return bands.every((v) => !v)
}

/** The bands with band `i` set to `v`, kept within ±12 dB in half-decibel steps. */
export function eqWithBand(bands: readonly number[], i: number, v: number): number[] {
  const next = EQ_FREQUENCIES.map((_, k) => bands[k] ?? 0)
  const value = Number.isFinite(v) ? Math.round(Math.max(-EQ_MAX_DB, Math.min(EQ_MAX_DB, v)) * 2) / 2 : 0
  if (i >= 0 && i < next.length) next[i] = value || 0
  return next
}

/** A band's frequency as its slider is labelled: 32 … 500, then 1k … 16k. */
export function eqBandLabel(f: number): string {
  return f >= 1000 ? `${f / 1000}k` : String(f)
}

/** dB → linear gain. */
export const db = (v: number) => Math.pow(10, v / 20)

/** Loudness correction is kept within these bounds (dB). */
export const NORMALIZE_MIN_DB = -15
export const NORMALIZE_MAX_DB = 6

/** Gain (dB) that brings a song to the common level, from its loudness relative to it. */
export function normalizeGainDb(loudnessDb: number | null | undefined): number {
  if (loudnessDb == null || !Number.isFinite(loudnessDb)) return 0
  return Math.max(NORMALIZE_MIN_DB, Math.min(NORMALIZE_MAX_DB, -loudnessDb))
}

/** Equal-power crossfade curves: the sum of both songs' power stays constant. */
export function fadeCurve(direction: "in" | "out", from: number, to: number, points = 64): Float32Array {
  const curve = new Float32Array(points)
  for (let i = 0; i < points; i++) {
    const x = i / (points - 1)
    const shape = direction === "in" ? Math.sin((x * Math.PI) / 2) : Math.cos((x * Math.PI) / 2)
    curve[i] = direction === "in" ? from + (to - from) * shape : to + (from - to) * shape
  }
  return curve
}

/** One octave between bands: Q = √2 keeps neighbours from piling up. */
export const EQ_Q = Math.SQRT2

// ── EQ response ──────────────────────────────────────────────────────────
// The magnitude response of the EQ chain, with the formulas Web Audio uses for
// BiquadFilterNode (the Audio EQ Cookbook; shelves with S = 1).

type Kind = "lowshelf" | "highshelf" | "peaking"

function coefficients(kind: Kind, f0: number, gainDb: number, q: number, rate: number) {
  const A = Math.pow(10, gainDb / 40)
  const w0 = (2 * Math.PI * f0) / rate
  const cos = Math.cos(w0)
  const sin = Math.sin(w0)
  if (kind === "peaking") {
    const alpha = sin / (2 * q)
    return { b: [1 + alpha * A, -2 * cos, 1 - alpha * A], a: [1 + alpha / A, -2 * cos, 1 - alpha / A] }
  }
  const alpha = (sin / 2) * Math.SQRT2
  const s = 2 * Math.sqrt(A) * alpha
  if (kind === "lowshelf") {
    return {
      b: [A * (A + 1 - (A - 1) * cos + s), 2 * A * (A - 1 - (A + 1) * cos), A * (A + 1 - (A - 1) * cos - s)],
      a: [A + 1 + (A - 1) * cos + s, -2 * (A - 1 + (A + 1) * cos), A + 1 + (A - 1) * cos - s],
    }
  }
  return {
    b: [A * (A + 1 + (A - 1) * cos + s), -2 * A * (A - 1 + (A + 1) * cos), A * (A + 1 + (A - 1) * cos - s)],
    a: [A + 1 - (A - 1) * cos + s, 2 * (A - 1 - (A + 1) * cos), A + 1 - (A - 1) * cos - s],
  }
}

function magnitude(c: { b: number[]; a: number[] }, f: number, rate: number) {
  const w = (2 * Math.PI * f) / rate
  const re = (k: number[]) => k[0] + k[1] * Math.cos(-w) + k[2] * Math.cos(-2 * w)
  const im = (k: number[]) => k[1] * Math.sin(-w) + k[2] * Math.sin(-2 * w)
  return Math.hypot(re(c.b), im(c.b)) / Math.hypot(re(c.a), im(c.a))
}

/** Response of the whole chain in dB at frequency f. */
export function chainDb(bands: number[], f: number, q = EQ_Q, rate = 48000): number {
  let m = 1
  EQ_FREQUENCIES.forEach((f0, i) => {
    const kind: Kind = i === 0 ? "lowshelf" : i === EQ_FREQUENCIES.length - 1 ? "highshelf" : "peaking"
    m *= magnitude(coefficients(kind, f0, bands[i] ?? 0, q, rate), f, rate)
  })
  return 20 * Math.log10(m)
}

/** The highest point of the chain's response over 20 Hz – 20 kHz, in dB. */
export function eqPeakDb(bands: number[], q = EQ_Q): number {
  let max = -Infinity
  for (let i = 0; i <= 400; i++) max = Math.max(max, chainDb(bands, 20 * Math.pow(1000, i / 400), q))
  return max
}

/**
 * The preamp (dB) for a set of bands: minus the highest point of the chain's
 * actual response (neighbouring boosts add up), so the EQ never adds level.
 */
export function eqPreampDb(enabled: boolean, bands: number[]): number {
  if (!enabled || !bands.some((b) => b > 0)) return 0
  return -Math.max(0, eqPeakDb(bands.map((b) => Math.max(-12, Math.min(12, b || 0)))))
}

// ── limiter ──────────────────────────────────────────────────────────────
// The safety limiter at the end of the chain (a DynamicsCompressorNode).

export const LIMITER = { thresholdDb: -1, ratio: 20, kneeDb: 0, attackSec: 0.003, releaseSec: 0.25 }

/**
 * The gain Web Audio's compressor adds by itself ("makeup gain", Web Audio
 * spec: 0.6 × minus the curve's gain at 0 dBFS). Taking it back after the
 * limiter keeps music below the threshold exactly as loud as it was.
 */
export function limiterMakeupDb(l = LIMITER): number {
  const atFullScale = l.thresholdDb + (0 - l.thresholdDb) / l.ratio
  return 0.6 * -atFullScale
}
