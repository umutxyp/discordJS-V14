import { useEffect, useRef } from "react"
import { useStore } from "../lib/store"
import { useT } from "../lib/i18n"
import { artworkAt, cachedImage } from "../lib/format"
import { playerStore, like } from "../player/player"
import { setNowPlaying, uiStore } from "./ui"
import { LyricsView } from "./Panels"
import { Art, usePresence } from "./common"
import { ArtistLink } from "./Cards"
import { Close, Heart } from "./icons"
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
      if (e.key === "Escape" && !e.defaultPrevented) setNowPlaying(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  const { mounted, shown } = usePresence(open && !!track, 380)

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
      {/* Plainly in view at the top corner (Escape, Back and the cover in the player bar close it too). */}
      <button ref={closeBtn} className="close-now" aria-label={t.close} title={t.close} onClick={() => setNowPlaying(false)}>
        <Close size={18} />
      </button>
      <div className="left">
        <Art className={`big-art ${s.playing ? "" : "paused"}`} src={art} />
        <div className="info">
          <div className="t">
            <h2>{track.title}</h2>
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
          <button className={`icon-btn ${liked ? "on" : ""}`} aria-label={liked ? t.liked : t.like} aria-pressed={liked} onClick={() => void like()}>
            <Heart size={22} filled={liked} />
          </button>
        </div>
      </div>
      <div className="right scroll">
        <LyricsView />
      </div>
    </section>
  )
}
