import { convertFileSrc } from "@tauri-apps/api/core"
import type { Track } from "./types"
import { localDigits } from "./i18n"

const YT_ID = /^[A-Za-z0-9_-]{11}$/
const SITE = "https://beatra.app"

/**
 * The site serves images through its own paths (/images/discord/…, /images/yt/…).
 * In the browser those resolve against beatra.app; in the app they must be made
 * absolute or they would point inside the app. Only https images are kept.
 */
export function imageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null
  const v = value.trim()
  // The design preview (src/dev/preview.ts) draws its own covers; real data never carries data: URLs.
  if (import.meta.env.DEV && v.startsWith("data:image/svg+xml")) return v
  if (!v || v.startsWith("data:")) return null
  if (v.startsWith("//")) return `https:${v}`
  if (v.startsWith("/")) return SITE + v
  return /^https:\/\//i.test(v) ? v : null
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

/**
 * The address to show a picture from: pictures on the known image hosts go
 * through the app's disk cache (img: scheme), so each is downloaded once.
 */
export function cachedImage(url: string | null | undefined): string | null {
  if (!url) return null
  if (!url.startsWith("https://") || !("__TAURI_INTERNALS__" in window)) return url
  try {
    const u = new URL(url)
    if (u.port || u.username || !(IMAGE_HOSTS.has(u.hostname) || IMAGE_SHARDS.test(u.hostname))) return url
    return convertFileSrc(base64Url(u.href), "img")
  } catch {
    return url
  }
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

function seconds(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return 0
  if (n <= 21600) return Math.round(n)
  const s = Math.round(n / 1000) // milliseconds
  return s <= 21600 ? s : 0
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
  if (!Number.isFinite(sec) || sec < 0) sec = 0
  const s = Math.floor(sec % 60)
  const m = Math.floor(sec / 60) % 60
  const h = Math.floor(sec / 3600)
  return localDigits(h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`)
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return localDigits(`${Math.round(bytes / 1024)} KB`)
  if (bytes < 1024 * 1024 * 1024) return localDigits(`${(bytes / 1024 / 1024).toFixed(0)} MB`)
  return localDigits(`${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`)
}

/** Larger artwork where the CDN allows it (YouTube thumbnails). */
export function artworkAt(url: string | null, size: "sm" | "lg"): string | null {
  if (!url) return null
  // mq (320px) is too soft for the big cover; hq (480px) always exists. sd
  // (640px), when given, is already sharper and stays.
  if (size === "lg" && /\/vi\/[^/]+\/mqdefault\.jpg/.test(url)) {
    return url.replace(/mqdefault\.jpg/, "hqdefault.jpg")
  }
  return url
}

export function shuffle<T>(list: T[]): T[] {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
