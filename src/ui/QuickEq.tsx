import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useStore } from "../lib/store"
import { useT } from "../lib/i18n"
import { openSettingsAt, settingsStore, updateSettings } from "../lib/app"
import { planStore } from "../lib/plan"
import { placeMenu, type MenuPlace } from "../lib/menu-core"
import { EQ_FREQUENCIES, EQ_MAX_DB, EQ_PRESETS, eqBandLabel, eqFlat, eqPresetShown, eqWithBand } from "../player/dsp"
import { menuStyle } from "./menu"
import { Switch, VSlider, useExit } from "./common"
import { POP_EXIT_MS } from "./motion"
import { Sliders } from "./icons"

/**
 * The player bar's quick equalizer: a button, and above it a small panel with
 * the switch, the presets and the ten bands, so the sound can be changed
 * without going to Settings. It changes the very same settings as Settings →
 * Audio (updateSettings), nothing of its own.
 *
 * Kept apart from the bar: the button reads one yes/no from the settings, and
 * the panel reads the equalizer's values only while it is open, so neither
 * redraws the bar.
 */
export function QuickEq() {
  const t = useT()
  // Lit while the equalizer changes the sound (on, and not flat).
  const shaping = useStore(settingsStore, (s) => !!s?.eqEnabled && !eqFlat(s.eqBands))
  const ready = useStore(settingsStore, (s) => s != null)
  const [open, setOpen] = useState(false)
  // Once closed, the panel fades out where it was.
  const { value: drawn, leaving } = useExit(open, POP_EXIT_MS)
  const button = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<MenuPlace>({ x: 0, y: 0, up: true })

  useEffect(() => {
    if (!open) return
    pop.current?.querySelector<HTMLElement>("[role=switch]")?.focus({ preventScroll: true })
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

  // Above the whole player bar, at the button's end (its start in a
  // right-to-left language), kept inside the window; in a short window as tall
  // as fits, scrolling (placeMenu). Placed again when its height changes (the
  // Custom preset appearing, the Premium note).
  useLayoutEffect(() => {
    const el = pop.current
    if (!open || !el || !button.current) return
    const place = () => {
      const b = button.current?.getBoundingClientRect()
      if (!b) return
      const m = el.getBoundingClientRect()
      const h = Math.max(m.height, el.scrollHeight)
      const top = button.current?.closest(".player-bar")?.getBoundingClientRect().top ?? b.top
      const rtl = document.documentElement.dir === "rtl"
      const next = placeMenu(rtl ? b.left : b.right - m.width, b.bottom + 8, top - 6, m.width, h, window.innerWidth, window.innerHeight)
      setPos((p) => (p.x === next.x && p.y === next.y && p.up === next.up && p.maxHeight === next.maxHeight ? p : next))
    }
    place()
    if (typeof ResizeObserver === "undefined") return
    const watch = new ResizeObserver(place)
    watch.observe(el)
    return () => watch.disconnect()
  }, [open])

  const rtl = typeof document !== "undefined" && document.documentElement.dir === "rtl"
  return (
    <>
      <button
        ref={button}
        className={`icon-btn quick-eq-btn ${open ? "on" : ""} ${shaping ? "shaping" : ""}`}
        aria-label={t.equalizer}
        title={t.equalizer}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={!ready}
        onClick={() => setOpen((o) => !o)}
      >
        <Sliders size={17} />
      </button>
      {/* On the page itself: the player bar's blur would hold (and clip) a fixed pop-up. */}
      {drawn &&
        createPortal(
          <div
            ref={pop}
            className={`quick-eq ${leaving ? "leaving" : ""}`}
            role="dialog"
            aria-label={t.equalizer}
            style={{ ...menuStyle(pos), transformOrigin: rtl ? "bottom left" : "bottom right" }}
            inert={leaving}
            onBlur={(e) => {
              // Tabbing out of it closes it (a click outside does too, above).
              const to = e.relatedTarget as Node | null
              if (to && !pop.current?.contains(to) && !button.current?.contains(to)) setOpen(false)
            }}
          >
            <QuickEqPanel
              onSettings={() => {
                setOpen(false)
                openSettingsAt("equalizer")
              }}
            />
          </div>,
          document.body,
        )}
    </>
  )
}

/** What the panel shows: drawn only while it is open. */
function QuickEqPanel({ onSettings }: { onSettings: () => void }) {
  const t = useT()
  const enabled = useStore(settingsStore, (s) => !!s?.eqEnabled)
  const preset = useStore(settingsStore, (s) => s?.eqPreset ?? "flat")
  const bands = useStore(settingsStore, (s) => s?.eqBands ?? EQ_PRESETS.flat)
  const customEq = useStore(planStore, (p) => p.limits.customEq)
  const chosen = eqPresetShown(preset)
  const flat = eqFlat(bands)
  const group = useRef<HTMLDivElement>(null)
  // The presets, and Custom while the bands are set by hand (it cannot be chosen: it is what they are).
  const presets = [...Object.keys(EQ_PRESETS), ...(chosen === "custom" ? ["custom"] : [])]

  // Choosing a preset or moving a band while it is off is asking for it: it comes on.
  const on = () => (settingsStore.get()?.eqEnabled ? {} : { eqEnabled: true })
  const choose = (key: string) => {
    const curve = Object.prototype.hasOwnProperty.call(EQ_PRESETS, key) ? EQ_PRESETS[key] : null
    if (!curve) return
    const s = settingsStore.get()
    if (s && s.eqEnabled && s.eqPreset === key && s.eqBands.every((v, i) => v === curve[i])) return
    void updateSettings({ eqPreset: key, eqBands: curve.slice(), ...on() })
  }
  const setBand = (i: number, v: number) => {
    // From the store, not this render: a drag moves faster than renders.
    const s = settingsStore.get()
    if (!s) return
    const next = eqWithBand(s.eqBands, i, v)
    if (next[i] === s.eqBands[i] && s.eqEnabled) return
    // Saved once the knob rests; the sound follows at once (as in Settings).
    void updateSettings({ eqBands: next, eqPreset: "custom", ...on() }, { debounce: 300 })
  }

  // The presets are one choice (WAI-ARIA radio group): the arrows move it, Tab leaves.
  const onGroupKey = (e: React.KeyboardEvent) => {
    const rtl = document.documentElement.dir === "rtl"
    const forward = e.key === "ArrowDown" || e.key === (rtl ? "ArrowLeft" : "ArrowRight")
    const back = e.key === "ArrowUp" || e.key === (rtl ? "ArrowRight" : "ArrowLeft")
    if (!forward && !back && e.key !== "Home" && e.key !== "End") return
    e.preventDefault()
    const chips = [...(group.current?.querySelectorAll<HTMLButtonElement>("[role=radio]:not(:disabled)") ?? [])]
    if (!chips.length) return
    const at = chips.indexOf(document.activeElement as HTMLButtonElement)
    const n = chips.length
    const to = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : forward ? (at + 1) % n : (at - 1 + n) % n
    chips[to].focus()
    choose(chips[to].dataset.preset ?? "")
  }

  return (
    <>
      <div className="qeq-head">
        <span className="qeq-title">{t.equalizer}</span>
        <Switch label={t.equalizer} on={enabled} onChange={(v) => void updateSettings({ eqEnabled: v })} />
      </div>
      <div className={`qeq-body ${enabled ? "" : "off"}`}>
        <div className="qeq-presets" role="radiogroup" aria-label={t.preset} ref={group} onKeyDown={onGroupKey}>
          {presets.map((key) => {
            const checked = key === chosen
            return (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={checked}
                tabIndex={checked ? 0 : -1}
                className={`qeq-chip ${checked ? "on" : ""}`}
                data-preset={key}
                onClick={() => choose(key)}
              >
                {t.presets[key as keyof typeof t.presets]}
              </button>
            )
          })}
        </div>
        <div className={`qeq-bands ${customEq ? "" : "locked"}`} aria-disabled={!customEq || undefined}>
          {EQ_FREQUENCIES.map((f, i) => {
            const v = bands[i] ?? 0
            return (
              <div className="qeq-band" key={f}>
                <span className="qeq-db" aria-hidden="true">
                  {v > 0 ? "+" : ""}
                  {v}
                </span>
                <VSlider label={`${f} Hz`} value={v} min={-EQ_MAX_DB} max={EQ_MAX_DB} disabled={!customEq} onChange={(nv) => setBand(i, nv)} />
                <span className="qeq-hz" aria-hidden="true">
                  {eqBandLabel(f)}
                </span>
              </div>
            )
          })}
        </div>
        {!customEq && <p className="qeq-note">{t.customEqPremium}</p>}
      </div>
      <div className="qeq-foot">
        <button type="button" className="btn qeq-reset" disabled={flat && preset === "flat"} onClick={() => void updateSettings({ eqPreset: "flat", eqBands: EQ_PRESETS.flat.slice() })}>
          {t.eqReset}
        </button>
        <button type="button" className="link-btn qeq-more" onClick={onSettings}>
          {t.eqMoreInSettings}
        </button>
      </div>
    </>
  )
}
