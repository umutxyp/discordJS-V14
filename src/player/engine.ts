/**
 * Audio output: two <audio> decks (for crossfades) feeding one Web Audio graph.
 *
 *   deck A ─┐
 *           ├─ mix ─ EQ preamp ─ 10-band EQ ─ [effect] ─ master (volume) ─ limiter ─ trim ─ speakers
 *   deck B ─┘
 *
 * Each deck has its own gain, which carries both the crossfade and the
 * per-song loudness correction. The EQ preamp takes back the largest boost so
 * a raised band doesn't clip, and the limiter catches the rest (a song
 * normalized upwards, overlapping songs in a crossfade, an effect's reverb).
 * Below about -1 dBFS it does nothing. The browser decodes; nothing is
 * re-encoded on the way.
 *
 * The sound effect (setFx: 8D, hall, wide, karaoke, lo-fi, next room; the
 * numbers in dsp-fx.ts) is a small graph of the browser's own nodes, built
 * when one is chosen: with none, the last EQ band feeds master directly and
 * nothing else is in the graph. A new effect fades in while the old one fades
 * out, and the old one's nodes are taken apart once it is silent.
 */

import { EQ_FREQUENCIES, EQ_PRESETS, EQ_Q, LIMITER, db, eqPreampDb, fadeCurve, limiterMakeupDb } from "./dsp"
import { BUTTERWORTH_Q_DB, FREEVERB_PRESETS, FX_DEFAULT_AMOUNT, freeverbImpulse, fxFraction, fxParams, isFxMode, softClipCurve } from "./dsp-fx"
import type { FreeverbPresetName, FxMode, FxParams } from "./dsp-fx"
import { devlog, originOf } from "../lib/devlog"
import type { CaptureMessage, EngineEvent, LoadOptions, PlaybackEngine } from "./output"

export { EQ_FREQUENCIES, EQ_PRESETS, normalizeGainDb, NORMALIZE_MAX_DB, NORMALIZE_MIN_DB } from "./dsp"

interface Deck {
  el: HTMLAudioElement
  gain: GainNode | null
  source: MediaElementAudioSourceNode | null
  /** The song's real length (from YouTube), 0 when not known. */
  length: number
  /** Ended by the engine at the real length (see makeDeck). */
  ended: boolean
  /** The next "pause" is the engine's own, not the listener's. */
  quietPause: boolean
}

type Listener = (type: EngineEvent) => void
export type { EngineEvent } from "./output"

/** A sound effect's nodes, between the last EQ band and master (see setFx). */
interface FxGraph {
  mode: FxMode
  /** What the last EQ band feeds. */
  input: GainNode
  /** The effect's level: ramped up and down when switching, so nothing clicks. */
  out: GainNode
  /** Every node of it (input and out included), to take it apart. */
  nodes: AudioNode[]
  /** 8D's slow pan oscillator, stopped with the rest. */
  osc: OscillatorNode | null
  /** Moves its parameters to a new amount, smoothly. */
  update: (p: FxParams, now: number) => void
}

/** Switching effects: each side's fade (s), at least the 40 ms that hide a click. */
const FX_FADE_SEC = 0.06
/** Parameter changes glide with this time constant (s). */
const FX_TAU = 0.05
/** The old effect is taken apart this long after it starts fading out (ms). */
const FX_RETIRE_MS = 200

