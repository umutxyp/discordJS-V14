import { invoke } from "@tauri-apps/api/core"
import { createStore } from "./store"
import { langStore } from "./i18n"
import { isOffline, onBackOnline } from "./app"

/** A service announcement from Beatra (src-tauri/src/announcements.rs checks it). */
export interface Announcement {
  id: string
  level: "info" | "warning" | "critical"
  title: string
  body: string
  link: string | null
  createdAt: string | null
}

const DISMISSED_KEY = "beatra.announcements.dismissed.v1"
const EVERY_MS = 10 * 60 * 1000

export const announcementsStore = createStore<Announcement[]>([])
export const dismissedStore = createStore<string[]>(readDismissed())

function readDismissed(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(DISMISSED_KEY) || "[]")
    return Array.isArray(list) ? list.filter((x) => typeof x === "string").slice(-200) : []
  } catch {
    return []
  }
}

export function dismissAnnouncement(id: string) {
  const next = [...dismissedStore.get().filter((x) => x !== id), id].slice(-200)
  dismissedStore.set(next)
  try {
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(next))
  } catch {
    // Storage full or unavailable: dismissed until the app closes.
  }
}

async function refresh() {
  // Offline: what is shown stays, and the look waits for the network (onBackOnline below).
  if (isOffline()) return
  try {
    const list = await invoke<Announcement[]>("announcements_fetch", { lang: langStore.get() })
    announcementsStore.set(Array.isArray(list) ? list : [])
  } catch {
    // Offline or unavailable: keep what we have.
  }
}

let started = false
/** Fetch now, again every 10 minutes and whenever the language changes. */
export function startAnnouncements() {
  if (started) return
  started = true
  void refresh()
  window.setInterval(() => void refresh(), EVERY_MS)
  langStore.subscribe(() => void refresh())
  onBackOnline(() => void refresh())
}
