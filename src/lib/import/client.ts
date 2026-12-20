import { invoke } from "@tauri-apps/api/core"
import { readPlaylistPage, readSearch, isPrivateList, type PlaylistPage } from "./youtube"
import type { Candidate, SourceList } from "./types"
import type { LinkService } from "./services"

/**
 * The import's requests to YouTube Music (its InnerTube API, as the website
 * itself makes them): a search per song, and a playlist's pages. They go
 * through the app's yt_fetch (src-tauri/src/ytfetch.rs: https, YouTube's API
 * hosts only, no cookies, size and time caps), from this device, like the
 * stream resolver's own requests. Beatra's server is never asked: importing a
 * thousand songs adds no load there, and nothing about what is imported
 * leaves the device except to YouTube.
 *
 * The answers are read by youtube.ts; the big YouTube client library the
 * resolver window runs (youtubei.js) is not needed for this and stays out of
 * the main window.
 */

/** YouTube Music's web app, as youtubei.js names it (CLIENTS.YTMUSIC). */
const CLIENT = { clientName: "WEB_REMIX", clientVersion: "1.20250219.01.00", hl: "en" }
const CLIENT_ID = "67"
const SONGS = "EgWKAQIIAWoMEA4QChADEAQQCRAF"
const VIDEOS = "EgWKAQIQAWoMEA4QChADEAQQCRAF"

/** Pages read from one playlist at most (100 songs each). */
const MAX_PAGES = 25
export const MAX_PLAYLIST = 1000

export type YtErrorCode = "network" | "busy" | "not_found" | "private" | "aborted"

export class YtError extends Error {
  constructor(public code: YtErrorCode) {
    super(code)
  }
}

interface YtAnswer {
  status: number
  url: string
  headers: [string, string][]
  body: string
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ""
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

function fromBase64(text: string): string {
  const raw = atob(text)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

/** The visitor YouTube gave on the first answer: the next requests are the same visitor's. */
let visitor: string | null = null

async function call(endpoint: "search" | "browse", body: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
  if (signal?.aborted) throw new YtError("aborted")
  const client = visitor ? { ...CLIENT, visitorData: visitor } : CLIENT
  const headers: [string, string][] = [
    ["content-type", "application/json"],
    ["x-youtube-client-name", CLIENT_ID],
    ["x-youtube-client-version", CLIENT.clientVersion],
  ]
  if (visitor) headers.push(["x-goog-visitor-id", visitor])
  let answer: YtAnswer
  try {
    answer = await invoke<YtAnswer>("yt_fetch", {
      request: { url: `https://music.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, method: "POST", headers, body: toBase64(JSON.stringify({ context: { client }, ...body })) },
    })
  } catch {
    throw new YtError("network")
  }
  if (signal?.aborted) throw new YtError("aborted")
  if (answer.status === 429) throw new YtError("busy")
  if (answer.status === 400 || answer.status === 404) throw new YtError("not_found")
  if (answer.status === 401 || answer.status === 403) throw new YtError("private")
  if (answer.status < 200 || answer.status >= 300) throw new YtError("network")
  let data: any
  try {
    data = JSON.parse(fromBase64(answer.body))
  } catch {
    throw new YtError("network")
  }
  const v = data?.responseContext?.visitorData
  if (!visitor && typeof v === "string" && /^[A-Za-z0-9%_=-]{10,300}$/.test(v)) visitor = v
  return data
}

/** Asked again once after a pause when YouTube says "too many" (429). */
async function patient<T>(work: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  try {
    return await work()
  } catch (e) {
    if (!(e instanceof YtError) || e.code !== "busy") throw e
    await new Promise((r) => setTimeout(r, 8000))
    if (signal?.aborted) throw new YtError("aborted")
    return work()
  }
}

/** Searched once per session: the same words asked again come from here. */
const searches = new Map<string, Candidate[]>()

/** YouTube Music's search for songs (the labels' own audio) or for videos. */
export async function searchMusic(query: string, kind: "songs" | "videos", signal?: AbortSignal): Promise<Candidate[]> {
  const key = `${kind}:${query.toLowerCase()}`
  const known = searches.get(key)
  if (known) return known
  const found = readSearch(await patient(() => call("search", { query, params: kind === "songs" ? SONGS : VIDEOS }, signal), signal))
  if (searches.size > 5000) searches.clear()
  searches.set(key, found)
  return found
}

export interface YouTubePlaylist {
  title: string | null
  items: Candidate[]
  /** Rows without a playable video (deleted or private ones). */
  unavailable: number
  /** More than MAX_PLAYLIST: the rest was left out. */
  truncated: boolean
}

/**
 * A public YouTube or YouTube Music playlist, page after page (up to
 * MAX_PLAYLIST songs). `onProgress` hears how many songs are in so far.
 */
export async function readPlaylist(listId: string, opts: { signal?: AbortSignal; onProgress?: (count: number) => void } = {}): Promise<YouTubePlaylist> {
  if (isPrivateList(listId)) throw new YtError("private")
  const id = listId.startsWith("VL") ? listId : `VL${listId}`
  let page: PlaylistPage = readPlaylistPage(await patient(() => call("browse", { browseId: id }, opts.signal), opts.signal))
  const title = page.title
  if (!page.items.length && !title) throw new YtError("not_found")
  const items: Candidate[] = []
  const seen = new Set<string>()
  let unavailable = 0
  for (let pages = 1; ; pages++) {
    for (const c of page.items) {
      if (seen.has(c.videoId)) continue
      seen.add(c.videoId)
      items.push(c)
    }
    unavailable += page.unavailable
    opts.onProgress?.(Math.min(items.length, MAX_PLAYLIST))
    if (!page.continuation || items.length >= MAX_PLAYLIST || pages >= MAX_PAGES) break
    const token = page.continuation
    await new Promise((r) => setTimeout(r, 200))
    page = readPlaylistPage(await patient(() => call("browse", { continuation: token }, opts.signal), opts.signal))
    if (!page.items.length) break
  }
  return { title, items: items.slice(0, MAX_PLAYLIST), unavailable, truncated: items.length > MAX_PLAYLIST || (!!page.continuation && items.length >= MAX_PLAYLIST) }
}

// ── Spotify, Deezer and Apple Music links ──

/** A playlist or album read from its link (src-tauri/src/importlink.rs). */
export interface LinkList extends SourceList {
  service: LinkService
  /** The service shows only this many songs through a link (Spotify's embed, a long Apple Music playlist). */
  capped?: number
}

export type LinkErrorCode = "invalid" | "not_found" | "busy" | "network"

export class LinkError extends Error {
  constructor(public code: LinkErrorCode) {
    super(code)
  }
}

/**
 * The songs of a Spotify, Deezer or Apple Music playlist or album. Read by the
 * app from this device (the services' public pages and APIs, no account), never
 * through Beatra's server; each song is then matched on YouTube Music like a
 * file's.
 */
export async function readLink(url: string): Promise<LinkList> {
  try {
    return await invoke<LinkList>("import_link", { url: url.trim() })
  } catch (e) {
    throw new LinkError(e === "invalid_input" || e === "forbidden" ? "invalid" : e === "unavailable" ? "not_found" : e === "busy" ? "busy" : "network")
  }
}
