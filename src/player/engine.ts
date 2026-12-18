/**
 * Audio output: two <audio> decks (for crossfades) feeding one Web Audio graph.
 *
 *   deck A ─┐
 *           ├─ mix ─ EQ preamp ─ 10-band EQ ─ master (volume) ─ limiter ─ trim ─ speakers
 *   deck B ─┘
 *
 * Each deck has its own gain, which carries both the crossfade and the
 * per-song loudness correction. The EQ preamp takes back the largest boost so
 * a raised band doesn't clip, and the limiter catches the rest (a song
 * normalized upwards, overlapping songs in a crossfade). Below about -1 dBFS
 * it does nothing. The browser decodes; nothing is re-encoded on the way.
 */

import captureWorkletUrl from "../analysis/capture.worklet.ts?worker&url"

import { EQ_FREQUENCIES, EQ_PRESETS, EQ_Q, LIMITER, db, eqPreampDb, fadeCurve, limiterMakeupDb } from "./dsp"

export { EQ_FREQUENCIES, EQ_PRESETS, normalizeGainDb, NORMALIZE_MAX_DB, NORMALIZE_MIN_DB } from "./dsp"

interface Deck {
  el: HTMLAudioElement
  gain: GainNode | null
  source: MediaElementAudioSourceNode | null
}

type Listener = (type: EngineEvent) => void
export type EngineEvent = "time" | "ended" | "error" | "playing" | "pause" | "waiting" | "loaded"

export class AudioEngine {
  private ctx: AudioContext | null = null
  private decks: [Deck, Deck]
  private active = 0
  private eq: BiquadFilterNode[] = []
  private master: GainNode | null = null
  private preamp: GainNode | null = null
  private limiter: DynamicsCompressorNode | null = null
  /** Both decks meet here, before the EQ — what the analysis listens to. */
  private mix: GainNode | null = null
  private capture: AudioWorkletNode | null = null
  private captureListener: ((msg: { id: string; rate: number; samples: Float32Array }) => void) | null = null
  private listeners = new Set<Listener>()
  private volume = 0.8
  private eqBands = EQ_PRESETS.flat
  private eqEnabled = false
  /** The loudness correction for what's on the active deck (linear). */
  private trackGain = 1
  private fadeTimer: number | null = null

  constructor() {
    this.decks = [this.makeDeck(0), this.makeDeck(1)]
  }

  private makeDeck(i: number): Deck {
    const el = new Audio()
    el.preload = "auto"
    // The media:// handler answers with CORS headers; without this the Web Audio
    // graph would be fed silence for a cross-origin source.
    el.crossOrigin = "anonymous"
    const deck: Deck = { el, gain: null, source: null }
    const forward = (type: EngineEvent) => () => {
      if (this.active === i) this.emit(type)
    }
    el.addEventListener("timeupdate", forward("time"))
    el.addEventListener("ended", forward("ended"))
    el.addEventListener("error", forward("error"))
    el.addEventListener("playing", forward("playing"))
    el.addEventListener("pause", forward("pause"))
    el.addEventListener("waiting", forward("waiting"))
    el.addEventListener("loadedmetadata", forward("loaded"))
    return deck
  }

