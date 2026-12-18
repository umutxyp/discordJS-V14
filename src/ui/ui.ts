import { createStore } from "../lib/store"
import { api, cacheKeys } from "../lib/api"
import { onStale, onWipe, peek, subscribe } from "../lib/cache"
import type { PlaylistSummary, Track } from "../lib/types"

/** Layout state of the main window. */
export const uiStore = createStore({
  panel: null as null | "queue" | "lyrics",
  nowPlaying: false,
})

export function togglePanel(panel: "queue" | "lyrics") {
  uiStore.set((s) => ({ ...s, panel: s.panel === panel ? null : panel }))
}

export function setNowPlaying(open: boolean) {
  uiStore.set((s) => ({ ...s, nowPlaying: open }))
}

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
}

export const menuStore = createStore<MenuState | null>(null)

export function openTrackMenu(e: { clientX: number; clientY: number; preventDefault(): void }, track: Track, key: string) {
  e.preventDefault()
  menuStore.set({ x: e.clientX, y: e.clientY, track, key })
}
