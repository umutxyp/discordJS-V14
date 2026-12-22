import { Children, Component, useCallback, useEffect, useLayoutEffect, useRef, useState, type ErrorInfo, type ReactNode, type RefObject } from "react"
import { ChevronLeft, ChevronRight, Note } from "./icons"
import { localDigits, useT } from "../lib/i18n"
import { devlog } from "../lib/devlog"
import { artworkAt, cachedImage, imageUrl } from "../lib/format"
import { EASE, LAYOUT_MS, reducedMotion } from "./motion"
import { onStale, peek, subscribe } from "../lib/cache"
import { appVisibility } from "../lib/visibility"
import { radioStep } from "../lib/select-core"
import { onBackOnline } from "../lib/app"

/**
 * Remote artwork. While it loads, or when there is none, a quiet tile of the
 * same shape stands in: initials for people, a small glyph for music. `small`:
 * a little square (a row, the player bar), loaded at a size to match.
 */
export function Art({ src, className, alt = "", round, name, small }: { src: string | null | undefined; className?: string; alt?: string; round?: boolean; name?: string | null; small?: boolean }) {
  const url = small ? artworkAt(imageUrl(src), "sm") : imageUrl(src)
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [url])
  // A cover that failed offline is tried again once the network is back.
  useEffect(() => (failed ? onBackOnline(() => setFailed(false)) : undefined), [failed])
  if (!url || failed) {
    const initial = name?.trim().charAt(0).toUpperCase()
    return (
      <span className={`art-fallback ${round ? "round" : ""} ${className ?? ""}`} aria-hidden="true">
        {initial ? <b>{initial}</b> : <Note />}
      </span>
    )
  }
  const props = { src: cachedImage(url) ?? url, alt, loading: "lazy" as const, decoding: "async" as const, referrerPolicy: "no-referrer" as const, draggable: false, onError: () => setFailed(true) }
  // YouTube's 4:3 thumbnails carry black bars; a clipping frame zooms past them.
  if (/\/vi\/[^/]+\/(hqdefault|sddefault|0)\.jpg/.test(url)) {
    return (
      <span className={`yt-frame ${className ?? ""}`}>
        <img {...props} />
      </span>
    )
  }
  return <img className={className} {...props} />
}

/**
 * Slider for seeking and volume, horizontal or (`vertical`, the volume's
 * pop-up) upright. Shows the drag position while dragging and only commits on
 * release (onCommit), or live (onChange). `tip` turns a value into the text of
 * a bubble that follows the pointer (the time a click would seek to).
 */
