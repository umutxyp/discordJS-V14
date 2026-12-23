import { useEffect, useRef, useState } from "react"
import type { Track } from "../lib/types"
import { useStore } from "../lib/store"
import { useT } from "../lib/i18n"
import { artworkAt, cachedImage, trackKey } from "../lib/format"
import { playerStore, like, jumpTo } from "../player/player"
import { setNowPlaying, uiStore, menuStore, openTrackMenu } from "./ui"
import { ContextLink, LyricsTimingBar, LyricsView } from "./Panels"
import { Art, usePresence } from "./common"
import { NOW_PLAYING_MS } from "./motion"
import { ArtistLink } from "./Cards"
import { Close, Focus, Heart, More, Radio, Sparkle } from "./icons"
import { openFocusMode } from "./FocusMode"
import { featuresStore } from "../analysis/features"
import { KEY_NAMES } from "../analysis/analyze"
import { fill } from "../lib/i18n"
import { artworkLargest } from "../lib/artwork-core"
import { settingsStore, toast, updateSettings } from "../lib/app"
import { COVER_MOTIONS, isCoverMotion, useCoverBeat, type CoverMotion } from "./coverMotion"

/** Full-window now playing: big artwork over its own blurred colours, lyrics alongside. */
export function NowPlaying() {
  const t = useT()
  const open = useStore(uiStore, (s) => s.nowPlaying)
  // Each part on its own: the view does not redraw as the volume or the download moves.
  const index = useStore(playerStore, (s) => s.index)
  const track = useStore(playerStore, (s) => (s.index >= 0 ? s.queue[s.index] ?? null : null))
  const context = useStore(playerStore, (s) => s.context)
  const liked = useStore(playerStore, (s) => {
    const id = s.index >= 0 ? s.queue[s.index]?.videoId : undefined
    return !!(id && s.liked[id])
  })
  const features = useStore(featuresStore, (all) => (track?.videoId ? all[track.videoId] ?? null : null))
  const motionPref = useStore(settingsStore, (st) => st?.coverMotion)
  const motion: CoverMotion = isCoverMotion(motionPref) ? motionPref : "pulse"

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
  const motionNames: Record<CoverMotion, string> = { still: t.coverMotionStill, pulse: t.coverMotionPulse, glow: t.coverMotionGlow, vinyl: t.coverMotionVinyl }
  const nextMotion = COVER_MOTIONS[(COVER_MOTIONS.indexOf(motion) + 1) % COVER_MOTIONS.length]
  return (
    <section ref={view} className={`now-view ${shown ? "open" : ""}`} aria-hidden={!open} aria-label={t.nowPlaying}>
      <div className="bg">{art && <img src={cachedImage(art) ?? art} alt="" referrerPolicy="no-referrer" />}</div>
      {/* The window can still be moved by its top edge, as everywhere else. */}
      <div className="now-drag" data-tauri-drag-region />
      {context && (
        <div className="now-from">
          <span>{t.playingFrom}</span>
          <ContextLink context={context} />
        </div>
      )}
      {/* Plainly in view at the top corner (Escape, Back and the cover in the player bar close it too). */}
      <button ref={closeBtn} className="close-now" aria-label={t.close} title={t.close} onClick={() => setNowPlaying(false)}>
        <Close size={18} />
      </button>
      <div className="left">
        <BigCover track={track} art={art} motion={motion} />
        <div className="info" onContextMenu={(e) => openTrackMenu(e, track, `now:${index}`)}>
          <div className="t">
            <h2 title={track.title}>{track.title}</h2>
            <p>
              <ArtistLink
                line={track.artist}
                className="on-dark"
              />
            </p>
            {features && (
              <div className="features" title={t.featuresTip}>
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
            {/* The cover's motion, one click to the next (Settings → Appearance has them all). */}
            <button
              className={`icon-btn ${motion === "still" ? "" : "on"}`}
              aria-label={fill(t.coverMotionNow, { motion: motionNames[motion] })}
              title={fill(t.coverMotionNow, { motion: motionNames[motion] })}
              onClick={() => {
                void updateSettings({ coverMotion: nextMotion })
                toast(fill(t.coverMotionNow, { motion: motionNames[nextMotion] }))
              }}
            >
              <Sparkle size={20} />
            </button>
            {/* Focus mode: this, full screen, with a large clock (ui/FocusMode.tsx). */}
            <button className="icon-btn" aria-label={t.focusMode} title={`${t.focusMode} (F)`} aria-keyshortcuts="F" onClick={openFocusMode}>
              <Focus size={21} />
            </button>
            <MoreButton track={track} menuKey={`now:${index}`} size={22} />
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

/**
 * The big cover: always a square of one size (the frame sets it; the picture
 * fills it, whatever its own shape), with YouTube's sharpest thumbnail laid
 * over the usual one once it has loaded, and the chosen motion
 * (ui/coverMotion.ts): the beat scales the frame, the glow is a blurred copy
 * behind it, the record turns the picture.
 */
function BigCover({ track, art, motion }: { track: Track; art: string | null; motion: CoverMotion }) {
  // Playing or paused only moves the cover: read here, so pressing play does
  // not draw the whole view again (the lyrics, Up next) with it.
  const playing = useStore(playerStore, (s) => s.playing)
  const sharp = artworkLargest(art)
  // The sharper picture's state: loading, shown, or not there (then never asked again for this song).
  const [sharpState, setSharpState] = useState<"loading" | "ready" | "none">("loading")
  useEffect(() => setSharpState("loading"), [sharp])
  const beat = useRef<HTMLDivElement>(null)
  const glow = useRef<HTMLDivElement>(null)
  useCoverBeat(motion, playing, beat, glow)
  const glowSrc = sharpState === "ready" && sharp ? sharp : art
  return (
    <div ref={beat} className={`big-art-wrap motion-${motion} ${playing ? "" : "paused"}`}>
      {/* The beat moves the frame; the picture in it is the blurred one (app.css). */}
      {motion === "glow" && glowSrc && (
        <div ref={glow} className="art-glow" aria-hidden="true">
          <img src={cachedImage(glowSrc) ?? glowSrc} alt="" referrerPolicy="no-referrer" draggable={false} />
        </div>
      )}
      <div className="cover-disc">
        <div className="cover-spin">
          <Art className="big-art" src={art} name={track.title} />
          {sharp && sharpState !== "none" && (
            <img
              className={`big-art-sharp ${sharpState === "ready" ? "ready" : ""}`}
              src={cachedImage(sharp) ?? sharp}
              alt=""
              referrerPolicy="no-referrer"
              draggable={false}
              decoding="async"
              // YouTube answers a missing one with a 120×90 grey stand-in (outside the app's image cache).
              onLoad={(e) => setSharpState(e.currentTarget.naturalWidth > 120 ? "ready" : "none")}
              onError={() => setSharpState("none")}
            />
          )}
        </div>
      </div>
    </div>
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
        // In the player bar (at the bottom) it opens above the whole bar, not over it.
        const bar = (e.currentTarget as HTMLElement).closest(".player-bar")?.getBoundingClientRect()
        openTrackMenu({ clientX: r.left, clientY: r.bottom + 4, preventDefault() {} }, track, menuKey, (bar ?? r).top - 6)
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
  const queue = useStore(playerStore, (s) => s.queue)
  const index = useStore(playerStore, (s) => s.index)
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
