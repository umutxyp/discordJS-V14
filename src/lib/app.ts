import { listen } from "@tauri-apps/api/event"
import { createStore } from "./store"
import { ipc, errorCode } from "./ipc"
import { langStore, setLanguage, t } from "./i18n"
import { invoke } from "@tauri-apps/api/core"
import { imageUrl } from "./format"
import { clearCache, setCacheOwner } from "./cache"
import type { AuthStatus, Settings } from "./types"

/** App-wide state that isn't the player: who is signed in, settings, toasts, navigation. */

export const authStore = createStore<AuthStatus & { ready: boolean }>({ ready: false, signedIn: false, offline: false, user: null })

export async function refreshAuth() {
  try {
    const status = await ipc.authStatus()
    authStore.set({ ...status, user: status.user && { ...status.user, avatar: imageUrl(status.user.avatar) }, ready: true })
  } catch {
    authStore.set({ ready: true, signedIn: false, offline: false, user: null })
  }
}

listen("auth:changed", () => void refreshAuth())

// Saved answers belong to the signed-in listener: wipe them when nobody is signed in, or someone else is.
authStore.subscribe(() => {
  const a = authStore.get()
  if (!a.ready) return
  if (!a.signedIn) clearCache()
  else if (a.user?.id) setCacheOwner(a.user.id)
})

export const settingsStore = createStore<Settings | null>(null)

// The tray menu speaks the app's language too.
langStore.subscribe(() => {
  const d = t()
  void invoke("tray_labels", {
    labels: { toggle: d.playPause, next: d.next, previous: d.previous, show: d.showBeatra, mini: d.miniPlayer, quit: d.quitBeatra },
  }).catch(() => {})
})

export async function loadSettings() {
  const s = await ipc.settingsGet()
  settingsStore.set(s)
  setLanguage(s.language)
  return s
}

export async function updateSettings(patch: Partial<Settings>) {
  const prev = settingsStore.get()
  if (prev) settingsStore.set({ ...prev, ...patch })
  try {
    const s = await ipc.settingsSet(patch)
    settingsStore.set(s)
    if (patch.language) setLanguage(s.language)
  } catch (e) {
    settingsStore.set(prev)
    toast(errorCode(e))
  }
}

export interface Toast {
  id: number
  text: string
}

export const toastStore = createStore<Toast[]>([])
let toastId = 0

export function toast(text: string) {
  const id = ++toastId
  toastStore.set((list) => [...list.slice(-2), { id, text }])
  setTimeout(() => toastStore.set((list) => list.filter((x) => x.id !== id)), 3200)
}

// ── Navigation ─────────────────────────────────────────────────────────────

export type Route =
  | { name: "home" }
  | { name: "search"; q?: string }
  | { name: "liked" }
  | { name: "playlists" }
  | { name: "playlist"; id: string }
  | { name: "recent" }
  | { name: "settings" }
  | { name: "premium" }

interface NavState {
  stack: Route[]
  index: number
}

export const navStore = createStore<NavState>({ stack: [{ name: "home" }], index: 0 })

function sameRoute(a: Route, b: Route) {
  return JSON.stringify(a) === JSON.stringify(b)
}

export function navigate(route: Route, replace = false) {
  navStore.set(({ stack, index }) => {
    if (sameRoute(stack[index], route)) return { stack, index }
    const kept = stack.slice(0, replace ? index : index + 1)
    const next = [...kept, route].slice(-50)
    return { stack: next, index: next.length - 1 }
  })
}

export function goBack() {
  navStore.set((s) => (s.index > 0 ? { ...s, index: s.index - 1 } : s))
}

export function goForward() {
  navStore.set((s) => (s.index < s.stack.length - 1 ? { ...s, index: s.index + 1 } : s))
}

export function currentRoute(): Route {
  const { stack, index } = navStore.get()
  return stack[index]
}

/** Which desktop look to use: native vibrancy on macOS, Mica/Acrylic on Windows, solid on Linux. */
export function detectPlatform(): "macos" | "windows" | "linux" {
  const ua = navigator.userAgent
  if (/Mac OS X|Macintosh/.test(ua)) return "macos"
  if (/Windows/.test(ua)) return "windows"
  return "linux"
}
