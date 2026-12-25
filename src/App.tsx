import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useStore } from "./lib/store"
import { useT } from "./lib/i18n"
import { authStore, navStore, toastStore, goBack, goForward, navigate, currentRoute, dismissToast, holdToasts, type Route, type Toast } from "./lib/app"
import { toggle, next, previous, seek, timeStore, setVolume, playerStore, like, currentTrack, toggleShuffle, cycleRepeat, toggleMute } from "./player/player"
import { Sidebar, WindowControls } from "./ui/Shell"
import { AdNotice, PlayerBar } from "./ui/PlayerBar"
import { SidePanel } from "./ui/Panels"
import { togglePanel, uiStore } from "./ui/ui"
import { NowPlaying } from "./ui/NowPlaying"
import { TrackMenu } from "./ui/TrackMenu"
import { Welcome } from "./pages/Welcome"
import { Home } from "./pages/Home"
import { Search } from "./pages/Search"
import { Liked, Playlists, PlaylistPage, Recent } from "./pages/Collections"
import { Settings } from "./pages/Settings"
import { UpdateCard } from "./ui/UpdateCard"
import { startAnnouncements } from "./lib/announcements"
import { Premium } from "./pages/Premium"
import { ArtistPage } from "./pages/Artist"
import { PrivacyPage } from "./pages/Privacy"
import { UserPage } from "./pages/User"
import { MixPage } from "./pages/MixPage"
import { FollowingPage } from "./pages/Following"
import { ReleasePage } from "./pages/Release"
import { startReleaseChecks } from "./lib/releases"
import { RecapPage } from "./pages/Recap"
import { ConfirmDialog, PlaylistDialog } from "./ui/Dialog"
import { refreshPlan } from "./lib/plan"
import { ErrorBoundary, SomethingWrong } from "./ui/common"
import { EASE, foldFrames, reducedMotion } from "./ui/motion"
import { containerTokens, contentWidth } from "./ui/reflow"
import { ShortcutsSheet, shortcutsStore, toggleShortcuts } from "./ui/Shortcuts"
import { WhatsNew } from "./ui/WhatsNew"
import { LocalFiles } from "./pages/LocalFiles"
import { ImportDialog } from "./ui/ImportDialog"
import { StopSubscriptionDialog } from "./ui/SubscriptionSetting"
import { AlertCircle, CheckCircle } from "./ui/states"
import { shortcutKey } from "./lib/keys-core"
import { FocusMode, toggleFocusMode } from "./ui/FocusMode"

export function App() {
  // The last line of defence: without it a failure anywhere blanked the
  // window. The window keeps its controls and can still be dragged.
  return (
    <ErrorBoundary
      where="window"
      fallback={(retry) => (
        <div data-tauri-drag-region style={{ height: "100vh", display: "grid", placeItems: "center" }}>
          <WindowControls />
          <SomethingWrong onRetry={retry} />
        </div>
      )}
    >
      <Root />
    </ErrorBoundary>
  )
}

function Root() {
  // Only what decides the screen: a refreshed session or the network coming
  // and going must not draw the whole app again.
  const ready = useStore(authStore, (a) => a.ready)
  const signedIn = useStore(authStore, (a) => a.signedIn)
  useEffect(startAnnouncements, [])
  if (!ready) return null
  if (!signedIn) return <Welcome />
  return <Main />
}

// The parts around the page draw from their own stores. Memoised, they sit
// still when Main draws again (every page change), instead of all being
// redrawn with it: the player bar, Now Playing, the menus and dialogs.
const SidebarPart = memo(Sidebar)
const PlayerBarPart = memo(PlayerBar)
const SidePanelPart = memo(SidePanel)
const NowPlayingPart = memo(NowPlaying)
const TrackMenuPart = memo(TrackMenu)
const PlaylistDialogPart = memo(PlaylistDialog)
const ConfirmDialogPart = memo(ConfirmDialog)
const ImportDialogPart = memo(ImportDialog)
const StopSubscriptionDialogPart = memo(StopSubscriptionDialog)
const WindowControlsPart = memo(WindowControls)
const UpdateCardPart = memo(UpdateCard)
const ShortcutsSheetPart = memo(ShortcutsSheet)
const WhatsNewPart = memo(WhatsNew)
const ToastsPart = memo(Toasts)
const FocusModePart = memo(FocusMode)

