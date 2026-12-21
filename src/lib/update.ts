import { listen } from "@tauri-apps/api/event"
import { invoke } from "@tauri-apps/api/core"
import { createStore } from "./store"

/** Mirrors src-tauri/src/updater.rs: checks, downloads and signature checks happen there. */
export interface UpdateStatus {
  phase: "idle" | "checking" | "upToDate" | "available" | "downloading" | "ready" | "error"
  current: string
  version: string | null
  notes: string | null
  progress: number | null
  error: "network" | "signature" | "install" | "unsupported" | null
  /** The package manager that updates this copy (Flatpak, Scoop, AUR, …): Beatra's own updater is off. */
  managed: string | null
}

export const RELEASES_URL = "https://github.com/umutxyp/beatra-player/releases/latest"

export const updateStore = createStore<UpdateStatus | null>(null)
/** The card was closed for this version (shown again for a newer one). */
export const updateDismissed = createStore<string | null>(null)
/**
 * The announced version (phase "available") whose card was closed with Later.
 * Kept across starts so it doesn't come back every time; a newer version is
 * announced again.
 */
const LATER_KEY = "beatra.update.later"
export const updateLater = createStore<string | null>(readLater())

function readLater(): string | null {
  try {
    return localStorage.getItem(LATER_KEY)
  } catch {
    return null
  }
}

export function remindLater(version: string) {
  updateLater.set(version)
  try {
    localStorage.setItem(LATER_KEY, version)
  } catch {
    // Storage unavailable: the card stays closed for this run only.
  }
}

/** The last check was asked for in Settings: its failure is shown even if it is only the network. */
let manual = false
export const updateManual = () => manual

listen<UpdateStatus>("update:status", (e) => updateStore.set(e.payload))
void invoke<UpdateStatus>("update_status").then((s) => updateStore.set(s), () => {})

export async function checkForUpdates(): Promise<void> {
  manual = true
  updateDismissed.set(null)
  await invoke("update_check").catch(() => {})
}

export const restartToUpdate = () => invoke("update_restart")
