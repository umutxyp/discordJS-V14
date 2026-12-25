import { convertFileSrc } from "@tauri-apps/api/core"
import type { Track } from "./types"
import { localDigits } from "./i18n"
import { bytesText, clockText, isLocalCover, seconds } from "./format-core"
import { artworkSize } from "./artwork-core"

export { bytesText, clockText, seconds }

const YT_ID = /^[A-Za-z0-9_-]{11}$/
const SITE = "https://beatra.app"

/**
 * The site serves images through its own paths (/images/discord/…, /images/yt/…).
 * In the browser those resolve against beatra.app; in the app they must be made
 * absolute or they would point inside the app. Only https images are kept, and
 * the covers of the listener's own files.
 */
export function imageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null
  const v = value.trim()
  // The design preview (src/dev/preview.ts) draws its own covers; real data never carries data: URLs.
  if (import.meta.env.DEV && v.startsWith("data:image/svg+xml")) return v
  if (!v || v.startsWith("data:")) return null
  if (v.startsWith("//")) return `https:${v}`
  if (v.startsWith("/")) return SITE + v
  return /^https:\/\//i.test(v) || isLocalCover(v) ? v : null
}

/** Image hosts the app keeps on disk (mirrors host_allowed in src-tauri/src/images.rs). */
const IMAGE_HOSTS = new Set([
  "beatra.app",
  "www.beatra.app",
  "i.ytimg.com",
  "img.youtube.com",
  "yt3.ggpht.com",
  "cdn.discordapp.com",
  "media.discordapp.net",
  "cdn-images.dzcdn.net",
  "e-cdns-images.dzcdn.net",
  "i.scdn.co",
  "mosaic.scdn.co",
  "image-cdn-fa.spotifycdn.com",
  "image-cdn-ak.spotifycdn.com",
  "pickasso.spotifycdn.com",
  "lastfm.freetls.fastly.net",
])
const IMAGE_SHARDS = /^(?:i\d{1,2}\.ytimg\.com|(?:lh|yt)\d{1,2}\.googleusercontent\.com|[ia]\d{1,2}\.sndcdn\.com|is\d{1,2}-ssl\.mzstatic\.com)$/

function base64Url(text: string): string {
  let bin = ""
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

/** cachedImage's answers by the address asked about, at most IMAGE_ADDRESSES_MAX. */
const imageAddresses = new Map<string, string>()
const IMAGE_ADDRESSES_MAX = 2000

/**
 * The address to show a picture from: pictures on the known image hosts go
 * through the app's disk cache (img: scheme), so each is downloaded once.
 */
export function cachedImage(url: string | null | undefined): string | null {
  if (!url) return null
  if (!url.startsWith("https://") || !("__TAURI_INTERNALS__" in window)) return url
  // Every cover is drawn many times (each row, each redraw): the answer is
  // kept per address rather than parsed and encoded again each time.
  const known = imageAddresses.get(url)
  if (known !== undefined) return known
  let out = url
  try {
    const u = new URL(url)
    if (!u.port && !u.username && (IMAGE_HOSTS.has(u.hostname) || IMAGE_SHARDS.test(u.hostname))) out = convertFileSrc(base64Url(u.href), "img")
  } catch {
    // Not an address: shown as it is.
  }
  // A bounded memory: past the limit the oldest address is forgotten (a Map
  // keeps the order things were put in).
  if (imageAddresses.size >= IMAGE_ADDRESSES_MAX) imageAddresses.delete(imageAddresses.keys().next().value!)
  imageAddresses.set(url, out)
  return out
}

export function isVideoId(v: unknown): v is string {
  return typeof v === "string" && YT_ID.test(v)
}

/** A YouTube id out of a watch/short/embed URL. */
export function videoIdFromUrl(url: unknown): string | null {
  if (typeof url !== "string" || !url) return null
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\.|^m\.|^music\./, "")
    if (host === "youtu.be") return isVideoId(u.pathname.slice(1)) ? u.pathname.slice(1) : null
    if (host === "youtube.com") {
      const v = u.searchParams.get("v")
      if (isVideoId(v)) return v
      const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})/)
      if (m) return m[1]
    }
  } catch {
    /* not a URL */
  }
  return null
}

function text(...values: unknown[]): string | null {
  for (const v of values) if (typeof v === "string" && v.trim()) return v.trim()
  return null
}

/** Any of the server's track shapes → Track. Returns null for unusable rows. */
export function normalizeTrack(raw: any): Track | null {
  if (!raw || typeof raw !== "object") return null
  const title = text(raw.title, raw.name)
  if (!title) return null
  const videoId =
    (isVideoId(raw.videoId) && raw.videoId) ||
    (isVideoId(raw.externalId) && raw.externalId) ||
    videoIdFromUrl(raw.url) ||
    videoIdFromUrl(raw.uri) ||
    (raw.platform === "youtube" && isVideoId(raw.id) ? raw.id : null) ||
    null
  return {
    videoId,
    trackId: text(raw.trackId),
    songId: raw.songId ? String(raw.songId) : null,
    title,
    artist: text(raw.artist, raw.author, raw.uploader, raw.artistName, raw.primaryArtistName),
    duration: seconds(raw.duration ?? raw.durationSec),
    artwork: imageUrl(text(raw.artwork, raw.thumbnail, raw.cover, raw.artworkUrl, raw.image, raw.albumArt)) ?? (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null),
    radio: raw.radio === true || undefined,
  }
}

export function normalizeTracks(list: unknown): Track[] {
  return Array.isArray(list) ? (list.map(normalizeTrack).filter(Boolean) as Track[]) : []
}

export function trackKey(t: Pick<Track, "videoId" | "trackId" | "title" | "artist" | "localId">): string {
  return t.videoId || t.trackId || (t.localId ? `local:${t.localId}` : `${t.artist ?? ""}|${t.title}`)
}

export function formatTime(sec: number): string {
  return localDigits(clockText(sec))
}

export function formatBytes(bytes: number): string {
  return localDigits(bytesText(bytes))
}

/** Artwork of the size where it shows, where the CDN allows it (YouTube thumbnails; see artwork-core.ts). */
export const artworkAt = artworkSize

export function shuffle<T>(list: T[]): T[] {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
