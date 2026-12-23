import { invoke, convertFileSrc } from "@tauri-apps/api/core"
import type { AuthStatus, CacheInfo, Prepared, Settings } from "./types"
import type { PlayReport } from "./play-report-core"

/**
 * Typed wrappers over the Rust commands. The web view has no network access of
 * its own; everything that leaves the machine goes through these.
 */

export type FallbackCommand =
  | { kind: "load"; id: string; start?: number; autoplay?: boolean }
  | { kind: "play" | "pause" | "stop" | "state" }
  | { kind: "seek"; sec: number }
  | { kind: "volume"; value: number }

export interface FallbackState {
  state: "idle" | "loading" | "playing" | "paused" | "buffering" | "ended" | "error"
  id?: string
  position: number
  duration: number
  error?: string
}

/** The native audio engine's output (src-tauri/src/audio). */
export interface AudioStatus {
  available: boolean
  disabled: boolean
  device: string | null
  rate: number
  channels: number
  format: string | null
  error: string | null
  /** The native engine decodes Opus (WebM, YouTube's best stream): Premium fetches it. */
  opus?: boolean
}

export interface AudioLoadResult {
  token: number
  superseded: boolean
  duration: number
  paused: boolean
}

export interface ApiResponse<T = any> {
  status: number
  data: T
}

