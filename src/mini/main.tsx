// First: freezes Object.prototype in this page's top frame (see harden.ts).
import "../harden"
// Then: the built-ins older web views lack (see compat.ts).
import "../compat"
import { useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { listen } from "@tauri-apps/api/event"
import { invoke } from "@tauri-apps/api/core"
import { detectPlatform } from "../lib/platform"
import { artworkAt, cachedImage } from "../lib/format"
import type { Track } from "../lib/types"
import { Expand, Heart, Next, Pause, Play, Prev } from "../ui/icons"
import { setLanguage, useT } from "../lib/i18n"
import "@fontsource-variable/inter"
import "./mini.css"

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
}

const send = (action: string, value: number | null = null) => void invoke("player_command", { action, value }).catch(() => {})

function Mini() {
  const t = useT()
  const [s, setS] = useState<MiniState>({ track: null, playing: false, loading: false, position: 0, duration: 0, liked: false })
  const [at, setAt] = useState({ pos: 0, stamp: performance.now() })
  const [, tick] = useState(0)

  useEffect(() => {
    const un = listen<MiniState>("player:state", ({ payload }) => {
      setS(payload)
      setAt({ pos: payload.position, stamp: performance.now() })
    })
    // The main window only sends changes: ask for where things stand now
    // (a paused song sends nothing on its own).
    void un.then(() => send("sync"))
    return () => {
      void un.then((f) => f())
    }
  }, [])

  // Interpolate between broadcasts so the progress line moves smoothly.
  useEffect(() => {
    if (!s.playing) return
    const id = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(id)
  }, [s.playing])

  const position = s.playing ? at.pos + (performance.now() - at.stamp) / 1000 : at.pos
  const pct = s.duration ? Math.min(100, (position / s.duration) * 100) : 0
  const art = artworkAt(s.track?.artwork ?? null, "lg")

  return (
    <div className="mini" data-tauri-drag-region>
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
      <div
        className="mini-progress"
        onPointerDown={(e) => {
          if (!s.duration) return
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
          send("seek", ((e.clientX - r.left) / r.width) * s.duration)
        }}
      >
        <i style={{ width: `${pct}%` }} />
      </div>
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
