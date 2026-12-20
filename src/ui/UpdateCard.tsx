import type { ReactNode } from "react"
import { useStore } from "../lib/store"
import { fill, useT } from "../lib/i18n"
import { RELEASES_URL, checkForUpdates, restartToUpdate, updateDismissed, updateManual, updateStore } from "../lib/update"
import { Close } from "./icons"
import { openLink } from "../lib/app"
import { useExit } from "./common"

/**
 * A small card above the player bar when an update is ready, or when updating
 * failed in a way worth saying. It never restarts Beatra by itself.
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
  if (!status) return null

  const key = `${status.phase}:${status.version ?? ""}`
  if (dismissed === key) return null
  const close = () => updateDismissed.set(key)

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
