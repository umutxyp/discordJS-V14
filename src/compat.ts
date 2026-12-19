/**
 * The few built-ins the app (and youtubei.js in the stream resolver) uses that
 * older web views lack. Beatra runs in the system's web view: on macOS 10.14
 * to 12 that is the WebKit of Safari 14 to 15, which predates them. Each is
 * added only where it is missing, so a current web view keeps its own.
 * Syntax is handled by the build (vite.config.ts: build.target); this file is
 * only for functions. Imported by every entry point right after harden.ts.
 */

type Writable = Record<string, unknown>

function define(target: object, name: string, value: unknown) {
  if (name in target) return
  // Like the built-ins themselves: writable, configurable, not enumerable.
  Object.defineProperty(target, name, { value, writable: true, configurable: true, enumerable: false })
}

function relativeIndex(length: number, index: number): number {
  const n = Math.trunc(Number(index)) || 0
  return n < 0 ? length + n : n
}

// Array/String/TypedArray.prototype.at (Safari 15.4)
function at(this: ArrayLike<unknown>, index: number) {
  const i = relativeIndex(this.length, index)
  return i < 0 || i >= this.length ? undefined : this[i]
}
define(Array.prototype, "at", at)
define(String.prototype, "at", function (this: string, index: number) {
  return at.call(String(this), index)
})
define(Object.getPrototypeOf(Int8Array.prototype) as object, "at", at)

// Array.prototype.findLast / findLastIndex (Safari 15.4)
define(Array.prototype, "findLastIndex", function <T>(this: T[], test: (v: T, i: number, a: T[]) => unknown, thisArg?: unknown) {
  for (let i = this.length - 1; i >= 0; i--) if (test.call(thisArg, this[i], i, this)) return i
  return -1
})
define(Array.prototype, "findLast", function <T>(this: T[], test: (v: T, i: number, a: T[]) => unknown, thisArg?: unknown) {
  for (let i = this.length - 1; i >= 0; i--) if (test.call(thisArg, this[i], i, this)) return this[i]
  return undefined
})

// String.prototype.isWellFormed (Safari 16.4): no lone surrogate.
define(String.prototype, "isWellFormed", function (this: string) {
  return !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(String(this))
})

// crypto.randomUUID (Safari 15.4): a version 4 UUID from the system's secure random source.
if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
  define(crypto, "randomUUID", function () {
    const b = crypto.getRandomValues(new Uint8Array(16))
    b[6] = (b[6] & 0x0f) | 0x40
    b[8] = (b[8] & 0x3f) | 0x80
    const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
  })
}

// structuredClone (Safari 15.4), for the data the app and youtubei.js clone:
// plain objects and arrays, dates, regular expressions, maps, sets, binary data;
// shared and circular references are kept. Anything else (a function, a DOM
// node) fails as the real one does.
if (typeof globalThis.structuredClone !== "function") {
  const clone = (value: unknown, seen: Map<object, unknown>): unknown => {
    if (typeof value !== "object" || value === null) {
      if (typeof value === "function" || typeof value === "symbol") throw new DOMException("could not be cloned", "DataCloneError")
      return value
    }
    const known = seen.get(value)
    if (known !== undefined) return known
    if (value instanceof Date) return new Date(value.getTime())
    if (value instanceof RegExp) return new RegExp(value.source, value.flags)
    if (value instanceof ArrayBuffer) {
      const copy = value.slice(0)
      seen.set(value, copy)
      return copy
    }
    if (ArrayBuffer.isView(value)) {
      const Ctor = (value as unknown as { constructor: new (b: ArrayBuffer, o: number, l: number) => ArrayBufferView }).constructor
      const buffer = clone(value.buffer, seen) as ArrayBuffer
      const length = value instanceof DataView ? value.byteLength : (value as unknown as { length: number }).length
      const copy = new Ctor(buffer, value.byteOffset, length)
      seen.set(value, copy)
      return copy
    }
    if (value instanceof Map) {
      const copy = new Map()
      seen.set(value, copy)
      value.forEach((v, k) => copy.set(clone(k, seen), clone(v, seen)))
      return copy
    }
    if (value instanceof Set) {
      const copy = new Set()
      seen.set(value, copy)
      value.forEach((v) => copy.add(clone(v, seen)))
      return copy
    }
    if (value instanceof Error) {
      const copy = new Error(value.message)
      copy.name = value.name
      seen.set(value, copy)
      return copy
    }
    const proto = Object.getPrototypeOf(value)
    if (Array.isArray(value)) {
      const copy: unknown[] = []
      seen.set(value, copy)
      for (let i = 0; i < value.length; i++) copy[i] = clone(value[i], seen)
      return copy
    }
    if (proto !== Object.prototype && proto !== null && typeof Node !== "undefined" && value instanceof Node)
      throw new DOMException("could not be cloned", "DataCloneError")
    // Any other object is cloned as the real one does it: its own enumerable
    // properties, into a plain object.
    const copy: Writable = {}
    seen.set(value, copy)
    for (const key of Object.keys(value)) copy[key] = clone((value as Writable)[key], seen)
    return copy
  }
  define(globalThis, "structuredClone", (value: unknown) => clone(value, new Map()))
}

export {}
