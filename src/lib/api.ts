import { ipc } from "./ipc"
import { imageUrl, normalizeTrack, normalizeTracks } from "./format"
import type { HomeData, Lyrics, PlaylistDetail, PlaylistSummary, Track, User } from "./types"
import { langStore } from "./i18n"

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
  const res = await ipc.api<T>(method, path, opts)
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

export const api = {
  me: () => call<User>("GET", "/api/desktop/v1/me").then((u) => ({ ...u, avatar: imageUrl(u.avatar) })),

  async home(): Promise<HomeData> {
    const data = await call("GET", "/api/desktop/v1/home", { query: { locale: langStore.get() } })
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
  },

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

  /** Catalogue songs (fast, clean metadata) and the bot's wider search, side by side. */
  async search(q: string): Promise<{ songs: Track[]; more: Track[]; vibe: string | null }> {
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
  },

  /** A catalogue song without a YouTube id yet → the upload to play. */
  async resolve(t: Track): Promise<string | null> {
    const data = await call("POST", "/api/web-player/resolve", {
      body: { trackId: t.trackId, title: t.title, artist: t.artist || "", duration: t.duration },
    })
    return typeof data?.videoId === "string" ? data.videoId : null
  },

  async liked(): Promise<Track[]> {
    const data = await call("GET", "/api/library/liked", { query: { limit: "100" } })
    return normalizeTracks(data?.items)
  },

  async myPlaylists(): Promise<PlaylistSummary[]> {
    const data = await call("GET", "/api/playlists", { query: { lite: "true" } })
    return (Array.isArray(data?.playlists) ? data.playlists : []).map(playlistSummary).filter(Boolean) as PlaylistSummary[]
  },

  async playlist(id: string): Promise<PlaylistDetail> {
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
  },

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
    }),

  feedback: (videoId: string, kind: "like" | "dislike", listen = 0) =>
    call("POST", "/api/web-player/feedback", { body: { videoId, kind, listen } }),

  async lyrics(t: Track): Promise<Lyrics | null> {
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
