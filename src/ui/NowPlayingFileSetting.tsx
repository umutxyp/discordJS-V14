import { useEffect, useState } from "react"
import { useT } from "../lib/i18n"
import { integrationsIpc } from "../lib/ipc"
import { settingsStore, toast, updateSettings } from "../lib/app"
import { useStore } from "../lib/store"
import { Switch } from "./common"

/** As src-tauri/src/nowplaying_file.rs checks it: one line, at most 200 characters. */
const FORMAT_MAX = 200
const DEFAULT_FORMAT = "{artist} - {title}"
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/

export function formatValid(format: string): boolean {
  return [...format].length <= FORMAT_MAX && !CONTROL.test(format)
}

/**
 * Settings → Integrations → Now playing file: the song playing, written by
 * Rust to now-playing.txt, now-playing.json and cover.jpg in a folder chosen
 * with the system's folder picker, for streaming apps such as OBS.
 */
export function NowPlayingFileSetting() {
  const t = useT()
  const s = useStore(settingsStore)
  const [folderExists, setFolderExists] = useState(true)
  const [format, setFormat] = useState(s?.nowPlayingFormat ?? DEFAULT_FORMAT)
  const [busy, setBusy] = useState(false)
  const dir = s?.nowPlayingDir ?? null
  const on = !!s?.nowPlayingFileEnabled

  // The saved template, when it changes elsewhere (or is cleaned up by Rust).
  const saved = s?.nowPlayingFormat ?? DEFAULT_FORMAT
  useEffect(() => setFormat(saved), [saved])

  // The folder may have been moved or deleted since it was chosen.
  useEffect(() => {
    if (!dir) return
    let live = true
    const check = () => void integrationsIpc.nowPlayingFileStatus().then((r) => live && setFolderExists(r?.folderExists !== false), () => {})
    check()
    window.addEventListener("focus", check)
    return () => {
      live = false
      window.removeEventListener("focus", check)
    }
  }, [dir])

  if (!s) return null

  const pick = async (): Promise<boolean> => {
    setBusy(true)
    try {
      const next = await integrationsIpc.nowPlayingFilePickFolder(t.nowPlayingPickTitle)
      if (!next) return false
      settingsStore.set((prev) => (prev ? { ...prev, nowPlayingDir: next.nowPlayingDir } : prev))
      setFolderExists(true)
      return true
    } catch {
      toast(t.somethingWrong, { kind: "error" })
      return false
    } finally {
      setBusy(false)
    }
  }

  const toggle = async (v: boolean) => {
    if (busy) return
    // Turned on without a folder: the folder first.
    if (v && (!dir || !folderExists) && !(await pick())) return
    // Turned off: the files are emptied, so a stream doesn't keep the last song.
    if (!v) await integrationsIpc.nowPlayingFileClear().catch(() => {})
    await updateSettings({ nowPlayingFileEnabled: v })
  }

  const openFolder = () => void integrationsIpc.nowPlayingFileOpenFolder().catch(() => toast(t.nowPlayingFolderMissing, { kind: "error" }))
  const valid = formatValid(format)
  const saveFormat = () => {
    const value = format.trim() ? format : DEFAULT_FORMAT
    if (!formatValid(value) || value === saved) return
    void updateSettings({ nowPlayingFormat: value })
  }

  return (
    <>
      <div className="setting now-playing-file">
        <div className="s-text">
          <div>{t.nowPlayingFile}</div>
          <div className="s-hint">{t.nowPlayingFileHint}</div>
          {dir ? (
            <div className={`s-hint np-dir${folderExists ? "" : " s-warn"}`} title={dir} aria-live="polite">
              {folderExists ? <FolderLine template={t.nowPlayingFolderIs} path={dir} /> : t.nowPlayingFolderMissing}
            </div>
          ) : (
            <div className="s-hint">{t.nowPlayingNoFolder}</div>
          )}
        </div>
        <div className="np-file-actions">
          <button type="button" className="btn" disabled={busy} onClick={() => void pick()}>
            {dir ? t.nowPlayingChangeFolder : t.nowPlayingChooseFolder}
          </button>
          {dir && folderExists && (
            <button type="button" className="btn" onClick={openFolder}>
              {t.nowPlayingOpenFolder}
            </button>
          )}
        </div>
        <Switch label={t.nowPlayingFile} on={on} onChange={(v) => void toggle(v)} />
      </div>
      {on && (
        <div className="setting np-format">
          <label className="s-text lb-token">
            <span>{t.nowPlayingFormat}</span>
            <input
              dir="auto"
              value={format}
              maxLength={FORMAT_MAX * 2}
              spellCheck={false}
              placeholder={DEFAULT_FORMAT}
              aria-invalid={!valid}
              aria-describedby="np-format-hint"
              onChange={(e) => setFormat(e.target.value)}
              onBlur={saveFormat}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveFormat()
              }}
            />
            <span id="np-format-hint" className={`s-hint${valid ? "" : " s-warn"}`} aria-live="polite">
              {valid ? t.nowPlayingFormatHint : t.nowPlayingFormatInvalid}
            </span>
          </label>
        </div>
      )}
    </>
  )
}

/** "Folder: <path>", the path kept left to right in right-to-left languages. */
function FolderLine({ template, path }: { template: string; path: string }) {
  const at = template.indexOf("{path}")
  if (at < 0) return <>{template}</>
  return (
    <>
      {template.slice(0, at)}
      <bdi dir="ltr">{path}</bdi>
      {template.slice(at + "{path}".length)}
    </>
  )
}
