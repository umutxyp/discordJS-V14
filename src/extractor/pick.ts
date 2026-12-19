/**
 * Which YouTube client to ask, and which of its audio streams to take.
 * Plain functions without imports, so they can be tested on their own
 * (tests/extractor.test.ts).
 */

/**
 * Answers with plain stream URLs that download in full without a
 * proof-of-origin token and need no unscrambling: tried first, without the
 * attestation. Checked against YouTube in December 2026: the whole file,
 * ranges in the middle and at the end included, downloads.
 */
export const PLAIN_CLIENT = "VISIONOS"

/**
 * The fallback: web clients whose URLs need a token for the video (see
 * extractor.ts). YouTube Music still hands out plain stream URLs; the other
 * web clients mostly answer with SABR only.
 */
export const ATTESTED_CLIENTS = ["YTMUSIC", "MWEB", "WEB"] as const

export const KNOWN_CLIENTS: readonly string[] = [PLAIN_CLIENT, ...ATTESTED_CLIENTS]

/** The clients to try, in order, leaving out one whose URL was just refused. */
export function clientOrder(skip?: string | null): string[] {
  const order = KNOWN_CLIENTS.filter((c) => c !== skip)
  // Never nothing at all: with one client left out there are always others.
  return order.length ? order : [...KNOWN_CLIENTS]
}

/**
 * A stream URL that can be downloaded as it is: HTTPS on YouTube's media
 * servers, with no `n` parameter left to transform (a URL with one is slowed
 * to a crawl unless the player script rewrites it).
 */
export function isPlainUrl(raw: string | undefined | null): boolean {
  if (!raw) return false
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return false
  }
  return url.protocol === "https:" && url.hostname.endsWith(".googlevideo.com") && !url.searchParams.has("n") && !url.searchParams.has("s")
}

export interface Candidate {
  itag: number
  /** With codecs, e.g. `audio/mp4; codecs="mp4a.40.2"`. */
  mime: string
  /** Bits per second. */
  bitrate: number
  contentLength: number
  /** Usable as it is, or after unscrambling (only where a player script is at hand). */
  usable: boolean
  /** YouTube's "stable volume" variant (dynamic range compression). */
  drc: boolean
  /** The original language track (true), a dubbed one (false), or a video with one track only (null). */
  original: boolean | null
}

export interface Want {
  prefer: "opus" | "aac"
  /** The plan's cap in kbps; 0: none. */
  maxKbps: number
  /** The stream a download already began with: taken again when it is there, so the download can carry on. */
  itag?: number | null
  size?: number | null
}

const isMp4 = (c: Candidate) => c.mime.startsWith("audio/mp4")
const isWebm = (c: Candidate) => c.mime.startsWith("audio/webm")
/** AAC-LC: the only AAC the native engine decodes (HE-AAC, itag 139, it cannot). */
const isAacLc = (c: Candidate) => isMp4(c) && c.mime.includes("mp4a.40.2")

/**
 * The audio stream to play: the original track, not a "stable volume"
 * variant, within the plan's cap (with some slack for VBR), in the codec the
 * player asked for. AAC means AAC-LC whenever there is one, even when only a
 * HE-AAC stream fits the cap: the native engine cannot decode HE-AAC.
 */
export function pickAudio<T extends Candidate>(list: readonly T[], want: Want): T | null {
  let all = list.filter((c) => c.usable && c.contentLength > 0 && (isMp4(c) || isWebm(c)))
  if (!all.length) return null

  if (want.itag) {
    const same = all.find((c) => c.itag === want.itag && (!want.size || c.contentLength === want.size))
    if (same) return same
  }

  // A dubbed track only when there is no original; a DRC variant only when there is nothing else.
  if (all.some((c) => c.original === true)) all = all.filter((c) => c.original !== false)
  if (all.some((c) => !c.drc)) all = all.filter((c) => !c.drc)

  const capBps = want.maxKbps > 0 ? want.maxKbps * 1150 : Infinity
  /** The best of a kind that fits the cap. */
  const fitting = (kind: (c: Candidate) => boolean): T | null =>
    all.filter((c) => kind(c) && c.bitrate <= capBps).sort((a, b) => b.bitrate - a.bitrate)[0] ?? null
  /** The smallest of a kind, when none fits. */
  const smallest = (kind: (c: Candidate) => boolean): T | null =>
    all.filter(kind).sort((a, b) => a.bitrate - b.bitrate)[0] ?? null

  if (want.prefer === "aac") return fitting(isAacLc) ?? smallest(isAacLc) ?? fitting(isMp4) ?? smallest(isMp4)
  return fitting(isWebm) ?? fitting(isAacLc) ?? fitting(isMp4) ?? smallest(isWebm) ?? smallest(isAacLc) ?? smallest(isMp4)
}
