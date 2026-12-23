/**
 * Which of a song's streams to fetch (media_prepare's `prefer`). No imports,
 * so it can be tested on its own (tests/codec.test.ts).
 *
 * - The web engine: what the web view plays best (engine.ts preferredCodec).
 * - The native engine: Opus (WebM, YouTube's best stream, about 160 kbps at
 *   48 kHz) when it decodes Opus and the plan has no bitrate cap (Premium, or
 *   no Premium mode at all); AAC (128 kbps) otherwise, and for the rest of the
 *   session once an Opus file failed to decode.
 */
export function fetchCodec(o: {
  /** The native engine plays this session. */
  native: boolean
  /** It decodes Opus (audio_status) and no Opus file has failed it. */
  nativeOpus: boolean
  /** The plan's cap (plan.ts limits.maxBitrateKbps): null for none. */
  maxBitrateKbps: number | null
  /** What the web engine would take. */
  web: "opus" | "aac"
}): "opus" | "aac" {
  if (!o.native) return o.web
  return o.nativeOpus && o.maxBitrateKbps === null ? "opus" : "aac"
}

/** A native load failed on an Opus file: the player fetches the song again as AAC. */
export const OPUS_UNSUPPORTED = "opus_unsupported"
