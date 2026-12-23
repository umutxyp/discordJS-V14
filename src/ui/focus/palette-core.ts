/**
 * Focus mode's colours from a cover (no imports, so the rules are tested on
 * their own): up to four vivid colours of the picture, different enough from
 * each other to stand for the cover where it cannot be read (the Cover
 * theme's still gradient), the main one to tint the photographs, and a deep
 * shade of it for the background under everything.
 */

export interface Palette {
  /** Four colours, "#rrggbb", the cover's own first. */
  colors: [string, string, string, string]
  /** A very dark shade of the first, for the background. */
  deep: string
}

type RGB = [number, number, number]

function toHsl([r, g, b]: RGB): [number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255]
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = (max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4) * 60
  return [h, s, l]
}

function fromHsl(h: number, s: number, l: number): RGB {
  h = ((h % 360) + 360) % 360
  s = Math.min(1, Math.max(0, s))
  l = Math.min(1, Math.max(0, l))
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}

function hex([r, g, b]: RGB): string {
  const c = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")
  return `#${c(r)}${c(g)}${c(b)}`
}

/** How far apart two hues are, 0–180 degrees. */
export function hueGap(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

interface Bucket {
  n: number
  score: number
  r: number
  g: number
  b: number
}

/** A colour made right for glowing on a dark background: vivid, never neon or muddy. */
function glow(h: number, s: number, l: number): string {
  return hex(fromHsl(h, Math.max(0.5, Math.min(0.88, s)), Math.max(0.42, Math.min(0.62, l))))
}

/**
 * The palette of RGBA pixels (a small copy of the cover), or null for a cover
 * with no colour to speak of (greys, black and white). Colours count by how
 * much of the picture they cover and how saturated they are; each one kept
 * lies at least 28 degrees of hue from the others. A cover of one or two
 * colours is filled up with their neighbours on the colour wheel.
 */
export function pickPalette(pixels: ArrayLike<number>): Palette | null {
  const buckets = new Map<number, Bucket>()
  let counted = 0
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 200) continue
    const rgb: RGB = [pixels[i], pixels[i + 1], pixels[i + 2]]
    const [h, s, l] = toHsl(rgb)
    counted++
    if (l < 0.1 || l > 0.92 || s < 0.22) continue
    const key = Math.floor(h / 12)
    const b = buckets.get(key) ?? { n: 0, score: 0, r: 0, g: 0, b: 0 }
    b.n++
    b.score += s * s * (1 - Math.abs(l - 0.5) * 1.1)
    b.r += rgb[0]
    b.g += rgb[1]
    b.b += rgb[2]
    buckets.set(key, b)
  }
  const ranked = [...buckets.values()]
    .filter((b) => counted && b.n / counted >= 0.015)
    .sort((a, b) => b.score - a.score)
    .map((b) => toHsl([b.r / b.n, b.g / b.n, b.b / b.n]))
  if (!ranked.length) return null
  const kept: [number, number, number][] = []
  for (const c of ranked) {
    if (kept.length === 4) break
    if (kept.every((k) => hueGap(k[0], c[0]) >= 28)) kept.push(c)
  }
  // Fewer than four: neighbours of the main colour, on either side.
  const [h0, s0, l0] = kept[0]
  const fill = [38, -38, 76, -76, 150]
  for (let i = 0; kept.length < 4 && i < fill.length; i++) {
    const h = (h0 + fill[i] + 360) % 360
    if (kept.every((k) => hueGap(k[0], h) >= 24)) kept.push([h, s0 * 0.9, l0])
  }
  while (kept.length < 4) kept.push([h0, s0, l0])
  const colors = kept.map(([h, s, l]) => glow(h, s, l)) as Palette["colors"]
  return { colors, deep: hex(fromHsl(h0, Math.min(0.55, s0), 0.09)) }
}

/** A palette from one colour (the app's accent), for when there is no cover. */
export function paletteFrom(color: string): Palette {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim())
  const n = m ? parseInt(m[1], 16) : 0x1f72fe
  const [h, s, l] = toHsl([(n >> 16) & 255, (n >> 8) & 255, n & 255])
  return {
    colors: [glow(h, s, l), glow(h + 40, s, l + 0.04), glow(h - 45, s * 0.9, l), glow(h + 160, s * 0.7, l - 0.04)],
    deep: hex(fromHsl(h, Math.min(0.55, s), 0.09)),
  }
}
