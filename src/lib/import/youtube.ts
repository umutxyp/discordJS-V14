/**
 * YouTube Music's answers (its InnerTube API: search, and a playlist's pages)
 * read into plain candidates. No imports (types only), so the reading is
 * tested on its own (tests/import-youtube.test.ts); the requests themselves
 * are in client.ts.
 *
 * The answers are deep and change shape now and then, so rather than follow
 * one exact path this looks for the list rows wherever they are
 * (musicResponsiveListItemRenderer: a song in a search or a playlist) and
 * reads each with care: a row it cannot read is left out, never guessed.
 */

import type { Candidate } from "./types"

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/
/** Playlist ids: PL…, OLAK5uy_… (albums), RD… (mixes) and the like. */
const LIST_ID = /^[A-Za-z0-9_-]{2,64}$/
const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"])
/** Pictures are kept only from YouTube's own image hosts. */
const IMAGE_HOST = /^(?:i\d{0,2}\.ytimg\.com|(?:lh|yt)\d{1,2}\.googleusercontent\.com|yt\d{1,2}\.ggpht\.com)$/

/**
 * The playlist a link points at: /playlist?list=…, a /watch?v=…&list=… (the
 * song's own playlist), on YouTube or YouTube Music. Null for anything else.
 */
export function playlistIdFromUrl(input: string): string | null {
  const text = input.trim()
  if (!text || text.length > 1000 || /\s/.test(text)) return null
  const withScheme = /^https?:\/\//i.test(text) ? text : /^(?:(?:www\.|m\.|music\.)?youtube\.com)\//i.test(text) ? `https://${text}` : null
  if (!withScheme) return null
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return null
  }
  if (url.username || url.password || url.port || !HOSTS.has(url.hostname.toLowerCase())) return null
  // music.youtube.com/browse/VLPL… is a playlist's page too.
  const browse = /^\/browse\/VL([A-Za-z0-9_-]{2,64})$/.exec(url.pathname)
  if (browse) return browse[1]
  if (url.pathname !== "/playlist" && url.pathname !== "/watch") return null
  const list = url.searchParams.get("list")
  return list && LIST_ID.test(list) ? list : null
}

/** Lists only an account can see (Liked videos, Watch later): never readable here. */
export function isPrivateList(id: string): boolean {
  return id === "LL" || id === "WL" || id === "LM"
}

/** Every object under `key` anywhere in the answer, outermost first (bounded). */
export function findAll(root: unknown, key: string, limit = 2000): any[] {
  const out: any[] = []
  const stack: unknown[] = [root]
  let visited = 0
  while (stack.length && out.length < limit && visited < 500000) {
    const node = stack.pop()
    visited++
    if (!node || typeof node !== "object") continue
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) stack.push(node[i])
      continue
    }
    const o = node as Record<string, unknown>
    if (o[key] && typeof o[key] === "object") {
      out.push(o[key])
      continue
    }
    const keys = Object.keys(o)
    for (let i = keys.length - 1; i >= 0; i--) stack.push(o[keys[i]])
  }
  return out
}

const runsText = (runs: unknown): string =>
  Array.isArray(runs) ? runs.map((r) => (typeof r?.text === "string" ? r.text : "")).join("").replace(/\s+/g, " ").trim().slice(0, 300) : ""

/** "3:22", "1:02:03" → seconds. */
function clock(text: string): number {
  const m = /^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})$/.exec(text.trim())
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0
}

function thumbnail(r: any): string | null {
  const list = r?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails
  if (!Array.isArray(list) || !list.length) return null
  const url = list[list.length - 1]?.url
  if (typeof url !== "string") return null
  try {
    const u = new URL(url)
    if (u.protocol !== "https:" || u.port || u.username || !IMAGE_HOST.test(u.hostname)) return null
    // YouTube Music's covers come at the size asked for in the address.
    return u.href.replace(/=w\d+-h\d+(-[a-z0-9-]*)?$/i, "=w544-h544$1")
  } catch {
    return null
  }
}

