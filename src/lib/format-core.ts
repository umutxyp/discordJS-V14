/**
 * The plain rules of format.ts (no imports, so they are tested on their own):
 * durations, clock times and sizes.
 */

/** The longest duration taken as seconds: a two-day mix. Anything larger is milliseconds. */
const MAX_SECONDS = 48 * 3600

/**
 * A duration in seconds. Beatra's server sends seconds everywhere, long mixes
 * too (a 7-hour one is 25200); only a number too large for seconds is read as
 * milliseconds, from an older or outside source.
 */
export function seconds(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return 0
  if (n <= MAX_SECONDS) return Math.round(n)
  const s = Math.round(n / 1000) // milliseconds
  return s <= MAX_SECONDS ? s : 0
}

/**
 * The cover of one of the listener's own files, as the app itself addresses it
 * (localCoverUrl in ipc.ts): the scheme on macOS and Linux, the http form of it
 * on Windows, and the file's id.
 */
export function isLocalCover(url: string): boolean {
  return /^(?:localcover:\/\/localhost|http:\/\/localcover\.localhost)\/[0-9a-f]{32}$/.test(url)
}

/** 3:07, or 1:02:05 past an hour (digits in Latin; format.ts localises them). */
export function clockText(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0
  const s = Math.floor(sec % 60)
  const m = Math.floor(sec / 60) % 60
  const h = Math.floor(sec / 3600)
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`
}

/** The unit follows the rounded number: 1023.6 KB is "1 MB", never "1024 KB". */
export function bytesText(bytes: number): string {
  const b = Number.isFinite(bytes) && bytes > 0 ? bytes : 0
  const kb = Math.round(b / 1024)
  if (kb < 1024) return `${kb} KB`
  const mb = Math.round(b / 1024 / 1024)
  if (mb < 1024) return `${mb} MB`
  // One decimal, none when it is zero: 1.5 GB, 50 GB.
  return `${(b / 1024 / 1024 / 1024).toFixed(1).replace(/\.0$/, "")} GB`
}