export function Slider({
  value,
  max,
  buffered,
  onChange,
  onCommit,
  className,
  label,
  vertical,
  tip,
  valueText,
}: {
  value: number
  max: number
  buffered?: number
  onChange?: (v: number) => void
  onCommit?: (v: number) => void
  className?: string
  label: string
  vertical?: boolean
  tip?: (v: number) => string
  /** What a screen reader says for the value (a time, a percentage). */
  valueText?: (v: number) => string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  // The slider's box, measured once as the pointer comes in or presses and
  // kept until it lifts or leaves: asking for it on every move made the web
  // view finish any pending layout first, many times a second.
  const box = useRef<DOMRect | null>(null)

  const at = useCallback(
    (clientX: number, clientY: number) => {
      const rect = (box.current ??= ref.current!.getBoundingClientRect())
      const ratio = vertical ? (rect.bottom - clientY) / rect.height : (clientX - rect.left) / rect.width
      return Math.max(0, Math.min(1, ratio)) * max
    },
    [max, vertical],
  )

  const onPointerDown = (e: React.PointerEvent) => {
    if (!max || e.button > 0) return
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    box.current = ref.current!.getBoundingClientRect()
    const v = at(e.clientX, e.clientY)
    setDrag(v)
    onChange?.(v)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (tip && max && e.pointerType !== "touch") setHover(at(e.clientX, e.clientY))
    if (drag == null) return
    const v = at(e.clientX, e.clientY)
    setDrag(v)
    onChange?.(v)
  }
  const onPointerUp = (e: React.PointerEvent) => {
    if (drag == null) return
    const v = at(e.clientX, e.clientY)
    box.current = null
    setDrag(null)
    onCommit?.(v)
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = max / 20
    let v: number | null = null
    if (e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "PageUp") v = Math.min(max, value + step)
    if (e.key === "ArrowLeft" || e.key === "ArrowDown" || e.key === "PageDown") v = Math.max(0, value - step)
    if (e.key === "Home") v = 0
    if (e.key === "End") v = max
    if (v != null) {
      e.preventDefault()
      e.stopPropagation()
      onChange?.(v)
      onCommit?.(v)
    }
  }

  const shown = drag ?? value
  const ratio = max ? Math.max(0, Math.min(1, shown / max)) : 0
  // The bubble shows where the pointer is, or where the knob is being dragged.
  const bubble = tip && max ? (drag ?? hover) : null
  return (
    <div
      ref={ref}
      className={`slider ${vertical ? "vertical" : ""} ${drag != null ? "dragging" : ""} ${className ?? ""}`}
      // Fractions for the scaled fill and download, a percentage for the moved knob (app.css).
      style={{ "--p": ratio, "--b": Math.max(0, Math.min(1, buffered ?? 0)), "--pct": `${ratio * 100}%` } as React.CSSProperties}
      role="slider"
      aria-label={label}
      aria-orientation={vertical ? "vertical" : undefined}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={max > 1 ? Math.round(shown) : Math.round(shown * 100) / 100}
      aria-valuetext={valueText?.(shown)}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerEnter={() => (box.current = ref.current!.getBoundingClientRect())}
      onPointerLeave={() => {
        // While dragging, the pointer is held and the drag still needs the box.
        if (drag == null) box.current = null
        setHover(null)
      }}
      onPointerCancel={() => {
        box.current = null
        setDrag(null)
      }}
      onKeyDown={onKeyDown}
    >
      <div className="track">
        <div className="buf" />
        <div className="fill" />
      </div>
      <div className="knob-frame">
        <div className="knob-rail">
          <div className="knob" />
        </div>
      </div>
      {bubble != null && (
        <div className="tip-frame" aria-hidden="true">
          <div className="tip-rail" style={{ "--tip": `${(bubble / max) * 100}%` } as React.CSSProperties}>
            <div className="slider-tip">{tip!(bubble)}</div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Vertical slider (equalizer bands), centred at zero. */
export function VSlider({
  value,
  min,
  max,
  onChange: change,
  label,
  disabled,
}: {
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  label: string
  disabled?: boolean
}) {
  const onChange = (v: number) => !disabled && change(v)
  const ref = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const at = (clientY: number) => {
    const rect = ref.current!.getBoundingClientRect()
    const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))
    return Math.round((min + ratio * (max - min)) * 2) / 2
  }
  const pos = (v: number) => (1 - (v - min) / (max - min)) * 100
  const zero = pos(0)
  const cur = pos(value)
  return (
    <div
      ref={ref}
      className="v-slider"
      role="slider"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={localDigits(`${value > 0 ? "+" : ""}${value} dB`)}
      aria-orientation="vertical"
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : 0}
      onPointerDown={(e) => {
        ;(e.target as Element).setPointerCapture(e.pointerId)
        dragging.current = true
        onChange(at(e.clientY))
      }}
      onPointerMove={(e) => dragging.current && onChange(at(e.clientY))}
      onPointerUp={() => (dragging.current = false)}
      onDoubleClick={() => onChange(0)}
      onKeyDown={(e) => {
        // The keys of a slider (WAI-ARIA): half a decibel, 3 dB a page, the ends.
        const step: Record<string, number> = { ArrowUp: 0.5, ArrowRight: 0.5, ArrowDown: -0.5, ArrowLeft: -0.5, PageUp: 3, PageDown: -3 }
        let v: number | null = null
        if (e.key in step) v = value + step[e.key]
        else if (e.key === "Home") v = min
        else if (e.key === "End") v = max
        if (v == null) return
        e.preventDefault()
        onChange(Math.max(min, Math.min(max, v)))
      }}
    >
      <div className="rail" />
      <div className="mid" />
      <div className="bar" style={{ top: `${Math.min(zero, cur)}%`, height: `${Math.abs(zero - cur)}%` }} />
      <div className="knob" style={{ top: `${cur}%` }} />
    </div>
  )
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" className={`switch ${on ? "on" : ""}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
}

/**
 * A segmented control: one tab stop for the group, the arrow keys move the
 * choice (and the focus) along, Home and End to the ends (radio buttons, as
 * the theme picker in Settings → Appearance).
 */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const at = options.findIndex((o) => o.value === value)
  const keys = (e: React.KeyboardEvent) => {
    const next = radioStep(e.key, at, options.length, getComputedStyle(e.currentTarget).direction === "rtl")
    if (next == null) return
    e.preventDefault()
    if (next !== at) onChange(options[next].value)
    box.current?.querySelectorAll<HTMLElement>("[role=radio]")[next]?.focus()
  }
  return (
    <div ref={box} className="segmented" role="radiogroup" aria-label={label} onKeyDown={keys}>
      {options.map((o, i) => (
        <button
          type="button"
          key={o.value}
          role="radio"
          aria-checked={o.value === value}
          // Nothing chosen yet: the first one takes the tab stop.
          tabIndex={o.value === value || (at < 0 && i === 0) ? 0 : -1}
          className={o.value === value ? "on" : ""}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/**
 * Data loading with cancellation-on-change and a retry handle.
 *
 * With a cache `key` (see cacheKeys in lib/api), what is saved for it is shown
 * at once, without a spinner, and replaced when a newer answer arrives; a
 * failed refresh then leaves the saved data on screen instead of an error.
 * `watch` names a cache prefix whose changes (markStale) should reload a page
 * that has no key of its own.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[], key?: string, watch?: string) {
  const [state, setState] = useState<{ data: T | null; error: unknown; loading: boolean }>(() => {
    const saved = key ? (peek<T>(key) ?? null) : null
    return { data: saved, error: null, loading: saved == null }
  })
  const shown = useRef<string | null>(null)
  // Loads again in place (a refresh, a retry): the page draws again only if
  // what it shows changed. Set by the effect below for its deps.
  const reload = useRef<() => void>(() => {})
  useEffect(() => {
    let alive = true
    // A refresh of the same thing keeps it on screen; something else (other
    // deps or key) starts from what is saved for it, or from nothing.
    const what = JSON.stringify([deps, key ?? null])
    const same = shown.current === what
    shown.current = what
    if (!same) {
      const saved = key ? (peek<T>(key) ?? null) : null
      // (On mounting this is what the state already holds: no second render for it.)
      setState((s) => (s.data === saved && s.error == null && s.loading === (saved == null) ? s : { data: saved, error: null, loading: saved == null }))
    } else {
      setState((s) => (s.data == null && !s.loading ? { data: null, error: null, loading: true } : s))
    }
    // The same answer again (a refresh that found nothing new, the cache saying
    // it back) leaves the state as it is: no redraw of the whole page.
    const show = (data: T) => alive && setState((s) => (s.data === data || (!s.loading && s.error == null && sameData(s.data, data)) ? s : { data, error: null, loading: false }))
    const off = key ? subscribe(key, (v) => show(v as T)) : undefined
    const run = () =>
      fn().then(
        show,
        // A failed refresh leaves what is shown; only a first load shows the error.
        (error) => alive && setState((s) => (s.data != null ? (s.loading ? { ...s, loading: false } : s) : { data: null, error, loading: false })),
      )
    run()
    reload.current = () => {
      if (!alive) return
      // After an error the spinner shows while it tries again; data stays as it is.
      setState((s) => (s.data == null && !s.loading ? { data: null, error: null, loading: true } : s))
      run()
    }
    return () => {
      alive = false
      off?.()
      reload.current = () => {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, key])

  // An open page keeps itself current, quietly (what is on screen stays):
  // when the window comes back, every few minutes while it is visible, and at
  // once when something it shows changed (markStale). Each re-run goes through
  // the cache, so the server is asked only when the saved answer is old.
  useEffect(() => {
    let last = Date.now()
    const again = () => {
      if (appVisibility.hidden || Date.now() - last < 15_000) return
      last = Date.now()
      reload.current()
    }
    const onVisible = () => !appVisibility.hidden && again()
    const timer = window.setInterval(again, REVALIDATE_MS)
    window.addEventListener("focus", again)
    appVisibility.addEventListener("visibilitychange", onVisible)
    const watched = key ?? watch
    const offStale = watched
      ? onStale((prefix) => {
          if (!watched.startsWith(prefix) && !prefix.startsWith(watched)) return
          last = Date.now()
          reload.current()
        })
      : undefined
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", again)
      appVisibility.removeEventListener("visibilitychange", onVisible)
      offStale?.()
    }
  }, [key, watch])

  return { ...state, retry: () => reload.current() }
}

/** Whether two answers say the same (they arrive as new objects each time: from the server, the disk or the cache). */
function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (a == null || b == null || typeof a !== "object" || typeof b !== "object") return false
  try {
    return serialised(a) === serialised(b)
  } catch {
    return false
  }
}

/**
 * An answer written out as text, kept with the answer: the one on screen is
 * compared on every quiet refresh (focus, the window showing, every few
 * minutes, markStale), and a page's answer can be large, so only the newly
 * arrived one is written out each time. Answers are never changed in place
 * (React state), so the text stays true; a WeakMap lets it go with the answer.
 */
const serialisations = new WeakMap<object, string>()
function serialised(value: object): string {
  let text = serialisations.get(value)
  if (text === undefined) {
    text = JSON.stringify(value)
    serialisations.set(value, text)
  }
  return text
}

const REVALIDATE_MS = 3 * 60_000

/**
 * Keeps something on screen while it animates out. `mounted` says whether to
 * render it, `shown` whether it is in its open state (one frame after
 * mounting, so the opening is animated too).
 */
export function usePresence(open: boolean, exitMs: number) {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(open)
  useEffect(() => {
    if (open) {
      setMounted(true)
      // Two frames: the closed state must be painted before the transition starts.
      let second = 0
      const first = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => setShown(true))
      })
      return () => {
        cancelAnimationFrame(first)
        cancelAnimationFrame(second)
      }
    }
    setShown(false)
    const timer = setTimeout(() => setMounted(false), exitMs)
    return () => clearTimeout(timer)
  }, [open, exitMs])
  return { mounted, shown }
}

/**
 * The same for something that opens at once (a menu, with its own opening
 * animation) and only needs time to leave: while `value` is empty it keeps
 * the last value for `exitMs`, with `leaving` set, so it can fade out where
 * it was instead of vanishing. A new value shows at once.
 */
export function useExit<T>(value: T | null | undefined | false, exitMs: number): { value: T | null; leaving: boolean } {
  const last = useRef<T | null>(null)
  if (value) last.current = value
  const on = !!value
  const [gone, setGone] = useState(!on)
  useEffect(() => {
    if (on) {
      setGone(false)
      return
    }
    const timer = setTimeout(() => setGone(true), exitMs)
    return () => clearTimeout(timer)
  }, [on, exitMs])
  if (value) return { value, leaving: false }
  return gone ? { value: null, leaving: false } : { value: last.current, leaving: last.current != null }
}

/**
 * When what a box shows changes size (the next step of an import, more rows,
 * a message), the box eases to its new height instead of jumping, and what is
 * under it moves with it. `content` is the box's inner wrapper. Not while the
 * pointer is held in it: a text box being resized follows the pointer.
 */
export function useEaseHeight(box: RefObject<HTMLElement | null>, content: RefObject<HTMLElement | null>, on = true) {
  useLayoutEffect(() => {
    const el = box.current
    const inner = content.current
    if (!on || !el || !inner || typeof ResizeObserver === "undefined" || reducedMotion()) return
    // What grows is shown as the box opens up (a box that scrolls already keeps it inside).
    const clip = getComputedStyle(el).overflowY === "visible"
    let last = -1
    let held = false
    let easing: Animation | null = null
    const settle = () => {
      easing = null
      if (clip) el.style.removeProperty("overflow")
    }
    const press = () => (held = true)
    const release = () => (held = false)
    const ro = new ResizeObserver(() => {
      const from = easing ? el.offsetHeight : last
      easing?.cancel()
      settle()
      const to = el.offsetHeight
      last = to
      if (from < 0 || held || Math.abs(to - from) < 2) return
      if (clip) el.style.overflow = "hidden"
      const mine = el.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: LAYOUT_MS, easing: EASE })
      easing = mine
      mine.finished.then(
        () => easing === mine && settle(),
        () => {},
      )
    })
    ro.observe(inner)
    el.addEventListener("pointerdown", press)
    window.addEventListener("pointerup", release, true)
    window.addEventListener("pointercancel", release, true)
    return () => {
      ro.disconnect()
      easing?.cancel()
      settle()
      el.removeEventListener("pointerdown", press)
      window.removeEventListener("pointerup", release, true)
      window.removeEventListener("pointercancel", release, true)
    }
  }, [box, content, on])
}

