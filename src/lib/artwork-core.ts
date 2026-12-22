/** A YouTube video thumbnail's address, with the size in its file name. */
const YT_THUMB = /^(https:\/\/(?:i\d?\.ytimg\.com|img\.youtube\.com)\/vi(?:_webp)?\/[A-Za-z0-9_-]{11}\/)(mq|hq|sd|maxres)default(\.(?:jpg|webp))(\?.*)?$/

/**
 * The size of artwork to load for where it shows (YouTube's thumbnails come in
 * several; other covers are left as they are).
 *
 * - "lg", a big cover: mq (320px) is too soft; hq (480px) always exists, and
 *   sd (640px) or larger, when given, is already sharper and stays.
 * - "sm", a small square in a row or the player bar (at most some 60 px, so
 *   120 on a sharp screen): mq. It is 320×180 without the black bars hq has,
 *   and shows the same middle of the picture, from a third of the pixels: a
 *   list of songs holds a third of the image memory.
 */
export function artworkSize(url: string | null, size: "sm" | "lg"): string | null {
  if (!url) return null
  const m = YT_THUMB.exec(url)
  if (!m) return url
  const [, base, kind, ext, query = ""] = m
  if (size === "lg" && kind === "mq") return `${base}hqdefault${ext}${query}`
  // A signed address (?sqp=…) is for its own size only: left as it is.
  if (size === "sm" && kind !== "mq" && !query) return `${base}mqdefault${ext}`
  return url
}

/**
 * The sharpest version of a YouTube thumbnail, for the big cover in Now
 * Playing: maxres (1280×720, no black bars), which not every video has, so the
 * page falls back to the usual one when it fails to load. Null when there is
 * nothing sharper to try (other covers, signed addresses, maxres already).
 */
export function artworkLargest(url: string | null): string | null {
  if (!url) return null
  const m = YT_THUMB.exec(url)
  if (!m) return null
  const [, base, kind, ext, query] = m
  if (query || kind === "maxres") return null
  return `${base}maxresdefault${ext}`
}
