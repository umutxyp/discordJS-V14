/**
 * When a song counts as listened, for ListenBrainz (src-tauri/src/listenbrainz.rs)
 * and Last.fm (src-tauri/src/lastfm.rs): after half its length or four minutes
 * of actual listening, whichever comes first, the usual scrobbling rule.
 * Seeking does not count as listening; playing the song again from the start
 * (repeat one, or the same song next) is a new listen. Last.fm also takes
 * only tracks longer than 30 seconds (`minDuration`).
 */

export const SCROBBLE_MAX_SEC = 240
/** Last.fm counts only tracks longer than this. */
export const LASTFM_MIN_SEC = 30

/** Seconds of listening a song needs (four minutes when its length is unknown). */
export function scrobbleThreshold(duration: number): number {
  return Number.isFinite(duration) && duration > 0 ? Math.min(duration / 2, SCROBBLE_MAX_SEC) : SCROBBLE_MAX_SEC
}

export interface ScrobbleEvent {
  type: "playingNow" | "listen"
  /** When the song started playing (ms since epoch). */
  startedAt: number
}

export interface PlayReport {
  /** The song's key, null when nothing is loaded. */
  key: string | null
  position: number
  duration: number
  playing: boolean
  /** Now (ms since epoch). */
  now: number
}

/** A position step longer than this between two reports is a seek, not listening. */
const MAX_STEP_SEC = 3

export interface TrackerOptions {
  /** A song of a known length at or under this many seconds never counts (Last.fm: 30). */
  minDuration?: number
}

export class ListenTracker {
  private readonly minDuration: number
  private key: string | null = null
  private listened = 0
  private last = 0
  private startedAt = 0
  private announced = false
  private sent = false

  constructor(options: TrackerOptions = {}) {
    this.minDuration = options.minDuration ?? 0
  }

  private begin(key: string, position: number) {
    this.key = key
    this.listened = 0
    this.last = position
    this.startedAt = 0
    this.announced = false
    this.sent = false
  }

  /** Takes a report of the player; what to tell the scrobbling service now. */
  update(r: PlayReport): ScrobbleEvent[] {
    if (!r.key) {
      this.key = null
      return []
    }
    const position = Number.isFinite(r.position) && r.position >= 0 ? r.position : 0
    if (r.key !== this.key) this.begin(r.key, position)
    // Back at the start after having played a while: the song again.
    else if (position < 5 && this.last - position > 10 && this.listened > 10) this.begin(r.key, position)
    const events: ScrobbleEvent[] = []
    if (r.playing) {
      const step = position - this.last
      if (step > 0 && step <= MAX_STEP_SEC) this.listened += step
      if (!this.announced) {
        this.announced = true
        this.startedAt = r.now
        events.push({ type: "playingNow", startedAt: this.startedAt })
      }
      const tooShort = Number.isFinite(r.duration) && r.duration > 0 && r.duration <= this.minDuration
      if (!this.sent && !tooShort && this.listened >= scrobbleThreshold(r.duration)) {
        this.sent = true
        events.push({ type: "listen", startedAt: this.startedAt })
      }
    }
    this.last = position
    return events
  }
}
