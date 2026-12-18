import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useStore } from "../lib/store"
import { fill, useT } from "../lib/i18n"
import { api } from "../lib/api"
import { toast } from "../lib/app"
import { addToQueue, playNext, startRadio, like, notForMe, playerStore } from "../player/player"
import { menuStore, myPlaylistsStore, loadMyPlaylists } from "./ui"
import { Heart, ListMusic, Plus, QueueIcon, Radio, ThumbDown, ChevronRight } from "./icons"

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
    const close = (e: Event) => {
      if (e.type === "keydown" && (e as KeyboardEvent).key !== "Escape") return
      if (e.type === "pointerdown" && ref.current?.contains(e.target as Node)) return
      menuStore.set(null)
    }
    window.addEventListener("pointerdown", close, true)
    window.addEventListener("keydown", close)
    window.addEventListener("blur", close)
    window.addEventListener("resize", close)
    document.addEventListener("scroll", close, true)
    return () => {
      window.removeEventListener("pointerdown", close, true)
      window.removeEventListener("keydown", close)
      window.removeEventListener("blur", close)
      window.removeEventListener("resize", close)
      document.removeEventListener("scroll", close, true)
    }
  }, [menu])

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
        </>
      ) : (
        <>
          <div className="sub-title">{t.addToPlaylist}</div>
          {playlists == null && <div className="sub-title">{t.loading}</div>}
          {playlists?.length === 0 && <div className="sub-title">{t.playlistsEmpty}</div>}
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
                  (e) => toast(typeof e?.data?.error === "string" ? e.data.error : t.somethingWrong),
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
