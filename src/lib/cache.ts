/**
 * Answers from Beatra, kept so pages open instantly and the server is asked
 * only when something may have changed.
 *
 * - fresh: younger than `fresh` ms, the saved answer is used as is.
 * - stale: older, but younger than `keep` ms; it is shown at once and a new one
 *   is fetched in the background (subscribers get it when it arrives).
 * - otherwise the request waits for the server.
 *
 * Two identical requests at the same moment share one network call; when
 * something changes while it is on its way (markStale), the server is asked
 * again before anyone is given the answer. Entries with `persist` are also
 * saved in localStorage (within a size budget, oldest dropped first) so they
 * survive a restart. Everything is the signed-in listener's own data, and it
 * is wiped on sign-out or when the account changes.
 *
 * Offline: the library pages (setDiskStore's prefixes) are also kept on disk
 * by the app (src-tauri/src/saved_pages.rs), where a long Liked list fits that
 * the web view's storage cannot hold; a page missing from memory and storage
 * is looked up there first. And when the server cannot be reached, the last
 * answer is shown however old it is, rather than an error; only the server
 * saying no (a 4xx: gone, not allowed) is passed on.
 */

interface Entry {
  v: unknown
  t: number
  /** Marked stale (markStale): shown, but never counted as fresh. */
  s?: true
}

export interface CachePolicy {
  fresh: number
  keep: number
  persist?: boolean
  /** The loader looks out for changes itself and starts over: its answer is never asked for again here. */
  restarts?: boolean
}

const PREFIX = "beatra:c:"
const OWNER_KEY = "beatra:c-owner"
const BUDGET = 3 * 1024 * 1024
const MAX_ENTRY = 400 * 1024
/** Answers kept in memory; the device's power tier sets it (power.ts). */
let maxMemory = 300

export function setMemoryLimit(entries: number) {
  maxMemory = Math.max(20, Math.floor(entries))
  while (memory.size > maxMemory) memory.delete(memory.keys().next().value as string)
}

const memory = new Map<string, Entry>()
const inflight = new Map<string, Promise<unknown>>()
/** Keys marked stale while a request for them was on its way. */
const changed = new Set<string>()
const listeners = new Map<string, Set<(value: unknown) => void>>()
/** Bumped on every wipe, so an answer that was on its way for the old account is dropped. */
let generation = 0
const wipeListeners = new Set<() => void>()

/** Where pages are kept on disk (the app's saved_pages commands), and which keys go there. */
export interface DiskStore {
  get(key: string): Promise<string | null>
  put(key: string, entry: string): Promise<void>
  clear(): Promise<void>
}
let disk: DiskStore | null = null
let diskPrefixes: string[] = []
/** Disk lookups under way, so two pages asking at once share one. */
const diskReads = new Map<string, Promise<void>>()
/** A hash of what was last written to disk per key: an unchanged answer is not written again. */
const diskWritten = new Map<string, number>()

export function setDiskStore(store: DiskStore | null, prefixes: string[]) {
  disk = store
  diskPrefixes = prefixes
}

function onDisk(key: string) {
  return !!disk && diskPrefixes.some((p) => key.startsWith(p))
}

/** FNV-1a over the text: enough to tell whether an answer changed. */
function textHash(text: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}

function diskSave(key: string, entry: Entry) {
  if (!onDisk(key)) return
  let raw: string
  try {
    raw = JSON.stringify({ v: entry.v, t: entry.t })
  } catch {
    return
  }
  // Over the answer alone: its time changes with every refresh, the answer
  // mostly does not, and an unchanged one is not written again.
  const h = textHash(JSON.stringify(entry.v))
  if (diskWritten.get(key) === h) return
  diskWritten.set(key, h)
  if (diskWritten.size > 500) diskWritten.delete(diskWritten.keys().next().value as string)
  disk!.put(key, raw).catch(() => diskWritten.delete(key))
}

/** Brings a page saved on disk into memory, if there is one (and nothing newer came meanwhile). */
function diskLoad(key: string): Promise<void> {
  const running = diskReads.get(key)
  if (running) return running
  const gen = generation
  const p = disk!
    .get(key)
    .then((raw) => {
      if (!raw || gen !== generation || memory.has(key)) return
      const entry = JSON.parse(raw) as Entry
      if (typeof entry?.t !== "number" || !("v" in entry)) return
      diskWritten.set(key, textHash(JSON.stringify(entry.v)))
      remember(key, { v: entry.v, t: entry.t })
    })
    .catch(() => undefined)
    .finally(() => diskReads.delete(key))
  diskReads.set(key, p)
  return p
}