/** The page for a route, as an element. */
function pageFor(route: Route) {
  switch (route.name) {
    case "home":
      return <Home />
    case "search":
      return <Search q={route.q} />
    case "liked":
      return <Liked />
    case "recent":
      return <Recent />
    case "playlists":
      return <Playlists />
    case "local":
      return <LocalFiles />
    case "playlist":
      // Keyed: the changes under way, and the list they show, are one playlist's.
      return <PlaylistPage key={route.id} id={route.id} />
    case "settings":
      return <Settings />
    case "premium":
      return <Premium />
    case "privacy":
      return <PrivacyPage />
    case "user":
      return <UserPage id={route.id} />
    case "artist":
      // Keyed: another artist starts afresh ("Show more" was carried over).
      return <ArtistPage key={`${route.id}:${route.title ?? ""}`} id={route.id} title={route.title} image={route.image} />
    case "mix":
      return <MixPage id={route.id} />
    case "following":
      return <FollowingPage />
    case "release":
      return <ReleasePage key={route.id} id={route.id} title={route.title} />
    case "recap":
      return <RecapPage />
  }
}

function Main() {
  const nav = useStore(navStore)
  // The plan (Premium mode, ads, limits): now, every 10 minutes, and on focus —
  // asking the server afresh (at most once a minute), since coming back to the
  // app is when a purchase made in the browser has to show.
  useEffect(() => {
    void refreshPlan()
    const timer = setInterval(() => void refreshPlan(), 10 * 60_000)
    let lastAsked = Date.now()
    const onFocus = () => {
      const fresh = Date.now() - lastAsked > 60_000
      if (fresh) lastAsked = Date.now()
      void refreshPlan(fresh)
    }
    window.addEventListener("focus", onFocus)
    return () => {
      clearInterval(timer)
      window.removeEventListener("focus", onFocus)
    }
  }, [])
  // New releases of followed artists: one notification when there are some (lib/releases.ts).
  useEffect(startReleaseChecks, [])
  const route = nav.stack[nav.index]
  // Now Playing covers the sidebar and the page: Tab does not wander into them unseen.
  const nowOpen = useStore(uiStore, (s) => s.nowPlaying)
  const hasTrack = useStore(playerStore, (s) => s.index >= 0)
  const covered = nowOpen && hasTrack
  useShortcuts()
  const mainRef = useRef<HTMLElement>(null)
  useContainerWidthFallback(mainRef)

  // Built once per route: Main also draws again when Now Playing opens or
  // closes, and a new element each time would
  // draw the whole page again with it. The navigation keeps each route the
  // same object while it is shown (lib/app.ts), so this changes only with the page.
  const page = useMemo(() => pageFor(route), [route])

  return (
    <div className="shell">
      <SidebarPart inert={covered} />
      <main className="main" ref={mainRef} inert={covered}>
        {/* A page that fails leaves the rest of the window (and the music) alone; another page starts afresh. */}
        <ErrorBoundary reset={route} where={`page ${route.name}`}>
          {page}
        </ErrorBoundary>
      </main>
      <SidePanelPart />
      <PlaylistDialogPart />
      <ConfirmDialogPart />
      <ImportDialogPart />
      <StopSubscriptionDialogPart />
      <NowPlayingPart />
      <WindowControlsPart />
      <PlayerBarPart />
      <AdNotice />
      <TrackMenuPart />
      <UpdateCardPart />
      <ShortcutsSheetPart />
      <WhatsNewPart />
      <ToastsPart />
      <FocusModePart />
    </div>
  )
}

/**
 * The content column adapts to its own width with container queries (app.css,
 * "Responsive"). Web views without them (Safari before 16: macOS 10.14 to 12
 * unless updated) get the same breakpoints from here: the column's width,
 * written on it as data-cq, which app.css reads instead. While a side panel
 * opens or closes, reflow.ts holds data-cq at the final width.
 */
function useContainerWidthFallback(ref: { current: HTMLElement | null }) {
  useEffect(() => {
    const el = ref.current
    if (!el || typeof CSS === "undefined" || CSS.supports("container-type: inline-size") || typeof ResizeObserver === "undefined") return
    const update = () => {
      if (el.classList.contains("reflowing")) return
      const tokens = containerTokens(contentWidth(el))
      if (el.dataset.cq !== tokens) el.dataset.cq = tokens
    }
    const ro = new ResizeObserver(update)
    ro.observe(el)
    update()
    return () => ro.disconnect()
  }, [ref])
}

