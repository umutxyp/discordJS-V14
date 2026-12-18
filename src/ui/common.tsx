import { useCallback, useEffect, useRef, useState } from "react"
import { Note } from "./icons"
import { imageUrl } from "../lib/format"

/**
 * Remote artwork. While it loads, or when there is none, a quiet tile of the
 * same shape stands in: initials for people, a small glyph for music.
 */
export function Art({ src, className, alt = "", round, name }: { src: string | null | undefined; className?: string; alt?: string; round?: boolean; name?: string | null }) {
  const url = imageUrl(src)
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [url])
  if (!url || failed) {
    const initial = name?.trim().charAt(0).toLocaleUpperCase()
    return (
      <span className={`art-fallback ${round ? "round" : ""} ${className ?? ""}`} aria-hidden="true">
        {initial ? <b>{initial}</b> : <Note />}
      </span>
    )
  }
  const props = { src: url, alt, loading: "lazy" as const, decoding: "async" as const, referrerPolicy: "no-referrer" as const, draggable: false, onError: () => setFailed(true) }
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
 * Horizontal slider for seeking and volume. Shows the drag position while
 * dragging and only commits on release (onCommit), or live (onChange).
 */
export function Slider({
  value,
  max,
  buffered,
  onChange,
  onCommit,
  className,
  label,
}: {
  value: number
  max: number
  buffered?: number
  onChange?: (v: number) => void
  onCommit?: (v: number) => void
  className?: string
  label: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<number | null>(null)

  const at = useCallback(
    (clientX: number) => {
      const rect = ref.current!.getBoundingClientRect()
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
      return ratio * max
    },
    [max],
  )

  const onPointerDown = (e: React.PointerEvent) => {
    if (!max) return
    ;(e.target as Element).setPointerCapture(e.pointerId)
    const v = at(e.clientX)
    setDrag(v)
    onChange?.(v)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (drag == null) return
    const v = at(e.clientX)
    setDrag(v)
    onChange?.(v)
  }
  const onPointerUp = (e: React.PointerEvent) => {
    if (drag == null) return
    const v = at(e.clientX)
    setDrag(null)
    onCommit?.(v)
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = max / 20
    let v: number | null = null
    if (e.key === "ArrowRight" || e.key === "ArrowUp") v = Math.min(max, value + step)
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") v = Math.max(0, value - step)
    if (v != null) {
      e.preventDefault()
      e.stopPropagation()
      onChange?.(v)
      onCommit?.(v)
    }
  }

  const shown = drag ?? value
  const pct = max ? (shown / max) * 100 : 0
  return (
    <div
      ref={ref}
      className={`slider ${drag != null ? "dragging" : ""} ${className ?? ""}`}
      style={{ "--pct": `${pct}%`, "--buf": `${(buffered ?? 0) * 100}%` } as React.CSSProperties}
      role="slider"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(shown)}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={onKeyDown}
    >
      <div className="track">
        <div className="buf" />
        <div className="fill" />
      </div>
      <div className="knob" />
    </div>
  )
}

/** Vertical slider (equalizer bands), centred at zero. */
export function VSlider({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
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
      tabIndex={0}
      onPointerDown={(e) => {
        ;(e.target as Element).setPointerCapture(e.pointerId)
        dragging.current = true
        onChange(at(e.clientY))
      }}
      onPointerMove={(e) => dragging.current && onChange(at(e.clientY))}
      onPointerUp={() => (dragging.current = false)}
      onDoubleClick={() => onChange(0)}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp") onChange(Math.min(max, value + 0.5))
        if (e.key === "ArrowDown") onChange(Math.max(min, value - 0.5))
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
  return <button className={`switch ${on ? "on" : ""}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={o.value === value} className={o.value === value ? "on" : ""} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Data loading with cancellation-on-change and a retry handle. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: unknown; loading: boolean }>({ data: null, error: null, loading: true })
  const [nonce, setNonce] = useState(0)
  useEffect(() => {
    let alive = true
    setState((s) => ({ data: s.data, error: null, loading: true }))
    fn().then(
      (data) => alive && setState({ data, error: null, loading: false }),
      (error) => alive && setState({ data: null, error, loading: false }),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce])
  return { ...state, retry: () => setNonce((n) => n + 1) }
}
