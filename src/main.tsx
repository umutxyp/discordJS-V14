// First: freezes Object.prototype in this page's top frame (see harden.ts).
import "./harden"
// Then: the built-ins older web views lack (see compat.ts).
import "./compat"
import "@fontsource-variable/inter"
import "./styles/app.css"
import { applyStoredAppearance, installAppearance } from "./lib/theme"

// The theme and accent last drawn, before anything is painted (src/lib/theme.ts).
applyStoredAppearance()

// The start-up runs in a function, not at the top level of the module: a
// top-level await is a syntax error in the web views of older systems
// (Safari before 15: macOS 10.14 to 11), which would leave the window blank.
async function start() {
  // Browser design preview (development only; see src/dev/preview.ts).
  if (import.meta.env.DEV && location.hash.startsWith("#preview") && !("__TAURI_INTERNALS__" in window)) {
    const { installPreview } = await import("./dev/preview")
    installPreview()
    document.documentElement.dataset.preview = ""
  }

  // The diagnostic log (Settings → Developer mode) hears about errors from the start.
  const { installDevLog } = await import("./lib/devlog")
  installDevLog()
  // The device's power tier, before anything is drawn (src/lib/power.ts).
  await import("./lib/power")

  const { createRoot } = await import("react-dom/client")
  const { App } = await import("./App")
  const { detectPlatform, loadSettings, refreshAuth } = await import("./lib/app")
  const { applyAudioSettings } = await import("./player/player")

  document.documentElement.dataset.platform = detectPlatform()
  // Design preview: ?platform=windows|linux|macos shows that system's look.
  if (import.meta.env.DEV && "preview" in document.documentElement.dataset) {
    const forced = new URLSearchParams(location.hash.split("?")[1] ?? "").get("platform")
    if (forced === "windows" || forced === "linux" || forced === "macos") document.documentElement.dataset.platform = forced
  }

  if (import.meta.env.DEV && "preview" in document.documentElement.dataset) {
    // #preview/<page>[/<extra>] opens that page, e.g. #preview/playlist, #preview/search/rain
    const [, page, extra] = location.hash.slice(1).split("?")[0].split("/")
    const { navigate } = await import("./lib/app")
    if (page === "playlist") navigate({ name: "playlist", id: "p0" })
    else if (page === "search") navigate({ name: "search", q: extra ? decodeURIComponent(extra) : undefined })
    else if (page === "release") navigate({ name: "release", id: extra || "1001" })
    else if (page === "artist") navigate({ name: "artist", id: extra || "a00000000000000000000001" })
    else if (page && page !== "welcome") navigate({ name: page } as never)
    // ?np=1 shows a song in the player bar (paused), for screenshots.
    if (new URLSearchParams(location.hash.split("?")[1] ?? "").get("np")) {
      const [{ playerStore, timeStore }, { api }] = await Promise.all([import("./player/player"), import("./lib/api")])
      const queue = await api.liked().catch(() => [])
      if (queue.length) {
        playerStore.set((s) => ({ ...s, queue, index: 0, duration: queue[0].duration, downloaded: 1 }))
        timeStore.set({ position: 83, duration: queue[0].duration })
      }
    }
  }

  // Scrolling is heard from the start: hover rests while the listener scrolls (src/lib/scrolling.ts).
  const { installScrollWatch } = await import("./lib/scrolling")
  installScrollWatch()
  // A clicking mouse wheel glides on macOS, as it does on the other systems (src/lib/wheel.ts).
  if (document.documentElement.dataset.platform === "macos") {
    const { installSmoothWheel } = await import("./lib/wheel")
    installSmoothWheel()
  }

  // The web view's own context menu (Reload, Inspect…) has no place in the app.
  // No browser menu on the app's own surfaces; text fields keep Copy and Paste.
  if (!import.meta.env.DEV)
    window.addEventListener("contextmenu", (e) => {
      if (!(e.target instanceof Element && e.target.closest("input, textarea, [contenteditable]"))) e.preventDefault()
    })

  void Promise.allSettled([loadSettings().then(applyAudioSettings), refreshAuth()]).then(async () => {
    // Settings decide the appearance from here on (with "From artwork", the playing song's cover).
    const [{ playerStore }, { settingsStore }] = await Promise.all([import("./player/player"), import("./lib/app")])
    const cover = () => {
      const s = playerStore.get()
      return s.index >= 0 ? (s.queue[s.index]?.artwork ?? null) : null
    }
    // Design preview: ?theme=light|system, ?accent=<preset>|artwork, ?compact=1 show that appearance.
    if (import.meta.env.DEV && "preview" in document.documentElement.dataset) {
      const q = new URLSearchParams(location.hash.split("?")[1] ?? "")
      const s = settingsStore.get()
      const theme = q.get("theme")
      if (s && (theme === "light" || theme === "dark" || theme === "system")) s.theme = theme
      if (s && q.get("accent")) s.accent = q.get("accent")!
      if (s && q.get("compact")) s.compactLists = true
    }
    installAppearance(settingsStore, { get: cover, subscribe: playerStore.subscribe })
    createRoot(document.getElementById("root")!).render(<App />)
    void import("./lib/deeplink").then((d) => d.installDeepLinks())
    // ListenBrainz, Last.fm and the now playing file: they report only while turned on.
    void import("./lib/integrations").then((m) => m.startIntegrations())
  })
}

void start()
