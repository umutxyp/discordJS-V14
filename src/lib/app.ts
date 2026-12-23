import { listen } from "@tauri-apps/api/event"
import { createStore } from "./store"
import { ipc, errorCode } from "./ipc"
import { langStore, setLanguage, t } from "./i18n"
import { invoke } from "@tauri-apps/api/core"
import { imageUrl } from "./format"
import { devlog } from "./devlog"
import { clearCache, markStale, setCacheOwner, setDiskStore } from "./cache"
import type { AuthStatus, Settings } from "./types"

/** App-wide state that isn't the player: who is signed in, settings, toasts, navigation. */

export const authStore = createStore<AuthStatus & { ready: boolean }>({ ready: false, signedIn: false, offline: false, user: null })

/** No way to Beatra right now: the system has no network, or the sign-in check could not reach the server. */
export function isOffline() {
  return authStore.get().offline || (typeof navigator !== "undefined" && navigator.onLine === false)
}

let checking: Promise<void> | null = null
let checkAgain = false

/**
 * Asks Rust who is signed in (and whether the server answers); one check at a
 * time. Asked again meanwhile (a sign-in just finished), one more follows, so
 * an answer from before it never has the last word.
 */
export function refreshAuth(): Promise<void> {
  if (checking) {
    checkAgain = true
    return checking
  }
  checking = checkAuth().finally(() => {
    checking = null
    if (checkAgain) {
      checkAgain = false
      void refreshAuth()
    }
  })
  return checking
}

async function checkAuth() {
  const before = authStore.get()
  try {
    const status = await ipc.authStatus()
    // Offline Rust gives the profile kept from last time; with none, the one on screen stays.
    const user = status.user ? { ...status.user, avatar: imageUrl(status.user.avatar) } : status.signedIn && status.offline ? before.user : null
    authStore.set({ ...status, user, ready: true })
    if (before.ready && before.offline && status.signedIn && !status.offline) backOnline()
  } catch {
    authStore.set({ ready: true, signedIn: false, offline: false, user: null })
  }
}

/**
 * The server answers again: what waited is sent now (plays, scrobbles), and
 * every page on screen fetches anew what it showed from the saved copy.
 */
function backOnline() {
  void ipc.playsWake().catch(() => {})
  markStale("")
  for (const fn of backOnlineListeners) fn()
}

const backOnlineListeners = new Set<() => void>()

/** Calls `fn` each time the server answers again after the app was offline; returns the unsubscribe. */
export function onBackOnline(fn: () => void): () => void {
  backOnlineListeners.add(fn)
  return () => void backOnlineListeners.delete(fn)
}

/** A request failed for want of a network: look whether the server is reachable (at most every 15 s). */
let lastNetworkCheck = 0
export function networkFailed() {
  const a = authStore.get()
  if (!a.ready || !a.signedIn || a.offline || Date.now() - lastNetworkCheck < 15_000) return
  lastNetworkCheck = Date.now()
  void refreshAuth()
}

// The library pages are also kept on disk, for offline (src-tauri/src/saved_pages.rs).
setDiskStore(
  { get: (key) => ipc.pagesGet(key), put: (key, entry) => ipc.pagesPut(key, entry), clear: () => ipc.pagesClear() },
  ["home:", "liked", "playlists", "playlist:", "mixes:", "mix:", "follows", "releases", "release:", "artistPage:", "me"],
)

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

// Back online: look again, and send what waited at once (Rust's queues wait
// otherwise for their next try). While the banner is up, look every 20 s.
window.addEventListener("online", () => {
  void ipc.playsWake().catch(() => {})
  void refreshAuth()
})
// The system lost its network: offline now, without waiting for a request to fail.
window.addEventListener("offline", () => {
  authStore.set((a) => (a.ready && a.signedIn && !a.offline ? { ...a, offline: true } : a))
})
setInterval(() => {
  if (authStore.get().offline) void refreshAuth()
}, 20_000)

// Saved answers belong to the signed-in listener: wipe them when nobody is signed in, or someone else is.
authStore.subscribe(() => {
  const a = authStore.get()
  if (!a.ready) return
  if (!a.signedIn) clearCache()
  else if (a.user?.id) setCacheOwner(a.user.id)
})

export const settingsStore = createStore<Settings | null>(null)

// The tray menu speaks the app's language too. Rust keeps the last labels
// on disk, so the tray opens in that language on the next start; they are
// sent again once the language has loaded, in case it changed since.
function sendTrayLabels() {
  const d = t()
  void invoke("tray_labels", {
    labels: {
      idle: d.trayIdle,
      toggle: d.playPause,
      next: d.next,
      previous: d.previous,
      like: d.like,
      unlike: d.trayUnlike,
      shuffle: d.shuffle,
      repeat: d.repeat,
      repeatOne: d.repeatOne,
      show: d.showBeatra,
      mini: d.miniPlayer,
      quit: d.quitBeatra,
    },
  }).catch(() => {})
}
langStore.subscribe(sendTrayLabels)

