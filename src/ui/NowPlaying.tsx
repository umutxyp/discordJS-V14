import { useEffect, useRef, useState } from "react"
import { useStore } from "../lib/store"
import { useT } from "../lib/i18n"
import { artworkAt, cachedImage, trackKey } from "../lib/format"
import { playerStore, like, jumpTo } from "../player/player"
import { setNowPlaying, uiStore, menuStore, openTrackMenu } from "./ui"
import { ContextLink, LyricsTimingBar, LyricsView } from "./Panels"
import { Art, usePresence } from "./common"
import { NOW_PLAYING_MS } from "./motion"
import { ArtistLink } from "./Cards"
import { Close, Heart, More, Radio } from "./icons"
import { featuresStore } from "../analysis/features"
import { KEY_NAMES } from "../analysis/analyze"
import { fill } from "../lib/i18n"

/** Full-window now playing: big artwork over its own blurred colours, lyrics alongside. */
export function NowPlaying() {
  const t = useT()
  const open = useStore(uiStore, (s) => s.nowPlaying)
  const s = useStore(playerStore)
  const track = s.index >= 0 ? s.queue[s.index] : null
  const features = useStore(featuresStore, (all) => (track?.videoId ? all[track.videoId] ?? null : null))

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      // A menu over it (the sleep timer's) closes on its own Escape first.
      // A dialog over it closes alone.
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("[role=dialog][aria-modal=true]")) setNowPlaying(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  const { mounted, shown } = usePresence(open && !!track, NOW_PLAYING_MS)
  const [tab, setTab] = useState<"lyrics" | "next">("lyrics")
  // Left and right move between the two tabs, as in any tab list.
  const tabKeys = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return
    e.preventDefault()
    const next = tab === "lyrics" ? "next" : "lyrics"
    setTab(next)
    document.getElementById(next === "lyrics" ? "now-tab-lyrics" : "now-tab-next")?.focus()
  }

  // The focus goes to the close button once the view is in the page, and
  // back to what had it (the cover in the player bar) when it closes, unless
  // it has moved on elsewhere meanwhile.
  const view = useRef<HTMLElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const visible = open && mounted
  useEffect(() => {
    if (!visible) return
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeBtn.current?.focus({ preventScroll: true })
    return () => {
      const now = document.activeElement
      const lost = !now || now === document.body || !!view.current?.contains(now)
      if (lost && before?.isConnected && !view.current?.contains(before)) before.focus({ preventScroll: true })
    }
  }, [visible])
  if (!mounted || !track) return null
  const art = artworkAt(track.artwork, "lg")
  const liked = !!(track.videoId && s.liked[track.videoId])
  return (
    <section ref={view} className={`now-view ${shown ? "open" : ""}`} aria-hidden={!open} aria-label={t.nowPlaying}>
      <div className="bg">{art && <img src={cachedImage(art) ?? art} alt="" referrerPolicy="no-referrer" />}</div>
      {/* The window can still be moved by its top edge, as everywhere else. */}
      <div className="now-drag" data-tauri-drag-region />
      {s.context && (
        <div className="now-from">
          <span>{t.playingFrom}</span>
          <ContextLink context={s.context} />
        </div>
      )}
      {/* Plainly in view at the top corner (Escape, Back and the cover in the player bar close it too). */}
      <button ref={closeBtn} className="close-now" aria-label={t.close} title={t.close} onClick={() => setNowPlaying(false)}>
        <Close size={18} />
      </button>
      <div className="left">
        <Art className={`big-art ${s.playing ? "" : "paused"}`} src={art} />
        <div className="info" onContextMenu={(e) => openTrackMenu(e, track, `now:${s.index}`)}>
          <div className="t">
            <h2 title={track.title}>{track.title}</h2>
            <p>
              <ArtistLink
                line={track.artist}
                className="on-dark"
              />
            </p>
            {features && (
              <div className="features" title="BPM · key · Camelot">
                <span>{Math.round(features.bpm)} BPM</span>
                {features.keyConfidence >= 0.25 && (
                  <>
                    <span>{fill(features.mode === "major" ? t.keyMajor : t.keyMinor, { key: KEY_NAMES[features.key] })}</span>
                    <span>{features.camelot}</span>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="actions">
            <button className={`icon-btn ${liked ? "on" : ""}`} aria-label={liked ? t.liked : t.like} title={`${liked ? t.liked : t.like} (L)`} aria-keyshortcuts="L" aria-pressed={liked} onClick={() => void like()} hidden={!!track?.localId}>
              <Heart size={22} filled={liked} />
            </button>
            <MoreButton track={track} menuKey={`now:${s.index}`} size={22} />
          </div>
        </div>
      </div>
      <div className="right">
        <div className="now-tabs-row">
          <div className="now-tabs" role="tablist" aria-label={t.nowPlaying}>
            <button type="button" role="tab" id="now-tab-lyrics" aria-controls="now-pane" aria-selected={tab === "lyrics"} className={tab === "lyrics" ? "on" : ""} onClick={() => setTab("lyrics")} onKeyDown={tabKeys}>
              {t.lyrics}
            </button>
            <button type="button" role="tab" id="now-tab-next" aria-controls="now-pane" aria-selected={tab === "next"} className={tab === "next" ? "on" : ""} onClick={() => setTab("next")} onKeyDown={tabKeys}>
              {t.upNext}
            </button>
          </div>
          {/* Lyrics running early or late for this song (synced lyrics only). */}
          {tab === "lyrics" && <LyricsTimingBar />}
        </div>
        {/* Keyed: the other tab starts at its top, not where this one was scrolled to. */}
        <div key={tab} className="now-pane scroll" id="now-pane" role="tabpanel" aria-labelledby={tab === "lyrics" ? "now-tab-lyrics" : "now-tab-next"}>
          {tab === "lyrics" ? <LyricsView /> : <UpNext />}
        </div>
      </div>
    </section>
  )
}

/** The ⋯ button: the song's menu (the same as a right click). */
export function MoreButton({ track, menuKey, size = 18, className = "" }: { track: Parameters<typeof openTrackMenu>[1]; menuKey: string; size?: number; className?: string }) {
  const t = useT()
  const open = useStore(menuStore, (m) => m?.key === menuKey)
  return (
    <button
      className={`icon-btn t-more ${className}`}
      aria-label={t.more}
      title={t.more}
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={(e) => {
        // A second click closes the menu it opened (TrackMenu leaves this click to it).
        if (open) return menuStore.set(null)
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
        openTrackMenu({ clientX: r.left, clientY: r.bottom + 4, preventDefault() {} }, track, menuKey)
      }}
    >
      <More size={size} />
    </button>
  )
}

/** How many of the songs to come the Up next tab lists. */
const UP_NEXT = 12

/** The songs to come, a click plays one (the full list is the queue's). */
function UpNext() {
  const t = useT()
  const { queue, index } = useStore(playerStore)
  const next = queue.slice(index + 1, index + 1 + UP_NEXT)
  if (!next.length) return <div className="empty">{t.emptyQueue}</div>
  return (
    <ol className="up-next">
      {next.map((track, i) => (
        <li key={`${trackKey(track)}:${index + 1 + i}`}>
          <button type="button" onClick={() => jumpTo(index + 1 + i)} onContextMenu={(e) => openTrackMenu(e, track, `queue:${index + 1 + i}`)}>
            <Art src={track.artwork} />
            <span className="up-text">
              <span className="up-title">{track.title}</span>
              <span className="up-artist">
                {track.radio && <Radio size={12} className="radio-tag" />}
                {track.artist}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}
