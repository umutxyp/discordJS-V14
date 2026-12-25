/**
 * The pure parts of the song lists (sorting, filtering, share links and the
 * paging of liked songs), kept apart from React so they can be tested.
 */

/** The bits of a song the list tools look at. */
interface Row {
  title: string
  artist: string | null
  duration: number
}

/**
 * Text as a filter compares it: lower case, without accents, and with the
 * Turkish dotted and dotless i (İ ı) the same as i, so "istanbul" finds
 * "İSTANBUL" and "sarki" finds "Şarkı".
 */
export function fold(text: string): string {
  return text
    .replace(/[İIı]/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[øØ]/g, "o")
    .replace(/æ/g, "ae")
    .replace(/\s+/g, " ")
    .trim()
}

export type SortBy = "title" | "artist" | "duration"
export interface Sort {
  by: SortBy
  dir: 1 | -1
}

/** A header click: ascending, then descending, then back to the list's own order. */
export function nextSort(current: Sort | null, by: SortBy): Sort | null {
  if (!current || current.by !== by) return { by, dir: 1 }
  return current.dir === 1 ? { by, dir: -1 } : null
}

export function parseSort(raw: string | null | undefined): Sort | null {
  const m = /^(title|artist|duration):(asc|desc)$/.exec(raw ?? "")
  return m ? { by: m[1] as SortBy, dir: m[2] === "asc" ? 1 : -1 } : null
}

export function sortToString(sort: Sort | null): string | null {
  return sort ? `${sort.by}:${sort.dir === 1 ? "asc" : "desc"}` : null
}

/**
 * Which songs show, in which order: indexes into `rows`. Without a sort or a
 * filter it is the list's own order. Ties keep their original order, and songs
 * without a length go last whichever way the lengths are sorted.
 */
export function viewOrder(rows: readonly Row[], sort: Sort | null, filter: string, locale?: string): number[] {
  const words = fold(filter).split(" ").filter(Boolean)
  let order = rows.map((_, i) => i)
  if (words.length) {
    const hay = rows.map((r) => fold(`${r.title} ${r.artist ?? ""}`))
    order = order.filter((i) => words.every((w) => hay[i].includes(w)))
  }
  if (!sort) return order
  const collator = new Intl.Collator(locale, { sensitivity: "base", numeric: true })
  const text = (r: Row) => (sort.by === "title" ? r.title : r.artist ?? "")
  return order.slice().sort((a, b) => {
    const ra = rows[a]
    const rb = rows[b]
    let c: number
    if (sort.by === "duration") {
      if (!ra.duration !== !rb.duration) return ra.duration ? -1 : 1
      c = ra.duration - rb.duration
    } else {
      const ta = text(ra)
      const tb = text(rb)
      if (!ta !== !tb) return ta ? -1 : 1
      c = collator.compare(ta, tb)
      // Same artist: their songs by title.
      if (!c && sort.by === "artist") c = collator.compare(ra.title, rb.title)
    }
    return c * sort.dir || a - b
  })
}

/** How long the songs last together, in whole minutes (songs without a length count as none). */
export function totalMinutes(rows: readonly Row[]): number {
  return Math.round(rows.reduce((sum, r) => sum + (Number.isFinite(r.duration) && r.duration > 0 ? r.duration : 0), 0) / 60)
}

/**
 * Moves one item: `from` is taken out and put back where the drop line was
 * (`line` counts the gaps between rows, 0 to the list's length). Returns the
 * new list and the index the server is told, or null when nothing moves.
 */
export function moveItem<T>(list: readonly T[], from: number, line: number): { list: T[]; to: number } | null {
  if (from < 0 || from >= list.length || line < 0 || line > list.length) return null
  const to = line > from ? line - 1 : line
  if (to === from) return null
  const next = list.slice()
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return { list: next, to }
}

/**
 * The rows of `next` that hold the songs chosen in `before` (`key` tells songs
 * apart), when a list changes under a choice: a refresh, a change made on
 * another device. A song that is gone is let go. `chosen` itself when nothing
 * moved.
 */
export function followRows<T>(before: readonly T[], next: readonly T[], chosen: ReadonlySet<number>, key: (row: T) => string): ReadonlySet<number> {
  if (!chosen.size) return chosen
  const places = new Map<string, number[]>()
  next.forEach((row, i) => {
    const k = key(row)
    const at = places.get(k)
    if (at) at.push(i)
    else places.set(k, [i])
  })
  // A song that is in the list more than once: the first stays the first, the second the second.
  const nth = new Map<string, number>()
  const now = new Set<number>()
  before.forEach((row, i) => {
    const k = key(row)
    const n = nth.get(k) ?? 0
    nth.set(k, n + 1)
    const at = chosen.has(i) ? places.get(k) : undefined
    if (at) now.add(at[Math.min(n, at.length - 1)])
  })
  return now.size === chosen.size && [...now].every((i) => chosen.has(i)) ? chosen : now
}

