import { ipc, errorCode } from "./ipc"
import { isOffline, networkFailed } from "./app"
import { lower } from "./text"
import { adRequired } from "../player/ads"
import { imageUrl, normalizeTrack, normalizeTracks, trackKey } from "./format"
import { LIKED_MAX_PAGES, LIKED_PAGE, nextLikedPage, type PageCursor } from "./collection-core"
import { createStore } from "./store"
import type { UserProfile, ArtistDetail, ArtistSummary, FollowedArtist, HomeData, Lyrics, Mix, MixKind, PlaylistDetail, PlaylistSummary, Release, ReleaseDetail, SearchResults, Track, User } from "./types"
import { FOLLOWABLE_ID, RELEASE_ID, isoTime, parseRelease, parseReleases } from "./releases-core"
import { langStore, t as dict } from "./i18n"
import { ageOf, cached, invalidate, markStale, onStale, peek, DAY, HOUR, MINUTE } from "./cache"
import { parseRecap, parseReferral, parseSummaryItem, parseSummaryList, parseUsage, tzOffsetMinutes, type RecapData, type RecapWindow, type ReferralInfo, type SummaryItem, type SummaryList, type SummaryUsage } from "./recap-core"
import { createSuggestCache, parseSuggestions, suggestKey } from "./suggest-core"
import { isVideoId } from "./links"

/** A non-2xx answer from Beatra, with what the server said. */
export class ApiError extends Error {
  constructor(public status: number, public data: any) {
    super(typeof data?.error === "string" ? data.error : `http_${status}`)
  }
  get voteRequired() {
    return this.status === 403 && this.data?.voteRequired === true
  }
}

/** One request through Rust; a failure for want of a network has the app look whether it is offline. */
async function send<T = any>(...args: Parameters<typeof ipc.api>): Promise<Awaited<ReturnType<typeof ipc.api<T>>>> {
  try {
    return await ipc.api<T>(...args)
  } catch (e) {
    const code = errorCode(e)
    if (code === "network" || code === "timeout") networkFailed()
    throw e
  }
}

/** POSTs that only ask (they change nothing the listener did): not held back offline. */
const ASKING_POSTS = new Set(["/api/desktop/v1/radio", "/api/web-player/resolve", "/api/desktop/v1/search/click"])

/**
 * A change could not be made for want of a network: held back at once when
 * the app knows it is offline (status 0), or a request that failed on the way.
 */
export function isOfflineError(e: unknown): boolean {
  if (e instanceof ApiError) return e.status === 0
  const code = errorCode(e)
  return code === "network" || code === "timeout"
}

/** What to tell the listener when a change failed: that they are offline, when that is why. */
export function failText(e: unknown, otherwise: string): string {
  return isOfflineError(e) ? dict().offlineAction : otherwise
}

async function call<T = any>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, opts: { query?: Record<string, string>; body?: unknown } = {}): Promise<T> {
  // Offline a change (a like, a playlist edit, a follow) fails at once and
  // says why, rather than after a wait on a request that cannot get through.
  if (method !== "GET" && !ASKING_POSTS.has(path) && isOffline()) throw new ApiError(0, { error: "offline" })
  let res = await send<T>(method, path, opts)
  // Ads were missed: the server wants one heard first. Play it, then ask once more.
  if (res.status === 402 && (res.data as any)?.error === "ad_required") {
    await adRequired()
    res = await send<T>(method, path, opts)
  }
  if (res.status < 200 || res.status >= 300) throw new ApiError(res.status, res.data)
  return res.data
}

function playlistSummary(p: any): PlaylistSummary | null {
  if (!p || (typeof p.id !== "string" && typeof p.id !== "number")) return null
  return {
    id: String(p.id),
    name: String(p.name || ""),
    image: imageUrl(p.image) || imageUrl(p.thumbnail) || imageUrl(p.firstTrackThumbnail),
    trackCount: Number(p.trackCount ?? p.tracks?.length ?? 0) || 0,
    owner: p.owner || p.ownerUsername || null,
  }
}

// The characters the app lets into an API path (src-tauri/src/api.rs), which
// every server id (artists, mixes, users, playlists) is made of.
const ID = /^[A-Za-z0-9_-]{1,80}$/
// Search suggestions: their own small cache (lib/suggest-core.ts), one request per typed text at a time.
const suggestCache = createSuggestCache<string[]>()
const suggestPending = new Map<string, Promise<string[]>>()
const MIX_KINDS: MixKind[] = ["daily", "discover", "repeat", "throwback", "energy", "chill", "artist"]

function artistSummary(a: any): ArtistSummary | null {
  if (!a || typeof a.name !== "string" || !a.name.trim()) return null
  const id = a.id != null ? String(a.id) : ""
  return { id: ID.test(id) ? id : "", name: a.name.trim().slice(0, 120), image: imageUrl(a.image) }
}
const artistList = (v: unknown, max: number) => (Array.isArray(v) ? (v.map(artistSummary).filter(Boolean) as ArtistSummary[]).slice(0, max) : [])
const playlistList = (v: unknown, max: number) => (Array.isArray(v) ? (v.map(playlistSummary).filter(Boolean) as PlaylistSummary[]).slice(0, max) : [])

