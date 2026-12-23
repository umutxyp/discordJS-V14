/**
 * The pixel work behind focus mode's Cover theme (no imports, so it is tested
 * on its own): a cover drawn very small is blurred into soft fields of its
 * own colours, given a little more saturation and kept dark enough for white
 * text, and, for the layers that drift over the first, faded out towards its
 * edges so no layer ever shows a border. Done once per song on a few thousand
 * pixels; the screen then only moves and fades the result (transforms and
 * opacity), it never blurs anything itself.
 */

/** One pass of a box blur of radius `r` along rows (`horizontal`) or columns, edges held. */
function boxPass(src: Uint8ClampedArray, out: Uint8ClampedArray, w: number, h: number, r: number, horizontal: boolean) {
  const lines = horizontal ? h : w
  const len = horizontal ? w : h
  const step = horizontal ? 4 : w * 4
  const span = 2 * r + 1
  for (let line = 0; line < lines; line++) {
    const base = horizontal ? line * w * 4 : line * 4
    for (let c = 0; c < 4; c++) {
      // The running sum over the window, with the edge pixel standing in beyond the ends.
      let sum = 0
      for (let k = -r; k <= r; k++) sum += src[base + Math.min(len - 1, Math.max(0, k)) * step + c]
      for (let i = 0; i < len; i++) {
        out[base + i * step + c] = sum / span
        const add = Math.min(len - 1, i + r + 1)
        const drop = Math.max(0, i - r)
        sum += src[base + add * step + c] - src[base + drop * step + c]
      }
    }
  }
}

/** A box blur `passes` times over (three come close to a gaussian), in place. */
export function blur(px: Uint8ClampedArray, w: number, h: number, r: number, passes = 3) {
  if (r < 1 || w < 1 || h < 1) return
  const tmp = new Uint8ClampedArray(px.length)
  for (let p = 0; p < passes; p++) {
    boxPass(px, tmp, w, h, r, true)
    boxPass(tmp, px, w, h, r, false)
  }
}

export interface Grade {
  /** 1 leaves the colours as they are; 1.4 is 40 % more saturated. */
  saturation: number
  /** The lightest any pixel may be (0–1 of white), so white text over it reads. */
  ceiling: number
  /** The darkest (0–1), so a black cover still shows some colour. */
  floor: number
}

/**
 * More saturation, and the lightness kept between `floor` and `ceiling`, in
 * place: the darks lifted a little, the lights eased under the ceiling with a
 * soft knee, so the colours stay the cover's and the brightest field still
 * leaves white text room.
 */
export function grade(px: Uint8ClampedArray, { saturation, ceiling, floor }: Grade) {
  const top = ceiling * 255
  const bottom = floor * 255
  const knee = top * 0.7
  for (let i = 0; i < px.length; i += 4) {
    let r = px[i]
    let g = px[i + 1]
    let b = px[i + 2]
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
    r = l + (r - l) * saturation
    g = l + (g - l) * saturation
    b = l + (b - l) * saturation
    let target = bottom + l * (1 - floor)
    if (target > knee) target = knee + (top - knee) * (1 - Math.exp(-(target - knee) / (top - knee)))
    if (l < 0.5) {
      px[i] = px[i + 1] = px[i + 2] = target
      continue
    }
    const k = target / l
    px[i] = r * k
    px[i + 1] = g * k
    px[i + 2] = b * k
  }
}

/**
 * The alpha falls from full at `inner` (0–1 of the half-size, from the
 * middle) to nothing at `outer`, smoothly, in place: a layer that drifts and
 * turns over the others without ever showing its edge.
 */
export function fadeEdges(px: Uint8ClampedArray, w: number, h: number, inner: number, outer: number) {
  const cx = (w - 1) / 2
  const cy = (h - 1) / 2
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot((x - cx) / (w / 2), (y - cy) / (h / 2))
      const t = Math.min(1, Math.max(0, (d - inner) / (outer - inner)))
      const keep = 1 - t * t * (3 - 2 * t)
      const i = (y * w + x) * 4 + 3
      px[i] = px[i] * keep
    }
  }
}
