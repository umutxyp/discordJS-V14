import { createStore } from "../../lib/store"
import { ipc } from "../../lib/ipc"
import { cachedImage } from "../../lib/format"
import { paletteFrom, pickPalette, type Palette } from "./palette-core"
import { blur, fadeEdges, grade } from "./ambient-core"
import dawnPhoto from "../../assets/focus/dawn.webp"
import dawnThumb from "../../assets/focus/dawn-thumb.webp"
import cityPhoto from "../../assets/focus/city.webp"
import cityThumb from "../../assets/focus/city-thumb.webp"
import milkywayPhoto from "../../assets/focus/milkyway.webp"
import milkywayThumb from "../../assets/focus/milkyway-thumb.webp"

/**
 * Focus mode's choices (its theme and the clock's font), kept on this
 * computer, and what the themes draw from: the cover (its colours, and the
 * soft fields of the Cover theme), three photographs that come with the app
 * and the listener's own picture.
 */

/** The six themes, in the order T steps through them. */
export const FOCUS_THEMES = ["ambient", "dawn", "city", "milkyway", "flip", "minimal"] as const
export type FocusTheme = (typeof FOCUS_THEMES)[number]
/** What can be behind the clock: a theme, or the listener's own picture. */
export type FocusBackdrop = FocusTheme | "picture"

/** The photographs (src/assets/focus/CREDITS.md: public domain or CC0). Each is fetched only when chosen. */
export const PHOTOS = {
  dawn: { src: dawnPhoto, thumb: dawnThumb, credit: "NPS" },
  city: { src: cityPhoto, thumb: cityThumb, credit: "Andrew Gosine" },
  milkyway: { src: milkywayPhoto, thumb: milkywayThumb, credit: "NPS / Jacob W. Frank" },
} as const
export type PhotoTheme = keyof typeof PHOTOS
export const isPhoto = (theme: FocusBackdrop): theme is PhotoTheme => theme in PHOTOS

export const FOCUS_FONTS = ["system", "serif", "mono", "poster", "soft", "thin"] as const
export type FocusFont = (typeof FOCUS_FONTS)[number]

export interface FocusPrefs {
  theme: FocusBackdrop
  font: FocusFont
}

const KEY = "beatra.focus"
const DEFAULTS: FocusPrefs = { theme: "ambient", font: "system" }

function read(): FocusPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null")
    return {
      theme: (FOCUS_THEMES as readonly string[]).includes(raw?.theme) || raw?.theme === "picture" ? raw.theme : DEFAULTS.theme,
      font: (FOCUS_FONTS as readonly string[]).includes(raw?.font) ? raw.font : DEFAULTS.font,
    }
  } catch {
    return DEFAULTS
  }
}

export const focusPrefs = createStore<FocusPrefs>(typeof localStorage === "undefined" ? DEFAULTS : read())

export function setFocusPrefs(patch: Partial<FocusPrefs>) {
  focusPrefs.set((p) => ({ ...p, ...patch }))
  try {
    localStorage.setItem(KEY, JSON.stringify(focusPrefs.get()))
  } catch {
    // Private mode or full: the choice holds for this session.
  }
}

/** The listener's own picture (a data: URL from Rust), undefined until asked. */
export const focusPicture = createStore<string | null | undefined>(undefined)

/** Asks Rust once for the picture kept before. */
export function loadFocusPicture() {
  if (focusPicture.get() !== undefined) return
  focusPicture.set(null)
  void ipc
    .focusPictureGet()
    .then((url) => focusPicture.set(typeof url === "string" && url.startsWith("data:image/jpeg;base64,") ? url : null))
    .catch(() => {})
}

/** The accent's colour as the page has it (theme.ts writes it on <html>). */
function accentHex(): string {
  const v = typeof document === "undefined" ? "" : getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()
  return /^#[0-9a-f]{6}$/i.test(v) ? v : "#1f72fe"
}

