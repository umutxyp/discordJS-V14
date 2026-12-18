import { listen } from "@tauri-apps/api/event"
import { invoke } from "@tauri-apps/api/core"
import { createStore } from "./store"

/** Mirrors src-tauri/src/updater.rs: checks, downloads and signature checks happen there. */
export interface UpdateStatus {
  phase: "idle" | "checking" | "upToDate" | "downloading" | "ready" | "error"
  current: string
  version: string | null
  notes: string | null
  progress: number | null
  error: "network" | "signature" | "install" | "unsupported" | null
}

export const RELEASES_URL = "https://github.com/umutxyp/beatra-player/releases/latest"

export const updateStore = createStore<UpdateStatus | null>(null)
/** The card was closed for this version (shown again for a newer one). */
export const updateDismissed = createStore<string | null>(null)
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
