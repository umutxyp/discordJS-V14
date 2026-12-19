import { useEffect } from "react"
import { useStore } from "../lib/store"
import { fill, langStore, plural, useT } from "../lib/i18n"
import { addLocalFolder, loadLocalStatus, localStatusStore, removeLocalFolder, rescanLocal } from "../lib/local"
import { Close, Plus } from "./icons"
import { FolderIcon } from "../pages/LocalFiles"

/** The most folders (src-tauri/src/local.rs MAX_FOLDERS). */
const MAX_FOLDERS = 20

/**
 * Settings → Local files: the music folders Beatra plays the listener's own
 * files from. A folder is added through the system's folder picker (opened
 * by Rust: the page never names a path), and taken out with its × (the files
 * stay where they are). Under the list: how many songs were found, files
 * that cannot be played yet (Opus), and Scan again.
 */
export function LocalFoldersSetting() {
  const t = useT()
  const status = useStore(localStatusStore)
  const lang = useStore(langStore)

  useEffect(() => {
    void loadLocalStatus()
  }, [])

  const folders = status?.folders ?? []
  const full = folders.length >= MAX_FOLDERS
  const summary = !status
    ? t.loading
    : status.scanning
      ? status.scanned
        ? fill(t.localScanProgress, { count: status.scanned.toLocaleString(lang) })
        : t.localScanning
      : folders.length
        ? fill(t.localLibraryCount, { songs: plural(t.songCount, status.tracks) })
        : t.localFoldersHint

  return (
    <>
      <div className="setting local-folders-head">
        <div className="s-text">
          <div id="local-folders-label">{t.localFolders}</div>
          <div className="s-hint" aria-live="polite">
            {status?.scanning && <span className="spinner small" aria-hidden="true" />} {summary}
          </div>
          {!!status?.unsupported && <div className="s-hint">{fill(t.localUnsupported, { count: status.unsupported.toLocaleString(lang) })}</div>}
          {status?.limited && <div className="s-hint s-warn">{t.localLimited}</div>}
        </div>
        {folders.length > 0 && (
          <button type="button" className="btn" disabled={!status || status.scanning} onClick={rescanLocal}>
            {t.localScanAgain}
          </button>
        )}
        <button type="button" className="btn" disabled={!status || full} title={full ? t.localFolderLimit : undefined} onClick={() => void addLocalFolder()}>
          <Plus size={14} /> {t.localAddFolder}
        </button>
      </div>
      {folders.length > 0 && (
        <ul className="local-folder-list" aria-labelledby="local-folders-label">
          {folders.map((f, i) => (
            <li key={f.path} className={`setting local-folder ${f.missing ? "missing" : ""}`}>
              <FolderIcon size={18} className="lf-icon" />
              <div className="s-text">
                <div className="lf-name">{f.name}</div>
                <div className={`s-hint lf-path ${f.missing ? "s-warn" : ""}`} title={f.path}>
                  {f.missing ? t.localFolderMissing : f.path}
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label={fill(t.localRemoveFolder, { name: f.name })}
                title={fill(t.localRemoveFolder, { name: f.name })}
                onClick={() => void removeLocalFolder(i)}
              >
                <Close size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
