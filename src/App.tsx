import { useEffect, useRef } from "react"
import { useStore } from "./lib/store"
import { useT } from "./lib/i18n"
import { authStore, navStore, toastStore, goBack, goForward, navigate, currentRoute } from "./lib/app"
import { toggle, next, previous, seek, timeStore, setVolume, playerStore } from "./player/player"
import { Sidebar, WindowControls } from "./ui/Shell"
import { PlayerBar } from "./ui/PlayerBar"
import { SidePanel } from "./ui/Panels"
import { uiStore } from "./ui/ui"
import { NowPlaying } from "./ui/NowPlaying"
import { TrackMenu } from "./ui/TrackMenu"
import { Welcome } from "./pages/Welcome"
import { Home } from "./pages/Home"
import { Search } from "./pages/Search"
import { Liked, Playlists, PlaylistPage, Recent } from "./pages/Collections"
import { Settings } from "./pages/Settings"
import { UpdateCard } from "./ui/UpdateCard"
import { AnnouncementBar } from "./ui/AnnouncementBar"
import { startAnnouncements } from "./lib/announcements"
import { Premium } from "./pages/Premium"
import { ArtistPage } from "./pages/Artist"
import { PrivacyPage } from "./pages/Privacy"
import { UserPage } from "./pages/User"
import { MixPage } from "./pages/MixPage"
import { ConfirmDialog, PlaylistDialog } from "./ui/Dialog"
import { refreshPlan } from "./lib/plan"
import { ErrorBoundary, SomethingWrong } from "./ui/common"

export function App() {
  // The last line of defence: without it a failure anywhere blanked the
  // window. The window keeps its controls and can still be dragged.
  return (
    <ErrorBoundary
      where="window"
      fallback={(retry) => (
        <div data-tauri-drag-region style={{ height: "100vh", display: "grid", placeItems: "center" }}>
          <WindowControls fixed />
          <SomethingWrong onRetry={retry} />
        </div>
      )}
    >
      <Root />
    </ErrorBoundary>
  )
}

function Root() {
  const auth = useStore(authStore)
  useEffect(startAnnouncements, [])
  if (!auth.ready) return null
  if (!auth.signedIn) return <Welcome />
  return <Main />
}

function Main() {
  const t = useT()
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
  const offline = useStore(authStore, (s) => s.offline)
  const route = nav.stack[nav.index]
  // Now Playing covers the sidebar and the page: Tab does not wander into them unseen.
  const nowOpen = useStore(uiStore, (s) => s.nowPlaying)
  const hasTrack = useStore(playerStore, (s) => s.index >= 0)
  const covered = nowOpen && hasTrack
  useShortcuts()
  const mainRef = useRef<HTMLElement>(null)
  useContainerWidthFallback(mainRef)

  let page
  switch (route.name) {
    case "home":
      page = <Home />
      break
    case "search":
      page = <Search q={route.q} />
      break
    case "liked":
      page = <Liked />
      break
    case "recent":
      page = <Recent />
      break
    case "playlists":
      page = <Playlists />
      break
    case "playlist":
      page = <PlaylistPage id={route.id} />
      break
    case "settings":
      page = <Settings />
      break
    case "premium":
      page = <Premium />
      break
    case "privacy":
      page = <PrivacyPage />
      break
    case "user":
      page = <UserPage id={route.id} />
      break
    case "artist":
      // Keyed: another artist starts afresh ("Show more" was carried over).
      page = <ArtistPage key={`${route.id}:${route.title ?? ""}`} id={route.id} title={route.title} image={route.image} />
      break
    case "mix":
      page = <MixPage id={route.id} />
      break
  }

  return (
    <div className="shell">
      <Sidebar inert={covered} />
      <main className="main" ref={mainRef} inert={covered}>
        <AnnouncementBar />
        {offline && <div className="offline-banner">{t.offline}</div>}
        {/* A page that fails leaves the rest of the window (and the music) alone; another page starts afresh. */}
        <ErrorBoundary reset={route} where={`page ${route.name}`}>
          {page}
        </ErrorBoundary>
      </main>
      <SidePanel />
      <PlaylistDialog />
      <ConfirmDialog />
      <NowPlaying />
      <WindowControls fixed />
      <PlayerBar />
      <TrackMenu />
      <UpdateCard />
      <Toasts />
    </div>
  )
}

/**
 * The content column adapts to its own width with container queries (app.css,
 * "Responsive"). Web views without them (Safari before 16: macOS 10.14 to 12
 * unless updated) get the same breakpoints from here: the column's width,
 * written on it as data-cq, which app.css reads instead.
 */
const CONTAINER_STEPS: [token: string, matches: (width: number) => boolean][] = [
  ["min1250", (w) => w >= 1250],
  ["min1600", (w) => w >= 1600],
  ["min1950", (w) => w >= 1950],
  ["max900", (w) => w <= 900],
  ["max680", (w) => w <= 680],
  ["max480", (w) => w <= 480],
]

function useContainerWidthFallback(ref: { current: HTMLElement | null }) {
  useEffect(() => {
    const el = ref.current
    if (!el || typeof CSS === "undefined" || CSS.supports("container-type: inline-size") || typeof ResizeObserver === "undefined") return
    const update = () => {
      // A container query measures the content box.
      const style = getComputedStyle(el)
      const width = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const tokens = CONTAINER_STEPS.filter(([, matches]) => matches(width)).map(([token]) => token).join(" ")
      if (el.dataset.cq !== tokens) el.dataset.cq = tokens
    }
    const ro = new ResizeObserver(update)
    ro.observe(el)
    update()
    return () => ro.disconnect()
  }, [ref])
}

function Toasts() {
  const toasts = useStore(toastStore)
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((x) => (
        <div key={x.id} className="toast">
          {x.text}
        </div>
      ))}
    </div>
  )
}

/** Space, arrows and the usual navigation keys — never while typing. */
function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      const target = e.target instanceof Element ? e.target : document.body
      if (target.closest("input, textarea, select, [contenteditable]")) return
      // Space and the arrows belong to a focused control (a button, a slider…).
      const onControl = !!target.closest("button, a, [role=button], [role=switch], [role=slider], [role=menuitem], [role=radio], [role=option], [role=tab], [role=menu]")
      const onSlider = !!target.closest("[role=slider], [role=radiogroup], [role=menu]")
      const mod = e.metaKey || e.ctrlKey
      // A dialog keeps the page under it: no going elsewhere until it is closed.
      const modal = !!document.querySelector("[role=dialog][aria-modal=true]")
      const goes = (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) || (mod && ["[", "]", "f", "l", "k", ","].includes(e.key))
      if (modal && goes) return
      if (e.altKey && !mod && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        // Alt+← / Alt+→: back and forward, as in a browser.
        e.preventDefault()
        if (e.key === "ArrowLeft") goBack()
        else goForward()
      } else if (e.code === "Space" && !mod) {
        if (onControl) return
        e.preventDefault()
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
      } else if (mod && e.key === "[") {
        goBack()
      } else if (mod && e.key === "]") {
        goForward()
      } else if (mod && (e.key === "f" || e.key === "l" || e.key === "k")) {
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
      } else if (mod && e.key === ",") {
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
