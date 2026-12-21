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
