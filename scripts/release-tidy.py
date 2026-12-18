#!/usr/bin/env python3
"""Give a draft release's files clear, per-platform names and its notes.

Tauri's bundler names files in its own way (Beatra_0.1.0_x64-setup.exe,
Beatra_aarch64.app.tar.gz or, from tauri-action v1, Beatra_0.1.0_aarch64.app.tar.gz,
Beatra-0.1.0-1.x86_64.rpm). This renames them to
Beatra-<version>-<OS>-<arch>.<ext>, the same file for every platform as on the
download page, writes latest.json (the updater's manifest) from the signed
files, and sets the release text from .github/release-notes/<tag>.md.

The manifest is written here, once, after every build has finished: the build
jobs run side by side, and each rewriting one shared latest.json made them
trip over one another.

Usage (in CI, with GH_TOKEN set):
  release-tidy.py <owner/repo> <tag>            rename, write latest.json, set notes
  release-tidy.py --dry-run <owner/repo> <tag>  print what would change (and the manifest)
  release-tidy.py --names <version> <name>...   print the new name for each name
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
from datetime import datetime, timezone

# (pattern on the bundler's name, new name); {v} is the version.
RULES = [
    (r"^Beatra_{v}_aarch64\.dmg$", "Beatra-{v}-macOS-arm64.dmg"),
    (r"^Beatra_{v}_x64\.dmg$", "Beatra-{v}-macOS-x64.dmg"),
    (r"^Beatra(?:_{v})?_aarch64\.app\.tar\.gz(\.sig)?$", "Beatra-{v}-macOS-arm64.app.tar.gz\\1"),
    (r"^Beatra(?:_{v})?_x64\.app\.tar\.gz(\.sig)?$", "Beatra-{v}-macOS-x64.app.tar.gz\\1"),
    (r"^Beatra_{v}_x64-setup\.exe(\.sig)?$", "Beatra-{v}-Windows-x64-Setup.exe\\1"),
    (r"^Beatra_{v}_arm64-setup\.exe(\.sig)?$", "Beatra-{v}-Windows-arm64-Setup.exe\\1"),
    (r"^Beatra_{v}_x64_en-US\.msi(\.sig)?$", "Beatra-{v}-Windows-x64.msi\\1"),
    (r"^Beatra_{v}_arm64_en-US\.msi(\.sig)?$", "Beatra-{v}-Windows-arm64.msi\\1"),
    (r"^Beatra_{v}_amd64\.AppImage(\.sig)?$", "Beatra-{v}-Linux-x86_64.AppImage\\1"),
    (r"^Beatra_{v}_aarch64\.AppImage(\.sig)?$", "Beatra-{v}-Linux-arm64.AppImage\\1"),
    (r"^Beatra_{v}_amd64\.deb(\.sig)?$", "Beatra-{v}-Linux-amd64.deb\\1"),
    (r"^Beatra_{v}_arm64\.deb(\.sig)?$", "Beatra-{v}-Linux-arm64.deb\\1"),
    (r"^Beatra-{v}-1\.x86_64\.rpm(\.sig)?$", "Beatra-{v}-Linux-x86_64.rpm\\1"),
    (r"^Beatra-{v}-1\.aarch64\.rpm(\.sig)?$", "Beatra-{v}-Linux-arm64.rpm\\1"),
]


# The updater's platform keys and the (renamed) file each one installs. The
# plain key is the one older updaters read; Windows updates use the per-user
# NSIS installer. Every platform built must be here, or its users get no updates.
MANIFEST = [
    (("darwin-aarch64", "darwin-aarch64-app"), "Beatra-{v}-macOS-arm64.app.tar.gz"),
    (("darwin-x86_64", "darwin-x86_64-app"), "Beatra-{v}-macOS-x64.app.tar.gz"),
    (("windows-x86_64", "windows-x86_64-nsis"), "Beatra-{v}-Windows-x64-Setup.exe"),
    (("windows-x86_64-msi",), "Beatra-{v}-Windows-x64.msi"),
    (("windows-aarch64", "windows-aarch64-nsis"), "Beatra-{v}-Windows-arm64-Setup.exe"),
    (("windows-aarch64-msi",), "Beatra-{v}-Windows-arm64.msi"),
    (("linux-x86_64", "linux-x86_64-appimage"), "Beatra-{v}-Linux-x86_64.AppImage"),
    (("linux-x86_64-deb",), "Beatra-{v}-Linux-amd64.deb"),
    (("linux-x86_64-rpm",), "Beatra-{v}-Linux-x86_64.rpm"),
    (("linux-aarch64", "linux-aarch64-appimage"), "Beatra-{v}-Linux-arm64.AppImage"),
    (("linux-aarch64-deb",), "Beatra-{v}-Linux-arm64.deb"),
    (("linux-aarch64-rpm",), "Beatra-{v}-Linux-arm64.rpm"),
]
# A release without one of these is not complete.
REQUIRED = {"darwin-aarch64", "darwin-x86_64", "windows-x86_64", "windows-aarch64", "linux-x86_64", "linux-aarch64"}


def new_name(version: str, name: str) -> str | None:
    v = re.escape(version)
    for pattern, target in RULES:
        m = re.match(pattern.replace("{v}", v), name)
        if m:
            return m.expand(target.replace("{v}", version))
    return None


def gh(*args: str, input: str | None = None) -> str:
    return subprocess.run(["gh", *args], check=True, capture_output=True, text=True, input=input).stdout


def main(argv: list[str]) -> int:
    if argv[:1] == ["--names"]:
        version, names = argv[1], argv[2:]
        for n in names:
            print(f"{n} -> {new_name(version, n) or '(unchanged)'}")
        return 0
    dry = argv[:1] == ["--dry-run"]
    if dry:
        argv = argv[1:]
    repo, tag = argv
    version = tag.lstrip("v")
    # Drafts are not served by releases/tags/<tag>; find the release in the list.
    releases = json.loads(gh("api", f"repos/{repo}/releases?per_page=50"))
    release = next((r for r in releases if r.get("tag_name") == tag), None)
    if release is None:
        print(f"no release for {tag}", file=sys.stderr)
        return 1
    assets = release["assets"]

    renames: dict[str, str] = {}
    for a in assets:
        target = new_name(version, a["name"])
        if target and target != a["name"]:
            renames[a["name"]] = target
            print(f"rename {a['name']} -> {target}")
            if not dry:
                # The label is what the release page shows (tauri-action sets it to the old name).
                gh("api", "-X", "PATCH", f"repos/{repo}/releases/assets/{a['id']}", "-f", f"name={target}", "-f", f"label={target}")

    # The files as they are named now (or will be, in a dry run).
    by_name = {renames.get(a["name"], a["name"]): a for a in assets}
    platforms: dict[str, dict[str, str]] = {}
    with tempfile.TemporaryDirectory() as tmp:
        for keys, pattern in MANIFEST:
            file = pattern.replace("{v}", version)
            sig = by_name.get(file + ".sig")
            if file not in by_name or sig is None:
                continue
            # Downloaded by asset id: a draft's files are not served by name.
            path = os.path.join(tmp, "sig")
            subprocess.run(
                ["gh", "api", "-H", "Accept: application/octet-stream", f"repos/{repo}/releases/assets/{sig['id']}"],
                check=True,
                stdout=open(path, "wb"),
            )
            signature = open(path, encoding="ascii").read().strip()
            if not signature:
                print(f"error: {file}.sig is empty", file=sys.stderr)
                return 1
            entry = {"signature": signature, "url": f"https://github.com/{repo}/releases/download/{tag}/{file}"}
            for key in keys:
                platforms[key] = dict(entry)
    missing = sorted(REQUIRED - platforms.keys())
    if missing:
        print(f"error: no signed update for {', '.join(missing)}", file=sys.stderr)
        return 1
    data = {
        "version": version,
        "notes": f"Beatra {version}. What's new: https://github.com/{repo}/releases/tag/{tag}",
        "pub_date": datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        "platforms": platforms,
    }
    for key, entry in platforms.items():
        print(f"latest.json {key}: {entry['url'].rsplit('/', 1)[-1]}")
    if dry:
        print(json.dumps(data, indent=2))
    else:
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "latest.json")
            with open(path, "w") as f:
                json.dump(data, f, indent=2)
            gh("release", "upload", tag, "-R", repo, path, "--clobber")

    notes = os.path.join(os.path.dirname(__file__), "..", ".github", "release-notes", f"{tag}.md")
    if os.path.exists(notes):
        print(f"notes from {os.path.relpath(notes)}")
        if not dry:
            gh("release", "edit", tag, "-R", repo, "--notes-file", notes, "--title", f"Beatra {version}")
    else:
        print(f"warning: no release notes at .github/release-notes/{tag}.md", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
