/**
 * Runs the app's own modules (src/**) in Node, for tests of what only shows
 * when they work together (the player with its engines and the ads, a page's
 * reads and its changes). Imported before any of them, it stands in for what
 * they are used to:
 *
 * - Vite: imports without an extension, TypeScript that has to be rewritten
 *   (not only stripped), JSON, `import.meta.env`, workers;
 * - the web view: window, document, localStorage, an audio element;
 * - Rust: `rust.on(command, answer)` answers a command, `rust.emit(event,
 *   payload)` sends one of its events. A command without an answer gets null.
 */
import { registerHooks, stripTypeScriptTypes } from "node:module"
import { existsSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const SRC = new URL("../../src/", import.meta.url).href

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith("?worker")) return { url: "test:worker", shortCircuit: true }
    if (specifier.startsWith(".") && context.parentURL?.startsWith(SRC)) {
      for (const ext of [".ts", ".tsx"]) {
        const url = new URL(specifier + ext, context.parentURL)
        if (existsSync(url)) return { url: url.href, shortCircuit: true }
      }
    }
    return next(specifier, context)
  },
  load(url, context, next) {
    if (url === "test:worker") return { format: "module", source: "export default class {}", shortCircuit: true }
    if (!url.startsWith(SRC)) return next(url, context)
    const text = readFileSync(fileURLToPath(url), "utf8")
    if (url.endsWith(".json")) return { format: "module", source: `export default ${text}`, shortCircuit: true }
    const source = stripTypeScriptTypes(text, { mode: "transform" }).replaceAll("import.meta.env", "({ DEV: false })").replaceAll("import.meta.glob", "(() => ({}))")
    return { format: "module", source, shortCircuit: true }
  },
})

// ── Rust ─────────────────────────────────────────────────────────────────────

type Answer = (args: any) => unknown
const answers = new Map<string, Answer>()
const callbacks = new Map<number, (event: unknown) => void>()
const events = new Map<string, number[]>()
let lastId = 0

export const rust = {
  /** Every command the app sent, in order (the diagnostic log's aside). */
  calls: [] as { cmd: string; args: any }[],
  on(cmd: string, answer: Answer) {
    answers.set(cmd, answer)
  },
  emit(event: string, payload: unknown) {
    for (const id of events.get(event) ?? []) callbacks.get(id)?.({ event, id, payload })
  },
}

async function invoke(cmd: string, args: any): Promise<unknown> {
  if (cmd === "plugin:event|listen") {
    events.set(args.event, [...(events.get(args.event) ?? []), args.handler])
    return args.handler
  }
  if (cmd !== "dev_log") rust.calls.push({ cmd, args })
  return (await answers.get(cmd)?.(args)) ?? null
}

// ── The web view ─────────────────────────────────────────────────────────────

class MemoryStorage {
  private map = new Map<string, string>()
  get length() {
    return this.map.size
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null
  }
  getItem(k: string) {
    return this.map.get(k) ?? null
  }
  setItem(k: string, v: string) {
    this.map.set(k, String(v))
  }
  removeItem(k: string) {
    this.map.delete(k)
  }
}

/** An <audio> element that plays nothing by itself; a test ends it with `finish()`. */
export class FakeAudio extends EventTarget {
  static made: FakeAudio[] = []
  src = ""
  paused = true
  currentTime = 0
  duration = NaN
  volume = 1
  error = null
  buffered = { length: 0 }
  constructor() {
    super()
    FakeAudio.made.push(this)
  }
  canPlayType() {
    return "probably"
  }
  hasAttribute(name: string) {
    return name === "src" && !!this.src
  }
  removeAttribute(name: string) {
    if (name === "src") this.src = ""
  }
  load() {}
  async play() {
    this.paused = false
    this.dispatchEvent(new Event("play"))
  }
  pause() {
    if (this.paused) return
    this.paused = true
    this.dispatchEvent(new Event("pause"))
  }
  finish() {
    this.paused = true
    this.dispatchEvent(new Event("ended"))
  }
}

// The app's own clocks never keep a finished test running.
const every = globalThis.setInterval
globalThis.setInterval = ((...args: Parameters<typeof every>) => every(...args).unref()) as typeof every

const win = new EventTarget()
const doc = Object.assign(new EventTarget(), { hidden: false, documentElement: { dataset: {}, lang: "", dir: "" }, createElement: () => new FakeAudio() })
const define = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
define("localStorage", new MemoryStorage())
define("navigator", { onLine: true, language: "en", languages: ["en"], userAgent: "test", platform: "test" })
define("document", doc)
define("Audio", FakeAudio)
define("location", { hash: "", pathname: "/" })
define("window", globalThis)
Object.assign(globalThis, {
  addEventListener: win.addEventListener.bind(win),
  removeEventListener: win.removeEventListener.bind(win),
  dispatchEvent: win.dispatchEvent.bind(win),
  __TAURI_INTERNALS__: {
    invoke,
    metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main", windowLabel: "main" } },
    transformCallback(fn: (event: unknown) => void) {
      callbacks.set(++lastId, fn)
      return lastId
    },
    unregisterCallback: (id: number) => callbacks.delete(id),
    convertFileSrc: (path: string, protocol = "asset") => `${protocol}://localhost/${encodeURIComponent(path)}`,
  },
  __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
})

// ── For the tests ────────────────────────────────────────────────────────────

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Waits until `ready` says so (at most `ms`, long enough for a busy build machine); fails with `what` otherwise. */
export async function until(ready: () => unknown, what: string, ms = 10_000): Promise<void> {
  for (const end = Date.now() + ms; !ready(); await sleep(5)) if (Date.now() > end) throw new Error(`waited in vain: ${what}`)
}
