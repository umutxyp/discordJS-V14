/**
 * YouTube and YouTube Music links typed or pasted into Search (no imports, so
 * the rules can be tested on their own). Only well-formed links on YouTube's
 * own hosts count, and ids are checked strictly: anything else is searched
 * for as words.
 */

export type YouTubeLink = { kind: "video"; videoId: string } | { kind: "playlist"; listId: string }

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/
/** Playlist ids: PL…, OLAK5uy_…, RD… (mixes) and the like. */
const LIST_ID = /^[A-Za-z0-9_-]{2,64}$/
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"])
const SHORT_HOSTS = new Set(["youtu.be", "www.youtu.be"])

export function isVideoId(id: unknown): id is string {
  return typeof id === "string" && VIDEO_ID.test(id)
}

export function parseYouTubeLink(input: string): YouTubeLink | null {
  const text = input.trim()
  if (!text || text.length > 500 || /\s/.test(text)) return null
  // "youtu.be/…" or "www.youtube.com/…" without the scheme.
  const withScheme = /^https?:\/\//i.test(text) ? text : /^(?:(?:www\.|m\.|music\.)?youtube\.com|(?:www\.)?youtu\.be)\//i.test(text) ? `https://${text}` : null
  if (!withScheme) return null
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return null
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password || url.port) return null
  const host = url.hostname.toLowerCase()
  const parts = url.pathname.split("/").filter(Boolean)

  if (SHORT_HOSTS.has(host)) {
    return parts.length === 1 && isVideoId(parts[0]) ? { kind: "video", videoId: parts[0] } : null
  }
  if (!YOUTUBE_HOSTS.has(host)) return null

  const list = url.searchParams.get("list")
  if (parts.length === 1 && parts[0] === "watch") {
    const v = url.searchParams.get("v")
    if (v != null) return isVideoId(v) ? { kind: "video", videoId: v } : null
    return list && LIST_ID.test(list) ? { kind: "playlist", listId: list } : null
  }
  if (parts.length === 1 && parts[0] === "playlist") {
    return list && LIST_ID.test(list) ? { kind: "playlist", listId: list } : null
  }
  if (parts.length === 2 && (parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live") && isVideoId(parts[1])) {
    return { kind: "video", videoId: parts[1] }
  }
  return null
}
