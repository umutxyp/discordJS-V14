import { defineConfig, type Plugin } from "vite"
import react from "@vitejs/plugin-react"

// Three pages, three windows: the app, the mini player, and the hidden stream
// resolver. Each gets only its own code, so the big YouTube client library
// (youtubei.js) never loads into the main window.
// The pages carry a strict Content-Security-Policy. The dev server alone needs
// more (React Fast Refresh's inline preamble and the HMR websocket); this
// loosens it while serving and never touches a production build.
function devCsp(): Plugin {
  return {
    name: "beatra-dev-csp",
    apply: "serve",
    transformIndexHtml(html) {
      return html.replace(/content="([^"]*default-src[^"]*)"/, (_m, csp: string) => {
        const relaxed = csp
          .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
          .replace(/connect-src ([^;]*)/, "connect-src $1 ws://127.0.0.1:1420 http://127.0.0.1:1420")
        return `content="${relaxed}"`
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), devCsp()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: "127.0.0.1",
  },
  envPrefix: ["VITE_", "TAURI_ENV_"],
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      input: {
        main: new URL("index.html", import.meta.url).pathname,
        mini: new URL("mini.html", import.meta.url).pathname,
        extractor: new URL("extractor.html", import.meta.url).pathname,
      },
    },
  },
})
