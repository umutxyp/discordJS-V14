import { useEffect, useRef, useState, type ReactNode } from "react"
import { useStore } from "../lib/store"
import { useT } from "../lib/i18n"
import { ipc } from "../lib/ipc"
import { authStore, navStore, navigate, goBack, goForward, currentRoute, detectPlatform } from "../lib/app"
import { myPlaylistsStore, loadMyPlaylists } from "./ui"
import { Art } from "./common"
import { planStore, showPremium } from "../lib/plan"
import { openCreatePlaylist } from "./Dialog"
import { ChevronLeft, ChevronRight, Clock, Close, Gear, Heart, Home, ListMusic, Search } from "./icons"

const platform = detectPlatform()

/** `inert`: covered (by Now Playing), so out of reach of Tab. */
export function Sidebar({ inert }: { inert?: boolean }) {
  const t = useT()
  const nav = useStore(navStore)
  const route = nav.stack[nav.index]
  const user = useStore(authStore, (s) => s.user)
  const playlists = useStore(myPlaylistsStore)
  const offerPremium = useStore(planStore, (p) => showPremium(p))
  const plan = useStore(planStore)
  const [q, setQ] = useState("")

  useEffect(() => {
    void loadMyPlaylists()
  }, [])

  // Keep this field in step with the Search page's own field.
  const routeQ = route.name === "search" ? (route.q ?? "") : null
  useEffect(() => {
    if (routeQ !== null) setQ((cur) => (cur.trim() === routeQ ? cur : routeQ))
  }, [routeQ])

  const item = (active: boolean, icon: ReactNode, label: string, onClick: () => void) => (
    <button className={`nav-item ${active ? "active" : ""}`} onClick={onClick} title={label}>
      {icon}
      <span>{label}</span>
    </button>
  )

  return (
    <nav className="sidebar" inert={inert}>
      <div className="sidebar-top drag" data-tauri-drag-region>
        <div className="brand" data-tauri-drag-region>
          <img src="/brand-wave.png" alt="" />
          Beatra
        </div>
      </div>
      <form
        className="search-field"
        onSubmit={(e) => {
          e.preventDefault()
          navigate({ name: "search", q: q.trim() }, currentRoute().name === "search")
        }}
      >
        <Search size={15} />
        <input
          maxLength={200}
          value={q}
          placeholder={t.search}
          spellCheck={false}
          onChange={(e) => {
            setQ(e.target.value)
            navigate({ name: "search", q: e.target.value.trim() }, currentRoute().name === "search")
          }}
          onClick={() => currentRoute().name !== "search" && navigate({ name: "search", q: q.trim() })}
        />
      </form>
      {item(route.name === "home", <Home size={18} />, t.home, () => navigate({ name: "home" }))}
      {item(route.name === "search", <Search size={18} />, t.search, () => navigate({ name: "search", q: q.trim() }))}
      {offerPremium && item(route.name === "premium", <span className="nav-star" aria-hidden="true">★</span>, t.premium, () => navigate({ name: "premium" }))}

      <div className="nav-section">{t.library}</div>
      {item(route.name === "liked", <Heart size={18} />, t.likedSongs, () => navigate({ name: "liked" }))}
      {item(route.name === "recent", <Clock size={18} />, t.recentlyPlayed, () => navigate({ name: "recent" }))}
      {item(route.name === "playlists", <ListMusic size={18} />, t.playlists, () => navigate({ name: "playlists" }))}

      <div className="nav-list scroll">
        <div className="nav-section with-action">
          <span>{t.playlists}</span>
          <button className="nav-add" aria-label={t.newPlaylist} title={t.newPlaylist} onClick={() => openCreatePlaylist()}>
            +
          </button>
        </div>
        {playlists?.map((p) => (
          <button key={p.id} className={`nav-item ${route.name === "playlist" && route.id === p.id ? "active" : ""}`} onClick={() => navigate({ name: "playlist", id: p.id })}>
            <Art className="pl-thumb" src={p.image} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>

      {user && (
        <button className="account-chip" onClick={() => navigate({ name: "settings" })}>
          <Art className="avatar" src={user.avatar} round name={user.name} />
          <div className="meta">
            <div className="name">{user.name}</div>
            {/* As in Settings: "Free" only where there is a Premium to have. */}
            {(plan.premium || user.plan.isPremium || plan.monetized) && <div className="plan">{plan.premium || user.plan.isPremium ? t.premium : t.free}</div>}
          </div>
          <Gear size={15} style={{ color: "var(--text-3)" }} />
        </button>
      )}
    </nav>
  )
}

/** Window buttons on Windows/Linux, where the window has no native title bar. */
/**
 * Minimize, maximize and close on Windows and Linux (macOS has its own).
 * `fixed`: pinned to the window's corner above everything, wherever the
 * person is (a side panel or Now Playing open).
 */
export function WindowControls({ fixed }: { fixed?: boolean }) {
  const t = useT()
  if (platform === "macos") return null
  return (
    <div className={`winctl no-drag ${fixed ? "fixed" : ""}`}>
      <button aria-label={t.minimize} onClick={() => void ipc.windowAction("minimize")}>
        <svg width="10" height="10" viewBox="0 0 10 10">
          <path d="M0 5h10" stroke="currentColor" />
        </svg>
      </button>
      <button aria-label={t.maximize} onClick={() => void ipc.windowAction("toggle_maximize")}>
        <svg width="10" height="10" viewBox="0 0 10 10">
          <rect x="0.5" y="0.5" width="9" height="9" fill="none" stroke="currentColor" />
        </svg>
      </button>
      <button className="close" aria-label={t.close} onClick={() => void ipc.windowAction("close")}>
        <Close size={14} />
      </button>
    </div>
  )
}

/**
 * A scrolling page with the floating top bar (back/forward, title once
 * scrolled). The bar is a drag region, like a native title bar.
 */
export function Page({ title, children, flush }: { title?: string; children: ReactNode; flush?: boolean }) {
  const t = useT()
  const nav = useStore(navStore)
  const ref = useRef<HTMLDivElement>(null)
  const [solid, setSolid] = useState(false)

  useEffect(() => {
    ref.current?.scrollTo({ top: 0 })
    setSolid(false)
  }, [nav.index, nav.stack.length])

  return (
    <>
      <div className={`topbar drag ${solid ? "solid" : ""}`} data-tauri-drag-region>
        <button className="icon-btn no-drag" aria-label={t.back} disabled={nav.index === 0} onClick={goBack}>
          <ChevronLeft size={18} />
        </button>
        <button className="icon-btn no-drag" aria-label={t.forward} disabled={nav.index >= nav.stack.length - 1} onClick={goForward}>
          <ChevronRight size={18} />
        </button>
        <div className="title" data-tauri-drag-region>
          {title}
        </div>
        <div className="spacer" data-tauri-drag-region />
      </div>
      <div className="page scroll" ref={ref} onScroll={(e) => setSolid((e.target as HTMLElement).scrollTop > 40)}>
        {flush ? children : <div className="page-inner">{children}</div>}
      </div>
    </>
  )
}
