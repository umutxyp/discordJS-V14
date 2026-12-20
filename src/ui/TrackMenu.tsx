import { useEffect, useRef, useState } from "react"
import { useStore } from "../lib/store"
import { useT } from "../lib/i18n"
import { api } from "../lib/api"
import { authStore, toast } from "../lib/app"
import { discordBusyStore, playOnDiscord } from "../lib/discord"
import { songLink } from "../lib/collection-core"
import { addToQueue, playNext, startRadio, like, notForMe, playerStore, removeFromQueue } from "../player/player"
import { menuStore, loadMyPlaylists } from "./ui"
import { mainArtist, openArtistByName } from "./Cards"
import { PlaylistChoices, PlaylistMenus, copyLink } from "./PlaylistMenu"
import { useMenuBehaviour, useMenuPosition } from "./menu"
import { Close, Discord, Heart, LinkIcon, ListMusic, Plus, QueueIcon, Radio, ThumbDown, ChevronRight, Note } from "./icons"

/** The right-click menu for a song, and the playlists' own menus next to it. */
export function TrackMenu() {
  return (
    <>
      <SongMenu />
      <PlaylistMenus />
    </>
  )
}

function SongMenu() {
  const t = useT()
  const menu = useStore(menuStore)
  const liked = useStore(playerStore, (s) => s.liked)
  const queueIndex = useStore(playerStore, (s) => s.index)
  const signedIn = useStore(authStore, (s) => s.signedIn && !s.offline)
  const discordBusy = useStore(discordBusyStore)
  const ref = useRef<HTMLDivElement>(null)
  const [sub, setSub] = useState(false)

  const openSub = () => {
    void loadMyPlaylists()
    setSub(true)
  }
  const back = () => {
    setSub(false)
    // Back on the item that opened the list.
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(".to-playlists")?.focus({ preventScroll: true }))
  }
  useMenuBehaviour(menu, ref, () => menuStore.set(null), (e) => {
    const typing = e.target instanceof HTMLInputElement
    // → opens the playlists from their item, ← goes back from them.
    if (e.key === "ArrowRight" && !sub && document.activeElement?.classList.contains("to-playlists")) {
      openSub()
      return true
    }
    if (e.key === "ArrowLeft" && sub && !typing) {
      back()
      return true
    }
    return false
  })
  const pos = useMenuPosition(ref, menu?.x ?? 0, menu?.y ?? 0, [menu, sub])

  useEffect(() => setSub(false), [menu])
  // Keyboard users land on the first item (or the field that finds a playlist).
  useEffect(() => {
    if (!menu) return
    const first = ref.current?.querySelector<HTMLElement>(sub ? "input, [role=menuitem]:not(.menu-back)" : "[role=menuitem]")
    first?.focus({ preventScroll: true })
  }, [menu, sub])

  if (!menu) return null
  const { track } = menu
  // A row of one of the listener's own playlists: it can be taken out of it.
  const own = menu.key.match(/^own:(.+):(\d+)$/)
  // A song waiting in the queue (not the one playing): it can be taken out.
  const queued = menu.key.match(/^queue:(\d+)$/)
  const queuedAt = queued ? Number(queued[1]) : -1
  const isLiked = !!(track.videoId && liked[track.videoId])
  // One of the listener's own files: no radio, likes, playlists or links (they're Beatra's).
  const local = !!track.localId
  const link = local ? null : songLink(track.trackId)
  const artist = mainArtist(track.artist)
  // The song playing (the player bar, Now Playing, the queue's first row): it
  // goes to Discord with what is still to come after it. Any other song alone.
  const isCurrent = menu.key.startsWith("now:") || (queued !== null && queuedAt === queueIndex)
  const run = (fn: () => void) => () => {
    menuStore.set(null)
    fn()
  }

  return (
    <div ref={ref} className="menu" style={{ left: pos.x, top: pos.y }} role="menu" aria-label={track.title}>
      {!sub ? (
        <>
          <button role="menuitem" onClick={run(() => playNext(track))}>
            <QueueIcon size={16} /> {t.playNext}
          </button>
          <button role="menuitem" onClick={run(() => addToQueue(track))}>
            <Plus size={16} /> {t.addToQueue}
          </button>
          {queuedAt > queueIndex && (
            <button role="menuitem" onClick={run(() => removeFromQueue(queuedAt))}>
              <Close size={16} /> {t.removeFromQueue}
            </button>
          )}
          {!local && (
            <>
              <button role="menuitem" onClick={run(() => startRadio(track))}>
                <Radio size={16} /> {t.startRadio}
              </button>
              {signedIn && (
                <button role="menuitem" disabled={!!discordBusy} onClick={run(() => void playOnDiscord(isCurrent ? "current" : track))}>
                  <Discord size={16} /> {t.onDiscord.play}
                </button>
              )}
              <hr />
              <button role="menuitem" className="to-playlists" aria-haspopup="menu" onClick={openSub}>
                <ListMusic size={16} /> <span className="grow">{t.addToPlaylist}</span> <ChevronRight size={14} />
              </button>
              <button role="menuitem" onClick={run(() => void like(track))}>
                <Heart size={16} filled={isLiked} /> {isLiked ? t.liked : t.like}
              </button>
              <button role="menuitem" onClick={run(() => void notForMe(track))}>
                <ThumbDown size={16} /> {t.notForMe}
              </button>
            </>
          )}
          {(artist || link) && <hr />}
          {artist && (
            <button role="menuitem" onClick={run(() => openArtistByName(track.artist))}>
              <Note size={16} /> {t.goToArtist}
            </button>
          )}
          {link && (
            <button role="menuitem" onClick={run(() => copyLink(link))}>
              <LinkIcon size={16} /> {t.copySongLink}
            </button>
          )}
          {own && (
            <>
              <hr />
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
            </>
          )}
        </>
      ) : (
        <PlaylistChoices tracks={[track]} onDone={() => menuStore.set(null)} onBack={back} />
      )}
    </div>
  )
}
