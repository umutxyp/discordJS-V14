// First: freezes Object.prototype in this page's top frame (see harden.ts).
import "../harden"
// Then: the built-ins older web views lack (see compat.ts).
import "../compat"
import { installDevLog } from "../lib/devlog"
import { Innertube, Platform, UniversalCache } from "youtubei.js/web"
import { listen } from "@tauri-apps/api/event"
import { invoke } from "@tauri-apps/api/core"
import { ATTESTED_CLIENTS, PLAIN_CLIENT, clientOrder, isPlainUrl, pickAudio, type Candidate } from "./pick"

// The resolver's own errors (warm-up, attestation) belong in the troubleshooting log too.
installDevLog()

/**
 * Hidden window that finds the audio stream of a YouTube upload.
 *
 * It runs youtubei.js (MIT). First it asks as YouTube's visionOS app, whose
 * stream URLs are plain and download in full with no token (see pick.ts): one
 * request, no attestation. When that fails, the web clients follow; there
 * YouTube's player script, which unscrambles stream URLs, is JavaScript, and
 * YouTube serves only the first ~1 MB of a song
 * unless the stream URL carries a proof-of-origin token minted for that very
 * video. The key to mint them comes from YouTube's attestation (BotGuard),
 * which only answers code running on a youtube.com page — so the app runs it
 * in a hidden window of its own showing a plain YouTube page (see
 * src-tauri/src/attest.rs), as YouTube's own web player does: on this device,
 * from this device's IP. This window fetches the challenge and asks for the
 * tokens (attest_call). Nothing is shared between users and the Beatra server
 * is never involved.
 *
 * The window can do nothing else: its only network access is yt_fetch
 * (YouTube's API hosts only, see src-tauri/src/ytfetch.rs), and its only other
 * commands are extract_reply and attest_call. It never sees the Beatra account token. The download itself
 * happens in Rust. When no token can be had, it says so ("no_pot") at once,
 * and the player plays the song another way instead of stopping after a minute.
 */

interface Request {
  id: number
  videoId: string
  prefer: "opus" | "aac"
  maxKbps?: number
  /** A URL from before was refused: new sessions (see resetSessions). */
  fresh?: boolean
  /** The client whose URL was refused: not asked this time. */
  skip?: string | null
  /** The stream a download already began with, to carry on with (see pickAudio). */
  itag?: number | null
  size?: number | null
}

interface YtAnswer {
  status: number
  url: string
  headers: [string, string][]
  body: string
}

function toBase64(bytes: Uint8Array): string {
  let text = ""
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

function fromBase64(text: string): Uint8Array {
  const raw = atob(text)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

/**
 * fetch for youtubei.js, done by the app (yt_fetch): YouTube's API hosts only.
 * Like any native app it sends no Origin (YouTube refuses a foreign web
 * origin) and no cookies.
 */
const ytFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const req = input instanceof Request ? input : null
  const url = req ? req.url : input instanceof URL ? input.href : String(input)
  const method = (init?.method ?? req?.method ?? "GET").toUpperCase()
  const headers = new Headers(req?.headers)
  new Headers(init?.headers).forEach((value, name) => headers.set(name, value))
  let body: Uint8Array | null = null
  if (init?.body != null) body = new Uint8Array(await new Response(init.body).arrayBuffer())
  else if (req?.body && method === "POST") body = new Uint8Array(await req.clone().arrayBuffer())
  const answer = await invoke<YtAnswer>("yt_fetch", {
    request: { url, method, headers: [...headers], body: body && body.length ? toBase64(body) : null },
  })
  const empty = method === "HEAD" || [101, 204, 205, 304].includes(answer.status)
  const res = new Response(empty ? null : (fromBase64(answer.body) as BlobPart), { status: answer.status, headers: answer.headers })
  Object.defineProperty(res, "url", { value: answer.url })
  return res
}) as typeof fetch

// ── a clean JavaScript world for YouTube's player script ─────────────────────

let realmWindow: Window | null = null

