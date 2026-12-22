/**
 * How much the app draws and keeps, by what the device has (src/lib/power.ts):
 * - "lite": a modest machine (4 threads or fewer, or under 6 GiB of memory),
 *   or one that is seen struggling: no frosted glass, lighter blurs, the
 *   cover's beat at 30 frames a second, smaller caches;
 * - "normal": everything as designed;
 * - "rich": a strong machine (8 threads and 15 GiB or more): larger caches.
 */
export type PowerTier = "lite" | "normal" | "rich"

export interface DeviceInfo {
  /** Threads the processor runs at once (0: unknown). */
  threads: number
  /** Installed memory in MiB (0: unknown). */
  memoryMib: number
}

export function tierFor(d: DeviceInfo): PowerTier {
  if ((d.threads > 0 && d.threads <= 4) || (d.memoryMib > 0 && d.memoryMib < 6 * 1024)) return "lite"
  if (d.threads >= 8 && d.memoryMib >= 15 * 1024) return "rich"
  return "normal"
}

/**
 * Watches the frames of an animation that should run at the screen's pace
 * (the cover's beat): when most frames of a few seconds come late (under about
 * 35 a second), the device is struggling. Frames after a gap (the window
 * hidden, a pause) are not counted.
 */
export class FrameWatch {
  private late = 0
  private seen = 0

  /** Counts one frame `dtMs` after the last; true once the device is seen struggling. */
  frame(dtMs: number): boolean {
    if (!(dtMs > 0) || dtMs > 250) return false
    this.seen++
    if (dtMs > 28) this.late++
    if (this.seen < 180) return false
    const struggling = this.late / this.seen > 0.6
    this.seen = 0
    this.late = 0
    return struggling
  }
}
