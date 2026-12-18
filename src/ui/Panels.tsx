import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useStore } from "../lib/store"
import { useT } from "../lib/i18n"
import { api } from "../lib/api"
import { trackKey } from "../lib/format"
import type { Lyrics, Track } from "../lib/types"
import { playerStore, timeStore, jumpTo, removeFromQueue, clearUpcoming, seek } from "../player/player"
import { uiStore, openTrackMenu } from "./ui"
import { Art, usePresence } from "./common"
import { Close, Radio } from "./icons"
import { reflowMain } from "./reflow"

export function SidePanel() {
  const t = useT()
  const panel = useStore(uiStore, (s) => s.panel)
  const nowOpen = useStore(uiStore, (s) => s.nowPlaying)
  const open = !!panel && !nowOpen
  const { mounted, shown } = usePresence(open, 320)
  // While it slides shut, keep showing what it showed.
  const last = useRef(panel)
  if (panel) last.current = panel
  const view = panel ?? last.current
  // The main area narrows (or widens) with the panel: let its cards follow
  // smoothly instead of jumping between column counts (see reflow.ts).
  const aside = useRef<HTMLElement>(null)
  const wasShown = useRef(false)
  useLayoutEffect(() => {
    if (shown === wasShown.current) return
    wasShown.current = shown
    const el = aside.current
    if (!el || getComputedStyle(el).position === "absolute") return
    const width = parseFloat(getComputedStyle(el).getPropertyValue("--side-w")) || 0
    reflowMain(shown ? -width : width, 320)
  }, [shown])
  if (!mounted || !view) return null
  return (
    <aside ref={aside} className={`side-panel ${shown ? "open" : ""}`} aria-hidden={!open}>
      <div className="side-inner">
        <div className="side-head" data-tauri-drag-region>
          <h3 data-tauri-drag-region>{view === "queue" ? t.queue : t.lyrics}</h3>
          <button className="icon-btn" aria-label={t.close} onClick={() => uiStore.set((s) => ({ ...s, panel: null }))}>
            <Close size={16} />
          </button>
        </div>
        <div className="side-body scroll">{view === "queue" ? <QueueList /> : <LyricsView />}</div>
      </div>
    </aside>
  )
}

function QueueList() {
  const t = useT()
  const { queue, index } = useStore(playerStore)
  const current = queue[index]
  const upcoming = queue.slice(index + 1)
  return (
    <>
      {current && (
        <>
          <div className="side-label">{t.nowPlaying}</div>
          <QueueRow track={current} now onClick={() => {}} />
        </>
      )}
      <div className="side-label">
        <span>{t.upNext}</span>
        {upcoming.length > 0 && (
          <button className="link-btn" onClick={clearUpcoming}>
            {t.clearQueue}
          </button>
        )}
      </div>
      {upcoming.length === 0 && <div className="empty" style={{ padding: "24px 8px" }}>{t.emptyQueue}</div>}
      {upcoming.map((track, i) => (
        <QueueRow key={`${trackKey(track)}:${i}`} track={track} onClick={() => jumpTo(index + 1 + i)} onRemove={() => removeFromQueue(index + 1 + i)} />
      ))}
    </>
  )
}

function QueueRow({ track, now, onClick, onRemove }: { track: Track; now?: boolean; onClick: () => void; onRemove?: () => void }) {
  const t = useT()
  return (
    <div className={`q-row ${now ? "now" : ""}`} role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault()
          onClick()
        }
      }} onContextMenu={(e) => openTrackMenu(e, track, `q:${trackKey(track)}`)}>
      <Art src={track.artwork} />
      <div style={{ minWidth: 0 }}>
        <div className="t-title" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontWeight: 560 }}>
          {track.title}
        </div>
        <div style={{ color: "var(--text-2)", fontSize: 12.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {track.radio && <Radio size={12} className="radio-tag" />}
          {track.artist}
        </div>
      </div>
      {onRemove && (
        <button
          className="icon-btn x"
          aria-label={t.close}
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
        >
          <Close size={14} />
        </button>
      )}
    </div>
  )
}

/** Lyrics of the current song, following along when they're synced. */
export function useLyrics() {
  const track = useStore(playerStore, (s) => (s.index >= 0 ? s.queue[s.index] : null))
  const [state, setState] = useState<{ key: string; lyrics: Lyrics | null; loading: boolean }>({ key: "", lyrics: null, loading: false })
  const key = track ? trackKey(track) : ""
  useEffect(() => {
    if (!track) return
    if (state.key === key && !state.loading) return
    let alive = true
    setState({ key, lyrics: null, loading: true })
    api.lyrics(track).then(
      (lyrics) => alive && setState({ key, lyrics, loading: false }),
      () => alive && setState({ key, lyrics: null, loading: false }),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state
}

export function LyricsView() {
  const t = useT()
  const { lyrics, loading } = useLyrics()
  const position = useStore(timeStore, (s) => s.position)
  const box = useRef<HTMLDivElement>(null)
  const synced = lyrics?.synced
  let active = -1
  if (synced) {
    for (let i = 0; i < synced.length; i++) {
      if (synced[i].time <= position + 0.25) active = i
      else break
    }
  }

  // Keep the sung line in the upper part of the view (a third of the way down
  // in the full player, a little higher than the middle in the side panel),
  // so the next lines show below it: scroll the lyrics list itself (never the
  // panels around it), smoothly unless reduced motion is asked for.
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>("p.active")
    const list = el?.closest<HTMLElement>(".scroll")
    if (!el || !list) return
    const r = el.getBoundingClientRect()
    const l = list.getBoundingClientRect()
    const anchor = list.closest(".now-view") ? 0.33 : 0.42
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches
    list.scrollBy({ top: r.top - l.top - l.height * anchor + r.height / 2, behavior: smooth ? "smooth" : "auto" })
  }, [active])

  if (loading) return <div className="empty">{t.loading}</div>
  if (!lyrics || (!synced && !lyrics.plain)) return <div className="empty">{t.noLyrics}</div>
  if (synced) {
    return (
      <div className="lyrics" ref={box}>
        {synced.map((line, i) => (
          <p key={i} className={i === active ? "active" : i < active ? "past" : ""} onClick={() => seek(line.time)}>
            {line.text || "♪"}
          </p>
        ))}
        {lyrics.source && <div className="source">{lyrics.source}</div>}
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
