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
    if (seq === settingsSeq) settingsStore.set(before)
    toast(errorCode(e))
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
  const id = ++toastId
  const actions = (opts.actions ?? (opts.action ? [opts.action] : [])).slice(0, 2)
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
