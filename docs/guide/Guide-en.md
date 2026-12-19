# Beatra user guide

This guide covers installing Beatra, signing in, and the settings you are most likely to look for. Labels in **bold** are the exact words you will see in the app.

## What Beatra is

Beatra is the desktop app for your [Beatra](https://beatra.app) library. Your playlists, liked songs, listening history and radio are the same ones you use on the web and in Discord.

The main difference from the web player: songs you play are kept on your computer. That means higher quality, playback that starts right away, and songs you have played before keep working when you are offline.

Beatra runs on:

- Windows 10 and 11
- macOS 10.14.6 (Mojave) or newer
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 or newer (anything with WebKitGTK 4.1)

![The Beatra home screen](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Install

Download the file for your system from the [Releases page](https://github.com/umutxyp/beatra-player/releases/latest).

| System | File |
|---|---|
| Windows | `.exe` installer (or `.msi` if you prefer) |
| macOS, Apple silicon (M1 and later) | `.dmg` with `aarch64` in the name |
| macOS, Intel | `.dmg` with `x64` in the name |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) or `.rpm` (Fedora) |

**macOS.** Builds may not be notarized by Apple yet. If macOS says the app can't be opened, right-click (or Control-click) Beatra in Applications and choose **Open**, then confirm. Alternatively, go to **System Settings → Privacy & Security** and click **Open Anyway**. You only need to do this once.

**Windows.** If SmartScreen shows "Windows protected your PC", click **More info**, then **Run anyway**.

**Linux AppImage.** Make the file executable before running it:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
```

## Sign in

1. Click **Continue with Discord**. Your browser opens on beatra.app.
2. Approve the sign-in there.
3. Go back to Beatra. It picks up the sign-in on its own.

Sign-in happens on beatra.app in your browser, so your Discord password never reaches the app.

If you close the browser tab or press Cancel on the website, Beatra stops waiting and tells you what happened. It does not sit there forever. If the tab got closed by accident, use **Open browser again** in the app. You can also press **Cancel** in the app at any time.

To sign out, open **Settings → Account** and click **Sign out**. If you sign out of all devices from the website, the desktop app is signed out too.

![The welcome screen with the Continue with Discord button](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Playing music

- **Search** finds songs and artists. You can also type a mood, such as "rainy night drive".
- **Playlists**, **Liked Songs** and **Recently Played** are in your **Library**. Playlists are created on beatra.app or in Discord.
- **Queue**: use **Play next** or **Add to queue** on any song. **Shuffle** and **Repeat** are in the player bar.
- **Radio**: when your queue runs out, the radio keeps going with recommendations. You can also start it from a song with **Start radio**. It prefers songs whose tempo and key follow on smoothly from the one before.
- **Lyrics**: shown for songs that have them, time-synced where available.
- **Now playing**: open the full-window view from the player bar.
- **Mini player**: a small window for when you want the music out of the way. Turn on **Keep the mini player on top** in **Settings → General** to keep it above other windows.
- **Media keys** on your keyboard work, and so do your system's now-playing controls (for example, Control Center on macOS or the media overlay on Windows).
- **Tray / menu bar icon**: with **Keep playing when the window is closed** on, closing the window keeps the music playing and Beatra stays in the system tray or menu bar. Use **Show Beatra** or **Quit Beatra** from the icon.
- **Notifications**: turn on **Show a notification when the song changes** if you want one for each new song.
- **Open Beatra when you log in** starts the app with your computer.

![A playlist in Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Sound

All of these are in **Settings → Audio**.

- **Normalize volume** plays every song at a similar loudness, so you don't have to reach for the volume between tracks.
- **Crossfade** blends one song into the next, from 0 to 12 seconds. At 0 it shows **Off (gapless)**: songs follow each other with no gap and no overlap.
- **Equalizer** has 10 bands. Pick a **Preset** (**Flat**, **Bass boost**, **Treble boost**, **Vocal**, **Electronic**, **Acoustic**) or move the bands yourself, which switches the preset to **Custom**. When you boost bands, Beatra lowers the overall level automatically so the sound doesn't distort.

**Tempo (BPM) and key.** While a song plays, Beatra measures its tempo and musical key on your computer. It listens to about 30 seconds of audio, starting after the first 20 seconds. The result is shown in the now playing view (for example, "120 BPM · A minor"). Only these numbers are sent to Beatra, never any audio, and they help the radio and recommendations pick songs that fit together.

## Offline cache

Songs you play are stored on your computer so they start instantly and play offline. In **Settings → Storage → Offline cache** you choose how much space this may use: 1, 2, 5 or 10 GB. When the limit is reached, the songs you played longest ago are removed first.

The same section shows how much is used and how many songs are stored. **Clear cache** removes all stored songs at once. Nothing else is affected; songs are simply downloaded again the next time you play them.

## Updates

**Update automatically** is on by default. New versions download in the background, are checked against the project's signature before they are installed, and are used the next time Beatra starts. When an update is ready you can press **Restart** to use it now, or **Later**.

- To turn this off, go to **Settings → Updates** and switch off **Update automatically**.
- **Check for updates** checks right away.
- If an update fails, Beatra shows **Try again** and a link to the **Download page**, where you can get the latest version by hand.

## Announcements

If there is an outage or important news, Beatra shows a short notice at the top of the window. Sometimes it also sends a system notification. You can close the notice once you have read it.

## Language

Beatra starts in your computer's language if it is one of the 30 it supports, and falls back to English otherwise. To change it, open **Settings → General → Language**. **System** means "follow the computer's language".

## Privacy, briefly

What leaves your computer:

- Sign-in, which goes through beatra.app.
- Your library actions and plays (likes, playlist changes, listening history), the same as on the web player.
- Tempo and key numbers for songs you play.
- Once a minute: an anonymous install ID (a random value, not linked to your account), the app version and your OS family (Windows, macOS or Linux). This is used only to count installs and how many apps are online.
- Update checks to GitHub.
- Announcement checks, which include the app version, OS and language so the right notice is shown.

There are no ads and no third-party analytics. Read the full [Privacy Policy](https://beatra.app/privacy) and the [Terms of Use](https://beatra.app/terms).

## Premium

Premium is bought on the website, not in the app. **Settings → Account → Get Premium** opens beatra.app. Your plan shows in **Settings → Account** next to your name.

## Troubleshooting and FAQ

### A song doesn't play or stops halfway

Try another song and check your connection. Songs come from a third-party source, so a particular song can become unavailable. If it keeps happening with the same song, please report it (see below).

### "Sign-in didn't complete"

Try again. Make sure you have a default browser set and that it opens when you click **Continue with Discord**. If the tab was closed, use **Open browser again**.

### The app doesn't start on Linux

Beatra needs WebKitGTK 4.1, which is included in Ubuntu 22.04, Debian 12, Fedora 36 and newer. If the app opens but songs don't play, install the GStreamer plugins, for example on Ubuntu or Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Where is my data stored?

Settings and the song cache are kept in your system's app data folders, under the name `app.beatra.desktop`:

| System | Settings | Song cache |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` and `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Your sign-in is stored in the system's secure credential store: Keychain on macOS, Credential Manager on Windows, and the Secret Service (GNOME Keyring or KWallet) on Linux.

### How do I remove everything?

1. **Settings → Account → Sign out**.
2. **Settings → Storage → Clear cache**.
3. Uninstall Beatra the usual way for your system.
4. Delete the `app.beatra.desktop` folders listed above.

### How do I report a bug?

Open an issue on [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Include your system, the Beatra version (shown in **Settings → About**) and what you did before the problem appeared.

Security problems should not go into public issues. Report them privately as described in [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