export const ipc = {
  authStatus: () => invoke<AuthStatus>("auth_status"),
  signIn: () => invoke<AuthStatus>("auth_sign_in"),
  cancelSignIn: () => invoke<void>("auth_cancel_sign_in"),
  signOut: () => invoke<void>("auth_sign_out"),

  api: <T = any>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, opts: { query?: Record<string, string>; body?: unknown } = {}) =>
    invoke<ApiResponse<T>>("api_request", { method, path, query: opts.query ?? null, body: opts.body ?? null }),

  /** Find a song's stream without downloading it (cached in Rust until the URL expires). */
  resolveStream: (videoId: string, prefer: "opus" | "aac") => invoke<unknown>("resolve_stream", { videoId, prefer }),
  mediaPrepare: (videoId: string, prefer: "opus" | "aac") => invoke<Prepared>("media_prepare", { videoId, prefer }),
  /** Which of these songs play with no network (whole on disk, in a form the engine reads). */
  mediaOnDisk: (videoIds: string[], prefer: "opus" | "aac") => invoke<boolean[]>("media_on_disk", { videoIds, prefer }),
  /** The songs still wanted downloaded: every other download stops. */
  mediaKeep: (videoIds: string[]) => invoke<void>("media_keep", { videoIds }),
  /**
   * SponsorBlock's "not music" parts of a song ([start, end] seconds): looked
   * up in Rust by a 4-character hash prefix only, cached there for a week.
   */
  sponsorSegments: (videoId: string, durationSec: number | null) =>
    invoke<[number, number][]>("sponsor_segments", { videoId, durationSec }),
  /** The last-resort player (YouTube's embed in a hidden window); see src/player/remote.ts. */
  fallback: (command: FallbackCommand) => invoke<FallbackState>("fallback_command", { command }),
  /** The native audio engine (src/player/native.ts drives it). */
  audioStatus: () => invoke<AudioStatus>("audio_status"),
  audioLoad: (args: { videoId: string; gainDb: number; fadeSec: number; startAt: number | null; autoplay: boolean; durationSec: number | null; trimLead: boolean }) =>
    invoke<AudioLoadResult>("audio_load", args),
  audioPlay: () => invoke<void>("audio_play"),
  audioPause: () => invoke<void>("audio_pause"),
  audioHush: () => invoke<void>("audio_hush"),
  audioStop: () => invoke<void>("audio_stop"),
  audioSeek: (sec: number) => invoke<void>("audio_seek", { sec }),
  audioSetVolume: (volume: number) => invoke<void>("audio_set_volume", { volume }),
  audioSetTrackGain: (gainDb: number) => invoke<void>("audio_set_track_gain", { gainDb }),
  audioSetEq: (enabled: boolean, bands: number[]) => invoke<void>("audio_set_eq", { enabled, bands }),
  /** The sound effect after the EQ: one of FX_MODES (src/player/dsp-fx.ts), amount 0–100. */
  audioSetFx: (mode: string, amount: number) => invoke<void>("audio_set_fx", { mode, amount }),
  audioReload: () => invoke<void>("audio_reload"),
  audioCapture: (id: string, seconds: number) => invoke<void>("audio_capture", { id, seconds }),
  audioCaptureStop: () => invoke<void>("audio_capture_stop"),
  /** The finished capture: little-endian f32 samples. */
  audioCaptureTake: (id: string) => invoke<ArrayBuffer>("audio_capture_take", { id }),
  cacheInfo: () => invoke<CacheInfo>("cache_info"),
  cacheClear: () => invoke<CacheInfo>("cache_clear"),

  settingsGet: () => invoke<Settings>("settings_get"),
  settingsSet: (patch: Partial<Settings>) => invoke<Settings>("settings_set", { patch }),

  controlsUpdate: (now: {
    key: string
    title: string
    artist: string | null
    artwork: string | null
    duration: number
    position: number
    playing: boolean
    stopped: boolean
    /** For Discord's status: the song's catalogue id and the buttons' labels. */
    trackId: string | null
    listenLabel: string
    getLabel: string
    /** What Discord says while one of the listener's own files plays and they keep those off it. */
    ownMusicLabel: string
    /** "Paused" in the listener's language: Discord shows "⏸ Paused · Artist" while paused. */
    pausedLabel: string
    local?: boolean
    /** For the tray: the song's heart, Shuffle and Repeat. */
    liked?: boolean | null
    shuffle?: boolean
    repeat?: "off" | "all" | "one"
  }) => invoke<void>("controls_update", { now }),
  notifyTrack: (title: string, artist: string | null) => invoke<void>("notify_track", { title, artist }),
  /** New releases of followed artists: one notification, words in the app's language (shown unless turned off in Settings). */
  notifyReleases: (title: string, body: string) => invoke<void>("notify_releases", { title, body }),
  openExternal: (url: string) => invoke<void>("open_external", { url }),
  /**
   * Settings → Premium subscription: Rust asks the server for PayPal's page to
   * change the payment method and opens it only if it is PayPal's own
   * (src-tauri/src/premium.rs). The page never sees the link.
   */
  premiumUpdatePayment: () => invoke<{ ok: boolean; error?: string }>("premium_update_payment"),
  /** fullscreen_on/off: focus mode (src/ui/FocusMode.tsx); off only undoes what on did. */
  windowAction: (action: "minimize" | "toggle_maximize" | "close" | "quit" | "show_main" | "fullscreen_on" | "fullscreen_off") => invoke<void>("window_action", { action }),
  /** Keeps the display from dimming and locking while focus mode is open (src-tauri/src/awake.rs). */
  keepAwake: (on: boolean) => invoke<void>("keep_awake", { on }),
  /** Focus mode's own background picture (src-tauri/src/focus_picture.rs): Rust's picker, a data: URL back; null when cancelled. */
  focusPicturePick: (title: string) => invoke<string | null>("focus_picture_pick", { title }),
  focusPictureGet: () => invoke<string | null>("focus_picture_get"),
  focusPictureRemove: () => invoke<void>("focus_picture_remove"),
  /** Whether the main window cannot be seen; "window:visibility" tells each change after that. */
  mainHidden: () => invoke<boolean>("main_hidden"),
  /** The processor's threads and the installed memory, for the power tier (src/lib/power.ts). */
  deviceInfo: () => invoke<{ threads: number; memoryMib: number }>("device_info"),
  miniToggle: () => invoke<void>("mini_toggle"),
  playerBroadcast: (state: unknown) => invoke<void>("player_broadcast", { state }),
  playerCommand: (action: string, value: number | null = null) => invoke<void>("player_command", { action, value }),
  /** A play that ended, for Beatra's history (src-tauri/src/plays.rs: kept on disk until the server has it). */
  playReport: (play: PlayReport) => invoke<void>("plays_report", { play }),
  /** How far the song playing has got (null: nothing to keep), reported for it if Beatra quits. */
  playProgress: (play: PlayReport | null, playing: boolean) => invoke<void>("plays_progress", { play, playing }),
  /** The network is back: waiting plays and scrobbles go now, with no pause left from the failures before. */
  playsWake: () => invoke<void>("plays_wake"),
  /** The library pages as last seen, on disk for offline (src-tauri/src/saved_pages.rs). */
  pagesGet: (key: string) => invoke<string | null>("pages_get", { key }),
  pagesPut: (key: string, entry: string) => invoke<void>("pages_put", { key, entry }),
  pagesClear: () => invoke<void>("pages_clear"),

  /** The diagnostic log (Settings → Developer mode); see src/lib/devlog.ts. */
  devLog: (level: "error" | "warn" | "info", message: string) => invoke<void>("dev_log", { level, message }),
  devLogs: () => invoke<string>("dev_logs"),
  devLogsClear: () => invoke<void>("dev_logs_clear"),
  /** Settings → Show on Discord: whether this build has it, and whether Discord is connected (discord.rs). */
  discordStatus: () => invoke<{ available: boolean; connected: boolean }>("discord_status"),
  /** A pasted YouTube link's title and channel (links.rs; YouTube's oEmbed). */
  linkInfo: (videoId: string) => invoke<{ title: string; artist: string | null }>("link_info", { videoId }),
  /** Closes Beatra and starts it again, repaired (see instance.rs). */
  repairRestart: () => invoke<void>("repair_restart"),

  /** Settings → Audio → Output: the devices the music can come out of (audio/mod.rs). */
  audioDevices: () => invoke<AudioDevices>("audio_devices"),
  /** Quick reports with the low end, while the cover's beat is drawn (src/ui/coverMotion.ts). */
  audioMeter: (on: boolean) => invoke<void>("audio_meter", { on }),
  /** A device's id from audioDevices, or null for the system's default. Music moves at once. */
  setOutputDevice: (id: string | null) => invoke<Settings & PlatformSettings>("settings_set", { patch: { outputDevice: id } }),
  /** Settings → General → Global shortcuts (shortcuts.rs). */
  globalShortcuts: () => invoke<ShortcutsStatus>("global_shortcuts_status"),
  /** On or off (saved as a setting); on again retries keys another app had. */
  setGlobalShortcuts: (on: boolean) => invoke<ShortcutsStatus>("global_shortcuts_set", { on }),
  /** The beatra:// link Beatra was opened with, once (deeplink.rs; src/lib/deeplink.ts). */
  deepLinkTake: () => invoke<DeepLink | null>("deep_link_take"),
}

