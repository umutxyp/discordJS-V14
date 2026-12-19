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

/**
 * The link of the sign-in under way, which auth.rs sends while it opens the
 * browser (`opened` is null until that is known). The page offers it to copy,
 * so nobody is left waiting for a browser that never came up.
 */
export const signInLinkStore = createStore<{ url: string; opened: boolean | null } | null>(null)

listen<{ url: string; opened: boolean | null }>("auth:sign-in-url", ({ payload }) => {
  if (typeof payload?.url !== "string" || !payload.url.startsWith("https://")) return
  if (payload.opened === null) signInLinkStore.set({ url: payload.url, opened: null })
  // The outcome of an earlier attempt (Open browser again replaced it) is not this one's.
  else signInLinkStore.set((cur) => (cur?.url === payload.url ? { url: cur.url, opened: payload.opened === true } : cur))
})

/** Signs in in the browser (auth.rs); the link of an earlier attempt is forgotten first. */
export function signIn() {
  signInLinkStore.set(null)
  return ipc.signIn()
}

// Back online: look again (and again every 30 s while the banner is up).
window.addEventListener("online", () => void refreshAuth())
setInterval(() => {
  if (authStore.get().offline) void refreshAuth()
}, 30_000)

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

let settingsSeq = 0
let held: Partial<Settings> = {}
let heldSince: Settings | null = null
let heldTimer: ReturnType<typeof setTimeout> | undefined

/**
 * Changes settings: on screen at once, saved by the app. `debounce` holds the
 * save until the changes stop (a dragged equalizer knob), so the disk is not
 * written on every pointer move. Only the latest answer is applied.
 */
export async function updateSettings(patch: Partial<Settings>, opts: { debounce?: number } = {}) {
  const prev = settingsStore.get()
  if (prev) settingsStore.set({ ...prev, ...patch })
  if (opts.debounce) {
    if (!heldTimer) heldSince = prev
    held = { ...held, ...patch }
    clearTimeout(heldTimer)
    heldTimer = setTimeout(() => {
      const p = held
      const before = heldSince
      held = {}
      heldSince = null
      heldTimer = undefined
      void save(p, before)
    }, opts.debounce)
    return
  }
  // Anything held goes along with this save.
  const before = heldTimer ? heldSince : prev
  clearTimeout(heldTimer)
  heldTimer = undefined
  const all = { ...held, ...patch }
  held = {}
  heldSince = null
  await save(all, before)
}

async function save(patch: Partial<Settings>, before: Settings | null) {
  const seq = ++settingsSeq
  try {
    const s = await ipc.settingsSet(patch)
    // Changes still held for saving stay on screen.
    if (seq === settingsSeq) settingsStore.set({ ...s, ...held })
    if (patch.language) setLanguage(s.language)
  } catch (e) {
    if (seq === settingsSeq) settingsStore.set(before)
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
  | { name: "privacy" }
  | { name: "user"; id: string }
  | { name: "artist"; id: string; title?: string; image?: string | null }
  | { name: "mix"; id: string }

interface NavState {
  stack: Route[]
  index: number
}

export const navStore = createStore<NavState>({ stack: [{ name: "home" }], index: 0 })

function sameRoute(a: Route, b: Route) {
  return JSON.stringify(a) === JSON.stringify(b)
}

/**
 * Something drawn over the pages (Now Playing, a song's menu). Going to any
 * page closes it, so the page asked for is what shows, even when it is the
 * one already underneath; Back closes it first, before leaving the page.
 */
export interface Layer {
  isOpen(): boolean
  close(): void
}

const layers = new Set<Layer>()

export function addLayer(layer: Layer) {
  layers.add(layer)
  return () => void layers.delete(layer)
}

/** Closes what is open over the pages; says whether anything was. */
function closeLayers() {
  let closed = false
  for (const layer of layers) {
    if (!layer.isOpen()) continue
    layer.close()
    closed = true
  }
  return closed
}

export function navigate(route: Route, replace = false) {
  closeLayers()
  navStore.set(({ stack, index }) => {
    if (sameRoute(stack[index], route)) return { stack, index }
    const kept = stack.slice(0, replace ? index : index + 1)
    const next = [...kept, route].slice(-50)
    return { stack: next, index: next.length - 1 }
  })
}

export function goBack() {
  if (closeLayers()) return
  navStore.set((s) => (s.index > 0 ? { ...s, index: s.index - 1 } : s))
}

export function goForward() {
  const { stack, index } = navStore.get()
  if (index >= stack.length - 1) return
  closeLayers()
  navStore.set((s) => (s.index < s.stack.length - 1 ? { ...s, index: s.index + 1 } : s))
}

export function currentRoute(): Route {
  const { stack, index } = navStore.get()
  return stack[index]
}

/** Which desktop look to use: native vibrancy on macOS, Mica/Acrylic on Windows, solid on Linux. */
export { detectPlatform } from "./platform"

/** Opens a link in the system browser; says so when that did not work. */
export function openLink(url: string) {
  ipc.openExternal(url).catch((e) => toast(errorCode(e) === "no_browser" ? t().signInNoBrowser : t().somethingWrong))
}
