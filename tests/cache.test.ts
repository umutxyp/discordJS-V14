import { test } from "node:test"
import assert from "node:assert/strict"

// A small in-memory localStorage, installed before the module loads.
class MemoryStorage {
  map = new Map<string, string>()
  quota = Infinity
  get length() {
    return this.map.size
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null
  }
  getItem(k: string) {
    return this.map.get(k) ?? null
  }
  setItem(k: string, v: string) {
    const used = [...this.map.entries()].reduce((n, [key, val]) => (key === k ? n : n + val.length), 0)
    if (used + v.length > this.quota) throw new Error("QuotaExceededError")
    this.map.set(k, v)
  }
  removeItem(k: string) {
    this.map.delete(k)
  }
}
const store = new MemoryStorage()
Object.defineProperty(globalThis, "localStorage", { value: store, configurable: true })

const cache = await import("../src/lib/cache.ts")
const { cached, peek, invalidate, clearCache, setCacheOwner, subscribe, ageOf, MINUTE } = cache

const tick = () => new Promise((r) => setTimeout(r, 0))

test("fresh answers come from the cache", async () => {
  clearCache()
  let calls = 0
  const load = async () => ++calls
  assert.equal(await cached("a", { fresh: MINUTE, keep: MINUTE }, load), 1)
  assert.equal(await cached("a", { fresh: MINUTE, keep: MINUTE }, load), 1)
  assert.equal(calls, 1)
})

test("stale answers are shown at once and refreshed in the background", async () => {
  clearCache()
  let calls = 0
  const load = async () => ++calls
  await cached("b", { fresh: 0, keep: MINUTE }, load)
  const seen: unknown[] = []
  const off = subscribe("b", (v) => seen.push(v))
  assert.equal(await cached("b", { fresh: 0, keep: MINUTE }, load), 1, "old value returned immediately")
  await tick()
  assert.deepEqual(seen, [2], "subscriber gets the new value")
  assert.equal(peek("b"), 2)
  off()
})

test("identical requests at the same time share one call", async () => {
  clearCache()
  let calls = 0
  const load = () => new Promise<number>((r) => setTimeout(() => r(++calls), 5))
  const [x, y] = await Promise.all([cached("c", { fresh: MINUTE, keep: MINUTE }, load), cached("c", { fresh: MINUTE, keep: MINUTE }, load)])
  assert.equal(x, 1)
  assert.equal(y, 1)
  assert.equal(calls, 1)
})

test("failures are not cached", async () => {
  clearCache()
  await assert.rejects(cached("d", { fresh: MINUTE, keep: MINUTE }, async () => Promise.reject(new Error("down"))))
  assert.equal(peek("d"), undefined)
  assert.equal(await cached("d", { fresh: MINUTE, keep: MINUTE }, async () => "ok"), "ok")
})

test("persisted entries survive in storage; others do not", async () => {
  clearCache()
  await cached("keep-me", { fresh: MINUTE, keep: MINUTE, persist: true }, async () => ({ n: 1 }))
  await cached("memory-only", { fresh: MINUTE, keep: MINUTE }, async () => ({ n: 2 }))
  assert.ok(store.getItem("beatra:c:keep-me"))
  assert.equal(store.getItem("beatra:c:memory-only"), null)
})

test("invalidate forgets by prefix", async () => {
  clearCache()
  await cached("playlist:1", { fresh: MINUTE, keep: MINUTE, persist: true }, async () => 1)
  await cached("playlist:2", { fresh: MINUTE, keep: MINUTE, persist: true }, async () => 2)
  await cached("liked", { fresh: MINUTE, keep: MINUTE, persist: true }, async () => 3)
  invalidate("playlist:")
  assert.equal(peek("playlist:1"), undefined)
  assert.equal(peek("playlist:2"), undefined)
  assert.equal(peek("liked"), 3)
  assert.equal(ageOf("playlist:1"), Infinity)
})

