/**
 * Search suggestions while typing (no imports, so the rules can be tested on
 * their own; lib/api.ts asks the server, pages/Search.tsx shows them).
 *
 * The server answers popular searches that start with what is typed — what
 * people searched and then played, across the website, the web player, the
 * bot and this app. Here they are cleaned, put after the matching recent
 * searches of this account, and kept in a small cache so typing back and forth
 * asks nothing twice.
 */

// Lower case the same on every system (src/lib/text.ts: no imports here).
const lower = (s: string) => s.toLowerCase().replace(/i\u0307/g, "i")

/** How many suggestions are shown under the field. */
export const SUGGEST_MAX = 3
/** A suggestion longer than this is not shown (the server keeps 60 characters). */
const SUGGEST_LENGTH = 80

const fold = (s: string) => lower(s).replace(/\s+/g, " ").trim()

/** The cache key and request text for what is typed; "" when it is too short to suggest for. */
export function suggestKey(typed: string): string {
  const q = fold(typed.replace(/[\u0000-\u001f\u007f]/g, " ")).slice(0, SUGGEST_LENGTH)
  return q.length >= 2 ? q : ""
}

/** The server's answer as clean strings: one line each, no repeats, never what is already typed. */
export function parseSuggestions(data: unknown, typed: string, max = SUGGEST_MAX): string[] {
  const list = data && typeof data === "object" ? (data as { queries?: unknown }).queries : undefined
  if (!Array.isArray(list)) return []
  const typedKey = fold(typed)
  const seen = new Set<string>([typedKey])
  const out: string[] = []
  for (const item of list) {
    if (typeof item !== "string") continue
    const q = item.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim()
    const key = fold(q)
    if (q.length < 2 || q.length > SUGGEST_LENGTH || seen.has(key)) continue
    seen.add(key)
    out.push(q)
    if (out.length >= max) break
  }
  return out
}

/**
 * The popular searches to show for what is typed now, from the last answer:
 * all of it when it was asked for these words; while the answer for a longer
 * text is on its way, the ones that still start with it (no flicker while typing).
 */
export function popularFor(answer: { key: string; list: readonly string[] }, typedKey: string): string[] {
  if (!typedKey || !answer.key) return []
  if (answer.key === typedKey) return [...answer.list]
  if (!typedKey.startsWith(answer.key)) return []
  return answer.list.filter((q) => fold(q).startsWith(typedKey))
}

export interface Suggestion {
  query: string
  /** From this account's recent searches (shown with a clock), or a popular search. */
  recent: boolean
}

/**
 * What is shown under the field: recent searches that start with what is typed
 * first (at most two), then popular ones, at most `max` in all, no repeats and
 * never the typed words themselves.
 */
export function mergeSuggestions(typed: string, recent: readonly string[], popular: readonly string[], max = SUGGEST_MAX): Suggestion[] {
  const typedKey = fold(typed)
  if (typedKey.length < 2) return []
  const seen = new Set<string>([typedKey])
  const out: Suggestion[] = []
  for (const q of recent) {
    const key = fold(q)
    if (out.length >= Math.min(2, max)) break
    if (!key.startsWith(typedKey) || seen.has(key)) continue
    seen.add(key)
    out.push({ query: q, recent: true })
  }
  for (const q of popular) {
    if (out.length >= max) break
    const key = fold(q)
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ query: q, recent: false })
  }
  return out
}

/**
 * A small least-recently-used cache with an age limit, for suggestion answers
 * (kept apart from the app's main cache so typing never pushes pages out of it).
 */
export function createSuggestCache<T>(max = 120, maxAgeMs = 10 * 60_000, now: () => number = Date.now) {
  const entries = new Map<string, { at: number; ttl: number; value: T }>()
  return {
    get(key: string): T | undefined {
      const hit = entries.get(key)
      if (!hit) return undefined
      if (now() - hit.at >= hit.ttl) {
        entries.delete(key)
        return undefined
      }
      entries.delete(key)
      entries.set(key, hit)
      return hit.value
    },
    set(key: string, value: T, ttlMs = maxAgeMs) {
      entries.delete(key)
      entries.set(key, { at: now(), ttl: Math.min(ttlMs, maxAgeMs), value })
      while (entries.size > max) entries.delete(entries.keys().next().value as string)
    },
    get size() {
      return entries.size
    },
  }
}
