// First: freezes Object.prototype in this page's top frame (see harden.ts).
import "../harden"
// Then: the built-ins older web views lack (see compat.ts).
import "../compat"
import { useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { listen } from "@tauri-apps/api/event"
import { invoke } from "@tauri-apps/api/core"
import { detectPlatform } from "../lib/platform"
import { artworkAt, cachedImage, formatTime } from "../lib/format"
import type { Track } from "../lib/types"
import { Expand, Heart, Next, Pause, Play, Prev } from "../ui/icons"
import { setLanguage, useT } from "../lib/i18n"
import "@fontsource-variable/inter"
import "./mini.css"
// Light or dark and the accent, as the main window last set them.
import { followStoredAppearance } from "../lib/theme"
followStoredAppearance()

/**
 * The mini player window. It holds no player of its own: it shows what the main
 * window broadcasts and sends commands back (player_command → main).
 */

interface MiniState {
  track: Track | null
  playing: boolean
  loading: boolean
  position: number
  duration: number
  liked: boolean
  /** The song has synced lyrics, and the line being sung (null before the first). */
  hasLyrics?: boolean
  lyric?: string | null
}

const send = (action: string, value: number | null = null) => void invoke("player_command", { action, value }).catch(() => {})

function Mini() {
  const t = useT()
  const [s, setS] = useState<MiniState>({ track: null, playing: false, loading: false, position: 0, duration: 0, liked: false })
  const [at, setAt] = useState({ pos: 0, stamp: performance.now() })

  useEffect(() => {
    const un = listen<MiniState>("player:state", ({ payload }) => {
      setS(payload)
      setAt({ pos: payload.position, stamp: performance.now() })
    })
    // The main window only sends changes: ask for where things stand now
    // (a paused song sends nothing on its own).
    void un.then(() => send("sync"))
    // Hidden or closed, the mini player says so and the main window stops sending it the state
    // (its lyric lines included); shown again, it asks for where things stand.
    const seen = () => send(document.hidden ? "bye" : "sync")
    const gone = () => send("bye")
    document.addEventListener("visibilitychange", seen)
    window.addEventListener("pagehide", gone)
    return () => {
      void un.then((f) => f())
      document.removeEventListener("visibilitychange", seen)
      window.removeEventListener("pagehide", gone)
    }
  }, [])

  const art = artworkAt(s.track?.artwork ?? null, "lg")
  const lyrics = !!(s.track && s.hasLyrics)

  return (
    <div className={`mini ${lyrics ? "has-lyrics" : ""}`} data-tauri-drag-region>
      {art && <img className="mini-bg" src={cachedImage(art) ?? art} alt="" referrerPolicy="no-referrer" />}
      <div className="mini-art" data-tauri-drag-region>
        {art ? <img src={cachedImage(art) ?? art} alt="" referrerPolicy="no-referrer" draggable={false} /> : <img src="/brand-wave.png" alt="" className="logo" />}
      </div>
      <div className="mini-body" data-tauri-drag-region>
        <div className="mini-text" data-tauri-drag-region>
          <div className="mini-title" data-tauri-drag-region>
            {s.track?.title ?? "Beatra"}
          </div>
          <div className="mini-artist" data-tauri-drag-region>
            {s.track?.artist ?? ""}
          </div>
          {lyrics && (
            // Keyed by the line: each new one fades in.
            <div key={s.lyric ?? ""} className="mini-lyric" data-tauri-drag-region aria-live="off">
              {s.lyric || "♪"}
            </div>
          )}
        </div>
        <div className="mini-controls">
          <button aria-label={s.liked ? t.liked : t.like} className={s.liked ? "on" : ""} disabled={!s.track} onClick={() => send("like")}>
            <Heart size={16} filled={s.liked} />
          </button>
          <button aria-label={t.previous} disabled={!s.track} onClick={() => send("previous")}>
            <Prev size={18} />
          </button>
          <button aria-label={s.playing ? t.pause : t.play} className="mini-play" disabled={!s.track} onClick={() => send("toggle")}>
            {s.playing ? <Pause size={18} /> : <Play size={18} style={{ marginLeft: 2 }} />}
          </button>
          <button aria-label={t.next} disabled={!s.track} onClick={() => send("next")}>
            <Next size={18} />
          </button>
          <button aria-label={t.showBeatra} onClick={() => void invoke("mini_toggle").catch(() => {})}>
            <Expand size={15} />
          </button>
        </div>
      </div>
      <Seek at={at} playing={s.playing} duration={s.duration} label={t.seekBar} />
    </div>
  )
}

/**
 * The song's progress along the bottom edge. Under the pointer it grows into a
 * bar that can be dragged; the song moves there on release.
 */
function Seek({ at: from, playing, duration, label }: { at: { pos: number; stamp: number }; playing: boolean; duration: number; label: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const [, tick] = useState(0)

  // Interpolate between broadcasts so the progress line moves smoothly; not
  // while the mini player is hidden (it catches up as it shows again). The
  // ticks live here, not in the mini player itself, so four times a second
  // only this line is drawn again, not the cover, the words and the buttons.
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => !document.hidden && tick((n) => n + 1), 250)
    const onShow = () => !document.hidden && tick((n) => n + 1)
    document.addEventListener("visibilitychange", onShow)
    return () => {
      clearInterval(id)
      document.removeEventListener("visibilitychange", onShow)
    }
  }, [playing])

  const position = playing ? from.pos + (performance.now() - from.stamp) / 1000 : from.pos
  const at = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect()
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * duration
  }
  const shown = drag ?? Math.min(position, duration)
  const pct = duration ? Math.min(100, (shown / duration) * 100) : 0
  return (
    <div
      ref={ref}
      className={`mini-progress ${drag != null ? "dragging" : ""}`}
      role="slider"
      tabIndex={duration ? 0 : -1}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={`${formatTime(shown)} / ${formatTime(duration)}`}
      aria-disabled={!duration || undefined}
      onPointerDown={(e) => {
        if (!duration || e.button > 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        setDrag(at(e.clientX))
      }}
      onPointerMove={(e) => drag != null && setDrag(at(e.clientX))}
      onPointerUp={(e) => {
        if (drag == null) return
        setDrag(null)
        send("seek", at(e.clientX))
      }}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => {
        if (!duration || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return
        e.preventDefault()
        send("seek", Math.max(0, Math.min(duration, position + (e.key === "ArrowRight" ? 5 : -5))))
      }}
    >
      {/* The line slides in from the left inside a clipping strip (moved, not
          resized, so the window's blurred cover under it is not drawn again). */}
      <span className="mini-bar">
        <i style={{ transform: `translateX(${pct - 100}%)` }} />
      </span>
      {drag != null && (
        <span className="mini-time" style={{ left: `clamp(24px, ${pct}%, calc(100% - 24px))` }}>
          {formatTime(drag)}
        </span>
      )}
    </div>
  )
}

document.documentElement.dataset.platform = detectPlatform()
// No browser menu on the app's own surfaces; text fields keep Copy and Paste.
if (!import.meta.env.DEV)
  window.addEventListener("contextmenu", (e) => {
    if (!(e.target instanceof Element && e.target.closest("input, textarea, [contenteditable]"))) e.preventDefault()
  })
// The mini player speaks the app's language too (Settings → Language, or the system's).
void invoke<{ language: string }>("settings_get")
  .then((settings) => setLanguage(settings.language))
  .catch(() => setLanguage("auto"))
createRoot(document.getElementById("root")!).render(<Mini />)