export async function loadSettings() {
  const s = await ipc.settingsGet()
  settingsStore.set(s)
  void setLanguage(s.language).then(sendTrayLabels, sendTrayLabels)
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
    if (seq === settingsSeq && before) settingsStore.set(before)
    // In the listener's language, not the error's code.
    devlog.warn("settings save failed:", errorCode(e))
    toast(t().somethingWrong, { kind: "error" })
  }
}

export type ToastKind = "info" | "success" | "error"

/** A button on a toast ("Undo"): pressing it runs `run` and closes the toast. */
export interface ToastAction {
  label: string
  run: () => void
}

export interface ToastOptions {
  action?: ToastAction
  /** More than one button (Play now · Add to queue); `action` is the one-button form. */
  actions?: ToastAction[]
  kind?: ToastKind
}

export interface Toast {
  id: number
  text: string
  kind: ToastKind
  actions: ToastAction[]
}

export const toastStore = createStore<Toast[]>([])
let toastId = 0

/** How long a toast stays: one with a button longer, so there is time to reach it. */
const TOAST_MS = 3500
const TOAST_ACTION_MS = 6000

/** Each toast's timer: what is left of its time, and since when it runs (0 while held). */
const toastTimers = new Map<number, { left: number; since: number; timer?: ReturnType<typeof setTimeout> }>()
/** The pointer (or the keyboard focus) is on the toasts: they wait, so a button can be reached. */
let toastsHeld = false

function runToastTimer(id: number) {
  const entry = toastTimers.get(id)
  if (!entry) return
  entry.since = Date.now()
  entry.timer = setTimeout(() => dismissToast(id), entry.left)
}

/**
 * A short message above the player bar. `action` adds a button (an Undo),
 * `kind` an icon: success and error. Toasts with a button stay a little longer,
 * and all of them wait while the pointer or the focus is on them.
 */
export function toast(text: string, opts: ToastOptions = {}) {
  const actions = (opts.actions ?? (opts.action ? [opts.action] : [])).slice(0, 2)
  // The same message again (offline, a few changes fail one after another):
  // the one shown starts its time again instead of stacking a copy.
  if (!actions.length) for (const old of toastStore.get()) if (old.text === text && !old.actions.length) dismissToast(old.id)
  const id = ++toastId
  const item: Toast = { id, text, kind: opts.kind ?? "info", actions }
  toastStore.set((list) => {
    // Three at most: the oldest goes.
    for (const old of list.slice(0, -2)) forgetToastTimer(old.id)
    return [...list.slice(-2), item]
  })
  toastTimers.set(id, { left: actions.length ? TOAST_ACTION_MS : TOAST_MS, since: 0 })
  if (!toastsHeld) runToastTimer(id)
  return id
}

function forgetToastTimer(id: number) {
  clearTimeout(toastTimers.get(id)?.timer)
  toastTimers.delete(id)
}

export function dismissToast(id: number) {
  forgetToastTimer(id)
  toastStore.set((list) => (list.some((x) => x.id === id) ? list.filter((x) => x.id !== id) : list))
}

/** Pauses (true) or resumes (false) every toast's countdown. */
export function holdToasts(hold: boolean) {
  if (hold === toastsHeld) return
  toastsHeld = hold
  for (const [id, entry] of toastTimers) {
    if (hold) {
      clearTimeout(entry.timer)
      entry.timer = undefined
      if (entry.since) entry.left = Math.max(800, entry.left - (Date.now() - entry.since))
      entry.since = 0
    } else runToastTimer(id)
  }
}

// ── Navigation ─────────────────────────────────────────────────────────────

export type Route =
  | { name: "home" }
  | { name: "search"; q?: string }
  | { name: "liked" }
  | { name: "playlists" }
  | { name: "local" }
  | { name: "playlist"; id: string }
  | { name: "recent" }
  | { name: "settings" }
  | { name: "premium" }
  | { name: "privacy" }
  | { name: "user"; id: string }
  | { name: "artist"; id: string; title?: string; image?: string | null }
  | { name: "mix"; id: string }
  | { name: "following" }
  | { name: "release"; id: string; title?: string }
  | { name: "recap" }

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
  navStore.set((s) => {
    const { stack, index } = s
    // The same page: nothing changes, and nothing is drawn again (the search box navigates on every key).
    if (sameRoute(stack[index], route)) return s
    const kept = stack.slice(0, replace ? index : index + 1)
    const next = [...kept, route].slice(-50)
    return { stack: next, index: next.length - 1 }
  })
}

/**
 * A part of Settings to bring into view once the page shows (the quick
 * equalizer's "More in Settings"); the page clears it when it has.
 */
export const settingsTargetStore = createStore<"equalizer" | "effects" | null>(null)

/** Opens Settings at one of its parts, from Settings itself too. */
export function openSettingsAt(target: "equalizer" | "effects") {
  settingsTargetStore.set(target)
  navigate({ name: "settings" })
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