const palettes = new Map<string, Palette | null>()

/** The palette of a cover, worked out once per address (null: none to read, or no colour in it). */
export function coverPalette(url: string | null): Promise<Palette> {
  const fallback = () => paletteFrom(accentHex())
  if (!url) return Promise.resolve(fallback())
  if (palettes.has(url)) return Promise.resolve(palettes.get(url) ?? fallback())
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.decoding = "async"
    img.referrerPolicy = "no-referrer"
    const done = (p: Palette | null) => {
      if (palettes.size > 200) palettes.delete(palettes.keys().next().value as string)
      palettes.set(url, p)
      resolve(p ?? fallback())
    }
    img.onerror = () => done(null)
    img.onload = () => {
      try {
        const size = 40
        const canvas = document.createElement("canvas")
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext("2d", { willReadFrequently: true })
        if (!ctx || !img.naturalWidth) return done(null)
        // YouTube's 4:3 thumbnails carry black bars above and below: the middle only.
        const crop = img.naturalWidth / img.naturalHeight < 1.5 && img.naturalWidth !== img.naturalHeight ? 0.125 : 0
        ctx.drawImage(img, 0, img.naturalHeight * crop, img.naturalWidth, img.naturalHeight * (1 - 2 * crop), 0, 0, size, size)
        done(pickPalette(ctx.getImageData(0, 0, size, size).data))
      } catch {
        // A picture from elsewhere taints the canvas: the accent's colours.
        done(null)
      }
    }
    img.src = cachedImage(url) ?? url
  })
}

/** The Cover theme's two pictures of one cover: the whole field, and the same with its edges faded out. */
export interface AmbientArt {
  base: string
  soft: string
}

/** The last cover's fields, for Customise's small picture of the theme. */
export const lastAmbient = createStore<AmbientArt | null>(null)

const ambients = new Map<string, AmbientArt | null>()

/** Size of the cover as it is blurred: small on purpose, the screen draws it large (and smooth). */
const AMBIENT_SIZE = 72

/**
 * A cover made into the Cover theme's soft fields, once per address: drawn
 * at AMBIENT_SIZE, blurred three times, graded (ambient-core.ts), saved as
 * two small PNGs. null where the picture cannot be read (a canvas it taints).
 */
export function ambientArt(url: string | null): Promise<AmbientArt | null> {
  if (!url) return Promise.resolve(null)
  if (ambients.has(url)) return Promise.resolve(ambients.get(url) ?? null)
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.decoding = "async"
    img.referrerPolicy = "no-referrer"
    const done = (art: AmbientArt | null) => {
      if (ambients.size > 60) ambients.delete(ambients.keys().next().value as string)
      ambients.set(url, art)
      if (art) lastAmbient.set(art)
      resolve(art)
    }
    img.onerror = () => done(null)
    img.onload = () => {
      try {
        const size = AMBIENT_SIZE
        const canvas = document.createElement("canvas")
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext("2d", { willReadFrequently: true })
        if (!ctx || !img.naturalWidth) return done(null)
        const crop = img.naturalWidth / img.naturalHeight < 1.5 && img.naturalWidth !== img.naturalHeight ? 0.125 : 0
        ctx.drawImage(img, 0, img.naturalHeight * crop, img.naturalWidth, img.naturalHeight * (1 - 2 * crop), 0, 0, size, size)
        const data = ctx.getImageData(0, 0, size, size)
        blur(data.data, size, size, 3, 3)
        grade(data.data, { saturation: 1.7, ceiling: 0.8, floor: 0.05 })
        ctx.putImageData(data, 0, 0)
        const base = canvas.toDataURL("image/png")
        fadeEdges(data.data, size, size, 0.18, 0.98)
        ctx.putImageData(data, 0, 0)
        done({ base, soft: canvas.toDataURL("image/png") })
      } catch {
        done(null)
      }
    }
    img.src = cachedImage(url) ?? url
  })
}