/**
 * A blank same-origin frame: a JavaScript world of its own, with untouched
 * built-ins. The app's own pages are hardened (frozen prototypes), which
 * YouTube's player script does not expect; it runs here instead.
 */
function cleanRealm(): Window {
  if (realmWindow) return realmWindow
  const frame = document.createElement("iframe")
  frame.setAttribute("aria-hidden", "true")
  frame.style.cssText = "position:absolute;width:0;height:0;border:0;left:-9999px;top:-9999px"
  frame.srcdoc = "<!DOCTYPE html><html><head></head><body></body></html>"
  document.body.appendChild(frame)
  const w = frame.contentWindow
  if (!w) throw new Error("no frame")
  // YouTube's player script cannot run on frozen built-ins: say so plainly.
  if ((w as unknown as { Object: ObjectConstructor }).Object.isFrozen((w as unknown as { Object: ObjectConstructor }).Object.prototype)) throw new Error("clean realm frozen")
  realmWindow = w
  return w
}

// YouTube's player script defines the signature functions; evaluate them in the clean world.
Platform.shim.eval = async (data: { output: string }, env: Record<string, string | undefined>) => {
  const props: string[] = []
  if (env.n) props.push(`n: exportedVars.nFunction(${JSON.stringify(env.n)})`)
  if (env.sig) props.push(`sig: exportedVars.sigFunction(${JSON.stringify(env.sig)})`)
  const F = (cleanRealm() as unknown as { Function: FunctionConstructor }).Function
  return new F(`${data.output}\nreturn { ${props.join(", ")} }`)()
}

// ── proof-of-origin tokens (minted by the app, see src-tauri/src/attest.rs) ──

type AttestRequest =
  | { kind: "attest"; program: string; globalName: string; interpreterUrl?: string; interpreterJs?: string }
  | { kind: "mint"; binding: string }

function attestCall(request: AttestRequest): Promise<{ ttl?: number; token?: string }> {
  return invoke("attest_call", { request })
}

// ── attestation: once per ~12 hours ──────────────────────────────────────────

interface Attestation {
  visitorData: string
  /** When to attest again (ms since epoch). */
  renewAt: number
}

let attestation: Attestation | null = null
let attestInflight: Promise<Attestation> | null = null

async function runAttestation(): Promise<Attestation> {
  // A session gives a real visitorData and the attestation challenge.
  const bare = await Innertube.create({ fetch: ytFetch, retrieve_player: false })
  const visitorData = bare.session.context.client.visitorData
  if (!visitorData) throw new Error("no visitor data")
  const challenge = await bare.getAttestationChallenge("ENGAGEMENT_TYPE_UNBOUND")
  const bg = challenge?.bg_challenge
  if (!bg?.program || !bg.global_name) throw new Error("no challenge")

  // The VM script: inline when YouTube sends it, otherwise its URL (www.google.com/js/).
  const interpreterJs = bg.interpreter_url?.private_do_not_access_or_else_safe_script_wrapped_value || undefined
  const interpreterUrl = bg.interpreter_url?.private_do_not_access_or_else_trusted_resource_url_wrapped_value || undefined
  if (!interpreterJs && !interpreterUrl) throw new Error("no vm")

  const result = await attestCall({ kind: "attest", program: bg.program, globalName: bg.global_name, interpreterUrl, interpreterJs })
  // Renew a few minutes before the key runs out (12 h is usual), at least every 10 min.
  const ttlSec = Math.max(600, (result.ttl ?? 3600) - 300)
  if (import.meta.env.DEV) console.warn("[extractor] attested; renew in", Math.round(ttlSec / 60), "min")
  return { visitorData, renewAt: Date.now() + ttlSec * 1000 }
}

function ensureAttestation(force = false): Promise<Attestation> {
  if (!force && attestation && attestation.renewAt > Date.now()) return Promise.resolve(attestation)
  if (!attestInflight) {
    attestInflight = runAttestation()
      .then((a) => {
        if (attestation?.visitorData !== a.visitorData) yt = null
        attestation = a
        return a
      })
      .finally(() => {
        attestInflight = null
      })
  }
  return attestInflight
}