test("another account starts empty, and a late answer for the old one is dropped", async () => {
  clearCache()
  setCacheOwner("alice")
  await cached("home:en", { fresh: MINUTE, keep: MINUTE, persist: true }, async () => "alice's home")
  let release!: (v: string) => void
  const slow = cached("liked", { fresh: MINUTE, keep: MINUTE, persist: true }, () => new Promise<string>((r) => (release = r)))
  setCacheOwner("bob")
  assert.equal(peek("home:en"), undefined)
  release("alice's likes")
  await slow
  assert.equal(peek("liked"), undefined, "the old account's answer is not saved")
  assert.equal(store.getItem("beatra:c:liked"), null)
})

test("a full storage drops the oldest entries instead of failing", async () => {
  clearCache()
  store.quota = 3000
  for (let i = 0; i < 20; i++) {
    await cached(`big:${i}`, { fresh: MINUTE, keep: MINUTE, persist: true }, async () => "x".repeat(400))
  }
  assert.ok(store.getItem("beatra:c:big:19"), "newest entry was saved")
  assert.equal(store.getItem("beatra:c:big:0"), null, "oldest entry was dropped")
  store.quota = Infinity
})

test("markStale keeps the answer on screen but fetches a new one next time", async () => {
  clearCache()
  const { markStale, onStale, DAY } = cache
  let calls = 0
  const load = async () => ++calls
  const policy = { fresh: DAY, keep: 7 * DAY, persist: true }
  assert.equal(await cached("home:en", policy, load), 1)
  assert.equal(await cached("other", policy, load), 2)
  const heard: string[] = []
  const off = onStale((p) => heard.push(p))
  markStale("home:")
  off()
  assert.deepEqual(heard, ["home:"])
  // Still there for a first paint, saved copy included…
  assert.equal(peek("home:en"), 1)
  assert.match(store.getItem("beatra:c:home:en") ?? "", /"s":true/)
  // …but the next look shows it at once and refreshes in the background.
  assert.equal(await cached("home:en", policy, load), 1)
  await tick()
  assert.equal(peek("home:en"), 3)
  // Entries under another prefix are untouched.
  assert.equal(await cached("other", policy, load), 2)
  assert.equal(calls, 3)
})

test("marked stale while a request is on its way: its answer may be from before the change, so it is asked again", async () => {
  clearCache()
  const { markStale, DAY } = cache
  const policy = { fresh: DAY, keep: 7 * DAY, persist: true }
  // The server's list, and answers that come when they are let go.
  let list = ["a", "b", "c"]
  const waiting: (() => void)[] = []
  const load = () => {
    const now = [...list]
    return new Promise<string[]>((r) => waiting.push(() => r(now)))
  }
  const seen: unknown[] = []
  const off = subscribe("playlist:1", (v) => seen.push(v))
  const first = cached("playlist:1", policy, load)
  list = ["a", "c"]
  markStale("playlist:1")
  // A page asks again at once (onStale): still one request at a time.
  const second = cached("playlist:1", policy, load)
  assert.equal(waiting.length, 1)
  waiting[0]()
  await tick()
  assert.equal(waiting.length, 2, "asked again")
  assert.deepEqual(seen, [], "the old answer is never shown")
  // Twice more: it is the last one that counts.
  list = ["c"]
  markStale("playlist:")
  markStale("")
  waiting[1]()
  await tick()
  waiting[2]()
  assert.deepEqual(await first, ["c"], "whoever waited gets the new answer")
  assert.deepEqual(await second, ["c"])
  await tick()
  assert.deepEqual(seen, [["c"]])
  assert.equal(waiting.length, 3)
  // And it counts as fresh again.
  assert.deepEqual(await cached("playlist:1", policy, load), ["c"])
  assert.equal(waiting.length, 3)
  off()
})

test("marked stale by what the answer sets off: the next look asks the server", async () => {
  clearCache()
  const { markStale } = cache
  const policy = { fresh: MINUTE, keep: MINUTE }
  let calls = 0
  const load = async () => ++calls
  let looked: Promise<number> | undefined
  const off = subscribe("playlists", () => {
    off()
    markStale("playlists")
    looked = cached("playlists", policy, load)
  })
  await cached("playlists", policy, load)
  await looked
  await tick()
  assert.equal(calls, 2)
  assert.equal(peek("playlists"), 2)
})

