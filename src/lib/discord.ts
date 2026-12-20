/**
 * "Play on Discord" (the songs here go to the Beatra bot in the voice channel
 * the listener is in) and "Listen along" (what the bot plays there comes here,
 * once). Each is one request when the listener presses the button: nothing
 * here runs on a timer. The rules live in src/lib/discord-core.ts.
 */
import { api, ApiError } from "./api"
import { authStore, dismissToast, openLink, toast } from "./app"
import { fill, t } from "./i18n"
import { createStore } from "./store"
import type { Track } from "./types"
import { handoffPayload, handoffReason, handoffSelection, listenAlongPlan, type HandoffResult } from "./discord-core"
import { pause, playerStore, playTracks, seek } from "../player/player"

/** What is under way (one at a time): the buttons show it and wait. */
export const discordBusyStore = createStore<"play" | "listen" | null>(null)

/** At most this many songs without a YouTube id yet are looked up before a handoff. */
const RESOLVE_MAX = 15

/** A failed request, said in the app's words. */
function requestFailed(e: unknown) {
  const d = t().onDiscord
  if (e instanceof ApiError) {
    if (e.voteRequired) return toast(t().voteRequired, { kind: "error" })
    if (e.status === 401) return toast(d.signIn, { kind: "error" })
    if (e.status === 429) return toast(d.tooOften, { kind: "error" })
    if (e.status === 504) return toast(d.slow)
    if (e.status === 503 || e.status === 502) return toast(d.unavailable, { kind: "error" })
    return toast(d.failed, { kind: "error" })
  }
  // No answer at all: offline, or the server is out of reach.
  toast(d.unavailable, { kind: "error" })
}

function refused(r: Extract<HandoffResult, { ok: false }>) {
  const d = t().onDiscord
  switch (handoffReason(r.code)) {
    case "notInVoice": {
      const invite = r.inviteUrl
      return toast(d.notInVoice, { kind: "error", action: invite ? { label: d.addBot, run: () => openLink(invite) } : undefined })
    }
    case "noTextChannel":
      return toast(d.noTextChannel, { kind: "error" })
    case "unavailable":
      return toast(d.unavailable, { kind: "error" })
    case "slow":
      return toast(d.slow)
    default:
      return toast(r.message || d.failed, { kind: "error" })
  }
}

/**
 * Hands songs to the bot: `"current"`, the song playing and what is still to
 * come after it; a track, that one song. On success this device goes quiet —
 * the music goes on in Discord.
 */
export async function playOnDiscord(from: "current" | Track) {
  if (discordBusyStore.get()) return
  const d = t().onDiscord
  if (!authStore.get().signedIn) {
    toast(d.signIn)
    return
  }
  const s = playerStore.get()
  const picked = from === "current" ? handoffSelection(s.queue, s.index, true) : handoffSelection([from], 0, false)
  if (!picked.tracks.length) {
    if (picked.local) toast(d.localOnly, { kind: "error" })
    return
  }
  discordBusyStore.set("play")
  const sending = toast(d.sending)
  try {
    // Catalogue songs not played yet have no YouTube id: look the first few up
    // (remembered for a month, see api.resolve). The rest go without them.
    const ids = new Map<Track, string>()
    await Promise.all(
      picked.tracks
        .slice(0, RESOLVE_MAX)
        .filter((x) => !x.videoId)
        .map((x) =>
          api.resolve(x).then(
            (id) => void (id && ids.set(x, id)),
            () => {},
          ),
        ),
    )
    const tracks = handoffPayload(picked.tracks.map((x) => (x.videoId || !ids.has(x) ? x : { ...x, videoId: ids.get(x)! })))
    if (!tracks.length) {
      dismissToast(sending)
      toast(d.failed, { kind: "error" })
      return
    }
    const r = await api.discordHandoff(tracks)
    dismissToast(sending)
    if (!r.ok) return void refused(r)
    if (playerStore.get().playing) pause()
    const parts = [fill(r.mode === "next" ? d.next : d.started, { channel: r.channel, server: r.server })]
    if (r.skipped) parts.push(fill(d.skipped, { count: r.skipped }))
    if (picked.local) parts.push(fill(d.localSkipped, { count: picked.local }))
    toast(parts.join(" · "), { kind: "success" })
  } catch (e) {
    dismissToast(sending)
    requestFailed(e)
  } finally {
    discordBusyStore.set(null)
  }
}

/**
 * Copies what the bot plays in the listener's voice channel into the queue
 * (its song where it is, then what it plays next) and plays it here. A
 * one-off copy: the two go their own ways afterwards.
 */
export async function listenAlong() {
  if (discordBusyStore.get()) return
  const d = t().onDiscord
  if (!authStore.get().signedIn) {
    toast(d.signIn)
    return
  }
  discordBusyStore.set("listen")
  try {
    const session = await api.discordSession()
    if (!session) {
      toast(d.nothingThere)
      return
    }
    const plan = listenAlongPlan(session)
    playTracks(plan.tracks, 0)
    if (plan.start > 0) seek(plan.start)
    // Paused there: it waits here too, at the same spot.
    if (!session.playing) pause()
    toast(fill(d.listening, { channel: session.channel, server: session.server }), { kind: "success" })
  } catch (e) {
    requestFailed(e)
  } finally {
    discordBusyStore.set(null)
  }
}
