import { ArtistLink } from "./Cards"
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { useStore } from "../lib/store"
import { appearanceStore } from "../lib/theme"
import { formatTime, trackKey } from "../lib/format"
import { fill, plural, useT } from "../lib/i18n"
import { followRows, type Sort, type SortBy } from "../lib/collection-core"
import type { Track } from "../lib/types"
import { playerStore, playTracks, queueMany, like, toggle, currentTrack, warm, cancelWarm, type PlayContext } from "../player/player"
import { menuStore, openTrackMenu } from "./ui"
import { pickerStore } from "./PlaylistMenu"
import { dragging, pressToDrag } from "./drag"
import { Art } from "./common"
import { ChevronDown, Clock, Close, Heart, ListMusic, More, Play, Plus, QueueIcon } from "./icons"
import { shortcutKey } from "../lib/keys-core"
import { rowWindow } from "../lib/window-core"
import { scrolledRecently } from "../lib/scrolling"

/** Lists longer than this draw only the rows near the screen. */
const WINDOW_FROM = 200
/** Rows drawn beyond the screen, above and below, so scrolling never shows a gap. */
const OVERSCAN = 12
/** The drawn rows change in steps of this many, so scrolling redraws the list now and then, not at every row. */
const WINDOW_STEP = 8
const ROW_HEIGHT = 46

/** Asks every song list on screen to scroll the song that plays into view. */
export function revealPlaying() {
  window.dispatchEvent(new Event("beatra:reveal-playing"))
}

/** What the list does for the rows; one object for the whole list, so rows skip redrawing. */
interface RowActions {
  play(i: number): void
  select(i: number, e: React.MouseEvent): boolean
  press(i: number, e: React.PointerEvent): void
  menu(i: number, e: Parameters<typeof openTrackMenu>[0], above?: number): void
}

/**
 * A numbered list of songs; double-click (or the play button) plays from that
 * row. Shift or Cmd/Ctrl-click chooses several, for the bar under the list
 * (add to a playlist or the queue, or take out of the listener's playlist).
 * Songs can be dragged onto a playlist in the sidebar, and within the
 * listener's own playlist to move them (`onReorder`). Long lists draw only
 * the rows near the screen.
 */