function parseMix(m: any): Mix | null {
  if (!m || typeof m.id !== "string" || !ID.test(m.id) || !MIX_KINDS.includes(m.kind)) return null
  const tracks = normalizeTracks(m.tracks).slice(0, 100)
  if (!tracks.length) return null
  const covers = (Array.isArray(m.covers) ? m.covers : []).map(imageUrl).filter(Boolean).slice(0, 4) as string[]
  return {
    id: m.id,
    kind: m.kind,
    index: Number.isInteger(m.index) && m.index > 0 && m.index < 100 ? m.index : 1,
    seedArtists: (Array.isArray(m.seedArtists) ? m.seedArtists : []).filter((x: unknown) => typeof x === "string" && x.trim()).map((x: string) => x.trim().slice(0, 80)).slice(0, 3),
    covers: covers.length ? covers : (tracks.map((t) => t.artwork).filter(Boolean).slice(0, 4) as string[]),
    tracks,
  }
}

async function loadSearchAll(q: string, retried = false, quick = false): Promise<SearchResults> {
  const query: Record<string, string> = { q, locale: langStore.get() }
  if (quick) query.quick = "1"
  const res = await send("GET", "/api/desktop/v1/search", { query })
  if (quick && (res.status < 200 || res.status >= 300)) throw new ApiError(res.status, res.data)
  if (res.status === 404) {
    // Server without the unified search yet: the older catalogue + wide search.
    const old = await loadSearch(q)
    const songs = [...old.songs, ...old.more]
    return { top: songs[0] ? { type: "song", song: songs[0] } : null, artists: [], songs, playlists: [] }
  }
  if (res.status === 402 && res.data?.error === "ad_required" && !retried) {
    // Once: if the server still wants an ad after one, it is an error.
    await adRequired()
    return loadSearchAll(q, true)
  }
  if (res.status < 200 || res.status >= 300) throw new ApiError(res.status, res.data)
  const d = res.data ?? {}
  let top: SearchResults["top"] = null
  const tr = d.top
  if (tr?.type === "artist") {
    const a = artistSummary(tr.artist)
    if (a) top = { type: "artist", artist: a }
  } else if (tr?.type === "song") {
    const song = normalizeTrack(tr.song)
    if (song) top = { type: "song", song }
  } else if (tr?.type === "playlist") {
    const pl = playlistSummary(tr.playlist)
    if (pl) top = { type: "playlist", playlist: pl }
  }
  return { top, artists: artistList(d.artists, 12), songs: normalizeTracks(d.songs).slice(0, 40), playlists: playlistList(d.playlists, 12) }
}

function parsePrivacy(d: any): { settings: Record<string, boolean>; keys: string[] } {
  const raw = d?.settings && typeof d.settings === "object" ? d.settings : {}
  const settings: Record<string, boolean> = {}
  for (const [k, v] of Object.entries(raw)) if (/^[a-zA-Z]{1,40}$/.test(k) && typeof v === "boolean") settings[k] = v
  const keys = (Array.isArray(d?.keys) ? d.keys : Object.keys(settings)).filter((k: unknown) => typeof k === "string" && k in settings)
  return { settings, keys }
}

/** Playlist names: one line, no control characters, at most 100 characters. */
function cleanName(name: string): string {
  return name.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100)
}

/** The plan's playlist limit was reached (the server answers 403 for it). */
export function isPlaylistLimit(e: unknown): boolean {
  return e instanceof ApiError && e.status === 403 && /limit/i.test(String(e.data?.error ?? ""))
}

const homeKey = (locale: string) => `home:${locale}`
const lyricsKey = (t: Track) => `lyrics:${t.videoId || `${(t.artist || "").toLowerCase()}|${t.title.toLowerCase()}`}`
// v2: answers before 2026-12-21 could hold a SoundCloud id (unplayable here); they are not reused.
const resolveKey = (t: Track) => `resolve2:${t.trackId || `${(t.artist || "").toLowerCase()}|${t.title.toLowerCase()}|${t.duration}`}`

async function loadHome(locale: string): Promise<HomeData> {
  const data = await call("GET", "/api/desktop/v1/home", { query: { locale } })
  const s = data?.sections || {}
  return {
    forYou: normalizeTracks(s.forYou),
    recent: normalizeTracks(s.recent),
    topSongs: normalizeTracks(s.topSongs),
    topArtists: (Array.isArray(s.topArtists) ? s.topArtists : [])
      .filter((a: any) => a?.name)
      .map((a: any) => ({ id: String(a.id ?? a.name), name: String(a.name), image: imageUrl(a.image ?? a.picture ?? a.avatar) })),
    playlists: (Array.isArray(s.playlists) ? s.playlists : []).map(playlistSummary).filter(Boolean) as PlaylistSummary[],
  }
}