/**
 * A part that opens and closes in place (a list under its toggle): its height
 * eases between nothing and its content, and what it shows stays while it
 * closes. CSS: .collapse.
 */
export function Collapse({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  const { mounted, shown } = usePresence(open, LAYOUT_MS)
  if (!mounted) return null
  return (
    <div id={id} className={`collapse ${shown ? "open" : ""}`} inert={!open}>
      <div className="collapse-inner">{children}</div>
    </div>
  )
}

/**
 * A row of cards that scrolls sideways. Trackpads scroll it directly; for a
 * mouse wheel, ‹ › buttons show on hover, as in Apple Music.
 */
export function Shelf({ children }: { children: ReactNode }) {
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ start: true, end: true })
  const update = useCallback(() => {
    const el = ref.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth
    const x = Math.abs(el.scrollLeft) // negative in right-to-left layouts
    const start = x <= 2
    const end = x >= max - 2
    setEdge((e) => (e.start === start && e.end === end ? e : { start, end }))
  }, [])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    el.addEventListener("scroll", update, { passive: true })
    return () => {
      ro.disconnect()
      el.removeEventListener("scroll", update)
    }
  }, [update])
  // The cards change with the data: measured again when their number does
  // (the observer above sees the shelf's own size, not what it holds). Not
  // after every redraw, as reading the widths makes the page lay out there and then.
  const cards = Children.count(children)
  useEffect(update, [update, cards])
  const go = (dir: 1 | -1) => {
    const el = ref.current
    if (!el) return
    const rtl = getComputedStyle(el).direction === "rtl"
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches
    el.scrollBy({ left: dir * (rtl ? -1 : 1) * el.clientWidth, behavior: smooth ? "smooth" : "auto" })
  }
  return (
    <div className="shelf-wrap">
      <div className="shelf" ref={ref}>
        {children}
      </div>
      {!edge.start && (
        <button type="button" className="shelf-nav prev" aria-label={t.previous} onClick={() => go(-1)}>
          <ChevronLeft size={18} />
        </button>
      )}
      {!edge.end && (
        <button type="button" className="shelf-nav next" aria-label={t.next} onClick={() => go(1)}>
          <ChevronRight size={18} />
        </button>
      )}
    </div>
  )
}