/**
 * The server said no (a 4xx other than timeout or too many requests): the
 * saved answer is not shown instead. Anything else (no network, a timeout,
 * the server unwell) is a reason to show the last answer.
 */
function refused(err: unknown) {
  const status = (err as { status?: unknown } | null)?.status
  return typeof status === "number" && status >= 400 && status < 500 && status !== 408 && status !== 429
}

/** Calls `fn` whenever the cache is wiped (sign-out, another account). */
export function onWipe(fn: () => void) {
  wipeListeners.add(fn)
}

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage
  } catch {
    return null
  }
}

function load(key: string): Entry | undefined {
  const hit = memory.get(key)
  if (hit) {
    // Map order is the LRU order.
    memory.delete(key)
    memory.set(key, hit)
    return hit
  }
  const raw = storage()?.getItem(PREFIX + key)
  if (!raw) return undefined
  try {
    const entry = JSON.parse(raw) as Entry
    if (typeof entry?.t !== "number") return undefined
    remember(key, entry)
    return entry
  } catch {
    storage()?.removeItem(PREFIX + key)
    return undefined
  }
}

function remember(key: string, entry: Entry) {
  memory.delete(key)
  memory.set(key, entry)
  while (memory.size > maxMemory) memory.delete(memory.keys().next().value as string)
}

/** Saved entries, oldest first, with their sizes. */
function savedEntries(store: Storage): { key: string; t: number; size: number }[] {
  const out: { key: string; t: number; size: number }[] = []
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i)
    if (!k?.startsWith(PREFIX)) continue
    const raw = store.getItem(k) ?? ""
    const m = raw.match(/"t":(\d+)/)
    out.push({ key: k, t: m ? Number(m[1]) : 0, size: raw.length * 2 })
  }
  return out.sort((a, b) => a.t - b.t)
}

function save(key: string, entry: Entry) {
  const store = storage()
  if (!store) return
  let raw: string
  try {
    raw = JSON.stringify(entry)
  } catch {
    return
  }
  if (raw.length * 2 > MAX_ENTRY) return
  const write = () => store.setItem(PREFIX + key, raw)
  try {
    write()
  } catch {
    // Full: make room by dropping the oldest quarter, then try once more.
    const all = savedEntries(store)
    all.slice(0, Math.max(1, Math.ceil(all.length / 4))).forEach((e) => store.removeItem(e.key))
    try {
      write()
    } catch {
      return
    }
  }
  if (Math.random() < 0.1) enforceBudget(store)
}

function enforceBudget(store: Storage) {
  const all = savedEntries(store)
  let total = all.reduce((sum, e) => sum + e.size, 0)
  for (const e of all) {
    if (total <= BUDGET) break
    store.removeItem(e.key)
    total -= e.size
  }
}

function put(key: string, value: unknown, persist: boolean | undefined) {
  const entry = { v: value, t: Date.now() }
  remember(key, entry)
  if (persist) {
    save(key, entry)
    diskSave(key, entry)
  }
  listeners.get(key)?.forEach((fn) => fn(value))
}

function fetchOnce<T>(key: string, policy: CachePolicy, loader: () => Promise<T>): Promise<T> {
  const running = inflight.get(key)
  if (running) return running as Promise<T>
  const gen = generation
  changed.delete(key)
  const ask = async () => {
    let value = await loader()
    // Something changed meanwhile, and the server may have answered before it: asked again.
    while (gen === generation && changed.delete(key) && !policy.restarts) value = await loader()
    if (gen === generation) {
      // No longer on its way: a change from here on asks anew.
      inflight.delete(key)
      put(key, value, policy.persist)
    }
    return value
  }
  const p = ask().finally(() => {
    if (inflight.get(key) === p) inflight.delete(key)
  })
  inflight.set(key, p)
  return p
}

/** The answer for `key`, from the cache when it is recent enough (see the module comment). */
export function cached<T>(key: string, policy: CachePolicy, loader: () => Promise<T>): Promise<T> {
  if (policy.persist && !load(key) && onDisk(key)) return diskLoad(key).then(() => cachedNow(key, policy, loader))
  return cachedNow(key, policy, loader)
}