async function loadSearch(q: string): Promise<{ songs: Track[]; more: Track[]; vibe: string | null }> {
  const [catalog, wide] = await Promise.allSettled([
    call("GET", "/api/music/songs/search", { query: { q, limit: "12" } }),
    call("GET", "/api/web-player/search", { query: { q, limit: "20" } }),
  ])
  const songs = catalog.status === "fulfilled" ? normalizeTracks(catalog.value?.songs) : []
  if (wide.status === "rejected" && catalog.status === "rejected") throw wide.reason
  const moreRaw = wide.status === "fulfilled" ? normalizeTracks(wide.value?.results) : []
  const seen = new Set(songs.map((s) => `${(s.artist || "").toLowerCase()}|${s.title.toLowerCase()}`))
  const more = moreRaw.filter((t) => !seen.has(`${(t.artist || "").toLowerCase()}|${t.title.toLowerCase()}`))
  const vibe = wide.status === "fulfilled" && typeof wide.value?.vibe?.title === "string" ? wide.value.vibe.title : null
  return { songs, more, vibe }
}

async function loadPlaylist(id: string): Promise<PlaylistDetail> {
  const data = await call("GET", `/api/playlists/${encodeURIComponent(id)}`)
  const p = data?.playlist || {}
  const tracks = normalizeTracks(p.tracks)
  return {
    id: String(p.id ?? id),
    name: String(p.name || ""),
    description: String(p.description || ""),
    image: imageUrl(p.image) || imageUrl(p.thumbnail) || tracks[0]?.artwork || null,
    trackCount: tracks.length,
    owner: data?.owner?.globalName || data?.owner?.username || null,
    ownerId: p.ownerId || null,
    isPublic: !!p.isPublic,
    tracks,
  }
}

/**
 * The liked songs found so far while `api.liked()` fetches them page by page;
 * null when no fetch is under way. The Liked page shows it until the whole
 * list is in.
 */
export const likedProgressStore = createStore<Track[] | null>(null)

/** Bumped whenever the liked songs change (a like, an unlike): a fetch under way starts over. */
let likedChanges = 0
onStale((prefix) => {
  if ("liked".startsWith(prefix)) likedChanges++
})

/**
 * All liked songs: `limit` 100 and `skip` from the server (which answers with
 * `items`, `total` and `hasMore`), one page after another. Starts over (at
 * most twice) when the list changes on the way: a song liked or unliked here,
 * or the total moving because of another device.
 */
async function loadAllLiked(): Promise<Track[]> {
  try {
    for (let attempt = 0; ; attempt++) {
      const changes = likedChanges
      const seen = new Set<string>()
      const all: Track[] = []
      let next: PageCursor | null = { offset: 0 }
      let total: number | null = null
      let moved = false
      for (let pages = 0; next && pages < LIKED_MAX_PAGES; pages++) {
        const data = await call("GET", "/api/library/liked", { query: { limit: String(LIKED_PAGE), skip: String(next.offset) } })
        const items: unknown[] = Array.isArray(data?.items) ? data.items : []
        const pageTotal = Number(data?.total)
        if (Number.isFinite(pageTotal)) {
          if (total != null && pageTotal !== total) moved = true
          total = pageTotal
        }
        if (moved || likedChanges !== changes) break
        let added = 0
        for (const t of normalizeTracks(items)) {
          const k = trackKey(t)
          if (seen.has(k)) continue
          seen.add(k)
          all.push(t)
          added++
        }
        // A server that does not page answers the same songs again: that is all there is.
        if (!added) break
        next = nextLikedPage(data, items.length, LIKED_PAGE, next.offset)
        if (next) likedProgressStore.set(all.slice())
      }
      const changed = moved || likedChanges !== changes
      if (!changed || attempt >= 2) return all
    }
  } finally {
    likedProgressStore.set(null)
  }
}

async function loadLyrics(t: Track): Promise<Lyrics | null> {
  const query: Record<string, string> = { title: t.title, duration: String(t.duration || 0) }
  if (t.artist) query.artist = t.artist
  if (t.videoId) query.videoId = t.videoId
  const data = await call("GET", "/api/web-player/lyrics", { query })
  const l = data?.lyrics
  if (!l) return null
  const synced = Array.isArray(l.syncedLyrics)
    ? l.syncedLyrics
        .map((x: any) => ({ time: (Number(x.timeMs) || 0) / 1000, text: String(x.text ?? "") }))
        .filter((x: any) => Number.isFinite(x.time))
    : null
  return { plain: l.plainLyrics || null, synced: synced?.length ? synced : null, source: l.source || "" }
}

/**
 * Cache keys, for pages that want to paint saved data before the request returns
 * (see useAsync). How long each answer counts as current is set below.
 */
export const cacheKeys = {
  artist: (id: string) => `artist:${id}`,
  /** A whole artist page, however it was put together (by id, else by name). */
  artistPage: (id: string, name?: string) => `artistPage:v2:${id || `n:${lower(name || "").trim().slice(0, 120)}`}`,
  user: (id: string) => `user:${id}`,
  mixes: () => `mixes:v2:${langStore.get()}`,
  home: () => homeKey(langStore.get()),
  liked: () => "liked",
  playlists: () => "playlists",
  playlist: (id: string) => `playlist:${id}`,
  follows: () => "follows",
  followState: (artistId: string) => `follow:${artistId}`,
  releases: () => "releases",
  release: (id: string) => `release:${id}`,
  /** Per window and timezone: the favourite hour is this computer's. */
  recap: (window: RecapWindow) => `recap:v1:${window}:${tzOffsetMinutes()}`,
  summaries: () => "summaries:v1",
  referral: () => "referral:v1",
}

