/**
 * New releases of followed artists — the rules, with nothing to do with the
 * window or the network (tested in tests/releases.test.ts). The checks and
 * the notification are in src/lib/releases.ts.
 */
import type { Release, ReleaseType } from "./types"

/** A Deezer album id, as the server sends it. */
export const RELEASE_ID = /^\d{1,12}$/
/** A catalogue artist id: only those can be followed. */
export const FOLLOWABLE_ID = /^[a-f0-9]{24}$/
const TYPES: readonly ReleaseType[] = ["album", "single", "ep"]
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "")

/** An ISO time the server wrote, or null. */
export function isoTime(v: unknown): string | null {
  return typeof v === "string" && v.length <= 40 && ISO_TIME.test(v) && Number.isFinite(Date.parse(v)) ? v : null
}

/** One release from the server, checked; null when it is not one. */
export function parseRelease(raw: unknown, image: (v: unknown) => string | null): Release | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  const id = String(r.deezerAlbumId ?? "")
  const type = TYPES.find((x) => x === r.type)
  const artistId = String(r.artistId ?? "")
  const title = text(r.title, 200)
  const artistName = text(r.artistName, 120)
  const releaseDate = isoTime(r.releaseDate)
  if (!RELEASE_ID.test(id) || !type || !FOLLOWABLE_ID.test(artistId) || !title || !artistName || !releaseDate) return null
  return { id, title, type, artistId, artistName, releaseDate, artwork: image(r.artwork), ...(r.isNew === true ? { isNew: true } : {}) }
}

export function parseReleases(list: unknown, image: (v: unknown) => string | null, max = 50): Release[] {
  return Array.isArray(list) ? (list.map((r) => parseRelease(r, image)).filter(Boolean) as Release[]).slice(0, max) : []
}

export interface NotificationWords {
  /** "New from artists you follow" */
  many: string
  /** "New from {artist}" */
  one: string
  /** "+{count} more" */
  more: string
}

/**
 * One notification for every release that is new: from one release, its
 * artist in the title and its name below; from several, a line each for the
 * first three and how many more. `fill` puts the values in (and the
 * language's digits).
 */
export function releaseNotification(items: Release[], words: NotificationWords, fill: (template: string, values: Record<string, string | number>) => string): { title: string; body: string } | null {
  if (!items.length) return null
  if (items.length === 1) return { title: fill(words.one, { artist: items[0].artistName }), body: items[0].title }
  const lines = items.slice(0, 3).map((r) => `${r.artistName} – ${r.title}`)
  if (items.length > 3) lines.push(fill(words.more, { count: items.length - 3 }))
  return { title: words.many, body: lines.join("\n") }
}