/** Settings kept in Rust that src/lib/types.ts Settings may not list yet. */
export interface PlatformSettings {
  /** cpal's device id, or null for the system's default (followed as it changes). */
  outputDevice: string | null
  /** System-wide keys for the player (off by default). */
  globalShortcuts: boolean
}

export interface AudioDevice {
  id: string
  name: string
  /** The system's default output now. */
  default: boolean
}

export interface AudioDevices {
  devices: AudioDevice[]
  /** The chosen device (null: the system's default). */
  selected: string | null
  /** The device the music comes out of now, when the engine has one open. */
  current: string | null
  /** The chosen device is not plugged in: the default plays until it is back. */
  missing: boolean
}

export interface ShortcutsStatus {
  /** False on a Wayland desktop, which gives apps no system-wide keys. */
  supported: boolean
  enabled: boolean
  keys: { action: "toggle" | "next" | "previous" | "like" | "show"; keys: string; registered: boolean }[]
}

/** A checked beatra:// link (only these three kinds ever arrive). */
export interface DeepLink {
  kind: "song" | "playlist" | "artist"
  id: string
  /** Counts the links: each is acted on once. */
  seq: number
}

/** URL the <audio> element plays a cached/downloading song from (media:// scheme). */
export function mediaUrl(videoId: string): string {
  return convertFileSrc(videoId, "media")
}

export function errorCode(err: unknown): string {
  return typeof err === "string" ? err : err instanceof Error ? err.message : "internal"
}

// ── Settings → Integrations ──────────────────────────────────────────────────

/** What the page knows of the ListenBrainz account: never the token itself. */
export interface ListenBrainzStatus {
  connected: boolean
  user: string | null
  /** ListenBrainz no longer accepts the saved token: connect again. */
  rejected: boolean
  /** The system has no keychain: the token lasts until Beatra closes. */
  sessionOnly: boolean
  /** Listens waiting to be sent. */
  pending: number
}

/** A song as ListenBrainz is told of it. */
export interface ListenBrainzTrack {
  title: string
  artist: string | null
  album: string | null
  duration: number
  videoId: string | null
}

/** What the page knows of Last.fm (through Beatra's server): never a key. */
export interface LastfmStatus {
  /** The server offers Last.fm; when false the option is not shown at all. */
  available: boolean
  connected: boolean
  username: string | null
  /** Last.fm no longer accepts the connection: connect again. */
  invalid: boolean
  /** Scrobbles waiting to be sent. */
  pending: number
}

/** A song as Last.fm is told of it. */
export interface LastfmTrack {
  title: string
  artist: string | null
  album: string | null
  duration: number
}

export interface NowPlayingFileReport {
  title: string
  artist: string | null
  album: string | null
  artwork: string | null
  duration: number
  position: number
  playing: boolean
  stopped: boolean
}

