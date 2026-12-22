import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { useStore, useVisibleStore } from "../lib/store"
import { fill, langStore, useT, type Dict } from "../lib/i18n"
import { api, isOfflineError } from "../lib/api"
import { authStore, navigate, type Route } from "../lib/app"
import { trackKey } from "../lib/format"
import type { Lyrics, Track } from "../lib/types"
import {
  playerStore,
  timeStore,
  historyStore,
  jumpTo,
  removeFromQueue,
  clearUpcoming,
  moveInQueue,
  playNow,
  seek,
  type PlayContext,
  type QueueTrack,
} from "../player/player"
import { uiStore, openTrackMenu } from "./ui"
import { Art, Collapse, usePresence } from "./common"
import { ChevronDown, Close, Plus, Radio } from "./icons"
import { reflowMain } from "./reflow"
import { LAYOUT_MS, NOW_PLAYING_MS } from "./motion"
import {
  OFFSET_STEP,
  getLyricsOffset,
  lyricsOffsetKey,
  lyricsOffsetsVersion,
  nudgeLyricsOffset,
  setLyricsOffset,
  subscribeLyricsOffsets,
  syncedLineAt,
} from "../lib/lyricsOffset"

export function SidePanel() {
  const t = useT()
  const panel = useStore(uiStore, (s) => s.panel)
  const nowOpen = useStore(uiStore, (s) => s.nowPlaying)
  const hasTrack = useStore(playerStore, (s) => s.index >= 0)
  const open = !!panel
  const { mounted, shown } = usePresence(open, LAYOUT_MS)
  // Now Playing covers the whole window: the panel keeps its place under it,
  // so nothing behind moves as Now Playing opens or closes. What it shows is
  // left out once Now Playing is fully in (no lyrics kept running unseen),
  // and back before Now Playing starts to leave.
  const covered = nowOpen && hasTrack
  const { mounted: drawn } = usePresence(!covered, NOW_PLAYING_MS)
  // While it slides shut, keep showing what it showed.
  const last = useRef(panel)
  if (panel) last.current = panel
  const view = panel ?? last.current
  // Queue ⇄ lyrics: the new one fades in (not on the panel's first opening, which slides in).
  const seen = useRef<{ view: typeof view; swapped: boolean } | null>(null)
  if (!mounted) seen.current = null
  else if (!seen.current) seen.current = { view, swapped: false }
  else if (seen.current.view !== view) seen.current = { view, swapped: true }
  const swapped = !!seen.current?.swapped
  // The main area narrows (or widens) with the panel: what is in it follows
  // smoothly instead of switching layouts on the way (see reflow.ts).
  const aside = useRef<HTMLElement>(null)
  const wasShown = useRef(false)
  useLayoutEffect(() => {
    if (shown === wasShown.current) return
    wasShown.current = shown
    const el = aside.current
    if (!el || getComputedStyle(el).position === "absolute") return
    const full = parseFloat(getComputedStyle(el).getPropertyValue("--side-w")) || 0
    // From where it is now: closed again half-way open, it only has half the way to go
    // (and its transition, reversed, takes that share of the time).
    const now = el.getBoundingClientRect().width
    const delta = now - (shown ? full : 0)
    if (full > 0) reflowMain(delta, Math.round(LAYOUT_MS * Math.min(1, Math.abs(delta) / full)))
  }, [shown])
  if (!mounted || !view) return null
  return (
    <aside ref={aside} className={`side-panel ${shown ? "open" : ""} ${covered ? "covered" : ""}`} aria-hidden={!open || covered} inert={!open || covered}>
      <div className="side-inner">
        <div className="side-head" data-tauri-drag-region>
          <h3 key={view} className={swapped ? "side-swap" : undefined} data-tauri-drag-region>
            {view === "queue" ? t.queue : t.lyrics}
          </h3>
          <div className="side-head-tools">
            {view === "lyrics" && <LyricsTimingBar compact />}
            <button className="icon-btn" aria-label={t.close} onClick={() => uiStore.set((s) => ({ ...s, panel: null }))}>
              <Close size={16} />
            </button>
          </div>
        </div>
        <div key={view} className={`side-body scroll ${swapped ? "side-swap" : ""}`}>
          {drawn && (view === "queue" ? <QueueList /> : <LyricsView />)}
        </div>
      </div>
    </aside>
  )
}

