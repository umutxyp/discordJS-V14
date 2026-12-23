/**
 * What the player (player.ts) drives: an audio engine. Two implement it, with
 * the same events and the same meaning for every call:
 *
 * - AudioEngine (engine.ts): the web view plays the song (<audio> + Web Audio).
 * - NativeEngine (native.ts): Beatra's own engine in Rust decodes, mixes and
 *   plays it through the system's audio output; the web view only sends
 *   commands and shows the state.
 *
 * HybridEngine (native.ts) picks one at start-up and falls back to the web
 * engine for a song (or the rest of the session) the native one cannot play.
 */

import type { FxMode } from "./dsp-fx"

export type EngineEvent = "time" | "ended" | "error" | "playing" | "pause" | "waiting" | "loaded"

export interface LoadOptions {
  /** Loudness correction for this song (dB). */
  gainDb: number
  /** > 0: crossfade from the song playing now over this many seconds. */
  fadeSec: number
  startAt?: number
  autoplay: boolean
  /** YouTube's length of this very file (s): the song ends there if the file claims more. */
  durationSec?: number | null
  /** The song (the native engine reads its file from the cache by id; the web engine uses the URL). */
  videoId?: string
  /**
   * The song starts by itself (the queue moved on), from the start: the
   * native engine may skip the silence it starts with. Never for a seek.
   */
  trimLead?: boolean
  /** The file's type (media_prepare): a WebM file the native engine cannot decode never goes to the web engine (native.ts). */
  mime?: string
}

export interface CaptureMessage {
  id: string
  rate: number
  samples: Float32Array
}

export interface PlaybackEngine {
  load(url: string, opts: LoadOptions): Promise<void>
  play(): Promise<void>
  pause(): void
  /** Another song was asked for: quiet at once, without a "pause" event. */
  hush(): void
  /** Playing, but not moving: ask for the bytes at the current spot again. */
  nudge(): void
  /** Still not moving: load the song again and carry on from the same spot. */
  revive(): void
  stop(): void
  seek(sec: number): void
  /** Perceived volume 0..1 (squared on the way to the output). */
  setVolume(v: number): void
  setTrackGain(gainDb: number): void
  setEq(enabled: boolean, bands: number[]): void
  /** The sound effect after the EQ (dsp-fx.ts), at 0–100; "off" passes the sound unchanged. */
  setFx(mode: FxMode, amount: number): void
  /** Collect `seconds` of the music for tempo/key analysis; false when it cannot. */
  startCapture(id: string, seconds: number): boolean
  stopCapture(): void
  onCapture(listener: (msg: CaptureMessage) => void): void
  on(listener: (type: EngineEvent) => void): () => void
  readonly position: number
  readonly duration: number
  readonly paused: boolean
  readonly hasSource: boolean
  /** Peak of the mix just now (before volume); 0 = digital silence, -1 = unknown. */
  readonly level: number
  /** The low end's strength just now, 0–1 (before volume); -1 = unknown (the native engine reports only the peak). */
  readonly bass: number
  /** In a crossfade. */
  readonly fading: boolean
  /** Seconds of the song buffered ahead of the playhead. */
  readonly bufferedAhead: number
  /**
   * Where the song really ends when it ends with seconds of silence (the
   * native engine ends it there; known some 30 s ahead). Null: at its duration.
   */
  readonly effectiveEnd?: number | null
  readonly errorDetail: string
  readonly debugState: string
}
