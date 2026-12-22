import { ipc, type FallbackState } from "../lib/ipc"
import type { EngineEvent } from "./engine"

type Listener = (type: EngineEvent) => void

const POLL_MS = 250
const START_TIMEOUT_MS = 25_000

/**
 * The last-resort output: the song plays in YouTube's embedded player, in a
 * hidden window of the app's (src-tauri/src/fallback.rs), instead of through
 * the audio engine. Used only when the app cannot fetch a song itself, so the
 * listener never sits in silence; the next song tries the normal way again.
 *
 * It has the same transport surface and events as AudioEngine, so the player
 * treats both alike. No EQ, crossfade, loudness correction or analysis here.
 */
export class RemoteDeck {
  private listeners = new Set<Listener>()
  private s: FallbackState = { state: "idle", position: 0, duration: 0 }
  private id = ""
  private seq = 0
  private timer = 0
  private wantPlaying = false
  private volume = 1
  private ended = false

  on(listener: Listener) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private emit(type: EngineEvent) {
    this.listeners.forEach((l) => l(type))
  }

  get position() {
    return this.s.position
  }

  get duration() {
    return this.s.duration
  }

  get paused() {
    return !this.wantPlaying || this.s.state === "paused" || this.s.state === "ended" || this.s.state === "error" || this.s.state === "idle"
  }

  /** Not known for the embed; it buffers on its own. */
  get bufferedAhead() {
    return 30
  }

  /**
   * Start a song and wait until it plays (or is ready, without autoplay).
   * Throws when the embed cannot play it either.
   */
  async load(id: string, opts: { startAt?: number; autoplay: boolean }) {
    const seq = ++this.seq
    this.id = id
    this.ended = false
    this.wantPlaying = opts.autoplay
    this.s = { state: "loading", position: opts.startAt ?? 0, duration: 0 }
    this.startPolling()
    try {
      let s: FallbackState | null = await ipc.fallback({ kind: "load", id, start: Math.max(0, opts.startAt ?? 0), autoplay: opts.autoplay })
      await ipc.fallback({ kind: "volume", value: this.volume * this.volume }).catch(() => undefined)
      const deadline = Date.now() + START_TIMEOUT_MS
      for (;;) {
        if (seq !== this.seq) throw new Error("superseded")
        if (!s || typeof s !== "object") throw new Error("unavailable")
        if (s.id === id) {
          if (s.state === "error") throw new Error(s.error || "unavailable")
          if (s.state === "playing" || (!opts.autoplay && s.state === "paused")) {
            this.apply(s)
            return
          }
        }
        if (Date.now() > deadline) throw new Error("timeout")
        await new Promise((r) => setTimeout(r, POLL_MS))
        s = await ipc.fallback({ kind: "state" })
      }
    } catch (e) {
      // It did not start (offline, say): the watching stops with it, instead of
      // asking four times a second until another song comes. A load that
      // another one replaced leaves that one alone.
      if (seq === this.seq) this.stop()
      throw e
    }
  }

  async play() {
    this.wantPlaying = true
    if (this.s.state === "ended") await this.seek(0)
    this.apply(await ipc.fallback({ kind: "play" }))
  }

  pause() {
    this.wantPlaying = false
    void ipc.fallback({ kind: "pause" }).then((s) => this.apply(s), () => undefined)
    if (this.s.state === "playing" || this.s.state === "buffering") {
      this.s = { ...this.s, state: "paused" }
      this.emit("pause")
    }
  }

  /** Another song was asked for: silence this one now (the player is not listening to it any more). */
  hush() {
    if (!this.timer || !this.wantPlaying) return
    this.wantPlaying = false
    void ipc.fallback({ kind: "pause" }).catch(() => undefined)
  }

  seek(sec: number) {
    const d = this.s.duration
    const to = Math.max(0, d ? Math.min(sec, d - 0.25) : sec)
    this.s = { ...this.s, position: to }
    this.ended = false
    this.emit("time")
    return ipc.fallback({ kind: "seek", sec: to }).then((s) => this.apply(s), () => undefined)
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v))
    if (this.timer) void ipc.fallback({ kind: "volume", value: this.volume * this.volume }).catch(() => undefined)
  }

  /** Silence it and stop watching; the window stays a couple of minutes for next time (fallback.rs). */
  stop() {
    this.seq++
    this.wantPlaying = false
    this.id = ""
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = 0
      void ipc.fallback({ kind: "stop" }).catch(() => undefined)
    }
    this.s = { state: "idle", position: 0, duration: 0 }
  }

  private startPolling() {
    if (this.timer) return
    let busy = false
    this.timer = window.setInterval(() => {
      if (busy) return
      busy = true
      void ipc
        .fallback({ kind: "state" })
        .then((s) => this.apply(s), () => undefined)
        .finally(() => (busy = false))
    }, POLL_MS)
  }

  /** Take in a state report and say what changed, as the audio element would. */
  private apply(next: FallbackState) {
    if (!next || typeof next !== "object" || !this.id || (next.id && next.id !== this.id)) return
    const prev = this.s
    this.s = next
    if (next.duration && !prev.duration) this.emit("loaded")
    if (next.state !== prev.state) {
      if (next.state === "playing") this.emit("playing")
      else if (next.state === "paused" && prev.state !== "loading") this.emit("pause")
      else if (next.state === "buffering") this.emit("waiting")
      else if (next.state === "error") this.emit("error")
      else if (next.state === "ended" && !this.ended) {
        this.ended = true
        this.emit("ended")
      }
    }
    if (next.state === "playing") this.emit("time")
  }
}
