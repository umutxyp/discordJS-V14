import { Innertube, Platform, UniversalCache } from "youtubei.js/web"
import { fetch as tauriFetch } from "@tauri-apps/plugin-http"
import { listen } from "@tauri-apps/api/event"
import { invoke } from "@tauri-apps/api/core"

/**
 * Hidden window that finds the audio stream of a YouTube upload.
 *
 * It runs youtubei.js (MIT) because YouTube's player script, which unscrambles
 * stream URLs, is JavaScript. The window can do nothing else: its only network
 * access is tauri-plugin-http scoped to YouTube's API hosts, and its only
 * command is extract_reply. The download itself happens in Rust.
 */

// YouTube's player script defines the signature functions; evaluate them here.
Platform.shim.eval = async (data: { output: string }, env: Record<string, string | undefined>) => {
  const props: string[] = []
  if (env.n) props.push(`n: exportedVars.nFunction(${JSON.stringify(env.n)})`)
  if (env.sig) props.push(`sig: exportedVars.sigFunction(${JSON.stringify(env.sig)})`)
  return new Function(`${data.output}\nreturn { ${props.join(", ")} }`)()
}

interface Request {
  id: number
  videoId: string
  prefer: "opus" | "aac"
  maxKbps?: number
}

/** Clients that hand out audio-only formats without signing in, best first. */
const CLIENTS = ["YTMUSIC", "IOS"] as const

/**
 * tauri-plugin-http adds an `Origin` naming this window (tauri://localhost,
 * http://tauri.localhost or the dev server) to every request. YouTube answers
 * a request from a foreign web origin with a 403 "Sorry..." page, while a
 * request with no Origin, like any native app sends, is served normally.
 * An empty Origin tells the plugin to leave the header out.
 */
const fetchWithoutOrigin = ((input: RequestInfo | URL, init?: RequestInit) => {
  const headers = new Headers(init?.headers)
  headers.set("Origin", "")
  return tauriFetch(input, { ...init, headers })
}) as typeof fetch

let yt: Promise<Innertube> | null = null
function session(): Promise<Innertube> {
  if (!yt) {
    yt = Innertube.create({
      fetch: fetchWithoutOrigin,
      cache: new UniversalCache(false),
      generate_session_locally: true,
      retrieve_player: true,
    }).catch((e) => {
      yt = null
      throw e
    })
  }
  return yt
}

async function resolve({ videoId, prefer, maxKbps = 0 }: Request) {
  const innertube = await session()
  const errors: string[] = []
  for (const client of CLIENTS) {
    try {
      const info = await innertube.getBasicInfo(videoId, { client })
      if (info.playability_status?.status !== "OK") {
        errors.push(`${client}: ${info.playability_status?.status ?? "unplayable"}`)
        continue
      }
      const all = (info.streaming_data?.adaptive_formats ?? []).filter((f) => f.has_audio && !f.has_video && f.content_length)
      // The plan's quality cap (kbps, 0 = none), with some slack for VBR; the lowest stream if none fits.
      const fits = maxKbps ? all.filter((f) => (f.bitrate ?? 0) <= maxKbps * 1150) : all
      const audio = fits.length ? fits : all.sort((a, b) => (a.bitrate ?? 0) - (b.bitrate ?? 0)).slice(0, 1)
      const wantWebm = prefer === "opus"
      const pick =
        audio.filter((f) => f.mime_type.includes(wantWebm ? "audio/webm" : "audio/mp4")).sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0] ??
        audio.filter((f) => f.mime_type.includes("audio/mp4")).sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0]
      if (!pick) {
        errors.push(`${client}: no audio`)
        continue
      }
      const url = await pick.decipher(innertube.session.player)
      return {
        url,
        mime: pick.mime_type.split(";")[0],
        contentLength: Number(pick.content_length),
        itag: pick.itag,
        bitrate: pick.bitrate ?? 0,
        loudnessDb: info.player_config?.audio_config?.loudness_db ?? null,
        durationSec: info.basic_info?.duration ?? null,
      }
    } catch (e) {
      errors.push(`${client}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  throw new Error(errors.join(" | ") || "unavailable")
}

void listen<Request>("extract:request", async ({ payload }) => {
  try {
    const stream = await resolve(payload)
    await invoke("extract_reply", { reply: { id: payload.id, stream } })
  } catch (e) {
    if (import.meta.env.DEV) console.error("[extractor]", payload.videoId, e)
    await invoke("extract_reply", { reply: { id: payload.id, error: e instanceof Error ? e.message : String(e) } })
  }
}).then(() => {
  void invoke("extract_reply", { reply: { id: 0, ready: true } })
  // Warm up the session so the first song doesn't wait for it.
  void session().catch(() => {})
})
