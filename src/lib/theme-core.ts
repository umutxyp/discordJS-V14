/**
 * Appearance, the parts without a page: colour arithmetic, the accent presets,
 * the palette an accent becomes in each theme, and the colour picked out of a
 * cover. Pure functions, so tests/theme.test.ts can check every contrast.
 */

export type ThemePref = "dark" | "light" | "system"
export type Theme = "dark" | "light"

export const THEMES: readonly ThemePref[] = ["dark", "light", "system"]

/** The presets, the Beatra blue first (the default). Names come from the locales (accents.<id>). */
export const ACCENTS = [
  { id: "beatra", hex: "#1f72fe" },
  { id: "purple", hex: "#7c4dff" },
  { id: "pink", hex: "#d6246e" },
  { id: "red", hex: "#d92d20" },
  { id: "orange", hex: "#f27a1a" },
  { id: "yellow", hex: "#f5c400" },
  { id: "green", hex: "#1db954" },
  { id: "teal", hex: "#0b7f8e" },
] as const

export type AccentPreset = (typeof ACCENTS)[number]["id"]
/** What Settings keeps: a preset's id, or "artwork" (the playing song's cover). */
export type AccentPref = AccentPreset | "artwork"

export const DEFAULT_ACCENT: AccentPreset = "beatra"

export function isThemePref(v: unknown): v is ThemePref {
  return v === "dark" || v === "light" || v === "system"
}
export function isAccentPref(v: unknown): v is AccentPref {
  return v === "artwork" || ACCENTS.some((a) => a.id === v)
}
export function presetHex(id: string): string {
  return (ACCENTS.find((a) => a.id === id) ?? ACCENTS[0]).hex
}

// ── colour arithmetic (sRGB, 0..255) ────────────────────────────────────────

export type RGB = [number, number, number]

