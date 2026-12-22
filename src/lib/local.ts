import { listen } from "@tauri-apps/api/event"
import { createStore } from "./store"
import { localCoverUrl, localIpc, type LocalStatus, type LocalTrack } from "./ipc"
import { settingsStore, toast } from "./app"
import { t } from "./i18n"
import { devlog } from "./devlog"
import type { Settings, Track } from "./types"

/**
 * The listener's own music files (src-tauri/src/local.rs), shared by the Local
 * files page and Settings → Local files: the library's state (kept current by
 * the "local:status" event), its songs (read again when they change), and the
 * folder actions with their messages.
 */

export const localStatusStore = createStore<LocalStatus | null>(null)
/** The songs as the player takes them, and the library revision they are from. */
export const localTracksStore = createStore<{ revision: number; tracks: Track[] } | null>(null)
/** Reading the songs failed (shown with a Retry). */
export const localFailedStore = createStore(false)

/** A library song as the player and the lists take it: no YouTube id, no catalogue id. */
export function localTrack(x: LocalTrack): Track {
  return { videoId: null, trackId: null, songId: null, title: x.title, artist: x.artist, duration: x.duration > 0 ? x.duration : 0, artwork: localCoverUrl(x.cover), localId: x.id }
}

/** The library songs (with their album details), by id, for grouping. */
export const localDetailsStore = createStore<Map<string, LocalTrack>>(new Map())

let listening = false
function listenOnce() {
  if (listening) return
  listening = true
  void listen<LocalStatus>("local:status", ({ payload }) => setStatus(payload)).catch(() => {
    listening = false
  })
}

function setStatus(s: LocalStatus) {
  localStatusStore.set(s)
  // Keep the app's copy of the settings in step with the folders.
  const folders = s.folders.map((f) => f.path)
  settingsStore.set((prev) => (prev && (prev.localFolders?.length !== folders.length || prev.localFolders.some((f, i) => f !== folders[i])) ? ({ ...prev, localFolders: folders } as Settings) : prev))
  const have = localTracksStore.get()
  // The songs changed (a scan ended): read them again, if anyone has read them.
  if (have && have.revision !== s.revision && !s.scanning) void loadLocalTracks(true)
}

export async function loadLocalStatus(): Promise<LocalStatus | null> {
  listenOnce()
  try {
    const s = await localIpc.status()
    setStatus(s)
    return s
  } catch (e) {
    devlog.warn("local files: status failed:", String(e))
    return null
  }
}

let reading: Promise<void> | null = null
let rereading: Promise<void> | null = null
/** Reads the songs (once per library revision; `force`: again). */
export function loadLocalTracks(force = false): Promise<void> {
  listenOnce()
  const status = localStatusStore.get()
  const have = localTracksStore.get()
  if (!force && have && (!status || have.revision === status.revision)) return Promise.resolve()
  if (reading) {
    if (!force) return reading
    // A new revision (a scan just ended) while an older read is under way: read again after it, once.
    rereading ??= reading.then(() => {
      rereading = null
      return loadLocalTracks(true)
    })
    return rereading
  }
  const revision = status?.revision ?? 0
  reading = localIpc
    .library()
    .then((list) => {
      localDetailsStore.set(new Map(list.map((x) => [x.id, x])))
      localTracksStore.set({ revision, tracks: list.map(localTrack) })
      localFailedStore.set(false)
    })
    .catch((e) => {
      devlog.warn("local files: library failed:", String(e))
      localFailedStore.set(true)
    })
    .finally(() => {
      reading = null
    })
  return reading
}

/** Opens the system's folder picker and adds the folder chosen. */
export async function addLocalFolder(): Promise<void> {
  listenOnce()
  try {
    const { outcome, status } = await localIpc.foldersAdd(t().localPickerTitle)
    setStatus(status)
    if (outcome === "added") toast(t().localFolderAdded, { kind: "success" })
    else if (outcome === "duplicate") toast(t().localFolderDuplicate)
    else if (outcome === "limit") toast(t().localFolderLimit, { kind: "error" })
    else if (outcome === "invalid") toast(t().localFolderInvalid, { kind: "error" })
  } catch {
    toast(t().somethingWrong, { kind: "error" })
  }
}

export async function removeLocalFolder(index: number): Promise<void> {
  try {
    setStatus(await localIpc.foldersRemove(index))
    toast(t().localFolderRemoved)
  } catch {
    toast(t().somethingWrong, { kind: "error" })
  }
}

export function rescanLocal() {
  listenOnce()
  const s = localStatusStore.get()
  if (s) localStatusStore.set({ ...s, scanning: true, scanned: 0 })
  void localIpc.scan().catch(() => toast(t().somethingWrong, { kind: "error" }))
}