export function TrackList({
  tracks,
  showArt = true,
  context,
  playContext,
  onPlayTrack,
  indexes,
  onReorder,
  onRemove,
  selectable = true,
}: {
  tracks: Track[]
  showArt?: boolean
  context: string
  /** What the list is (a playlist, an artist…), shown as where the music plays from. */
  playContext?: PlayContext
  /** A row was started (not paused): the search page reports which result was played. */
  onPlayTrack?: (track: Track, index: number) => void
  /**
   * A sorted or filtered view: row i is song `indexes[i]` of the list as it
   * is saved, which `onRemove` is told.
   */
  indexes?: number[]
  /** Rows can be dragged to another place: song `from` goes to the gap `line` (0 to the length). */
  onReorder?: (from: number, line: number) => void
  /** Takes songs (their saved indexes) out of the list: those chosen, or a row's by its menu. */
  onRemove?: (saved: number[]) => void
  selectable?: boolean
}) {
  const t = useT()
  // Compact lists changes the rows' height: drawn (and measured) again.
  const compact = useStore(appearanceStore, (a) => a.compact)
  const current = useStore(playerStore, (s) => (s.index >= 0 ? s.queue[s.index] : null))
  const playing = useStore(playerStore, (s) => s.playing)
  const liked = useStore(playerStore, (s) => s.liked)
  const menu = useStore(menuStore)
  const currentKey = current ? trackKey(current) : null
  const saved = (i: number) => (indexes ? indexes[i] : i)
  const keyOf = (i: number) => `${context}:${saved(i)}`

  const wrap = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const windowed = tracks.length > WINDOW_FROM
  const [rowH, setRowH] = useState(ROW_HEIGHT)
  const [range, setRange] = useState({ start: 0, end: 60 })
  const [focused, setFocused] = useState(-1)
  const [line, setLine] = useState<number | null>(null)
  const [selected, setSelected] = useState<ReadonlySet<number>>(() => new Set())
  const anchor = useRef(-1)

  // The page that scrolls the list.
  const scroller = () => list.current?.closest<HTMLElement>(".scroll") ?? null

  // Rows are all the same height (app.css); measured once drawn, for the
  // window, and again only when that height can change (not after every
  // redraw: reading it makes the web view lay the page out there and then).
  const hasRows = tracks.length > 0
  useLayoutEffect(() => {
    const h = list.current?.querySelector<HTMLElement>(".track-row")?.offsetHeight
    if (h && h !== rowH) setRowH(h)
  }, [compact, windowed, hasRows, showArt])

  // Which rows are near the screen, kept in step with scrolling and resizing:
  // looked at once a frame at most, and redrawn only when the range steps on.
  useLayoutEffect(() => {
    const el = list.current
    const page = scroller()
    if (!windowed || !el || !page) return
    let frame = 0
    const update = () => {
      frame = 0
      const top = el.getBoundingClientRect().top - page.getBoundingClientRect().top
      const { start, end } = rowWindow(top, page.clientHeight, rowH, tracks.length, OVERSCAN, WINDOW_STEP)
      setRange((r) => (r.start === start && r.end === end ? r : { start, end }))
    }
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    page.addEventListener("scroll", soon, { passive: true })
    const ro = new ResizeObserver(soon)
    ro.observe(page)
    return () => {
      cancelAnimationFrame(frame)
      page.removeEventListener("scroll", soon)
      ro.disconnect()
    }
  }, [windowed, rowH, tracks.length])

  // Another list: the choice starts over.
  useEffect(() => {
    setSelected(new Set())
    anchor.current = -1
  }, [context])
  // The same list with other rows (a refresh, a change made elsewhere): the
  // choice is of songs, not of places, so it stays on them, and "Remove" never
  // means whatever moved up into the row.
  const chosenIn = useRef(tracks)
  useLayoutEffect(() => {
    const now = followRows(chosenIn.current, tracks, selected, trackKey)
    chosenIn.current = tracks
    if (now === selected) return
    setSelected(now)
    anchor.current = -1
  }, [tracks])

  // With songs chosen: Escape, or a click somewhere else, lets go of them.
  const hasSelection = selected.size > 0
  useEffect(() => {
    if (!hasSelection) return
    const clear = () => {
      setSelected(new Set())
      anchor.current = -1
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || menuStore.get() || pickerStore.get() || document.querySelector("[role=dialog]")) return
      clear()
    }
    const onDown = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target : null
      if (!el || wrap.current?.contains(el) || el.closest(".menu, .dialog-backdrop, [data-drop-playlist], .toasts")) return
      clear()
    }
    window.addEventListener("keydown", onKey)
    window.addEventListener("pointerdown", onDown, true)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("pointerdown", onDown, true)
    }
  }, [hasSelection])

  // "Show the song that plays": scrolled to the middle of the page, drawn or not.
  useEffect(() => {
    const reveal = () => {
      const i = currentKey ? tracks.findIndex((x) => trackKey(x) === currentKey) : -1
      const el = list.current
      const page = scroller()
      if (i < 0 || !el || !page) return
      const top = el.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop + i * rowH
      page.scrollTo({ top: Math.max(0, top - page.clientHeight / 2 + rowH / 2), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
    }
    window.addEventListener("beatra:reveal-playing", reveal)
    return () => window.removeEventListener("beatra:reveal-playing", reveal)
  }, [tracks, currentKey, rowH])

  // The latest of everything the rows' actions need, read when they run.
  const latest = useRef({ tracks, currentKey, onPlayTrack, onReorder, onRemove, saved, keyOf, selected, selectable, rowH, playContext })
  latest.current = { tracks, currentKey, onPlayTrack, onReorder, onRemove, saved, keyOf, selected, selectable, rowH, playContext }
  const actions = useMemo<RowActions>(
    () => ({
      play(i) {
        const { tracks, currentKey, onPlayTrack, playContext } = latest.current
        const track = tracks[i]
        if (!track) return
        if (currentKey === trackKey(track) && currentTrack()) toggle()
        else {
          onPlayTrack?.(track, i)
          playTracks(tracks, i, { context: playContext })
        }
      },
      // Shift: from the last chosen row to this one; Cmd/Ctrl: this one in or out.
      // A plain click on a row's free space, with songs chosen: only this one.
      select(i, e) {
        const { selected, selectable } = latest.current
        if (!selectable) return false
        const mod = e.metaKey || e.ctrlKey
        if (!mod && !e.shiftKey) {
          if (!selected.size || (e.target as Element).closest("button, a, .t-main")) return false
          setSelected(new Set([i]))
          anchor.current = i
          return true
        }
        if (e.shiftKey && anchor.current >= 0) {
          const [a, b] = anchor.current < i ? [anchor.current, i] : [i, anchor.current]
          const next = new Set(mod ? selected : [])
          for (let k = a; k <= b; k++) next.add(k)
          setSelected(next)
        } else {
          const next = new Set(selected)
          if (next.has(i)) next.delete(i)
          else next.add(i)
          setSelected(next)
          anchor.current = i
        }
        return true
      },
      press(i, e) {
        pressToDrag(e, () => {
          const { tracks, selected, onReorder, rowH } = latest.current
          const rows = selected.has(i) && selected.size > 1 ? [...selected].sort((a, b) => a - b) : [i]
          // Where the drop line goes: the gap nearest the pointer, over the list only.
          const lineAt = (x: number, y: number) => {
            const r = list.current?.getBoundingClientRect()
            if (!r || x < r.left || x > r.right || y < r.top - rowH || y > r.bottom + rowH) return null
            return Math.max(0, Math.min(tracks.length, Math.round((y - r.top) / rowH)))
          }
          const moving = onReorder && rows.length === 1
          return {
            tracks: rows.map((r) => tracks[r]).filter(Boolean),
            scroller: scroller(),
            onMove: moving ? (x, y) => setLine(lineAt(x, y)) : undefined,
            onDrop: moving
              ? (x, y) => {
                  const at = lineAt(x, y)
                  if (at == null) return
                  setSelected(new Set())
                  onReorder(i, at)
                }
              : undefined,
            onEnd: () => setLine(null),
          }
        })
      },
      // The menu keeps the page's removal of now, which knows the list this row is in.
      menu(i, e, above) {
        const { tracks, onRemove, saved, keyOf } = latest.current
        const remove = onRemove && (() => {
          setSelected(new Set())
          onRemove([saved(i)])
        })
        openTrackMenu(e, tracks[i], keyOf(i), above, remove)
      },
    }),
    [],
  )

  // Drawn rows: everything, or (long lists) those near the screen plus the
  // focused row and the row whose menu is open, so neither is lost.
  const menuRow = menu && menu.key.startsWith(`${context}:`) ? tracks.findIndex((_, i) => keyOf(i) === menu.key) : -1
  let rows: number[]
  if (!windowed) rows = tracks.map((_, i) => i)
  else {
    const set = new Set<number>()
    for (let i = range.start; i < Math.min(range.end, tracks.length); i++) set.add(i)
    if (focused >= 0 && focused < tracks.length) set.add(focused)
    if (menuRow >= 0) set.add(menuRow)
    rows = [...set].sort((a, b) => a - b)
  }

  const chosen = [...selected].filter((i) => i < tracks.length).sort((a, b) => a - b)
  const chosenTracks = chosen.map((i) => tracks[i])

  return (
    <div className="tracks-wrap" ref={wrap}>
      <div
        ref={list}
        className={`tracks ${windowed ? "windowed" : ""} ${onReorder ? "reorderable" : ""}`}
        role="list"
        style={windowed ? { height: tracks.length * rowH } : undefined}
        onFocus={(e) => {
          const row = (e.target as Element).closest<HTMLElement>("[data-index]")
          if (row) setFocused(Number(row.dataset.index))
        }}
        onBlur={(e) => {
          if (!list.current?.contains(e.relatedTarget as Node | null)) setFocused(-1)
        }}
        onKeyDown={(e) => {
          // Cmd/Ctrl+A: every song of the list.
          if (selectable && (e.metaKey || e.ctrlKey) && shortcutKey(e.key, e.code) === "a" && !(e.target instanceof HTMLInputElement)) {
            e.preventDefault()
            setSelected(new Set(tracks.map((_, i) => i)))
          }
        }}
      >
        {rows.map((i) => {
          const track = tracks[i]
          const key = keyOf(i)
          return (
            <Row
              key={key}
              track={track}
              index={i}
              top={windowed ? i * rowH : undefined}
              showArt={showArt}
              isCurrent={currentKey === trackKey(track)}
              // Only the current row shows play/pause: the others keep their props, and stay as they are.
              playing={playing && currentKey === trackKey(track)}
              liked={!!(track.videoId && liked[track.videoId])}
              menuOpen={menu?.key === key}
              selected={selected.has(i)}
              handle={!!onReorder}
              actions={actions}
            />
          )
        })}
        {line != null && <div className="drop-line" style={{ top: line * rowH - 1 }} aria-hidden="true" />}
      </div>
      {chosen.length > 0 && (
        <div className="bulk-bar" role="toolbar" aria-label={fill(t.songsSelected, { songs: plural(t.songCount, chosen.length) })}>
          <span className="count" role="status">
            {fill(t.songsSelected, { songs: plural(t.songCount, chosen.length) })}
          </span>
          <button className="btn" onClick={() => queueMany(chosenTracks, true)}>
            <QueueIcon size={15} /> {t.playNext}
          </button>
          <button className="btn" onClick={() => queueMany(chosenTracks, false)}>
            <Plus size={15} /> {t.addToQueue}
          </button>
          <button
            className="btn"
            aria-haspopup="menu"
            hidden={chosenTracks.every((x) => !!x.localId)}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              pickerStore.set({ x: r.left, y: r.bottom + 4, above: r.top - 4, tracks: chosenTracks.filter((x) => !x.localId) })
            }}
          >
            <ListMusic size={15} /> {t.addToPlaylist} <ChevronDown size={12} />
          </button>
          {onRemove && (
            <button
              className="btn danger"
              onClick={() => {
                setSelected(new Set())
                onRemove(chosen.map(saved))
              }}
            >
              <Close size={14} /> {t.removeFromPlaylist}
            </button>
          )}
          <button className="icon-btn" aria-label={t.deselect} title={t.deselect} onClick={() => setSelected(new Set())}>
            <Close size={15} />
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * The column titles over a song list: the number (the list's own order),
 * Title and Artist, and the length. A click sorts by that column, a second
 * the other way, a third back to the list's own order.
 */
export function TrackListHeader({ sort, onSort }: { sort: Sort | null; onSort: (by: SortBy | null) => void }) {
  const t = useT()
  const arrow = (by: SortBy) => (sort?.by === by ? <ChevronDown size={11} className={`sort-arrow ${sort.dir === 1 ? "up" : ""}`} /> : null)
  const aria = (by: SortBy) => (sort?.by === by ? (sort.dir === 1 ? "ascending" : "descending") : undefined)
  return (
    <div className="tracks-head" role="group" aria-label={t.sortBy}>
      <div className="t-num">
        <button className={!sort ? "on" : ""} aria-pressed={!sort} title={t.originalOrder} aria-label={t.originalOrder} onClick={() => onSort(null)}>
          #
        </button>
      </div>
      <div className="t-main">
        <button className={sort?.by === "title" ? "on" : ""} aria-sort={aria("title")} onClick={() => onSort("title")}>
          {t.title} {arrow("title")}
        </button>
        <span className="sep" aria-hidden="true">
          ·
        </span>
        <button className={sort?.by === "artist" ? "on" : ""} aria-sort={aria("artist")} onClick={() => onSort("artist")}>
          {t.artistLabel} {arrow("artist")}
        </button>
      </div>
      <div />
      <div className="t-dur">
        <button className={sort?.by === "duration" ? "on" : ""} aria-sort={aria("duration")} title={t.duration} aria-label={t.duration} onClick={() => onSort("duration")}>
          {arrow("duration")} <Clock size={14} />
        </button>
      </div>
      <div />
    </div>
  )
}

const Row = memo(function Row({
  track,
  index,
  top,
  showArt,
  isCurrent,
  playing,
  liked,
  menuOpen,
  selected,
  handle,
  actions,
}: {
  track: Track
  index: number
  /** Long lists: where the row sits (rows are placed rather than stacked). */
  top?: number
  showArt: boolean
  isCurrent: boolean
  playing: boolean
  liked: boolean
  menuOpen: boolean
  selected: boolean
  /** In the listener's own playlist: a grip shows that rows can be dragged. */
  handle: boolean
  actions: RowActions
}) {
  const t = useT()
  const onPlay = () => actions.play(index)
  // Came under the pointer by scrolling (see onMouseEnter).
  const slid = useRef(false)
  return (
    <div
      className={`track-row ${index % 2 ? "" : "odd"} ${isCurrent ? "current" : ""} ${menuOpen ? "menu-open" : ""} ${selected ? "selected" : ""}`}
      role="listitem"
      data-index={index}
      style={top != null ? { top } : undefined}
      onClickCapture={(e) => {
        // Choosing songs: the click does not also play or open anything.
        if ((e.target as Element).closest(".t-like, .t-more")) return
        if (actions.select(index, e)) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}
      onDoubleClick={(e) => {
        // The buttons, the cover and the title already act on a single click.
        if (e.metaKey || e.ctrlKey || e.shiftKey || (e.target as Element).closest("button, a, .t-main")) return
        onPlay()
      }}
      onPointerDown={(e) => {
        if ((e.target as Element).closest("button, a, input")) return
        actions.press(index, e)
      }}
      // The song gets ready when the row is pointed at, not when scrolling
      // slides it under a still pointer: that would look up every row that
      // passes. Moving the pointer over it afterwards counts.
      onMouseEnter={() => {
        if (dragging()) return
        if (scrolledRecently()) slid.current = true
        else warm(track)
      }}
      onMouseMove={() => {
        if (!slid.current || dragging() || scrolledRecently()) return
        slid.current = false
        warm(track)
      }}
      onMouseLeave={() => {
        slid.current = false
        cancelWarm()
      }}
      onContextMenu={(e) => actions.menu(index, e)}
    >
      {handle && (
        <span className="t-handle" aria-hidden="true" title={t.dragToSort}>
          <i />
          <i />
          <i />
        </span>
      )}
      <div className="t-num">
        {isCurrent ? (
          <span className="n">
            <span className={`eq-bars ${playing ? "" : "paused"}`}>
              <i />
              <i />
              <i />
            </span>
          </span>
        ) : (
          <span className="n">{index + 1}</span>
        )}
        <button className="hover-play icon-btn" aria-label={t.play} onClick={(e) => e.detail <= 1 && onPlay()}>
          <Play size={16} />
        </button>
      </div>
      {/* The cover and title play on one click; the rest of the row on a double click. */}
      {/* e.detail: the second click of a double click must not pause what the first started. */}
      <div className="t-main" onClick={(e) => e.detail <= 1 && onPlay()}>
        {showArt && <Art className="t-art" src={track.artwork} small />}
        <div className="t-text">
          <div className="t-title">{track.title}</div>
          {track.artist && (
            <div className="t-artist">
              <ArtistLink line={track.artist} />
            </div>
          )}
        </div>
      </div>
      <button className={`icon-btn t-like ${liked ? "on" : ""}`} aria-label={liked ? t.liked : t.like} onClick={() => void like(track)} hidden={!!track.localId}>
        <Heart size={17} filled={liked} />
      </button>
      <div className="t-dur">{track.duration ? formatTime(track.duration) : ""}</div>
      <button
        className="icon-btn t-more"
        aria-label={t.more}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={(e) => {
          // A second click closes the menu it opened (TrackMenu leaves this click to it).
          if (menuOpen) return menuStore.set(null)
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
          actions.menu(index, { clientX: r.left - 180, clientY: r.bottom + 4, preventDefault() {} }, r.top - 4)
        }}
      >
        <More size={17} />
      </button>
    </div>
  )
})
