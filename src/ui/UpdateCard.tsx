import type { ReactNode } from "react"
import { useStore } from "../lib/store"
import { fill, formatPercent, useT } from "../lib/i18n"
import { RELEASES_URL, checkForUpdates, remindLater, restartToUpdate, updateDismissed, updateLater, updateManual, updateStore } from "../lib/update"
import { Close } from "./icons"
import { openLink } from "../lib/app"
import { useExit } from "./common"

/**
 * A small card above the player bar when a new version is out (automatic
 * updates off), while it downloads after Update now, when it is ready, or
 * when updating failed in a way worth saying. It never restarts Beatra by
 * itself.
 */
export function UpdateCard() {
  const card = useCard()
  // Closed ("Later", ×), it fades out where it was.
  const { value, leaving } = useExit(card, CARD_EXIT_MS)
  if (!value) return null
  return (
    <div className={`update-card ${leaving ? "leaving" : ""}`} role={value.alert ? "alert" : "status"} inert={leaving}>
      {value.content}
    </div>
  )
}

const CARD_EXIT_MS = 200

/** What the card shows now, if anything. */
function useCard(): { alert: boolean; content: ReactNode } | null {
  const t = useT()
  const status = useStore(updateStore)
  const dismissed = useStore(updateDismissed)
  const later = useStore(updateLater)
  if (!status || status.managed) return null

  const key = `${status.phase}:${status.version ?? ""}`
  if (dismissed === key) return null
  const close = () => updateDismissed.set(key)

  // A new version, only announced: automatic updates are off (or a .deb/.rpm
  // install, whose package tool asks for the password). Later keeps it closed
  // for this version, across starts.
  if (status.phase === "available" && status.version) {
    if (later === status.version) return null
    const version = status.version
    return {
      alert: false,
      content: (
        <>
          <div className="u-text">
            <b>{fill(t.updateAvailableTitle, { version })}</b>
            <span>{t.updateAvailableText}</span>
            <button type="button" className="link-btn u-notes" onClick={() => openLink(RELEASES_URL)}>
              {t.whatsNewNotes}
            </button>
          </div>
          <div className="u-actions">
            <button className="btn primary" onClick={() => void checkForUpdates()}>
              {t.updateNow}
            </button>
            <button className="btn" onClick={() => remindLater(version)}>
              {t.updateLater}
            </button>
          </div>
        </>
      ),
    }
  }

  // Update now was pressed: the download shows here until it is ready.
  if (updateManual() && status.phase === "downloading" && status.version) {
    return {
      alert: false,
      content: (
        <div className="u-text">
          <b>{fill(t.updateDownloading, { version: status.version, percent: status.progress != null ? formatPercent(Math.round(status.progress * 100)) : "" }).trim()}</b>
        </div>
      ),
    }
  }

  if (status.phase === "ready") {
    return {
      alert: false,
      content: (
        <>
          <div className="u-text">
            <b>{fill(t.updateReadyTitle, { version: status.version ?? "" })}</b>
            <span>{t.updateReadyText}</span>
            {/* What the restart brings, before deciding when. */}
            <button type="button" className="link-btn u-notes" onClick={() => openLink(RELEASES_URL)}>
              {t.whatsNewNotes}
            </button>
          </div>
          <div className="u-actions">
            <button className="btn primary" onClick={() => void restartToUpdate()}>
              {t.updateRestart}
            </button>
            <button className="btn" onClick={close}>
              {t.updateLater}
            </button>
          </div>
        </>
      ),
    }
  }

  // A failed background check (offline, GitHub unreachable) stays quiet; a
  // failure after a new version was found, or one asked for, is shown.
  if (status.phase === "error" && (updateManual() || status.version)) {
    return {
      alert: true,
      content: (
        <>
          <button className="u-close icon-btn" aria-label={t.close} onClick={close}>
            <Close size={14} />
          </button>
          <div className="u-text">
            <b>{t.updateFailedTitle}</b>
            <span>{status.error === "network" ? t.updateFailedNetwork : t.updateFailedText}</span>
          </div>
          <div className="u-actions">
            <button className="btn primary" onClick={() => void checkForUpdates()}>
              {t.updateRetry}
            </button>
            <button className="btn" onClick={() => openLink(RELEASES_URL)}>
              {t.updateDownloadPage}
            </button>
          </div>
        </>
      ),
    }
  }
  return null
}
