/**
 * What one play tells Beatra (POST /api/web-player/track-played, sent from
 * src-tauri/src/plays.rs, which queues it on disk until it is through).
 *
 * A play ends one of three ways: the song finished (natural end, crossfade,
 * an outro skipped), the listener skipped it (Next, another song), or the
 * app quit while it played. Quitting is not a skip: the song counts as heard
 * up to where it was. The server counts a play from 10 s heard; a skip under
 * that is a short skip.
 */

import type { Track } from "./types"

export type PlayEnd = "finished" | "skipped" | "quit"

/** One play, as plays.rs takes it. */
export interface PlayReport {
  /** This play's own id: the queue keeps it once, and a quit does not report it twice. */
  id: string
  videoId: string
  title: string
  artist: string
  duration: number
  listenSec: number
  skipped: boolean
  skipPosition: number
  sessionId: string
  /** Picked by the radio, not by the listener: weighs less as taste. */
  radio: boolean
  /** The catalogue song, so the play joins it rather than an off-catalogue copy. */
  songId: string | null
  /** Repeat one: the same song again, stored as a loop rather than a new play. */
  loop: boolean
  /** "Not for me" already told the server (feedback): the skip is not written twice. */
  notForMe: boolean
}

/** The listening of the song on the deck, as the player counts it. */
export interface Listening {
  id: string
  track: Track | null
  seconds: number
  loop: boolean
  notForMe: boolean
}

/** The server's catalogue ids are 24-hex Mongo ObjectIds; anything else is not sent. */
const OBJECT_ID = /^[a-f0-9]{24}$/i

/** The song's catalogue id, when it has one (trackId first, the one Beatra's song links use). */
export function catalogueId(t: Pick<Track, "trackId" | "songId">): string | null {
  for (const id of [t.trackId, t.songId]) if (id && OBJECT_ID.test(id)) return id.toLowerCase()
  return null
}

/**
 * The report for a listening, or null when there is nothing to tell: not one
 * second heard, no video id, or one of the listener's own files (Beatra never
 * learns what is on their disk).
 */
export function playReport(l: Listening, end: PlayEnd, position: number, sessionId: string): PlayReport | null {
  const t = l.track
  if (!t?.videoId || t.localId || !(l.seconds >= 1)) return null
  return {
    id: l.id,
    videoId: t.videoId,
    title: t.title,
    artist: t.artist || "",
    duration: t.duration,
    listenSec: Math.round(l.seconds),
    skipped: end === "skipped",
    skipPosition: Math.round(Number.isFinite(position) && position > 0 ? position : 0),
    sessionId,
    radio: t.radio === true,
    songId: catalogueId(t),
    loop: l.loop,
    // Only a skip is written twice; a song that ended meanwhile has none.
    notForMe: l.notForMe && end === "skipped",
  }
}
