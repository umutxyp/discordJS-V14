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

Download Beatra from [beatra.app/desktop](https://beatra.app/desktop): the button there picks the right file for your computer. If you'd rather choose a file yourself, all of them are on the [Releases page](https://github.com/umutxyp/beatra-player/releases/latest):

| System | File |
|---|---|
| Windows | `.exe` installer (or `.msi` if you prefer) |
| macOS, Apple silicon (M1 and later) | `.dmg` with `arm64` in the name |
| macOS, Intel | `.dmg` with `x64` in the name |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) or `.rpm` (Fedora) |

**macOS.** Beatra is signed and notarized by Apple: open the `.dmg`, drag Beatra to Applications and start it like any other app.

**Windows.** If SmartScreen shows "Windows protected your PC", click **More info**, then **Run anyway**.

**Linux AppImage.** Make the file executable before running it:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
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
- **Playlists**, **Liked Songs** and **Recently Played** are in your **Library**. Create a playlist with **+** next to **Your playlists** in the sidebar (or on beatra.app and in Discord; they are the same playlists). In a playlist you can sort by clicking a column title, type in **Filter**, select several songs (Shift-click or Ctrl/⌘-click) and drag your own playlist's songs into a new order. Drag songs onto a playlist in the sidebar to add them.
- **Queue**: use **Play next** or **Add to queue** on any song. Open the queue from the player bar: it shows **Next in queue** (what you added), **Next from** the list you started, **Autoplay** and this session's **History**. Drag songs to reorder them. **Shuffle** and **Repeat** are in the player bar.
- **Playing from**: the queue and Now Playing show where the music comes from (a playlist, an artist, a mix or a search); click it to go back there.
- **Radio**: when your queue runs out, the radio keeps going with recommendations. You can also start it from a song with **Start radio**. It prefers songs whose tempo and key follow on smoothly from the one before.
- **Lyrics**: shown for songs that have them, time-synced where available. Click a line to jump to it. If the lyrics run early or late, use **Timing** (−0.5 s / +0.5 s, or the **[** and **]** keys) to shift them for that song.
- **Now playing**: open the full-window view from the player bar.
- **Mini player**: a small window for when you want the music out of the way; it also shows the lyric line being sung. Turn on **Keep the mini player on top** in **Settings → General** to keep it above other windows.
- **Sleep timer**: the moon button in the player bar stops the music after 15 to 90 minutes or at the end of the song, fading out gently.
- **Keyboard shortcuts**: press ⌘/ (macOS) or Ctrl+/ (Windows, Linux) to see them all. **Global shortcuts** in **Settings → General** lets you play, pause and skip while another app is in front.
- **Follow artists**: press **Follow** on an artist's page. **Following** in the sidebar lists them with their new albums, singles and EPs, **New from artists you follow** appears on Home, and Beatra shows one notification when something new comes out (turn it off in **Settings → General**: **Show a notification when artists you follow release something new**).
- **Links from the website**: on beatra.app, **Open in Beatra Desktop** on a song, artist or playlist page opens it in the app.
- **Media keys** on your keyboard work, and so do your system's now-playing controls (for example, Control Center on macOS or the media overlay on Windows).
- **Tray / menu bar icon**: with **Keep playing when the window is closed** on, closing the window keeps the music playing and Beatra stays in the system tray or menu bar. Use **Show Beatra** or **Quit Beatra** from the icon.
- **Notifications**: turn on **Show a notification when the song changes** if you want one for each new song.
- **Open Beatra when you log in** starts the app with your computer.

