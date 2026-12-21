/**
 * Playlist names, as beatra.app accepts them (website lib/nameFilter.ts, kept in
 * step with the bot): letters and digits of any script with their combining
 * marks, spaces and the punctuation real names use. Links, mentions, markup,
 * emoji and swear words are refused there.
 */
const ALLOWED = /[\p{L}\p{M}\p{N}\s\-–—_'’.,…()&!¡?¿+#%/:"]/u

/**
 * A name brought in from somewhere else (a Spotify, Deezer or Apple Music
 * playlist, a file) made acceptable: anything beatra.app would refuse (emoji,
 * symbols) becomes a space, spaces are folded, at most 100 characters.
 * Empty when nothing usable is left.
 */
export function tidyPlaylistName(raw: string | null | undefined): string {
  let out = ""
  for (const ch of String(raw ?? "").normalize("NFC")) out += ALLOWED.test(ch) ? ch : " "
  return out.replace(/\s+/g, " ").trim().slice(0, 100).trim()
}

/** beatra.app refused the name itself (400 "Name …"), not the request. */
export function isPlaylistNameRejected(e: unknown): boolean {
  // Duck-typed (api.ts ApiError: status + data) so this file stays free of the IPC layer.
  const err = e as { status?: unknown; data?: { error?: unknown } } | null
  return !!err && err.status === 400 && /^name\b/i.test(String(err.data?.error ?? ""))
}