export class AudioEngine implements PlaybackEngine {
  private ctx: AudioContext | null = null
  private decks: [Deck, Deck]
  private active = 0
  private eq: BiquadFilterNode[] = []
  private master: GainNode | null = null
  private preamp: GainNode | null = null
  private limiter: DynamicsCompressorNode | null = null
  /** Both decks meet here, before the EQ — what the analysis listens to. */
  private mix: GainNode | null = null
  /** The tap collecting music for the analysis, only while it listens (see startCapture). */
  private tap: { node: ScriptProcessorNode; mute: GainNode } | null = null
  private captureListener: ((msg: CaptureMessage) => void) | null = null
  private listeners = new Set<Listener>()
  private volume = 1
  private eqBands = EQ_PRESETS.flat
  private eqEnabled = false
  /** The loudness correction for what's on the active deck (linear). */
  private trackGain = 1
  private fadeTimer: number | null = null
  /** After a while paused the AudioContext is suspended: it stops pulling silence through the graph. */
  private sleepTimer: number | null = null
  /** Counts loads, so a hush that is still on its way leaves a newer song alone. */
  private loads = 0
  private fxMode: FxMode = "off"
  private fxAmount = FX_DEFAULT_AMOUNT
  /** The effect in the graph now; null: the last EQ band feeds master directly. */
  private fx: FxGraph | null = null
  /** The reverbs' impulse responses, per sample rate and preset (computing one takes a moment). */
  private impulses = new Map<string, AudioBuffer>()

  constructor() {
    this.decks = [this.makeDeck(0), this.makeDeck(1)]
  }

  private makeDeck(i: number): Deck {
    const el = new Audio()
    el.preload = "auto"
    // The media:// handler answers with CORS headers; without this the Web Audio
    // graph would be fed silence for a cross-origin source.
    el.crossOrigin = "anonymous"
    const deck: Deck = { el, gain: null, source: null, length: 0, ended: false, quietPause: false }
    const forward = (type: EngineEvent) => () => {
      if (this.active === i) this.emit(type)
    }
    // macOS reads YouTube's AAC files as twice their length: past the real end
    // it "plays" on in silence and never ends. The real length is known, so
    // the song ends there.
    el.addEventListener("timeupdate", () => {
      if (deck.length > 0 && !deck.ended && overlong(el, deck.length) && el.currentTime >= deck.length - 0.08) {
        deck.ended = true
        deck.quietPause = !el.paused
        el.pause()
        forward("ended")()
        return
      }
      forward("time")()
    })
    // For the developer log: the clock going back on its own (no seek asked
    // for), and the player running dry while it plays.
    let lastAt = 0
    let seeking = false
    el.addEventListener("seeking", () => (seeking = true))
    el.addEventListener("seeked", () => {
      seeking = false
      lastAt = el.currentTime
    })
    el.addEventListener("emptied", () => (lastAt = 0))
    el.addEventListener("timeupdate", () => {
      const at = el.currentTime
      if (!seeking && !el.paused && at < lastAt - 0.5) devlog.warn(`audio clock went back on its own (deck ${i}): ${lastAt.toFixed(2)} s → ${at.toFixed(2)} s`)
      lastAt = at
    })
    el.addEventListener("waiting", () => {
      if (this.active === i && el.currentTime > 0.5) devlog.warn(`audio ran dry at ${el.currentTime.toFixed(1)} s (deck ${i}, ${this.bufferedAhead.toFixed(1)} s ahead)`)
    })
    el.addEventListener("ended", () => {
      if (deck.ended) return
      deck.ended = true
      forward("ended")()
    })
    el.addEventListener("error", forward("error"))
    el.addEventListener("error", () => {
      const e = el.error
      devlog.warn(`audio element error (deck ${i}${this.active === i ? ", playing" : ""}):`, e ? `${e.code}: ${e.message || "no message"}` : "unknown", "· src", originOf(el.currentSrc || el.src))
    })
    el.addEventListener("playing", forward("playing"))
    el.addEventListener("pause", () => {
      if (deck.quietPause) {
        deck.quietPause = false
        return
      }
      forward("pause")()
    })
    el.addEventListener("waiting", forward("waiting"))
    el.addEventListener("loadedmetadata", forward("loaded"))
    return deck
  }

  /** The graph is built on first play: an AudioContext may only start after a user gesture. */
  private ensureGraph() {
    if (this.sleepTimer) {
      clearTimeout(this.sleepTimer)
      this.sleepTimer = null
    }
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
    ctx.addEventListener("statechange", () => devlog.info("audio output:", ctx.state))
    this.decks[this.active].gain!.gain.value = this.trackGain
    this.applyEq()
    this.applyFx()
  }

