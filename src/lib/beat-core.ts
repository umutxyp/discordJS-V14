/**
 * Follows the beat in a stream of loudness readings (the low end, or the
 * peak, 0–1, read on each frame): a value 0–1 that jumps on a kick and falls
 * back between them, for the cover's motion in Now Playing
 * (ui/coverMotion.ts).
 *
 * The kick is what rises clearly above the song's own running average, by
 * more than its usual wobble: a loud, compressed master does not keep the
 * cover swollen, a quiet song still moves, and a steady or merely restless
 * sound settles to (nearly) nothing.
 */
export class BeatFollower {
  /** The running average, over about a second and a half. */
  private avg = 0
  /** How far the readings usually stray from it, over the same time. */
  private dev = 0
  /** The reading's envelope: up at once, down over about 120 ms. */
  private env = 0
  /** What is shown: up within a frame or two, down gently. */
  private out = 0
  private started = false

  /** One reading `x` (0–1; below 0 for unknown), `dtMs` after the last. */
  step(x: number, dtMs: number): number {
    const dt = Math.min(Math.max(dtMs, 0), 250)
    if (!(x >= 0)) return this.decay(dt)
    const v = Math.min(x, 1)
    if (!this.started) {
      this.avg = v
      this.env = v
      this.dev = 0.05
      this.started = true
    }
    this.avg += (v - this.avg) * ease(dt, 1500)
    this.dev += (Math.abs(v - this.avg) - this.dev) * ease(dt, 1500)
    this.env = v > this.env ? v : this.env + (v - this.env) * ease(dt, 120)
    const drive = clamp((this.env - this.avg - this.dev * 1.5) / (this.dev * 2.5 + 0.02))
    this.out += (drive - this.out) * ease(dt, drive > this.out ? 25 : 170)
    return this.out
  }

  /** No reading (paused, or nothing to read): back to rest. */
  decay(dtMs: number): number {
    this.out += (0 - this.out) * ease(Math.min(Math.max(dtMs, 0), 250), 160)
    if (this.out < 0.001) this.out = 0
    return this.out
  }

  /** Forget the song's average (a new song, or after a pause). */
  reset() {
    this.started = false
    this.out = 0
  }
}

/** How far a value moves towards its target in `dt` ms, for a time constant of `tau` ms. */
function ease(dt: number, tau: number): number {
  return 1 - Math.exp(-dt / tau)
}

function clamp(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}
