import { useStore } from "../lib/store"
import { useT } from "../lib/i18n"
import { ipc } from "../lib/ipc"
import { announcementsStore, dismissAnnouncement, dismissedStore } from "../lib/announcements"
import { Close } from "./icons"

const RANK = { critical: 0, warning: 1, info: 2 } as const

/** The most important announcement not yet closed, as a slim bar. Text only, never markup. */
export function AnnouncementBar() {
  const t = useT()
  const items = useStore(announcementsStore)
  const dismissed = useStore(dismissedStore)
  const item = items.filter((a) => !dismissed.includes(a.id)).sort((a, b) => RANK[a.level] - RANK[b.level])[0]
  if (!item) return null
  return (
    <div className={`announcement ${item.level}`} role={item.level === "info" ? "status" : "alert"}>
      <div className="a-text">
        {item.title && <b>{item.title}</b>}
        {item.body && <span>{item.body}</span>}
      </div>
      {item.link && (
        <button className="btn" onClick={() => void ipc.openExternal(item.link!)}>
          {t.learnMore}
        </button>
      )}
      <button className="icon-btn" aria-label={t.close} onClick={() => dismissAnnouncement(item.id)}>
        <Close size={14} />
      </button>
    </div>
  )
}