![A playlist in Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Your recap

Open **Your recap** in the sidebar to see your listening over the **Last 30 days** or the **Last 12 months**: minutes listened, plays, different songs, your favourite hour (in your computer's time zone), your top artists and your top songs. Click an artist to open their page, play a song, or **Play** them all. Beatra keeps a year of listening history, so a newer account's numbers start on its first day, which the page tells you.

Under **Summaries** you can create a summary: a story of your last 90 days with a few lines about your taste written by AI, the same as on beatra.app. **Open** shows it on the website and **Copy link** copies its address to share. Summaries are public links: anyone with the link can see them. With Premium you can make them private (**Make private**, or **Private** before creating one). **Delete** removes one, and its link stops working. How many you can create depends on your plan.

## Invite friends

In **Settings → Account → Invite friends** you'll find your own invite link (beatra.app/desktop?invite=…). **Copy link** and send it to a friend. When someone signs in to Beatra on their computer for the first time after opening your link, they are counted under **Friends who joined**; **Still listening** counts those who kept using the app a week later. Only these numbers are shown: you don't see who joined, and there is no reward for inviting.

## Import playlists from other apps

Click **Import playlist** (next to **+** under **Your playlists**, on the **Playlists** page or in **Search**), then paste a link or choose a file:

- **YouTube and YouTube Music**: paste the playlist's link. Public and unlisted playlists work.
- **Spotify, Deezer and Apple Music**: paste the link of a playlist or an album (**Share → Copy link**). The playlist has to be public. Through a link, Spotify shows only the first 100 songs of a playlist: for a longer one, use a file (below).
- **Spotify**: export a playlist as CSV with **Exportify**, or use the `Playlist1.json` / `YourLibrary.json` files from your Spotify account data. The dialog has both links.
- **Apple Music and iTunes**: export a playlist (as text or XML) from the Music app on a computer and choose that file.
- **Other apps**: M3U/M3U8 files and plain text with one "Artist - Title" per line.

Beatra finds each song on your computer and shows you the result. Check the songs under **To check**, pick the right version or remove it, then save everything as a new playlist, add it to one of yours, or just **Play now**. Nothing is saved until you choose to.

## Your own music files

Open **Local files** in the sidebar and choose **Add folder**, or go to **Settings → Local files**. Beatra plays MP3, AAC/ALAC (M4A), FLAC, Ogg Vorbis, WAV and AIFF files with the same player, equalizer and crossfade, and shows them by song, album or artist. Opus files can't be played yet.

Your files stay on your computer: their names, tags and covers are never sent anywhere. They can't be added to Beatra playlists or liked, because those live on your account.

## Sound

All of these are in **Settings → Audio**.

- **Normalize volume** plays every song at a similar loudness, so you don't have to reach for the volume between tracks.
- **Crossfade** blends one song into the next, from 0 to 12 seconds. At 0 it shows **Off (gapless)**: songs follow each other with no gap and no overlap.
- **Equalizer** has 10 bands. Pick a **Preset** (**Flat**, **Bass boost**, **Treble boost**, **Vocal**, **Electronic**, **Acoustic**) or move the bands yourself, which switches the preset to **Custom**. When you boost bands, Beatra lowers the overall level automatically so the sound doesn't distort. It is on by default (flat, it leaves the sound as it is), and the **Equalizer** button in the player bar opens the same switch, presets and bands right there, without going to Settings.

**Tempo (BPM) and key.** While a song plays, Beatra measures its tempo and musical key on your computer. It listens to about 30 seconds of audio, starting after the first 20 seconds. The result is shown in the now playing view (for example, "120 BPM · A minor"). Only these numbers are sent to Beatra, never any audio, and they help the radio and recommendations pick songs that fit together.

Also in **Settings → Audio**: **Output device** chooses where the sound goes (speakers, headphones, an audio interface). If that device is unplugged, Beatra plays on the system's default and switches back when it returns.

## Look and feel

In **Settings → Appearance**:

- **Theme**: **Dark**, **Light** or **System** (follows your computer, and is the default).
- **Accent colour**: eight colours, or **From artwork**, which takes the colour of the cover of the song playing.
- **Compact lists**: shorter song rows, so more fit on the screen.
- **Cover motion**: how the big cover moves in the now playing view: **Still**, **Pulse** or **Glow** (both follow the beat of the music) or **Record** (it turns like a vinyl disc while the music plays). The button with the sparkle next to the cover switches between them.

## Integrations

In **Settings → Integrations**:

- **ListenBrainz**: paste your user token from listenbrainz.org to keep a record of what you listen to. The token is kept only in your system's secure credential store. Turn off **Send my listens** at any time, or disconnect.
- **Last.fm** (when offered): press **Connect**, allow Beatra on last.fm in your browser, and Beatra scrobbles what you listen to (tracks longer than 30 seconds, once you've heard half or four minutes). Your Last.fm password is never asked for; Beatra's server keeps only your user name and an encrypted session key. Turn off **Scrobble my listens** at any time, or disconnect.
- **Now playing file**: for OBS and other streaming apps. Choose a folder and Beatra keeps `now-playing.txt` (in a format you set, such as `{artist} - {title}`), `now-playing.json` and the cover there up to date.
- **Discord**: **Show on Discord** in **Settings → General** shows the song on your Discord profile, with a button for others to listen on Beatra too. Your own music files show there only as listening to your own music, without their names, unless you turn on **Show my own files too** just below it. While the music is paused, it shows the song as paused.

## Offline cache

Songs you play are stored on your computer so they start instantly and play offline. In **Settings → Storage → Offline cache** you choose how much space this may use: 1, 2, 5, 10, 20 or 50 GB (the largest sizes depend on your plan). When the limit is reached, the songs you played longest ago are removed first. Whatever size you choose, Beatra always leaves at least 2 GB free on the disk.

Without an internet connection, Beatra still opens signed in and shows **You're offline** at the top. Songs you have played before and your own files play; songs that are not stored are skipped. Your library, playlists and the pages you visited show as you last saw them, and search looks through them and your own files. What you play offline is kept with the time you played it and added to your history and Last.fm or ListenBrainz when the connection is back (up to a week). Liking songs and changing playlists need the connection.

The same section shows how much is used and how many songs are stored. **Clear cache** removes all stored songs at once. Nothing else is affected; songs are simply downloaded again the next time you play them.

## Updates

**Update automatically** is on by default. New versions download in the background, are checked against the project's signature before they are installed, and are used the next time Beatra starts. When an update is ready you can press **Restart** to use it now, or **Later**.

- To turn this off, go to **Settings → Updates** and switch off **Update automatically**.
- With **Update automatically** off, Beatra still tells you when a new version is out: **Update now** gets it, **Later** hides the notice until the next version.
- If you installed Beatra through Flatpak, Scoop or your Linux distribution's package, it gets its updates from there, and **Settings → Updates** says so.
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
- When you open **Your recap**: your time zone's offset from UTC, so your favourite hour is in your own time.
- Once a minute: an anonymous install ID (a random value, not linked to your account), the app version and your OS family (Windows, macOS or Linux). This is used only to count installs and how many apps are online.
- Update checks to GitHub.
- Announcement checks, which include the app version, OS and language so the right notice is shown.

- Only if you turn it on: the songs you listen to, to ListenBrainz.
- When you follow artists: which ones, to beatra.app, to show their new releases.
- Only if you connect Last.fm: the songs you listen to, through beatra.app to Last.fm.
- When you import a playlist: its song titles and artists, to YouTube, to find the songs. When you import from a Spotify, Deezer or Apple Music link, the app reads the list from that service directly, without an account.

Your own music files never leave your computer. There are no third-party analytics. Free accounts may hear a short voice announcement between songs; Premium has none. Read the full [Privacy Policy](https://beatra.app/privacy) and the [Terms of Use](https://beatra.app/terms).

## Premium

Premium is bought on the website, not in the app. **Settings → Account → Get Premium** opens beatra.app. Your plan shows in **Settings → Account** next to your name.

## Troubleshooting and FAQ

### A song doesn't play or stops halfway

Try another song and check your connection. Songs come from a third-party source, so a particular song can become unavailable. If it keeps happening with the same song, please report it (see below).

### A search finds nothing

Beatra searches YouTube without signing in, and for some words YouTube asks for an age check before it shows results. When that may be the reason, Beatra tells you. Try other words, or paste the song's YouTube link into the search box to play it.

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

Use **Settings → Troubleshooting → Report a problem**: it opens a GitHub issue with your system and Beatra version filled in. Or open an issue on [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Include your system, the Beatra version (shown in **Settings → About**) and what you did before the problem appeared.

Security problems should not go into public issues. Report them privately as described in [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
