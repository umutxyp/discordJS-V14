<p align="center">
  <img src="public/app-icon.png" width="96" alt="Beatra icon">
</p>

<h1 align="center">Beatra</h1>

<p align="center">
  A free, open-source music player for Windows, macOS and Linux: a few megabytes, offline cache,<br>
  synced lyrics, a 10-band EQ, crossfade and Discord status. Your <a href="https://beatra.app">Beatra</a> library, everywhere.
</p>

<p align="center">
  <a href="https://beatra.app/desktop"><img alt="Latest release" src="https://img.shields.io/github/v/release/umutxyp/beatra-player?label=release"></a>
  <a href="https://github.com/umutxyp/beatra-player/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/umutxyp/beatra-player/total"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/umutxyp/beatra-player"></a>
  <img alt="Windows, macOS, Linux" src="https://img.shields.io/badge/platforms-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-blue">
  <img alt="30 languages" src="https://img.shields.io/badge/languages-30-brightgreen">
</p>

<p align="center">
  <a href="https://beatra.app/desktop"><b>Download</b></a> ·
  <a href="docs/guide/README.md">User guide (30 languages)</a> ·
  <a href="SECURITY.md">Security</a> ·
  <a href="https://beatra.app/privacy">Privacy</a>
</p>

![Home](docs/screenshots/home.png)

Beatra plays your playlists, liked songs, history and radio from beatra.app.
Songs you play are stored on your computer, so they start instantly, play at the
best quality available and keep playing offline. The app sits in the menu bar or
system tray, answers the media keys and has a mini player for a corner of the
screen.

