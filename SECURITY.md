# Security policy

Please report vulnerabilities privately, not in public issues: use GitHub's
"Report a vulnerability" (Security → Advisories) on this repository. Include
the version, your OS, and steps to reproduce. We aim to reply within a few days.

In scope: this app (sign-in flow, token storage, IPC commands and window
capabilities, the media protocol, update/release artifacts) and the
`/api/desktop/v1/*` endpoints it uses.

Please don't test against other people's accounts, run automated scans against
beatra.app, or degrade the service for others.

## Design notes for reviewers

- Public OAuth client: no secret ships with the app. PKCE S256 and a
  127.0.0.1 loopback redirect with a random `state`; authorization codes are
  single-use and expire after two minutes.
- Access tokens (`bda_…`) live one hour, in memory only. Refresh tokens
  (`bdr_…`) live 60 days in the OS keychain, rotate on use, and are stored
  server-side only as SHA-256 hashes. Reuse of a rotated token revokes the
  whole token family.
- Web views: strict CSP (`connect-src` is IPC only, pictures only through the
  app's `img:` cache, no `https:` image sources). Each window has its own
  capability file with only the commands it needs; no capability grants
  anything to a remote URL. The app's windows may only show the app's own
  pages (navigation lock).
- Hidden stream resolver (`extractor`): runs the YouTube client library and
  alone allows `unsafe-eval`. It has its own storage (nothing the main window
  keeps is readable there), a navigation lock, and may call exactly three
  commands: `extract_reply`, `attest_call` and `yt_fetch`. `yt_fetch` is its
  only network access: https to three YouTube API hosts, redirects only
  between them, no cookies, no `Origin`, header filtering, size and time caps.
  It never sees the Beatra account token; the download itself happens in Rust
  and only from `*.googlevideo.com`.
- Hidden `attest` window: shows `https://www.youtube.com/robots.txt` (plain
  text, no YouTube script) so that YouTube's BotGuard attestation runs on a
  youtube.com origin, on this device and from its own IP; the proof-of-origin
  tokens it mints are bound to one video. It has no capabilities, may only
  show that page, and every value it hands back is re-validated in Rust.
- Hidden `fallback` window: the last resort when the app cannot fetch a song
  itself. It shows `https://beatra.app/robots.txt` and hosts YouTube's
  official embedded player there. No capabilities, a navigation allow-list
  (that page, YouTube embeds and the Google frames the player loads), and
  only known states and bounded numbers come back.
- `media:` protocol: serves only songs the app prepared, with safe range
  handling; the CORS grant goes only to the app's own origin, and requests
  from any other origin are refused.
- `api_request` accepts only allow-listed paths and bounded sizes. The
  account/API HTTP client follows redirects only within `beatra.app` (tokens
  travel in request bodies) and gives up after 30 seconds.
- Updates: checked, downloaded and verified in Rust by the Tauri updater
  against the minisign public key in `src-tauri/tauri.conf.json`, and the
  signature must carry the announced version (`requireSignedVersion`), so an
  old signed build cannot be passed off as a newer one. The private key exists
  only in this repository's Actions secrets and on the maintainer's machine.
  Release builds pin every action to a commit and keep building apart from
  signing: the app and its dependencies (npm packages, Rust crates and their
  build scripts) are compiled in a job that has no secret at all, and a
  separate job with the keys only packages and signs the compiled program,
  running no dependency code but the Tauri CLI (installed from the lockfile,
  install scripts off) and reading no cache. Releases are published as drafts
  and reach the update feed only when published by hand.
- Announcements (`/api/desktop/v1/announcements`): re-validated in Rust before
  the UI sees them (plain text, length limits, direction-override characters
  removed; links only to `beatra.app` or this repository) and rendered as text,
  never as HTML.
- Pasted links (`link_info`): the main window's one YouTube request, to the
  public oEmbed endpoint, for a video id checked in Rust (exactly 11 of
  `A-Za-z0-9_-`), with the resolver's https-only client (redirects only between
  YouTube hosts), 8-second and 64 KB caps; only a title and a channel name
  come back.
- Discord Rich Presence (`discord.rs`, on by default, Settings → Show on Discord turns it off): Discord's local IPC
  only (Unix socket / named pipe), on a thread of its own, under the Beatra
  bot's public application id; a cover is passed only as an https URL on the
  image host allow-list, otherwise Beatra's logo on beatra.app.
- SponsorBlock (`sponsor.rs`): to skip the parts of a music video that are not
  music, the first 4 hex characters of the SHA-256 of the video id go to
  sponsor.ajay.app over https (shared by many videos; the id itself never
  leaves); no redirects, 8-second and 512 KB caps, answers cached for a week.
- Usage count (`/api/desktop/v1/presence`): a random per-install ID, the app
  version and OS family, once a minute. No account, no device identifiers; the
  server stores only a hash of the ID.

## Supported versions

Only the latest release gets fixes. Automatic updates are on by default, and a
fix ships as a new release.
