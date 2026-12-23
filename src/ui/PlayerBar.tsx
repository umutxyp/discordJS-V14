import { memo, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useStore, useVisibleStore } from "../lib/store"
import { formatTime } from "../lib/format"
import { fill, formatPercent, useT } from "../lib/i18n"
import { ipc } from "../lib/ipc"
import {
  playerStore,
  timeStore,
  toggle,
  next,
  previous,
  seek,
  setVolume,
  toggleMute,
  toggleShuffle,
  cycleRepeat,
  like,
  toggleRadio,
} from "../player/player"
import { uiStore, togglePanel, setNowPlaying, openTrackMenu } from "./ui"
import { adStore } from "../player/ads"
import { planStore, showPremium } from "../lib/plan"
import { navigate } from "../lib/app"
import { Art, Slider, useExit } from "./common"
import { POP_EXIT_MS } from "./motion"
import { ArtistLink } from "./Cards"
import { SleepTimer } from "./SleepTimer"
import { QuickEq } from "./QuickEq"
import { contextName, contextRoute } from "./Panels"
import { MoreButton } from "./NowPlaying"
import { Focus, Heart, Mini, Next, Pause, Play, Prev, Quote, QueueIcon, Radio, Repeat, Shuffle, Volume } from "./icons"
import { openFocusMode } from "./FocusMode"

/** The keyboard shortcuts, as the tooltips name them (the keys themselves are App's). */
const mac = typeof document !== "undefined" && document.documentElement.dataset.platform === "macos"
const KEYS = {
  previous: { label: mac ? "⌘←" : "Ctrl+←", aria: mac ? "Meta+ArrowLeft" : "Control+ArrowLeft" },
  next: { label: mac ? "⌘→" : "Ctrl+→", aria: mac ? "Meta+ArrowRight" : "Control+ArrowRight" },
  shuffle: { label: "S", aria: "S" },
  repeat: { label: "R", aria: "R" },
  like: { label: "L", aria: "L" },
  mute: { label: "M", aria: "M" },
  focus: { label: "F", aria: "F" },
}
const withKey = (label: string, key: keyof typeof KEYS) => `${label} (${KEYS[key].label})`

// The bar's own parts follow their own stores and take nothing from the bar:
// memoised, they sit still when the bar draws again (a new song, play or pause).
const QuickEqPart = memo(QuickEq)
const SleepTimerPart = memo(SleepTimer)

