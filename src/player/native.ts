import { listen } from "@tauri-apps/api/event"
import { ipc, errorCode } from "../lib/ipc"
import { devlog } from "../lib/devlog"
import { AudioEngine } from "./engine"
import { FX_DEFAULT_AMOUNT, isFxMode, type FxMode } from "./dsp-fx"
import { fetchCodec, OPUS_UNSUPPORTED } from "./codec"
import { planStore } from "../lib/plan"
import type { CaptureMessage, EngineEvent, LoadOptions, PlaybackEngine } from "./output"

/**
 * Beatra's own audio engine (src-tauri/src/audio): Rust decodes the song,
 * mixes it on a thread of its own and plays it through the system's audio
 * output. The web view never touches the sound; this class only sends the
 * commands and keeps what the engine last reported (the `audio:state` event,
 * about 8 times a second while playing and at every change).
 */

interface NativeState {
  /** The load this report is about: a report of an older load is ignored. */
  token: number
  position: number
  duration: number
  paused: boolean
  waiting: boolean
  fading: boolean
  hasSource: boolean
  ended: boolean
  level: number
  /** The low end's strongest moment since the last report (0–1), for the cover's beat; -1 when unknown. */
  bass?: number
  bufferedAhead: number
  /** Where the song ends once its silent end is cut off (src-tauri/src/audio/smart.rs). */
  effectiveEnd: number | null
  error: string | null
  /** What happened since the last report. */
  edges: EngineEvent[]
  underruns: number
  device: string | null
}

const EDGES: EngineEvent[] = ["loaded", "playing", "pause", "waiting", "ended", "error"]

type Listener = (type: EngineEvent) => void

