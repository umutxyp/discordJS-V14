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
- Web views: strict CSP (`connect-src` is IPC only). The hidden stream
  resolver window alone allows `unsafe-eval`, has network access only to
  YouTube's API hosts, and may call exactly one command.
- `api_request` accepts only allow-listed paths and bounded sizes.
- Updates: checked, downloaded and verified in Rust by the Tauri updater
  against the minisign public key in `src-tauri/tauri.conf.json`; the private
  key exists only in this repository's Actions secrets. Releases are built as
  drafts and reach the update feed only when published.
- Announcements (`/api/desktop/v1/announcements`): re-validated in Rust before
  the UI sees them (plain text, length limits, direction-override characters
  removed; links only to `beatra.app` or this repository) and rendered as text,
  never as HTML.
- Usage count (`/api/desktop/v1/presence`): a random per-install ID, the app
  version and OS family, once a minute. No account, no device identifiers; the
  server stores only a hash of the ID.

## Supported versions

Only the latest release gets fixes. Automatic updates are on by default, and a
fix ships as a new release.
