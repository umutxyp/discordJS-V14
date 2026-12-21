import { ipc } from "./ipc"

/**
 * Lines for the diagnostic log behind Settings → Developer mode. They go to
 * the Rust side (devlog.rs), which cleans them (no tokens, no URL queries) and
 * keeps the last few thousand in memory and in beatra.log next to the app's
 * data, so a crash still leaves its log behind. Nothing is sent anywhere: the
 * person copies the log and sends it to us when something does not work.
 * Song titles and names of the listener's own files are never written here.
 *
 * Only the main window may write to it.
 */

type Level = "error" | "warn" | "info"

const MAX = 2000

function text(part: unknown): string {
  if (typeof part === "string") return part
  if (part instanceof Error) {
    const stack = part.stack?.split("\n").slice(1, 6).map((l) => l.trim()).join(" | ")
    return `${part.name}: ${part.message}${stack ? ` @ ${stack}` : ""}`
  }
  if (part === undefined) return "undefined"
  try {
    return JSON.stringify(part) ?? String(part)
  } catch {
    return String(part)
  }
}

function send(level: Level, parts: unknown[]) {
  let message = parts.map(text).join(" ")
  if (message.length > MAX) message = `${message.slice(0, MAX)}…`
  void ipc.devLog(level, message).catch(() => {})
}

export const devlog = {
  info: (...parts: unknown[]) => send("info", parts),
  warn: (...parts: unknown[]) => send("warn", parts),
  error: (...parts: unknown[]) => send("error", parts),
}

/** Where a URL points, without the rest of it. */
export function originOf(url: string): string {
  try {
    return url ? new URL(url).origin : "(none)"
  } catch {
    return "(invalid)"
  }
}

let installed = false

/** Uncaught errors, rejected promises and console warnings go to the log too. */
export function installDevLog() {
  if (installed) return
  installed = true
  window.addEventListener("error", (e) => {
    const where = e.filename ? ` at ${e.filename.split("/").pop()}:${e.lineno}:${e.colno}` : ""
    send("error", [`uncaught: ${e.message}${where}`, ...(e.error instanceof Error ? [e.error] : [])])
  })
  window.addEventListener("unhandledrejection", (e) => send("error", ["unhandled rejection:", e.reason]))
  for (const level of ["error", "warn"] as const) {
    const original = console[level].bind(console)
    console[level] = (...args: unknown[]) => {
      original(...args)
      send(level, ["console:", ...args])
    }
  }
  devlog.info("interface started:", navigator.userAgent)
}
