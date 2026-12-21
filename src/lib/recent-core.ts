/**
 * The list of recent searches (no imports, so the rules can be tested on
 * their own; lib/recent.ts keeps it). Newest first, at most ten, one entry
 * per search whatever its letter case.
 */

// Lower case the same on every system (src/lib/text.ts: no imports here).
const lower = (s: string) => s.toLowerCase().replace(/i\u0307/g, "i")

export const MAX_RECENT = 10

/** One line, no control characters, single spaces, at most 200 characters. */
export function cleanQuery(query: string): string {
  return query
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200)
}

const same = (a: string, b: string) => lower(a) === lower(b)

/** The search moves to the top (as last typed); an older spelling of it goes. */
export function addRecent(list: readonly string[], query: string, max = MAX_RECENT): string[] {
  const q = cleanQuery(query)
  if (q.length < 2) return list.slice(0, max)
  return [q, ...list.filter((x) => !same(x, q))].slice(0, max)
}

export function removeRecent(list: readonly string[], query: string): string[] {
  return list.filter((x) => !same(x, query))
}

/** What was saved, checked: anything that is not a list of searches is dropped. */
export function parseRecent(raw: unknown, max = MAX_RECENT): string[] {
  if (!Array.isArray(raw)) return []
  let out: string[] = []
  for (const item of raw) {
    if (typeof item !== "string") continue
    const q = cleanQuery(item)
    if (q.length < 2 || out.some((x) => same(x, q))) continue
    out = [...out, q]
    if (out.length >= max) break
  }
  return out
}
