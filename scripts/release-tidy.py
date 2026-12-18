#!/usr/bin/env python3
"""Give a draft release's files clear, per-platform names and its notes.

Tauri's bundler names files in its own way (Beatra_0.1.0_x64-setup.exe,
Beatra_aarch64.app.tar.gz, Beatra-0.1.0-1.x86_64.rpm). This renames them to
Beatra-<version>-<OS>-<arch>.<ext>, the same file for every platform as on the
download page, points latest.json (the updater's manifest) at the new names,
and sets the release text from .github/release-notes/<tag>.md.

Usage (in CI, with GH_TOKEN set):
  release-tidy.py <owner/repo> <tag>            rename, rewrite latest.json, set notes
  release-tidy.py --dry-run <owner/repo> <tag>  print what would change
  release-tidy.py --names <version> <name>...   print the new name for each name
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile

# (pattern on the bundler's name, new name); {v} is the version.
RULES = [
    (r"^Beatra_{v}_aarch64\.dmg$", "Beatra-{v}-macOS-arm64.dmg"),
    (r"^Beatra_{v}_x64\.dmg$", "Beatra-{v}-macOS-x64.dmg"),
    (r"^Beatra_aarch64\.app\.tar\.gz(\.sig)?$", "Beatra-{v}-macOS-arm64.app.tar.gz\\1"),
    (r"^Beatra_x64\.app\.tar\.gz(\.sig)?$", "Beatra-{v}-macOS-x64.app.tar.gz\\1"),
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
                gh("api", "-X", "PATCH", f"repos/{repo}/releases/assets/{a['id']}", "-f", f"name={target}")

    manifest = next((a for a in assets if a["name"] == "latest.json"), None)
    if manifest:
        raw = gh("release", "download", tag, "-R", repo, "-p", "latest.json", "-O", "-")
        data = json.loads(raw)
        notes_url = f"https://github.com/{repo}/releases/tag/{tag}"
        data["notes"] = f"Beatra {version}. What's new: {notes_url}"
        for platform, entry in data.get("platforms", {}).items():
            url = entry.get("url", "")
            file = url.rsplit("/", 1)[-1]
            if file in renames:
                entry["url"] = url[: -len(file)] + renames[file]
                print(f"latest.json {platform}: {file} -> {renames[file]}")
            elif not dry and file not in {a["name"] for a in assets} | set(renames.values()):
                print(f"warning: latest.json {platform} points at a missing file {file}", file=sys.stderr)
        if not dry:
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
