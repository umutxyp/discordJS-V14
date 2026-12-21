import { createStore, type Store } from "./store"
import type { Settings } from "./types"
import {
  DEFAULT_ACCENT,
  STORAGE_KEY,
  accentVars,
  blendVars,
  isAccentPref,
  isThemePref,
  parseStored,
  pickVivid,
  presetHex,
  type AccentPref,
  type AccentVars,
  type StoredAppearance,
  type Theme,
  type ThemePref,
} from "./theme-core"

/**
 * Appearance on the page: the theme (data-theme on <html>, which app.css and
 * mini.css follow), the accent (custom properties on <html>) and the list
 * density (data-density). What was last drawn is kept in localStorage, so the
 * next start draws it before the first paint, and the mini player (the same
 * origin) follows along through the storage event.
 *
 * The window itself (the glass, the title bar, the background a window shows
 * before the page) follows the theme from Rust: settings.rs hands the choice to
 * windows.rs, and the window's own theme makes prefers-color-scheme answer for
 * "system" there.
 */

export interface Appearance {
  /** The theme drawn: "system" already resolved. */
  theme: Theme
  pref: ThemePref
  accent: AccentPref
  compact: boolean
}

/** What is on screen now (TrackList measures its rows again when `compact` changes). */
const lightQuery = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: light)") : null

export const appearanceStore: Store<Appearance> = createStore<Appearance>({ theme: resolveTheme("system"), pref: "system", accent: DEFAULT_ACCENT, compact: false })

// The very first start (nothing stored yet) follows the computer, as a new install's settings do.
const DEFAULTS: StoredAppearance = { theme: resolveTheme("system"), accent: DEFAULT_ACCENT, compact: false, vars: accentVars(presetHex(DEFAULT_ACCENT)) }

let current: StoredAppearance = DEFAULTS
let drawnVars: AccentVars = DEFAULTS.vars
let glide = 0

export function resolveTheme(pref: ThemePref): Theme {
  if (pref === "system") return lightQuery?.matches ? "light" : "dark"
  return pref
}

function readStored(): StoredAppearance | null {
  try {
    return parseStored(localStorage.getItem(STORAGE_KEY))
  } catch {
    return null
  }
}

function keep(a: StoredAppearance) {
  try {
    const text = JSON.stringify(a)
    if (localStorage.getItem(STORAGE_KEY) !== text) localStorage.setItem(STORAGE_KEY, text)
  } catch {
    /* private storage off: the next start draws the default first, then the settings */
  }
}

function reducedMotion() {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
}

function setVars(vars: AccentVars) {
  const style = document.documentElement.style
  for (const [k, v] of Object.entries(vars)) style.setProperty(k, v)
  drawnVars = vars
}

/** The accent, gliding from the one on screen unless `instant` (or the person asked for less motion). */
function paintAccent(vars: AccentVars, instant: boolean) {
  cancelAnimationFrame(glide)
  if (instant || reducedMotion() || JSON.stringify(vars) === JSON.stringify(drawnVars)) {
    setVars(vars)
    return
  }
  const from = drawnVars
  const start = performance.now()
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / 450)
    // Ease out: most of the change early, settling gently.
    setVars(blendVars(from, vars, 1 - (1 - t) ** 3))
    if (t < 1) glide = requestAnimationFrame(step)
  }
  glide = requestAnimationFrame(step)
}

function paintTheme(pref: ThemePref) {
  const root = document.documentElement
  const theme = resolveTheme(pref)
  if (root.dataset.theme !== theme && root.dataset.theme) {
    // Everything changes colour at once: no half-faded buttons in between.
    root.classList.add("theme-switching")
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")))
  }
  root.dataset.theme = theme
  root.dataset.themePref = pref
  return theme
}

function paint(a: StoredAppearance, instantAccent: boolean) {
  const theme = paintTheme(a.theme)
  const root = document.documentElement
  if (a.compact) root.dataset.density = "compact"
  else delete root.dataset.density
  paintAccent(a.vars, instantAccent)
  current = a
  appearanceStore.set({ theme, pref: a.theme, accent: a.accent, compact: a.compact })
}

/** The appearance last drawn, at once and without motion: before the first paint. */
export function applyStoredAppearance() {
  paint(readStored() ?? DEFAULTS, true)
}

function followSystem() {
  const again = () => {
    if (current.theme === "system") paint(current, true)
  }
  if (!lightQuery) return
  if (lightQuery.addEventListener) lightQuery.addEventListener("change", again)
  // Safari before 14 knows only the old form.
  else lightQuery.addListener(again)
}

