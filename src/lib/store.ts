import { useSyncExternalStore } from "react"
import { whileVisible } from "./visible-core"
import { appVisibility } from "./visibility"

/** A tiny observable value — enough state management for this app, no library. */
export interface Store<T> {
  get(): T
  set(next: T | ((prev: T) => T)): void
  subscribe(listener: () => void): () => void
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next) {
      const resolved = typeof next === "function" ? (next as (p: T) => T)(value) : next
      if (Object.is(resolved, value)) return
      value = resolved
      listeners.forEach((l) => l())
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export function useStore<T>(store: Store<T>): T
export function useStore<T, S>(store: Store<T>, select: (v: T) => S): S
export function useStore<T, S>(store: Store<T>, select?: (v: T) => S): T | S {
  return useSyncExternalStore(store.subscribe, () => (select ? select(store.get()) : store.get()))
}

// One subscription function per store, so React does not subscribe again on every render.
const visibleSubscriptions = new WeakMap<Store<unknown>, (listener: () => void) => () => void>()

/**
 * useStore for what only draws the screen and changes many times a second
 * (the song's clock): while the window is hidden it does not redraw, and it
 * catches up as the window shows again (see visible-core.ts). `select` should
 * return a value that changes only when the drawing does (a rounded number),
 * so the component redraws only then.
 */
export function useVisibleStore<T, S>(store: Store<T>, select: (v: T) => S): S {
  let subscribe = visibleSubscriptions.get(store as Store<unknown>)
  if (!subscribe) {
    subscribe = whileVisible(store.subscribe, typeof document === "undefined" ? undefined : appVisibility)
    visibleSubscriptions.set(store as Store<unknown>, subscribe)
  }
  return useSyncExternalStore(subscribe, () => select(store.get()))
}
