import { memo, useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react"
import "../styles/focus.css"
import { createStore, useStore, useVisibleStore } from "../lib/store"
import { t as dict, useT } from "../lib/i18n"
import { artworkAt, cachedImage, formatTime } from "../lib/format"
import { artworkLargest } from "../lib/artwork-core"
import { ipc } from "../lib/ipc"
import { navigate, toast } from "../lib/app"
import { planStore, showPremium } from "../lib/plan"
import { powerStore } from "../lib/power"
import { appVisibility } from "../lib/visibility"
import { next, playerStore, previous, timeStore, toggle } from "../player/player"
import { adStore } from "../player/ads"
import { setNowPlaying } from "./ui"
import { Art, usePresence } from "./common"
import { prefersLessMotion } from "./coverMotion"
import { Close, Next, Pause, Play, Prev, Sliders } from "./icons"
import { FOCUS_THEMES, coverPalette, focusPicture, focusPrefs, loadFocusPicture, setFocusPrefs, type FocusBackdrop } from "./focus/prefs"
import { paletteFrom, type Palette } from "./focus/palette-core"
import { DateLine, DigitalClock, FlipClock, useMinute } from "./focus/clock"
import { Customise, themeName } from "./focus/customise"
import { Backdrop, PhotoCredit } from "./focus/backdrop"

/**
 * Focus mode: the window goes full screen and becomes a calm screen of its
 * own, a large clock and the song that plays, like a screensaver that keeps
 * the computer awake instead of putting it to sleep (the display is kept from
 * dimming while it is open: src-tauri/src/awake.rs). Six themes (ui/focus/):
 * the cover, blurred into slowly drifting fields of its own colours (as
 * Apple Music's full-screen player); three photographs, mountains at dawn, a
 * city at night and the Milky Way, slowly moving and tinted by the cover;
 * flip cards; plain black. Or the listener's own picture; and a choice of
 * fonts for the clock.
 * The controls and the pointer show when the mouse moves or a key is pressed,
 * and fade after a few quiet seconds. Esc, F or the exit button leave it.
 *
 * Cheap to keep open for hours: the clock draws once a minute, the progress
 * once a second; whatever moves is a CSS transform or opacity on a plain
 * image (nothing is blurred or painted per frame), and nothing per frame goes
 * through React. A modest device or "reduce motion" gets still pictures.
 */

export const focusStore = createStore(false)

/** Opens focus mode, or the Premium page where the plan does not include it. */
export function openFocusMode() {
  if (!planStore.get().limits.focusMode) {
    if (showPremium()) {
      setNowPlaying(false)
      navigate({ name: "premium" })
    } else toast(dict().focusModePremium)
    return
  }
  focusStore.set(true)
}

export const closeFocusMode = () => focusStore.set(false)
export const toggleFocusMode = () => (focusStore.get() ? closeFocusMode() : openFocusMode())

/** How long the view takes to fade out (focus.css agrees). */
const EXIT_MS = 360
/** Quiet this long, the controls and the pointer fade away. */
const IDLE_MS = 3000
/** How often the content moves a few pixels, so nothing stays burnt into a screen. */
const SHIFT_MS = 100_000

/** How each theme lays out the clock, the cover and the song. */
const LAYOUT: Record<FocusBackdrop, "split" | "photo" | "center" | "minimal"> = {
  ambient: "split",
  dawn: "photo",
  city: "photo",
  milkyway: "photo",
  picture: "photo",
  flip: "center",
  minimal: "minimal",
}

export function FocusMode() {
  const open = useStore(focusStore)
  const allowed = useStore(planStore, (p) => p.limits.focusMode)
  // The plan changed while it was open (Premium ended): it closes.
  useEffect(() => {
    if (open && !allowed) closeFocusMode()
  }, [open, allowed])
  // It comes in with a CSS animation as it mounts, and fades out (`leaving`) before it goes.
  const { mounted } = usePresence(open, EXIT_MS)
  if (!mounted) return null
  return <FocusView open={open} />
}

function FocusView({ open }: { open: boolean }) {
  const t = useT()
  const track = useStore(playerStore, (s) => (s.index >= 0 ? s.queue[s.index] ?? null : null))
  const playingSong = useStore(playerStore, (s) => s.playing)
  const ad = useStore(adStore, (a) => !!a)
  const adPaused = useStore(adStore, (a) => !!a?.paused)
  const playing = ad ? !adPaused : playingSong
  const prefs = useStore(focusPrefs)
  const picture = useStore(focusPicture) ?? null
  // The listener's picture was removed elsewhere: the Cover theme instead.
  const theme: FocusBackdrop = prefs.theme === "picture" && !picture ? "ambient" : prefs.theme
  const layout = LAYOUT[theme]
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [idle, setIdle] = useState(false)
  const [panel, setPanel] = useState(false)
  const panelOpen = useRef(false)
  panelOpen.current = panel
  const idleTimer = useRef(0)

  // Something moved or a key was pressed: the controls show, and go again
  // after IDLE_MS (not while Customise is open).
  const wake = useRef(() => {})
  wake.current = () => {
    setIdle(false)
    clearTimeout(idleTimer.current)
    idleTimer.current = window.setTimeout(function rest() {
      if (panelOpen.current) idleTimer.current = window.setTimeout(rest, IDLE_MS)
      else setIdle(true)
    }, IDLE_MS)
  }
  useEffect(() => {
    wake.current()
    loadFocusPicture()
    // The clock's fonts, only now (src/styles/focus-fonts.css).
    void import("../styles/focus-fonts.css")
    return () => clearTimeout(idleTimer.current)
  }, [])

  const closePanel = useCallback(() => setPanel(false), [])
  useFullScreen(open)
  useKeepAwake(open)
  useFocusKeys(open, root, wake, panelOpen, closePanel)
  useBurnInShift(stage)

  // The focus moves into the view (Space then plays and pauses, not the button
  // that opened it) and goes back to where it was when it closes.
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    root.current?.focus({ preventScroll: true })
    return () => {
      if (before?.isConnected) before.focus({ preventScroll: true })
    }
  }, [])

  const art = track ? artworkAt(track.artwork, "lg") : null
  const shownArt = art ? cachedImage(art) ?? art : null
  const palette = usePalette(art)
  const still = useStore(powerStore, (p) => p === "lite") || prefersLessMotion()
  const now = useMinute()

  const vars = {
    "--p1": palette.colors[0],
    "--p2": palette.colors[1],
    "--p3": palette.colors[2],
    "--p4": palette.colors[3],
    "--deep": palette.deep,
  } as CSSProperties

  return (
    <div
      ref={root}
      className={`focus-view theme-${theme} layout-${layout} font-${prefs.font} ${open ? "" : "leaving"} ${idle ? "idle" : ""} ${still ? "still" : ""} ${track || ad ? "" : "empty"}`}
      style={vars}
      role="dialog"
      // Not while it fades out: the app's keys work again at once.
      aria-modal={open || undefined}
      aria-label={t.focusMode}
      tabIndex={-1}
      inert={!open}
      onPointerMove={() => wake.current()}
      onPointerDown={() => wake.current()}
    >
      <Backdrop theme={theme} art={shownArt} picture={picture} />
      <div ref={stage} className="focus-stage">
        {layout === "split" && <BigCover art={art} name={track?.title ?? null} />}
        <div className="focus-clockbox">
          {theme === "flip" ? <FlipClock now={now} still={still} /> : <DigitalClock now={now} />}
          <DateLine now={now} />
        </div>
        <div className="focus-info">
          {ad ? (
            <AdLine />
          ) : track ? (
            <>
              <SongLine title={track.title} artist={track.artist} artwork={layout === "center" || layout === "photo" ? track.artwork : null} />
              {layout !== "minimal" && <Progress />}
            </>
          ) : (
            <p className="focus-nothing">{t.focusNothing}</p>
          )}
        </div>
      </div>
      <div className="focus-bar">
        {(track || ad) && <Transport playing={playing} ad={ad} />}
        <button
          type="button"
          className={`focus-btn focus-custom-btn ${panel ? "on" : ""}`}
          aria-label={t.focusCustomise}
          title={`${t.focusCustomise} · ${themeName(t, theme)}`}
          aria-expanded={panel}
          onClick={() => setPanel((p) => !p)}
        >
          <Sliders size={19} />
        </button>
      </div>
      <button type="button" className="focus-exit" aria-label={t.focusModeExit} title={`${t.focusModeExit} (Esc)`} onClick={closeFocusMode}>
        <Close size={16} />
        <span>{t.focusModeExit}</span>
      </button>
      <PhotoCredit theme={theme} />
      {panel && <Customise onClose={closePanel} art={shownArt} />}
    </div>
  )
}

