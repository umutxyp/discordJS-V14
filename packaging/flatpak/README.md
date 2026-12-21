# Flatpak (Flathub)

Beatra on Flathub is built from source, offline, by Flathub's builders. App id:
**`app.beatra.Beatra`** (Flathub does not accept ids ending in `.desktop`, so it
differs from the `app.beatra.desktop` identifier in `tauri.conf.json`; the app
keeps using that one for its own data folder and D-Bus names).

| File | What it is |
| --- | --- |
| `app.beatra.Beatra.yml` | The manifest. The Flathub copy builds the tagged commit from GitHub (`tag:` / `commit:`). |
| `cargo-sources.json` | Every crate in `src-tauri/Cargo.lock`, for an offline `cargo` build. Generated. |
| `node-sources.json` | Every package in `package-lock.json`, for an offline `npm ci`. Generated. |
| `app.beatra.Beatra.desktop` | The launcher (also registers `beatra://` links). |
| `app.beatra.Beatra.metainfo.xml` | The AppStream data: store page text, screenshots, releases. |
| `shared-modules/` | [Flathub shared modules](https://github.com/flathub/shared-modules) (libayatana-appindicator for the tray). Not committed here: a git submodule in the Flathub repository, cloned by CI. |

Inside the sandbox Beatra knows it is a Flatpak (`FLATPAK_ID`, `/.flatpak-info`):
its own updater stays off and Settings → Updates says *Updates for this copy
come from Flatpak.* Flathub and the software centre update it.

The permissions (`finish-args`) are explained one by one in the manifest.

## On each release

1. **Regenerate the sources** whenever `src-tauri/Cargo.lock` or
   `package-lock.json` changed (in practice: every release). With
   [flatpak-builder-tools](https://github.com/flatpak/flatpak-builder-tools)
   cloned somewhere outside the repository:
   ```sh
   TOOLS=~/src/flatpak-builder-tools
   python3 -m venv /tmp/fbt && /tmp/fbt/bin/pip install aiohttp pyyaml tomlkit "$TOOLS/node"
   /tmp/fbt/bin/python "$TOOLS/cargo/flatpak-cargo-generator.py" \
     src-tauri/Cargo.lock -o packaging/flatpak/cargo-sources.json
   # Run with no node_modules folder present (the generator reads only the lockfile).
   /tmp/fbt/bin/flatpak-node-generator --no-requests-cache npm package-lock.json \
     -o packaging/flatpak/node-sources.json
   ```
2. **Add the release** at the top of `<releases>` in
   `app.beatra.Beatra.metainfo.xml` (a commented template is there): version,
   date (YYYY-MM-DD) and one or two sentences. Newest first.
3. Commit, tag and publish the release as usual. The
   [flatpak workflow](../../.github/workflows/flatpak.yml) (Actions → flatpak →
   Run workflow) builds this exact manifest from the checkout and runs the
   Flathub linter; run it before tagging.
4. **Update the Flathub repository** (`flathub/app.beatra.Beatra`): copy
   `app.beatra.Beatra.yml`, `cargo-sources.json` and `node-sources.json` there,
   set `tag:` to the release tag (e.g. `v0.4.0`) and `commit:` to the full
   commit hash it points to (`git rev-parse v0.4.0^{commit}`), and open a pull
   request. Flathub's bot builds it; merging publishes it.

## Building locally (Linux)

```sh
flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
flatpak install --user -y flathub org.flatpak.Builder
git clone https://github.com/flathub/shared-modules.git packaging/flatpak/shared-modules
# The manifest's app source is the GitHub tag; for a local build swap it for the
# checkout, as CI does (see the "Manifest for this checkout" step in
# .github/workflows/flatpak.yml), then:
flatpak run org.flatpak.Builder --user --install --install-deps-from=flathub \
  --force-clean build-dir packaging/flatpak/app.beatra.Beatra.ci.yml
flatpak run app.beatra.Beatra
# Lint like Flathub does:
flatpak run --command=flatpak-builder-lint org.flatpak.Builder manifest packaging/flatpak/app.beatra.Beatra.yml
```

## Submitting to Flathub (first time)

Follow https://docs.flathub.org/docs/for-app-authors/submission:

1. Fork https://github.com/flathub/flathub and create a branch from
   `new-pr` (not `master`).
2. Add `app.beatra.Beatra.yml` (with `tag:`/`commit:` filled in),
   `cargo-sources.json`, `node-sources.json`, and the shared modules as a
   submodule:
   ```sh
   git submodule add https://github.com/flathub/shared-modules.git
   ```
   Optionally a `flathub.json` with `{"only-arches": ["x86_64", "aarch64"]}`
   (both build from source, so both work).
3. Open the pull request against `new-pr`, titled `Add app.beatra.Beatra`.
   Reviewers may ask about permissions; the comments in the manifest answer
   them. After approval Flathub creates `flathub/app.beatra.Beatra` and gives
   you write access; later updates are pull requests there.
4. Verify the app on Flathub (Developer portal → Verification) through
   `beatra.app`, so the store page shows the verified badge: it asks for a
   token to be served at `https://beatra.app/.well-known/org.flathub.VerifiedApps.txt`.

## Known limits inside the sandbox

- *Open Beatra when you log in* does not work in the Flatpak (it writes an
  autostart entry inside the sandbox); the Background portal would be needed.
- Global shortcuts work under X11 only (as outside Flatpak).
- Discord status needs Discord running before Beatra starts if Discord is the
  native (non-Flatpak) app, because its socket is shared when the sandbox starts.