/** The page a context opens (where the music plays from), if it has one. */
export function contextRoute(ctx: PlayContext | null): Route | null {
  if (!ctx) return null
  switch (ctx.type) {
    case "playlist":
      return ctx.id ? { name: "playlist", id: ctx.id } : null
    case "artist":
      return ctx.id ? { name: "artist", id: ctx.id, title: ctx.name } : null
    case "mix":
      return ctx.id ? { name: "mix", id: ctx.id } : null
    // A release of a followed artist (its Deezer id).
    case "album":
      return ctx.id && /^\d{1,12}$/.test(ctx.id) ? { name: "release", id: ctx.id, title: ctx.name } : null
    case "liked":
      return { name: "liked" }
    case "recent":
      return { name: "recent" }
    case "local":
      return { name: "local" }
    case "recap":
      return { name: "recap" }
    case "search":
      return { name: "search", q: ctx.name }
    default:
      return null
  }
}

/** A context's name as shown ("Midnight Drive Radio", "“rainy night”"). */
export function contextName(ctx: PlayContext, t: Dict): string {
  if (ctx.type === "radio") return fill(t.radioOf, { name: ctx.name })
  if (ctx.type === "search") return fill(t.searchOf, { name: ctx.name })
  return ctx.name
}

/** Where the music plays from: a link to it when it has a page, else its name. */
export function ContextLink({ context, className }: { context: PlayContext; className?: string }) {
  const t = useT()
  const route = contextRoute(context)
  const name = contextName(context, t)
  if (!route) return <span className={className}>{name}</span>
  return (
    <button type="button" className={`context-link ${className ?? ""}`} onClick={() => navigate(route)}>
      {name}
    </button>
  )
}

/** A translated sentence with something drawn in place of its {name} (a link). */
export function Template({ text, name }: { text: string; name: React.ReactNode }) {
  const at = text.indexOf("{name}")
  if (at < 0) return <>{text} {name}</>
  return (
    <>
      {text.slice(0, at)}
      {name}
      {text.slice(at + 6)}
    </>
  )
}

type Section = "queued" | "list" | "radio"

/**
 * What is still to come, in the order it plays, split the way the listener
 * thinks of it: the songs they queued (a run right after this song), the rest
 * of the list it plays from, and the radio's picks at the end.
 */
function sections(queue: QueueTrack[], index: number): { section: Section; at: number }[] {
  const out: { section: Section; at: number }[] = []
  let lastList = index
  for (let i = index + 1; i < queue.length; i++) if (!queue[i].radio || queue[i].queued) lastList = i
  let mine = true
  for (let i = index + 1; i < queue.length; i++) {
    if (!queue[i].queued) mine = false
    out.push({ section: mine ? "queued" : i > lastList ? "radio" : "list", at: i })
  }
  return out
}

/** Rows of the queue drawn at a time (QueueList). */
const QUEUE_PAGE = 100

/** At the end of the rows drawn so far: once it comes near the panel's view, the next page is drawn. */
function MoreRows({ onShow }: { onShow: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const show = useRef(onShow)
  show.current = onShow
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const seen = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && show.current(), { root: el.closest(".scroll"), rootMargin: "600px 0px" })
    seen.observe(el)
    return () => seen.disconnect()
  }, [])
  return <div ref={ref} className="q-more" aria-hidden />
}