export function PlayerBar() {
  const t = useT()
  // Each value on its own (never the whole store): the bar redraws when what it
  // shows changes, not for the volume, the download's progress or the clock,
  // which their own parts follow (VolumeControl, Quality, Timeline).
  const index = useStore(playerStore, (s) => s.index)
  const track = useStore(playerStore, (s) => (s.index >= 0 ? s.queue[s.index] : null))
  const liked = useStore(playerStore, (s) => {
    const id = s.index >= 0 ? s.queue[s.index]?.videoId : null
    return !!(id && s.liked[id])
  })
  const context = useStore(playerStore, (s) => s.context)
  const shuffle = useStore(playerStore, (s) => s.shuffle)
  const repeat = useStore(playerStore, (s) => s.repeat)
  const waiting = useStore(playerStore, (s) => s.waiting)
  const playingSong = useStore(playerStore, (s) => s.playing)
  const radio = useStore(playerStore, (s) => s.radio)
  const nowPlaying = useStore(uiStore, (u) => u.nowPlaying)
  const openPanel = useStore(uiStore, (u) => u.panel)
  const ad = useStore(adStore, (a) => !!a)
  const adPaused = useStore(adStore, (a) => !!a?.paused)
  const upsell = useStore(planStore, (p) => showPremium(p))
  const playing = ad ? !adPaused : playingSong
  // Lit only while the panel can be seen: Now Playing covers it.
  const panel = nowPlaying ? null : openPanel
  const menuKey = `now:${index}`
  // Above the whole bar when it does not fit below the click (it never does: the bar is at the bottom).
  const menu = (e: React.MouseEvent) => {
    const bar = (e.currentTarget as HTMLElement).closest(".player-bar")?.getBoundingClientRect()
    if (track) openTrackMenu(e, track, menuKey, bar ? bar.top - 6 : undefined)
  }
  // The title opens where the music plays from (the artist line, the artist).
  const from = contextRoute(context)
  const repeatLabel = repeat === "one" ? t.repeatOne : repeat === "all" ? t.repeatAll : t.repeat

  return (
    <footer className="player-bar">
      {/* For screen readers: the song that starts is said once (not its progress). */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {track && !ad ? `${t.nowPlaying}: ${track.title}${track.artist ? `, ${track.artist}` : ""}` : ""}
      </div>
      <div className="np">
        {!track && !ad && <img className="np-idle" src="/brand-wave.png" alt="" draggable={false} />}
        {ad && (
          <div className="np-ad" role="status" aria-live="polite">
            <span className="ad-badge">{t.adLabel}</span>
            <div className="np-text">
              <div className="np-title">{t.adPlaying}</div>
              {upsell ? (
                <button className="link-btn" onClick={() => navigate({ name: "premium" })}>
                  {t.adUpsell}
                </button>
              ) : (
                <div className="np-artist">{t.adThanks}</div>
              )}
            </div>
          </div>
        )}
        {track && !ad && (
          <>
            <button className="np-art-btn" aria-label={t.nowPlaying} title={t.nowPlaying} aria-expanded={nowPlaying} onClick={() => setNowPlaying(!nowPlaying)} onContextMenu={menu}>
              <Art className="np-art" src={track.artwork} small />
            </button>
            <div className="np-text" onContextMenu={menu}>
              <div className="np-title">
                {from && context ? (
                  <button type="button" className="np-title-link" title={`${track.title}\n${t.playingFrom}: ${contextName(context, t)}`} onClick={() => navigate(from)}>
                    {track.title}
                  </button>
                ) : (
                  <span title={track.title}>{track.title}</span>
                )}
              </div>
              <div className="np-artist">
                <ArtistLink line={track.artist} />
              </div>
            </div>
            <div className="np-actions">
              <button
                className={`icon-btn ${liked ? "on" : ""}`}
                aria-label={liked ? t.liked : t.like}
                aria-pressed={liked}
                title={withKey(liked ? t.liked : t.like, "like")}
                aria-keyshortcuts={KEYS.like.aria}
                onClick={() => void like()}
                hidden={!!track?.localId}
              >
                <Heart size={18} filled={liked} />
              </button>
              <MoreButton track={track} menuKey={menuKey} size={17} className="np-more" />
            </div>
          </>
        )}
      </div>

      <div className="transport">
        <div className="buttons">
          <button
            className={`icon-btn dim ${shuffle ? "on" : ""}`}
            aria-label={t.shuffle}
            aria-pressed={shuffle}
            title={withKey(t.shuffle, "shuffle")}
            aria-keyshortcuts={KEYS.shuffle.aria}
            onClick={toggleShuffle}
          >
            <Shuffle size={17} />
          </button>
          <button className="icon-btn" aria-label={t.previous} title={withKey(t.previous, "previous")} aria-keyshortcuts={KEYS.previous.aria} disabled={!track || !!ad} onClick={() => void previous()}>
            <Prev size={19} />
          </button>
          <button className={`play-btn ${waiting && !ad ? "loading" : ""}`} aria-label={playing ? t.pause : t.play} aria-busy={waiting && !ad} aria-keyshortcuts="Space" disabled={!track && !ad} onClick={toggle}>
            {waiting && !ad ? <span className="spinner" /> : playing ? <Pause size={24} /> : <Play size={24} />}
          </button>
          <button className="icon-btn" aria-label={t.next} title={withKey(t.next, "next")} aria-keyshortcuts={KEYS.next.aria} disabled={!track || !!ad} onClick={() => void next()}>
            <Next size={19} />
          </button>
          <button
            className={`icon-btn dim ${repeat !== "off" ? "on" : ""}`}
            aria-label={repeatLabel}
            aria-pressed={repeat !== "off"}
            title={withKey(repeatLabel, "repeat")}
            aria-keyshortcuts={KEYS.repeat.aria}
            onClick={cycleRepeat}
          >
            <Repeat size={17} one={repeat === "one"} />
          </button>
        </div>
        {ad ? <AdTimeline /> : <Timeline />}
      </div>

      <div className="extras">
        {track && <Quality />}
        <button className={`icon-btn ${radio ? "on" : ""}`} aria-label={t.autoplaySimilar} aria-pressed={radio} title={radio ? t.autoplayOn : t.autoplayOff} onClick={toggleRadio}>
          <Radio size={17} />
        </button>
        <button className={`icon-btn ${panel === "lyrics" ? "on" : ""}`} aria-label={t.lyrics} title={t.lyrics} aria-pressed={panel === "lyrics"} onClick={() => togglePanel("lyrics")}>
          <Quote size={17} />
        </button>
        <button className={`icon-btn ${panel === "queue" ? "on" : ""}`} aria-label={t.queue} title={t.queue} aria-pressed={panel === "queue"} onClick={() => togglePanel("queue")}>
          <QueueIcon size={17} />
        </button>
        <QuickEqPart />
        <SleepTimerPart />
        <VolumeControl />
        <button className="icon-btn" aria-label={t.focusMode} title={withKey(t.focusMode, "focus")} aria-keyshortcuts={KEYS.focus.aria} onClick={openFocusMode}>
          <Focus size={17} />
        </button>
        <button className="icon-btn" aria-label={t.miniPlayer} title={t.miniPlayer} onClick={() => void ipc.miniToggle()}>
          <Mini size={17} />
        </button>
      </div>
    </footer>
  )
}

/** Narrower than this, the volume slider folds into a pop-up on the speaker button (app.css agrees). */
const NARROW = "(max-width: 1060px)"

function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const list = matchMedia(query)
    const on = () => setMatches(list.matches)
    on()
    // Safari before 14 only knows addListener.
    if (list.addEventListener) list.addEventListener("change", on)
    else list.addListener(on)
    return () => {
      if (list.removeEventListener) list.removeEventListener("change", on)
      else list.removeListener(on)
    }
  }, [query])
  return matches
}

