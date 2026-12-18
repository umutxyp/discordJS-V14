/**
 * Tempo and key of a stretch of music. Pure functions, no dependencies; run
 * in a Web Worker (analyze.worker.ts).
 *
 * Tempo: spectral-flux onset strength → autocorrelation over 60–200 BPM, with
 * a mild preference for tempos people tap along to (log-Gaussian around 120).
 * Key: chroma (pitch-class energy, 55 Hz–2 kHz) correlated with the
 * Krumhansl–Kessler major/minor profiles in all 12 transpositions.
 */

export interface AudioFeatures {
  bpm: number
  bpmConfidence: number
  /** Pitch class of the tonic, 0 = C … 11 = B. */
  key: number
  mode: "major" | "minor"
  keyConfidence: number
  /** Camelot wheel code (e.g. "8A"), for harmonically compatible transitions. */
  camelot: string
  /** Mean loudness of the analysed stretch, dBFS. */
  energyDb: number
}

export const KEY_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"]

/** In-place iterative radix-2 FFT. */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    const wr = Math.cos(ang)
    const wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < len / 2; k++) {
        const a = i + k
        const b = a + len / 2
        const tr = re[b] * cr - im[b] * ci
        const ti = re[b] * ci + im[b] * cr
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
        const nr = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = nr
      }
    }
  }
}

function hann(n: number) {
  const w = new Float64Array(n)
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))
  return w
}

/** Magnitude spectra of overlapping windows. */
function* frames(x: Float32Array, size: number, hop: number) {
  const w = hann(size)
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  const mag = new Float64Array(size / 2)
  for (let start = 0; start + size <= x.length; start += hop) {
    for (let i = 0; i < size; i++) {
      re[i] = x[start + i] * w[i]
      im[i] = 0
    }
    fft(re, im)
    for (let k = 0; k < size / 2; k++) mag[k] = Math.hypot(re[k], im[k])
    yield mag
  }
}

function tempo(x: Float32Array, rate: number): { bpm: number; confidence: number } {
  const size = 1024
  const hop = 128
  const fps = rate / hop
  const onset: number[] = []
  let prev: Float64Array | null = null
  for (const mag of frames(x, size, hop)) {
    const cur = new Float64Array(mag.length)
    let flux = 0
    for (let k = 1; k < mag.length; k++) {
      cur[k] = Math.log1p(100 * mag[k])
      if (prev) flux += Math.max(0, cur[k] - prev[k])
    }
    onset.push(flux)
    prev = cur
  }
  const n = onset.length
  if (n < fps * 8) return { bpm: 0, confidence: 0 }
  const mean = onset.reduce((a, b) => a + b, 0) / n
  const env = onset.map((v) => v - mean)

  const minLag = Math.floor((60 * fps) / 200)
  const maxLag = Math.ceil((60 * fps) / 60)
  const ac = new Float64Array(maxLag + 2)
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    let s = 0
    for (let i = 0; i + lag < n; i++) s += env[i] * env[i + lag]
    ac[lag] = s / (n - lag)
  }
  let best = minLag
  let bestScore = -Infinity
  let total = 0
  let count = 0
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (60 * fps) / lag
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2))
    // A beat period also shows up at twice its lag; count both.
    const twice = 2 * lag <= maxLag + 1 ? ac[2 * lag] : 0
    const score = (ac[lag] + 0.5 * twice) * prior
    total += Math.max(0, ac[lag])
    count++
    if (score > bestScore) {
      bestScore = score
      best = lag
    }
  }
  // Parabolic interpolation around the peak for sub-frame precision.
  const a = ac[best - 1]
  const b = ac[best]
  const c = ac[best + 1]
  const shift = a - 2 * b + c !== 0 ? (0.5 * (a - c)) / (a - 2 * b + c) : 0
  let bpm = (60 * fps) / (best + Math.max(-0.5, Math.min(0.5, shift)))
  while (bpm < 70) bpm *= 2
  while (bpm > 180) bpm /= 2
  const confidence = Math.max(0, Math.min(1, b / ((total / Math.max(1, count)) * 4 || 1)))
  return { bpm: Math.round(bpm * 10) / 10, confidence: Math.round(confidence * 100) / 100 }
}

// Krumhansl–Kessler key profiles.
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

function correlate(a: number[], b: number[]) {
  const ma = a.reduce((s, v) => s + v, 0) / 12
  const mb = b.reduce((s, v) => s + v, 0) / 12
  let num = 0
  let da = 0
  let db = 0
  for (let i = 0; i < 12; i++) {
    num += (a[i] - ma) * (b[i] - mb)
    da += (a[i] - ma) ** 2
    db += (b[i] - mb) ** 2
  }
  return da && db ? num / Math.sqrt(da * db) : 0
}

function key(x: Float32Array, rate: number): { key: number; mode: "major" | "minor"; confidence: number } {
  const size = 4096
  const chroma = new Array(12).fill(0)
  const binHz = rate / size
  const lo = Math.ceil(55 / binHz)
  const hi = Math.min(size / 2 - 1, Math.floor(2000 / binHz))
  const pc = new Int8Array(size / 2).fill(-1)
  // The tonic usually sits in the bass: lower notes count for more.
  const weight = new Float64Array(size / 2)
  for (let k = lo; k <= hi; k++) {
    const midi = 69 + 12 * Math.log2((k * binHz) / 440)
    pc[k] = ((Math.round(midi) % 12) + 12) % 12
    weight[k] = Math.pow(55 / (k * binHz), 0.45)
  }
  for (const mag of frames(x, size, size / 2)) {
    let frameSum = 0
    for (let k = lo; k <= hi; k++) frameSum += mag[k]
    if (frameSum === 0) continue
    for (let k = lo; k <= hi; k++) chroma[pc[k]] += weight[k] * Math.log1p((mag[k] / frameSum) * 1000)
  }
  let best = { key: 0, mode: "major" as "major" | "minor", r: -2 }
  let second = -2
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const [mode, profile] of [["major", MAJOR], ["minor", MINOR]] as const) {
      const rotated = profile.map((_, i) => profile[(i - tonic + 12) % 12])
      const r = correlate(chroma, rotated)
      if (r > best.r) {
        second = best.r
        best = { key: tonic, mode, r }
      } else if (r > second) second = r
    }
  }
  const confidence = Math.max(0, Math.min(1, (best.r - second) * 5 + best.r * 0.5))
  return { key: best.key, mode: best.mode, confidence: Math.round(confidence * 100) / 100 }
}

export function camelot(key: number, mode: "major" | "minor"): string {
  const major = mode === "major" ? key : (key + 3) % 12
  const n = (((major * 7) % 12) + 7) % 12 + 1
  return `${n}${mode === "major" ? "B" : "A"}`
}

export function analyze(samples: Float32Array, rate: number): AudioFeatures {
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  const energyDb = 10 * Math.log10(sum / Math.max(1, samples.length) + 1e-12)
  const t = tempo(samples, rate)
  const k = key(samples, rate)
  return {
    bpm: t.bpm,
    bpmConfidence: t.confidence,
    key: k.key,
    mode: k.mode,
    keyConfidence: k.confidence,
    camelot: camelot(k.key, k.mode),
    energyDb: Math.round(energyDb * 10) / 10,
  }
}
