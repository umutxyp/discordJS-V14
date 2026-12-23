import { Fragment } from "react"
import { createStore, useStore } from "../lib/store"
import { useT, type Dict } from "../lib/i18n"
import { detectPlatform } from "../lib/platform"
import { Dialog } from "./Dialog"

/**
 * The keyboard shortcuts sheet: ⌘/ (Ctrl+/ on Windows and Linux) or ? from
 * anywhere, and from Settings. What it lists is what App.tsx's useShortcuts
 * does: the two are kept in step.
 */

export const shortcutsStore = createStore(false)
export const openShortcuts = () => shortcutsStore.set(true)
export const toggleShortcuts = () => shortcutsStore.set((open) => !open)

const mac = () => detectPlatform() === "macos"

/** The key that goes with the others: ⌘ on a Mac, Ctrl elsewhere. */
export function modKey() {
  return mac() ? "⌘" : "Ctrl"
}

/** How "open the shortcuts" is written on this system, for hints. */
export function shortcutsKeys() {
  return mac() ? "⌘/" : "Ctrl+/"
}

/** A shortcut: its keys (pressed together), and other keys that do the same. */
type Combo = string[]
interface Item {
  label: string
  combos: Combo[]
}

function groups(t: Dict): { title: string; items: Item[] }[] {
  const s = t.shortcut
  const m = modKey()
  const alt = mac() ? "⌥" : "Alt"
  return [
    {
      title: s.playback,
      items: [
        { label: s.playPause, combos: [[s.keySpace]] },
        { label: s.next, combos: [[m, "→"]] },
        { label: s.previous, combos: [[m, "←"]] },
        { label: s.seekForward, combos: [["→"]] },
        { label: s.seekBack, combos: [["←"]] },
        { label: s.volumeUp, combos: [[m, "↑"]] },
        { label: s.volumeDown, combos: [[m, "↓"]] },
        { label: s.mute, combos: [["M"]] },
        { label: s.shuffle, combos: [["S"]] },
        { label: s.repeat, combos: [["R"]] },
        { label: s.like, combos: [["L"]] },
      ],
    },
    {
      title: s.navigation,
      items: [
        { label: s.search, combos: [[m, "F"], [m, "K"]] },
        { label: s.back, combos: [[m, "["], [alt, "←"]] },
        { label: s.forward, combos: [[m, "]"], [alt, "→"]] },
        { label: s.settings, combos: [[m, ","]] },
      ],
    },
    {
      title: s.view,
      items: [
        { label: s.queue, combos: [["Q"]] },
        { label: s.lyrics, combos: [["J"]] },
        { label: s.focusMode, combos: [["F"]] },
        { label: s.shortcuts, combos: [[m, "/"], ["?"]] },
        { label: s.close, combos: [[s.keyEsc]] },
      ],
    },
  ]
}

export function ShortcutsSheet() {
  const t = useT()
  const open = useStore(shortcutsStore)
  const close = () => shortcutsStore.set(false)
  return (
    <Dialog open={open} title={t.keyboardShortcuts} onClose={close} className="shortcuts-sheet">
      <div className="shortcut-groups">
        {groups(t).map((g) => (
          <section key={g.title} className="shortcut-group" aria-label={g.title}>
            <h3>{g.title}</h3>
            <dl>
              {g.items.map((item) => (
                <div key={item.label} className="shortcut-row">
                  <dt>{item.label}</dt>
                  <dd>
                    {item.combos.map((combo, i) => (
                      <Fragment key={i}>
                        {i > 0 && <span className="kbd-or">/</span>}
                        <span className="kbd-combo">
                          {combo.map((k) => (
                            <kbd key={k}>{k}</kbd>
                          ))}
                        </span>
                      </Fragment>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className="s-hint shortcuts-note">{t.shortcutsNote}</p>
      <div className="dialog-actions">
        <button type="button" className="btn primary" onClick={close}>
          {t.done}
        </button>
      </div>
    </Dialog>
  )
}
