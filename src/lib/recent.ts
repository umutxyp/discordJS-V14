import { createStore } from "./store"
import { onWipe } from "./cache"
import { addRecent, parseRecent, removeRecent } from "./recent-core"

/**
 * Recent searches: only the ones the listener ran (pressed Enter on, or
 * opened or played a result of). Kept on this computer only, and forgotten on
 * sign-out or when someone else signs in, like the rest of what is saved.
 */

const KEY = "beatra.search.recent.v1"

function read(): string[] {
  try {
    return parseRecent(JSON.parse(localStorage.getItem(KEY) || "[]"))
  } catch {
    return []
  }
}

export const recentSearchesStore = createStore<string[]>(read())

function save(list: string[]) {
  recentSearchesStore.set(list)
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list))
    else localStorage.removeItem(KEY)
  } catch {
    // Storage full or unavailable: the list lasts until the app closes.
  }
}

export function rememberSearch(query: string) {
  const next = addRecent(recentSearchesStore.get(), query)
  const now = recentSearchesStore.get()
  if (next.length !== now.length || next.some((q, i) => q !== now[i])) save(next)
}

export function forgetSearch(query: string) {
  save(removeRecent(recentSearchesStore.get(), query))
}

export function clearRecentSearches() {
  save([])
}

onWipe(clearRecentSearches)