/** The cover's colours (the accent's while there is no cover), changing with the song. */
function usePalette(art: string | null): Palette {
  const [palette, setPalette] = useState<Palette>(() => paletteFrom("#1f72fe"))
  useEffect(() => {
    let alive = true
    void coverPalette(art).then((p) => alive && setPalette(p))
    return () => {
      alive = false
    }
  }, [art])
  return palette
}

/** The cover, sharp and large (the Cover theme), with YouTube's sharpest thumbnail over it once loaded. */
const BigCover = memo(function BigCover({ art, name }: { art: string | null; name: string | null }) {
  const sharp = artworkLargest(art)
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(false), [sharp])
  return (
    <div className="focus-bigart">
      <div className="focus-bigart-frame">
        <Art className="focus-bigart-img" src={art} name={name} />
        {sharp && (
          <img
            className={`focus-bigart-sharp ${ready ? "ready" : ""}`}
            src={cachedImage(sharp) ?? sharp}
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            decoding="async"
            // YouTube answers a missing one with a 120×90 grey stand-in.
            onLoad={(e) => setReady(e.currentTarget.naturalWidth > 120)}
          />
        )}
      </div>
    </div>
  )
})

const SongLine = memo(function SongLine({ title, artist, artwork }: { title: string; artist: string | null; artwork: string | null | undefined }) {
  return (
    <div className="focus-song">
      {artwork !== null && <Art className="focus-art" src={artwork} small />}
      <div className="focus-song-text">
        <div className="focus-title" title={title}>
          {title}
        </div>
        {artist && (
          <div className="focus-artist" title={artist}>
            {artist}
          </div>
        )}
      </div>
    </div>
  )
})

