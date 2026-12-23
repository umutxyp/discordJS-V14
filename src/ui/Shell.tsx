import { useEffect, useRef, useState, type ReactNode } from "react"
import { useStore } from "../lib/store"
import { useT } from "../lib/i18n"
import { ipc } from "../lib/ipc"
import { authStore, navStore, navigate, goBack, goForward, currentRoute, detectPlatform, toast } from "../lib/app"
import { myPlaylistsStore, loadMyPlaylists } from "./ui"
import { openPlaylistMenu } from "./PlaylistMenu"
import { api, failText } from "../lib/api"
import { isPlaylistNameRejected } from "../lib/playlist-name"
import type { PlaylistSummary } from "../lib/types"
import { Art } from "./common"
import { planStore, showPremium } from "../lib/plan"
import { openCreatePlaylist, openEditPlaylist } from "./Dialog"
import { BeatraMark, Chart, ChevronLeft, ChevronRight, Clock, Download, Gear, Heart, Home, ListMusic, Mic, Plus, Search } from "./icons"
import { FolderIcon } from "../pages/LocalFiles"
import { openImport } from "../lib/import/store"
import { AnnouncementBar } from "./AnnouncementBar"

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
  const [renaming, setRenaming] = useState<string | null>(null)

  useEffect(() => {
    void loadMyPlaylists()
  }, [])

  // Keep this field in step with the Search page's own field.
  const routeQ = route.name === "search" ? (route.q ?? "") : null
  useEffect(() => {
    if (routeQ !== null) setQ((cur) => (cur.trim() === routeQ ? cur : routeQ))
  }, [routeQ])

  // Renamed in place; in the folded sidebar (covers only) there is no room, so in the dialog.
  const rename = (p: PlaylistSummary) => {
    if (!matchMedia("(max-width: 920px)").matches) return setRenaming(p.id)
    api.playlist(p.id).then(openEditPlaylist, () => toast(t.somethingWrong))
  }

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
          <BeatraMark className="brand-mark" />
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
      {item(route.name === "recap", <Chart size={18} />, t.recapTitle, () => navigate({ name: "recap" }))}
      {item(route.name === "playlists", <ListMusic size={18} />, t.playlists, () => navigate({ name: "playlists" }))}
      {item(route.name === "following", <Mic size={18} />, t.followingNav, () => navigate({ name: "following" }))}
      {item(route.name === "local", <FolderIcon size={18} />, t.localFiles, () => navigate({ name: "local" }))}

      <div className="nav-list scroll">
        <div className="nav-section with-action">
          <span>{t.yourPlaylists}</span>
          <span className="nav-actions">
            <button className="nav-add" aria-label={t.newPlaylist} title={t.newPlaylist} onClick={() => openCreatePlaylist()}>
              <Plus size={14} />
            </button>
            <button className="nav-add" aria-label={t.importPlaylist} title={t.importPlaylist} onClick={() => openImport()}>
              <Download size={14} />
            </button>
          </span>
        </div>
        {playlists?.map((p) =>
          renaming === p.id ? (
            <RenameField key={p.id} playlist={p} onDone={() => setRenaming(null)} />
          ) : (
            <button
              key={p.id}
              className={`nav-item ${route.name === "playlist" && route.id === p.id ? "active" : ""}`}
              title={p.name}
              // Songs dragged from a list are dropped here (see drag.ts).
              data-drop-playlist={p.id}
              data-drop-name={p.name}
              onClick={() => navigate({ name: "playlist", id: p.id })}
              onContextMenu={(e) => openPlaylistMenu(e, p, { own: true, onRename: () => rename(p) })}
            >
              <Art className="pl-thumb" src={p.image} small />
              <span>{p.name}</span>
            </button>
          ),
        )}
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

/**
 * A playlist's new name, typed in its place in the sidebar: Enter keeps it,
 * Escape (or leaving the field unchanged) keeps the old one.
 */
function RenameField({ playlist, onDone }: { playlist: PlaylistSummary; onDone: () => void }) {
  const t = useT()
  const [name, setName] = useState(playlist.name)
  const field = useRef<HTMLInputElement>(null)
  const done = useRef(false)
  useEffect(() => {
    field.current?.focus()
    field.current?.select()
  }, [])
  const save = () => {
    if (done.current) return
    done.current = true
    onDone()
    const next = name.trim()
    if (!next || next === playlist.name) return
    api.updatePlaylist(playlist.id, { name: next }).then(
      () => {
        toast(t.playlistSaved)
        void loadMyPlaylists()
      },
      (e) => toast(isPlaylistNameRejected(e) ? t.playlistNameRejected : failText(e, t.somethingWrong), { kind: "error" }),
    )
  }
  return (
    <form
      className="nav-item renaming"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <Art className="pl-thumb" src={playlist.image} small />
      <input
        ref={field}
        value={name}
        maxLength={100}
        spellCheck={false}
        aria-label={t.rename}
        onChange={(e) => setName(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return
          e.preventDefault()
          e.stopPropagation()
          done.current = true
          onDone()
        }}
      />
    </form>
  )
}

