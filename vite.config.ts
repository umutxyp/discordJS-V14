import { defineConfig, type Plugin } from "vite"
import react from "@vitejs/plugin-react"

// Three pages, three windows: the app, the mini player, and the hidden stream
// resolver. Each gets only its own code, so the big YouTube client library
// (youtubei.js) never loads into the main window.
// The pages carry a strict Content-Security-Policy. Pictures load only through
// the app's own img: cache, which fetches from known image hosts alone, so no
// server-supplied address can reach an arbitrary host. The dev server alone
// needs more (React Fast Refresh's inline preamble, the HMR websocket, plain
// https pictures for the browser preview); this loosens it while serving and
// never touches a production build.
function devCsp(): Plugin {
  return {
    name: "beatra-dev-csp",
    apply: "serve",
    transformIndexHtml(html) {
      return html.replace(/content="([^"]*default-src[^"]*)"/, (_m, csp: string) => {
        const relaxed = csp
          .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
          .replace(/connect-src ([^;]*)/, "connect-src $1 ws://127.0.0.1:1420 http://127.0.0.1:1420")
          // The design preview in a plain browser has no img: scheme.
          .replace(/img-src ([^;]*)/, "img-src $1 https:")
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
    // The oldest web view Beatra supports: the WebKit of Safari 14 (macOS
    // 10.14.6 and 10.15 with Safari updates, README "Supported systems").
    // Newer syntax (class fields, private methods…) is rewritten for it, and
    // the CSS is minified for it too; missing built-ins come from src/compat.ts.
    // WebView2 (Windows) and WebKitGTK (Linux) are newer than this anyway.
    target: ["es2020", "safari14"],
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
