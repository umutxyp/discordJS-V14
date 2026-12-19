import { listen } from "@tauri-apps/api/event"
import { ipc, type DeepLink } from "./ipc"
import { api } from "./api"
import { authStore, navigate, toast } from "./app"
import { t } from "./i18n"
import type { Track } from "./types"
import { jumpTo, playerStore, playTracks } from "../player/player"

/**
 * beatra:// links (src-tauri/src/deeplink.rs checks them first): a playlist
 * or an artist opens its page, a song plays. A link does nothing else: it
 * never changes a setting or the account.
 */

const SONG_ID = /^[a-f0-9]{20,24}$/i
const PAGE_ID = /^[a-f0-9]{24}$/i

/** The newest link acted on: each arrives by event and may be taken once more. */
let handled = 0
/** A link that came while nobody was signed in: opened after signing in. */
let waiting: DeepLink | null = null

/**
 * A song from its catalogue id: the queue first, then the Liked songs, then
 * the catalogue (one request, for this link only).
 */
async function findSong(id: string): Promise<{ track: Track; queueIndex: number } | null> {
  const queue = playerStore.get().queue
  const queueIndex = queue.findIndex((s) => s.trackId?.toLowerCase() === id)
  if (queueIndex >= 0) return { track: queue[queueIndex], queueIndex }
  const liked = await api.liked().catch(() => [] as Track[])
  const track = liked.find((s) => s.trackId?.toLowerCase() === id) ?? (await api.song(id).catch(() => null))
  return track ? { track, queueIndex: -1 } : null
}

async function open(link: DeepLink) {
  const id = link.id.toLowerCase()
  if (link.kind === "playlist" && PAGE_ID.test(id)) navigate({ name: "playlist", id })
  else if (link.kind === "artist" && PAGE_ID.test(id)) navigate({ name: "artist", id })
  else if (link.kind === "song" && SONG_ID.test(id)) {
    const found = await findSong(id)
    if (!found) {
      // Somewhere to go on from, and a word on why the song didn't start.
      navigate({ name: "search" })
      toast(t().deepLinkSongMissing)
    } else if (found.queueIndex >= 0) jumpTo(found.queueIndex)
    else playTracks([found.track], 0)
  }
}

function take(link: DeepLink | null | undefined) {
  if (!link || typeof link.seq !== "number" || link.seq <= handled) return
  handled = link.seq
  // Taken: a reload of the page doesn't open it again.
  void ipc.deepLinkTake().catch(() => {})
  const auth = authStore.get()
  if (auth.ready && auth.signedIn) void open(link)
  else waiting = link
}

/** Starts listening; called once the app has drawn its first page (main.tsx). */
export function installDeepLinks() {
  authStore.subscribe(() => {
    const auth = authStore.get()
    if (!waiting || !auth.ready || !auth.signedIn) return
    const link = waiting
    waiting = null
    void open(link)
  })
  void listen<DeepLink>("deeplink:open", ({ payload }) => take(payload)).catch(() => {})
  // The link Beatra was started with came before this page was listening.
  void ipc
    .deepLinkTake()
    .then(take)
    .catch(() => {})
}