  /** The graph is built on first play: an AudioContext may only start after a user gesture. */
  private ensureGraph() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume()
      return
    }
    const ctx = new AudioContext({ latencyHint: "playback" })
    this.ctx = ctx
    this.master = ctx.createGain()
    this.master.gain.value = this.volume * this.volume
    this.eq = EQ_FREQUENCIES.map((f, i) => {
      const node = ctx.createBiquadFilter()
      node.type = i === 0 ? "lowshelf" : i === EQ_FREQUENCIES.length - 1 ? "highshelf" : "peaking"
      node.frequency.value = f
      node.Q.value = EQ_Q
      return node
    })
    this.mix = ctx.createGain()
    this.preamp = ctx.createGain()
    this.limiter = ctx.createDynamicsCompressor()
    this.limiter.threshold.value = LIMITER.thresholdDb
    this.limiter.knee.value = LIMITER.kneeDb
    this.limiter.ratio.value = LIMITER.ratio
    this.limiter.attack.value = LIMITER.attackSec
    this.limiter.release.value = LIMITER.releaseSec
    const trim = ctx.createGain()
    trim.gain.value = db(-limiterMakeupDb())
    this.mix.connect(this.preamp).connect(this.eq[0])
    for (let i = 0; i < this.eq.length - 1; i++) this.eq[i].connect(this.eq[i + 1])
    this.eq[this.eq.length - 1].connect(this.master)
    this.master.connect(this.limiter).connect(trim).connect(ctx.destination)
    for (const deck of this.decks) {
      deck.source = ctx.createMediaElementSource(deck.el)
      deck.gain = ctx.createGain()
      deck.gain.gain.value = 0
      deck.source.connect(deck.gain)
      deck.gain.connect(this.mix)
    }
    void this.setupCapture(ctx)
    this.decks[this.active].gain!.gain.value = this.trackGain
    this.applyEq()
  }

  /** The tap for tempo/key analysis (src/analysis). Optional: playback never depends on it. */
  private async setupCapture(ctx: AudioContext) {
    try {
      await ctx.audioWorklet.addModule(captureWorkletUrl)
      const node = new AudioWorkletNode(ctx, "beatra-capture", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] })
      // Kept in the graph (so it runs) but silent.
      const mute = ctx.createGain()
      mute.gain.value = 0
      this.mix!.connect(node)
      node.connect(mute).connect(ctx.destination)
      node.port.onmessage = (e) => this.captureListener?.(e.data)
      this.capture = node
    } catch {
      this.capture = null
    }
  }

  /** Collect `seconds` of the music now playing, labelled `id`. */
  startCapture(id: string, seconds: number) {
    this.capture?.port.postMessage({ type: "start", id, seconds })
    return !!this.capture
  }

  stopCapture() {
    this.capture?.port.postMessage({ type: "stop" })
  }

  onCapture(listener: (msg: { id: string; rate: number; samples: Float32Array }) => void) {
    this.captureListener = listener
  }

  on(listener: Listener) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private emit(type: EngineEvent) {
    this.listeners.forEach((l) => l(type))
  }

  private get current(): Deck {
    return this.decks[this.active]
  }

  get position() {
    return this.current.el.currentTime || 0
  }

  get duration() {
    const d = this.current.el.duration
    return Number.isFinite(d) ? d : 0
  }

  /** What the media element reported for its last error (diagnostics). */
  get errorDetail() {
    const e = this.current.el.error
    return e ? `${e.code}: ${e.message}` : "none"
  }

  get paused() {
    return this.current.el.paused
  }

  /** The active deck's element state (development diagnostics). */
  get debugState() {
    const el = this.current.el
    return `net=${el.networkState} ready=${el.readyState} src=${el.currentSrc || el.src || "-"} ctx=${this.ctx?.state ?? "none"}`
  }

  /** Seconds of the active song that are buffered ahead of the playhead. */
  get bufferedAhead() {
    const el = this.current.el
    const t = el.currentTime
    for (let i = 0; i < el.buffered.length; i++) {
      if (el.buffered.start(i) <= t && el.buffered.end(i) >= t) return el.buffered.end(i) - t
    }
    return 0
  }

  /**
   * Start a song. With fadeSec > 0 and something already playing, it comes in
   * on the other deck while the current one fades out.
   */
  async load(url: string, opts: { gainDb: number; fadeSec: number; startAt?: number; autoplay: boolean }) {
    this.ensureGraph()
    const ctx = this.ctx!
    const gain = db(opts.gainDb)
    const old = this.current
    const fading = opts.fadeSec > 0 && !old.el.paused && old.el.currentTime > 0
    if (this.fadeTimer) {
      clearTimeout(this.fadeTimer)
      this.fadeTimer = null
      for (const d of this.decks) if (d !== old) this.stopDeck(d)
    }

    const nextIndex = fading ? 1 - this.active : this.active
    const deck = this.decks[nextIndex]
    if (!fading) this.stopDeck(old)
    this.active = nextIndex
    this.trackGain = gain

    deck.el.src = url
    if (opts.startAt) deck.el.currentTime = opts.startAt
    const now = ctx.currentTime
    const g = deck.gain!.gain
    g.cancelScheduledValues(now)
    if (fading) {
      g.setValueCurveAtTime(fadeCurve("in", 0, gain), now, opts.fadeSec)
      const og = old.gain!.gain
      const from = og.value
      og.cancelScheduledValues(now)
      og.setValueCurveAtTime(fadeCurve("out", from, 0), now, opts.fadeSec)
      this.fadeTimer = window.setTimeout(() => {
        this.fadeTimer = null
        this.stopDeck(old)
      }, opts.fadeSec * 1000 + 100)
    } else {
      g.setValueAtTime(gain, now)
    }
    if (opts.autoplay) await this.play()
  }

  private stopDeck(deck: Deck) {
    deck.el.pause()
    deck.el.removeAttribute("src")
    deck.el.load()
    if (deck.gain && this.ctx) {
      deck.gain.gain.cancelScheduledValues(this.ctx.currentTime)
      deck.gain.gain.value = 0
    }
  }

  async play() {
    this.ensureGraph()
    const el = this.current.el
    if (!el.src) return
    // A short ramp avoids the click of audio starting mid-waveform.
    const g = this.current.gain!.gain
    const now = this.ctx!.currentTime
    if (!this.fadeTimer) {
      g.cancelScheduledValues(now)
      g.setValueAtTime(0.0001, now)
      g.exponentialRampToValueAtTime(this.trackGain, now + 0.06)
    }
    await el.play()
  }

  pause() {
    for (const d of this.decks) d.el.pause()
    if (this.fadeTimer) {
      clearTimeout(this.fadeTimer)
      this.fadeTimer = null
      for (const d of this.decks) if (d !== this.current) this.stopDeck(d)
    }
  }

  stop() {
    this.pause()
    for (const d of this.decks) this.stopDeck(d)
  }

  seek(sec: number) {
    const el = this.current.el
    const d = this.duration
    el.currentTime = Math.max(0, d ? Math.min(sec, d - 0.25) : sec)
    this.emit("time")
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v))
    // Perceived loudness is closer to logarithmic; square the slider value.
    const linear = this.volume * this.volume
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(linear, this.ctx.currentTime, 0.02)
  }

  /** Change the loudness correction of the song playing now (Settings → normalize). */
  setTrackGain(gainDb: number) {
    this.trackGain = db(gainDb)
    if (!this.ctx || this.fadeTimer) return
    const g = this.current.gain!.gain
    g.cancelScheduledValues(this.ctx.currentTime)
    g.setTargetAtTime(this.trackGain, this.ctx.currentTime, 0.15)
  }

  setEq(enabled: boolean, bands: number[]) {
    this.eqEnabled = enabled
    this.eqBands = bands
    this.applyEq()
  }

  private applyEq() {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    this.eq.forEach((node, i) => {
      const v = this.eqEnabled ? Math.max(-12, Math.min(12, this.eqBands[i] ?? 0)) : 0
      node.gain.setTargetAtTime(v, now, 0.03)
    })
    this.preamp!.gain.setTargetAtTime(db(eqPreampDb(this.eqEnabled, this.eqBands)), now, 0.03)
  }

  /**
   * opus (WebM) where the web view plays it well, otherwise AAC (MP4). On macOS
   * the web view (WebKit) says it can play WebM, but reading a WebM file as it
   * downloads it misjudges the length and stops after a few seconds; AAC goes
   * through the system's own player there and plays to the end.
   */
  static preferredCodec(): "opus" | "aac" {
    if (/Macintosh|Mac OS X/.test(navigator.userAgent)) return "aac"
    const probe = document.createElement("audio")
    return probe.canPlayType('audio/webm; codecs="opus"') ? "opus" : "aac"
  }
}
