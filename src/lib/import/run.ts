import { api, ApiError, isPlaylistLimit } from "../api"
import type { PlaylistSummary, Track } from "../types"
import { readLink as readServiceLink, readPlaylist as readYouTubePlaylist, searchMusic, YtError, type LinkList, type YouTubePlaylist } from "./client"
import { classify, matchKey, searchQuery } from "./match"
import { runPool, sleep } from "./pool"
import type { Candidate, MatchResult, SourceTrack } from "./types"

/**
 * The import's work: finding each song on YouTube (a few at a time, with a
 * rest in between, so YouTube is never flooded) and adding the chosen ones to
 * a playlist, one after another as the server takes them.
 */

/** Songs searched at once, and the rest after each (ms). */
const CONCURRENCY = 3
const PAUSE_MS = 250

/**
 * The design preview (npm run dev, #preview) has no YouTube: sample answers
 * instead. Every use is written `import.meta.env.DEV && preview()`, so a
 * release build drops the samples altogether.
 */
const preview = () => "preview" in document.documentElement.dataset

/** Matches found this session: a song met again (another import, a retry) is not searched twice. */
const matches = new Map<string, MatchResult>()

const thumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`

/** The best YouTube upload for one song, and the others worth offering. */
export async function matchTrack(src: SourceTrack, signal?: AbortSignal): Promise<MatchResult> {
  if (src.videoId) {
    return { status: "matched", score: 1, candidates: [{ videoId: src.videoId, title: src.title, artist: src.artist, duration: src.duration, thumbnail: src.artwork ?? thumb(src.videoId) }] }
  }
  const key = matchKey(src)
  const known = matches.get(key)
  if (known) return known
  if (import.meta.env.DEV && preview()) return previewMatch(src)
  const query = searchQuery(src)
  const songs = await searchMusic(query, "songs", signal)
  let result = classify(src, songs)
  // Not one of the labels' own uploads: the videos may have it (live sets, rarities, uploads by the artist).
  if (result.status !== "matched") result = classify(src, [...songs, ...(await searchMusic(query, "videos", signal))])
  matches.set(key, result)
  return result
}

export interface MatchProgress {
  index: number
  result: MatchResult | null
  /** The search failed (no network, YouTube refused): the row can be tried again. */
  failed: boolean
}

/**
 * Every song matched, CONCURRENCY at a time. `onResult` hears each one as it
 * comes. Stops starting new searches once `signal` is aborted.
 */
export async function matchAll(tracks: SourceTrack[], onResult: (p: MatchProgress) => void, signal: AbortSignal): Promise<{ failed: number }> {
  let failed = 0
  await runPool(
    tracks.length,
    async (i) => {
      try {
        onResult({ index: i, result: await matchTrack(tracks[i], signal), failed: false })
      } catch (e) {
        if (e instanceof YtError && e.code === "aborted") return
        failed++
        onResult({ index: i, result: null, failed: true })
      }
    },
    { concurrency: CONCURRENCY, pauseMs: tracks.every((t) => t.videoId) ? 0 : PAUSE_MS, signal },
  )
  return { failed }
}

/** A YouTube playlist's songs (see client.ts). */
export async function readPlaylist(listId: string, opts: { signal?: AbortSignal; onProgress?: (count: number) => void }): Promise<YouTubePlaylist> {
  if (import.meta.env.DEV && preview()) {
    for (let n = 25; n <= 75; n += 25) {
      await sleep(350)
      opts.onProgress?.(n)
    }
    return { title: "Summer mix", unavailable: 2, truncated: false, items: PREVIEW.slice(0, 12).map((p, i) => ({ videoId: `prevw${String(i).padStart(6, "0")}`, title: p[1], artist: p[0], duration: p[2] })) }
  }
  return readYouTubePlaylist(listId, opts)
}

/** A Spotify, Deezer or Apple Music playlist or album, from its link (see client.ts). */
export async function readLink(url: string): Promise<LinkList> {
  if (import.meta.env.DEV && preview()) {
    await sleep(700)
    return { service: "spotify", name: "Road trip", dropped: 0, capped: 100, tracks: PREVIEW.slice(0, 12).map((p) => ({ title: p[1], artist: p[0], duration: p[2] })) }
  }
  return readServiceLink(url)
}

/** The song as it goes into a Beatra playlist: the source's names (cleaner than a video's), YouTube's upload. */
export function trackFor(src: SourceTrack, pick: Candidate, fromYouTube: boolean): Track {
  return {
    videoId: pick.videoId,
    trackId: null,
    songId: null,
    title: (fromYouTube ? pick.title : src.title) || pick.title,
    artist: (fromYouTube ? pick.artist : src.artist) || pick.artist || null,
    duration: pick.duration || src.duration,
    artwork: pick.thumbnail ?? thumb(pick.videoId),
  }
}

export interface SaveResult {
  added: number
  /** Already in the playlist (the server said so). */
  already: number
  /** Could not be added. */
  failed: number
  /** Why it ended before the last song, if it did. */
  stopped: "user" | "limit" | "error" | null
}

/**
 * Adds the songs to a playlist one after another (the server takes one per
 * request). A song that fails is tried once more; three failures in a row,
 * the plan's limit or `signal` stop it, and what was added stays.
 */
export async function addAll(playlistId: string, tracks: Track[], onProgress: (done: number) => void, signal: AbortSignal): Promise<SaveResult> {
  try {
    return await addEach(playlistId, tracks, onProgress, signal)
  } finally {
    // The sidebar and the playlist's page are read again once, not after every song.
    if (!(import.meta.env.DEV && preview())) api.playlistsChanged(playlistId)
  }
}

async function addEach(playlistId: string, tracks: Track[], onProgress: (done: number) => void, signal: AbortSignal): Promise<SaveResult> {
  const result: SaveResult = { added: 0, already: 0, failed: 0, stopped: null }
  let inARow = 0
  for (let i = 0; i < tracks.length; i++) {
    if (signal.aborted) {
      result.stopped = "user"
      break
    }
    let outcome: "added" | "already" | "limit" | "failed" = "failed"
    for (let attempt = 0; attempt < 2 && outcome === "failed"; attempt++) {
      if (attempt) await sleep(1500)
      try {
        if (import.meta.env.DEV && preview()) await sleep(60)
        else await api.addToPlaylistQuietly(playlistId, tracks[i])
        outcome = "added"
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) outcome = "already"
        else if (isPlaylistLimit(e)) outcome = "limit"
      }
    }
    if (outcome === "limit") {
      result.stopped = "limit"
      break
    }
    if (outcome === "failed") {
      result.failed++
      if (++inARow >= 3) {
        result.stopped = "error"
        break
      }
    } else {
      inARow = 0
      result[outcome]++
    }
    onProgress(i + 1)
  }
  return result
}

/** A new private (or public) playlist for the import. */
export function createPlaylist(name: string, isPublic: boolean): Promise<PlaylistSummary> {
  if (import.meta.env.DEV && preview()) return sleep(300).then(() => ({ id: "p0", name, image: null, trackCount: 0, owner: null }))
  return api.createPlaylist(name, isPublic)
}

// ── The design preview's sample songs ────────────────────────────────────────

const PREVIEW: [string, string, number][] = [
  ["Lumen", "Midnight Drive", 214],
  ["The Harbors", "Glass Houses", 187],
  ["Nova Reyes", "Afterglow", 241],
  ["Aria Vale", "Northern Lights", 199],
  ["Kites", "Paper Planes", 176],
  ["Marlow", "Slow Motion", 263],
  ["June & The Tide", "Golden Hour", 228],
  ["Oslo", "Echoes", 205],
  ["Wren", "Satellite", 192],
  ["Cass Avery", "Blue Velvet", 236],
  ["Pilot Season", "Open Roads", 219],
  ["Holloway", "Static", 181],
]

async function previewMatch(src: SourceTrack): Promise<MatchResult> {
  await sleep(120 + Math.random() * 200)
  const n = [...src.title].reduce((a, c) => a + c.charCodeAt(0), 0)
  const id = (k: number) => `prevw${String((n + k) % 1000000).padStart(6, "0")}`
  const exact: Candidate = { videoId: id(0), title: src.title, artist: src.artist || "Lumen", duration: src.duration || 200, videoType: "ATV" }
  if (n % 7 === 3) return { status: "notfound", score: 0.2, candidates: [] }
  if (n % 4 === 1)
    return {
      status: "uncertain",
      score: 0.66,
      candidates: [
        { ...exact, videoId: id(1), title: `${src.title} (Live)`, duration: exact.duration + 31, videoType: "OMV" },
        { ...exact, videoId: id(2), artist: "Cover Band", videoType: "UGC" },
        { ...exact, videoId: id(3), title: `${src.title} (Acoustic)` },
      ],
    }
  return { status: "matched", score: 0.95, candidates: [exact] }
}