/**
 * Toasts above the player bar. They wait while the pointer or the focus is on
 * them, so a button (an Undo) can be reached in time. One live region reads
 * them out. One that comes or goes grows or folds in its place, so the others
 * move up and down smoothly instead of jumping.
 */
function Toasts() {
  const t = useT()
  const toasts = useStore(toastStore)
  // The ones that have just gone, kept until they have folded away.
  const [kept, setKept] = useState({ from: toasts, leaving: [] as Toast[] })
  let leaving = kept.leaving
  if (kept.from !== toasts) {
    const gone = kept.from.filter((x) => !toasts.some((y) => y.id === x.id))
    leaving = [...kept.leaving.filter((x) => !toasts.some((y) => y.id === x.id)), ...gone]
    setKept({ from: toasts, leaving })
  }
  const onGone = useCallback((id: number) => setKept((k) => ({ ...k, leaving: k.leaving.filter((x) => x.id !== id) })), [])
  const list = [...toasts, ...leaving].sort((a, b) => a.id - b.id)
  // The last one went while hovered (closed with its button): nothing is left to leave.
  useEffect(() => {
    if (!toasts.length) holdToasts(false)
  }, [toasts.length])
  return (
    <div
      className="toasts"
      role="status"
      aria-live="polite"
      aria-label={t.notificationsRegion}
      onPointerEnter={() => holdToasts(true)}
      onPointerLeave={() => holdToasts(false)}
      onFocus={() => holdToasts(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) holdToasts(false)
      }}
    >
      {list.map((x) => (
        <ToastItem key={x.id} toast={x} leaving={leaving.includes(x)} onGone={onGone} />
      ))}
    </div>
  )
}

const TOAST_IN_MS = 240
const TOAST_OUT_MS = 200
/** The column's gap between toasts (app.css, .toasts). */
const TOAST_GAP = 6

function ToastItem({ toast, leaving, onGone }: { toast: Toast; leaving: boolean; onGone: (id: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (el && !reducedMotion()) el.animate(foldFrames(el, TOAST_GAP), { duration: TOAST_IN_MS, easing: EASE })
  }, [])
  useLayoutEffect(() => {
    if (!leaving) return
    const el = ref.current
    if (!el || reducedMotion()) return onGone(toast.id)
    const fold = el.animate(foldFrames(el, TOAST_GAP).reverse(), { duration: TOAST_OUT_MS, easing: EASE, fill: "forwards" })
    fold.finished.then(
      () => onGone(toast.id),
      () => {},
    )
    return () => fold.cancel()
  }, [leaving, onGone, toast.id])
  return (
    <div ref={ref} className={`toast ${toast.kind} ${toast.actions.length ? "with-action" : ""} ${leaving ? "leaving" : ""}`} aria-hidden={leaving || undefined}>
      {toast.kind === "success" && <CheckCircle size={16} className="toast-icon" />}
      {toast.kind === "error" && <AlertCircle size={16} className="toast-icon" />}
      <span className="toast-text">{toast.text}</span>
      {toast.actions.map((action, i) => (
        <button
          key={i}
          type="button"
          className="toast-action"
          tabIndex={leaving ? -1 : undefined}
          onClick={() => {
            dismissToast(toast.id)
            action.run()
          }}
        >
          {action.label}
        </button>
      ))}
    </div>
  )
}

/**
 * The one-letter keys (listed in the shortcuts sheet, ui/Shortcuts.tsx): the
 * letter printed on the key, whatever the (Latin) keyboard layout.
 */
const LETTER_KEYS: Record<string, () => void> = {
  // The heart of the song that plays.
  l: () => {
    if (currentTrack()) void like()
  },
  s: toggleShuffle,
  r: cycleRepeat,
  m: toggleMute,
  q: () => togglePanel("queue"),
  j: () => togglePanel("lyrics"),
  // Focus mode (ui/FocusMode.tsx, which takes F itself to close it again).
  f: toggleFocusMode,
}

