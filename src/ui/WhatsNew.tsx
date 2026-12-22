import { useEffect, useState, type ReactNode } from "react"
import { getVersion } from "@tauri-apps/api/app"
import { fill, useT, type Dict } from "../lib/i18n"
import { openLink } from "../lib/app"
import { RELEASES_URL } from "../lib/update"
import { versionsToShow } from "../lib/versions"
import { Dialog } from "./Dialog"
import { Chart, Clock, CloudOff, Discord, Download, LinkIcon, ListMusic, Mic, Note, Palette, Search, Sliders, Sparkle } from "./icons"
import { Keyboard } from "./states"
import { FolderIcon } from "../pages/LocalFiles"
import { shortcutsKeys } from "./Shortcuts"

/**
 * "What's new": once after Beatra updated itself, a sheet with the release's
 * highlights. Not on a first install (everything is new then), and not for a
 * version without highlights.
 *
 * A new release adds an entry to RELEASES below (newest first), with its texts
 * in the locales ("news"). Someone who skipped versions sees the highlights of
 * each one they missed, newest first, up to five.
 */

interface Highlight {
  icon: ReactNode
  title: string
  text: string
}

const RELEASES: { version: string; highlights: (t: Dict) => Highlight[] }[] = [
  {
    version: "0.3.16",
    highlights: (t) => [
      { icon: <Sliders size={22} />, title: t.news.quickEqTitle, text: t.news.quickEqText },
      { icon: <Sparkle size={22} />, title: t.news.fluidTitle, text: t.news.fluidText },
    ],
  },
  {
    version: "0.3.14",
    highlights: (t) => [
      { icon: <CloudOff size={22} />, title: t.news.offlineTitle, text: t.news.offlineText },
      { icon: <Clock size={22} />, title: t.news.historyTitle, text: t.news.historyText },
    ],
  },
  {
    version: "0.3.13",
    highlights: (t) => [
      { icon: <Sparkle size={22} />, title: t.news.coverMotionTitle, text: t.news.coverMotionText },
      { icon: <Chart size={22} />, title: t.news.adaptiveTitle, text: t.news.adaptiveText },
    ],
  },
  {
    version: "0.3.11",
    highlights: (t) => [
      { icon: <Discord size={22} />, title: t.news.privateFilesTitle, text: t.news.privateFilesText },
      { icon: <LinkIcon size={22} />, title: t.news.linkOfferTitle, text: t.news.linkOfferText },
    ],
  },
  {
    version: "0.3.10",
    highlights: (t) => [
      { icon: <Download size={22} />, title: t.news.updatesTitle, text: t.news.updatesText },
      { icon: <Palette size={22} />, title: t.news.glassTitle, text: t.news.glassText },
      { icon: <Note size={22} />, title: t.news.cacheTitle, text: t.news.cacheText },
      { icon: <Search size={22} />, title: t.news.searchTitle, text: t.news.searchText },
      { icon: <Sparkle size={22} />, title: t.news.lighterTitle, text: t.news.lighterText },
    ],
  },
  {
    version: "0.3.9",
    highlights: (t) => [
      { icon: <Mic size={22} />, title: t.news.followTitle, text: t.news.followText },
      { icon: <Discord size={22} />, title: t.news.discordTitle, text: t.news.discordText },
      { icon: <Chart size={22} />, title: t.news.recapNewsTitle, text: t.news.recapNewsText },
      { icon: <LinkIcon size={22} />, title: t.news.linksTitle, text: t.news.linksText },
      { icon: <Sparkle size={22} />, title: t.news.smoothTitle, text: t.news.smoothText },
    ],
  },
  {
    version: "0.3.8",
    highlights: (t) => [
      { icon: <Download size={22} />, title: t.news.importTitle, text: t.news.importText },
      { icon: <FolderIcon size={22} />, title: t.news.localTitle, text: t.news.localText },
      { icon: <Palette size={22} />, title: t.news.lookTitle, text: t.news.lookText },
      { icon: <ListMusic size={22} />, title: t.news.queueTitle, text: t.news.queueText },
      { icon: <Keyboard size={22} />, title: t.news.moreTitle, text: fill(t.news.moreText, { keys: shortcutsKeys() }) },
    ],
  },
]

const SEEN_KEY = "beatra.whatsNew.seen.v1"
const MAX_ITEMS = 5

/** Set while the first-run sheet (Welcome) is shown: this run is a first install, not an update. */
let welcomed = false
export function markWelcomed() {
  welcomed = true
}

function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY)
  } catch {
    return null
  }
}

function writeSeen(version: string) {
  try {
    localStorage.setItem(SEEN_KEY, version)
  } catch {
    // Storage unavailable: at worst the sheet shows once more.
  }
}

export function WhatsNew() {
  const t = useT()
  const [versions, setVersions] = useState<{ current: string; list: string[] } | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let alive = true
    let timer = 0
    void getVersion().then(
      (current) => {
        if (!alive) return
        const seen = readSeen()
        // First install (or a version before this one, never updated past): remember, say nothing.
        if (welcomed || seen === current) {
          if (seen !== current) writeSeen(current)
          return
        }
        const list = versionsToShow(RELEASES.map((r) => r.version), current, seen)
        writeSeen(current)
        if (!list.length) return
        // A moment after start-up, once the window has its content.
        timer = window.setTimeout(() => {
          if (!alive) return
          setVersions({ current, list })
          setOpen(true)
        }, 1200)
      },
      () => {},
    )
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [])

  if (!versions) return null
  const items = RELEASES.filter((r) => versions.list.includes(r.version))
    .flatMap((r) => r.highlights(t))
    .slice(0, MAX_ITEMS)

  return (
    <Dialog open={open} title={fill(t.whatsNewTitle, { version: versions.current })} onClose={() => setOpen(false)} className="whats-new">
      <ul className="wn-list">
        {items.map((h) => (
          <li key={h.title}>
            <span className="wn-icon" aria-hidden="true">
              {h.icon}
            </span>
            <div>
              <b>{h.title}</b>
              <span>{h.text}</span>
            </div>
          </li>
        ))}
      </ul>
      <div className="dialog-actions">
        <button type="button" className="btn" onClick={() => openLink(RELEASES_URL)}>
          {t.whatsNewNotes}
        </button>
        <button type="button" className="btn primary" onClick={() => setOpen(false)}>
          {t.whatsNewDone}
        </button>
      </div>
    </Dialog>
  )
}