function QueueList() {
  const t = useT()
  // Each part on its own: the list does not redraw as the volume or the download moves.
  const queue = useStore(playerStore, (s) => s.queue)
  const index = useStore(playerStore, (s) => s.index)
  const context = useStore(playerStore, (s) => s.context)
  const history = useStore(historyStore)
  const [historyOpen, setHistoryOpen] = useState(false)
  const current = queue[index]
  const rows = sections(queue, index)
  // A long queue (all of Liked Songs: thousands) is drawn as it is scrolled to, a page of rows at a time.
  const [limit, setLimit] = useState(QUEUE_PAGE)
  const shown = rows.slice(0, limit)
  const of = (section: Section) => shown.filter((r) => r.section === section)
  const mine = of("queued")
  const list = of("list")
  const picks = of("radio")
  const drag = useQueueDrag(index)
  // The latest first, without the song playing now.
  const past = history.slice().reverse()
  if (current && past.length && trackKey(past[0]) === trackKey(current)) past.shift()
  const pastKeys = historyKeys(past)

  const row = ({ at }: { at: number }) => (
    <QueueRow
      key={`${trackKey(queue[at])}:${at}`}
      track={queue[at]}
      at={at}
      drag={drag}
      onClick={() => jumpTo(at)}
      onRemove={() => removeFromQueue(at)}
    />
  )

  return (
    <div className={`queue ${drag.state ? "reordering" : ""}`} ref={drag.list}>
      {current && (
        <>
          <div className="side-label">
            <span>{t.nowPlaying}</span>
            <TimeLeft queue={queue} index={index} />
          </div>
          <QueueRow track={current} at={index} now />
        </>
      )}
      {mine.length > 0 && (
        <>
          <div className="side-label">
            <span>{t.nextInQueue}</span>
            <button className="link-btn" onClick={() => clearUpcoming("queued")}>
              {t.clearQueue}
            </button>
          </div>
          {mine.map(row)}
        </>
      )}
      {list.length > 0 && (
        <>
          <div className="side-label">
            <span className="side-label-text">
              {context ? <Template text={t.nextFrom} name={<ContextLink context={context} />} /> : t.upNext}
            </span>
            <button className="link-btn" onClick={() => clearUpcoming("rest")}>
              {t.clearQueue}
            </button>
          </div>
          {list.map(row)}
        </>
      )}
      {picks.length > 0 && (
        <>
          <div className="side-label">
            <span className="side-label-text">
              <Radio size={13} className="radio-tag" />
              {t.autoplaySection}
            </span>
          </div>
          {picks.map(row)}
        </>
      )}
      {/* Keyed by the count: a new observer, so the next page comes even if this marker stays in view. */}
      {rows.length > limit && <MoreRows key={limit} onShow={() => setLimit((n) => n + QUEUE_PAGE)} />}
      {rows.length === 0 && <div className="empty q-empty">{t.emptyQueue}</div>}
      <button type="button" className="side-label q-history-toggle" aria-expanded={historyOpen} aria-controls="q-history" onClick={() => setHistoryOpen((o) => !o)}>
        <span>{t.history}</span>
        <ChevronDown size={14} className="chev" />
      </button>
      <Collapse open={historyOpen} id="q-history">
        {past.length === 0 && <div className="empty q-empty">{t.historyEmpty}</div>}
        {past.map((track, i) => (
          <QueueRow key={pastKeys[i]} track={track} at={-1} menuKey={pastKeys[i]} onClick={() => playNow(track)} />
        ))}
      </Collapse>
    </div>
  )
}

/**
 * Keys for the history, latest first: the song and which time it was played,
 * counted from the oldest. A new song comes in at the top without changing
 * the keys below it, so the rows (and an open menu) stay with their songs
 * instead of every row moving one place on each song.
 */
function historyKeys(past: Track[]): string[] {
  const seen = new Map<string, number>()
  const keys = new Array<string>(past.length)
  for (let i = past.length - 1; i >= 0; i--) {
    const key = trackKey(past[i])
    const n = seen.get(key) ?? 0
    seen.set(key, n + 1)
    keys[i] = `hist:${key}:${n}`
  }
  return keys
}

/** "42 min left": the rest of this song and of what is queued and listed (the radio goes on). */
function TimeLeft({ queue, index }: { queue: QueueTrack[]; index: number }) {
  const t = useT()
  // What follows this song, added up once per queue (not at every tick of the clock).
  const after = useMemo(() => {
    let sum = 0
    let more = false
    for (let i = index + 1; i < queue.length; i++) {
      if (queue[i].radio && !queue[i].queued) continue
      sum += queue[i].duration
      more = true
    }
    return more ? sum : null
  }, [queue, index])
  const own = queue[index]?.duration || 0
  // Redrawn only when the minutes shown change.
  const minutes = useVisibleStore(timeStore, (s) => (after == null ? 0 : Math.max(1, Math.round((Math.max(0, (s.duration || own) - s.position) + after) / 60))))
  if (after == null) return null
  const text = minutes >= 60 ? fill(t.timeLeftHours, { hours: Math.floor(minutes / 60), minutes: minutes % 60 }) : fill(t.timeLeftMinutes, { minutes })
  return <span className="q-left">{text}</span>
}

