import { useEffect } from "react"
import { useStore } from "../lib/store"
import { useT } from "../lib/i18n"
import { artworkAt, cachedImage } from "../lib/format"
import { playerStore, like } from "../player/player"
import { setNowPlaying, uiStore } from "./ui"
import { LyricsView } from "./Panels"
import { Art, usePresence } from "./common"
import { ChevronDown, Heart } from "./icons"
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
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setNowPlaying(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  const { mounted, shown } = usePresence(open && !!track, 380)
  if (!mounted || !track) return null
  const art = artworkAt(track.artwork, "lg")
  const liked = !!(track.videoId && s.liked[track.videoId])
  return (
    <section className={`now-view ${shown ? "open" : ""}`} aria-hidden={!open}>
      <div className="bg">{art && <img src={cachedImage(art) ?? art} alt="" referrerPolicy="no-referrer" />}</div>
      <button className="icon-btn close-now" aria-label={t.close} onClick={() => setNowPlaying(false)}>
        <ChevronDown size={22} />
      </button>
      <div className="left">
        <Art className={`big-art ${s.playing ? "" : "paused"}`} src={art} />
        <div className="info">
          <div className="t">
            <h2>{track.title}</h2>
            <p>{track.artist}</p>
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
          <button className={`icon-btn ${liked ? "on" : ""}`} aria-label={t.like} onClick={() => void like()}>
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
