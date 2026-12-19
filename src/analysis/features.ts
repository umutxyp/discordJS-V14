import { createStore } from "../lib/store"
import { ipc } from "../lib/ipc"
import type { AudioFeatures } from "./analyze"

/**
 * Tempo/key per song: measured on this computer while the song plays, kept
 * here (localStorage, newest 4000 songs), and shared with Beatra so the radio
 * can line up songs that fit together. Analysis runs in a worker.
 */

const STORAGE_KEY = "beatra.features.v1"
const LIMIT = 4000

type Stored = Record<string, AudioFeatures & { at: number }>

function load(): Stored {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}")
    // Anything but an object ("null", a list) would break every later read.
    return stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as Stored) : {}
  } catch {
    return {}
  }
}

export const featuresStore = createStore<Stored>(load())

function save(all: Stored) {
  const entries = Object.entries(all)
  if (entries.length > LIMIT) {
    entries.sort((a, b) => b[1].at - a[1].at)
    all = Object.fromEntries(entries.slice(0, LIMIT))
  }
  featuresStore.set(all)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    /* storage full: keep in memory */
  }
}

export function featuresOf(videoId: string | null | undefined): AudioFeatures | null {
  return videoId ? featuresStore.get()[videoId] ?? null : null
}

let worker: Worker | null = null
function getWorker() {
  if (!worker) {
    worker = new Worker(new URL("./analyze.worker.ts", import.meta.url), { type: "module" })
    worker.onmessage = (e: MessageEvent<{ id: string; features?: AudioFeatures; error?: string }>) => {
      const { id, features } = e.data
      if (!features || !features.bpm) return
      save({ ...featuresStore.get(), [id]: { ...features, at: Date.now() } })
      void report(id, features)
    }
  }
  return worker
}

/** Hand a captured stretch of audio to the worker. */
export function analyzeCapture(msg: { id: string; rate: number; samples: Float32Array }) {
  getWorker().postMessage(msg, [msg.samples.buffer])
}

async function report(videoId: string, f: AudioFeatures) {
  try {
    await ipc.api("POST", "/api/desktop/v1/features", {
      body: { videoId, bpm: f.bpm, bpmConfidence: f.bpmConfidence, key: f.key, mode: f.mode, keyConfidence: f.keyConfidence, energyDb: f.energyDb },
    })
  } catch {
    /* best effort */
  }
}