/** Space, arrows, letters and the usual navigation keys — never while typing. */
function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      const target = e.target instanceof Element ? e.target : document.body
      // A drop-down list (ui/Select.tsx) keeps its keys, as a <select> does.
      if (target.closest("input, textarea, select, [contenteditable], [role=combobox]")) return
      // Space and the arrows belong to a focused control (a button, a slider…).
      const onControl = !!target.closest("button, a, [role=button], [role=switch], [role=slider], [role=menuitem], [role=radio], [role=option], [role=tab], [role=menu]")
      const onSlider = !!target.closest("[role=slider], [role=radiogroup], [role=menu]")
      const mod = e.metaKey || e.ctrlKey
      // The key a shortcut means: by its character, or by its place on a non-Latin layout.
      const key = shortcutKey(e.key, e.code)
      // A dialog keeps the page under it: no going elsewhere until it is closed.
      const modal = !!document.querySelector("[role=dialog][aria-modal=true]")
      const goes = (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) || (mod && ["[", "]", "f", "l", "k", ","].includes(key ?? ""))
      if (modal && goes) return
      // ⌘/ (Ctrl+/) and ? open the shortcuts sheet; ⌘/ closes it again. Not
      // over another dialog. "/" and "?" take Shift on some layouts.
      const sheetOpen = shortcutsStore.get()
      if ((mod && !e.altKey && e.key === "/") || (!mod && !e.altKey && e.key === "?")) {
        if (modal && !sheetOpen) return
        if (sheetOpen && e.key === "?") return
        e.preventDefault()
        toggleShortcuts()
        return
      }
      // Single letters: with no modifier at all, never while a dialog is open,
      // and not on a menu (whose items may answer to letters).
      // A layout without Latin letters (Cyrillic, Greek…) goes by the key's place.
      const letter = key && /^[a-z]$/.test(key) ? key : null
      if (!mod && !e.altKey && !e.shiftKey && letter) {
        if (modal || e.repeat || target.closest("[role=menu], [role=listbox]")) return
        const action = LETTER_KEYS[letter]
        if (action) {
          e.preventDefault()
          action()
        }
        return
      }
      if (e.altKey && !mod && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        // Alt+← / Alt+→: back and forward, as in a browser.
        e.preventDefault()
        if (e.key === "ArrowLeft") goBack()
        else goForward()
      } else if (e.code === "Space" && !mod) {
        if (onControl) return
        e.preventDefault()
        // Held down, the key repeats: play/pause once, not over and over.
        if (e.repeat) return
        toggle()
      } else if (mod && e.key === "ArrowRight") {
        e.preventDefault()
        void next()
      } else if (mod && e.key === "ArrowLeft") {
        e.preventDefault()
        void previous()
      } else if (mod && e.key === "ArrowUp") {
        e.preventDefault()
        setVolume(Math.min(1, playerStore.get().volume + 0.05))
      } else if (mod && e.key === "ArrowDown") {
        e.preventDefault()
        setVolume(Math.max(0, playerStore.get().volume - 0.05))
      } else if (!mod && e.key === "ArrowRight" && !onSlider) {
        seek(timeStore.get().position + 5)
      } else if (!mod && e.key === "ArrowLeft" && !onSlider) {
        seek(Math.max(0, timeStore.get().position - 5))
      } else if (mod && key === "[") {
        goBack()
      } else if (mod && key === "]") {
        goForward()
      } else if (mod && (key === "f" || key === "l" || key === "k")) {
        e.preventDefault()
        // On the search page already: it stays, with what was searched for,
        // and its field takes the typing (from over Now Playing too).
        const here = currentRoute()
        navigate(here.name === "search" ? here : { name: "search" })
        requestAnimationFrame(() => {
          const field = document.querySelector<HTMLInputElement>(".search-hero input")
          field?.focus()
          field?.select()
        })
      } else if (mod && key === ",") {
        e.preventDefault()
        navigate({ name: "settings" })
      }
    }
    const onMouse = (e: MouseEvent) => {
      if (document.querySelector("[role=dialog][aria-modal=true]")) return
      if (e.button === 3) goBack()
      if (e.button === 4) goForward()
    }
    window.addEventListener("keydown", onKey)
    window.addEventListener("mouseup", onMouse)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("mouseup", onMouse)
    }
  }, [])
}