// ── Taking songs out of a playlist ───────────────────────────────────────────

/** What tells a playlist's songs apart. */
interface Song {
  videoId: string | null
  lookedUp?: true
  title: string
  artist: string | null
}

/** The video id the server has for a song of a playlist, if it has one. */
const savedId = (song: Song) => (song.lookedUp ? null : song.videoId)

function sameSong(a: Song, b: Song): boolean {
  const id = savedId(a)
  return id || savedId(b) ? id === savedId(b) : a.title === b.title && a.artist === b.artist
}

/** The server holds another song at that place, or none: the playlist was changed elsewhere, and nothing was deleted. */
function trackMoved(e: unknown): boolean {
  const { status, data } = (e ?? {}) as { status?: number; data?: { code?: string } }
  return status === 400 || (status === 409 && data?.code === "TRACK_MOVED")
}

export interface PlaylistOnServer<T> {
  /** Deletes the song at `index`, unless it is another one than `expect`. */
  remove(index: number, expect: string | null): Promise<unknown>
  /** The songs as the server has them now. */
  read(): Promise<T[]>
}

/**
 * Takes songs out of a playlist by their places in `rows`, the list as the
 * app has it. The server is told which song each place should hold; when it
 * holds another, or `rows` cannot be relied on (`outdated`, or a song the
 * server has no video id of to compare), the list is read again and the songs
 * are taken out where they are now. One that is there more often than was
 * asked for stays: which one was meant cannot be told.
 *
 * Resolves to null when the page's own list is right (the server had the songs
 * of `rows`), otherwise to the list as it is now and how many of the songs
 * stayed in it.
 */
export async function removeSongs<T extends Song>(rows: readonly T[], places: readonly number[], server: PlaylistOnServer<T>, outdated = false): Promise<{ list: T[]; stayed: number } | null> {
  // From the last to the first, so the places still to go stay right.
  const left = [...new Set(places)].sort((a, b) => b - a)
  const removeAll = async (list: readonly T[]) => {
    for (; left.length; left.shift()) await server.remove(left[0], savedId(list[left[0]]))
  }
  if (!outdated && left.every((i) => savedId(rows[i]))) {
    try {
      await removeAll(rows)
      return null
    } catch (e) {
      if (!trackMoved(e)) throw e
    }
  }
  const asked = left.map((i) => ({ song: rows[i], place: i }))
  const now = await server.read()
  const found = new Set<number>()
  let stayed = 0
  for (const { song, place } of asked) {
    const at = now.flatMap((row, i) => (sameSong(row, song) ? [i] : []))
    if (at.includes(place)) found.add(place)
    else if (at.length <= asked.filter((x) => sameSong(x.song, song)).length) at.forEach((i) => found.add(i))
    else stayed++
  }
  left.splice(0, left.length, ...[...found].sort((a, b) => b - a))
  await removeAll(now)
  // Outdated: the page has gone on to another list than `rows`, so it always needs this one.
  if (!outdated && now.length === rows.length && now.every((row, i) => sameSong(row, rows[i]))) return null
  return { list: now.filter((_, i) => !found.has(i)), stayed }
}

// ── Share links ──────────────────────────────────────────────────────────────

/** Ids the website's links are made of (catalogue songs, artists, playlists). */
const HEX_ID = /^[a-f0-9]{20,24}$/i
const SHARE = "ref=desktop-share"

export function songLink(trackId: string | null | undefined): string | null {
  return trackId && HEX_ID.test(trackId) ? `https://beatra.app/go/song/${trackId}?${SHARE}` : null
}

export function playlistLink(id: string | null | undefined): string | null {
  return id && HEX_ID.test(id) ? `https://beatra.app/playlist/${id}?${SHARE}` : null
}

/** Artists only by their 24-character id: shorter ids are not the website's. */
export function artistLink(id: string | null | undefined): string | null {
  return id && /^[a-f0-9]{24}$/i.test(id) ? `https://beatra.app/artists/${id}?${SHARE}` : null
}

// ── Liked songs, page by page ────────────────────────────────────────────────

/** Where the next page of liked songs starts. */
export interface PageCursor {
  offset: number
}

/** Liked songs asked for at a time (the most the server gives at once). */
export const LIKED_PAGE = 100
/** At most this many pages are fetched (10 000 songs). */
export const LIKED_MAX_PAGES = 100

/**
 * Reads what a page of liked songs says about the next one. The server
 * answers `hasMore` and `total`; without either, a page that came back full
 * is taken to mean there may be more (and a page that adds nothing new ends
 * it, see the caller).
 */
export function nextLikedPage(data: any, got: number, asked: number, offset: number): PageCursor | null {
  if (got <= 0) return null
  const end = offset + got
  if (data?.hasMore === false) return null
  if (data?.hasMore === true) return { offset: end }
  const total = Number(data?.total)
  if (data?.total != null && Number.isFinite(total) && total >= 0) return total > end ? { offset: end } : null
  return got >= asked ? { offset: end } : null
}
