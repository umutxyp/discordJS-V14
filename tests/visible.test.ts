import { test } from "node:test"
import assert from "node:assert/strict"
import { whileVisible, type VisibilitySource } from "../src/lib/visible-core.ts"

/** A page whose visibility the test sets. */
class Page implements VisibilitySource {
  hidden = false
  private listeners = new Set<() => void>()
  addEventListener(_type: "visibilitychange", listener: () => void) {
    this.listeners.add(listener)
  }
  removeEventListener(_type: "visibilitychange", listener: () => void) {
    this.listeners.delete(listener)
  }
  setHidden(hidden: boolean) {
    this.hidden = hidden
    this.listeners.forEach((l) => l())
  }
  get listening() {
    return this.listeners.size
  }
}

/** A store's subscribe, and a way to say it changed. */
function source() {
  const listeners = new Set<() => void>()
  return {
    subscribe: (l: () => void) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    change: () => listeners.forEach((l) => l()),
    get count() {
      return listeners.size
    },
  }
}

test("changes reach the listener while the page shows", () => {
  const page = new Page()
  const s = source()
  let calls = 0
  whileVisible(s.subscribe, page)(() => calls++)
  s.change()
  s.change()
  assert.equal(calls, 2)
})

test("while hidden nothing is drawn; one catch-up as the page shows again", () => {
  const page = new Page()
  const s = source()
  let calls = 0
  whileVisible(s.subscribe, page)(() => calls++)
  page.setHidden(true)
  for (let i = 0; i < 40; i++) s.change()
  assert.equal(calls, 0)
  page.setHidden(false)
  assert.equal(calls, 1)
  // Showing again with nothing new: no extra redraw.
  page.setHidden(true)
  page.setHidden(false)
  assert.equal(calls, 1)
})

test("unsubscribing lets go of the store and of the page", () => {
  const page = new Page()
  const s = source()
  const off = whileVisible(s.subscribe, page)(() => {})
  assert.equal(s.count, 1)
  assert.equal(page.listening, 1)
  off()
  assert.equal(s.count, 0)
  assert.equal(page.listening, 0)
})

test("without a page (no document) the store's own subscribe is used", () => {
  const s = source()
  assert.equal(whileVisible(s.subscribe, undefined), s.subscribe)
})