/**
 * The speaker button and the volume: a slider beside it, or in a narrow window
 * a pop-up above it. The mouse wheel over either turns it up or down.
 */
const VolumeControl = memo(function VolumeControl() {
  const t = useT()
  const volume = useStore(playerStore, (s) => s.volume)
  const muted = useStore(playerStore, (s) => s.muted)
  const narrow = useMedia(NARROW)
  const [open, setOpen] = useState(false)
  // Once closed, the pop-up fades out where it was.
  const { value: drawn, leaving } = useExit(open, POP_EXIT_MS)
  const button = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const shown = muted ? 0 : volume
  const percent = (v: number) => formatPercent(Math.round(v * 100))

  // Wheel: one step of 5% a notch, a trackpad's glide in steps of the same size.
  const wheel = useRef({ sum: 0, at: 0 })
  const onWheel = (e: React.WheelEvent) => {
    const delta = (e.deltaMode === 1 ? 16 : 1) * (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? -e.deltaY : e.deltaX)
    const w = wheel.current
    if (e.timeStamp - w.at > 300) w.sum = 0
    w.at = e.timeStamp
    w.sum += delta
    if (Math.abs(w.sum) < 24 && Math.abs(delta) < 24) return
    const step = Math.sign(w.sum || delta) * 0.05
    w.sum = 0
    // From the store, not this render: wheel events can come faster than renders.
    const now = playerStore.get()
    setVolume(Math.max(0, Math.min(1, Math.round(((now.muted ? 0 : now.volume) + step) * 20) / 20)))
  }

  useEffect(() => {
    if (!narrow) setOpen(false)
  }, [narrow])

  useEffect(() => {
    if (!open) return
    pop.current?.querySelector<HTMLElement>("[role=slider]")?.focus({ preventScroll: true })
    const close = (e: Event) => {
      if (e.type === "pointerdown" && (pop.current?.contains(e.target as Node) || button.current?.contains(e.target as Node))) return
      setOpen(false)
    }
    // Before Now Playing's own Escape (which would close it underneath).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      button.current?.focus()
    }
    window.addEventListener("pointerdown", close, true)
    window.addEventListener("keydown", onKey, true)
    window.addEventListener("blur", close)
    window.addEventListener("resize", close)
    return () => {
      window.removeEventListener("pointerdown", close, true)
      window.removeEventListener("keydown", onKey, true)
      window.removeEventListener("blur", close)
      window.removeEventListener("resize", close)
    }
  }, [open])

  // Above the button, kept inside the window.
  useLayoutEffect(() => {
    if (!open || !pop.current || !button.current) return
    const b = button.current.getBoundingClientRect()
    const m = pop.current.getBoundingClientRect()
    setPos({
      x: Math.max(8, Math.min(b.left + b.width / 2 - m.width / 2, window.innerWidth - m.width - 8)),
      y: Math.max(8, b.top - m.height - 8),
    })
  }, [open])

  const speaker = narrow ? withKey(t.volume, "mute") : withKey(muted ? t.unmute : t.mute, "mute")
  return (
    <div className="volume-group" onWheel={onWheel}>
      <button
        ref={button}
        className={`icon-btn ${open ? "on" : ""}`}
        aria-label={narrow ? t.volume : t.mute}
        aria-pressed={narrow ? undefined : muted}
        aria-haspopup={narrow ? "dialog" : undefined}
        aria-expanded={narrow ? open : undefined}
        aria-keyshortcuts={narrow ? undefined : KEYS.mute.aria}
        title={speaker}
        onClick={() => (narrow ? setOpen((o) => !o) : toggleMute())}
      >
        <Volume size={17} level={shown} />
      </button>
      {!narrow && <Slider className="volume" label={t.volume} value={shown} max={1} onChange={setVolume} valueText={percent} />}
      {/* On the page itself: the player bar's blur would hold (and clip) a fixed pop-up.
          (React still bubbles its events, the wheel's too, to the group above.) */}
      {drawn &&
        createPortal(
          <div ref={pop} className={`volume-pop ${leaving ? "leaving" : ""}`} role="dialog" aria-label={t.volume} style={{ left: pos.x, top: pos.y }} inert={leaving}>
            <span className="volume-pct" aria-hidden="true">
              {percent(shown)}
            </span>
            <Slider vertical label={t.volume} value={shown} max={1} onChange={setVolume} valueText={percent} />
            <button className={`icon-btn ${muted ? "on" : ""}`} aria-label={muted ? t.unmute : t.mute} aria-pressed={muted} title={withKey(muted ? t.unmute : t.mute, "mute")} aria-keyshortcuts={KEYS.mute.aria} onClick={toggleMute}>
              <Volume size={16} level={shown} />
            </button>
          </div>,
          document.body,
        )}
    </div>
  )
})