  /**
   * Collect `seconds` of the music now playing, labelled `id`, for tempo and
   * key analysis (src/analysis): mono, at about 11 kHz, skipping digital
   * silence. The tap is in the graph only while it listens.
   *
   * It is a ScriptProcessorNode, whose code runs on the page's thread, and not
   * an AudioWorklet: in WebKit (macOS, Linux) a context with an AudioWorklet
   * renders all of its sound on the worklet's thread instead of the system's
   * real-time audio thread, and when the computer was busy the music stuttered
   * and repeated the last moment. A late page thread only costs the analysis
   * a few samples.
   */
  startCapture(id: string, seconds: number) {
    const ctx = this.ctx
    const mix = this.mix
    if (!ctx || !mix || typeof ctx.createScriptProcessor !== "function") return false
    this.stopCapture()
    const ratio = Math.max(1, Math.round(ctx.sampleRate / 11025))
    const rate = ctx.sampleRate / ratio
    let buf: Float32Array | null = new Float32Array(Math.floor(rate * seconds))
    let pos = 0
    let acc = 0
    let n = 0
    let node: ScriptProcessorNode
    try {
      node = ctx.createScriptProcessor(4096, 2, 1)
    } catch {
      return false
    }
    const mute = ctx.createGain()
    mute.gain.value = 0
    node.onaudioprocess = (e) => {
      if (!buf) return
      const input = e.inputBuffer
      const left = input.getChannelData(0)
      const right = input.numberOfChannels > 1 ? input.getChannelData(1) : left
      let silent = true
      for (let i = 0; i < left.length; i++) {
        if (left[i] !== 0 || right[i] !== 0) {
          silent = false
          break
        }
      }
      if (silent) return
      for (let i = 0; i < left.length; i++) {
        acc += (left[i] + right[i]) * 0.5
        if (++n === ratio) {
          buf[pos++] = acc / ratio
          acc = 0
          n = 0
          if (pos >= buf.length) {
            const samples = buf
            buf = null
            this.stopCapture()
            this.captureListener?.({ id, rate, samples })
            return
          }
        }
      }
    }
    mix.connect(node)
    // A ScriptProcessorNode runs only while it is connected onwards; silent.
    node.connect(mute).connect(ctx.destination)
    this.tap = { node, mute }
    return true
  }

  stopCapture() {
    const tap = this.tap
    if (!tap) return
    this.tap = null
    tap.node.onaudioprocess = null
    try {
      this.mix?.disconnect(tap.node)
    } catch {
      // already apart
    }
    tap.node.disconnect()
    tap.mute.disconnect()
  }

