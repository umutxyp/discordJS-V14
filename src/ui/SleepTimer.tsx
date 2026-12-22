import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { placeMenu, type MenuPlace } from "../lib/menu-core"
import { createPortal } from "react-dom"
import { useStore } from "../lib/store"
import { appVisibility } from "../lib/visibility"
import { fill, useT } from "../lib/i18n"
import { formatTime } from "../lib/format"
import { playerStore } from "../player/player"
import { SLEEP_MINUTES, setSleepTimer, sleepRemaining, sleepStore, type SleepChoice } from "../player/sleep"
import { Check, Moon } from "./icons"
import { useExit } from "./common"
import { POP_EXIT_MS } from "./motion"
import { useMenuBehaviour } from "./menu"

/** The player bar's sleep timer: a button, and the menu of choices above it. */
export function SleepTimer() {
  const t = useT()
  const sleep = useStore(sleepStore)
  const hasTrack = useStore(playerStore, (s) => s.index >= 0)
  const [open, setOpen] = useState(false)
  // Once closed, the menu fades out where it was.
  const { value: drawn, leaving } = useExit(open, POP_EXIT_MS)
  const [, setNow] = useState(0)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<MenuPlace>({ x: 0, y: 0, up: true })
  const [rtl, setRtl] = useState(false)
  const active = sleep.mode !== "off"

  // The time left, kept current while it shows.
  useEffect(() => {
    if (!active) return
    const tick = () => !appVisibility.hidden && setNow(Date.now())
    const timer = window.setInterval(tick, 1000)
    appVisibility.addEventListener("visibilitychange", tick)
    return () => {
      clearInterval(timer)
      appVisibility.removeEventListener("visibilitychange", tick)
    }
  }, [active])

  // A click outside, Escape, Tab, the wheel, resizing or leaving the window
  // closes it, as the other menus (Escape and Tab back on the moon).
  useMenuBehaviour(open, menu, () => setOpen(false), undefined, button)
  // The keyboard lands on the current choice.
  useEffect(() => {
    if (!open) return
    const items = menu.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]:not(:disabled)")
    const checked = menu.current?.querySelector<HTMLElement>("[aria-checked=true]:not(:disabled)")
    ;(checked ?? items?.[0])?.focus({ preventScroll: true })
  }, [open])

  // Above the button (the player bar is at the bottom), kept inside the
  // window; in a short window as tall as fits, scrolling (placeMenu).
  useLayoutEffect(() => {
    if (!open || !menu.current || !button.current) return
    const b = button.current.getBoundingClientRect()
    // Its size without the opening animation's scale.
    const w = menu.current.offsetWidth
    const h = Math.max(menu.current.offsetHeight, menu.current.scrollHeight)
    // Above the whole player bar, not over it; lined up with the moon's outer
    // edge (its left one in a right-to-left language).
    const top = button.current.closest(".player-bar")?.getBoundingClientRect().top ?? b.top
    const rtl = getComputedStyle(button.current).direction === "rtl"
    setRtl(rtl)
    setPos(placeMenu(rtl ? b.left : b.right - w, b.bottom + 8, top - 6, w, h, window.innerWidth, window.innerHeight))
  }, [open])

  const left = sleepRemaining(sleep)
  const status =
    sleep.mode === "end" ? t.sleepStopsAtEnd : sleep.mode === "time" && left != null ? fill(t.sleepStopsIn, { time: formatTime(left) }) : null
  const label = status ? `${t.sleepTimer} · ${status}` : t.sleepTimer

  const choose = (choice: SleepChoice | null) => {
    setSleepTimer(choice)
    setOpen(false)
    button.current?.focus()
  }

  const item = (choice: SleepChoice | null, text: string, checked: boolean, disabled = false) => (
    <button key={String(choice)} role="menuitemradio" aria-checked={checked} disabled={disabled} onClick={() => choose(choice)}>
      <span className="menu-check">{checked && <Check size={14} />}</span> {text}
    </button>
  )

  return (
    <>
      <button
        ref={button}
        className={`icon-btn sleep-btn ${active ? "on has-chip" : ""} ${sleep.fading ? "fading" : ""}`}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Moon size={17} />
        {/* The time left, in sight while the timer runs (the label says it to screen readers). */}
        {active && (
          <span className="sleep-chip" aria-hidden="true" dir="ltr">
            {left != null ? formatTime(left) : "♪"}
          </span>
        )}
      </button>
      {/* On the page itself: the player bar's blur would hold (and clip) a fixed menu. */}
      {drawn &&
        createPortal(
          <div ref={menu} className={`menu up ${leaving ? "leaving" : ""}`} role="menu" aria-label={t.sleepTimer} style={{ left: pos.x, top: pos.y, maxHeight: pos.maxHeight, transformOrigin: `${pos.up ? "bottom" : "top"} ${rtl ? "left" : "right"}` }} inert={leaving}>
            <div className="sub-title">{t.sleepTimer}</div>
            {status && <div className="sub-title sleep-left">{status}</div>}
            {item(null, t.sleepOff, !active)}
            {SLEEP_MINUTES.map((m) => item(m, fill(t.sleepMinutes, { minutes: m }), sleep.mode === "time" && sleep.minutes === m))}
            {item("end", t.sleepEndOfSong, sleep.mode === "end", !hasTrack)}
          </div>,
          document.body,
        )}
    </>
  )
}