It is built with [Tauri 2](https://tauri.app) and React: the installer is a few
megabytes, it uses the system's web view instead of shipping a browser, and it
idles at a fraction of the memory of an Electron app.

## Features

- **Library** – home, search, liked songs, playlists, recently played, queue,
  shuffle and repeat. Everything you do is the same account as the web player.
  Playlists can be sorted, filtered, reordered by dragging and edited many
  songs at a time; the queue shows what you added, what comes next from the
  list and what radio will play, and you can drag to reorder it.
- **Import** – bring playlists and albums from Spotify, Deezer, Apple Music,
  YouTube and YouTube Music links (read by the app on your computer; a Spotify
  link shows the first 100 songs of a playlist), Exportify CSV or your Spotify
  account data, Apple Music / iTunes exports, M3U and plain text. Songs are
  matched on your computer and you check them before saving.
- **Your own files** – add music folders and play your MP3, AAC/ALAC, FLAC,
  Ogg Vorbis, Opus, WAV and AIFF files with the same player, by song, album or
  artist. Nothing about them leaves your computer.
- **Follow artists** – follow from an artist's page; their new albums, singles
  and EPs show on Home and on the Following page, with one grouped notification
  when something comes out (can be turned off).
- **Your recap** – your minutes, plays, different songs, favourite hour, top
  artists and top songs over the last 30 days or 12 months, all playable; and
  the website's Summaries (a 90-day story with an AI-written note) to create,
  open and share. Summaries are public links unless you have Premium and make
  them private.
- **Invite friends** – your own invite link in Settings → Account, with how
  many friends joined through it and still listen. Counts only, no rewards.
- **Premium subscription** – if you pay for Premium monthly or yearly, Settings
  → Premium subscription shows your plan, the next renewal and its price, and
  lets you pause, resume or cancel it, turn on a reminder before each renewal,
  or change the payment method on PayPal's own page, without leaving the app.
  Premium paid in advance (bank transfer, crypto or a one-time payment) shows
  the day it ends and a button to add more time on beatra.app. Premium from a
  gift code or Discord has nothing to manage and shows no such section.
- **Radio** – keeps going with recommendations once the queue ends. Songs whose
  tempo and key follow the current one move up a little, so transitions feel
  natural.
- **Tempo and key** – measured on your computer from about 30 seconds of a song
  and shown in Now Playing (BPM, key, Camelot). Only the numbers are shared, to
  improve recommendations for everyone.
- **Sound** – loudness normalization, crossfade (0–12 s, or gapless), a 10-band
  equalizer with presets, on by default and one click away in the player bar.
  Boosting a band automatically lowers the level just enough, and a limiter at
  the end keeps anything from clipping. Streams are decoded by Beatra's own
  audio engine and reach the sound card without the browser's resampling; with
  Premium, songs come in Opus (about 160 kbps) instead of AAC at 128 kbps.
- **Sound effects** – 8D audio, concert hall, wide stereo, karaoke, lo-fi radio
  and party next door, each with an intensity slider, next to the equalizer in
  the player bar. Part of Premium where beatra.app offers it.
- **Focus mode** – the whole screen becomes a big clock with the date and the
  song playing, over the blurred cover, a photo (mountain dawn, city at night,
  Milky Way), a flip clock, plain black or a picture of your own, with six clock
  fonts. Press F to open it; the display stays awake while it is open, and the
  computer still sleeps when you close the lid. Part of Premium where beatra.app
  offers it.
- **Lyrics** – time-synced where available, in a full-window Now Playing view;
  click a line to jump there, and shift the timing per song if it is off. Its
  big cover can stay still, pulse or glow with the beat, or spin like a record.
- **Offline cache** – 1 to 50 GB (the largest sizes depend on your plan), always
  leaving at least 2 GB of the disk free; oldest songs go first; clear it any time.
  Without a connection the app still opens, plays what is stored and shows your
  library as you last saw it; what you play offline reaches your history once you
  are back online.
- **Desktop integration** – media keys and the system's now-playing controls
  (Now Playing on macOS, SMTC on Windows, MPRIS on Linux), tray menu, optional
  song notifications, mini player (with the lyric line), launch at login, a choice
  of audio output device, optional system-wide shortcuts, `beatra://` links
  that open songs, playlists and artists from the website.
- **Look** – dark, light or following the system (the default), eight accent
  colours or one taken from the cover of the song playing, compact lists, and
  frosted-glass menus and bars. On modest computers Beatra picks lighter
  effects by itself, and while its window is hidden it draws nothing.
- **Integrations** – ListenBrainz listens, a now playing file for OBS and other
  streaming apps, Discord status, a sleep timer.
- **30 languages** – starts in your computer's language; RTL for Arabic,
  Persian and Urdu.
- **Updates** – automatic and signed; turned off in Settings, Beatra only tells
  you when a new version is out. Copies installed through Flatpak, the AUR or
  Scoop are updated by that package manager instead.

| | |
| --- | --- |
| ![Playlist](docs/screenshots/playlist.png) | ![Search](docs/screenshots/search.png) |
| ![Settings](docs/screenshots/settings.png) | ![Sign in](docs/screenshots/welcome.png) |

## Download

### **[beatra.app/desktop](https://beatra.app/desktop)**

The download button there finds the right file for your computer (Windows, macOS or
Linux; Intel/AMD or ARM), so there is nothing to choose. Beatra then keeps itself up
to date.

**Homebrew (macOS):** `brew install --cask umutxyp/tap/beatra` (if Homebrew says the tap is
not trusted, run `brew trust --cask umutxyp/tap/beatra` once first).

<details>
<summary>Prefer to pick a file yourself?</summary>

Every file is in [Releases](https://github.com/umutxyp/beatra-player/releases/latest):

| System | File |
| --- | --- |
| Windows 10 / 11 | `Beatra-<version>-Windows-x64-Setup.exe` (or the `.msi`) · `Beatra-<version>-Windows-arm64-Setup.exe` (ARM) |
| macOS 10.14.6 or newer (Apple silicon: 11 or newer) | `Beatra-<version>-macOS-arm64.dmg` (Apple silicon) · `Beatra-<version>-macOS-x64.dmg` (Intel) |
| Linux (x86_64 and ARM64) | `Beatra-<version>-Linux-<arch>.AppImage` · `.deb` · `.rpm` (needs WebKitGTK 4.1: Ubuntu 22.04, Debian 12, Fedora 36 or newer) |

The `.sig` files and `latest.json` are for the app's automatic updates, not for downloading.

</details>

The macOS builds are signed with an Apple Developer ID and notarized by Apple,
so macOS opens them like any other app from the internet. The Windows builds are
not code-signed yet: if SmartScreen says "Windows protected your PC", choose
**More info → Run anyway** (once; updates install without asking). Every update
is also signed with the project's own key and checked before it is installed.

The [user guide](docs/guide/README.md) explains sign-in,
settings, the cache and troubleshooting in 30 languages.

### Supported systems

Beatra draws its window with the system's own web view (WebView2 on Windows,
WebKit on macOS and Linux), so the oldest system it runs on is set by that web
view as much as by the app.

| System | Oldest supported | Why not older |
| --- | --- | --- |
| Windows (x64, ARM64) | Windows 10 version 1709 (Enterprise LTSC: 2015 or later), Windows Server 2016 | WebView2 and Rust support Windows 10 and newer only. Windows 7, 8 and 8.1 stopped at WebView2 109 (January 2023), which gets no security fixes any more, and Rust dropped them in 2024. |
| macOS, Intel | macOS 10.14.6 Mojave, with Safari 14.1 or newer installed (Software Update) | The window uses the system's WebKit, which Safari updates. Safari 14.1 is the oldest whose WebKit lays the interface out correctly; macOS 10.13 cannot install it. |
| macOS, Apple silicon | macOS 11 Big Sur (every Apple silicon Mac) | — |
| Linux `.deb` | Ubuntu 22.04, Debian 12 or newer (and distributions based on them, such as Linux Mint 21) | Tauri 2 needs WebKitGTK 4.1, which older releases do not have. |
| Linux `.rpm` | Fedora 36 or newer | The same. |
| Linux AppImage | A distribution with glibc 2.35 or newer (Ubuntu 22.04's) and FUSE 2 (`libfuse2`) | It is built on Ubuntu 22.04 and runs where that system's libraries would. |

**Linux with an NVIDIA graphics card:** smooth scrolling depends on the
WebKitGTK version: with 2.54 or newer on Wayland, Beatra draws on the graphics
card; older versions draw on the processor, and scrolling can stutter. The
`.deb` and `.rpm` packages and the Arch package in
[packaging/aur/beatra-bin](packaging/aur/beatra-bin) (`makepkg -si` there) use
your system's WebKitGTK. The AppImage carries Ubuntu 22.04's older one, but uses
your system's instead whenever it is newer and starts (set
`BEATRA_BUNDLED_WEBKIT=1` to keep the bundled one). NVIDIA's driver has no
vertical-blank wait, which held WebKitGTK at 60 frames a second on faster
monitors; Beatra now paces it at the monitor's own refresh rate there
(`BEATRA_NO_VBLANK_FIX=1` turns that off).

Windows 10 versions before 1709 may work but are not supported by WebView2.
Windows installs the WebView2 runtime by itself on almost every Windows 10
computer; where it is missing, the installer downloads and installs it, which
needs an internet connection once.

## Privacy

What the app sends, and to whom:

| What | Where | Why |
| --- | --- | --- |
| Sign-in, your library actions and plays | beatra.app | The same as the web player |
| Tempo and key of songs you play (numbers only, never audio) | beatra.app | Better recommendations |
| The song you are playing (video id, title, artist, length, position) while you are signed in | beatra.app | Showing it live on your beatra.app profile, as the bot's and the web player's are. Kept only for about two minutes after the last update, never in the database; never sent for your own files. Who can see it follows Settings → Privacy & data → Share Listening History |
| A random install ID, app version, OS family – once a minute | beatra.app | Counting installs and how many are online. Not linked to your account; the server keeps only a hash |
| App version, OS family, language | beatra.app | Fetching service announcements (outages, important notices) |
| Your time zone's offset from UTC (e.g. +180 minutes) | beatra.app | Showing your recap's favourite hour in your own time |
| Update check | github.com | Automatic updates, or a notice of a new version when they are off (none for Flatpak, AUR and Scoop copies) |
| Audio requests | YouTube | Songs are fetched by the app itself, on your computer |
| The video id of a YouTube link you paste into Search | YouTube (oEmbed) | Showing the song's title and channel before it plays |
| The song you are playing (title, artist, cover) | The Discord app on your computer | Settings → Show on Discord (on by default; turn it off there). For your own files only that you are listening to your own music, unless you turn on Show my own files too |
| The first 4 characters of a hash of the video id | SponsorBlock (sponsor.ajay.app) | Skipping the parts of a music video that are not music |
| The songs you listen to (title, artist, length) | ListenBrainz (api.listenbrainz.org) | Only after you connect it in Settings → Integrations and while it is on |
| The songs you listen to (title, artist, length, when they started) | beatra.app, which passes them on to Last.fm | Only when Last.fm is offered, after you connect it in Settings → Integrations and while it is on. beatra.app keeps your Last.fm user name and an encrypted session key (never your Last.fm password) and does not keep the songs |
| Song titles and artists from a playlist you import | YouTube | Finding each song; done by the app on your computer |
| The playlist or album id of a link you import | Spotify, Deezer or Apple Music (the one the link is from) | Reading its songs; done by the app on your computer, no account needed |
| The artists you follow | beatra.app | Showing their new releases and notifying you; removed when you unfollow or delete your account |

Your own music files are read only on your computer: their names, tags and
covers are never sent anywhere (Discord shows them only if you turn on
Settings → Show my own files too). The now playing file is written only to the
folder you choose.

There are no third-party analytics, ad networks or crash-reporting SDKs. Free
accounts may hear a short voice announcement between songs when beatra.app turns
them on for their country (the recording comes from beatra.app; Premium has
none). The full policy is at [beatra.app/privacy](https://beatra.app/privacy).

## Building from source

You need Node.js 22 or newer, stable Rust, and the
[Tauri prerequisites](https://tauri.app/start/prerequisites/) for your system.

```sh
npm install
npm run app:dev      # run the app with hot reload
npm run app:build    # build an installer for this system (src-tauri/target/release/bundle)
```

To work on the interface without signing in, run `npm run dev` and open
<http://127.0.0.1:1420/#preview> in a browser. Sample data stands in for the
server ([src/dev/preview.ts](src/dev/preview.ts)). Add a page and options to the
address, for example `#preview/playlist?lang=de&np=1` (pages: `home`, `search`,
`liked`, `recent`, `playlists`, `playlist`, `settings`, `welcome`). This mode
only exists in development builds.

Checks:

```sh
npm run typecheck                                  # TypeScript
npm test                                           # the app's rules: import, search, recap, keys, formats…
npm run check:locales                              # all 30 translations complete
cargo test --manifest-path src-tauri/Cargo.toml    # Rust
```

## How it is put together

| Part | Where | What it does |
| --- | --- | --- |
| Interface | [src/](src/) | React pages, player state, the Web Audio graph (EQ, crossfade, normalization, limiter) |
| Analysis | [src/analysis/](src/analysis/) | AudioWorklet capture and a Web Worker that finds tempo and key |
| Mini player | [src/mini/](src/mini/) | Its own small window, driven by the main one |
| Stream resolver | [src/extractor/](src/extractor/) | A hidden window that finds a song's audio stream |
| Native core | [src-tauri/src/](src-tauri/src/) | Sign-in, API calls, downloads and cache, updates, media keys, tray, windows |

The web views have no network access of their own: their Content-Security-Policy
allows only the app's IPC. Requests to Beatra go through
[src-tauri/src/api.rs](src-tauri/src/api.rs), which accepts only a fixed list of
API paths. Each window is granted only the commands it uses
([src-tauri/capabilities/](src-tauri/capabilities/)).

## Security

- **No secrets in the app or in this repository.** Beatra is a public OAuth
  client: it signs in through the system browser with a loopback redirect
  (RFC 8252) and PKCE (RFC 7636). There is no client secret to extract.
- Tokens are issued by Beatra and short-lived. The refresh token lives in the
  operating system's credential store, the access token only in memory.
  Refresh tokens rotate; reusing an old one ends that sign-in everywhere.
- Updates are signed; the private key exists only in this repository's
  encrypted Actions secrets.
- Announcements from the server are shown as plain text, and their links may
  only point to beatra.app or this repository.
- `beatra://` links can only open a song, a playlist or an artist, by an id
  that is checked in Rust ([src-tauri/src/deeplink.rs](src-tauri/src/deeplink.rs));
  anything else is ignored. A link never changes a setting, and a song link
  never cuts into music that is playing: it is offered with Play now and Add
  to queue instead.
- System-wide keyboard shortcuts are off until you turn them on in Settings,
  and the page can't register keys of its own.
- Folders (your music, the now playing file) are chosen only with the system's
  folder picker, which the app's native side opens; the interface can't hand
  it a path. Your files are played by an opaque id, and only from inside the
  folders you chose ([src-tauri/src/local.rs](src-tauri/src/local.rs)).
- The ListenBrainz token is kept only in the operating system's credential
  store; the interface can save one but never read it back, and the requests
  can only go to api.listenbrainz.org.
- Last.fm needs an application secret that an open-source app can't keep, so
  it goes through beatra.app: you allow Beatra on last.fm itself, and the
  server keeps the secret and your session key (encrypted with a key that
  exists only on the server). The app never sees either, and the only page it
  opens for this is last.fm's own
  ([src-tauri/src/lastfm.rs](src-tauri/src/lastfm.rs)).

Please report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

## Releasing (maintainers)

Pushing a tag `v<version>` (matching `version` in
[src-tauri/tauri.conf.json](src-tauri/tauri.conf.json) and
[src-tauri/Cargo.toml](src-tauri/Cargo.toml)) builds every platform in GitHub
Actions and creates a **draft** release with the installers and the signed
update manifest (`latest.json`). Nothing reaches users until the draft is
published. The workflow needs the repository secrets
`TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

## Contributing

Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).
Translations live in [src/locales/](src/locales/) – `en.json` is the source.

## License

The code is [MIT licensed](LICENSE). The Beatra name and logo are not covered by
the license: forks and modified builds must use their own name and icon and must
not present themselves as the official app.
