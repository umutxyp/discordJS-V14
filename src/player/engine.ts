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

import { EQ_FREQUENCIES, EQ_PRESETS, EQ_Q, LIMITER, db, eqPreampDb, fadeCurve, limiterMakeupDb } from "./dsp"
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
    return `t=${el.currentTime.toFixed(2)} eldur=${el.duration.toFixed(1)} buf=${bufEnd}/${b.length} net=${el.networkState} ready=${el.readyState} ctx=${this.ctx?.state ?? "none"} ctxT=${this.ctx?.currentTime.toFixed(1)} act=${this.active} g0=${g(this.decks[0].gain)} g1=${g(this.decks[1].gain)} mix=${g(this.mix)} pre=${g(this.preamp)} master=${g(this.master)} elvol=${el.volume} elmuted=${el.muted} rate=${el.playbackRate}`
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