/** Whether the listener follows an artist, and how many artists they follow. */
export interface FollowState {
  following: boolean
  count: number
}

const FOLLOW_STATE = { fresh: 5 * MINUTE, keep: DAY, persist: true }

function followState(d: any): FollowState {
  const count = Number(d?.count)
  return { following: d?.following === true, count: Number.isInteger(count) && count >= 0 ? count : 0 }
}

export const api = {
  me: () =>
    cached("me", { fresh: 10 * MINUTE, keep: 30 * DAY, persist: true }, () =>
      call<User>("GET", "/api/desktop/v1/me").then((u) => ({ ...u, avatar: imageUrl(u.avatar) })),
    ),

  /** Saved per language: shown at once, refreshed in the background when older than 3 minutes. */
  home: (): Promise<HomeData> => {
    const locale = langStore.get()
    return cached(homeKey(locale), { fresh: 3 * MINUTE, keep: 7 * DAY, persist: true }, () => loadHome(locale))
  },

  /** Fresh every time: each request continues from what is queued now. */
  async radio(seeds: Track[], exclude: string[], count = 6): Promise<Track[]> {
    const data = await call("POST", "/api/desktop/v1/radio", {
      body: {
        seeds: seeds.slice(0, 20).map((t) => ({ title: t.title, artist: t.artist, videoId: t.videoId, songId: t.songId })),
        exclude: exclude.slice(0, 300),
        count,
        locale: langStore.get(),
      },
    })
    return normalizeTracks(data?.tracks).map((t) => ({ ...t, radio: true }))
  },

  /** Catalogue songs (fast, clean metadata) and the bot's wider search, side by side. Kept for this run only. */
  search: (q: string) => {
    const key = lower(q.trim())
    return cached(`search:${key}`, { fresh: 10 * MINUTE, keep: 10 * MINUTE }, () => loadSearch(q))
  },

  /** Spotify-style search: the best match (an artist when the words name one), songs, artists, playlists. */
  searchAll: (q: string) => {
    const key = lower(q.trim())
    return cached(`search2:${key}`, { fresh: 10 * MINUTE, keep: 10 * MINUTE }, () => loadSearchAll(q.trim()))
  },

  /**
   * The same search from the catalogue only: back in tens of milliseconds, shown
   * while `searchAll` (which may wait on the outside search) is on its way. Fails
   * quietly on a server that does not know it yet.
   */
  searchQuick: (q: string) => {
    const key = lower(q.trim())
    return cached(`search1:${key}`, { fresh: 2 * MINUTE, keep: 2 * MINUTE }, () => loadSearchAll(q.trim(), true, true))
  },

  /**
   * Which search result was opened or played: the same words lead to it sooner,
   * for everyone (counted once a day per account, query and result). Never
   * awaited by the UI and never fails it.
   */
  searchPicked(q: string, pick: { type: "artist" | "song" | "playlist" | "video"; id: string | null | undefined; position: number }) {
    const query = q.trim()
    if (!pick.id || !ID.test(pick.id) || query.length < 2) return
    void ipc
      .api("POST", "/api/desktop/v1/search/click", { body: { q: query.slice(0, 80), type: pick.type, id: pick.id, position: Math.max(0, Math.min(99, Math.round(pick.position))) } })
      .catch(() => {})
  },

  /**
   * Popular searches that start with what is typed (at most three), for the
   * field on Search. Kept ten minutes; asked once per pause in typing. Never
   * fails: a server that does not know it yet, or any trouble, means none.
   */
  searchSuggest: (q: string): Promise<string[]> => {
    const key = suggestKey(q)
    if (!key) return Promise.resolve([])
    const hit = suggestCache.get(key)
    if (hit) return Promise.resolve(hit)
    const pending = suggestPending.get(key)
    if (pending) return pending
    const load = call("GET", "/api/desktop/v1/search/suggest", { query: { q: key } })
      .then(
        (d) => {
          const list = parseSuggestions(d, key)
          suggestCache.set(key, list)
          return list
        },
        () => {
          // Asked again a minute later, not on every keystroke.
          suggestCache.set(key, [], MINUTE)
          return [] as string[]
        },
      )
      .finally(() => suggestPending.delete(key))
    suggestPending.set(key, load)
    return load
  },

  /** An artist's page. Kept an hour; shown from the saved copy for a week. */
  artist: (id: string): Promise<ArtistDetail> => {
    if (!ID.test(id)) return Promise.reject(new ApiError(404, { error: "not_found" }))
    return cached(`artist:${id}`, { fresh: HOUR, keep: 7 * DAY, persist: true }, async () => {
      const d = await call("GET", `/api/desktop/v1/artist/${encodeURIComponent(id)}`)
      const a = artistSummary(d?.artist)
      if (!a) throw new ApiError(404, { error: "not_found" })
      return {
        ...a,
        id,
        bio: typeof d.artist.bio === "string" ? d.artist.bio.slice(0, 4000) : null,
        listeners: Number.isFinite(d.artist.listeners) && d.artist.listeners >= 0 ? Math.round(d.artist.listeners) : null,
        topSongs: normalizeTracks(d.topSongs).slice(0, 20),
        songs: normalizeTracks(d.songs).slice(0, 100),
        similar: artistList(d.similar, 20),
        playlists: playlistList(d.playlists, 12),
      }
    })
  },

  /**
   * An artist's page from an id, a name, or both. Without an id the name is
   * looked up first. Where the server has no artist page yet (or the artist
   * is not in the catalogue) the page is built from a search for their songs.
   */
  /**
   * Saved on the device: a page seen before opens at once and is refreshed
   * quietly when older than an hour. `image` is the picture the card that
   * opened it showed, for when the server has none.
   */
  artistPage: (id: string, name?: string, image?: string | null): Promise<ArtistDetail> =>
    cached(cacheKeys.artistPage(id, name), { fresh: HOUR, keep: 7 * DAY, persist: true }, async () => {
      const page = await loadArtistPage(id, name)
      return page.image || !image ? page : { ...page, image }
    }),

  // ── Account and privacy (same rules as the website, through Beatra's API) ──

  async privacy(): Promise<{ settings: Record<string, boolean>; keys: string[] }> {
    const d = await call("GET", "/api/desktop/v1/account/privacy")
    return parsePrivacy(d)
  },

  async setPrivacy(patch: { settings?: Record<string, boolean>; mode?: "public" | "private" }) {
    const body: Record<string, unknown> = {}
    if (patch.mode) body.mode = patch.mode
    if (patch.settings) body.settings = Object.fromEntries(Object.entries(patch.settings).filter(([k, v]) => /^[a-zA-Z]{1,40}$/.test(k) && typeof v === "boolean"))
    return parsePrivacy(await call("PATCH", "/api/desktop/v1/account/privacy", { body }))
  },

  /** Emails a copy of the account's data. */
  async exportData(): Promise<{ emailSent: boolean; email: string }> {
    const d = await call("POST", "/api/desktop/v1/account/export", { body: {} })
    return { emailSent: d?.emailSent === true, email: typeof d?.email === "string" ? d.email.slice(0, 120) : "" }
  },

  async deleteInfo(): Promise<{ confirmations: string[]; blockers: unknown[]; username: string }> {
    const d = await call("GET", "/api/desktop/v1/account/delete")
    return {
      confirmations: (Array.isArray(d?.confirmations) ? d.confirmations : []).filter((c: unknown) => typeof c === "string" && /^[a-z_]{1,30}$/.test(c)),
      blockers: Array.isArray(d?.blockers) ? d.blockers : [],
      username: typeof d?.username === "string" ? d.username.slice(0, 100) : "",
    }
  },

  deleteAccount: (confirmations: string[], username: string) =>
    call("POST", "/api/desktop/v1/account/delete", { body: { confirmations: Object.fromEntries(confirmations.map((c) => [c, true])), username: username.trim().slice(0, 100) } }),

  /** Someone's public profile (only what their privacy settings allow). */
  user: (id: string): Promise<UserProfile> => {
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) return Promise.reject(new ApiError(404, { error: "not_found" }))
    return cached(cacheKeys.user(id), { fresh: 5 * MINUTE, keep: DAY, persist: true }, async () => {
      const d = await call("GET", `/api/desktop/v1/user/${encodeURIComponent(id)}`)
      const u = d?.user ?? {}
      if (typeof u.name !== "string") throw new ApiError(404, { error: "not_found" })
      return {
        id,
        name: u.name.slice(0, 100),
        avatar: imageUrl(u.avatar),
        isPremium: u.isPremium === true,
        public: d.public === true,
        playlists: playlistList(d.playlists, 30),
        topArtists: artistList(d.topArtists, 12),
        topTracks: normalizeTracks(d.topTracks).slice(0, 12),
        recent: normalizeTracks(d.recent).slice(0, 12),
      }
    })
  },

  // ── Your recap, Summaries, Invite friends ──

  /** The listener's own numbers over 30 days or 12 months, live (the server keeps them 6 hours). */
  recap: (window: RecapWindow): Promise<RecapData<Track>> =>
    cached(cacheKeys.recap(window), { fresh: HOUR, keep: 7 * DAY, persist: true }, async () => {
      const d = await call("GET", "/api/desktop/v1/summary", { query: { window: String(window), tz: String(tzOffsetMinutes()) } })
      const recap = parseRecap(d, normalizeTrack, imageUrl)
      if (!recap) throw new ApiError(500, { error: "bad_response" })
      return recap
    }),

  /** The listener's stored Summaries (the website's, with an AI recap and a share link) and how many more can be made. */
  summaries: (): Promise<SummaryList> =>
    cached(cacheKeys.summaries(), { fresh: MINUTE, keep: 7 * DAY, persist: true }, async () => parseSummaryList(await call("GET", "/api/desktop/v1/summary/list"), imageUrl)),

  /**
   * Makes a Summary (up to half a minute: the AI writes its text). Answers
   * the new one, or throws an ApiError whose `error` says why not
   * (limit_reached, insufficient_listening, no_data). The list is read again
   * either way: a request that timed out may still have made one.
   */
  async createSummary(isPublic: boolean): Promise<{ summary: SummaryItem | null; usage: SummaryUsage }> {
    try {
      const d = await call("POST", "/api/desktop/v1/summary", { body: { isPublic, locale: langStore.get() } })
      return { summary: parseSummaryItem(d?.summary, imageUrl), usage: parseUsage(d?.usage) }
    } finally {
      markStale("summaries:")
    }
  },

  /** Public or private (private only with Premium: the server answers 403 premium_required otherwise). */
  setSummaryPublic: (shareId: string, isPublic: boolean) =>
    call("PATCH", `/api/desktop/v1/summary/${encodeURIComponent(shareId)}`, { body: { isPublic } }).finally(() => markStale("summaries:")),

  /** Deletes one of the listener's Summaries: its link stops working. */
  deleteSummary: (shareId: string) => call("DELETE", `/api/desktop/v1/summary/${encodeURIComponent(shareId)}`).finally(() => markStale("summaries:")),

  /** The listener's invite link and how many friends joined through it. */
  referral: (): Promise<ReferralInfo> =>
    cached(cacheKeys.referral(), { fresh: 10 * MINUTE, keep: 30 * DAY, persist: true }, async () => {
      const info = parseReferral(await call("GET", "/api/desktop/v1/referral"))
      if (!info) throw new ApiError(500, { error: "bad_response" })
      return info
    }),

  /**
   * What plays now, for the live card on the listener's web profile (as the
   * bot's and the web player's show there). Streamed songs only, never the
   * listener's own files; `null` takes it off. Kept on the server for a
   * couple of minutes after the last word.
   */
  nowPlaying: (song: { videoId: string; title: string; artist: string | null; duration: number; position: number } | null) =>
    call("POST", "/api/desktop/v1/now-playing", {
      body: song
        ? { playing: true, videoId: song.videoId, title: song.title, artist: song.artist ?? "", duration: Math.round(song.duration), position: Math.round(song.position) }
        : { playing: false },
    }),

  /** The listener's own mixes, made once a day on the server. Kept 6 hours, shown from the saved copy for 2 days. */
  mixes: (): Promise<Mix[]> => {
    const locale = langStore.get()
    // Made once a day on the server (and cached there); asked again hourly so a
    // new day's mixes show up soon after midnight. A failure is never saved.
    return cached(cacheKeys.mixes(), { fresh: HOUR, keep: 2 * DAY, persist: true }, async () => {
      const res = await send("GET", "/api/desktop/v1/mixes", { query: { locale } })
      if (res.status < 200 || res.status >= 300) throw new ApiError(res.status, res.data)
      return (Array.isArray(res.data?.mixes) ? res.data.mixes : []).map(parseMix).filter(Boolean).slice(0, 16) as Mix[]
    })
  },

  async mix(id: string): Promise<Mix> {
    const saved = (await api.mixes().catch(() => [] as Mix[])).find((m) => m.id === id)
    if (saved) return saved
    if (!ID.test(id)) throw new ApiError(404, { error: "not_found" })
    return cached(`mix:${id}`, { fresh: 6 * HOUR, keep: 2 * DAY, persist: true }, async () => {
      const d = await call("GET", `/api/desktop/v1/mixes/${encodeURIComponent(id)}`, { query: { locale: langStore.get() } })
      const mix = parseMix(d?.mix)
      if (!mix) throw new ApiError(404, { error: "not_found" })
      return mix
    })
  },

  // ── Followed artists and their new releases ──

  /** Whether the listener follows this artist (a catalogue id). Kept 5 minutes. */
  followState: (artistId: string): Promise<FollowState> => {
    if (!FOLLOWABLE_ID.test(artistId)) return Promise.reject(new ApiError(404, { error: "not_found" }))
    return cached(cacheKeys.followState(artistId), FOLLOW_STATE, async () => followState(await call("GET", `/api/desktop/v1/artist/${artistId}/follow`)))
  },

  /**
   * Follows (or unfollows) an artist. 403 follow_limit past the server's
   * limit. The saved state becomes the answer, and the lists that show
   * follows are asked again.
   */
  async setFollow(artistId: string, on: boolean): Promise<FollowState> {
    if (!FOLLOWABLE_ID.test(artistId)) throw new ApiError(404, { error: "not_found" })
    try {
      const state = followState(await call(on ? "PUT" : "DELETE", `/api/desktop/v1/artist/${artistId}/follow`))
      // Saved as is: the next look at this artist needs no request.
      invalidate(cacheKeys.followState(artistId))
      void cached(cacheKeys.followState(artistId), FOLLOW_STATE, async () => state)
      return state
    } finally {
      markStale(cacheKeys.follows())
      markStale(cacheKeys.releases())
    }
  },

  /** The artists the listener follows, the latest followed first. */
  follows: (): Promise<FollowedArtist[]> =>
    cached(cacheKeys.follows(), { fresh: MINUTE, keep: 7 * DAY, persist: true }, async () => {
      const d = await call("GET", "/api/desktop/v1/follows")
      const out: FollowedArtist[] = []
      for (const raw of Array.isArray(d?.items) ? d.items : []) {
        const a = artistSummary(raw)
        const at = isoTime(raw?.followedAt)
        if (a && FOLLOWABLE_ID.test(a.id) && at) out.push({ ...a, followedAt: at })
      }
      return out.slice(0, 500)
    }),

  /** "New from artists you follow": the last 30 days, newest first. Kept 15 minutes (the server keeps it 30). */
  releases: (): Promise<Release[]> =>
    cached(cacheKeys.releases(), { fresh: 15 * MINUTE, keep: 7 * DAY, persist: true }, async () => parseReleases((await call("GET", "/api/desktop/v1/releases"))?.items, imageUrl)),

  /**
   * The same list, each release saying whether it is new since `since` (the
   * `newSince` of the last look), for the notification. Never cached.
   */
  async releasesSince(since: string | null): Promise<{ items: Release[]; newSince: string | null }> {
    const d = await call("GET", "/api/desktop/v1/releases", since ? { query: { since } } : {})
    return { items: parseReleases(d?.items, imageUrl), newSince: isoTime(d?.newSince) }
  },

  /** A release with its songs. Kept 6 hours, shown from the saved copy for a week. */
  release: (id: string): Promise<ReleaseDetail> => {
    if (!RELEASE_ID.test(id)) return Promise.reject(new ApiError(404, { error: "not_found" }))
    return cached(cacheKeys.release(id), { fresh: 6 * HOUR, keep: 7 * DAY, persist: true }, async () => {
      const d = await call("GET", `/api/desktop/v1/releases/${id}/tracks`)
      const album = parseRelease(d?.album, imageUrl)
      if (!album) throw new ApiError(404, { error: "not_found" })
      // Songs without a cover of their own show the release's.
      const tracks = normalizeTracks(d?.tracks).slice(0, 100).map((t) => (t.artwork ? t : { ...t, artwork: album.artwork }))
      return { ...album, tracks }
    })
  },

  /** A catalogue song without a YouTube id yet → the upload to play. Remembered for a month. */
  resolve: (t: Track): Promise<string | null> =>
    cached(resolveKey(t), { fresh: 30 * DAY, keep: 30 * DAY, persist: true }, async () => {
      const data = await call("POST", "/api/web-player/resolve", {
        body: { trackId: t.trackId, title: t.title, artist: t.artist || "", duration: t.duration },
      })
      // Only a YouTube video id is playable; anything else counts as "not found".
      const id = typeof data?.videoId === "string" && isVideoId(data.videoId) ? data.videoId : null
      // A miss is not remembered: throwing keeps it out of the cache.
      if (!id) throw new ApiError(404, { error: "not_found" })
      return id
    }).catch((e) => {
      if (e instanceof ApiError && e.status === 404) return null
      throw e
    }),

  /**
   * Every liked song, newest first, saved on the device. The server gives
   * them a page at a time; the pages are asked for one after another, and
   * `likedProgress` shows what has come so far (the first page at once).
   */
  liked: (): Promise<Track[]> => cached("liked", { fresh: MINUTE, keep: 7 * DAY, persist: true, restarts: true }, loadAllLiked),

  myPlaylists: (): Promise<PlaylistSummary[]> =>
    cached("playlists", { fresh: MINUTE, keep: 7 * DAY, persist: true }, async () => {
      const data = await call("GET", "/api/playlists", { query: { lite: "true" } })
      return (Array.isArray(data?.playlists) ? data.playlists : []).map(playlistSummary).filter(Boolean) as PlaylistSummary[]
    }),

  playlist: (id: string): Promise<PlaylistDetail> =>
    cached(`playlist:${id}`, { fresh: 2 * MINUTE, keep: 7 * DAY, persist: true }, () => loadPlaylist(id)),

  // One of the listener's own files never goes to the server (local.rs): only streamed songs.
  addToPlaylist: (playlistId: string, t: Track) =>
    t.localId
      ? Promise.reject(new ApiError(400, { error: "local_file" }))
      : call("POST", `/api/playlists/${encodeURIComponent(playlistId)}/tracks`, {
      body: {
        title: t.title,
        artist: t.artist,
        url: t.videoId ? `https://www.youtube.com/watch?v=${t.videoId}` : undefined,
        // Without an upload id the server finds one from the words.
        query: t.videoId ? undefined : [t.artist, t.title].filter(Boolean).join(" "),
        duration: t.duration,
        thumbnail: t.artwork,
        platform: "youtube",
      },
    }).finally(() => {
      markStale("playlists")
      markStale(`playlist:${playlistId}`)
    }),

  /**
   * "Import playlist" (src/lib/import/run.ts): the same request as
   * addToPlaylist, for one song of many, without marking the lists stale each
   * time: every stale mark reloads the sidebar's playlists, which for an
   * import of hundreds of songs would double the requests to the server. The
   * import calls `playlistsChanged` once when it is done.
   */
  addToPlaylistQuietly: (playlistId: string, t: Track) =>
    call("POST", `/api/playlists/${encodeURIComponent(playlistId)}/tracks`, {
      body: {
        title: t.title,
        artist: t.artist,
        url: t.videoId ? `https://www.youtube.com/watch?v=${t.videoId}` : undefined,
        query: t.videoId ? undefined : [t.artist, t.title].filter(Boolean).join(" "),
        duration: t.duration,
        thumbnail: t.artwork,
        platform: "youtube",
      },
    }),

  /** After addToPlaylistQuietly: the lists (and that playlist) are read again once. */
  playlistsChanged(playlistId: string) {
    markStale("playlists")
    markStale(`playlist:${playlistId}`)
  },

  /** A new playlist of the listener's; returns its summary. 403 "limit" when the plan allows no more. */
  async createPlaylist(name: string, isPublic = false, description = ""): Promise<PlaylistSummary> {
    try {
      const data = await call("POST", "/api/playlists", { body: { name: cleanName(name), isPublic, description: description.trim().slice(0, 300) } })
      const p = data?.playlist ?? {}
      const summary = playlistSummary({ ...p, id: p.id ?? p._id })
      if (!summary) throw new ApiError(500, { error: "bad_response" })
      return summary
    } finally {
      markStale("playlists")
    }
  },

  updatePlaylist: (id: string, patch: { name?: string; description?: string; isPublic?: boolean }) =>
    call("PATCH", `/api/playlists/${encodeURIComponent(id)}`, {
      body: {
        ...(patch.name !== undefined ? { name: cleanName(patch.name) } : {}),
        ...(patch.description !== undefined ? { description: patch.description.trim().slice(0, 300) } : {}),
        ...(patch.isPublic !== undefined ? { isPublic: patch.isPublic } : {}),
      },
    }).finally(() => {
      markStale("playlists")
      markStale(`playlist:${id}`)
    }),

  deletePlaylist: (id: string) =>
    call("DELETE", `/api/playlists/${encodeURIComponent(id)}`).finally(() => {
      markStale("playlists")
      markStale(`playlist:${id}`)
    }),

  /** The songs of a playlist as the server has them now, past the saved answer. */
  playlistNow: (id: string): Promise<Track[]> => loadPlaylist(id).then((p) => p.tracks),

  /** `expect`: the video id of the song that should be at `index`; with another one there the server deletes nothing (409 TRACK_MOVED). */
  removeFromPlaylist: (id: string, index: number, expect: string | null) =>
    call("DELETE", `/api/playlists/${encodeURIComponent(id)}/tracks`, { body: { trackIndex: index, expect: expect ?? undefined } }).finally(() => {
      markStale("playlists")
      markStale(`playlist:${id}`)
    }),

  movePlaylistTrack: (id: string, from: number, to: number) =>
    call("PATCH", `/api/playlists/${encodeURIComponent(id)}/tracks`, { body: { from, to } }).finally(() => markStale(`playlist:${id}`)),

  /**
   * "like", "unlike" (the like taken back: no signal either way) or "dislike"
   * ("not for me": kept out of mixes and radio).
   */
  feedback: (videoId: string, kind: "like" | "unlike" | "dislike", listen = 0) =>
    call("POST", "/api/web-player/feedback", { body: { videoId, kind, listen } }).finally(() => markStale("liked")),

  /** Lyrics rarely change: kept for 30 days (a song without lyrics is asked again after a day). */
  lyrics: (t: Track): Promise<Lyrics | null> => {
    const key = lyricsKey(t)
    if (peek(key) === null && ageOf(key) > DAY) invalidate(key)
    return cached(key, { fresh: 30 * DAY, keep: 30 * DAY, persist: true }, () => loadLyrics(t))
  },

  /** One catalogue song by its id (a beatra://song link); null when there is none. */
  song: async (trackId: string): Promise<Track | null> => {
    if (!/^[a-f0-9]{20,24}$/i.test(trackId)) return null
    try {
      const d = await call("GET", `/api/desktop/v1/song/${trackId.toLowerCase()}`)
      return normalizeTrack(d?.track)
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null
      throw e
    }
  },

  /** A song's lyrics only if they were looked up before (no request: the mini player's line). */
  cachedLyrics: (t: Track): Lyrics | null | undefined => peek<Lyrics | null>(lyricsKey(t), 30 * DAY),

  // Plays (/api/web-player/track-played) go out from Rust (src-tauri/src/plays.rs),
  // which keeps them on disk until the server has them: see reportListen in player.ts.
}

