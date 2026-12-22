import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react"
import { createPortal } from "react-dom"
import { placeMenu, type MenuPlace } from "../lib/menu-core"
import { fold } from "../lib/collection-core"
import { SELECT_MAX_H, TYPEAHEAD_MS, enabledFrom, moveIndex, typeAhead } from "../lib/select-core"
import { useExit } from "./common"
import { POP_EXIT_MS } from "./motion"
import { Check, ChevronDown } from "./icons"

export interface SelectOption<T extends string = string> {
  value: T
  label: string
  disabled?: boolean
}

interface Anchor {
  left: number
  right: number
  top: number
  bottom: number
  width: number
}

/**
 * A drop-down list of choices, drawn as the app's own menus are (frosted
 * glass, a tick on the chosen one) instead of each system's own control. The
 * button shows the choice; the list opens under it, or above it when it does
 * not fit (placeMenu), scrolling inside when long. Keys as a system pop-up
 * button (WAI-ARIA select-only combobox, lib/select-core.ts): the focus stays
 * on the button and the highlighted choice is its active descendant. A click
 * outside, Escape, Tab, the wheel outside it, resizing or leaving the window
 * closes it.
 */
export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  labelledBy,
  disabled = false,
  busy = false,
  className,
  onOpen,
}: {
  value: T
  options: readonly SelectOption<T>[]
  onChange: (value: T) => void
  /** Its name for screen readers, when no visible label names it (`labelledBy`). */
  label?: string
  /** The id of the visible text that names it. */
  labelledBy?: string
  disabled?: boolean
  /** Working on the last choice: it can't be opened meanwhile, but keeps the focus. */
  busy?: boolean
  className?: string
  /** Called as it opens (to read the choices again, say). */
  onOpen?: () => void
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  // Once closed, the list fades out where it was.
  const { value: drawn, leaving } = useExit(open, POP_EXIT_MS)
  const [active, setActive] = useState(-1)
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const [pos, setPos] = useState<MenuPlace & { rtl: boolean }>({ x: 0, y: 0, up: false, rtl: false })
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const items = useRef<(HTMLDivElement | null)[]>([])
  const typed = useRef({ text: "", at: 0 })
  const off = disabled || busy

  const chosen = options.findIndex((o) => o.value === value)
  const flags = options.map((o) => !!o.disabled)
  const optionId = (i: number) => `${id}-o${i}`
  // What the list looks like, for measuring it again when it changes while open.
  const shape = options.map((o) => o.label).join("\n")

  const show = (at: number) => {
    const b = button.current
    if (!b || off) return
    const r = b.getBoundingClientRect()
    setAnchor({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width })
    setActive(at >= 0 ? at : enabledFrom(flags, 0, 1))
    setOpen(true)
    onOpen?.()
  }
  const pick = (i: number) => {
    const o = options[i]
    if (!o || o.disabled) return
    setOpen(false)
    if (o.value !== value) onChange(o.value)
  }

  // Taken away, or busy, while open: it closes.
  useEffect(() => {
    if (off) setOpen(false)
  }, [off])

  // Only while open: a click outside, the wheel outside it (the page would
  // scroll away from under it), resizing or leaving the window closes it.
  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      const target = e.target as Node
      if ((e.type === "pointerdown" || e.type === "wheel") && list.current?.contains(target)) return
      // The button's own click closes it (closed here, that click would open it again).
      if (e.type === "pointerdown" && button.current?.contains(target)) return
      setOpen(false)
    }
    window.addEventListener("pointerdown", close, true)
    window.addEventListener("wheel", close, { capture: true, passive: true })
    window.addEventListener("blur", close)
    window.addEventListener("resize", close)
    return () => {
      window.removeEventListener("pointerdown", close, true)
      window.removeEventListener("wheel", close, { capture: true })
      window.removeEventListener("blur", close)
      window.removeEventListener("resize", close)
    }
  }, [open])

  // Under the button, at least as wide as it, above it when it does not fit
  // below. Lined up with the button's end edge: the drop-downs sit at the end
  // of a settings row, so a wider list grows back over the row, not past the
  // card (its left edge in a right-to-left language).
  useLayoutEffect(() => {
    const el = list.current
    if (!open || !anchor || !el) return
    // offsetWidth: its size without the opening animation's scale.
    const w = el.offsetWidth
    const h = Math.min(SELECT_MAX_H, Math.max(el.offsetHeight, el.scrollHeight))
    const rtl = getComputedStyle(el).direction === "rtl"
    const x = rtl ? anchor.left : anchor.right - w
    setPos({ ...placeMenu(x, anchor.bottom + 4, anchor.top - 4, w, h, window.innerWidth, window.innerHeight), rtl })
  }, [open, anchor, shape])

  // Opened: the chosen one in the middle of the list.
  useLayoutEffect(() => {
    const el = list.current
    const item = items.current[chosen]
    if (!open || !el || !item) return
    el.scrollTop = item.offsetTop - (el.clientHeight - item.offsetHeight) / 2
  }, [open, pos])
  // The highlighted one kept in sight as the keys move it (not as the pointer
  // does: the list would slide under it).
  const byKeys = useRef(false)
  useEffect(() => {
    if (open && byKeys.current) items.current[active]?.scrollIntoView({ block: "nearest" })
    byKeys.current = false
  }, [open, active])
  const moveTo = (i: number) => {
    byKeys.current = true
    setActive(i)
  }

  const search = (key: string, from: number) => {
    const now = Date.now()
    const t = typed.current
    t.text = now - t.at > TYPEAHEAD_MS ? key : t.text + key
    t.at = now
    return typeAhead(
      options.map((o) => o.label),
      flags,
      t.text,
      from,
      fold,
    )
  }
  const printable = (e: KeyboardEvent) => e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const key = e.key
    if (!open) {
      if (key === "ArrowDown" || key === "ArrowUp" || key === "Enter" || key === " " || key === "Home" || key === "End") {
        e.preventDefault()
        show(key === "Home" ? enabledFrom(flags, 0, 1) : key === "End" ? enabledFrom(flags, flags.length - 1, -1) : chosen)
      } else if (printable(e)) {
        e.preventDefault()
        show(search(key, chosen))
      }
      return
    }
    if (key === "Escape") {
      // Closes only the list: a dialog or Now Playing under it stays.
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      return
    }
    if (key === "Tab") {
      setOpen(false)
      return
    }
    // Space while typing a word is part of it.
    const typing = Date.now() - typed.current.at <= TYPEAHEAD_MS && typed.current.text !== ""
    if (key === "Enter" || (key === " " && !typing) || (e.altKey && key === "ArrowUp")) {
      e.preventDefault()
      pick(active)
      return
    }
    const next = moveIndex(key, active, flags)
    if (next != null) {
      e.preventDefault()
      moveTo(next)
    } else if (printable(e)) {
      e.preventDefault()
      const at = search(key, active)
      if (at >= 0) moveTo(at)
    }
  }

  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    // A click made by the keyboard (Enter, Space) was answered as a key.
    if (e.detail === 0) return
    // WebKit does not focus a button that is clicked: the keys need it.
    button.current?.focus({ preventScroll: true })
    if (open) setOpen(false)
    else show(chosen)
  }

  const current = options[chosen]
  return (
    <>
      <button
        ref={button}
        type="button"
        className={className ? `select ${className}` : "select"}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={drawn ? `${id}-list` : undefined}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        aria-busy={busy || undefined}
        // Busy, it keeps the focus (a disabled button would drop it) but doesn't open.
        disabled={disabled}
        title={current?.label}
        onKeyDown={onKeyDown}
        // Space would click the button again as it comes up.
        onKeyUp={(e) => e.key === " " && e.preventDefault()}
        onClick={onClick}
        onBlur={() => setOpen(false)}
      >
        <span className="select-value">{current?.label ?? ""}</span>
        <ChevronDown size={14} className="select-chevron" />
      </button>
      {drawn &&
        createPortal(
          <div
            ref={list}
            id={`${id}-list`}
            className={`menu select-menu ${pos.up ? "up" : ""} ${leaving ? "leaving" : ""}`}
            role="listbox"
            aria-label={labelledBy ? undefined : label}
            aria-labelledby={labelledBy}
            tabIndex={-1}
            style={{
              left: pos.x,
              top: pos.y,
              minWidth: anchor?.width,
              maxHeight: pos.maxHeight ?? SELECT_MAX_H,
              transformOrigin: `${pos.up ? "bottom" : "top"} ${pos.rtl ? "left" : "right"}`,
            }}
            // The focus stays on the button (clicking a choice doesn't take it away).
            onMouseDown={(e) => e.preventDefault()}
            inert={leaving}
          >
            {options.map((o, i) => (
              <div
                key={o.value}
                ref={(el) => {
                  items.current[i] = el
                }}
                id={optionId(i)}
                role="option"
                aria-selected={i === chosen}
                aria-disabled={o.disabled || undefined}
                className={i === active ? "active" : undefined}
                onPointerMove={() => !o.disabled && i !== active && setActive(i)}
                onClick={() => pick(i)}
              >
                <span className="menu-check">{i === chosen && <Check size={14} />}</span>
                <span className="select-label">{o.label}</span>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