export const integrationsIpc = {
  /** ListenBrainz (src-tauri/src/listenbrainz.rs); every request goes from Rust to api.listenbrainz.org. */
  listenbrainzStatus: () => invoke<ListenBrainzStatus>("listenbrainz_status"),
  /** Checks the token with ListenBrainz and keeps it in the keychain. Errors: invalid_input, forbidden, network, timeout, unavailable. */
  listenbrainzConnect: (token: string) => invoke<ListenBrainzStatus>("listenbrainz_connect", { token }),
  listenbrainzDisconnect: () => invoke<ListenBrainzStatus>("listenbrainz_disconnect"),
  listenbrainzPlayingNow: (track: ListenBrainzTrack) => invoke<void>("listenbrainz_playing_now", { track }),
  /** `listenedAt`: unix seconds when the song started. */
  listenbrainzListen: (track: ListenBrainzTrack, listenedAt: number) => invoke<void>("listenbrainz_listen", { track, listenedAt }),
  /** listenbrainz.org/settings, where the token is. */
  listenbrainzOpenSettings: () => invoke<void>("listenbrainz_open_settings"),

  /** Last.fm (src-tauri/src/lastfm.rs), through Beatra's server; `refresh` asks the server, else what is known. */
  lastfmStatus: (refresh: boolean) => invoke<LastfmStatus>("lastfm_status", { refresh }),
  /** Opens Last.fm's page to allow Beatra in the browser. Errors: unavailable, no_browser, not_signed_in. */
  lastfmConnect: () => invoke<void>("lastfm_connect"),
  lastfmDisconnect: () => invoke<LastfmStatus>("lastfm_disconnect"),
  lastfmNowPlaying: (track: LastfmTrack) => invoke<void>("lastfm_now_playing", { track }),
  /** `startedAt`: unix seconds when the song started. */
  lastfmScrobble: (track: LastfmTrack, startedAt: number) => invoke<void>("lastfm_scrobble", { track, startedAt }),
  /** last.fm/settings/applications, where Beatra's access can be removed on Last.fm's side too. */
  lastfmOpenApps: () => invoke<void>("lastfm_open_apps"),

  /** The now playing files (src-tauri/src/nowplaying_file.rs). */
  nowPlayingFileUpdate: (now: NowPlayingFileReport) => invoke<void>("now_playing_file_update", { now }),
  nowPlayingFileClear: () => invoke<void>("now_playing_file_clear"),
  /** The system's folder picker, titled in the app's language; null when cancelled. */
  nowPlayingFilePickFolder: (title: string) => invoke<Settings | null>("now_playing_file_pick_folder", { title }),
  nowPlayingFileOpenFolder: () => invoke<void>("now_playing_file_open_folder"),
  nowPlayingFileStatus: () => invoke<{ folderExists: boolean }>("now_playing_file_status"),
}

// ── Local files (src-tauri/src/local.rs) ────────────────────────────────────
// The listener's own music: folders are added only through the system's folder
// picker, which Rust opens; songs go by opaque ids, never by path.

/** One of the listener's own songs as the index gives it. */
export interface LocalTrack {
  id: string
  title: string
  artist: string | null
  album: string | null
  albumArtist: string | null
  /** Seconds (0: not known). */
  duration: number
  /** The cover's id (see localCoverUrl). */
  cover: string | null
  trackNo: number | null
  discNo: number | null
  year: number | null
  /** From the file's ReplayGain tag, relative to the player's common level (as YouTube's loudnessDb). */
  loudnessDb: number | null
}

export interface LocalFolder {
  /** The folder's own name (the whole path for a drive). */
  name: string
  path: string
  /** Not there now (an unplugged drive): its songs are out of the list until it is back. */
  missing: boolean
}

/** The library's state: from localStatus and the "local:status" event. */
export interface LocalStatus {
  scanning: boolean
  /** Music files looked at in the scan under way (or the last one). */
  scanned: number
  tracks: number
  /** Files found that Beatra cannot play (Opus). */
  unsupported: number
  /** The scan stopped at 50,000 files. */
  limited: boolean
  lastScan: number | null
  /** Moves when the songs change: reload them. */
  revision: number
  folders: LocalFolder[]
}

export type LocalAddOutcome = "added" | "cancelled" | "duplicate" | "limit" | "invalid"

export const localIpc = {
  /** Opens the system's folder picker (`title`: its title, in the app's language). */
  foldersAdd: (title: string) => invoke<{ outcome: LocalAddOutcome; status: LocalStatus }>("local_folders_add", { title }),
  /** Takes the folder at `index` of the list out (its files stay where they are). */
  foldersRemove: (index: number) => invoke<LocalStatus>("local_folders_remove", { index }),
  scan: () => invoke<void>("local_scan"),
  status: () => invoke<LocalStatus>("local_status"),
  library: () => invoke<LocalTrack[]>("local_library"),
  /** One song as the player starts it (its loudness and length); null when it is no longer in the library. */
  track: (id: string) => invoke<LocalTrack | null>("local_track", { id }),
}

/** The song key the native engine takes for a local song (src-tauri/src/audio/mod.rs). */
export function localKey(localId: string): string {
  return `local:${localId}`
}

/** A local song's id or a cover's id: 32 hex digits. */
export function isLocalId(id: unknown): id is string {
  return typeof id === "string" && /^[0-9a-f]{32}$/.test(id)
}

/** Where a local song's cover is shown from (the localcover: scheme). */
export function localCoverUrl(coverId: string | null | undefined): string | null {
  return isLocalId(coverId) ? convertFileSrc(coverId, "localcover") : null
}