export { normalizeTrack }

async function loadArtistPage(id: string, name?: string): Promise<ArtistDetail> {
  const same = (a: string, b: string) => lower(a).trim() === lower(b).trim()
  let realId = id
  if (!realId && name) {
    const r = await api.searchAll(name).catch(() => null)
    const hit = r?.top?.type === "artist" && same(r.top.artist.name, name) ? r.top.artist : r?.artists.find((a) => same(a.name, name))
    if (hit?.id) realId = hit.id
  }
  if (realId) {
    try {
      return await api.artist(realId)
    } catch (e) {
      // A real "no such artist" with no name to fall back on: say so.
      if (!(e instanceof ApiError && e.status === 404) || !name) throw e
    }
  }
  if (!name) throw new ApiError(404, { error: "not_found" })
  const r = await api.searchAll(name)
  const songs = r.songs.filter((t) => lower(t.artist || "").includes(lower(name)))
  if (!songs.length) throw new ApiError(404, { error: "not_found" })
  const image = r.top?.type === "artist" && same(r.top.artist.name, name) ? r.top.artist.image : (r.artists.find((a) => same(a.name, name))?.image ?? null)
  return { id: realId, name, image, bio: null, listeners: null, topSongs: songs.slice(0, 10), songs: songs.slice(10), similar: r.artists.filter((a) => !same(a.name, name)).slice(0, 12), playlists: r.playlists.slice(0, 8) }
}
