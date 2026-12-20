import { authStore } from "./app"
import { integrationsIpc, type LastfmStatus } from "./ipc"
import { createStore } from "./store"

/**
 * Last.fm's status as the page knows it (src-tauri/src/lastfm.rs keeps the
 * real one). Null until known. Asked of the server once per sign-in, when
 * Settings opens, and while connecting; the option is shown only while the
 * server says `available`.
 */
export const lastfmStore = createStore<LastfmStatus | null>(null)

export async function refreshLastfm(fromServer = true): Promise<LastfmStatus | null> {
  try {
    const status = await integrationsIpc.lastfmStatus(fromServer)
    lastfmStore.set(status)
    return status
  } catch {
    return lastfmStore.get()
  }
}

let watching = false

/** Asks the server each time someone signs in (and forgets on sign-out). */
export function watchLastfm() {
  if (watching) return
  watching = true
  let lastUser: string | null = null
  const check = () => {
    const a = authStore.get()
    if (!a.ready) return
    const user = a.signedIn ? (a.user?.id ?? null) : null
    if (user === lastUser) return
    lastUser = user
    if (user) void refreshLastfm(true)
    else lastfmStore.set(null)
  }
  authStore.subscribe(check)
  // What Rust kept from last time, until the server answers (or when offline).
  void refreshLastfm(false).then(check)
}