interface QueueDrag {
  list: React.RefObject<HTMLDivElement | null>
  state: { from: number; to: number } | null
  start: (e: React.PointerEvent, at: number) => void
  /** A drag just ended: the click that ends it does not play the song. */
  justDropped: () => boolean
  /** Alt+Up / Alt+Down move a song from the keyboard. */
  keyMove: (e: React.KeyboardEvent, at: number) => boolean
}

/**
 * Reordering what is still to come by dragging a row (pointer events, so it
 * works the same in every web view, with the window's own file drop on).
 * A row only lifts once the pointer has moved a little: a click still plays it.
 */
function useQueueDrag(index: number): QueueDrag {
  const list = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<{ from: number; to: number } | null>(null)
  const dropped = useRef(0)
  const live = useRef<{ from: number; to: number; y: number; id: number } | null>(null)

  /** Where the dragged row would end up (its final place in the queue) with the pointer at `y`. */
  const targetAt = (y: number, from: number): number | null => {
    const rows = [...(list.current?.querySelectorAll<HTMLElement>(".q-row[data-at]") ?? [])].filter((el) => Number(el.dataset.at) > index)
    if (!rows.length) return null
    for (const el of rows) {
      const at = Number(el.dataset.at)
      if (at === from) continue
      const r = el.getBoundingClientRect()
      // Before this row: counted without the dragged row, which leaves its place.
      if (y < r.top + r.height / 2) return at > from ? at - 1 : at
    }
    return Math.max(...rows.map((el) => Number(el.dataset.at)))
  }

  const start = (e: React.PointerEvent, at: number) => {
    if (e.button !== 0 || at <= index || (e.target as Element).closest("button")) return
    const el = e.currentTarget as HTMLElement
    const x0 = e.clientX
    const y0 = e.clientY
    const pointer = e.pointerId
    let lifted = false
    let frame = 0
    const scroller = list.current?.closest<HTMLElement>(".scroll")
    // Near the panel's top or bottom edge, the list scrolls on its own.
    const edgeScroll = () => {
      const d = live.current
      if (!d || !scroller) return
      const r = scroller.getBoundingClientRect()
      const speed = d.y < r.top + 40 ? -8 : d.y > r.bottom - 40 ? 8 : 0
      if (speed) {
        scroller.scrollTop += speed
        const to = targetAt(d.y, d.from)
        if (to != null && to !== d.to) setState({ from: d.from, to: (d.to = to) })
      }
      frame = requestAnimationFrame(edgeScroll)
    }
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointer) return
      if (!lifted) {
        if (Math.abs(ev.clientY - y0) < 5 && Math.abs(ev.clientX - x0) < 5) return
        lifted = true
        try {
          el.setPointerCapture(pointer)
        } catch {
          // The pointer is gone already: the window listeners still follow it.
        }
        live.current = { from: at, to: at, y: ev.clientY, id: pointer }
        setState({ from: at, to: at })
        frame = requestAnimationFrame(edgeScroll)
      }
      const d = live.current!
      d.y = ev.clientY
      const to = targetAt(ev.clientY, d.from)
      if (to != null && to !== d.to) setState({ from: d.from, to: (d.to = to) })
    }
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointer) return
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", end)
      window.removeEventListener("pointercancel", end)
      cancelAnimationFrame(frame)
      const d = live.current
      live.current = null
      setState(null)
      if (!lifted || !d) return
      dropped.current = performance.now()
      if (ev.type === "pointerup" && d.to !== d.from) moveInQueue(d.from, d.to)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", end)
    window.addEventListener("pointercancel", end)
  }

  const keyMove = (e: React.KeyboardEvent, at: number) => {
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown") || at <= index) return false
    const to = at + (e.key === "ArrowUp" ? -1 : 1)
    if (to <= index || to >= playerStore.get().queue.length) return true
    moveInQueue(at, to)
    // The moved row keeps the focus at its new place.
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`.q-row[data-at="${to}"]`)?.focus())
    return true
  }

  return { list, state, start, justDropped: () => performance.now() - dropped.current < 300, keyMove }
}

