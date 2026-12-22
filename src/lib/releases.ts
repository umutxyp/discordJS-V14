import { api } from "./api"
import { authStore, onBackOnline, settingsStore } from "./app"
import { markStale } from "./cache"
import { fill, t } from "./i18n"
import { ipc } from "./ipc"
import { isoTime, releaseNotification } from "./releases-core"

/**
 * Tells the listener when artists they follow put out something new: one
 * notification for everything new since the last look, when the app starts
 * and every 6 hours while it runs. The server says what is new (each release
 * since the `newSince` it gave last time, kept here per account); the very
 * first look on this computer only remembers that point, so nobody gets a
 * notification about old news right after installing or signing in.
 */

const SEEN_PREFIX = "beatra:releases-seen:"
const EVERY_MS = 6 * 60 * 60_000
/** After start, the app's own requests first. */
const FIRST_DELAY_MS = 20_000

function seenKey(): string | null {
  const id = authStore.get().user?.id
  return id ? SEEN_PREFIX + id : null
}

function readSeen(key: string): string | null {
  try {
    return isoTime(localStorage.getItem(key))
  } catch {
    return null
  }
}

function writeSeen(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    // Storage unavailable: the next look starts over, quietly.
  }
}

let running = false

async function check() {
  const key = seenKey()
  if (!key || running || authStore.get().offline) return
  // Turned off: nothing is asked. Turned on again, it starts afresh, without a
  // notification about everything that came out meanwhile.
  if (settingsStore.get()?.releaseNotifications === false) {
    writeSeen(key, null)
    return
  }
  running = true
  try {
    const since = readSeen(key)
    const { items, newSince } = await api.releasesSince(since)
    if (newSince) writeSeen(key, newSince)
    if (!since) return
    const fresh = items.filter((r) => r.isNew)
    if (!fresh.length) return
    // Home's shelf shows them too.
    markStale("releases")
    const d = t()
    const note = releaseNotification(fresh, { many: d.newFromFollowed, one: d.releaseNotifyOne, more: d.releaseNotifyMore }, fill)
    if (note) await ipc.notifyReleases(note.title, note.body)
  } catch {
    // Offline, or a server without releases: the next look tries again.
  } finally {
    running = false
  }
}

/** Starts the checks for the signed-in listener; returns what stops them. */
export function startReleaseChecks(): () => void {
  const first = window.setTimeout(() => void check(), FIRST_DELAY_MS)
  const timer = window.setInterval(() => void check(), EVERY_MS)
  // A look missed while offline is made as soon as the network is back, not hours later.
  const offBack = onBackOnline(() => void check())
  return () => {
    window.clearTimeout(first)
    window.clearInterval(timer)
    offBack()
  }
}