function cachedNow<T>(key: string, policy: CachePolicy, loader: () => Promise<T>): Promise<T> {
  const entry = load(key)
  const age = entry ? Date.now() - entry.t : Infinity
  if (entry && age < policy.fresh && !entry.s) return Promise.resolve(entry.v as T)
  if (entry && age < policy.keep) {
    fetchOnce(key, policy, loader).catch(() => {})
    return Promise.resolve(entry.v as T)
  }
  const gen = generation
  return fetchOnce(key, policy, loader).catch((err) => {
    // Unreachable: the last answer, however old, rather than an error (offline).
    const old = gen === generation && !refused(err) ? load(key) : undefined
    if (old) return old.v as T
    throw err
  })
}

/** What is saved for `key` right now, however old (for a first paint without a spinner). */
export function peek<T>(key: string, keep = Infinity): T | undefined {
  const entry = load(key)
  return entry && Date.now() - entry.t < keep ? (entry.v as T) : undefined
}

/** How old the saved answer for `key` is, in ms (Infinity when there is none). */
export function ageOf(key: string): number {
  const entry = load(key)
  return entry ? Date.now() - entry.t : Infinity
}

/** Calls `fn` whenever a new answer for `key` arrives. */
export function subscribe(key: string, fn: (value: unknown) => void): () => void {
  let set = listeners.get(key)
  if (!set) listeners.set(key, (set = new Set()))
  set.add(fn)
  return () => {
    set!.delete(fn)
    if (!set!.size) listeners.delete(key)
  }
}

/** Forgets every entry whose key starts with `prefix`; the next request asks the server. */
export function invalidate(prefix: string) {
  for (const k of [...memory.keys()]) if (k.startsWith(prefix)) memory.delete(k)
  const store = storage()
  if (!store) return
  const keys: string[] = []
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i)
    if (k?.startsWith(PREFIX + prefix)) keys.push(k)
  }
  keys.forEach((k) => store.removeItem(k))
}

const staleListeners = new Set<(prefix: string) => void>()

/** Calls `fn` with the prefix whenever entries are marked stale; returns the unsubscribe. */
export function onStale(fn: (prefix: string) => void): () => void {
  staleListeners.add(fn)
  return () => staleListeners.delete(fn)
}

/**
 * Something changed on the server (a play, a like, an edit): entries under
 * `prefix` stay on screen but count as old, so the next look fetches a new
 * answer, and pages showing them now refetch at once (see onStale). Answers
 * on their way are asked for again (fetchOnce).
 */
export function markStale(prefix: string) {
  for (const k of inflight.keys()) if (k.startsWith(prefix)) changed.add(k)
  for (const [k, e] of memory) if (k.startsWith(prefix)) e.s = true
  const store = storage()
  if (store) {
    const keys: string[] = []
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i)
      if (k?.startsWith(PREFIX + prefix)) keys.push(k)
    }
    for (const k of keys) {
      try {
        const entry = JSON.parse(store.getItem(k) ?? "") as Entry
        if (typeof entry?.t === "number") store.setItem(k, JSON.stringify({ v: entry.v, t: entry.t, s: true }))
      } catch {
        store.removeItem(k)
      }
    }
  }
  staleListeners.forEach((fn) => fn(prefix))
}

/** Wipes everything (sign-out). */
export function clearCache() {
  generation++
  memory.clear()
  inflight.clear()
  invalidate("")
  storage()?.removeItem(OWNER_KEY)
  wipeDisk()
  wipeListeners.forEach((fn) => fn())
}

function wipeDisk() {
  diskWritten.clear()
  diskReads.clear()
  disk?.clear().catch(() => undefined)
}

/** Call with the signed-in account; a different account than last time starts with an empty cache. */
export function setCacheOwner(userId: string) {
  const store = storage()
  if (!store) return
  const previous = store.getItem(OWNER_KEY)
  if (previous && previous !== userId) {
    generation++
    memory.clear()
    inflight.clear()
    invalidate("")
    wipeDisk()
    wipeListeners.forEach((fn) => fn())
  }
  if (previous !== userId) store.setItem(OWNER_KEY, userId)
}
