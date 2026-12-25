import { createStore } from "../lib/store"
import { api, cacheKeys } from "../lib/api"
import { onStale, onWipe, peek, subscribe } from "../lib/cache"
import { addLayer } from "../lib/app"
import { playerStore } from "../player/player"
import type { PlaylistSummary, Track } from "../lib/types"

/** Layout state of the main window. */
export const uiStore = createStore({
  panel: null as null | "queue" | "lyrics",
  nowPlaying: false,
})

export function togglePanel(panel: "queue" | "lyrics") {
  uiStore.set((s) =>
    // Now Playing hides the side panel: asked for from over it, the panel
    // takes its place (rather than switching off one that cannot be seen).
    s.nowPlaying ? { ...s, nowPlaying: false, panel } : { ...s, panel: s.panel === panel ? null : panel },
  )
}

export function setNowPlaying(open: boolean) {
  uiStore.set((s) => (s.nowPlaying === open ? s : { ...s, nowPlaying: open }))
}

// Going to a page (an artist named in Now Playing, a shortcut) closes Now
// Playing, so the page shows; Back closes it before leaving the page.
addLayer({ isOpen: () => uiStore.get().nowPlaying, close: () => setNowPlaying(false) })
// No song left to show (the queue cleared, signed out): Now Playing closes for
// good, so it does not spring open again with a later song and the side panel
// it hides comes back. A new list passes through "no song" for a moment before
// its first song loads (playTracks): only a lasting one counts.
playerStore.subscribe(() => {
  if (playerStore.get().index >= 0 || !uiStore.get().nowPlaying) return
  queueMicrotask(() => {
    if (playerStore.get().index < 0) setNowPlaying(false)
  })
})

/** The listener's playlists — shown in the sidebar and in "Add to playlist". */
export const myPlaylistsStore = createStore<PlaylistSummary[] | null>(peek<PlaylistSummary[]>(cacheKeys.playlists()) ?? null)
subscribe(cacheKeys.playlists(), (v) => myPlaylistsStore.set(v as PlaylistSummary[]))
onWipe(() => myPlaylistsStore.set(null))
// Created, renamed, deleted or a song added somewhere: the list follows at once.
onStale((prefix) => {
  if (cacheKeys.playlists().startsWith(prefix)) void loadMyPlaylists()
})
if (typeof window !== "undefined") {
  // Edits made elsewhere (the website, another device) show up on return.
  window.addEventListener("focus", () => void loadMyPlaylists())
}

/** The list could not be loaded and none is saved: shown as an error, never as "no playlists". */
export const myPlaylistsFailedStore = createStore(false)
let playlistRetries = 0
let playlistRetry: ReturnType<typeof setTimeout> | undefined

export async function loadMyPlaylists() {
  try {
    myPlaylistsStore.set(await api.myPlaylists())
    myPlaylistsFailedStore.set(false)
    playlistRetries = 0
  } catch {
    if (myPlaylistsStore.get()) return
    myPlaylistsFailedStore.set(true)
    // A moment later (the app was still starting, the network blinked): try again, a few times.
    if (playlistRetries < 3) {
      playlistRetries++
      clearTimeout(playlistRetry)
      playlistRetry = setTimeout(() => void loadMyPlaylists(), 3000 * playlistRetries)
    }
  }
}

/** The context menu that is open, if any. */
export interface MenuState {
  x: number
  y: number
  track: Track
  key: string
  /** Opened from a button: its top edge, where the menu opens upwards from when it does not fit below. */
  above?: number
  /** In the listener's own playlist: takes the song out of it. */
  onRemove?: () => void
}

export const menuStore = createStore<MenuState | null>(null)
addLayer({ isOpen: () => !!menuStore.get(), close: () => menuStore.set(null) })

export function openTrackMenu(e: { clientX: number; clientY: number; preventDefault(): void }, track: Track, key: string, above?: number, onRemove?: () => void) {
  e.preventDefault()
  menuStore.set({ x: e.clientX, y: e.clientY, track, key, above, onRemove })
}
