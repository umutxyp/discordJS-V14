import { createStore } from "./store"
import { devlog } from "./devlog"
import { setMemoryLimit } from "./cache"
import { FrameWatch, tierFor, type DeviceInfo, type PowerTier } from "./power-core"

/**
 * The device's power tier (power-core.ts), on `<html data-power>` for the
 * styles and in `powerStore` for the code. Read once at start from what the
 * device has; a device seen struggling (the cover's frames coming late, long
 * stalls of the page) goes to "lite" for the rest of the session.
 */
export const powerStore = createStore<PowerTier>("normal")

let fixed = false
/** Answers the page keeps in memory (cache.ts), by tier. */
const CACHE_ENTRIES: Record<PowerTier, number> = { lite: 120, normal: 300, rich: 600 }

function apply(tier: PowerTier, why: string) {
  if (powerStore.get() === tier) return
  powerStore.set(tier)
  setMemoryLimit(CACHE_ENTRIES[tier])
  if (typeof document !== "undefined") document.documentElement.dataset.power = tier
  devlog.info("power:", tier, `(${why})`)
}

/** The device is struggling: the light version from now on. */
export function struggling(why: string) {
  if (fixed) return
  fixed = true
  apply("lite", why)
}

const frames = new FrameWatch()
/** A frame of an animation meant to run at the screen's pace, `dtMs` after the last. */
export function watchFrame(dtMs: number) {
  if (!fixed && frames.frame(dtMs)) struggling("frames came late")
}

async function start() {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return
  const { ipc } = await import("./ipc")
  const info = await ipc.deviceInfo().catch(() => null)
  const device: DeviceInfo = {
    threads: info?.threads || navigator.hardwareConcurrency || 0,
    memoryMib: info?.memoryMib || 0,
  }
  if (!fixed) apply(tierFor(device), `${device.threads} threads, ${Math.round(device.memoryMib / 1024)} GiB`)
  watchStalls()
}

/**
 * Long stalls of the page (WebView2 reports them; the others do not): a few
 * of over 200 ms within a minute, once the start is over, mean the device is
 * struggling.
 */
function watchStalls() {
  if (typeof PerformanceObserver === "undefined" || !PerformanceObserver.supportedEntryTypes?.includes("longtask")) return
  const since = performance.now()
  let recent: number[] = []
  const observer = new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (e.startTime - since < 30_000 || e.duration < 200) continue
      recent = recent.filter((t) => e.startTime - t < 60_000)
      recent.push(e.startTime)
      if (recent.length >= 5) {
        observer.disconnect()
        struggling("the page stalled")
        return
      }
    }
  })
  observer.observe({ type: "longtask", buffered: false })
}

void start()
