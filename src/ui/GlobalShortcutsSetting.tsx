import { useEffect, useState } from "react"
import { useT } from "../lib/i18n"
import { ipc, type ShortcutsStatus } from "../lib/ipc"
import { settingsStore, toast } from "../lib/app"
import type { Settings } from "../lib/types"
import { Switch } from "./common"

/**
 * Settings → General → Global shortcuts: a fixed set of system-wide keys for
 * the player, off by default (src-tauri/src/shortcuts.rs). Keys another app
 * (or the system) already has are marked; turning the option off and on
 * again, or Try again, asks for them once more.
 */
export function GlobalShortcutsSetting() {
  const t = useT()
  const [status, setStatus] = useState<ShortcutsStatus | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    ipc.globalShortcuts().then(
      (s) => live && setStatus(s),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [])

  const set = async (on: boolean) => {
    setBusy(true)
    try {
      const s = await ipc.setGlobalShortcuts(on)
      setStatus(s)
      setFailed(false)
      // Keep the app's copy of the settings in step (it may not list this one yet).
      settingsStore.set((prev) => (prev ? ({ ...prev, globalShortcuts: s.enabled } as Settings) : prev))
    } catch {
      toast(t.somethingWrong)
    } finally {
      setBusy(false)
    }
  }

  if (failed && !status) return null
  const on = !!status?.enabled
  const supported = status?.supported !== false
  const taken = on ? (status?.keys.filter((k) => !k.registered) ?? []) : []
  const names: Record<ShortcutsStatus["keys"][number]["action"], string> = {
    toggle: t.playPause,
    next: t.next,
    previous: t.previous,
    like: t.like,
    show: t.shortcutShowHide,
  }

  return (
    <div className="setting global-shortcuts">
      <div className="s-text">
        <div>{t.globalShortcuts}</div>
        <div className="s-hint">{supported ? t.globalShortcutsHint : t.globalShortcutsWayland}</div>
        {status && supported && (
          <ul className={`shortcut-list${on ? "" : " off"}`} aria-label={t.globalShortcuts}>
            {status.keys.map((k) => (
              <li key={k.action} className={on && !k.registered ? "taken" : undefined}>
                <span className="shortcut-name">{names[k.action]}</span>
                <kbd dir="ltr">{k.keys}</kbd>
                {on && !k.registered && <span className="shortcut-taken">{t.shortcutTaken}</span>}
              </li>
            ))}
          </ul>
        )}
        {taken.length > 0 && (
          <div className="s-hint s-warn" aria-live="polite">
            {t.shortcutsTakenHint}{" "}
            <button type="button" className="link-btn" disabled={busy} onClick={() => void set(true)}>
              {t.retry}
            </button>
          </div>
        )}
      </div>
      {supported && <Switch label={t.globalShortcuts} on={on} onChange={(v) => !busy && status && void set(v)} />}
    </div>
  )
}
