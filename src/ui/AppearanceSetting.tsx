import { useRef, type KeyboardEvent, type ReactNode } from "react"
import { useT } from "../lib/i18n"
import { useStore } from "../lib/store"
import { settingsStore, updateSettings } from "../lib/app"
import { ACCENTS, DEFAULT_ACCENT, THEMES, isAccentPref, isThemePref, type AccentPref, type ThemePref } from "../lib/theme-core"
import { Switch } from "./common"
import { COVER_MOTIONS, isCoverMotion, type CoverMotion } from "./coverMotion"

/**
 * Settings → Appearance: the theme (dark, light, or the computer's), the
 * accent colour (eight presets, or the playing song's cover), compact lists
 * and how the big cover moves in Now Playing. Each change shows at once (src/lib/theme.ts follows the settings);
 * the window's glass and title bar follow from Rust (windows.rs).
 */
export function AppearanceSetting() {
  const t = useT()
  const s = useStore(settingsStore)
  if (!s) return null
  const theme: ThemePref = isThemePref(s.theme) ? s.theme : "dark"
  const accent: AccentPref = isAccentPref(s.accent) ? s.accent : DEFAULT_ACCENT
  const themeNames: Record<ThemePref, string> = { dark: t.themeDark, light: t.themeLight, system: t.themeSystem }
  const accentName = accent === "artwork" ? t.accentFromArtwork : t.accents[accent]
  const motion: CoverMotion = isCoverMotion(s.coverMotion) ? s.coverMotion : "pulse"
  const motionNames: Record<CoverMotion, string> = { still: t.coverMotionStill, pulse: t.coverMotionPulse, glow: t.coverMotionGlow, vinyl: t.coverMotionVinyl }

  return (
    <>
      <div className="setting appearance-row">
        <div className="s-text">
          <div id="appearance-theme-label">{t.theme}</div>
          <div className="s-hint">{t.themeHint}</div>
        </div>
        <RadioGroup
          className="theme-picker"
          labelledBy="appearance-theme-label"
          value={theme}
          options={THEMES.map((id) => ({
            id,
            label: themeNames[id],
            content: (
              <>
                <ThemePreview theme={id} />
                <span className="theme-name">{themeNames[id]}</span>
              </>
            ),
          }))}
          onChange={(v) => void updateSettings({ theme: v })}
        />
      </div>
      <div className="setting appearance-row">
        <div className="s-text">
          <div id="appearance-accent-label">{t.accentColour}</div>
          {/* The chosen colour's name, read out as it changes. */}
          <div className="s-hint" aria-live="polite">
            {accentName} · {accent === "artwork" ? t.accentArtworkHint : t.accentHint}
          </div>
        </div>
        <RadioGroup
          className="accent-picker"
          labelledBy="appearance-accent-label"
          value={accent}
          options={[
            ...ACCENTS.map((a) => ({ id: a.id as AccentPref, label: t.accents[a.id], content: <span className="swatch" style={{ background: a.hex }} /> })),
            { id: "artwork" as const, label: t.accentFromArtwork, content: <span className="swatch artwork" /> },
          ]}
          onChange={(v) => void updateSettings({ accent: v })}
        />
      </div>
      <div className="setting">
        <div className="s-text">
          <div>{t.compactLists}</div>
          <div className="s-hint">{t.compactListsHint}</div>
        </div>
        <Switch label={t.compactLists} on={s.compactLists === true} onChange={(v) => void updateSettings({ compactLists: v })} />
      </div>
      <div className="setting appearance-row">
        <div className="s-text">
          <div id="appearance-motion-label">{t.coverMotion}</div>
          <div className="s-hint">{t.coverMotionHint}</div>
        </div>
        <RadioGroup
          className="segmented motion-picker"
          labelledBy="appearance-motion-label"
          value={motion}
          options={COVER_MOTIONS.map((id) => ({ id, label: motionNames[id], content: motionNames[id] }))}
          onChange={(v) => void updateSettings({ coverMotion: v })}
        />
      </div>
    </>
  )
}

/**
 * Radio buttons as the system draws a picker of choices: one tab stop for the
 * group, the arrow keys move the choice (and the focus) along, Home and End
 * jump to the ends.
 */
function RadioGroup<T extends string>({
  value,
  options,
  onChange,
  labelledBy,
  className,
}: {
  value: T
  options: { id: T; label: string; content: ReactNode }[]
  onChange: (v: T) => void
  labelledBy: string
  className: string
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const at = Math.max(0, options.findIndex((o) => o.id === value))
  const keys = (e: KeyboardEvent) => {
    const rtl = document.documentElement.dir === "rtl"
    const step = { ArrowRight: rtl ? -1 : 1, ArrowDown: 1, ArrowLeft: rtl ? 1 : -1, ArrowUp: -1 }[e.key]
    let next = step === undefined ? -1 : (at + step + options.length) % options.length
    if (e.key === "Home") next = 0
    if (e.key === "End") next = options.length - 1
    if (next < 0) return
    e.preventDefault()
    onChange(options[next].id)
    refs.current[next]?.focus()
  }
  return (
    <div className={className} role="radiogroup" aria-labelledby={labelledBy} onKeyDown={keys}>
      {options.map((o, i) => (
        <button
          key={o.id}
          ref={(el) => {
            refs.current[i] = el
          }}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          aria-label={o.label}
          title={o.label}
          tabIndex={o.id === value ? 0 : -1}
          className={o.id === value ? "on" : ""}
          onClick={() => onChange(o.id)}
        >
          {o.content}
        </button>
      ))}
    </div>
  )
}

/** A thumbnail of the window in that theme: sidebar, page, player bar. "System" is half of each. */
function ThemePreview({ theme }: { theme: ThemePref }) {
  return (
    <span className={`theme-preview ${theme}`} aria-hidden="true">
      <span className="tp-side" />
      <span className="tp-page">
        <i />
        <i />
      </span>
      <span className="tp-bar" />
    </span>
  )
}
