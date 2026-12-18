import { createStore } from "../lib/store"
import { api, cacheKeys } from "../lib/api"
import { onWipe, peek, subscribe } from "../lib/cache"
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

export async function loadMyPlaylists() {
  try {
    myPlaylistsStore.set(await api.myPlaylists())
  } catch {
    if (!myPlaylistsStore.get()) myPlaylistsStore.set([])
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
