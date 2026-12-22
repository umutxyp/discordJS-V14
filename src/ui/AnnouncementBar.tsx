import { useLayoutEffect, useRef } from "react"
import { useStore } from "../lib/store"
import { useT } from "../lib/i18n"
import { announcementsStore, dismissAnnouncement, dismissedStore } from "../lib/announcements"
import { Close } from "./icons"
import { openLink } from "../lib/app"
import { useExit } from "./common"
import { EASE, LAYOUT_MS, foldFrames, reducedMotion } from "./motion"

const RANK = { critical: 0, warning: 1, info: 2 } as const

/** The notice that has already opened: every page has its own bar, and the next page shows it in place, without opening it again. */
let opened: string | undefined

/**
 * The most important announcement not yet closed, as a slim bar. Text only,
 * never markup. It opens up its room when it comes and folds away when
 * closed, so the page under it moves smoothly. It opens each page (Page in
 * Shell.tsx) and scrolls with it.
 */
export function AnnouncementBar() {
  const t = useT()
  const items = useStore(announcementsStore)
  const dismissed = useStore(dismissedStore)
  const current = items.filter((a) => !dismissed.includes(a.id)).sort((a, b) => RANK[a.level] - RANK[b.level])[0]
  const { value: item, leaving } = useExit(current, LAYOUT_MS)
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !item) return
    if (!leaving && opened === item.id) return
    if (!leaving) opened = item.id
    if (reducedMotion()) return
    const frames = foldFrames(el)
    const fold = leaving ? el.animate(frames.reverse(), { duration: LAYOUT_MS, easing: EASE, fill: "forwards" }) : el.animate(frames, { duration: LAYOUT_MS, easing: EASE })
    return () => fold.cancel()
  }, [item?.id, leaving])
  if (!item) return null
  return (
    <div ref={ref} className={`announcement ${item.level}`} role={item.level === "info" ? "status" : "alert"} inert={leaving} aria-hidden={leaving || undefined}>
      <div className="a-text">
        {item.title && <b>{item.title}</b>}
        {item.body && <span>{item.body}</span>}
      </div>
      {item.link && (
        <button className="btn" onClick={() => openLink(item.link!)}>
          {t.learnMore}
        </button>
      )}
      <button className="icon-btn" aria-label={t.close} onClick={() => dismissAnnouncement(item.id)}>
        <Close size={14} />
      </button>
    </div>
  )
}
