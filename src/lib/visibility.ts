import type { VisibilitySource } from "./visible-core"

/**
 * Whether anyone can see this window. `document.hidden` alone is not enough:
 * WebView2 (Windows) keeps reporting the page as visible while the window is
 * minimised or closed to the tray. So in the main window the app also tells
 * the page itself (src-tauri/src/windows.rs memory_follow, the
 * "window:visibility" event), and the page is hidden when either says so.
 *
 * While hidden, `<html data-app-hidden>` pauses every CSS animation (app.css),
 * and whatever only draws the screen waits (useVisibleStore, the cover's
 * beat, the pages' refreshes). The page's content stays as it is, so the
 * system's window previews keep showing it.
 */
class AppVisibility implements VisibilitySource {
  private native = false
  private was = false
  private readonly listeners = new Set<() => void>()

  constructor() {
    if (typeof document === "undefined") return
    this.was = document.hidden
    document.addEventListener("visibilitychange", () => this.changed())
    if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) void this.follow()
  }

  get hidden(): boolean {
    return this.native || (typeof document !== "undefined" && document.hidden)
  }

  addEventListener(_type: "visibilitychange", listener: () => void) {
    this.listeners.add(listener)
  }

  removeEventListener(_type: "visibilitychange", listener: () => void) {
    this.listeners.delete(listener)
  }

  private async follow() {
    const [{ getCurrentWindow }, { listen }, { ipc }] = await Promise.all([
      import("@tauri-apps/api/window"),
      import("@tauri-apps/api/event"),
      import("./ipc"),
    ])
    // Only the main window is told; the mini player follows document.hidden.
    if (getCurrentWindow().label !== "main") return
    await listen<boolean>("window:visibility", (e) => this.setNative(e.payload === true))
    this.setNative((await ipc.mainHidden().catch(() => false)) === true)
  }

  private setNative(hidden: boolean) {
    this.native = hidden
    this.changed()
  }

  private changed() {
    const now = this.hidden
    if (now === this.was) return
    this.was = now
    if (now) document.documentElement.dataset.appHidden = ""
    else delete document.documentElement.dataset.appHidden
    for (const listener of [...this.listeners]) listener()
  }
}

export const appVisibility: VisibilitySource = new AppVisibility()
