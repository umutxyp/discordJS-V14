/**
 * "Your recap" and "Invite friends" without the app around them: the server's
 * answers checked and shaped, and the small decisions the page makes (is
 * there enough to show, which timezone, which link). Pure, so tests can run
 * it (tests/recap.test.ts).
 */

/** Days a recap covers: the last 30 days, or the last 12 months (the server keeps 365 days of listening). */
export type RecapWindow = 30 | 365
export const RECAP_WINDOWS: readonly RecapWindow[] = [30, 365]

export interface RecapArtist {
  /** The artist page's id; "" when there is none (the app opens the artist by name). */
  id: string
  name: string
  image: string | null
  plays: number
  minutes: number
}

export interface RecapTrackStat {
  plays: number
  minutes: number
}

export interface RecapData<T> {
  window: RecapWindow
  /** ISO date the numbers start from. */
  since: string
  /** The listening history is shorter than the window (a new account): say "since …". */
  partial: boolean
  minutes: number
  plays: number
  uniqueSongs: number
  /** 0–23 in this computer's timezone; null when unknown. */
  favoriteHour: number | null
  topArtists: RecapArtist[]
  /** Songs with how often they were played; `track` is what the player plays. */
  topTracks: { track: T; stat: RecapTrackStat }[]
}

export interface SummaryItem {
  shareId: string
  isPublic: boolean
  createdAt: string | null
  seasonStart: string | null
  seasonEnd: string | null
  minutes: number
  plays: number
  uniqueSongs: number
  topArtist: string | null
  topTrack: string | null
  aiSummary: string | null
  topArtistImage: string | null
  topTrackCover: string | null
}

export interface SummaryUsage {
  used: number
  max: number
  unlimited: boolean
  /** When the next one can be made; null when one can be made now. */
  nextAvailableAt: string | null
}

export interface SummaryList {
  items: SummaryItem[]
  usage: SummaryUsage
  premium: boolean
}

export interface ReferralInfo {
  link: string
  joined: number
  active: number
}

const ID = /^[A-Za-z0-9_-]{1,80}$/
const SHARE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const INVITE_LINK = /^https:\/\/beatra\.app\/desktop\?invite=[A-Z2-7]{8}$/

const count = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), 1e9) : 0
}
const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null)
const isoDate = (v: unknown) => {
  if (typeof v !== "string") return null
  const d = new Date(v)
  return Number.isFinite(d.getTime()) ? d.toISOString() : null
}
const hour = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 24 ? v : null)

/** This computer's offset from UTC in minutes EAST (what the server's `tz` takes). */
export function tzOffsetMinutes(date = new Date()): number {
  const east = -date.getTimezoneOffset()
  return Number.isFinite(east) ? Math.max(-840, Math.min(840, east)) : 0
}

/**
 * GET /api/desktop/v1/summary's `recap`, checked. `toTrack` turns each song
 * into the app's Track (normalizeTrack); songs it refuses are left out.
 * Null when the answer is not a recap at all.
 */
export function parseRecap<T>(raw: any, toTrack: (row: unknown) => T | null, image: (v: unknown) => string | null): RecapData<T> | null {
  const r = raw?.recap
  if (!r || typeof r !== "object") return null
  const window = RECAP_WINDOWS.find((w) => w === r.window)
  const since = isoDate(r.since)
  if (!window || !since) return null
  const topArtists: RecapArtist[] = (Array.isArray(r.topArtists) ? r.topArtists : [])
    .map((a: any) => {
      const name = text(a?.name, 120)
      if (!name) return null
      const id = a?.id != null ? String(a.id) : ""
      return { id: ID.test(id) ? id : "", name, image: image(a?.image), plays: count(a?.plays), minutes: count(a?.minutes) }
    })
    .filter(Boolean)
    .slice(0, 10) as RecapArtist[]
  const topTracks = (Array.isArray(r.topTracks) ? r.topTracks : [])
    .map((row: any) => {
      const track = toTrack(row)
      return track ? { track, stat: { plays: count(row?.plays), minutes: count(row?.minutes) } } : null
    })
    .filter(Boolean)
    .slice(0, 10) as { track: T; stat: RecapTrackStat }[]
  return {
    window,
    since,
    partial: r.partial === true,
    minutes: count(r.minutes),
    plays: count(r.plays),
    uniqueSongs: count(r.uniqueSongs),
    favoriteHour: hour(r.favoriteHour),
    topArtists,
    topTracks,
  }
}

