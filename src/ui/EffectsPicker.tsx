import { useId, useRef } from "react"
import { useStore } from "../lib/store"
import { formatPercent, useT } from "../lib/i18n"
import { settingsStore, updateSettings } from "../lib/app"
import { planStore, showPremium } from "../lib/plan"
import { radioStep } from "../lib/select-core"
import { FX_DEFAULT_AMOUNT, FX_MODES, isFxMode, type FxMode } from "../player/dsp-fx"
import { Fx8d, FxDoor, FxHall, FxKaraoke, FxOff, FxRadio, FxWide, Lock } from "./icons"
import "../styles/effects.css"

const ICONS: Record<FxMode, (p: { size?: number }) => React.ReactNode> = {
  off: FxOff,
  "8d": Fx8d,
  hall: FxHall,
  wide: FxWide,
  karaoke: FxKaraoke,
  lofi: FxRadio,
  nextroom: FxDoor,
}

/**
 * The sound effects (8D audio, concert hall…): a tile for each and Off, and
 * how strong the chosen one is. The player bar's quick panel (`compact`) and
 * Settings → Audio show the same picker; it changes only the settings
 * (fxMode, fxAmount), and player.ts hands them to the engine.
 *
 * Without effects in the plan the tiles stay visible, each with a lock:
 * choosing one changes nothing and points at the note (and Premium). A choice
 * saved before then is not playing (player.ts plays "off"), so Off shows as
 * the chosen one and the saved tile only carries a faint ring.
 */
export function EffectsPicker({ compact, onPremium }: { compact?: boolean; onPremium?: () => void }) {
  const t = useT()
  const saved = useStore(settingsStore, (s): FxMode => (isFxMode(s?.fxMode) ? s.fxMode : "off"))
  const amount = useStore(settingsStore, (s) => (typeof s?.fxAmount === "number" ? s.fxAmount : FX_DEFAULT_AMOUNT))
  const allowed = useStore(planStore, (p) => p.limits.effects)
  const offer = useStore(planStore, (p) => showPremium(p))
  const playing: FxMode = allowed ? saved : "off"
  const id = useId()
  const group = useRef<HTMLDivElement>(null)
  const note = useRef<HTMLDivElement>(null)

  const locked = (m: FxMode) => !allowed && m !== "off"
  const choose = (m: FxMode) => {
    if (locked(m)) {
      nudge()
      return
    }
    if (settingsStore.get()?.fxMode === m) return
    void updateSettings({ fxMode: m })
  }
  // A locked tile chosen: the note says why (a small shake; a glow only, with reduced motion).
  const nudge = () => {
    const el = note.current
    if (!el || typeof el.animate !== "function") return
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    el.animate(
      still
        ? [{ boxShadow: "inset 0 0 0 1px rgba(245, 196, 81, 0.9)" }, { boxShadow: "inset 0 0 0 0.5px rgba(245, 196, 81, 0.25)" }]
        : [{ transform: "translateX(0)" }, { transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "translateX(-2px)" }, { transform: "translateX(0)" }],
      { duration: still ? 600 : 320, easing: "ease-out" },
    )
  }

  // One choice (WAI-ARIA radio group): the arrows move it, Tab leaves. Over a
  // locked tile the focus moves on without choosing it.
  const onKey = (e: React.KeyboardEvent) => {
    const tiles = [...(group.current?.querySelectorAll<HTMLButtonElement>("[role=radio]") ?? [])]
    const at = tiles.indexOf(document.activeElement as HTMLButtonElement)
    const next = radioStep(e.key, at, tiles.length, getComputedStyle(e.currentTarget).direction === "rtl")
    if (next == null) return
    e.preventDefault()
    tiles[next].focus()
    const m = tiles[next].dataset.mode
    if (isFxMode(m) && !locked(m)) choose(m)
  }

  const setAmount = (v: number) => {
    if (!Number.isFinite(v)) return
    const n = Math.max(0, Math.min(100, Math.round(v)))
    if (n === settingsStore.get()?.fxAmount) return
    // Saved once the slider rests; the sound follows at once (as the equalizer's bands).
    void updateSettings({ fxAmount: n }, { debounce: 300 })
  }

  return (
    <div className={`fx-picker ${compact ? "compact" : ""}`}>
      <div className="fx-tiles" role="radiogroup" aria-label={t.effects} ref={group} onKeyDown={onKey}>
        {FX_MODES.map((m) => {
          const Icon = ICONS[m]
          const checked = m === playing
          const lock = locked(m)
          const name = t.fxModes[m]
          const hint = t.fxHints[m]
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-disabled={lock || undefined}
              aria-labelledby={`${id}-${m}-n`}
              aria-describedby={`${id}-${m}-d${lock ? ` ${id}-note` : ""}`}
              tabIndex={checked ? 0 : -1}
              className={`fx-tile ${checked ? "on" : ""} ${lock ? "locked" : ""} ${lock && m === saved ? "saved" : ""}`}
              data-mode={m}
              title={compact ? hint : undefined}
              onClick={() => choose(m)}
            >
              <span className="fx-ico" aria-hidden="true">
                <Icon size={compact ? 17 : 19} />
                {lock && (
                  <span className="fx-lock">
                    <Lock size={10} strokeWidth={2.25} />
                  </span>
                )}
              </span>
              <span className="fx-txt">
                <span className="fx-name" id={`${id}-${m}-n`}>
                  {name}
                </span>
                <span className="fx-desc" id={`${id}-${m}-d`}>
                  {hint}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      {playing !== "off" && (
        <div className="fx-amount">
          <label htmlFor={`${id}-amount`}>{t.fxIntensity}</label>
          <input
            id={`${id}-amount`}
            className="range"
            type="range"
            min={0}
            max={100}
            step={1}
            value={amount}
            aria-valuetext={formatPercent(amount)}
            style={{ "--pct": `${amount}%` } as React.CSSProperties}
            onChange={(e) => setAmount(Number(e.target.value))}
          />
          <span className="fx-amount-value" aria-hidden="true">
            {formatPercent(amount)}
          </span>
        </div>
      )}
      {!allowed && (
        <div className="fx-note" ref={note}>
          <Lock size={12} />
          <span id={`${id}-note`}>{t.fxPremium}</span>
          {offer && onPremium && (
            <button type="button" className="premium-lock" onClick={onPremium}>
              {t.premiumBadge}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