/** A song's id from its media:// URL (the last part of the path). */
export function videoIdFromUrl(url: string): string | null {
  const last = url.split(/[/?#]/).filter(Boolean).pop() ?? ""
  const id = decodeURIComponent(last)
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
}

export class NativeEngine implements PlaybackEngine {
  private listeners = new Set<Listener>()
  private captureListener: ((msg: CaptureMessage) => void) | null = null
  private s: NativeState = {
    token: 0,
    position: 0,
    duration: 0,
    paused: true,
    waiting: false,
    fading: false,
    hasSource: false,
    ended: false,
    level: -1,
    bufferedAhead: 0,
    effectiveEnd: null,
    error: null,
    edges: [],
    underruns: 0,
    device: null,
  }
  /** The newest load's token. */
  private token = 0
  /** Play or pause was just asked for: shown until the engine reports it. */
  private want: { paused: boolean; until: number } | null = null
  private lastError = "none"
  /** The event listeners are in place. */
  readonly ready: Promise<void>

  constructor() {
    this.ready = Promise.all([
      listen<NativeState>("audio:state", ({ payload }) => this.onState(payload)),
      listen<{ id: string; rate: number; frames: number }>("audio:capture", ({ payload }) => void this.takeCapture(payload)),
    ]).then(() => undefined)
  }

  private onState(p: NativeState) {
    if (p.token < this.token) return
    const moved = p.position !== this.s.position
    this.s = p
    if (p.error) this.lastError = p.error
    if (this.want && (p.paused === this.want.paused || performance.now() > this.want.until)) this.want = null
    if (moved || !p.paused || p.edges.length) this.emit("time")
    for (const edge of p.edges) if (EDGES.includes(edge)) this.emit(edge)
  }

  private async takeCapture(msg: { id: string; rate: number; frames: number }) {
    try {
      const buf = await ipc.audioCaptureTake(msg.id)
      this.captureListener?.({ id: msg.id, rate: msg.rate, samples: new Float32Array(buf) })
    } catch (e) {
      devlog.warn("native audio: capture of", msg.id, "could not be read:", errorCode(e))
    }
  }

  on(listener: Listener) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private emit(type: EngineEvent) {
    this.listeners.forEach((l) => l(type))
  }

  onCapture(listener: (msg: CaptureMessage) => void) {
    this.captureListener = listener
  }

  startCapture(id: string, seconds: number) {
    if (!this.s.hasSource) return false
    void ipc.audioCapture(id, seconds).catch((e) => devlog.warn("native audio: capture failed:", errorCode(e)))
    return true
  }

  stopCapture() {
    void ipc.audioCaptureStop().catch(() => undefined)
  }

  get position() {
    return this.s.position
  }

  get duration() {
    return this.s.duration
  }

  get paused() {
    if (this.want && performance.now() < this.want.until) return this.want.paused
    return this.s.paused
  }

  get hasSource() {
    return this.s.hasSource
  }

  get level() {
    return this.s.level
  }
  get bass() {
    return this.s.bass ?? -1
  }

  get fading() {
    return this.s.fading
  }

  get bufferedAhead() {
    return this.s.bufferedAhead
  }

  get effectiveEnd() {
    const e = this.s.effectiveEnd
    return typeof e === "number" && Number.isFinite(e) && e > 0 ? e : null
  }

  get errorDetail() {
    return this.lastError
  }

  get debugState() {
    const s = this.s
    return `native t=${s.position.toFixed(2)} dur=${s.duration.toFixed(1)} paused=${s.paused} waiting=${s.waiting} ended=${s.ended} fading=${s.fading} ahead=${s.bufferedAhead.toFixed(1)} level=${s.level.toFixed(4)} underruns=${s.underruns} device=${s.device ?? "-"} token=${s.token}/${this.token} err=${s.error ?? "-"}`
  }

  async load(url: string, opts: LoadOptions) {
    const videoId = opts.videoId ?? videoIdFromUrl(url)
    if (!videoId) throw new Error("invalid_input")
    this.want = { paused: !opts.autoplay, until: performance.now() + 15_000 }
    let r
    try {
      r = await ipc.audioLoad({
        videoId,
        gainDb: opts.gainDb,
        fadeSec: opts.fadeSec,
        startAt: opts.startAt ?? null,
        autoplay: opts.autoplay,
        durationSec: opts.durationSec && Number.isFinite(opts.durationSec) && opts.durationSec > 0 ? opts.durationSec : null,
        trimLead: !!opts.trimLead && !opts.startAt,
      })
    } catch (e) {
      this.want = null
      this.lastError = errorCode(e)
      throw e
    }
    if (r.superseded) return
    this.token = Math.max(this.token, r.token)
    this.want = { paused: r.paused, until: performance.now() + 1500 }
    // Until the engine's first report on it, what the load said.
    if (this.s.token < r.token) {
      this.s = { ...this.s, token: r.token, position: opts.startAt ?? 0, duration: r.duration, paused: r.paused, hasSource: true, ended: false, error: null, waiting: false, effectiveEnd: null, edges: [] }
    }
  }

  async play() {
    if (!this.s.hasSource) return
    this.want = { paused: false, until: performance.now() + 1500 }
    await ipc.audioPlay()
  }

  pause() {
    this.want = { paused: true, until: performance.now() + 1500 }
    void ipc.audioPause().catch(() => undefined)
  }

  hush() {
    void ipc.audioHush().catch(() => undefined)
  }

  /** The decoder starts again at the same spot (a stuck read is cut off). */
  nudge() {
    if (!this.s.hasSource) return
    void ipc.audioSeek(this.s.position).catch(() => undefined)
  }

  /** The song's file is opened again and it carries on from the same spot. */
  revive() {
    if (!this.s.hasSource) return
    void ipc.audioReload().catch((e) => devlog.warn("native audio: reload failed:", errorCode(e)))
  }

  stop() {
    this.want = null
    this.s = { ...this.s, hasSource: false, paused: true, position: 0, duration: 0, ended: false, waiting: false, fading: false, effectiveEnd: null, edges: [] }
    void ipc.audioStop().catch(() => undefined)
  }

  seek(sec: number) {
    if (!Number.isFinite(sec)) return
    const d = this.s.duration
    const to = Math.max(0, d ? Math.min(sec, d - 0.25) : sec)
    // The engine measures the end again from the new spot.
    this.s = { ...this.s, position: to, ended: this.s.ended && to >= d - 0.25, effectiveEnd: null }
    this.emit("time")
    void ipc.audioSeek(to).catch(() => undefined)
  }

  setVolume(v: number) {
    void ipc.audioSetVolume(Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0))).catch(() => undefined)
  }

  setTrackGain(gainDb: number) {
    if (!Number.isFinite(gainDb)) return
    void ipc.audioSetTrackGain(gainDb).catch(() => undefined)
  }

  setEq(enabled: boolean, bands: number[]) {
    const clean = bands.slice(0, 16).map((b) => (Number.isFinite(b) ? Math.max(-12, Math.min(12, b)) : 0))
    void ipc.audioSetEq(enabled, clean).catch(() => undefined)
  }

  setFx(mode: FxMode, amount: number) {
    const clean = Number.isFinite(amount) ? Math.max(0, Math.min(100, amount)) : FX_DEFAULT_AMOUNT
    void ipc.audioSetFx(isFxMode(mode) ? mode : "off", clean).catch(() => undefined)
  }
}