  onCapture(listener: (msg: CaptureMessage) => void) {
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

  /** The song's length: what the file says, unless it disagrees with the real one (see makeDeck). */
  get duration() {
    const deck = this.current
    const d = deck.el.duration
    if (deck.length > 0 && (!Number.isFinite(d) || overlong(deck.el, deck.length))) return deck.length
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

  /** A song is on the deck (loaded, or loading). */
  get hasSource() {
    return this.current.el.hasAttribute("src")
  }

  private analyser: AnalyserNode | null = null
  private probe: Float32Array<ArrayBuffer> | null = null
  private bins: Uint8Array<ArrayBuffer> | null = null
  /** A tap on the mix (both decks, before volume), made the first time it is read. */
  private meterTap(): AnalyserNode | null {
    if (!this.ctx || !this.mix) return null
    if (!this.analyser) {
      this.analyser = this.ctx.createAnalyser()
      this.analyser.fftSize = 2048
      // Quicker than the default 0.8, so a kick drum shows as a kick.
      this.analyser.smoothingTimeConstant = 0.55
      this.mix.connect(this.analyser)
      this.probe = new Float32Array(this.analyser.fftSize)
      this.bins = new Uint8Array(this.analyser.frequencyBinCount)
    }
    return this.analyser
  }
  /** The mix's loudest sample just now (both decks, before volume; 0 = digital silence, -1 = no graph). */
  get level(): number {
    const tap = this.meterTap()
    if (!tap) return -1
    tap.getFloatTimeDomainData(this.probe!)
    let peak = 0
    for (const v of this.probe!) peak = Math.max(peak, Math.abs(v))
    return peak
  }
  /**
   * The low end's strength just now, 0–1 (about 20–170 Hz, where the kick and
   * the bass are; before volume), or -1 with no graph: what the cover's beat
   * follows in Now Playing.
   */
  get bass(): number {
    const tap = this.meterTap()
    if (!tap || !this.ctx) return -1
    tap.getByteFrequencyData(this.bins!)
    const hz = this.ctx.sampleRate / tap.fftSize
    const last = Math.max(1, Math.min(this.bins!.length - 1, Math.round(170 / hz)))
    let sum = 0
    for (let i = 1; i <= last; i++) sum += this.bins![i]
    return sum / last / 255
  }

  /** In a crossfade (the silence guard leaves those alone). */
  get fading(): boolean {
    return this.fadeTimer !== null
  }

  /** The active deck's element state (development diagnostics). */
  get debugState() {
    const el = this.current.el
    const b = el.buffered
    const bufEnd = b.length ? b.end(b.length - 1).toFixed(1) : "-"
    const g = (n: GainNode | null | undefined) => (n ? n.gain.value.toFixed(3) : "-")
    return `t=${el.currentTime.toFixed(2)} eldur=${el.duration.toFixed(1)} buf=${bufEnd}/${b.length} net=${el.networkState} ready=${el.readyState} ctx=${this.ctx?.state ?? "none"} ctxT=${this.ctx?.currentTime.toFixed(1)} act=${this.active} g0=${g(this.decks[0].gain)} g1=${g(this.decks[1].gain)} mix=${g(this.mix)} pre=${g(this.preamp)} master=${g(this.master)} fx=${this.fx?.mode ?? "off"} elvol=${el.volume} elmuted=${el.muted} rate=${el.playbackRate}`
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
  async load(url: string, opts: LoadOptions) {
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

    this.loads++
    const nextIndex = fading ? 1 - this.active : this.active
    const deck = this.decks[nextIndex]
    if (!fading) this.stopDeck(old)
    this.active = nextIndex
    this.trackGain = gain

    deck.length = opts.durationSec && Number.isFinite(opts.durationSec) && opts.durationSec > 0 ? opts.durationSec : 0
    deck.ended = false
    deck.quietPause = false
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
    // load() drops a pause still on its way, so nothing is left to swallow.
    deck.length = 0
    deck.ended = false
    deck.quietPause = false
    if (deck.gain && this.ctx) {
      deck.gain.gain.cancelScheduledValues(this.ctx.currentTime)
      deck.gain.gain.value = 0
    }
  }

  async play() {
    this.ensureGraph()
    const el = this.current.el
    if (!el.src) return
    // Play after the song ended at its real length: from the start, not into the silence past it.
    if (this.current.ended) {
      this.current.ended = false
      el.currentTime = 0
    }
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
    if (this.sleepTimer) clearTimeout(this.sleepTimer)
    this.sleepTimer = window.setTimeout(() => {
      this.sleepTimer = null
      if (this.ctx?.state === "running" && this.decks.every((d) => d.el.paused)) void this.ctx.suspend()
    }, 30_000)
  }

  /**
   * Another song was asked for: the one playing goes quiet at once (a short
   * ramp, then a pause without a "pause" event), not when the next one is
   * ready. A crossfade does not use this: there the song fades out under the next.
   */
  hush() {
    if (this.fadeTimer) {
      clearTimeout(this.fadeTimer)
      this.fadeTimer = null
      for (const d of this.decks) if (d !== this.current) this.stopDeck(d)
    }
    const deck = this.current
    const el = deck.el
    if (!el.hasAttribute("src") || el.paused) return
    if (deck.gain && this.ctx) {
      const g = deck.gain.gain
      const now = this.ctx.currentTime
      g.cancelScheduledValues(now)
      g.setValueAtTime(g.value, now)
      g.linearRampToValueAtTime(0, now + 0.12)
    }
    const loads = this.loads
    window.setTimeout(() => {
      if (this.loads !== loads || this.current !== deck || el.paused) return
      deck.quietPause = true
      el.pause()
    }, 130)
  }

  /** Playing, but not moving: ask for the bytes at the current spot again. */
  nudge() {
    const el = this.current.el
    if (!el.src) return
    this.ensureGraph()
    el.currentTime = el.currentTime
    void el.play().catch(() => undefined)
  }

  /** Still not moving: load the song again and carry on from the same spot. */
  revive() {
    const deck = this.current
    const el = deck.el
    if (!el.src) return
    const at = el.currentTime
    deck.quietPause = false
    this.ensureGraph()
    el.src = el.src
    el.currentTime = at
    void el.play().catch(() => undefined)
  }

  stop() {
    this.pause()
    for (const d of this.decks) this.stopDeck(d)
  }

  seek(sec: number) {
    const deck = this.current
    const el = deck.el
    const d = this.duration
    const to = Math.max(0, d ? Math.min(sec, d - 0.25) : sec)
    if (deck.ended && to < d - 0.25) deck.ended = false
    el.currentTime = to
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

  setFx(mode: FxMode, amount: number) {
    this.fxMode = isFxMode(mode) ? mode : "off"
    this.fxAmount = amount
    this.applyFx()
  }

  /**
   * Puts the chosen effect in the graph, or moves the one there to the new
   * amount. A different effect is built anew and fades in while the old one
   * (or the direct connection, through a stand-in gain) fades out.
   */
  private applyFx() {
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    const last = this.eq[this.eq.length - 1]
    const now = ctx.currentTime
    const p = fxParams(this.fxMode, fxFraction(this.fxAmount))
    const current = this.fx
    if ((current?.mode ?? "off") === p.mode) {
      current?.update(p, now)
      return
    }
    // The way out: the effect there, or the direct connection, which a gain at
    // 1 takes over (in the same moment, so nothing changes) to fade it.
    let old = current
    if (!old) {
      old = this.passThrough(ctx, 1)
      old.out.connect(master)
      last.connect(old.input)
      last.disconnect(master)
    }
    const oldGain = old.out.gain
    oldGain.cancelScheduledValues(now)
    oldGain.setValueAtTime(oldGain.value, now)
    oldGain.linearRampToValueAtTime(0, now + FX_FADE_SEC)
    const retired = old
    this.afterFade(now + FX_FADE_SEC, () => this.dismantle(retired))
    // The way in.
    const next = p.mode === "off" ? this.passThrough(ctx, 0) : this.buildFx(ctx, p)
    next.out.gain.setValueAtTime(0, now)
    next.out.gain.linearRampToValueAtTime(1, now + FX_FADE_SEC)
    next.out.connect(master)
    last.connect(next.input)
    this.fx = next
    // Back to no effect: once the stand-in is at 1, the direct connection takes over again.
    if (p.mode === "off") {
      this.afterFade(now + FX_FADE_SEC, () => {
        if (this.fx !== next) return
        this.fx = null
        last.connect(master)
        this.dismantle(next)
      })
    }
  }

  /** Runs `fn` once the graph's clock is past `at` (at once while the output sleeps: then it is silent). */
  private afterFade(at: number, fn: () => void) {
    const check = () => {
      const ctx = this.ctx
      if (ctx && ctx.state === "running" && ctx.currentTime < at + 0.02) window.setTimeout(check, 50)
      else fn()
    }
    window.setTimeout(check, FX_RETIRE_MS)
  }

  private dismantle(g: FxGraph) {
    try {
      this.eq[this.eq.length - 1].disconnect(g.input)
    } catch {
      // already apart
    }
    try {
      g.osc?.stop()
    } catch {
      // never started
    }
    for (const node of g.nodes) node.disconnect()
  }

  /** A single gain: the stand-in for the direct connection while it fades. */
  private passThrough(ctx: AudioContext, level: number): FxGraph {
    const node = ctx.createGain()
    node.gain.value = level
    return { mode: "off", input: node, out: node, nodes: [node], osc: null, update: () => undefined }
  }

  /** The reverb's impulse response (dsp-fx.ts freeverbImpulse), made once per sample rate and preset. */
  private impulse(ctx: AudioContext, preset: FreeverbPresetName): AudioBuffer {
    const key = `${ctx.sampleRate}:${preset}`
    let buffer = this.impulses.get(key)
    if (!buffer) {
      const [l, r] = freeverbImpulse(ctx.sampleRate, FREEVERB_PRESETS[preset])
      buffer = ctx.createBuffer(2, l.length, ctx.sampleRate)
      buffer.copyToChannel(l, 0)
      buffer.copyToChannel(r, 1)
      this.impulses.set(key, buffer)
    }
    return buffer
  }

  /**
   * One effect as the browser's own nodes (no worklet or script node: see
   * startCapture), from the formulas in dsp-fx.ts. Its `out` starts silent.
   */
  private buildFx(ctx: AudioContext, p: FxParams): FxGraph {
    const nodes: AudioNode[] = []
    const add = <T extends AudioNode>(node: T): T => (nodes.push(node), node)
    const gain = (v: number) => {
      const g = add(ctx.createGain())
      g.gain.value = v
      return g
    }
    // Always two channels in: a mono song is spread to both sides, so the
    // channel splits below see the same signal as for a stereo one.
    const input = gain(1)
    input.channelCount = 2
    input.channelCountMode = "explicit"
    input.channelInterpretation = "speakers"
    const out = gain(0)
    /** The reverb's input: the mono downmix (L + R) / 2. */
    const mono = () => {
      const g = gain(1)
      g.channelCount = 1
      g.channelCountMode = "explicit"
      g.channelInterpretation = "speakers"
      return g
    }
    const reverb = (preset: FreeverbPresetName) => {
      const c = add(ctx.createConvolver())
      // Before the buffer: the impulse response already has its level.
      c.normalize = false
      c.buffer = this.impulse(ctx, preset)
      return c
    }
    const filter = (type: "lowpass" | "highpass", hz: number) => {
      const f = add(ctx.createBiquadFilter())
      f.type = type
      f.frequency.value = hz
      // Butterworth (Web Audio takes this Q in dB).
      f.Q.value = BUTTERWORTH_Q_DB
      return f
    }
    const glide = (param: AudioParam, v: number, now: number) => param.setTargetAtTime(v, now, FX_TAU)
    let osc: OscillatorNode | null = null
    let update: FxGraph["update"] = () => undefined

    switch (p.mode) {
      case "8d": {
        // Web Audio's equal-power panner swung by a slow sine, plus a little room.
        const pan = add(ctx.createStereoPanner())
        pan.pan.value = 0
        osc = add(ctx.createOscillator())
        osc.frequency.value = p.rateHz
        const depth = gain(p.depth)
        osc.connect(depth).connect(pan.pan)
        osc.start()
        input.connect(pan).connect(out)
        const wet = gain(p.wet)
        input.connect(mono()).connect(reverb("room")).connect(wet).connect(out)
        update = (q, now) => {
          if (q.mode !== "8d") return
          glide(depth.gain, q.depth, now)
          glide(wet.gain, q.wet, now)
        }
        break
      }
      case "hall": {
        const dry = gain(p.dry)
        input.connect(dry).connect(out)
        const wet = gain(p.wet)
        input.connect(mono()).connect(reverb("hall")).connect(wet).connect(out)
        update = (q, now) => {
          if (q.mode !== "hall") return
          glide(dry.gain, q.dry, now)
          glide(wet.gain, q.wet, now)
        }
        break
      }
      case "wide": {
        // The M/S widening as a 2×2 matrix: L' = same·L + cross·R, R' = cross·L + same·R.
        const split = add(ctx.createChannelSplitter(2))
        const merge = add(ctx.createChannelMerger(2))
        const ll = gain(p.same)
        const rl = gain(p.cross)
        const lr = gain(p.cross)
        const rr = gain(p.same)
        input.connect(split)
        split.connect(ll, 0)
        split.connect(rl, 1)
        split.connect(lr, 0)
        split.connect(rr, 1)
        ll.connect(merge, 0, 0)
        rl.connect(merge, 0, 0)
        lr.connect(merge, 0, 1)
        rr.connect(merge, 0, 1)
        merge.connect(out)
        update = (q, now) => {
          if (q.mode !== "wide") return
          for (const g of [ll, rr]) glide(g.gain, q.same, now)
          for (const g of [rl, lr]) glide(g.gain, q.cross, now)
        }
        break
      }
      case "karaoke": {
        // Voices sit in the middle: keep the sides (S, mirrored on the right)
        // and the middle's low end (bass, kick), mixed with the original.
        const split = add(ctx.createChannelSplitter(2))
        const merge = add(ctx.createChannelMerger(2))
        input.connect(split)
        const sideL = [gain(0.5), gain(-0.5)]
        const sideR = [gain(-0.5), gain(0.5)]
        split.connect(sideL[0], 0)
        split.connect(sideL[1], 1)
        split.connect(sideR[0], 0)
        split.connect(sideR[1], 1)
        for (const g of sideL) g.connect(merge, 0, 0)
        for (const g of sideR) g.connect(merge, 0, 1)
        const low = filter("lowpass", p.lowpassHz)
        input.connect(mono()).connect(low)
        low.connect(merge, 0, 0)
        low.connect(merge, 0, 1)
        const wet = gain(p.wet)
        merge.connect(wet).connect(out)
        const dry = gain(p.dry)
        input.connect(dry).connect(out)
        update = (q, now) => {
          if (q.mode !== "karaoke") return
          glide(dry.gain, q.dry, now)
          glide(wet.gain, q.wet, now)
        }
        break
      }
      case "lofi": {
        const hp = filter("highpass", p.highpassHz)
        const lp = filter("lowpass", p.lowpassHz)
        const shaper = add(ctx.createWaveShaper())
        shaper.curve = softClipCurve(p.drive)
        shaper.oversample = "none"
        const level = gain(p.out)
        input.connect(hp).connect(lp).connect(shaper).connect(level).connect(out)
        let drive = p.drive
        update = (q, now) => {
          if (q.mode !== "lofi") return
          glide(hp.frequency, q.highpassHz, now)
          glide(lp.frequency, q.lowpassHz, now)
          if (q.drive !== drive) {
            drive = q.drive
            try {
              shaper.curve = softClipCurve(drive)
            } catch {
              // keeps the curve it has
            }
          }
        }
        break
      }
      case "nextroom": {
        // Through a wall: the highs gone, and a little of the other room's echo.
        const lp = filter("lowpass", p.lowpassHz)
        input.connect(lp).connect(out)
        const wet = gain(p.wet)
        lp.connect(mono()).connect(reverb("small")).connect(wet).connect(out)
        update = (q, now) => {
          if (q.mode !== "nextroom") return
          glide(lp.frequency, q.lowpassHz, now)
          glide(wet.gain, q.wet, now)
        }
        break
      }
      default:
        input.connect(out)
    }
    return { mode: p.mode, input, out, nodes, osc, update }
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

/** The file claims clearly more than the song's real length (2% leeway for rounding). */
function overlong(el: HTMLAudioElement, length: number): boolean {
  return Number.isFinite(el.duration) && el.duration > length * 1.02 + 0.5
}
