import { useEffect } from "react"
import { useStore } from "./lib/store"
import { useT } from "./lib/i18n"
import { authStore, navStore, toastStore, goBack, goForward, navigate } from "./lib/app"
import { toggle, next, previous, seek, timeStore, setVolume, playerStore } from "./player/player"
import { Sidebar } from "./ui/Shell"
import { PlayerBar } from "./ui/PlayerBar"
import { SidePanel } from "./ui/Panels"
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
import { refreshPlan } from "./lib/plan"

export function App() {
  const auth = useStore(authStore)
  useEffect(startAnnouncements, [])
  if (!auth.ready) return null
  if (!auth.signedIn) return <Welcome />
  return <Main />
}

function Main() {
  const t = useT()
  const nav = useStore(navStore)
  // The plan (Premium mode, ads, limits): now, every 10 minutes, and on focus.
  useEffect(() => {
    void refreshPlan()
    const timer = setInterval(() => void refreshPlan(), 10 * 60_000)
    const onFocus = () => void refreshPlan()
    window.addEventListener("focus", onFocus)
    return () => {
      clearInterval(timer)
      window.removeEventListener("focus", onFocus)
    }
  }, [])
  const offline = useStore(authStore, (s) => s.offline)
  const route = nav.stack[nav.index]
  useShortcuts()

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
  }

  return (
    <div className="shell">
      <Sidebar />
      <main className="main">
        <AnnouncementBar />
        {offline && <div className="offline-banner">{t.offline}</div>}
        {page}
      </main>
      <SidePanel />
      <NowPlaying />
      <PlayerBar />
      <TrackMenu />
      <UpdateCard />
      <Toasts />
    </div>
  )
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
      const target = e.target as HTMLElement
      if (target.closest("input, textarea, select, [contenteditable]")) return
      const mod = e.metaKey || e.ctrlKey
      if (e.code === "Space" && !mod) {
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
      } else if (!mod && e.key === "ArrowRight" && target.getAttribute("role") !== "slider") {
        seek(timeStore.get().position + 5)
      } else if (!mod && e.key === "ArrowLeft" && target.getAttribute("role") !== "slider") {
        seek(Math.max(0, timeStore.get().position - 5))
      } else if (mod && (e.key === "[" || (e.altKey && e.key === "ArrowLeft"))) {
        goBack()
      } else if (mod && e.key === "]") {
        goForward()
      } else if (mod && (e.key === "f" || e.key === "l" || e.key === "k")) {
        e.preventDefault()
        navigate({ name: "search" })
      } else if (mod && e.key === ",") {
        e.preventDefault()
        navigate({ name: "settings" })
      }
    }
    const onMouse = (e: MouseEvent) => {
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