/** Window buttons on Windows/Linux, where the window has no native title bar. */
/**
 * Minimize, maximize and close on Windows and Linux (macOS has its own).
 * `fixed`: pinned to the window's corner above everything, wherever the
 * person is (a side panel or Now Playing open).
 */
/** Whether the main window is maximized (for the maximize/restore button), and whether it has focus. */
function useWindowState() {
  const [maximized, setMaximized] = useState(false)
  const [focused, setFocused] = useState(() => document.hasFocus())
  useEffect(() => {
    if (platform === "macos") return
    let alive = true
    let unlisten: (() => void) | null = null
    void import("@tauri-apps/api/window")
      .then(async ({ getCurrentWindow }) => {
        const win = getCurrentWindow()
        const check = () => void win.isMaximized().then((m) => alive && setMaximized(m), () => {})
        check()
        const stop = await win.onResized(check)
        if (alive) unlisten = stop
        else stop()
      })
      .catch(() => {})
    const onFocus = () => setFocused(true)
    const onBlur = () => setFocused(false)
    window.addEventListener("focus", onFocus)
    window.addEventListener("blur", onBlur)
    return () => {
      alive = false
      unlisten?.()
      window.removeEventListener("focus", onFocus)
      window.removeEventListener("blur", onBlur)
    }
  }, [])
  return { maximized, focused }
}

/**
 * Minimize, maximize/restore and close, drawn as the system draws them: on
 * Windows the caption buttons of Windows 10 and 11 (46 x 32 at the window's
 * corner, the system's own icon font, its hover colours and the red close);
 * on Linux the round buttons of GNOME's header bars. Always pinned to the
 * window's top corner, the same on every page.
 */
export function WindowControls() {
  const t = useT()
  const { maximized, focused } = useWindowState()
  if (platform === "macos") return null
  const linux = platform === "linux"
  return (
    <div className={`winctl no-drag ${linux ? "gnome" : "caption"} ${focused ? "" : "blurred"}`}>
      <button aria-label={t.minimize} title={t.minimize} onClick={() => void ipc.windowAction("minimize")}>
        {linux ? <GnomeIcon kind="minimize" /> : <span className="glyph" aria-hidden>{"\uE921"}</span>}
      </button>
      <button aria-label={maximized ? t.restoreWindow : t.maximize} title={maximized ? t.restoreWindow : t.maximize} onClick={() => void ipc.windowAction("toggle_maximize")}>
        {linux ? (
          <GnomeIcon kind={maximized ? "restore" : "maximize"} />
        ) : (
          <span className="glyph" aria-hidden>
            {maximized ? "\uE923" : "\uE922"}
          </span>
        )}
      </button>
      <button className="close" aria-label={t.close} title={t.close} onClick={() => void ipc.windowAction("close")}>
        {linux ? <GnomeIcon kind="close" /> : <span className="glyph" aria-hidden>{"\uE8BB"}</span>}
      </button>
    </div>
  )
}

/** The 16 px symbolic icons of GNOME's window buttons. */
function GnomeIcon({ kind }: { kind: "minimize" | "maximize" | "restore" | "close" }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {kind === "minimize" && <path d="M4.5 11.5h7" />}
      {kind === "maximize" && <rect x="4.3" y="4.3" width="7.4" height="7.4" rx="1.4" />}
      {kind === "restore" && (
        <>
          <rect x="3.8" y="6.2" width="6" height="6" rx="1.2" />
          <path d="M6.2 3.8h4.8a1.2 1.2 0 0 1 1.2 1.2v4.8" />
        </>
      )}
      {kind === "close" && <path d="M5 5l6 6M11 5l-6 6" />}
    </svg>
  )
}

/** "You're offline", at the top of the page while Beatra cannot reach the internet. */
function OfflineBanner() {
  const t = useT()
  const offline = useStore(authStore, (s) => s.offline)
  return offline ? <div className="offline-banner">{t.offline}</div> : null
}

/**
 * A scrolling page with the floating top bar (back/forward, title once
 * scrolled). The bar is a drag region, like a native title bar. The notice and
 * the offline line open the page, inside the scroller: they scroll away with
 * it instead of staying on screen over it.
 */
export function Page({ title, children, flush }: { title?: string; children: ReactNode; flush?: boolean }) {
  const t = useT()
  const nav = useStore(navStore)
  const ref = useRef<HTMLDivElement>(null)
  const [solid, setSolid] = useState(false)
  const solidNow = useRef(false)

  useEffect(() => {
    ref.current?.scrollTo({ top: 0 })
    solidNow.current = false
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
      <div
        className="page scroll"
        ref={ref}
        onScroll={(e) => {
          // Scroll events come many times a frame: the page is told only when the bar changes.
          const next = (e.target as HTMLElement).scrollTop > 40
          if (next !== solidNow.current) {
            solidNow.current = next
            setSolid(next)
          }
        }}
      >
        <AnnouncementBar />
        <OfflineBanner />
        {flush ? children : <div className="page-inner">{children}</div>}
      </div>
    </>
  )
}