/** "Something went wrong." and Try again, where a part of the interface failed. */
export function SomethingWrong({ onRetry }: { onRetry: () => void }) {
  const t = useT()
  return (
    <div className="empty">
      <p>{t.somethingWrong}</p>
      <button className="btn" onClick={onRetry}>
        {t.retry}
      </button>
    </div>
  )
}

/**
 * Keeps a part of the interface that fails while drawing from taking the
 * whole window with it: React removes everything when a render throws, and
 * the window stayed blank until Beatra was restarted. The error goes to the
 * diagnostic log; the part shows "Something went wrong." with Try again.
 */
export class ErrorBoundary extends Component<
  /** `reset`: when it changes (another page was opened), a failed part tries again. */
  { where: string; children: ReactNode; reset?: unknown; fallback?: (retry: () => void) => ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidUpdate(prev: { reset?: unknown }) {
    if (this.state.failed && prev.reset !== this.props.reset) this.setState({ failed: false })
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    devlog.error(`interface (${this.props.where}) failed:`, error, info.componentStack ?? "")
  }

  private retry = () => this.setState({ failed: false })

  render() {
    if (!this.state.failed) return this.props.children
    return this.props.fallback ? this.props.fallback(this.retry) : <SomethingWrong onRetry={this.retry} />
  }
}
