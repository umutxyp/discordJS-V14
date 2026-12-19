/**
 * Which YouTube upload is the song another service listed. No imports (types
 * only), so the scoring is tested on its own (tests/import-match.test.ts).
 *
 * Each candidate is scored on its title (the song's own name, without
 * "(feat. …)", "[Remastered]" and the like), its artist (the channel, or the
 * "Artist - Title" a video's name often carries) and its length (within 10%
 * of the source's). The label's own audio (YouTube Music's "Topic" uploads)
 * is preferred; live takes, covers, karaoke, remixes and sped-up edits are
 * pushed down unless the source's title asks for them.
 */

import type { Candidate, MatchResult, SourceTrack } from "./types"

/** A best score from here is taken without asking. */
export const MATCHED = 0.8
/** From here to MATCHED the listener chooses; below it, "not found". */
export const UNCERTAIN = 0.5
/** Candidates kept for the listener to choose from. */
const KEEP = 5

/** Lower case, no accents or punctuation: "Beyoncé & JAY-Z" → "beyonce and jay z". */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ß/g, "ss")
    .replace(/æ/g, "ae")
    .replace(/œ/g, "oe")
    .replace(/[øǿ]/g, "o")
    .replace(/ł/g, "l")
    .replace(/đ/g, "d")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[&+]/g, " and ")
    .replace(/['’`´]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
}

const VERSION = /\b(remaster(ed)?|re-?master|remix|mix|edit|version|live|acoustic|instrumental|karaoke|cover|demo|mono|stereo|deluxe|bonus|single|extended|original|radio|explicit|clean|feat|ft|featuring|with|from|sped|slowed|reverb|nightcore|official|audio|video|lyrics?|visuali[sz]er|mv|hd|hq|4k)\b/i
const FEAT = /\s+[([]?\s*(?:feat\.?|ft\.?|featuring)\s+[^)\]]*[)\]]?/gi

/**
 * A title without what only describes the recording: bracketed parts,
 * "feat." credits and a " - Remastered 2011" tail. Readable text (for the
 * search) — `normalize` it to compare.
 */
export function bareTitle(title: string): string {
  let t = title.replace(FEAT, " ")
  t = t.replace(/\s*[([{【「][^)\]}】」]*[)\]}】」]/g, (part) => (VERSION.test(part) ? " " : part))
  t = t.replace(/\s+[-–—|]\s+([^-–—|]*)$/, (all, tail: string) => (VERSION.test(tail) ? "" : all))
  t = t.replace(/\s+/g, " ").trim()
  return t || title.trim()
}

/** "Daft Punk, Pharrell Williams & Nile Rodgers" → each artist, normalized. */
export function splitArtists(artist: string): string[] {
  return artist
    .split(/\s*(?:,|;|&|\/|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bx\b|\band\b|\bwith\b|\bvs\.?\b)\s*/i)
    .map(normalize)
    .filter(Boolean)
}

/** What to type into YouTube's search for this song. */
export function searchQuery(src: SourceTrack): string {
  const artist = src.artist.split(/\s*,\s*/)[0] ?? ""
  // A version the source asks for ("Live", "Acoustic") is searched for as such.
  const wanted = FLAGS.some((f) => f.test(normalize(src.title)))
  const title = wanted ? src.title.replace(FEAT, " ").replace(/[()[\]{}]/g, " ") : bareTitle(src.title)
  return `${artist} ${title}`.replace(/\s+/g, " ").trim().slice(0, 150)
}

function tokens(text: string): string[] {
  return text.split(" ").filter(Boolean)
}

function dice<T>(a: T[], b: T[]): number {
  if (!a.length || !b.length) return 0
  const pool = new Map<T, number>()
  for (const x of b) pool.set(x, (pool.get(x) ?? 0) + 1)
  let common = 0
  for (const x of a) {
    const n = pool.get(x)
    if (n) {
      common++
      pool.set(x, n - 1)
    }
  }
  return (2 * common) / (a.length + b.length)
}

function bigrams(text: string): string[] {
  const s = text.replace(/ /g, "")
  if (s.length < 2) return s ? [s] : []
  const out: string[] = []
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2))
  return out
}

/** 0…1: the same words (or, for scripts without spaces, the same letters). */
export function similarity(a: string, b: string): number {
  if (!a || !b) return 0
  if (a === b) return 1
  const ta = tokens(a)
  const tb = tokens(b)
  let s = Math.max(dice(ta, tb), 0.95 * dice(bigrams(a), bigrams(b)))
  // Every word of the one is in the other ("get lucky" in "get lucky radio"): close.
  const setB = new Set(tb)
  if (ta.length && ta.every((w) => setB.has(w))) s = Math.max(s, 0.86)
  return s
}