export function parseHex(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function toHex([r, g, b]: RGB): string {
  const c = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")
  return `#${c(r)}${c(g)}${c(b)}`
}

/** WCAG relative luminance. */
export function luminance([r, g, b]: RGB): number {
  const lin = (v: number) => {
    const s = v / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** WCAG contrast ratio, 1..21. */
export function contrast(a: RGB, b: RGB): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

export function toHsl([r, g, b]: RGB): [number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255]
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  h *= 60
  return [h, s, l]
}

export function fromHsl(h: number, s: number, l: number): RGB {
  h = ((h % 360) + 360) % 360
  s = Math.min(1, Math.max(0, s))
  l = Math.min(1, Math.max(0, l))
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}

export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

/** The colour moved lighter (dir 1) or darker (dir -1), hue and saturation kept, until it reaches `ratio` against `bg`. */
export function towardContrast(c: RGB, bg: RGB, ratio: number, dir: 1 | -1): RGB {
  const [h, s, l0] = toHsl(c)
  let out = c.map(Math.round) as RGB
  for (let l = l0; contrast(out, bg) < ratio && l >= 0 && l <= 1; l += dir * 0.01) out = fromHsl(h, s, l).map(Math.round) as RGB
  return out
}

// ── the accent's palette ────────────────────────────────────────────────────

const WHITE: RGB = [255, 255, 255]
const INK: RGB = [17, 17, 17]
/** The darkest surface accent-coloured text sits on in the dark theme (cards, the side panel)… */
const DARK_SURFACE: RGB = [44, 44, 46]
/** …and the darkest in the light theme (the solid sidebar, cards). */
const LIGHT_SURFACE: RGB = [236, 236, 240]

/** The CSS custom properties an accent sets on the page (app.css reads them). */
export interface AccentVars {
  "--accent": string
  /** "r, g, b", for rgba(var(--accent-rgb), a). */
  "--accent-rgb": string
  "--accent-hover": string
  /** Text and icons on a filled accent (buttons, the highlighted menu item). */
  "--on-accent": string
  /** Accent-coloured text on the dark theme's surfaces, and on the light theme's. */
  "--accent-text-dark": string
  "--accent-text-light": string
  /** The second colour of the accent's gradients (the Premium crown). */
  "--accent-2": string
}

/** The Beatra blue exactly as it has always been drawn (app.css :root holds the same). */
const BEATRA: AccentVars = {
  "--accent": "#1f72fe",
  "--accent-rgb": "31, 114, 254",
  "--accent-hover": "#3a85ff",
  "--on-accent": "#ffffff",
  "--accent-text-dark": "#5aa2ff",
  "--accent-text-light": "#0b5fe0",
  "--accent-2": "#20c8f8",
}

/**
 * Everything the page needs from one accent colour. A filled accent carries
 * white text when that reads (WCAG AA, 4.5:1), dark text when the colour is
 * light (yellow, green); a colour in between is deepened until white reads.
 * Text in the accent colour is lightened (dark theme) or deepened (light
 * theme) until it reads on that theme's surfaces.
 */
export function accentVars(hex: string): AccentVars {
  if (hex.toLowerCase() === BEATRA["--accent"]) return { ...BEATRA }
  const base = parseHex(hex) ?? parseHex(BEATRA["--accent"])!
  let fill = base
  if (contrast(WHITE, base) < 4.5 && contrast(INK, base) < 6.5) fill = towardContrast(base, WHITE, 4.5, -1)
  const onAccent = contrast(WHITE, fill) >= 4.5 ? WHITE : INK
  const [h, s, l] = toHsl(fill)
  return {
    "--accent": toHex(fill),
    "--accent-rgb": fill.map(Math.round).join(", "),
    "--accent-hover": toHex(onAccent === WHITE ? mix(fill, WHITE, 0.12) : mix(fill, WHITE, 0.18)),
    "--on-accent": toHex(onAccent),
    "--accent-text-dark": toHex(towardContrast(fill, DARK_SURFACE, 4.5, 1)),
    "--accent-text-light": toHex(towardContrast(fill, LIGHT_SURFACE, 4.5, -1)),
    "--accent-2": toHex(fromHsl(h + 28, s, Math.min(0.7, l + 0.1))),
  }
}

/** Between two palettes, `t` of the way (0..1): the accent glides from one cover's colour to the next. */
export function blendVars(from: AccentVars, to: AccentVars, t: number): AccentVars {
  const out = { ...to }
  for (const key of Object.keys(to) as (keyof AccentVars)[]) {
    if (key === "--accent-rgb") continue
    if (key === "--on-accent") {
      out[key] = t < 0.5 ? from[key] : to[key]
      continue
    }
    const a = parseHex(from[key])
    const b = parseHex(to[key])
    if (a && b) out[key] = toHex(mix(a, b, t))
  }
  const fill = parseHex(out["--accent"])
  if (fill) out["--accent-rgb"] = fill.join(", ")
  return out
}

// ── a colour out of a cover ──────────────────────────────────────────────────

/**
 * The cover's most telling vivid colour, from its pixels (RGBA, as a canvas
 * gives them; a small copy is plenty). Colours are put in buckets (hue in 15°
 * steps, three bands of lightness); the bucket that is both common and
 * saturated wins. Near-white, near-black and grey pixels don't count. Null
 * for a cover with no colour to speak of (black and white, greys).
 */
export function pickVivid(pixels: ArrayLike<number>): string | null {
  const buckets = new Map<number, { n: number; score: number; r: number; g: number; b: number }>()
  let counted = 0
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 200) continue
    const rgb: RGB = [pixels[i], pixels[i + 1], pixels[i + 2]]
    const [h, s, l] = toHsl(rgb)
    counted++
    if (l < 0.12 || l > 0.9 || s < 0.28) continue
    const key = Math.floor(h / 15) * 3 + (l < 0.35 ? 0 : l < 0.62 ? 1 : 2)
    const b = buckets.get(key) ?? { n: 0, score: 0, r: 0, g: 0, b: 0 }
    // Saturated and mid-light pixels weigh most.
    const weight = s * s * (1 - Math.abs(l - 0.5) * 1.2)
    b.n++
    b.score += weight
    b.r += rgb[0]
    b.g += rgb[1]
    b.b += rgb[2]
    buckets.set(key, b)
  }
  let best: { n: number; score: number; r: number; g: number; b: number } | null = null
  for (const b of buckets.values()) if (!best || b.score > best.score) best = b
  // A speck of colour in a grey cover is not the cover's colour.
  if (!best || !counted || best.n / counted < 0.03) return null
  const [h, s, l] = toHsl([best.r / best.n, best.g / best.n, best.b / best.n])
  // Vivid enough to be an accent, never neon or muddy.
  return toHex(fromHsl(h, Math.max(0.5, Math.min(0.9, s)), Math.max(0.42, Math.min(0.58, l))))
}

// ── what is kept between starts (and shared with the mini player) ───────────

/** localStorage: the appearance the page last had, read before the first paint. */
export const STORAGE_KEY = "beatra.appearance"

export interface StoredAppearance {
  theme: ThemePref
  accent: AccentPref
  compact: boolean
  /** The accent as last drawn (with "artwork", the cover's colour then). */
  vars: AccentVars
}

export function parseStored(text: string | null): StoredAppearance | null {
  if (!text) return null
  try {
    const v = JSON.parse(text)
    if (!v || typeof v !== "object" || !isThemePref(v.theme) || !isAccentPref(v.accent)) return null
    const vars = v.vars && typeof v.vars === "object" ? v.vars : null
    const ok = vars && (Object.keys(BEATRA) as (keyof AccentVars)[]).every((k) => typeof vars[k] === "string" && /^[#0-9a-f, ]{1,20}$/i.test(vars[k]))
    return { theme: v.theme, accent: v.accent, compact: v.compact === true, vars: ok ? vars : accentVars(presetHex(v.accent)) }
  } catch {
    return null
  }
}