/** Too little listening for a recap worth showing: a few songs, or under a quarter of an hour. */
export function recapIsEmpty(r: Pick<RecapData<unknown>, "plays" | "minutes" | "topTracks"> | null): boolean {
  return !r || r.plays < 3 || r.minutes < 15 || r.topTracks.length === 0
}

/** One stored summary from the server, checked; null for anything that is not one. */
export function parseSummaryItem(raw: any, image: (v: unknown) => string | null): SummaryItem | null {
  if (!raw || typeof raw.shareId !== "string" || !SHARE_ID.test(raw.shareId)) return null
  return {
    shareId: raw.shareId,
    isPublic: raw.isPublic !== false,
    createdAt: isoDate(raw.createdAt),
    seasonStart: isoDate(raw.seasonStart),
    seasonEnd: isoDate(raw.seasonEnd),
    minutes: count(raw.minutes),
    plays: count(raw.plays),
    uniqueSongs: count(raw.uniqueSongs),
    topArtist: text(raw.topArtist, 120),
    topTrack: text(raw.topTrack, 200),
    aiSummary: text(raw.aiSummary, 2000),
    topArtistImage: image(raw.topArtistImage),
    topTrackCover: image(raw.topTrackCover),
  }
}

export function parseUsage(raw: any): SummaryUsage {
  const next = isoDate(raw?.nextAvailableAt)
  return { used: count(raw?.used), max: Math.max(1, count(raw?.max)), unlimited: raw?.unlimited === true, nextAvailableAt: next }
}

export function parseSummaryList(raw: any, image: (v: unknown) => string | null): SummaryList {
  return {
    items: (Array.isArray(raw?.items) ? raw.items : []).map((x: unknown) => parseSummaryItem(x, image)).filter(Boolean).slice(0, 20) as SummaryItem[],
    usage: parseUsage(raw?.usage),
    premium: raw?.premium === true,
  }
}

/** Whether a new summary can be made now (the server decides for good; this only sets the button). */
export function canCreateSummary(usage: SummaryUsage, now = Date.now()): boolean {
  if (usage.unlimited) return true
  if (usage.used < usage.max) return true
  return !!usage.nextAvailableAt && Date.parse(usage.nextAvailableAt) <= now
}

/** The website's page of a stored summary, in the app's language (the story, with its share card). */
export function summaryLink(shareId: string, lang: string): string | null {
  if (!SHARE_ID.test(shareId)) return null
  const locale = /^[a-z]{2,3}(-[A-Z]{2})?$/.test(lang) ? lang : "en"
  return `https://beatra.app/${locale}/summary/${shareId}?ref=desktop-share`
}

/** The website's list of the listener's own summaries (where a private one can be watched). */
export function summariesPageLink(lang: string): string {
  const locale = /^[a-z]{2,3}(-[A-Z]{2})?$/.test(lang) ? lang : "en"
  return `https://beatra.app/${locale}/summary?ref=desktop-share`
}

/** GET /api/desktop/v1/referral, checked: the link must be Beatra's own invite link. */
export function parseReferral(raw: any): ReferralInfo | null {
  const link = typeof raw?.link === "string" && INVITE_LINK.test(raw.link) ? raw.link : null
  if (!link) return null
  const joined = count(raw.joined)
  return { link, joined, active: Math.min(count(raw.active), joined) }
}
