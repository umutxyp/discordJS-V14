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
