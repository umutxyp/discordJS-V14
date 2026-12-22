import { createStore } from "../lib/store"
import { ipc } from "../lib/ipc"
import type { AudioFeatures } from "./analyze"
// Vite's worker import: a module worker while developing, and in the built app
// a classic worker of one bundled file, which every web view can start (module
// workers need Safari 15 or newer; older macOS web views refuse them).
import AnalyzeWorker from "./analyze.worker.ts?worker"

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

/** A song is analysed once and the next comes minutes later: an idle worker (a thread and its heap) is let go. */
const WORKER_IDLE_MS = 20_000
let worker: Worker | null = null
let jobs = 0
let idleTimer: number | undefined
function getWorker() {
  if (!worker) {
    worker = new AnalyzeWorker()
    worker.onmessage = (e: MessageEvent<{ id: string; features?: AudioFeatures; error?: string }>) => {
      jobs = Math.max(0, jobs - 1)
      if (!jobs) letGoWhenIdle()
      const { id, features } = e.data
      if (!features || !features.bpm) return
      save({ ...featuresStore.get(), [id]: { ...features, at: Date.now() } })
      void report(id, features)
    }
  }
  return worker
}

function letGoWhenIdle() {
  clearTimeout(idleTimer)
  idleTimer = window.setTimeout(() => {
    if (jobs || !worker) return
    worker.terminate()
    worker = null
  }, WORKER_IDLE_MS)
}

/** Hand a captured stretch of audio to the worker. */
export function analyzeCapture(msg: { id: string; rate: number; samples: Float32Array }) {
  clearTimeout(idleTimer)
  jobs++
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