/** Versions nobody asked for, unless the source's own title says so. */
const FLAGS: RegExp[] = [
  /\b(live|concert|en vivo|ao vivo|canli|en directo|dal vivo)\b/,
  /\b(cover|tribute|originally performed|in the style of|made famous|as made famous)\b/,
  /\b(karaoke|backing track|minus one|sing along)\b/,
  /\binstrumental\b/,
  /\b(remix|rmx|bootleg|mashup|vip mix)\b/,
  /\b(sped up|speed up|slowed|reverb|nightcore|daycore|8d audio|8d)\b/,
  /\b(acoustic|unplugged)\b/,
  /\b(8 bit|lullaby|lullabies|piano version|string quartet|music box|kids version)\b/,
  /\b(reaction|tutorial|lesson|how to play|guitar cover|drum cover|piano cover|bass cover)\b/,
  /\b(extended|extended mix|loop|1 hour|10 hours)\b/,
]

function durationScore(src: number, cand: number): { score: number; off: boolean } {
  if (!src || !cand) return { score: 0.6, off: false }
  const r = Math.abs(src - cand) / src
  if (r <= 0.03) return { score: 1, off: false }
  if (r <= 0.1) return { score: 1 - ((r - 0.03) / 0.07) * 0.4, off: false }
  return { score: Math.max(0, 0.6 - (r - 0.1) * 3), off: true }
}

/** 0…1: how surely this upload is that song. */
export function scoreCandidate(src: SourceTrack, c: Candidate): number {
  const srcTitle = normalize(bareTitle(src.title))
  const candFull = normalize(bareTitle(c.title))
  // A video's name often reads "Artist - Title" (or "Title - Artist").
  const dash = /\s+[-–—|]\s+/.exec(c.title)
  const before = dash ? normalize(bareTitle(c.title.slice(0, dash.index))) : ""
  const after = dash ? normalize(bareTitle(c.title.slice(dash.index + dash[0].length))) : ""
  const title = Math.max(similarity(srcTitle, candFull), similarity(srcTitle, after), similarity(srcTitle, before))

  const artists = splitArtists(src.artist)
  let artist = 0
  if (artists.length) {
    const candArtist = normalize(c.artist.replace(/\s+-\s+topic$/i, ""))
    const where = `${candArtist} ${normalize(c.title)}`
    const setWhere = new Set(tokens(where))
    artists.forEach((a, i) => {
      const words = tokens(a)
      const all = words.every((w) => setWhere.has(w)) || ` ${where} `.includes(` ${a} `)
      const s = all ? 1 : Math.max(similarity(a, candArtist), dice(words, tokens(where)))
      artist = Math.max(artist, i === 0 ? s : s * 0.85)
    })
  }

  const d = durationScore(src.duration, c.duration)
  let score = artists.length ? 0.5 * title + 0.3 * artist + 0.2 * d.score : 0.75 * title + 0.25 * d.score

  const srcText = normalize(`${src.title} ${src.album ?? ""}`)
  const candText = normalize(`${c.title} ${c.artist} ${c.album ?? ""}`)
  for (const flag of FLAGS) {
    const inCand = flag.test(candText)
    const inSrc = flag.test(srcText)
    if (inCand && !inSrc) score *= 0.5
    // The source asked for that version ("Live", "Acoustic"): the studio one is second best.
    else if (inSrc && !inCand) score *= 0.85
  }

  if (c.videoType === "ATV") score += 0.06
  else if (c.videoType === "OMV") score += 0.03
  else if (/\bofficial (audio|video|music video)\b/.test(normalize(c.title))) score += 0.02
  if (/\s-\stopic$/i.test(c.artist)) score += 0.03

  // Off by more than 10% in length, or another title: never taken without asking.
  if (d.off) score = Math.min(score, MATCHED - 0.06)
  if (title < 0.5) score = Math.min(score, UNCERTAIN)
  if (artists.length && artist < 0.5) score = Math.min(score, MATCHED - 0.06)
  return Math.max(0, Math.min(1, score))
}

/** The candidates ranked, and whether the best one can be taken as it is. */
export function classify(src: SourceTrack, candidates: Candidate[]): MatchResult {
  const seen = new Set<string>()
  const scored: { c: Candidate; s: number }[] = []
  for (const c of candidates) {
    if (seen.has(c.videoId)) continue
    seen.add(c.videoId)
    scored.push({ c, s: scoreCandidate(src, c) })
  }
  scored.sort((a, b) => b.s - a.s)
  const best = scored[0]?.s ?? 0
  return {
    status: best >= MATCHED ? "matched" : best >= UNCERTAIN ? "uncertain" : "notfound",
    candidates: scored.slice(0, KEEP).map((x) => x.c),
    score: best,
  }
}

/** For the session's cache: the same song asked twice is searched once. */
export function matchKey(src: SourceTrack): string {
  return `${normalize(src.artist)}|${normalize(src.title)}`
}