function QueueRow({
  track,
  at,
  now,
  drag,
  menuKey,
  onClick,
  onRemove,
}: {
  track: QueueTrack
  /** Its place in the queue (-1: not in it, a History row). */
  at: number
  now?: boolean
  drag?: QueueDrag
  menuKey?: string
  onClick?: () => void
  onRemove?: () => void
}) {
  const t = useT()
  const menu = (e: React.MouseEvent) => openTrackMenu(e, track, menuKey ?? `queue:${at}`)
  const d = drag?.state
  const lifted = d?.from === at
  // Where the dragged row would land: a line above this row (or below it, moving down).
  const mark = d && !lifted && d.to === at ? (d.to > d.from ? "drop-below" : "drop-above") : ""
  const body = (
    <>
      <Art src={track.artwork} small />
      <div className="q-text">
        <div className="t-title">{track.title}</div>
        <div className="q-artist">
          {track.radio && <Radio size={12} className="radio-tag" />}
          {track.artist}
        </div>
      </div>
      {onRemove && (
        <button
          className="icon-btn x"
          aria-label={t.removeFromQueue}
          title={t.removeFromQueue}
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
        >
          <Close size={14} />
        </button>
      )}
    </>
  )
  if (now || !onClick) {
    return (
      <div className={`q-row ${now ? "now" : ""}`} data-at={at >= 0 ? at : undefined} onContextMenu={menu}>
        {body}
      </div>
    )
  }
  return (
    <div
      className={`q-row ${lifted ? "lifted" : ""} ${mark}`}
      data-at={at >= 0 ? at : undefined}
      role="button"
      tabIndex={0}
      title={drag ? t.dragToReorder : undefined}
      onPointerDown={drag ? (e) => drag.start(e, at) : undefined}
      onClick={() => {
        if (drag?.justDropped()) return
        onClick()
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (drag?.keyMove(e, at)) return e.preventDefault()
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onClick()
        } else if (e.key === "Delete" || e.key === "Backspace") {
          if (!onRemove) return
          e.preventDefault()
          onRemove()
        }
      }}
      onContextMenu={menu}
    >
      {body}
    </div>
  )
}

/**
 * A song's lyrics when they are saved on this computer, read at once (what
 * api.lyrics would answer from its cache a moment later). Only lyrics found:
 * a saved "no lyrics" can be due to be asked again, which api.lyrics decides.
 */
function savedLyrics(track: Track): Lyrics | undefined {
  return api.cachedLyrics(track) ?? undefined
}

type LyricsState = { key: string; lyrics: Lyrics | null; loading: boolean; failed: boolean }