/** localStorage override for testing: "web" or "native". */
const OVERRIDE_KEY = "beatra.audioEngine"
const STATUS_TIMEOUT_MS = 5000

/**
 * The engine the player uses: the native one when the system has a working
 * audio output, otherwise the web view's. A song the native engine cannot
 * decode (HE-AAC) plays in the web engine, except a WebM file: that one is
 * fetched again as AAC (player.ts); when the native output
 * fails (no device any more, the mixer failed), the web engine carries the
 * song on from the same spot and plays the rest of the session.
 */
export class HybridEngine implements PlaybackEngine {
  readonly web = new AudioEngine()
  private native: NativeEngine | null = null
  /** The native engine is chosen and still working. */
  private nativeOk = false
  /** It decodes Opus (audio_status), and no Opus file has failed it this session. */
  private nativeOpus = false
  private current: PlaybackEngine = this.web
  private listeners = new Set<Listener>()
  private captureListener: ((msg: CaptureMessage) => void) | null = null
  private last: { url: string; opts: LoadOptions } | null = null
  private handedOff = false
  private volume: number | null = null
  private trackGain: number | null = null
  private eq: [boolean, number[]] | null = null
  private fx: [FxMode, number] | null = null
  /** Settled once the engine is chosen (prepare waits for it: the codec depends on it). */
  readonly ready: Promise<void>

  constructor() {
    this.web.on((t) => {
      if (this.current === this.web) this.emit(t)
    })
    this.web.onCapture((msg) => this.captureListener?.(msg))
    this.ready = this.choose()
  }

  private async choose() {
    let override: string | null = null
    try {
      override = localStorage.getItem(OVERRIDE_KEY)
    } catch {
      override = null
    }
    if (override === "web") {
      devlog.info("audio engine: web (override in localStorage", OVERRIDE_KEY + ")")
      return
    }
    try {
      const native = new NativeEngine()
      await native.ready
      let timer = 0
      const timeout = new Promise<null>((resolve) => (timer = window.setTimeout(() => resolve(null), STATUS_TIMEOUT_MS)))
      const status = await Promise.race([ipc.audioStatus(), timeout])
      clearTimeout(timer)
      if (!status) {
        devlog.warn(`audio engine: web (the native engine did not answer within ${STATUS_TIMEOUT_MS / 1000} s)`)
        return
      }
      if (!status.available) {
        devlog.info("audio engine: web (native", status.disabled ? "off" : `output unavailable: ${status.error ?? "no device"}`, ")")
        return
      }
      this.native = native
      this.nativeOk = true
      this.nativeOpus = status.opus === true
      this.current = native
      native.on((t) => this.fromNative(t))
      native.onCapture((msg) => this.captureListener?.(msg))
      if (this.volume !== null) native.setVolume(this.volume)
      if (this.trackGain !== null) native.setTrackGain(this.trackGain)
      if (this.eq) native.setEq(...this.eq)
      if (this.fx) native.setFx(...this.fx)
      devlog.info(`audio engine: native · ${status.device ?? "default output"} · ${status.rate} Hz · ${status.channels} ch · ${status.format ?? ""}`)
    } catch (e) {
      devlog.warn("audio engine: web (native status failed:", errorCode(e), ")")
    }
  }

  /** The codec to fetch: Opus for the native engine with no bitrate cap (Premium), else AAC; the web engine: what the web view plays best (codec.ts). */
  codec(): "opus" | "aac" {
    return fetchCodec({
      native: this.nativeOk,
      nativeOpus: this.nativeOpus,
      maxBitrateKbps: planStore.get().limits.maxBitrateKbps,
      web: this.nativeOk ? "aac" : AudioEngine.preferredCodec(),
    })
  }

  /** The native engine plays this session (it alone reads the listener's own files). */
  get usesNative(): boolean {
    return this.nativeOk
  }

  /** Which engine plays the current song (diagnostics). */
  get kind(): "native" | "web" {
    return this.current === this.native ? "native" : "web"
  }

  private emit(type: EngineEvent) {
    this.listeners.forEach((l) => l(type))
  }

