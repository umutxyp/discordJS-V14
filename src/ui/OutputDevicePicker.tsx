import { useCallback, useEffect, useRef, useState } from "react"
import { fill, useT } from "../lib/i18n"
import { ipc, type AudioDevices } from "../lib/ipc"
import { settingsStore, toast } from "../lib/app"
import type { Settings } from "../lib/types"

/**
 * Settings → Audio → Output: where the music comes out. "System default"
 * follows the system as it changes; a chosen device that is unplugged is kept,
 * the default plays meanwhile and the music moves back when it returns
 * (src-tauri/src/audio/output.rs). Switching mid-song carries on from the
 * same spot. The list is read again whenever the window comes back to the
 * front, so a device plugged in meanwhile shows up.
 */
export function OutputDevicePicker() {
  const t = useT()
  const [list, setList] = useState<AudioDevices | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const seq = useRef(0)

  const load = useCallback(() => {
    const mine = ++seq.current
    return ipc.audioDevices().then(
      (l) => {
        if (mine !== seq.current) return
        setList(l)
        setFailed(false)
      },
      () => {
        if (mine === seq.current) setFailed(true)
      },
    )
  }, [])

  useEffect(() => {
    void load()
    const again = () => {
      if (document.visibilityState === "visible") void load()
    }
    window.addEventListener("focus", again)
    document.addEventListener("visibilitychange", again)
    return () => {
      window.removeEventListener("focus", again)
      document.removeEventListener("visibilitychange", again)
    }
  }, [load])

  const choose = async (value: string) => {
    const id = value || null
    if (!list || id === list.selected) return
    const before = list
    setList({ ...list, selected: id, missing: false })
    setBusy(true)
    try {
      const s = await ipc.setOutputDevice(id)
      // Keep the app's copy of the settings in step (it may not list this one yet).
      settingsStore.set((prev) => (prev ? ({ ...prev, outputDevice: s.outputDevice } as Settings) : prev))
    } catch {
      setList(before)
      toast(t.outputDeviceFailed)
    } finally {
      setBusy(false)
      void load()
    }
  }

  const fallback = list?.devices.find((d) => d.default)
  const defaultLabel = fallback ? fill(t.systemDefaultNamed, { name: fallback.name }) : t.systemDefault
  const hint = failed ? t.outputDevicesFailed : list?.missing ? t.outputDeviceMissing : list && !list.devices.length ? t.outputDevicesNone : t.outputDeviceHint

  return (
    <div className="setting output-device">
      <div className="s-text">
        <div id="output-device-label">{t.outputDevice}</div>
        <div className={`s-hint${list?.missing || failed ? " s-warn" : ""}`} aria-live="polite">
          {hint}
        </div>
      </div>
      {failed && !list ? (
        <button type="button" className="btn" onClick={() => void load()}>
          {t.retry}
        </button>
      ) : (
        <select
          className="select"
          aria-labelledby="output-device-label"
          disabled={!list || busy}
          aria-busy={!list || busy}
          value={list?.selected ?? ""}
          onChange={(e) => void choose(e.target.value)}
          // Opening the list reads it again: a device plugged in a moment ago is there.
          onFocus={() => void load()}
        >
          {!list ? (
            <option value="">{t.loading}</option>
          ) : (
            <>
              <option value="">{defaultLabel}</option>
              {list.devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
              {list.missing && list.selected && <option value={list.selected}>{t.outputDeviceDisconnected}</option>}
            </>
          )}
        </select>
      )}
    </div>
  )
}