/** A token for this one video, for the stream URL's `pot`. */
async function tokenFor(videoId: string): Promise<string> {
  await ensureAttestation()
  const mint = () => attestCall({ kind: "mint", binding: videoId }).catch(() => ({}) as { token?: string })
  let r = await mint()
  if (!r.token) {
    // The page may have been reloaded or the key expired: attest again, once.
    await ensureAttestation(true).catch(() => undefined)
    r = await mint()
  }
  if (!r.token) throw new Error("no_pot")
  return r.token
}

// ── the YouTube sessions ─────────────────────────────────────────────────────

/**
 * The plain session: a visitor of its own from YouTube (sw.js_data; one made
 * up locally is asked to sign in), no player script, no attestation. It asks
 * as YouTube's visionOS app, whose stream URLs download in full as they are.
 */
let plain: Promise<Innertube> | null = null
function plainSession(): Promise<Innertube> {
  if (!plain) {
    plain = Innertube.create({
      fetch: ytFetch,
      cache: new UniversalCache(false),
      enable_session_cache: false,
      retrieve_player: false,
      retrieve_innertube_config: false,
      // A visitor YouTube issued, or none: not a made-up one.
      fail_fast: true,
    }).catch((e) => {
      plain = null
      throw e
    })
  }
  return plain
}

/** The attested session, for the fallback clients. */
let yt: Promise<Innertube> | null = null
function session(): Promise<Innertube> {
  if (!yt) {
    yt = ensureAttestation()
      .then((a) =>
        Innertube.create({
          fetch: ytFetch,
          cache: new UniversalCache(false),
          // The same visitor the attestation was made for.
          visitor_data: a.visitorData,
          retrieve_player: true,
        }),
      )
      .catch((e) => {
        yt = null
        throw e
      })
  }
  return yt
}

/**
 * A stream URL was refused: start over with a new visitor and a fresh player
 * script, at most every 20 s (a burst of refusals is not a reason to hammer
 * YouTube for sessions).
 */
const RESET_EVERY_MS = 20_000
let lastReset = 0
function resetSessions(): boolean {
  const now = Date.now()
  if (now - lastReset < RESET_EVERY_MS) return false
  lastReset = now
  plain = null
  yt = null
  return true
}

type BasicInfo = Awaited<ReturnType<Innertube["getBasicInfo"]>>
type Format = NonNullable<NonNullable<BasicInfo["streaming_data"]>["adaptive_formats"]>[number]
type Pickable = Candidate & { format: Format }

function candidates(info: BasicInfo, plainOnly: boolean): Pickable[] {
  return (info.streaming_data?.adaptive_formats ?? [])
    .filter((f) => f.has_audio && !f.has_video)
    .map((f) => ({
      format: f,
      itag: f.itag,
      mime: f.mime_type,
      bitrate: f.bitrate ?? 0,
      contentLength: Number(f.content_length ?? 0),
      usable: plainOnly ? isPlainUrl(f.url) : !!(f.url || f.signature_cipher || f.cipher),
      drc: !!f.is_drc,
      original: f.audio_track ? !!(f.audio_track.audio_is_default || f.is_original) : null,
    }))
}

function unplayable(client: string, info: BasicInfo): string | null {
  const status = info.playability_status?.status
  if (status === "OK") return null
  const reason = info.playability_status?.reason ? ` (${String(info.playability_status.reason).slice(0, 80)})` : ""
  return `${client}: ${status ?? "unplayable"}${reason}`
}

