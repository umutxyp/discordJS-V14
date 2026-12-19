// Evaluated by the app (src/attest.rs) in its hidden "attest" window, which
// shows https://www.youtube.com/robots.txt: a plain text page with no script
// of YouTube's own.
//
// YouTube serves a full song only to a client that shows a proof-of-origin
// token, and its attestation (BotGuard) hands out the key to mint those tokens
// only to code running on a youtube.com page, like YouTube's own web player.
// So the attestation runs here, on this device and from this device's IP.
// Nothing leaves the device but YouTube's own requests.
//
// The page has no way to reach the app: the window is granted no command at
// all. The app drives it by evaluating `__beatraAttest.start(...)` and reading
// the answer back with `__beatraAttest.poll(id)`. It does only two things:
// attest once (with the challenge the app hands it), then mint a token for a
// video ID when asked.
//
// The VM calls follow BgUtils by LuanRT (MIT): https://github.com/LuanRT/BgUtils
;(() => {
  if (window.__beatraAttest) return
  if (window.top !== window || location.origin !== "https://www.youtube.com" || location.pathname !== "/robots.txt") return

  // YouTube's public web key for its attestation API (it is in every YouTube page).
  const API_KEY = "AIzaSyDyT5W0Jh49F30Pqqtyfdf7pDLFKLJoAnw"
  const results = new Map()
  let mintCallback = null
  let realmPromise = null

  const withTimeout = (promise, ms, what) =>
    Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`${what} timed out`)), ms))])

  /**
   * A same-origin child frame with untouched built-ins for the VM: the app's
   * own scripts (frozen prototypes, the IPC bridge) are in the top frame only.
   */
  function realm() {
    if (!realmPromise) {
      realmPromise = withTimeout(
        new Promise((resolve, reject) => {
          const frame = document.createElement("iframe")
          frame.style.cssText = "position:absolute;width:0;height:0;border:0;left:-9999px;top:-9999px"
          frame.addEventListener("load", () => {
            const w = frame.contentWindow
            if (!w) return reject(new Error("no realm"))
            // BotGuard cannot run on frozen built-ins: say so plainly.
            if (w.Object.isFrozen(w.Object.prototype)) return reject(new Error("realm frozen"))
            resolve(w)
          }, { once: true })
          frame.src = "/robots.txt?beatra-realm=1"
          ;(document.body || document.documentElement).appendChild(frame)
        }),
        15000,
        "realm",
      ).catch((e) => {
        realmPromise = null
        throw e
      })
    }
    return realmPromise
  }

  function loadScript(win, src) {
    return withTimeout(
      new Promise((resolve, reject) => {
        const doc = win.document
        const s = doc.createElement("script")
        s.async = true
        s.onload = () => resolve()
        s.onerror = () => reject(new Error("vm script failed"))
        s.src = src
        ;(doc.head || doc.documentElement).appendChild(s)
      }),
      15000,
      "vm script",
    )
  }

  const b64ToBytes = (win, b64) => {
    const bin = atob(b64.replace(/-/g, "+").replace(/_/g, "/"))
    const out = new win.Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  }
  const bytesToB64url = (u8) => {
    let bin = ""
    for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i])
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_")
  }

  async function attest({ interpreterUrl, interpreterJs, program, globalName, requestKey }) {
    if (typeof program !== "string" || typeof globalName !== "string" || typeof requestKey !== "string") throw new Error("bad challenge")
    if (!/^[A-Za-z_$][\w$]{0,63}$/.test(globalName)) throw new Error("bad global name")
    mintCallback = null
    const win = await realm()
    if (!win[globalName]) {
      if (typeof interpreterJs === "string" && interpreterJs) new win.Function(interpreterJs)()
      else if (typeof interpreterUrl === "string" && /^https:\/\/www\.google\.com\/js\//.test(interpreterUrl)) await loadScript(win, interpreterUrl)
      else throw new Error("no vm")
    }
    const vm = win[globalName]
    if (!vm || typeof vm.a !== "function") throw new Error("vm unavailable")

    let resolveFns
    const fnsReady = new Promise((resolve) => (resolveFns = resolve))
    const setup = (asyncSnapshot, shutdown, passEvent, checkCamera) => resolveFns({ asyncSnapshot, shutdown, passEvent, checkCamera })
    const noop = () => {}
    vm.a(program, setup, true, undefined, noop, [[], []], undefined, false, [noop, noop, noop, noop, noop])
    const { asyncSnapshot } = await withTimeout(fnsReady, 10000, "vm setup")
    if (typeof asyncSnapshot !== "function") throw new Error("no snapshot function")

    const webPoSignalOutput = new win.Array()
    const botguardResponse = await withTimeout(
      new Promise((resolve) => asyncSnapshot((response) => resolve(response), [undefined, undefined, webPoSignalOutput, undefined])),
      15000,
      "snapshot",
    )
    if (typeof botguardResponse !== "string" || !botguardResponse) throw new Error("no botguard response")

    // Same origin as this page: the request YouTube's own player makes.
    const res = await withTimeout(
      fetch("/api/jnn/v1/GenerateIT", {
        method: "POST",
        headers: { "content-type": "application/json+protobuf", "x-goog-api-key": API_KEY, "x-user-agent": "grpc-web-javascript/0.1" },
        body: JSON.stringify([requestKey, botguardResponse]),
      }),
      15000,
      "integrity",
    )
    if (!res.ok) throw new Error(`integrity ${res.status}`)
    const it = await res.json()
    const integrityToken = Array.isArray(it) && typeof it[0] === "string" ? it[0] : ""
    if (!integrityToken) throw new Error(Array.isArray(it) && typeof it[3] === "string" ? "fallback only" : "no integrity token")

    const getMinter = webPoSignalOutput[0]
    if (typeof getMinter !== "function") throw new Error("no minter")
    const callback = await withTimeout(Promise.resolve(getMinter(b64ToBytes(win, integrityToken))), 10000, "minter")
    if (typeof callback !== "function") throw new Error("minter failed")
    mintCallback = { fn: callback, win }
    return { ttl: typeof it[1] === "number" ? it[1] : 3600 }
  }

  async function mint(binding) {
    if (!mintCallback) throw new Error("not attested")
    if (typeof binding !== "string" || !/^[\w-]{1,128}$/.test(binding)) throw new Error("bad binding")
    const { fn, win } = mintCallback
    const result = await withTimeout(Promise.resolve(fn(new win.TextEncoder().encode(binding))), 10000, "mint")
    if (!result || typeof result.length !== "number" || !result.length) throw new Error("mint failed")
    return bytesToB64url(result)
  }

  const run = async (id, kind, args) => {
    try {
      if (kind === "attest") results.set(id, { ok: true, ...(await attest(args)) })
      else if (kind === "mint") results.set(id, { ok: true, token: await mint(args && args.binding) })
      else results.set(id, { ok: false, error: "bad kind" })
    } catch (e) {
      results.set(id, { ok: false, error: String((e && e.message) || e).slice(0, 200) })
    }
  }

  Object.defineProperty(window, "__beatraAttest", {
    value: Object.freeze({
      start(id, kind, argsJson) {
        if (typeof id !== "number" || typeof kind !== "string" || typeof argsJson !== "string") return "bad"
        let args
        try {
          args = JSON.parse(argsJson)
        } catch {
          return "bad"
        }
        void run(id, kind, args)
        return "ok"
      },
      poll(id) {
        const r = results.get(id)
        if (!r) return ""
        results.delete(id)
        return JSON.stringify(r)
      },
    }),
  })
})()
