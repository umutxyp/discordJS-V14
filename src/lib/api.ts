import { ipc } from "./ipc"
import { adRequired } from "../player/ads"
import { imageUrl, normalizeTrack, normalizeTracks } from "./format"
import type { HomeData, Lyrics, PlaylistDetail, PlaylistSummary, Track, User } from "./types"
import { langStore } from "./i18n"
import { ageOf, cached, invalidate, peek, DAY, MINUTE } from "./cache"

/** A non-2xx answer from Beatra, with what the server said. */
export class ApiError extends Error {
  constructor(public status: number, public data: any) {
    super(typeof data?.error === "string" ? data.error : `http_${status}`)
  }
  get voteRequired() {
    return this.status === 403 && this.data?.voteRequired === true
  }
}

async function call<T = any>(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, opts: { query?: Record<string, string>; body?: unknown } = {}): Promise<T> {
  let res = await ipc.api<T>(method, path, opts)
  // Ads were missed: the server wants one heard first. Play it, then ask once more.
  if (res.status === 402 && (res.data as any)?.error === "ad_required") {
    await adRequired()
    res = await ipc.api<T>(method, path, opts)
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

const homeKey = (locale: string) => `home:${locale}`
const lyricsKey = (t: Track) => `lyrics:${t.videoId || `${(t.artist || "").toLowerCase()}|${t.title.toLowerCase()}`}`
const resolveKey = (t: Track) => `resolve:${t.trackId || `${(t.artist || "").toLowerCase()}|${t.title.toLowerCase()}|${t.duration}`}`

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
  home: () => homeKey(langStore.get()),
  liked: () => "liked",
  playlists: () => "playlists",
  playlist: (id: string) => `playlist:${id}`,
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
    const key = q.trim().toLocaleLowerCase()
    return cached(`search:${key}`, { fresh: 10 * MINUTE, keep: 10 * MINUTE }, () => loadSearch(q))
  },

  /** A catalogue song without a YouTube id yet → the upload to play. Remembered for a month. */
  resolve: (t: Track): Promise<string | null> =>
    cached(resolveKey(t), { fresh: 30 * DAY, keep: 30 * DAY, persist: true }, async () => {
      const data = await call("POST", "/api/web-player/resolve", {
        body: { trackId: t.trackId, title: t.title, artist: t.artist || "", duration: t.duration },
      })
      const id = typeof data?.videoId === "string" ? data.videoId : null
      // A miss is not remembered: throwing keeps it out of the cache.
      if (!id) throw new ApiError(404, { error: "not_found" })
      return id
    }).catch((e) => {
      if (e instanceof ApiError && e.status === 404) return null
      throw e
    }),

  liked: (): Promise<Track[]> =>
    cached("liked", { fresh: MINUTE, keep: 7 * DAY, persist: true }, async () => {
      const data = await call("GET", "/api/library/liked", { query: { limit: "100" } })
      return normalizeTracks(data?.items)
    }),

  myPlaylists: (): Promise<PlaylistSummary[]> =>
    cached("playlists", { fresh: MINUTE, keep: 7 * DAY, persist: true }, async () => {
      const data = await call("GET", "/api/playlists", { query: { lite: "true" } })
      return (Array.isArray(data?.playlists) ? data.playlists : []).map(playlistSummary).filter(Boolean) as PlaylistSummary[]
    }),

  playlist: (id: string): Promise<PlaylistDetail> =>
    cached(`playlist:${id}`, { fresh: 2 * MINUTE, keep: 7 * DAY, persist: true }, () => loadPlaylist(id)),

  addToPlaylist: (playlistId: string, t: Track) =>
    call("POST", `/api/playlists/${encodeURIComponent(playlistId)}/tracks`, {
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
      invalidate("playlists")
      invalidate(`playlist:${playlistId}`)
    }),

  feedback: (videoId: string, kind: "like" | "dislike", listen = 0) =>
    call("POST", "/api/web-player/feedback", { body: { videoId, kind, listen } }).finally(() => invalidate("liked")),

  /** Lyrics rarely change: kept for 30 days (a song without lyrics is asked again after a day). */
  lyrics: (t: Track): Promise<Lyrics | null> => {
    const key = lyricsKey(t)
    if (peek(key) === null && ageOf(key) > DAY) invalidate(key)
    return cached(key, { fresh: 30 * DAY, keep: 30 * DAY, persist: true }, () => loadLyrics(t))
  },

  /** One play, reported when it ends (single-shot client). */
  trackPlayed: (t: Track, listenSec: number, skipped: boolean, position: number, sessionId: string) =>
    call("POST", "/api/web-player/track-played", {
      body: {
        videoId: t.videoId,
        title: t.title,
        artist: t.artist || "",
        duration: t.duration,
        listenDuration: Math.round(listenSec),
        totalListen: Math.round(listenSec),
        isIncremental: false,
        skipped,
        skipPosition: Math.round(position),
        sessionId,
      },
    }),
}

export { normalizeTrack }