/** While an ad plays: says so, with the time left (as the player bar's card does). */
const AdLine = memo(function AdLine() {
  const t = useT()
  const remaining = useStore(adStore, (a) => a?.remaining ?? 0)
  return (
    <div className="focus-song">
      <span className="ad-badge">{t.adLabel}</span>
      <div className="focus-song-text">
        <div className="focus-title">{t.adPlaying}</div>
        <div className="focus-artist">{formatTime(remaining)}</div>
      </div>
    </div>
  )
})

const Transport = memo(function Transport({ playing, ad }: { playing: boolean; ad: boolean }) {
  const t = useT()
  const waiting = useStore(playerStore, (s) => s.waiting)
  return (
    <div className="focus-controls">
      <button type="button" className="focus-btn" aria-label={t.previous} title={t.previous} disabled={ad} onClick={() => void previous()}>
        <Prev size={22} />
      </button>
      <button type="button" className="focus-btn focus-play" aria-label={playing ? t.pause : t.play} aria-busy={waiting && !ad} aria-keyshortcuts="Space" onClick={toggle}>
        {waiting && !ad ? <span className="spinner" /> : playing ? <Pause size={24} /> : <Play size={24} />}
      </button>
      <button type="button" className="focus-btn" aria-label={t.next} title={t.next} disabled={ad} onClick={() => void next()}>
        <Next size={22} />
      </button>
    </div>
  )
})

/** The song's progress: a thin line and the times, drawn once a second (not while hidden). */
const Progress = memo(function Progress() {
  const t = useT()
  const position = useVisibleStore(timeStore, (s) => Math.floor(s.position))
  const duration = useVisibleStore(timeStore, (s) => Math.floor(s.duration))
  const playing = useStore(playerStore, (s) => s.playing)
  const fraction = duration > 0 ? Math.min(1, position / duration) : 0
  // A step of a second glides over that second; a seek or a new song jumps.
  const last = useRef(position)
  const glide = playing && position - last.current > 0 && position - last.current <= 1.5
  last.current = position
  return (
    <div className="focus-progress">
      <span>{formatTime(position)}</span>
      <div className="focus-line" role="progressbar" aria-label={t.seekBar} aria-valuemin={0} aria-valuemax={duration} aria-valuenow={position}>
        <div className={glide ? "glide" : ""} style={{ transform: `scaleX(${fraction})` }} />
      </div>
      <span>{formatTime(duration)}</span>
    </div>
  )
})

/**
 * Burn-in care: every SHIFT_MS the content moves a few pixels to a new place
 * (a slow CSS transition), so no edge sits still on the screen for hours.
 */
