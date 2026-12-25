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

/**
 * Covers that look like real album art, for focus mode's screenshots (?vivid=1,
 * and with ?focus=1; ?focusCover=0–2 picks one): a sea at golden hour, dunes
 * at dusk, a pine forest in fog, drawn here with gradients, a little blur and
 * film grain, each with its title and artist set small, as a sleeve would.
 */
function artCover(i: number, title: string, artist: string): string {
  const k = Number(previewQuery().get("focusCover") ?? i) % 3
  const esc = (v: string) => v.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
  const grain = `<filter id="gr" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="${k + 3}" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .7 0"/></filter><radialGradient id="vg" cx=".5" cy=".48" r=".72"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>`
  const finish = `<rect width="600" height="600" filter="url(#gr)" opacity=".22" style="mix-blend-mode:overlay"/><rect width="600" height="600" fill="url(#vg)"/>`
  let body = ""
  if (k === 0) {
    // A sea at golden hour: the sun half set, its path on the water.
    // The sun's path: broken glints on the swell, narrowing and fading towards the shore.
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const streaks = Array.from({ length: 70 }, (_, n) => {
      const row = n / 70
      const y = 396 + row * row * 190 + rnd() * 4
      const spread = 70 + row * 60
      const w = 6 + rnd() * (34 - row * 20)
      const x = 300 + (rnd() * 2 - 1) * spread * (0.4 + rnd() * 0.6) - w / 2
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${(1.2 + row * 2).toFixed(1)}" rx="1" fill="#ffd7a0" opacity="${(0.85 - row * 0.6).toFixed(2)}"/>`
    }).join("")
    body = `<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f2b48"/><stop offset=".42" stop-color="#6e5f86"/><stop offset=".6" stop-color="#d48f78"/><stop offset=".66" stop-color="#f4bd8a"/></linearGradient><linearGradient id="se" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#52496a"/><stop offset=".35" stop-color="#2b2c47"/><stop offset="1" stop-color="#0e1224"/></linearGradient><radialGradient id="su"><stop offset="0" stop-color="#fff3d4"/><stop offset=".18" stop-color="#ffd69c" stop-opacity=".85"/><stop offset="1" stop-color="#f6a46e" stop-opacity="0"/></radialGradient><filter id="bl"><feGaussianBlur stdDeviation="1.1"/></filter><filter id="cl"><feGaussianBlur stdDeviation="7"/></filter>${grain}</defs>
<rect width="600" height="600" fill="url(#sk)"/><g filter="url(#cl)" fill="#f2b089" opacity=".35"><ellipse cx="170" cy="300" rx="190" ry="9"/><ellipse cx="460" cy="276" rx="170" ry="7"/><ellipse cx="330" cy="330" rx="240" ry="6"/></g>
<circle cx="300" cy="388" r="190" fill="url(#su)"/><circle cx="300" cy="392" r="27" fill="#fff0cf"/><rect y="392" width="600" height="208" fill="url(#se)"/><g filter="url(#bl)">${streaks}</g><rect y="391" width="600" height="1.4" fill="#ffd9a2" opacity=".55"/>
<text x="300" y="86" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="25" letter-spacing="9" fill="#fff" fill-opacity=".86">${esc(artist.toUpperCase())}</text><text x="300" y="116" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="17" fill="#fff" fill-opacity=".7">${esc(title)}</text>`
  } else if (k === 1) {
    // Dunes at dusk: lit ridges, long shadows, the sky going violet.
    body = `<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#191d38"/><stop offset=".45" stop-color="#5b3f66"/><stop offset=".72" stop-color="#c77b67"/><stop offset=".8" stop-color="#e9a77c"/></linearGradient><linearGradient id="d1" x1=".1" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#eaa97e"/><stop offset=".35" stop-color="#b8705a"/><stop offset="1" stop-color="#3b2032"/></linearGradient><linearGradient id="d2" x1=".9" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#dc9573"/><stop offset=".4" stop-color="#8a4c4c"/><stop offset="1" stop-color="#2e1726"/></linearGradient><linearGradient id="d3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c1626"/><stop offset="1" stop-color="#12080f"/></linearGradient><filter id="hz"><feGaussianBlur stdDeviation="2.5"/></filter>${grain}</defs>
<rect width="600" height="600" fill="url(#sk)"/><circle cx="430" cy="150" r="2" fill="#fff" opacity=".8"/><circle cx="120" cy="90" r="1.4" fill="#fff" opacity=".6"/>
<path filter="url(#hz)" d="M0 372 C120 352 210 330 300 344 S470 372 600 350 V600 H0Z" fill="#8c5560" opacity=".75"/>
<path d="M0 430 C90 410 170 360 262 356 C330 360 420 420 600 440 V600 H0Z" fill="url(#d1)"/>
<path d="M0 520 C110 500 200 470 300 455 C350 450 380 452 420 470 C480 496 540 506 600 508 V600 H0Z" fill="url(#d2)"/>
<path d="M0 560 C160 548 300 540 600 566 V600 H0Z" fill="url(#d3)"/>
<text x="44" y="548" font-family="'Helvetica Neue', Helvetica, Arial, sans-serif" font-weight="300" font-size="30" letter-spacing="1" fill="#fff" fill-opacity=".9">${esc(title.toLowerCase())}</text><text x="46" y="574" font-family="'Helvetica Neue', Helvetica, Arial, sans-serif" font-size="13" letter-spacing="4" fill="#fff" fill-opacity=".6">${esc(artist.toUpperCase())}</text>`
  } else {
    // A pine forest in fog: three rows of trees, paler with distance.
    const pines = (y: number, h: number, seed: number) =>
      Array.from({ length: 16 }, (_, n) => {
        const x = n * 40 + ((n * seed * 17) % 23) - 10
        const t = h * (0.75 + ((n * seed * 13) % 10) / 22)
        const w = t * 0.32
        const tiers = [0, 0.22, 0.44, 0.66].map((f) => `M${x} ${y - t + t * f} L${x + w * (0.45 + f)} ${y - t + t * (f + 0.38)} L${x - w * (0.45 + f)} ${y - t + t * (f + 0.38)}Z`).join("")
        return `<path d="${tiers}M${x - 3} ${y - t * 0.1} h6 V${y + 4} h-6Z"/>`
      }).join("") + `<rect y="${y}" width="600" height="${600 - y}"/>`
    body = `<defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9c3bd"/><stop offset=".55" stop-color="#8c9a94"/><stop offset="1" stop-color="#3f4d48"/></linearGradient><linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c7cfca" stop-opacity="0"/><stop offset=".5" stop-color="#c7cfca" stop-opacity=".55"/><stop offset="1" stop-color="#c7cfca" stop-opacity="0"/></linearGradient><filter id="f1"><feGaussianBlur stdDeviation="3"/></filter><filter id="f2"><feGaussianBlur stdDeviation="1.2"/></filter>${grain}</defs>
<rect width="600" height="600" fill="url(#fg)"/>
<g filter="url(#f1)" fill="#76857f" opacity=".6">${pines(330, 150, 3)}</g><rect y="250" width="600" height="140" fill="url(#mist)"/>
<g filter="url(#f2)" fill="#4c5b55" opacity=".85">${pines(420, 210, 5)}</g><rect y="350" width="600" height="120" fill="url(#mist)" opacity=".7"/>
<g fill="#1c2522">${pines(540, 300, 7)}</g>
<text x="300" y="74" text-anchor="middle" font-family="'Avenir Next Condensed', 'Arial Narrow', sans-serif" font-weight="600" font-size="22" letter-spacing="10" fill="#1d2623" fill-opacity=".8">${esc(artist.toUpperCase())}</text><text x="300" y="100" text-anchor="middle" font-family="Georgia, serif" font-size="15" letter-spacing="2" fill="#1d2623" fill-opacity=".65">${esc(title)}</text>`
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">${body}${finish}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
const previewQuery = () => new URLSearchParams(location.hash.split("?")[1] ?? "")
const vivid = () => !!(previewQuery().get("vivid") || previewQuery().get("focus"))

/**
 * A picture of the listener's own for focus mode (?picture=1), as Rust would
 * hand one back (a JPEG data: URL): a close crop of one of the app's own
 * public-domain photographs, so it looks like a photograph someone chose.
 */
function samplePicture(): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement("canvas")
      c.width = 1600
      c.height = 1000
      const g = c.getContext("2d")!
      // The towers on the right and their reflections, closer.
      const w = img.naturalWidth * 0.48
      g.drawImage(img, img.naturalWidth * 0.5, img.naturalHeight * 0.3, w, w * (1000 / 1600), 0, 0, 1600, 1000)
      resolve(c.toDataURL("image/jpeg", 0.88))
    }
    img.onerror = reject
    img.src = new URL("../assets/focus/city.webp", import.meta.url).href
  })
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
  thumbnail: vivid() ? artCover(i, titles[i % titles.length], artists[(i * 5) % artists.length]) : cover(i),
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
      limits: { maxBitrateKbps: 128, cacheLimitMb: 1024, customEq: false, crossfade: false, playlistLimit: null, tracksPerPlaylist: null, effects: false, focusMode: false },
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
  // The unified search (#preview/search/<words>): a top result, artists, songs and playlists.
  if (path === "/api/desktop/v1/search") {
    const songs = tracks(10, 3)
    return { top: { type: "song", song: songs[0] }, artists: followed.slice(0, 4).map(({ id, name, image }) => ({ id, name, image })), songs, playlists: playlists.slice(0, 4) }
  }
  // Settings → Invite friends: a link and its counts.
  if (path === "/api/desktop/v1/referral") return { link: "https://beatra.app/desktop?invite=PREVIEW2", joined: 3, active: 2 }
  if (path === "/api/music/songs/search") return { songs: tracks(6, 3) }
  if (path === "/api/web-player/search") return { results: tracks(10, 6) }
  if (path === "/api/web-player/lyrics")
    return { lyrics: { plainLyrics: null, syncedLyrics: Array.from({ length: 24 }, (_, i) => ({ timeMs: i * 4000, text: ["City lights are fading slow", "Hold on to the afterglow", "Every road we used to know", "Leads me back to you"][i % 4] })), source: "preview" } }
  return {}
}

