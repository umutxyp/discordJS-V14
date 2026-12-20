/**
 * Playlist and album links from Spotify, Deezer and Apple Music, recognised
 * here so the import (and Search) know to read them. No imports, so the rules
 * are tested on their own (tests/import-services.test.ts). This only decides
 * which service a link is for: the link itself is checked again, strictly, in
 * Rust (src-tauri/src/importlink.rs), which builds every address it asks from
 * the id it finds there.
 */

export type LinkService = "spotify" | "deezer" | "apple"

/** The names shown in messages (brands: the same in every language). */
export const SERVICE_NAMES: Record<LinkService, string> = { spotify: "Spotify", deezer: "Deezer", apple: "Apple Music" }

const SHORT_HOSTS: Record<string, LinkService> = {
  "spotify.link": "spotify",
  "deezer.page.link": "deezer",
  "dzr.page.link": "deezer",
  "link.deezer.com": "deezer",
}
const SPOTIFY_ID = /^[A-Za-z0-9]{16,32}$/

/**
 * The service a playlist or album link is from; null for anything else
 * (a song or an artist, another site, words).
 */
export function linkService(input: string): LinkService | null {
  const text = input.trim()
  if (!text || text.length > 1000 || /\s/.test(text)) return null
  const uri = /^spotify:(?:user:[^:]+:)?(playlist|album):([A-Za-z0-9]+)$/i.exec(text)
  if (uri) return SPOTIFY_ID.test(uri[2]) ? "spotify" : null
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return null
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password || url.port) return null
  const host = url.hostname.toLowerCase()
  const parts = url.pathname.split("/").filter(Boolean)
  if (SHORT_HOSTS[host]) return parts.length ? SHORT_HOSTS[host] : null
  if (host === "open.spotify.com" || host === "play.spotify.com") {
    const at = parts.findIndex((p) => /^(playlist|album)$/i.test(p))
    return at >= 0 && SPOTIFY_ID.test(parts[at + 1] ?? "") ? "spotify" : null
  }
  if (host === "deezer.com" || host === "www.deezer.com") {
    const rest = /^[a-z]{2}(-[a-z]{2})?$/i.test(parts[0] ?? "") ? parts.slice(1) : parts
    return /^(playlist|album)$/i.test(rest[0] ?? "") && /^\d{1,15}$/.test(rest[1] ?? "") ? "deezer" : null
  }
  if (host === "music.apple.com" || host === "geo.music.apple.com") {
    const rest = /^[a-z]{2}$/i.test(parts[0] ?? "") ? parts.slice(1) : parts
    const id = rest[rest.length - 1] ?? ""
    if (rest.length < 2 || rest.length > 3) return null
    if (/^album$/i.test(rest[0])) return /^\d{1,15}$/.test(id) ? "apple" : null
    if (/^playlist$/i.test(rest[0])) return /^pl\.[A-Za-z0-9._-]{1,97}$/.test(id) ? "apple" : null
  }
  return null
}