function useBurnInShift(stage: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const move = () => {
      const el = stage.current
      if (!el || appVisibility.hidden) return
      const x = Math.round((Math.random() * 2 - 1) * 14)
      const y = Math.round((Math.random() * 2 - 1) * 10)
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`
    }
    const timer = setInterval(move, SHIFT_MS)
    return () => clearInterval(timer)
  }, [stage])
}

/**
 * Full screen while open; the window as it was after (Rust leaves a window
 * that was full screen already as it is). Leaving full screen the system's
 * way (the green button on macOS, a window manager's key) closes focus mode
 * too, so it never sits in a small window.
 */
function useFullScreen(open: boolean) {
  useEffect(() => {
    if (!open) return
    void ipc.windowAction("fullscreen_on").catch(() => {})
    let alive = true
    let seenFull = false
    let timer = 0
    let off = () => {}
    if ("__TAURI_INTERNALS__" in window) {
      void import("@tauri-apps/api/window").then(({ getCurrentWindow }) => {
        if (!alive) return
        let win: ReturnType<typeof getCurrentWindow>
        try {
          win = getCurrentWindow()
        } catch {
          return
        }
        // Once full screen has been seen, a check that finds it gone closes the view.
        const check = () =>
          void win.isFullscreen().then(
            (full) => {
              if (!alive) return
              if (full) seenFull = true
              else if (seenFull) closeFocusMode()
            },
            () => {},
          )
        // Resizes come many at a time while the system animates: looked at once they settle.
        const onResize = () => {
          clearTimeout(timer)
          timer = window.setTimeout(check, 400)
        }
        window.addEventListener("resize", onResize)
        off = () => window.removeEventListener("resize", onResize)
        // The system's own animation into full screen takes about a second on macOS.
        timer = window.setTimeout(check, 1200)
      })
    }
    return () => {
      alive = false
      clearTimeout(timer)
      off()
      void ipc.windowAction("fullscreen_off").catch(() => {})
    }
  }, [open])
}

/** The display stays awake while the view is open and can be seen (not minimised or hidden in the tray). */
function useKeepAwake(open: boolean) {
  useEffect(() => {
    if (!open) return
    let held: boolean | null = null
    const apply = () => {
      const want = !appVisibility.hidden
      if (want === held) return
      held = want
      void ipc.keepAwake(want).catch(() => {})
    }
    apply()
    appVisibility.addEventListener("visibilitychange", apply)
    return () => {
      appVisibility.removeEventListener("visibilitychange", apply)
      void ipc.keepAwake(false).catch(() => {})
    }
  }, [open])
}

/**
 * The view's own keys, before the app's (App.tsx useShortcuts): Esc closes
 * Customise first, then the mode; F leaves; T moves to the next theme (Shift+T
 * the one before); Space plays and pauses even when a button has the focus;
 * Tab stays inside. Everything else goes on to the app's shortcuts, which
 * treat the view as a dialog: the arrows still seek, ⌘/Ctrl with the arrows
 * still skip and change the volume, and nothing navigates the pages under it.
 */
function useFocusKeys(open: boolean, root: RefObject<HTMLDivElement | null>, wake: RefObject<() => void>, panelOpen: RefObject<boolean>, closePanel: () => void) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      wake.current?.()
      // A dialog over it (none should be) keeps its keys.
      const top = document.querySelectorAll("[role=dialog][aria-modal=true]")
      if (top.length && top[top.length - 1] !== root.current) return
      const mod = e.metaKey || e.ctrlKey || e.altKey
      const letter = !mod && !e.repeat ? (e.code === "KeyF" || e.key.toLowerCase() === "f" ? "f" : e.code === "KeyT" || e.key.toLowerCase() === "t" ? "t" : null) : null
      if (e.key === "Escape") {
        e.preventDefault()
        e.stopPropagation()
        if (panelOpen.current) {
          closePanel()
          root.current?.querySelector<HTMLElement>(".focus-custom-btn")?.focus({ preventScroll: true })
        } else closeFocusMode()
      } else if (letter === "f" && !e.shiftKey) {
        e.preventDefault()
        e.stopPropagation()
        closeFocusMode()
      } else if (letter === "t") {
        e.preventDefault()
        e.stopPropagation()
        const themes: FocusBackdrop[] = focusPicture.get() ? [...FOCUS_THEMES, "picture"] : [...FOCUS_THEMES]
        const at = Math.max(0, themes.indexOf(focusPrefs.get().theme))
        setFocusPrefs({ theme: themes[(at + (e.shiftKey ? -1 : 1) + themes.length) % themes.length] })
      } else if (e.code === "Space" && !mod) {
        e.preventDefault()
        e.stopPropagation()
        if (!e.repeat) toggle()
      } else if (e.key === "Tab" && root.current) {
        const scope = root.current.querySelector<HTMLElement>(".focus-custom") ?? root.current
        const items = [...scope.querySelectorAll<HTMLElement>("button:not([disabled])")]
        if (!items.length) return
        e.preventDefault()
        const i = items.indexOf(document.activeElement as HTMLElement)
        const to = i < 0 ? (e.shiftKey ? items.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + items.length) % items.length
        items[to].focus()
      }
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [open, root, wake, panelOpen, closePanel])
}