/** Lyrics of the current song, following along when they're synced. */
export function useLyrics() {
  const track = useStore(playerStore, (s) => (s.index >= 0 ? s.queue[s.index] : null))
  // `failed`: they could not be asked for (offline), which is not "no lyrics": asked again once online.
  // Saved lyrics are there from the first draw; otherwise it starts as loading
  // (not as "no lyrics", which flashed for a moment before the request began).
  const [state, setState] = useState<LyricsState>(() => {
    if (!track) return { key: "", lyrics: null, loading: false, failed: false }
    const saved = savedLyrics(track)
    return { key: trackKey(track), lyrics: saved ?? null, loading: !saved, failed: false }
  })
  const offline = useStore(authStore, (a) => a.offline)
  const key = track ? trackKey(track) : ""
  useEffect(() => {
    if (!track) return
    if (state.key === key && !state.loading && !(state.failed && !offline)) return
    // Another song whose lyrics are saved: shown at once, without a loading step.
    const saved = savedLyrics(track)
    if (saved) {
      setState({ key, lyrics: saved, loading: false, failed: false })
      return
    }
    let alive = true
    setState((s) => (s.key === key && s.loading && !s.lyrics && !s.failed ? s : { key, lyrics: null, loading: true, failed: false }))
    api.lyrics(track).then(
      (lyrics) => alive && setState({ key, lyrics, loading: false, failed: false }),
      (e) => alive && setState({ key, lyrics: null, loading: false, failed: isOfflineError(e) || offline }),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, offline])
  return state
}

/** How long the lyrics stay where the listener scrolled them before following the song again. */
const FOLLOW_PAUSE_MS = 4000

/** The song's lyrics timing (src/lib/lyricsOffset.ts), kept current. */
function useLyricsOffset(): { key: string; offset: number } {
  const track = useStore(playerStore, (s) => (s.index >= 0 ? s.queue[s.index] : null))
  useSyncExternalStore(subscribeLyricsOffsets, lyricsOffsetsVersion)
  const key = track ? lyricsOffsetKey(track) : ""
  return { key, offset: getLyricsOffset(key) }
}

export function LyricsView() {
  const t = useT()
  const { lyrics, loading, failed } = useLyrics()
  const { key: offsetKey, offset } = useLyricsOffset()
  const box = useRef<HTMLDivElement>(null)
  // The listener scrolled the lyrics themselves: they stay put for a moment.
  const [paused, setPaused] = useState(false)
  const resume = useRef(0)
  const synced = lyrics?.synced
  // A positive offset shows each line that much later. Redrawn as the sung
  // line changes, not at every tick of the clock (nor while the window is hidden).
  const active = useVisibleStore(timeStore, (s) => syncedLineAt(synced, s.position, offset))

  // Keep the sung line in the upper part of the view (a third of the way down
  // in the full player, a little higher than the middle in the side panel),
  // so the next lines show below it: scroll the lyrics list itself (never the
  // panels around it), smoothly unless reduced motion is asked for.
  const follow = (smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches) => {
    const el = box.current?.querySelector<HTMLElement>(".line.active")
    const list = el?.closest<HTMLElement>(".scroll")
    if (!el || !list) return
    const r = el.getBoundingClientRect()
    const l = list.getBoundingClientRect()
    const anchor = list.closest(".now-view") ? 0.33 : 0.42
    list.scrollBy({ top: r.top - l.top - l.height * anchor + r.height / 2, behavior: smooth ? "smooth" : "auto" })
  }
  useEffect(() => {
    if (!paused) follow()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, paused])

  // What the listener does to the list (the wheel, a swipe, the scroll bar,
  // the scroll keys), not the list following the song, pauses the following.
  const hasSynced = !!synced
  const offsetKeyRef = useRef(offsetKey)
  offsetKeyRef.current = offsetKey
  useEffect(() => {
    const list = box.current?.closest<HTMLElement>(".scroll")
    if (!list || !hasSynced) return
    const hold = () => {
      setPaused(true)
      window.clearTimeout(resume.current)
      resume.current = window.setTimeout(() => setPaused(false), FOLLOW_PAUSE_MS)
    }
    const onPointer = (e: PointerEvent) => {
      // The scroll bar: a press on the list itself, beside its content.
      if (e.target === list) hold()
    }
    const onKey = (e: KeyboardEvent) => {
      // [ and ]: the lines come earlier or later (AltGr types them on some layouts).
      if ((e.key === "[" || e.key === "]") && !e.metaKey && !(e.ctrlKey && !e.altKey) && !e.defaultPrevented) {
        e.preventDefault()
        nudgeLyricsOffset(offsetKeyRef.current, e.key === "[" ? -OFFSET_STEP : OFFSET_STEP)
        return
      }
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key) && !(e.target instanceof HTMLButtonElement && e.key === " ")) hold()
    }
    list.addEventListener("wheel", hold, { passive: true })
    list.addEventListener("touchmove", hold, { passive: true })
    list.addEventListener("pointerdown", onPointer)
    list.addEventListener("keydown", onKey)
    return () => {
      list.removeEventListener("wheel", hold)
      list.removeEventListener("touchmove", hold)
      list.removeEventListener("pointerdown", onPointer)
      list.removeEventListener("keydown", onKey)
      window.clearTimeout(resume.current)
    }
  }, [hasSynced])
  // Another song: it starts followed.
  useEffect(() => {
    window.clearTimeout(resume.current)
    setPaused(false)
  }, [lyrics])
  // The same function from draw to draw (until the timing changes), so the
  // lines, memoised, are not all drawn again each time the sung line moves on.
  const seekToLine = useCallback(
    (time: number) => {
      window.clearTimeout(resume.current)
      setPaused(false)
      seek(Math.max(0, time + offset))
    },
    [offset],
  )

  if (loading) return <div className="empty">{t.loading}</div>
  if (!lyrics && failed) return <div className="empty">{t.lyricsOffline}</div>
  if (!lyrics || (!synced && !lyrics.plain)) return <div className="empty">{t.noLyrics}</div>
  if (synced) {
    return (
      <div className="lyrics" ref={box}>
        {synced.map((line, i) => (
          <LyricLine key={i} time={line.time} text={line.text} place={i === active ? "active" : i < active ? "past" : ""} onSeek={seekToLine} />
        ))}
        {lyrics.source && <div className="source">{lyrics.source}</div>}
        {paused && active >= 0 && (
          <button
            type="button"
            className="lyrics-back"
            onClick={() => {
              window.clearTimeout(resume.current)
              setPaused(false)
            }}
          >
            {t.backToLine}
          </button>
        )}
      </div>
    )
  }
  return (
    <div className="lyrics plain">
      <p>{lyrics.plain}</p>
      {lyrics.source && <div className="source">{lyrics.source}</div>}
    </div>
  )
}

