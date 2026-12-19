import { createStore } from "../store"

/**
 * Whether the import dialog (src/ui/ImportDialog.tsx) is open, and what it
 * was opened with. Any place in the app can open it with `openImport()`.
 */
export interface ImportRequest {
  /** A YouTube playlist link to start from (e.g. one pasted into Search). */
  url?: string
  /** Counts the openings, so the same link opened twice starts afresh. */
  seq: number
}

export const importStore = createStore<ImportRequest | null>(null)

let seq = 0

export function openImport(opts: { url?: string } = {}) {
  importStore.set({ url: opts.url, seq: ++seq })
}

export function closeImport() {
  importStore.set(null)
}
