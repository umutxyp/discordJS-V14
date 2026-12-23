import { memo, useEffect, useRef, useState } from "react"
import { useStore } from "../../lib/store"
import { useT, type Dict } from "../../lib/i18n"
import { ipc } from "../../lib/ipc"
import { toast } from "../../lib/app"
import { FOCUS_FONTS, FOCUS_THEMES, PHOTOS, focusPicture, focusPrefs, isPhoto, lastAmbient, setFocusPrefs, type FocusBackdrop, type FocusFont, type FocusTheme } from "./prefs"
import { Close, Plus } from "../icons"

/**
 * Focus mode → Customise: the six themes as small pictures of themselves
 * (the photographs' own, the Cover theme in this cover's colours), the
 * listener's own picture under them, and the clock's font, each sample in its
 * font.
 */

export function themeName(t: Dict, theme: FocusBackdrop): string {
  return t.focusThemes[theme]
}

/** Asks Rust for a picture (its own picker); on success it is what shows. */
export async function choosePicture(t: Dict) {
  try {
    const url = await ipc.focusPicturePick(t.focusPictureTitle)
    if (typeof url === "string" && url.startsWith("data:image/jpeg;base64,")) {
      focusPicture.set(url)
      setFocusPrefs({ theme: "picture" })
    }
  } catch {
    toast(t.focusPictureFailed, { kind: "error" })
  }
}

/** The small picture of a theme. */
const Swatch = memo(function Swatch({ theme, art }: { theme: FocusTheme; art: string | null }) {
  const ambient = useStore(lastAmbient)
  if (isPhoto(theme)) return <img className="sw-photo" src={PHOTOS[theme].thumb} alt="" draggable={false} />
  switch (theme) {
    case "ambient":
      return (
        <div className="sw-ambient">
          {ambient && <img src={ambient.base} alt="" draggable={false} />}
          {art && <img className="sw-ambient-art" src={art} alt="" referrerPolicy="no-referrer" draggable={false} />}
        </div>
      )
    case "flip":
      return (
        <div className="sw-flip">
          <b>12</b>
          <b>34</b>
        </div>
      )
    case "minimal":
      return <div className="sw-minimal">12:34</div>
  }
  return null
})

export function Customise({ onClose, art }: { onClose: () => void; art: string | null }) {
  const t = useT()
  const prefs = useStore(focusPrefs)
  const picture = useStore(focusPicture) ?? null
  const box = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)

  // The focus goes into the panel, and a click outside it closes it.
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus({ preventScroll: true })
    const away = (e: PointerEvent) => {
      const target = e.target as Element | null
      if (box.current?.contains(target) || target?.closest(".focus-custom-btn")) return
      onClose()
    }
    window.addEventListener("pointerdown", away, true)
    return () => window.removeEventListener("pointerdown", away, true)
  }, [onClose])

  const pick = async () => {
    setBusy(true)
    await choosePicture(t)
    setBusy(false)
  }
  const fontNames: Record<FocusFont, string> = t.focusFonts
  const onPicture = prefs.theme === "picture" && !!picture

  return (
    <div ref={box} className="focus-custom" role="dialog" aria-label={t.focusCustomise}>
      <div className="fc-head">
        <h2>{t.focusCustomise}</h2>
        <button type="button" className="fc-close" aria-label={t.close} title={t.close} onClick={onClose}>
          <Close size={15} />
        </button>
      </div>
      <section aria-label={t.focusTheme}>
        <h3>
          {t.focusTheme}
          <span className="fc-hint">{t.focusThemeHint}</span>
        </h3>
        <div className="fc-themes" role="radiogroup" aria-label={t.focusTheme}>
          {FOCUS_THEMES.map((theme) => (
            <button key={theme} type="button" role="radio" aria-checked={prefs.theme === theme} className={`fc-theme ${prefs.theme === theme ? "on" : ""}`} onClick={() => setFocusPrefs({ theme })}>
              <span className="fc-swatch">
                <Swatch theme={theme} art={art} />
              </span>
              <span className="fc-name">{themeName(t, theme)}</span>
            </button>
          ))}
        </div>
        <div className={`fc-picture ${onPicture ? "on" : ""}`}>
          <button
            type="button"
            className="fc-picture-main"
            role={picture ? "radio" : undefined}
            aria-checked={picture ? onPicture : undefined}
            disabled={busy}
            onClick={() => (picture ? setFocusPrefs({ theme: "picture" }) : void pick())}
          >
            <span className="fc-picture-thumb">{picture ? <img src={picture} alt="" draggable={false} /> : <Plus size={16} />}</span>
            <span className="fc-picture-text">
              <span className="fc-picture-name">{t.focusThemes.picture}</span>
              {!picture && <span className="fc-picture-sub">{t.focusPictureChoose}</span>}
            </span>
          </button>
          {picture && (
            <div className="fc-picture-actions">
              <button type="button" className="fc-link" onClick={() => void pick()} disabled={busy}>
                {t.focusPictureChange}
              </button>
              <button
                type="button"
                className="fc-link"
                onClick={() => {
                  void ipc.focusPictureRemove().catch(() => {})
                  focusPicture.set(null)
                  if (focusPrefs.get().theme === "picture") setFocusPrefs({ theme: "ambient" })
                }}
              >
                {t.focusPictureRemove}
              </button>
            </div>
          )}
        </div>
      </section>
      <section aria-label={t.focusClockFont}>
        <h3>{t.focusClockFont}</h3>
        <div className="fc-fonts" role="radiogroup" aria-label={t.focusClockFont}>
          {FOCUS_FONTS.map((font) => (
            <button key={font} type="button" role="radio" aria-checked={prefs.font === font} className={`fc-font ${prefs.font === font ? "on" : ""}`} onClick={() => setFocusPrefs({ font })}>
              <span className={`fc-sample font-${font}`}>12:34</span>
              <span className="fc-name">{fontNames[font]}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