/**
 * One synced line; a click plays from it. Memoised: as the song goes on only
 * the line that stops being sung and the one that starts are drawn again.
 */
const LyricLine = memo(function LyricLine({ time, text, place, onSeek }: { time: number; text: string; place: "active" | "past" | ""; onSeek: (time: number) => void }) {
  return (
    <button type="button" className={`line ${place}`} aria-current={place === "active" ? "true" : undefined} onClick={() => onSeek(time)}>
      {text || "♪"}
    </button>
  )
})

/** A minus sign drawn like icons.tsx's Plus. */
const Minus = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden="true">
    <path d="M5 12h14" />
  </svg>
)

/**
 * Lyrics running early or late for this song: −0.5 s, reset, +0.5 s (or [ and ]
 * in the lyrics). Kept per song on this computer (src/lib/lyricsOffset.ts).
 * Shown beside the lyrics (the side panel's title, Now Playing's tabs), out of
 * the scrolling list, and only for synced lyrics. `compact`: no "Timing" word.
 */
export function LyricsTimingBar({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const lang = useStore(langStore)
  // The same cached answer the lyrics view has (no second request).
  const { lyrics } = useLyrics()
  const { key: songKey, offset } = useLyricsOffset()
  if (!songKey || !lyrics?.synced?.length) return null
  const sec = `${offset > 0 ? "+" : offset < 0 ? "−" : ""}${Math.abs(offset).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
  const value = fill(t.lyricsOffsetValue, { sec })
  return (
    <div
      className={`lyrics-timing ${offset ? "shifted" : ""}`}
      role="group"
      aria-label={t.lyricsTiming}
      title={t.lyricsTimingHint}
      onKeyDown={(e) => {
        if ((e.key === "[" || e.key === "]") && !e.metaKey && !(e.ctrlKey && !e.altKey)) {
          e.preventDefault()
          nudgeLyricsOffset(songKey, e.key === "[" ? -OFFSET_STEP : OFFSET_STEP)
        }
      }}
    >
      {!compact && <span className="lt-label">{t.lyricsTiming}</span>}
      <button type="button" className="icon-btn" aria-label={t.lyricsEarlier} title={`${t.lyricsEarlier} ([)`} aria-keyshortcuts="[" onClick={() => nudgeLyricsOffset(songKey, -OFFSET_STEP)}>
        <Minus size={14} />
      </button>
      <button
        type="button"
        className="lt-value"
        aria-label={offset ? `${t.lyricsTimingReset} (${value})` : value}
        title={offset ? t.lyricsTimingReset : undefined}
        disabled={!offset}
        onClick={() => setLyricsOffset(songKey, 0)}
      >
        <span aria-hidden="true" dir="ltr">
          {value}
        </span>
      </button>
      <button type="button" className="icon-btn" aria-label={t.lyricsLater} title={`${t.lyricsLater} (])`} aria-keyshortcuts="]" onClick={() => nudgeLyricsOffset(songKey, OFFSET_STEP)}>
        <Plus size={14} />
      </button>
    </div>
  )
}
