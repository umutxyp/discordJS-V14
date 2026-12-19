import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useStore } from "../lib/store"
import { fill, useT } from "../lib/i18n"
import { api, isPlaylistLimit } from "../lib/api"
import { toast } from "../lib/app"
import { addToQueue, playNext, startRadio, like, notForMe, playerStore } from "../player/player"
import { menuStore, myPlaylistsStore, loadMyPlaylists } from "./ui"
import { openCreatePlaylist } from "./Dialog"
import { Close, Heart, ListMusic, Plus, QueueIcon, Radio, ThumbDown, ChevronRight } from "./icons"

/** The right-click menu for a song. */
export function TrackMenu() {
  const t = useT()
  const menu = useStore(menuStore)
  const liked = useStore(playerStore, (s) => s.liked)
  const playlists = useStore(myPlaylistsStore)
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const [sub, setSub] = useState(false)

  useEffect(() => {
    if (!menu) return
    setSub(false)
    // What opened it from the keyboard (the ⋯ button) gets the focus back on Escape.
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
    const close = (e: Event) => {
      if (e.type === "keydown") {
        const key = (e as KeyboardEvent).key
        if (key === "ArrowDown" || key === "ArrowUp") {
          // Up and down move through the items.
          e.preventDefault()
          const items = [...(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])]
          const at = items.indexOf(document.activeElement as HTMLElement)
          const next = key === "ArrowDown" ? (at + 1) % items.length : (at - 1 + items.length) % items.length
          items[next]?.focus()
          return
        }
        if (key !== "Escape") return
      }
      // The person scrolling or clicking outside; not the menu's own list, and
      // not something scrolling by itself (synced lyrics).
      if ((e.type === "pointerdown" || e.type === "wheel") && ref.current?.contains(e.target as Node)) return
      // The ⋯ button that opened it: its click closes it (closed here, the click would open it again).
      if (e.type === "pointerdown" && e.target instanceof Element && e.target.closest(".t-more[aria-expanded=true]")) return
      menuStore.set(null)
      if (e.type === "keydown" && opener?.isConnected && !ref.current?.contains(opener)) opener.focus({ preventScroll: true })
    }
    window.addEventListener("pointerdown", close, true)
    window.addEventListener("keydown", close)
    window.addEventListener("blur", close)
    window.addEventListener("resize", close)
    window.addEventListener("wheel", close, { capture: true, passive: true })
    return () => {
      window.removeEventListener("pointerdown", close, true)
      window.removeEventListener("keydown", close)
      window.removeEventListener("blur", close)
      window.removeEventListener("resize", close)
      window.removeEventListener("wheel", close, { capture: true })
    }
  }, [menu])

  // Keyboard users land on the first item.
  useEffect(() => {
    if (menu) ref.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true })
  }, [menu, sub])

  useLayoutEffect(() => {
    if (!menu || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    setPos({
      x: Math.max(8, Math.min(menu.x, window.innerWidth - r.width - 8)),
      y: Math.max(8, Math.min(menu.y, window.innerHeight - r.height - 8)),
    })
  }, [menu, sub])

  if (!menu) return null
  const { track } = menu
  // A row of one of the listener's own playlists: it can be taken out of it.
  const own = menu.key.match(/^own:(.+):(\d+)$/)
  const isLiked = !!(track.videoId && liked[track.videoId])
  const run = (fn: () => void) => () => {
    menuStore.set(null)
    fn()
  }

  return (
    <div ref={ref} className="menu" style={{ left: pos.x, top: pos.y }} role="menu">
      {!sub ? (
        <>
          <button role="menuitem" onClick={run(() => playNext(track))}>
            <QueueIcon size={16} /> {t.playNext}
          </button>
          <button role="menuitem" onClick={run(() => addToQueue(track))}>
            <Plus size={16} /> {t.addToQueue}
          </button>
          <button role="menuitem" onClick={run(() => startRadio(track))}>
            <Radio size={16} /> {t.startRadio}
          </button>
          <hr />
          <button
            role="menuitem"
            onClick={() => {
              if (!playlists) void loadMyPlaylists()
              setSub(true)
            }}
          >
            <ListMusic size={16} /> <span style={{ flex: 1 }}>{t.addToPlaylist}</span> <ChevronRight size={14} />
          </button>
          <button role="menuitem" onClick={run(() => void like(track))}>
            <Heart size={16} filled={isLiked} /> {isLiked ? t.liked : t.like}
          </button>
          <button role="menuitem" onClick={run(() => void notForMe(track))}>
            <ThumbDown size={16} /> {t.notForMe}
          </button>
          {own && (
            <button
              role="menuitem"
              onClick={run(() =>
                api.removeFromPlaylist(own[1], Number(own[2])).then(
                  () => {
                    toast(t.removedFromPlaylist)
                    void loadMyPlaylists()
                  },
                  () => toast(t.somethingWrong),
                ),
              )}
            >
              <Close size={16} /> {t.removeFromPlaylist}
            </button>
          )}
        </>
      ) : (
        <>
          <div className="sub-title">{t.addToPlaylist}</div>
          {playlists == null && <div className="sub-title">{t.loading}</div>}
          <button role="menuitem" onClick={run(() => openCreatePlaylist(track))}>
            <Plus size={16} /> {t.newPlaylist}
          </button>
          {!!playlists?.length && <hr />}
          {playlists?.map((p) => (
            <button
              key={p.id}
              role="menuitem"
              onClick={run(() =>
                api.addToPlaylist(p.id, track).then(
                  () => {
                    toast(fill(t.addedToPlaylist, { name: p.name }))
                    void loadMyPlaylists()
                  },
                  (e) => toast(isPlaylistLimit(e) ? t.playlistLimitReached : e?.status === 409 ? t.alreadyInPlaylist : t.somethingWrong),
                ),
              )}
            >
              <ListMusic size={16} /> <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</span>
            </button>
          ))}
        </>
      )}
    </div>
  )
}