/** One row of a search or a playlist; null when it is not a playable song. */
export function readItem(r: any): Candidate | null {
  if (!r || typeof r !== "object") return null
  const columns: any[] = Array.isArray(r.flexColumns) ? r.flexColumns.map((c: any) => c?.musicResponsiveListItemFlexColumnRenderer?.text?.runs ?? []) : []
  const firstRuns = columns[0] ?? []
  const endpoint = (Array.isArray(firstRuns) ? firstRuns : []).find((x: any) => x?.navigationEndpoint?.watchEndpoint)?.navigationEndpoint?.watchEndpoint
  const play = r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint
  const videoId = [r.playlistItemData?.videoId, endpoint?.videoId, play?.videoId].find((v) => typeof v === "string" && VIDEO_ID.test(v))
  const title = runsText(firstRuns)
  if (!videoId || !title) return null

  // The second column: "Artists • Album • 3:22" (a song), "Artist • 1.2M views • 3:59"
  // (a video); in a playlist, the artists alone, with the album in the third.
  const segments: { text: string; page?: string }[][] = [[]]
  for (const run of Array.isArray(columns[1]) ? columns[1] : []) {
    const text = typeof run?.text === "string" ? run.text : ""
    if (text.trim() === "•") {
      segments.push([])
      continue
    }
    segments[segments.length - 1].push({ text, page: run?.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType })
  }
  const segText = segments.map((s) => s.map((x) => x.text).join("").trim()).filter(Boolean)
  // Unfiltered searches start with the kind ("Song", "Video"); the request asks in English.
  if (segText.length > 1 && /^(song|video|episode|podcast)$/i.test(segText[0])) segText.shift()
  const artistSeg = segments.find((s) => s.some((x) => x.page === "MUSIC_PAGE_TYPE_ARTIST" || x.page === "MUSIC_PAGE_TYPE_USER_CHANNEL"))
  const artist = (artistSeg ? artistSeg.map((x) => x.text).join("").trim() : segText[0] ?? "").slice(0, 200)
  const albumRun = segments.flat().find((x) => x.page === "MUSIC_PAGE_TYPE_ALBUM")
  const album = albumRun?.text.trim() || runsText(columns[2]) || undefined

  let duration = 0
  for (const s of segText) duration = duration || clock(s)
  if (!duration && Array.isArray(r.fixedColumns)) {
    for (const c of r.fixedColumns) duration = duration || clock(runsText(c?.musicResponsiveListItemFixedColumnRenderer?.text?.runs))
  }
  const type = (endpoint ?? play)?.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType
  const videoType = typeof type === "string" ? type.replace(/^MUSIC_VIDEO_TYPE_/, "") : undefined
  return { videoId, title, artist, album: album && album !== artist ? album : undefined, duration, videoType, thumbnail: thumbnail(r) }
}

/** A search's songs (or videos), in YouTube's order. */
export function readSearch(answer: unknown): Candidate[] {
  return findAll(answer, "musicResponsiveListItemRenderer", 60).map(readItem).filter((c): c is Candidate => !!c)
}

export interface PlaylistPage {
  /** The playlist's name (first page only). */
  title: string | null
  items: Candidate[]
  /** Rows without a playable video (deleted, private): left out. */
  unavailable: number
  /** For the next page, or null at the end. */
  continuation: string | null
}

/** One page of a playlist: its songs, and the token for the next page. */
export function readPlaylistPage(answer: unknown): PlaylistPage {
  const rows = findAll(answer, "musicResponsiveListItemRenderer", 400)
  const items: Candidate[] = []
  let unavailable = 0
  for (const r of rows) {
    const c = readItem(r)
    if (c) items.push(c)
    else unavailable++
  }
  const header = findAll(answer, "musicResponsiveHeaderRenderer", 1)[0] ?? findAll(answer, "musicDetailHeaderRenderer", 1)[0] ?? findAll(answer, "musicEditablePlaylistDetailHeaderRenderer", 1)[0]
  const title = runsText(header?.title?.runs) || null
  const token =
    findAll(answer, "continuationItemRenderer", 1)[0]?.continuationEndpoint?.continuationCommand?.token ??
    findAll(answer, "nextContinuationData", 1)[0]?.continuation ??
    null
  return { title, items, unavailable, continuation: typeof token === "string" && token.length < 4000 ? token : null }
}

/** YouTube's word for "this needs an account" or "no such list", from an error answer. */
export function answerError(answer: any): string | null {
  const reason = answer?.error?.status ?? answer?.alerts?.[0]?.alertRenderer?.type
  return typeof reason === "string" ? reason : null
}