  private fromNative(t: EngineEvent) {
    if (this.current !== this.native) return
    if (t === "error" && this.native && this.native.errorDetail.startsWith("output")) {
      void this.handOff(this.native)
      return
    }
    this.emit(t)
  }

  /** The native output failed: the web engine carries the song on from the same spot. */
  private async handOff(native: NativeEngine) {
    this.nativeOk = false
    const last = this.last
    if (!last || this.handedOff) {
      this.emit("error")
      return
    }
    this.handedOff = true
    const at = native.position
    const autoplay = !native.paused
    devlog.warn("audio engine: native output failed (", native.errorDetail, "): the web engine carries on at", at.toFixed(1), "s")
    native.stop()
    this.current = this.web
    try {
      await this.web.load(last.url, { ...last.opts, fadeSec: 0, startAt: at, autoplay })
    } catch (e) {
      devlog.error("audio engine: the web engine could not carry on either:", errorCode(e))
      this.emit("error")
    }
  }

  async load(url: string, opts: LoadOptions) {
    await this.ready
    this.last = { url, opts }
    this.handedOff = false
    const target: PlaybackEngine = this.nativeOk && this.native ? this.native : this.web
    if (this.current !== target) {
      // No crossfade from one engine into the other.
      this.current.stop()
      this.current = target
      opts = { ...opts, fadeSec: 0 }
    }
    if (target !== this.native || !this.native) return this.web.load(url, opts)
    try {
      await this.native.load(url, opts)
    } catch (e) {
      const code = errorCode(e)
      if (code === "unsupported" && opts.mime?.startsWith("audio/webm")) {
        // Not to the web engine: on macOS it misreads a WebM file's length
        // (engine.ts preferredCodec). AAC from now on; the player fetches
        // this song again as AAC.
        devlog.warn("audio engine:", opts.videoId ?? url, "Opus could not be decoded natively → AAC from now on")
        this.nativeOpus = false
        this.native.stop()
        throw new Error(OPUS_UNSUPPORTED)
      }
      if (code !== "unsupported" && code !== "audio_output") throw e
      devlog.warn("audio engine:", opts.videoId ?? url, code === "unsupported" ? "is in a format the native engine cannot decode" : "has no native output", "→ web engine")
      if (code === "audio_output") this.nativeOk = false
      this.native.stop()
      this.current = this.web
      await this.web.load(url, { ...opts, fadeSec: 0 })
    }
  }

  play() {
    return this.current.play()
  }
  pause() {
    this.current.pause()
  }
  hush() {
    this.current.hush()
  }
  nudge() {
    this.current.nudge()
  }
  revive() {
    this.current.revive()
  }
  stop() {
    this.current.stop()
  }
  seek(sec: number) {
    this.current.seek(sec)
  }

  setVolume(v: number) {
    this.volume = v
    this.web.setVolume(v)
    this.native?.setVolume(v)
  }

  setTrackGain(gainDb: number) {
    this.trackGain = gainDb
    this.current.setTrackGain(gainDb)
  }

  setEq(enabled: boolean, bands: number[]) {
    this.eq = [enabled, bands]
    this.web.setEq(enabled, bands)
    this.native?.setEq(enabled, bands)
  }

  setFx(mode: FxMode, amount: number) {
    this.fx = [mode, amount]
    this.web.setFx(mode, amount)
    this.native?.setFx(mode, amount)
  }

  startCapture(id: string, seconds: number) {
    return this.current.startCapture(id, seconds)
  }
  stopCapture() {
    this.current.stopCapture()
  }
  onCapture(listener: (msg: CaptureMessage) => void) {
    this.captureListener = listener
  }

  on(listener: Listener) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  get position() {
    return this.current.position
  }
  get duration() {
    return this.current.duration
  }
  get paused() {
    return this.current.paused
  }
  get hasSource() {
    return this.current.hasSource
  }
  get level() {
    return this.current.level
  }
  get bass() {
    return this.current.bass
  }
  get fading() {
    return this.current.fading
  }
  get bufferedAhead() {
    return this.current.bufferedAhead
  }
  /** Only the native engine measures it; the web engine plays songs to their end. */
  get effectiveEnd() {
    return this.current === this.native && this.native ? this.native.effectiveEnd : null
  }
  get errorDetail() {
    return this.current.errorDetail
  }
  get debugState() {
    return `[${this.kind}] ${this.current.debugState}`
  }
}