/** How much of the song is saved, while it downloads; HQ once it all is. Its own part: the bar does not redraw at each step. */
const Quality = memo(function Quality() {
  const t = useT()
  const shown = useStore(playerStore, (s) => s.loading || s.downloaded > 0)
  const done = useStore(playerStore, (s) => s.downloaded >= 1)
  const percent = useStore(playerStore, (s) => Math.round(s.downloaded * 100))
  if (!shown) return null
  const label = done ? t.savedOffline : fill(t.downloadingPercent, { percent })
  return (
    <span className={`quality ${done ? "done" : ""}`} title={label} role="img" aria-label={label}>
      {done ? "HQ" : formatPercent(percent)}
    </span>
  )
})

/**
 * While an ad plays, a card above the player bar says so where it can be
 * seen: what is playing, how long until the music comes back, and the way to
 * Premium where it is on sale. Every line is one the player bar already
 * uses, so it reads the same in every language.
 */
export const AdNotice = memo(function AdNotice() {
  const t = useT()
  const ad = useStore(adStore, (a) => !!a)
  const remaining = useStore(adStore, (a) => a?.remaining ?? 0)
  const upsell = useStore(planStore, (p) => showPremium(p))
  if (!ad) return null
  return (
    <aside className="ad-notice" aria-label={t.adLabel}>
      <span className="ad-badge">{t.adLabel}</span>
      <div className="ad-notice-text">
        <b>{t.adPlaying}</b>
        {upsell ? (
          <button className="link-btn" onClick={() => navigate({ name: "premium" })}>
            {t.adUpsell}
          </button>
        ) : (
          <span>{t.adThanks}</span>
        )}
      </div>
      <span className="ad-notice-count" aria-hidden="true">
        {formatTime(remaining)}
      </span>
    </aside>
  )
})

/** The ad's progress: it cannot be skipped or seeked. */
const AdTimeline = memo(function AdTimeline() {
  const t = useT()
  const remaining = useStore(adStore, (a) => a?.remaining ?? 0)
  const duration = useStore(adStore, (a) => a?.duration ?? 0)
  const elapsed = Math.max(0, duration - remaining)
  return (
    <div className="timeline ad">
      <span>{formatTime(elapsed)}</span>
      <div className="ad-progress" role="progressbar" aria-label={t.adPlaying} aria-valuemin={0} aria-valuemax={duration} aria-valuenow={elapsed}>
        {/* Scaled, not resized (app.css): the bar is not laid out again at each step. */}
        <div style={{ transform: `scaleX(${duration ? Math.min(1, elapsed / duration) : 0})` }} />
      </div>
      <span>{formatTime(duration)}</span>
    </div>
  )
})

/**
 * Separate component: re-renders four times a second without touching the
 * rest of the bar (the engine reports eight times a second; four steps a
 * second still move smoothly), and not at all while the window is hidden.
 */
const Timeline = memo(function Timeline() {
  const t = useT()
  const position = useVisibleStore(timeStore, (s) => Math.floor(s.position * 4) / 4)
  const duration = useVisibleStore(timeStore, (s) => s.duration)
  // To the percent: the download reports far more often than the bar can show.
  const downloaded = useStore(playerStore, (s) => Math.round(s.downloaded * 100) / 100)
  return (
    <div className="timeline">
      <span>{formatTime(position)}</span>
      <Slider label={t.seekBar} value={position} max={duration} buffered={downloaded} onCommit={seek} tip={formatTime} valueText={(v) => `${formatTime(v)} / ${formatTime(duration)}`} />
      <span>{formatTime(duration)}</span>
    </div>
  )
})
