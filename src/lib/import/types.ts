/**
 * Shapes shared by the playlist import (src/lib/import, src/ui/ImportDialog.tsx).
 * Types only, so the pure modules that use them stay testable on their own.
 */

/** One song as another service listed it. */
export interface SourceTrack {
  title: string
  /** All artists, as the source wrote them ("" when it gave none). */
  artist: string
  album?: string
  /** Seconds; 0 when the source did not say. */
  duration: number
  /** Known already (a YouTube playlist, a YouTube link in a list): no search needed. */
  videoId?: string
  /** Artwork the source gave (YouTube's), shown and saved with the song. */
  artwork?: string | null
  /** The recording's ISRC, when the source gave one (Deezer). */
  isrc?: string
}

/** One playlist found in a file (an export may hold several). */
export interface SourceList {
  name: string
  tracks: SourceTrack[]
  /** Songs past the import's cap, left out. */
  dropped: number
  /** The account's saved songs (Spotify's YourLibrary.json), which have no name of their own. */
  liked?: boolean
}

export type FileFormat = "exportify" | "csv" | "spotify-json" | "json" | "itunes-xml" | "apple-txt" | "m3u" | "text"

export interface ParsedFile {
  format: FileFormat
  lists: SourceList[]
}

/** A YouTube video that could be the song. */
export interface Candidate {
  videoId: string
  title: string
  artist: string
  album?: string
  /** Seconds; 0 when unknown. */
  duration: number
  /** YouTube Music's kind of upload: "ATV" (the label's audio), "OMV" (official video), "UGC" (anyone's), … */
  videoType?: string
  thumbnail?: string | null
}

export type MatchStatus = "matched" | "uncertain" | "notfound"

export interface MatchResult {
  status: MatchStatus
  /** Best first; at most a handful. */
  candidates: Candidate[]
  /** The best candidate's score, 0…1. */
  score: number
}
