import { useEffect, useRef, useState } from "react"
import { createStore, useStore } from "../lib/store"
import { fill, plural, t as dict, useT } from "../lib/i18n"
import { api, failText, isPlaylistLimit } from "../lib/api"
import { addLayer, currentRoute, navigate, toast } from "../lib/app"
import { copyText } from "../lib/clipboard"
import { fold, playlistLink } from "../lib/collection-core"
import { shuffle as shuffled } from "../lib/format"
import type { PlaylistDetail, PlaylistSummary, Track } from "../lib/types"
import { playTracks } from "../player/player"
import { loadMyPlaylists, myPlaylistsStore } from "./ui"
import { confirmStore, openCreatePlaylist } from "./Dialog"
import { menuStyle, useMenuBehaviour, useMenuPosition } from "./menu"
import { useExit } from "./common"
import { POP_EXIT_MS } from "./motion"
import { ChevronLeft, Close, LinkIcon, ListMusic, Play, Plus, Search, Shuffle } from "./icons"

// ── Shared actions ───────────────────────────────────────────────────────────

/** Copies a link and says so. */
export function copyLink(url: string) {
  copyText(url).then(
    () => toast(dict().linkCopied),
    () => toast(dict().somethingWrong),
  )
}

/** Plays a playlist from its card or menu (its songs are fetched first). */
export async function playPlaylist(id: string, shuffle = false) {
  try {
    const p = await api.playlist(id)
    if (!p.tracks.length) return toast(dict().playlistEmptyToPlay)
    playTracks(shuffle ? shuffled(p.tracks) : p.tracks, 0, { context: { type: "playlist", id, name: p.name } })
  } catch {
    toast(dict().somethingWrong)
  }
}

/**
 * Adds songs to a playlist one after another (the server takes one at a
 * time) and says how it went: songs already in it are skipped, the plan's
 * limit stops it.
 */
export async function addTracksToPlaylist(p: { id: string; name: string }, tracks: Track[]) {
  const t = dict()
  let added = 0
  let already = 0
  // The listener's own files stay on the computer: they can't go into a Beatra playlist.
  tracks = tracks.filter((x) => !x.localId)
  if (!tracks.length) return
  for (const track of tracks) {
    try {
      await api.addToPlaylist(p.id, track)
      added++
    } catch (e: any) {
      if (e?.status === 409) {
        already++
        continue
      }
      toast(isPlaylistLimit(e) ? t.playlistLimitReached : failText(e, t.somethingWrong))
      if (added) void loadMyPlaylists()
      return added
    }
  }
  if (added) void loadMyPlaylists()
  if (!added && already) toast(t.alreadyInPlaylist)
  else if (tracks.length === 1) toast(fill(t.addedToPlaylist, { name: p.name }))
  else toast(fill(t.addedSongsToPlaylist, { songs: plural(t.songCount, added), name: p.name }))
  return added
}

/** Deletes one of the listener's playlists, after asking. */
export function confirmDeletePlaylist(p: { id: string; name: string }) {
  const t = dict()
  confirmStore.set({
    title: t.deletePlaylist,
    text: fill(t.deletePlaylistConfirm, { name: p.name }),
    action: t.delete,
    danger: true,
    onConfirm: async () => {
      try {
        await api.deletePlaylist(p.id)
        toast(t.playlistDeleted)
        void loadMyPlaylists()
        const here = currentRoute()
        if (here.name === "playlist" && here.id === p.id) navigate({ name: "playlists" }, true)
      } catch (e) {
        toast(failText(e, t.somethingWrong))
      }
    },
  })
}

// ── "Add to playlist": the list of the listener's playlists ─────────────────

/**
 * New playlist, then the listener's playlists; with many, a field to find
 * one. Used in a song's menu and for several chosen songs.
 */
export function PlaylistChoices({ tracks, onDone, onBack }: { tracks: Track[]; onDone: () => void; onBack?: () => void }) {
  const t = useT()
  const playlists = useStore(myPlaylistsStore)
  const [q, setQ] = useState("")
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!playlists) void loadMyPlaylists()
  }, [playlists])
  const many = (playlists?.length ?? 0) > 8
  useEffect(() => {
    if (many) field.current?.focus({ preventScroll: true })
  }, [many])
  const words = fold(q)
  const shown = playlists?.filter((p) => !words || fold(p.name).includes(words)) ?? []
  const pick = (p: PlaylistSummary) => {
    onDone()
    void addTracksToPlaylist(p, tracks)
  }
  return (
    <>
      {onBack ? (
        <button role="menuitem" className="menu-back" onClick={onBack}>
          <ChevronLeft size={14} /> <span className="grow">{t.addToPlaylist}</span>
        </button>
      ) : (
        <div className="sub-title">{t.addToPlaylist}</div>
      )}
      {many && (
        <label className="menu-search">
          <Search size={13} />
          <input
            ref={field}
            value={q}
            maxLength={100}
            spellCheck={false}
            placeholder={t.findPlaylist}
            aria-label={t.findPlaylist}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              // Enter takes the only (or first) match.
              if (e.key === "Enter" && shown[0]) {
                e.preventDefault()
                pick(shown[0])
              }
            }}
          />
        </label>
      )}
      <hr />
      {playlists == null && <div className="sub-title">{t.loading}</div>}
      <button
        role="menuitem"
        onClick={() => {
          onDone()
          openCreatePlaylist(tracks)
        }}
      >
        <Plus size={16} /> {t.newPlaylist}
      </button>
      {!!shown.length && <hr />}
      <div className="menu-scroll">
        {shown.map((p) => (
          <button key={p.id} role="menuitem" title={p.name} onClick={() => pick(p)}>
            <ListMusic size={16} /> <span className="grow ellipsis">{p.name}</span>
          </button>
        ))}
      </div>
      {many && words && !shown.length && <div className="sub-title">{t.noPlaylistsFound}</div>}
    </>
  )
}