// ── the main window ──────────────────────────────────────────────────────────

/**
 * Follows Settings (theme, accent, compact lists) and, with the accent "From
 * artwork", the cover of the song that is playing. `artwork` gives the cover's
 * address (null when nothing plays) and calls back when it may have changed.
 */
export function installAppearance(settings: Store<Settings | null>, artwork: { get: () => string | null; subscribe: (fn: () => void) => () => void }) {
  followSystem()
  let lastArt: string | null | undefined
  let lastKey = ""
  let seq = 0

  const update = (instant: boolean) => {
    const s = settings.get()
    if (!s) return
    const theme = isThemePref(s.theme) ? s.theme : "system"
    const accent = isAccentPref(s.accent) ? s.accent : DEFAULT_ACCENT
    const compact = s.compactLists === true
    // Settings change often (the volume): only these three matter here.
    const key = `${theme}|${accent}|${compact}`
    if (key === lastKey && (accent !== "artwork" || artwork.get() === lastArt)) return
    lastKey = key
    const preset = accentVars(presetHex(accent === "artwork" ? DEFAULT_ACCENT : accent))
    if (accent !== "artwork") {
      lastArt = undefined
      seq++
      const next = { theme, accent, compact, vars: preset }
      paint(next, instant)
      keep(next)
      return
    }
    // From artwork: the cover's colour once known; meanwhile whatever is on screen.
    const url = artwork.get()
    const keepVars = current.accent === "artwork" ? current.vars : preset
    const next = { theme, accent, compact, vars: keepVars }
    paint(next, true)
    keep(next)
    if (url === lastArt) return
    lastArt = url
    const mine = ++seq
    void coverAccent(url).then((hex) => {
      if (mine !== seq) return
      const done = { ...current, vars: hex ? accentVars(hex) : preset }
      paint(done, false)
      keep(done)
    })
  }

  update(true)
  settings.subscribe(() => update(false))
  artwork.subscribe(() => {
    if (current.accent === "artwork" && artwork.get() !== lastArt) update(false)
  })
}

// ── a colour from the cover ──────────────────────────────────────────────────

const coverCache = new Map<string, string | null>()

/**
 * The vivid colour of a cover, worked out once per address. The picture is
 * read from the app's image cache (img:, which allows the app's own pages to
 * read it); a picture the page may not read (another host without CORS)
 * gives null, and the preset stays.
 */
export async function coverAccent(url: string | null): Promise<string | null> {
  if (!url) return null
  if (coverCache.has(url)) return coverCache.get(url) ?? null
  const { cachedImage } = await import("./format")
  const hex = await new Promise<string | null>((resolve) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.decoding = "async"
    img.referrerPolicy = "no-referrer"
    const timer = setTimeout(() => resolve(null), 8000)
    img.onerror = () => {
      clearTimeout(timer)
      resolve(null)
    }
    img.onload = () => {
      clearTimeout(timer)
      try {
        const size = 32
        const canvas = document.createElement("canvas")
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext("2d")
        if (!ctx || !img.naturalWidth || !img.naturalHeight) return resolve(null)
        // YouTube's 4:3 thumbnails carry black bars above and below: the middle only.
        const crop = img.naturalWidth / img.naturalHeight < 1.5 ? 0.125 : 0
        ctx.drawImage(img, 0, img.naturalHeight * crop, img.naturalWidth, img.naturalHeight * (1 - 2 * crop), 0, 0, size, size)
        resolve(pickVivid(ctx.getImageData(0, 0, size, size).data))
      } catch {
        // A picture from elsewhere taints the canvas: no colour from it.
        resolve(null)
      }
    }
    img.src = cachedImage(url) ?? url
  })
  if (coverCache.size > 300) coverCache.delete(coverCache.keys().next().value as string)
  coverCache.set(url, hex)
  return hex
}

// ── the mini player ──────────────────────────────────────────────────────────

/**
 * The mini player draws what the main window last drew: the same theme, and
 * the same accent (with "From artwork", the cover's colour the main window
 * worked out). It follows changes as they are written.
 */
export function followStoredAppearance() {
  applyStoredAppearance()
  followSystem()
  window.addEventListener("storage", (e) => {
    if (e.key !== STORAGE_KEY) return
    const next = parseStored(e.newValue)
    if (next) paint(next, false)
  })
  // Storage events can stay away while a window is hidden: look again on showing.
  const again = () => {
    const next = readStored()
    if (next && JSON.stringify(next) !== JSON.stringify(current)) paint(next, false)
  }
  window.addEventListener("focus", again)
  document.addEventListener("visibilitychange", again)
}
