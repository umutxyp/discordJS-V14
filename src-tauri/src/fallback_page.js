// Evaluated by the app (src/fallback.rs) in its hidden "fallback" window,
// which shows a plain static page of beatra.app.
//
// The last resort for playback. When the app cannot fetch a song itself (this
// network is being refused, say), the song plays in YouTube's embedded player
// instead, through YouTube's official IFrame Player API, so the listener never
// sits in silence. The embed sits on beatra.app, like Beatra's web player.
//
// The page has no way to reach the app: the window is granted no command. The
// app calls `__beatraFallback.command(json)`, which answers with the state.
;(() => {
  if (window.__beatraFallback) return
  if (window.top !== window || location.origin !== "https://beatra.app") return

  const STATES = { "-1": "loading", 0: "ended", 1: "playing", 2: "paused", 3: "buffering", 5: "paused" }
  const LOAD_TIMEOUT_MS = 20000
  let api = null
  let player = null
  let ready = false
  let current = null // { id, start, autoplay, since, wantPlay, error }
  let volume = 80

  /**
   * A same-origin child frame with untouched built-ins, where YouTube's API
   * runs: the app's own scripts (frozen prototypes, the IPC bridge) are in the
   * top frame only, and YouTube's code fails on a frozen Object.prototype.
   */
  function realm() {
    return new Promise((resolve, reject) => {
      const frame = document.createElement("iframe")
      frame.style.cssText = "position:absolute;width:320px;height:180px;border:0;left:-10000px;top:-10000px"
      const timer = setTimeout(() => reject(new Error("realm timed out")), 15000)
      frame.addEventListener(
        "load",
        () => {
          clearTimeout(timer)
          const w = frame.contentWindow
          if (!w) return reject(new Error("no realm"))
          // YouTube's player cannot run on frozen built-ins: say so plainly.
          if (w.Object.isFrozen(w.Object.prototype)) return reject(new Error("realm frozen"))
          resolve(w)
        },
        { once: true },
      )
      frame.src = `${location.pathname}?beatra-player=1`
      ;(document.body || document.documentElement).appendChild(frame)
    })
  }

  /** YouTube's IFrame API, loaded once into the clean frame: resolves to [YT, frame window]. */
  function loadApi() {
    if (!api) {
      api = realm()
        .then(
          (w) =>
            new Promise((resolve, reject) => {
              const timer = setTimeout(() => reject(new Error("api timed out")), 15000)
              w.onYouTubeIframeAPIReady = () => {
                clearTimeout(timer)
                resolve([w.YT, w])
              }
              const s = w.document.createElement("script")
              s.src = "https://www.youtube.com/iframe_api"
              s.onerror = () => reject(new Error("api unavailable"))
              ;(w.document.head || w.document.documentElement).appendChild(s)
            }),
        )
        .catch((e) => {
          api = null
          throw e
        })
    }
    return api
  }

  function create([YT, w]) {
    if (player && typeof player.destroy === "function") player.destroy()
    ready = false
    const doc = w.document
    const el = doc.createElement("div")
    ;(doc.body || doc.documentElement).appendChild(el)
    const c = current
    player = new YT.Player(el, {
      width: 320,
      height: 180,
      videoId: c.id,
      host: "https://www.youtube.com",
      playerVars: {
        autoplay: c.autoplay ? 1 : 0,
        controls: 0,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        playsinline: 1,
        rel: 0,
        start: Math.floor(c.start),
        origin: w.location.origin,
      },
      events: {
        onReady: () => {
          ready = true
          player.setVolume(volume)
          player.unMute()
          if (current && current.wantPlay) player.playVideo()
        },
        onError: (e) => {
          if (current) current.error = `yt ${e && e.data}`
        },
      },
    })
  }

  function load({ id, start, autoplay }) {
    if (typeof id !== "string" || !/^[\w-]{11}$/.test(id)) throw new Error("bad id")
    start = Number.isFinite(start) && start > 0 ? Math.min(start, 86400) : 0
    autoplay = autoplay !== false
    current = { id, start, autoplay, since: Date.now(), wantPlay: autoplay, error: null }
    if (player && ready) {
      // A player that is up switches songs in place.
      if (autoplay) player.loadVideoById({ videoId: id, startSeconds: start })
      else player.cueVideoById({ videoId: id, startSeconds: start })
      return
    }
    const c = current
    loadApi().then(
      (yt) => {
        if (current === c) create(yt)
      },
      (e) => {
        if (current === c) c.error = String(e.message || e)
      },
    )
  }

  function playingId() {
    try {
      const data = typeof player.getVideoData === "function" ? player.getVideoData() : null
      if (data && data.video_id) return data.video_id
      const url = typeof player.getVideoUrl === "function" ? player.getVideoUrl() : ""
      return new URL(url).searchParams.get("v") || null
    } catch {
      return null
    }
  }

  function state() {
    if (!current) return { state: "idle" }
    const base = { id: current.id }
    if (current.error) return { ...base, state: "error", error: current.error }
    const late = Date.now() - current.since > LOAD_TIMEOUT_MS
    if (!player || !ready) {
      if (late) return { ...base, state: "error", error: "no player" }
      return { ...base, state: "loading", position: current.start, duration: 0 }
    }
    const code = player.getPlayerState()
    let s = STATES[code] || "loading"
    const now = playingId()
    if (now && now !== current.id) s = "loading"
    if (s === "loading" && late) return { ...base, state: "error", error: "load timed out" }
    // The player can drop the play wish on load: keep it applied, and the volume.
    if (current.wantPlay && (code === 5 || code === -1) && Date.now() - current.since > 1500) player.playVideo()
    if (typeof player.getVolume === "function" && player.getVolume() !== volume) player.setVolume(volume)
    if (typeof player.isMuted === "function" && player.isMuted()) player.unMute()
    return {
      ...base,
      state: s,
      position: Number(player.getCurrentTime()) || 0,
      duration: Number(player.getDuration()) || 0,
    }
  }

  function command(cmd) {
    const p = ready ? player : null
    switch (cmd.kind) {
      case "load":
        load(cmd)
        break
      case "play":
        if (current) current.wantPlay = true
        if (p) p.playVideo()
        break
      case "pause":
        if (current) current.wantPlay = false
        if (p) p.pauseVideo()
        break
      case "seek":
        if (p && Number.isFinite(cmd.sec)) p.seekTo(Math.max(0, cmd.sec), true)
        break
      case "volume":
        if (Number.isFinite(cmd.value)) volume = Math.round(Math.max(0, Math.min(1, cmd.value)) * 100)
        if (p) p.setVolume(volume)
        break
      case "stop":
        current = null
        if (p) p.stopVideo()
        break
      case "state":
        break
      default:
        throw new Error("bad command")
    }
    return state()
  }

  Object.defineProperty(window, "__beatraFallback", {
    value: Object.freeze({
      command(json) {
        try {
          if (typeof json !== "string" || json.length > 512) throw new Error("bad command")
          return JSON.stringify(command(JSON.parse(json)))
        } catch (e) {
          return JSON.stringify({ state: "error", error: String((e && e.message) || e).slice(0, 200) })
        }
      },
    }),
  })
})()