function stream(info: BasicInfo, pick: Pickable, url: string, client: string) {
  const f = pick.format
  const loudness = info.player_config?.audio_config?.loudness_db ?? f.loudness_db ?? null
  return {
    url,
    mime: f.mime_type.split(";")[0],
    contentLength: pick.contentLength,
    itag: f.itag,
    bitrate: f.bitrate ?? 0,
    loudnessDb: typeof loudness === "number" ? loudness : null,
    durationSec: info.basic_info?.duration ?? (f.approx_duration_ms ? f.approx_duration_ms / 1000 : null),
    client,
  }
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** At most this long for the plain client before the attested ones are asked. */
const PLAIN_WAIT_MS = 6000

async function viaPlain(req: Request) {
  const work = (async () => {
    const innertube = await plainSession()
    const info = await innertube.getBasicInfo(req.videoId, { client: PLAIN_CLIENT })
    const bad = unplayable(PLAIN_CLIENT, info)
    if (bad) throw new Error(bad)
    const pick = pickAudio(candidates(info, true), { prefer: req.prefer, maxKbps: req.maxKbps ?? 0, itag: req.itag, size: req.size })
    if (!pick?.format.url) throw new Error(`${PLAIN_CLIENT}: no plain audio url`)
    return stream(info, pick, pick.format.url, PLAIN_CLIENT)
  })()
  let timer = 0
  const timeout = new Promise<never>((_, reject) => (timer = window.setTimeout(() => reject(new Error(`${PLAIN_CLIENT}: timeout`)), PLAIN_WAIT_MS)))
  try {
    return await Promise.race([work, timeout])
  } finally {
    clearTimeout(timer)
  }
}

async function viaAttested(req: Request, clients: string[]) {
  const [innertube, pot] = await Promise.all([session(), tokenFor(req.videoId)])
  const errors: string[] = []
  for (const client of clients) {
    try {
      const info = await innertube.getBasicInfo(req.videoId, { client: client as (typeof ATTESTED_CLIENTS)[number] })
      const bad = unplayable(client, info)
      if (bad) {
        errors.push(bad)
        continue
      }
      const pick = pickAudio(candidates(info, false), { prefer: req.prefer, maxKbps: req.maxKbps ?? 0, itag: req.itag, size: req.size })
      if (!pick) {
        errors.push(`${client}: no audio url`)
        continue
      }
      const url = new URL(await pick.format.decipher(innertube.session.player))
      url.searchParams.set("pot", pot)
      return stream(info, pick, url.toString(), client)
    } catch (e) {
      errors.push(`${client}: ${errorText(e)}`)
    }
  }
  throw new Error(errors.join(" | ") || "unavailable")
}

async function resolveOnce(req: Request) {
  const order = clientOrder(req.skip)
  const errors: string[] = []
  if (order.includes(PLAIN_CLIENT)) {
    try {
      return await viaPlain(req)
    } catch (e) {
      errors.push(errorText(e))
    }
  }
  const attested = order.filter((c) => c !== PLAIN_CLIENT)
  if (!attested.length) throw new Error(errors.join(" | ") || "unavailable")
  try {
    return await viaAttested(req, attested)
  } catch (e) {
    // "no_pot" stays as it is: the player knows it.
    if (e instanceof Error && e.message === "no_pot") throw e
    throw new Error([...errors, errorText(e)].join(" | "))
  }
}

async function resolve(req: Request) {
  if (req.fresh && resetSessions() && import.meta.env.DEV) console.warn("[extractor] new sessions after a refused stream URL")
  try {
    return await resolveOnce(req)
  } catch (first) {
    if (first instanceof Error && first.message === "no_pot") throw first
    // A fresh session (new player script, new visitor) and one more try.
    yt = null
    plain = null
    return resolveOnce(req)
  }
}

void listen<Request>("extract:request", async ({ payload }) => {
  try {
    const stream = await resolve(payload)
    await invoke("extract_reply", { reply: { id: payload.id, stream } })
  } catch (e) {
    if (import.meta.env.DEV) console.error("[extractor]", payload.videoId, e instanceof Error ? e.message : e)
    await invoke("extract_reply", { reply: { id: payload.id, error: e instanceof Error ? e.message : String(e) } })
  }
}).then(() => {
  void invoke("extract_reply", { reply: { id: 0, ready: true } })
  // Open the plain session now, so the first song doesn't wait for it; attest
  // too, so the fallback is ready when it is needed.
  void plainSession().catch((e) => {
    console.warn("[extractor] plain warm-up failed:", errorText(e))
  })
  void session().catch((e) => {
    console.warn("[extractor] warm-up failed:", e instanceof Error ? e.message : String(e))
  })
})