/** "Add to playlist" for several songs at once (the bar under chosen songs). */
/** `above`: the top edge of the button that opened it (see useMenuPosition). */
export const pickerStore = createStore<{ x: number; y: number; above?: number; tracks: Track[] } | null>(null)
addLayer({ isOpen: () => !!pickerStore.get(), close: () => pickerStore.set(null) })

function PlaylistPicker() {
  const live = useStore(pickerStore)
  const { value: state, leaving } = useExit(live, POP_EXIT_MS)
  const ref = useRef<HTMLDivElement>(null)
  const close = () => pickerStore.set(null)
  useMenuBehaviour(live, ref, close)
  const pos = useMenuPosition(ref, state?.x ?? 0, state?.y ?? 0, [state], state?.above)
  useEffect(() => {
    if (live) ref.current?.querySelector<HTMLElement>("input, [role=menuitem]")?.focus({ preventScroll: true })
  }, [live])
  if (!state) return null
  return (
    <div ref={ref} className={`menu ${leaving ? "leaving" : ""}`} style={menuStyle(pos)} role="menu" inert={leaving}>
      <PlaylistChoices tracks={state.tracks} onDone={close} />
    </div>
  )
}

// ── A playlist's own menu (right-click in the sidebar or on a card) ─────────

interface PlaylistMenuState {
  x: number
  y: number
  playlist: PlaylistSummary
  /** In the sidebar: the listener's own, which can be renamed and deleted. */
  own?: boolean
  onRename?: () => void
}

export const playlistMenuStore = createStore<PlaylistMenuState | null>(null)
addLayer({ isOpen: () => !!playlistMenuStore.get(), close: () => playlistMenuStore.set(null) })

export function openPlaylistMenu(e: { clientX: number; clientY: number; preventDefault(): void }, playlist: PlaylistSummary, opts: { own?: boolean; onRename?: () => void } = {}) {
  e.preventDefault()
  playlistMenuStore.set({ x: e.clientX, y: e.clientY, playlist, ...opts })
}

function PlaylistMenuView() {
  const t = useT()
  const live = useStore(playlistMenuStore)
  const { value: state, leaving } = useExit(live, POP_EXIT_MS)
  const ref = useRef<HTMLDivElement>(null)
  // Whether it is public (so it has a link) is known from the playlist itself.
  const [detail, setDetail] = useState<PlaylistDetail | null>(null)
  const close = () => playlistMenuStore.set(null)
  useMenuBehaviour(live, ref, close)
  const pos = useMenuPosition(ref, state?.x ?? 0, state?.y ?? 0, [state, detail])
  useEffect(() => {
    setDetail(null)
    if (!state) return
    ref.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true })
    let alive = true
    api.playlist(state.playlist.id).then(
      (d) => alive && setDetail(d),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [state])
  if (!state) return null
  const { playlist } = state
  const link = detail?.isPublic && detail.id === playlist.id ? playlistLink(playlist.id) : null
  const run = (fn: () => void) => () => {
    close()
    fn()
  }
  return (
    <div ref={ref} className={`menu ${leaving ? "leaving" : ""}`} style={menuStyle(pos)} role="menu" aria-label={playlist.name} inert={leaving}>
      <button role="menuitem" onClick={run(() => void playPlaylist(playlist.id))}>
        <Play size={14} /> {t.play}
      </button>
      <button role="menuitem" onClick={run(() => void playPlaylist(playlist.id, true))}>
        <Shuffle size={15} /> {t.shuffle}
      </button>
      {link && (
        <button role="menuitem" onClick={run(() => copyLink(link))}>
          <LinkIcon size={16} /> {t.copyLink}
        </button>
      )}
      {state.own && (
        <>
          <hr />
          {state.onRename && (
            <button role="menuitem" onClick={run(state.onRename)}>
              <ListMusic size={16} /> {t.rename}
            </button>
          )}
          <button role="menuitem" className="danger" onClick={run(() => confirmDeletePlaylist(playlist))}>
            <Close size={16} /> {t.delete}
          </button>
        </>
      )}
    </div>
  )
}

/** The pop-up menus of this file; drawn once, next to the song menu. */
export function PlaylistMenus() {
  return (
    <>
      <PlaylistMenuView />
      <PlaylistPicker />
    </>
  )
}
