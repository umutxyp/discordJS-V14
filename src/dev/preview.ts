/**
 * Design preview — development only, never part of a release build.
 *
 *   npm run dev   →   open http://127.0.0.1:1420/#preview in any browser
 *
 * Stands in for the Rust side with sample data, so the interface can be
 * worked on (and checked at any window size) without signing in. Nothing here
 * talks to a server.
 */

/**
 * Covers drawn here (gradients and a few shapes), so screenshots taken from the
 * preview show no one else's artwork.
 */
const PALETTES = [
  ["#ff5f6d", "#ffc371"], ["#4776e6", "#8e54e9"], ["#00b09b", "#96c93d"], ["#f7971e", "#ffd200"],
  ["#1f72fe", "#20c8f8"], ["#ee0979", "#ff6a00"], ["#3a1c71", "#d76d77"], ["#11998e", "#38ef7d"],
  ["#c33764", "#1d2671"], ["#434343", "#a0a0a0"], ["#fc466b", "#3f5efb"], ["#0f2027", "#2c5364"],
]
function cover(i: number): string {
  const [a, b] = PALETTES[i % PALETTES.length]
  const shape = [
    `<circle cx="300" cy="300" r="150" fill="#fff" fill-opacity=".16"/><circle cx="300" cy="300" r="60" fill="#fff" fill-opacity=".22"/>`,
    `<path d="M0 420 Q150 300 300 420 T600 420 V600 H0Z" fill="#fff" fill-opacity=".18"/><path d="M0 480 Q150 380 300 480 T600 480 V600 H0Z" fill="#000" fill-opacity=".12"/>`,
    `<rect x="120" y="120" width="360" height="360" rx="40" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="18"/>`,
    `<g fill="#fff" fill-opacity=".22">${[0, 1, 2, 3, 4, 5, 6].map((k) => `<rect x="${108 + k * 56}" y="${300 - [60, 110, 160, 130, 90, 140, 70][k]}" width="32" height="${2 * [60, 110, 160, 130, 90, 140, 70][k]}" rx="16"/>`).join("")}</g>`,
  ][i % 4]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="600" height="600" fill="url(#g)"/>${shape}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const ids = ["kJQP7kiw5Fk", "fJ9rUzIMcZQ", "JGwWNGJdvx8", "RgKAFK5djSk", "OPf0YbXqDm0", "09R8_2nJtjg", "hT_nvWreIhg", "60ItHLz5WEA", "CevxZvSJLk8", "2Vv-BfVoq4g", "lp-EO5I60KA", "YLsb-XZbfVQ"]
const titles = ["Midnight Drive", "Glass Houses", "Afterglow", "Northern Lights", "Paper Planes", "Slow Motion", "Golden Hour", "Echoes", "Satellite", "Blue Velvet", "Open Roads", "Static"]
const artists = ["Lumen", "The Harbors", "Nova Reyes", "Aria Vale", "Kites", "Marlow", "June & The Tide", "Oslo", "Wren", "Cass Avery", "Pilot Season", "Holloway"]

const track = (i: number) => ({
  videoId: ids[i % ids.length],
  trackId: null,
  title: titles[i % titles.length],
  artist: artists[(i * 5) % artists.length],
  duration: 150 + ((i * 37) % 120),
  thumbnail: cover(i),
})
const tracks = (n: number, offset = 0) => Array.from({ length: n }, (_, i) => track(i + offset))

const playlists = Array.from({ length: 8 }, (_, i) => ({
  id: `p${i}`,
  name: ["Late Night", "Focus", "Road Trip", "Morning Coffee", "Gym", "Rainy Day", "Weekend", "Throwbacks"][i],
  thumbnail: cover(i + 3),
  trackCount: 12 + i * 3,
  owner: "Beatra",
}))

/**
 * ?plan=free shows the app as a listener without Premium sees it where Premium
 * mode is on (offer, ads, locked features); ?plan=premium as a Premium
 * listener; no plan, Premium mode off (everything free, nothing about Premium).
 */
const planVariant = () => new URLSearchParams(location.hash.split("?")[1] ?? "").get("plan")
function plan(): unknown {
  const v = planVariant()
  if (v === "free")
    return {
      monetized: true,
      country: "TR",
      premium: false,
      tier: "free",
      ads: { intervalMinutes: 30, firstPlay: true },
      limits: { maxBitrateKbps: 128, cacheLimitMb: 1024, customEq: false, crossfade: false, playlistLimit: null, tracksPerPlaylist: null },
      package: { monthly: "1.49", yearly: "14.99", currency: "USD" },
      checkoutUrl: "https://beatra.app/premium",
    }
  if (v === "premium") return { monetized: true, country: "TR", premium: true, tier: "standard" }
  return { monetized: false }
}

/** Followed artists and their releases (Following, Home's shelf, a release, an artist's Follow button). */
const artistHex = (i: number) => `a${String(i).padStart(23, "0")}`.replace(/[^a-f0-9]/g, "a")
const followed = artists.slice(0, 8).map((name, i) => ({ id: artistHex(i), name, image: cover(i + 6), followedAt: new Date(Date.now() - i * 86400_000).toISOString() }))
const releases = ["Neon Hours", "Afterglow (Deluxe)", "Low Tide", "Paper Moon", "Satellites", "First Light"].map((title, i) => ({
  deezerAlbumId: String(1001 + i),
  title,
  type: (["album", "single", "ep"] as const)[i % 3],
  artistId: artistHex(i),
  artistName: artists[i],
  releaseDate: new Date(Date.UTC(2026, 11, 18 - i * 4)).toISOString(),
  artwork: cover(i + 2),
}))

function api(path: string): unknown {
  if (path === "/api/desktop/v1/plan") return plan()
  if (path === "/api/desktop/v1/follows") return { items: followed }
  if (path === "/api/desktop/v1/releases") return { items: releases, newSince: new Date().toISOString() }
  const release = path.match(/^\/api\/desktop\/v1\/releases\/(\d+)\/tracks$/)
  if (release) {
    const r = releases.find((x) => x.deezerAlbumId === release[1]) ?? releases[0]
    return { album: r, tracks: tracks(r.type === "single" ? 2 : 9, Number(r.deezerAlbumId) % 7).map((x) => ({ ...x, artist: r.artistName, thumbnail: r.artwork })) }
  }
  if (/^\/api\/desktop\/v1\/artist\/[a-f0-9]{24}\/follow$/.test(path)) return { following: path.includes(artistHex(0)), count: followed.length }
  const artist = path.match(/^\/api\/desktop\/v1\/artist\/([a-f0-9]{24})$/)
  if (artist) {
    const a = followed.find((x) => x.id === artist[1]) ?? followed[1]
    return { artist: { id: a.id, name: a.name, image: a.image, bio: null, listeners: 48210 }, topSongs: tracks(8, 2).map((x) => ({ ...x, artist: a.name })), songs: tracks(6, 9), similar: followed.slice(2, 8), playlists }
  }
  if (path === "/api/desktop/v1/home")
    return {
      sections: {
        forYou: tracks(10),
        recent: tracks(8, 4),
        topSongs: tracks(10, 2),
        topArtists: artists.slice(0, 8).map((name, i) => ({ id: `a${i}`, name, image: cover(i + 6) })),
        playlists,
      },
    }
  if (path === "/api/playlists") return { playlists }
  if (path.startsWith("/api/playlists/")) return { playlist: { ...playlists[0], description: "", tracks: tracks(14) }, owner: { globalName: "Beatra" } }
  if (path === "/api/library/liked") return { items: tracks(12, 1) }
  if (path === "/api/music/songs/search") return { songs: tracks(6, 3) }
  if (path === "/api/web-player/search") return { results: tracks(10, 6) }
  if (path === "/api/web-player/lyrics")
    return { lyrics: { plainLyrics: null, syncedLyrics: Array.from({ length: 24 }, (_, i) => ({ timeMs: i * 4000, text: ["City lights are fading slow", "Hold on to the afterglow", "Every road we used to know", "Leads me back to you"][i % 4] })), source: "preview" } }
  return {}
}

const settings = {
  language: "auto",
  closeToTray: true,
  notifications: false,
  releaseNotifications: true,
  launchAtLogin: false,
  crossfadeSec: 5,
  normalize: true,
  eqEnabled: true,
  eqPreset: "flat",
  eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  volume: 1,
  cacheLimitMb: 2048,
  miniOnTop: true,
  autoUpdate: true,
  developerMode: false,
  discordPresence: true,
  discordOwnFiles: false,
  coverMotion: "pulse",
}

const user = { id: "1", name: "Alex Morgan", avatar: null, plan: { tier: "free", isPremium: false }, links: { premium: "", account: "" } }
if (planVariant() === "premium") user.plan = { tier: "standard", isPremium: true }

export function installPreview() {
  // #preview/<page>?lang=en shows that language (screenshots for the README).
  const lang = new URLSearchParams(location.hash.split("?")[1] ?? "").get("lang")
  if (lang) settings.language = lang
  const signedIn = !location.hash.includes("welcome")
  let cb = 0
  // ?ad=1 shows a 15-second ad (the card, the player bar), then the song again.
  if (new URLSearchParams(location.hash.split("?")[1] ?? "").get("ad")) {
    setTimeout(async () => {
      const { adStore } = await import("../player/ads")
      const duration = 15
      let left = duration
      adStore.set({ remaining: left, duration, paused: false })
      const tick = setInterval(() => {
        left -= 1
        if (left < 0) {
          clearInterval(tick)
          adStore.set(null)
        } else adStore.set({ remaining: left, duration, paused: false })
      }, 1000)
    }, 1500)
  }
  ;(window as any).__TAURI_INTERNALS__ = {
    transformCallback: () => ++cb,
    unregisterCallback: () => {},
    convertFileSrc: (p: string) => p,
    invoke: async (cmd: string, args: any) => {
      switch (cmd) {
        case "auth_status":
          return { signedIn, offline: false, user: signedIn ? user : null }
        case "settings_get":
          return settings
        case "settings_set":
          return Object.assign(settings, args.patch)
        case "api_request":
          return { status: 200, data: api(args.path) }
        case "audio_devices": {
          // A long name, to see it end in "…" on the button and in the list.
          const devices = [
            { id: "mac", name: "MacBook Pro Speakers", default: true },
            { id: "airpods", name: "Alex's AirPods Pro", default: false },
            { id: "usb", name: "USB Audio CODEC — Focusrite Scarlett 2i2 4th Gen (Line Out 1/2)", default: false },
          ]
          const selected = (settings as { outputDevice?: string | null }).outputDevice ?? null
          return { devices, selected, current: selected ?? "mac", missing: false }
        }
        case "cache_info":
          return { usedBytes: 412 * 1024 * 1024, limitBytes: 2048 * 1024 * 1024, count: 96 }
        case "plugin:app|version":
          return "0.1.0"
        case "announcements_fetch":
          return []
        case "update_status": {
          // #preview/settings?update=ready|error|available|managed shows those states.
          const phase = new URLSearchParams(location.hash.split("?")[1] ?? "").get("update")
          if (phase === "ready" || phase === "available") return { phase, current: "0.1.0", version: "0.2.0", notes: null, progress: null, error: null, managed: null }
          if (phase === "error") return { phase, current: "0.1.0", version: "0.2.0", notes: null, progress: null, error: "install", managed: null }
          if (phase === "managed") return { phase: "idle", current: "0.1.0", version: null, notes: null, progress: null, error: null, managed: "Flatpak" }
          return { phase: "upToDate", current: "0.1.0", version: null, notes: null, progress: null, error: null, managed: null }
        }
        case "media_prepare":
          throw "unavailable"
        case "fallback_command":
          return { state: "error", position: 0, duration: 0, error: "preview" }
        case "discord_status":
          return { available: true, connected: settings.discordPresence }
        case "link_info":
          return { title: "Midnight City", artist: "Preview Artist" }
        case "open_external":
          // The browser stands in for the system's: checkout and other links open in a new tab.
          window.open(String(args?.url ?? ""), "_blank", "noopener")
          return null
        case "dev_logs":
          return "Beatra 0.1.0 diagnostic log (preview)\n12:00:00.000 INFO  [lib] Beatra 0.1.0 on macos (aarch64)\n"
        default:
          return null
      }
    },
  }
  ;(window as any).__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} }
}
