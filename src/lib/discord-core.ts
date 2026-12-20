/**
 * "Play on Discord" and "Listen along", the parts without side effects (so
 * they can be tested): which songs go to the bot, what the server's answers
 * mean, and what a listen-along copies into the queue. src/lib/discord.ts
 * does the requests and the toasts.
 */
import type { Track } from "./types"

/** The most songs one handoff carries (the server's limit too). */
export const HANDOFF_MAX = 50

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

/** One song as the server takes it: only what the bot needs to find and show it. */
export interface HandoffTrack {
  videoId: string
  title: string
  artist: string | null
  duration: number
}

/**
 * The songs a handoff is made of, in play order: `from` (the one playing, or
 * the one picked) and, for the one playing, what is still to come after it.
 * The listener's own files never leave the device: they are left out and
 * counted. Songs without a YouTube id yet are kept: the caller resolves them
 * (or drops them) before sending.
 */
export function handoffSelection(queue: Track[], index: number, withUpcoming: boolean): { tracks: Track[]; local: number } {
  const picked = index >= 0 && index < queue.length ? (withUpcoming ? queue.slice(index) : [queue[index]]) : []
  const tracks: Track[] = []
  let local = 0
  for (const t of picked) {
    if (t.localId) local++
    else if (tracks.length < HANDOFF_MAX) tracks.push(t)
  }
  return { tracks, local }
}

/** The request body's songs: those with a YouTube id, at most HANDOFF_MAX, fields bounded like the server checks them. */
export function handoffPayload(tracks: Track[]): HandoffTrack[] {
  const out: HandoffTrack[] = []
  for (const t of tracks) {
    if (!t.videoId || !VIDEO_ID.test(t.videoId)) continue
    const title = t.title.trim().slice(0, 200)
    if (!title) continue
    const duration = Number.isFinite(t.duration) && t.duration > 0 && t.duration < 86400 ? Math.round(t.duration) : 0
    out.push({ videoId: t.videoId, title, artist: t.artist ? t.artist.trim().slice(0, 200) || null : null, duration })
    if (out.length >= HANDOFF_MAX) break
  }
  return out
}

export type HandoffResult =
  | { ok: true; server: string; channel: string; mode: "started" | "next"; added: number; skipped: number }
  | { ok: false; code: string; message: string | null; inviteUrl: string | null }

const CODE = /^[a-z0-9_]{1,40}$/
const INVITE_PREFIX = "https://discord.com/oauth2/authorize?"

/** Text from the server, one line and bounded: names can hold anything. */
function line(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : ""
}

const count = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= HANDOFF_MAX ? v : 0)

/** The server's answer to a handoff (POST /api/desktop/v1/discord/handoff), checked. */
export function parseHandoff(data: any): HandoffResult {
  if (data?.ok === true) {
    return {
      ok: true,
      server: line(data.guildName, 100),
      channel: line(data.channelName, 100),
      mode: data.mode === "next" ? "next" : "started",
      added: count(data.added),
      skipped: count(data.skipped),
    }
  }
  const code = typeof data?.code === "string" && CODE.test(data.code) ? data.code : "failed"
  const invite = typeof data?.inviteUrl === "string" && data.inviteUrl.startsWith(INVITE_PREFIX) && data.inviteUrl.length < 400 ? data.inviteUrl : null
  return { ok: false, code, message: line(data?.message, 400) || null, inviteUrl: invite }
}

/**
 * Which of the app's own sentences explains a refusal. `bot`: the bot's own
 * sentence (in the listener's language) is the better one, when it sent one —
 * it names the channel, the role or the limit.
 */
export function handoffReason(code: string): "notInVoice" | "noTextChannel" | "unavailable" | "slow" | "bot" {
  switch (code) {
    case "not_in_voice":
      return "notInVoice"
    case "no_text_channel":
      return "noTextChannel"
    case "bot_unavailable":
      return "unavailable"
    case "timeout":
      return "slow"
    default:
      return "bot"
  }
}

export interface DiscordSession {
  server: string
  channel: string
  current: Track
  /** Seconds into the current song. */
  position: number
  playing: boolean
  upNext: Track[]
}

/**
 * The server's answer to "what is the bot playing where I am" (GET
 * /api/desktop/v1/discord/session), checked; null when it plays nowhere the
 * listener is. `normalize` turns the server's song shape into a Track.
 */
export function parseSession(data: any, normalize: (raw: unknown) => Track | null): DiscordSession | null {
  const s = data?.session
  if (!s || typeof s !== "object") return null
  const current = normalize(s.current)
  if (!current) return null
  const upNext = (Array.isArray(s.upNext) ? s.upNext : []).slice(0, HANDOFF_MAX).map(normalize).filter(Boolean) as Track[]
  const raw = Number(s.position)
  const max = current.duration > 0 ? current.duration : 6 * 3600
  return {
    server: line(s.guildName, 100),
    channel: line(s.channelName, 100),
    current,
    position: Number.isFinite(raw) && raw > 0 ? Math.min(Math.floor(raw), max) : 0,
    playing: s.isPlaying !== false,
    upNext,
  }
}

/**
 * What a listen-along puts in the queue and where it starts: the bot's song
 * where the bot is (a little ahead, for the time the download takes; from the
 * top when that is only a few seconds in), then what it plays next. A song
 * that is about to end is left out when there is a next one to start with.
 * The listener's own songs never come from Discord, so none are local.
 */
export function listenAlongPlan(session: Pick<DiscordSession, "position" | "current" | "upNext">, leadSec = 2): { tracks: Track[]; start: number } {
  const duration = session.current.duration
  const at = session.position + leadSec
  if (duration > 0 && at > duration - 10) {
    if (session.upNext.length) return { tracks: session.upNext, start: 0 }
    return { tracks: [session.current], start: 0 }
  }
  return { tracks: [session.current, ...session.upNext], start: session.position < 5 ? 0 : at }
}