/**
 * Settings → Premium subscription: ?sub=active|suspended|failed|cancelled
 * shows one (with ?plan=premium); ?sub=prepaid (or prepaid-plus, or
 * prepaid-soon, a few days left) Premium paid ahead by bank transfer or
 * crypto; without it, nothing to manage. Actions change it here as the server
 * would.
 */
const subVariant = () => new URLSearchParams(location.hash.split("?")[1] ?? "").get("sub")
const day = (n: number) => new Date(Date.now() + n * 86400_000).toISOString()
const previewSub = {
  manageable: true,
  tier: "plus",
  interval: "monthly",
  state: ({ suspended: "suspended", failed: "renewal_failed", cancelled: "cancelled" } as Record<string, string>)[subVariant() ?? ""] ?? "active",
  paidThrough: day(18),
  nextBillingAt: day(18),
  price: { amount: "2.99", currency: "EUR" },
  memberSince: day(-120),
  renewalReminder: false,
}
function subActions(state: string) {
  return {
    suspend: state === "active",
    resume: state === "suspended",
    cancel: state === "active" || state === "suspended",
    reminder: state === "active" || state === "suspended",
    updatePayment: state === "active" || state === "renewal_failed",
  }
}
function membership(method: string, body: any): unknown {
  if (!subVariant()) return { manageable: false }
  if (subVariant() === "prepaid") return { manageable: false, prepaid: { tier: "standard", paidThrough: day(74) } }
  if (subVariant() === "prepaid-plus") return { manageable: false, prepaid: { tier: "plus", paidThrough: day(74) } }
  if (subVariant() === "prepaid-soon") return { manageable: false, prepaid: { tier: "standard", paidThrough: day(4) } }
  if (method === "POST") {
    if (body?.action === "cancel") previewSub.state = "cancelled"
    else if (body?.action === "suspend") previewSub.state = "suspended"
    else if (body?.action === "resume") previewSub.state = "active"
    else if (body?.action === "reminder") previewSub.renewalReminder = !!body.on
    return { ok: true, state: previewSub.state }
  }
  return { ...previewSub, nextBillingAt: previewSub.state === "active" ? previewSub.nextBillingAt : null, actions: subActions(previewSub.state) }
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
  fxMode: "off",
  fxAmount: 60,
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
  // ?fx=8d plays (or, with ?plan=free, keeps locked) that sound effect; ?qeq=eq|fx opens the
  // player bar's quick panel on that tab (with ?np=1, so the bar has its buttons).
  const fx = new URLSearchParams(location.hash.split("?")[1] ?? "").get("fx")
  if (fx) settings.fxMode = fx
  // ?theme=light|dark. With ?sub=…: ?subDialog=cancel|pause opens that question, ?subReason=0–8 picks an answer.
  const themeQ = previewQuery().get("theme")
  if (themeQ === "light" || themeQ === "dark") (settings as Record<string, unknown>).theme = themeQ
  const subDialog = previewQuery().get("subDialog")
  if (subDialog) {
    // Once the section is on the page (it waits for the subscription's answer).
    const open = (tries: number) => {
      const button = document.querySelector<HTMLElement>(`#settings-subscription [data-action=${subDialog === "cancel" ? "cancel" : "pause"}]`)
      if (!button) return void (tries > 0 && setTimeout(() => open(tries - 1), 200))
      button.click()
      const reason = previewQuery().get("subReason")
      if (reason) setTimeout(() => document.querySelectorAll<HTMLElement>(".sub-reason")[Number(reason)]?.click(), 300)
      // Headless screenshots run no animation frames: show the sheet without its entrance.
      setTimeout(() => document.querySelector(".dialog-backdrop")?.classList.add("open"), 600)
    }
    setTimeout(() => open(50), 500)
  }
  const qeq = new URLSearchParams(location.hash.split("?")[1] ?? "").get("qeq")
  if (qeq)
    setTimeout(() => {
      document.querySelector<HTMLElement>(".quick-eq-btn")?.click()
      setTimeout(() => document.querySelectorAll<HTMLElement>(".qeq-tabs [role=tab]")[qeq === "fx" ? 1 : 0]?.click(), 100)
    }, 1500)
  // ?focus=1 opens focus mode (as the button does: with ?plan=free, the Premium page); add ?np=1 for a song in it.
  // ?focusTheme=city&focusFont=serif choose its theme and clock font; ?focusPanel=1 opens Customise;
  // ?picture=1 gives it a picture of the listener's own.
  if (previewQuery().get("focus")) {
    const theme = previewQuery().get("focusTheme")
    const font = previewQuery().get("focusFont")
    if (theme || font) localStorage.setItem("beatra.focus", JSON.stringify({ theme: theme ?? "ambient", font: font ?? "system" }))
    // As soon as the app is drawn (its player bar is there), however long the start takes.
    const wait = setInterval(() => {
      if (!document.querySelector(".player-bar")) return
      clearInterval(wait)
      void import("../ui/FocusMode").then((m) => m.openFocusMode())
      if (previewQuery().get("focusPanel")) setTimeout(() => document.querySelector<HTMLElement>(".focus-custom-btn")?.click(), 400)
    }, 100)
  }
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
          if (args.path === "/api/desktop/v1/membership") return { status: 200, data: membership(args.method, args.body) }
          return { status: 200, data: api(args.path) }
        case "premium_update_payment":
          return { ok: true }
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
        case "audio_set_fx":
          return null
        // Focus mode: full screen and the display kept awake are the system's; nothing to do here.
        case "keep_awake":
        case "window_action":
        case "focus_picture_remove":
          return null
        case "focus_picture_get":
          return previewQuery().get("picture") ? samplePicture() : null
        case "focus_picture_pick":
          return samplePicture()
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