test("marked stale: a request for something else, or one that looks out for changes itself, is not asked again", async () => {
  clearCache()
  const { markStale } = cache
  const policy = { fresh: MINUTE, keep: MINUTE }
  let calls = 0
  const slow = () => new Promise<number>((r) => setTimeout(() => r(++calls), 5))
  const other = cached("home:en", policy, slow)
  const own = cached("liked", { ...policy, restarts: true }, slow)
  markStale("playlist:")
  markStale("liked")
  await Promise.all([other, own])
  assert.equal(calls, 2)
})

test("marked stale, then signed out: the old account's request is not made again", async () => {
  clearCache()
  const { markStale } = cache
  let calls = 0
  let release!: (v: string) => void
  const slow = cached("playlists", { fresh: MINUTE, keep: MINUTE, persist: true }, () => (calls++, new Promise<string>((r) => (release = r))))
  markStale("playlists")
  clearCache()
  release("theirs")
  await slow
  assert.equal(calls, 1)
  assert.equal(peek("playlists"), undefined)
})

test("unreachable: the last answer is shown however old, but a refusal is not hidden", async () => {
  clearCache()
  const { DAY } = cache
  // keep 0: every look asks the server.
  const policy = { fresh: 0, keep: 0, persist: true }
  assert.deepEqual(await cached("playlist:p1", policy, async () => ({ name: "Road" })), { name: "Road" })
  // No network (Rust answers "network" or "timeout"): the saved one.
  assert.deepEqual(await cached("playlist:p1", policy, async () => Promise.reject("network")), { name: "Road" })
  assert.deepEqual(await cached("playlist:p1", { fresh: 0, keep: 0 }, async () => Promise.reject(new Error("timeout"))), { name: "Road" })
  // The server unwell (5xx) or busy (429): the saved one too.
  assert.deepEqual(await cached("playlist:p1", policy, async () => Promise.reject({ status: 503 })), { name: "Road" })
  assert.deepEqual(await cached("playlist:p1", policy, async () => Promise.reject({ status: 429 })), { name: "Road" })
  // The server says it is gone: that is passed on.
  await assert.rejects(cached("playlist:p1", policy, async () => Promise.reject({ status: 404 })))
  // Nothing saved: the error.
  await assert.rejects(cached("playlist:p2", { fresh: DAY, keep: DAY }, async () => Promise.reject("network")))
})

test("library pages also go to disk, and come back from it after a restart", async () => {
  const { setDiskStore, DAY } = cache
  const files = new Map<string, string>()
  let puts = 0
  let cleared = 0
  const disk = {
    get: async (k: string) => files.get(k) ?? null,
    put: async (k: string, e: string) => {
      puts++
      files.set(k, e)
    },
    clear: async () => {
      cleared++
      files.clear()
    },
  }
  setDiskStore(disk, ["liked", "playlist:"])
  clearCache()
  const policy = { fresh: DAY, keep: 7 * DAY, persist: true }
  const big = Array.from({ length: 3 }, (_, i) => ({ title: `Song ${i}` }))
  await cached("liked", policy, async () => big)
  await cached("other", policy, async () => 1)
  assert.ok(files.has("liked"))
  assert.ok(!files.has("other"), "only the library prefixes")
  // The same answer again is not written again.
  await cached("liked", { ...policy, fresh: 0 }, async () => big)
  await tick()
  assert.equal(puts, 1)

  // A restart where the web view's storage lost it (too big for it, say): from disk.
  const saved = files.get("liked")!
  clearCache()
  assert.equal(cleared >= 1, true)
  files.set("liked", saved)
  let asked = 0
  assert.deepEqual(
    await cached("liked", policy, async () => {
      asked++
      return []
    }),
    big,
  )
  assert.equal(asked, 0, "fresh enough: no request")
  // Offline with an old copy on disk only: shown rather than an error.
  clearCache()
  files.set("playlist:x", JSON.stringify({ v: { name: "Old" }, t: Date.now() - 30 * DAY }))
  assert.deepEqual(await cached("playlist:x", policy, async () => Promise.reject("network")), { name: "Old" })
  // Another account: the disk is wiped with the rest.
  setCacheOwner("u1")
  setCacheOwner("u2")
  assert.equal(files.size, 0)
  setDiskStore(null, [])
})
