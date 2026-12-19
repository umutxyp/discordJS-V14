// The stand-ins for built-ins older web views lack (src/compat.ts).
// Node has them all, so this test removes them first, then loads compat.ts and
// checks the stand-ins against what the real ones answered.
// Run with `npm test`.

import { test } from "node:test"
import assert from "node:assert/strict"

const real = {
  at: [[1, 2, 3].at(-1), [1, 2, 3].at(5), "abc".at(-2), new Uint8Array([7, 8]).at(-1)],
  findLast: [[1, 2, 3, 4].findLast((x) => x % 2 === 1), [1, 2, 3, 4].findLastIndex((x) => x > 9)],
  wellFormed: ["ab", "a\uD800", "\uDC00b", "\uD83D\uDE00"].map((s) => s.isWellFormed()),
}

const proto = (o: object) => o as Record<string, unknown>
delete proto(Array.prototype).at
delete proto(String.prototype).at
delete proto(Object.getPrototypeOf(Int8Array.prototype)).at
delete proto(Array.prototype).findLast
delete proto(Array.prototype).findLastIndex
delete proto(String.prototype).isWellFormed
delete (globalThis as Record<string, unknown>).structuredClone
const realUUID = crypto.randomUUID
delete proto(Object.getPrototypeOf(crypto)).randomUUID
assert.equal("at" in Array.prototype, false)
assert.equal(typeof globalThis.structuredClone, "undefined")
assert.equal("randomUUID" in crypto, false)

await import("../src/compat.ts")

test("at, findLast and isWellFormed answer as the built-ins", () => {
  assert.deepEqual([[1, 2, 3].at(-1), [1, 2, 3].at(5), "abc".at(-2), new Uint8Array([7, 8]).at(-1)], real.at)
  assert.deepEqual([[1, 2, 3, 4].findLast((x) => x % 2 === 1), [1, 2, 3, 4].findLastIndex((x) => x > 9)], real.findLast)
  assert.deepEqual(["ab", "a\uD800", "\uDC00b", "\uD83D\uDE00"].map((s) => s.isWellFormed()), real.wellFormed)
  // Not enumerable, like the built-ins: for…in over an array sees only its items.
  const keys: string[] = []
  for (const k in [1]) keys.push(k)
  assert.deepEqual(keys, ["0"])
})

test("randomUUID gives version 4 UUIDs", () => {
  assert.notEqual(crypto.randomUUID, realUUID)
  const a = crypto.randomUUID()
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.notEqual(a, crypto.randomUUID())
})

test("structuredClone copies deeply and keeps shared references", () => {
  const shared = { n: 1 }
  const src: Record<string, unknown> = {
    a: [1, "x", null, undefined, true],
    d: new Date(5),
    r: /a+/gi,
    m: new Map([["k", shared]]),
    s: new Set([shared]),
    u: new Uint8Array([1, 2, 3]).subarray(1),
    shared,
    again: shared,
  }
  src.self = src
  const copy = structuredClone(src) as typeof src
  assert.notEqual(copy, src)
  assert.deepEqual(copy.a, src.a)
  assert.equal((copy.d as Date).getTime(), 5)
  assert.equal(String(copy.r), "/a+/gi")
  assert.equal(copy.shared, copy.again)
  assert.notEqual(copy.shared, shared)
  assert.equal((copy.m as Map<string, unknown>).get("k"), copy.shared)
  assert.equal(copy.self, copy)
  assert.deepEqual([...(copy.u as Uint8Array)], [2, 3])
  assert.throws(() => structuredClone({ f() {} }), /could not be cloned/)
})
