# beatra-bin (AUR)

`beatra-bin/` is the [AUR](https://aur.archlinux.org/) package of the official
Linux build: it repackages the release `.deb` files
(`Beatra-<version>-Linux-amd64.deb` / `-arm64.deb`) for Arch Linux and
derivatives (x86_64 and aarch64).

The package writes `/usr/share/beatra/package-manager` containing `AUR`. Beatra
reads it at start-up: its own updater then stays off (pacman/the AUR helper
updates the app) and Settings → Updates says *Updates for this copy come from
AUR.* Keep that file in the package.

## Publishing for the first time

1. Create an account at https://aur.archlinux.org/register.
2. Make an SSH key for the AUR if you don't have one:
   `ssh-keygen -t ed25519 -f ~/.ssh/aur -C aur`
   and paste `~/.ssh/aur.pub` into *My Account → SSH Public Key* on the AUR.
3. Tell SSH to use it, in `~/.ssh/config`:
   ```
   Host aur.archlinux.org
     IdentityFile ~/.ssh/aur
     User aur
   ```
4. Clone the (still empty) package repository — cloning a name that does not
   exist yet creates it on the first push:
   ```sh
   git clone ssh://aur@aur.archlinux.org/beatra-bin.git
   cd beatra-bin
   ```
5. Copy `PKGBUILD` from this folder, then build and check it on an Arch machine
   (or an Arch container):
   ```sh
   cp /path/to/beatra-player/packaging/aur/beatra-bin/PKGBUILD .
   makepkg -si            # downloads, checks the sha256 sums, builds, installs
   namcap PKGBUILD *.pkg.tar.zst   # optional lint (pacman -S namcap)
   makepkg --printsrcinfo > .SRCINFO
   ```
6. Commit and push (the AUR only accepts the `master` branch):
   ```sh
   git add PKGBUILD .SRCINFO
   git commit -m "beatra-bin 0.3.12"
   git push origin master
   ```
   The package is then live at https://aur.archlinux.org/packages/beatra-bin.

## Each new release

After the GitHub release (with its `.deb` files) is published:

1. In `beatra-bin/PKGBUILD` set `pkgver` to the new version and `pkgrel=1`.
2. Update the three checksums. On Arch: `updpkgsums` (from `pacman-contrib`).
   Anywhere else:
   ```sh
   v=0.4.0
   for a in amd64 arm64; do curl -sL "https://github.com/umutxyp/beatra-player/releases/download/v$v/Beatra-$v-Linux-$a.deb" | sha256sum; done
   curl -sL "https://raw.githubusercontent.com/umutxyp/beatra-player/v$v/LICENSE" | sha256sum
   ```
   (`sha256sums` is the LICENSE, `sha256sums_x86_64` the amd64 .deb,
   `sha256sums_aarch64` the arm64 .deb.)
3. Regenerate `.SRCINFO` with `makepkg --printsrcinfo > .SRCINFO` (or edit the
   version, URLs and sums in it by hand the same way).
4. Commit both files here, copy them to the AUR clone, commit and
   `git push origin master` there.

A packaging-only fix (same app version) raises `pkgrel` instead.

## Dependencies

`depends` follows what the program and its GStreamer plugin link against
(`objdump -p usr/bin/Beatra usr/lib/Beatra/gstreamer-1.0/*.so`: alsa-lib, gtk3,
gdk-pixbuf2, cairo, glib2, dbus, webkit2gtk-4.1, libsoup3, gstreamer, libgcc,
glibc; `namcap` reports any that are missing) plus what it loads at run time: `libayatana-appindicator`
(tray icon) and `gst-plugins-good` (the web view's fallback player, the same
as the .deb's `gstreamer1.0-plugins-good`). A Secret Service provider
(`gnome-keyring`, KeePassXC, KWallet) is optional: without one the sign-in
lasts one session.
