/**
 * Lyrics timing: synced lyrics that run early or late for a song can be
 * shifted (the lyrics view's Timing control, or [ and ]). Kept per song in
 * localStorage, at most 500 songs: the ones changed longest ago go first.
 *
 * A positive offset shows the lines later. The lyrics view, and the mini
 * player's line (src/player/player.ts), read a line's time as `time + offset`.
 */

export const OFFSET_STEP = 0.5
export const OFFSET_LIMIT = 30
export const OFFSETS_MAX = 500
const STORAGE_KEY = "beatra.lyricsOffsets.v1"

type Entry = [key: string, seconds: number]

/** The key a song's offset is kept under: its catalogue id, else its video, else its name. */
export function lyricsOffsetKey(t: { videoId: string | null; trackId: string | null; title: string; artist: string | null }): string {
  return t.trackId || t.videoId || `${t.artist ?? ""}|${t.title}`
}

/** An offset as kept: within ±30 s, to a tenth of a second (−0 is 0). */
export function cleanOffset(seconds: number): number {
  if (!Number.isFinite(seconds)) return 0
  const v = Math.round(Math.min(OFFSET_LIMIT, Math.max(-OFFSET_LIMIT, seconds)) * 10) / 10
  return v === 0 ? 0 : v
}

/** The saved list (oldest change first); anything broken is left out. */
export function parseOffsets(raw: string | null): Entry[] {
  let data: unknown
  try {
    data = JSON.parse(raw ?? "[]")
  } catch {
    return []
  }
  if (!Array.isArray(data)) return []
  const seen = new Map<string, number>()
  for (const item of data) {
    if (!Array.isArray(item) || typeof item[0] !== "string" || !item[0] || item[0].length > 300 || typeof item[1] !== "number") continue
    const v = cleanOffset(item[1])
    seen.delete(item[0])
    if (v !== 0) seen.set(item[0], v)
  }
  return [...seen].slice(-OFFSETS_MAX)
}

/** The list with `key` set to `seconds` (0 removes it), newest last, at most `cap`. */
export function withOffset(list: Entry[], key: string, seconds: number, cap = OFFSETS_MAX): Entry[] {
  const v = cleanOffset(seconds)
  const next = list.filter(([k]) => k !== key)
  if (v !== 0) next.push([key, v])
  return next.slice(-cap)
}

let cache: Entry[] | null = null
let version = 0
const listeners = new Set<() => void>()

function load(): Entry[] {
  if (cache) return cache
  try {
    cache = parseOffsets(localStorage.getItem(STORAGE_KEY))
  } catch {
    cache = []
  }
  return cache
}

export function getLyricsOffset(key: string): number {
  if (!key) return 0
  for (const [k, v] of load()) if (k === key) return v
  return 0
}

export function setLyricsOffset(key: string, seconds: number) {
  if (!key) return
  const before = getLyricsOffset(key)
  cache = withOffset(load(), key, seconds)
  if (getLyricsOffset(key) === before) return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache))
  } catch {
    // Storage full or off: the offset lasts for this session.
  }
  version++
  listeners.forEach((l) => l())
}

export function nudgeLyricsOffset(key: string, delta: number) {
  setLyricsOffset(key, getLyricsOffset(key) + delta)
}

/** For useSyncExternalStore: changes whenever an offset does. */
export function subscribeLyricsOffsets(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const lyricsOffsetsVersion = () => version

/** The line sung at `position` with the song's offset, -1 before the first (as the lyrics view reckons it). */
export function syncedLineAt(lines: readonly { time: number }[] | null | undefined, position: number, offset = 0): number {
  let at = -1
  if (!lines) return at
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time + offset <= position + 0.25) at = i
    else break
  }
  return at
}
