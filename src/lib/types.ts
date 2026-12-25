/** One playable song, whatever API it came from (see normalizeTrack). */
export interface Track {
  /** YouTube video id — what is downloaded and played. Null until resolved. */
  videoId: string | null
  /** The app looked `videoId` up itself: the server's copy of the song has none. */
  lookedUp?: true
  /** Beatra catalogue id, when the song is in the catalogue. */
  trackId: string | null
  songId: string | null
  title: string
  artist: string | null
  /** Seconds (0 = unknown). */
  duration: number
  artwork: string | null
  /** Picked by the radio rather than by the listener. */
  radio?: boolean
  /**
   * One of the listener's own music files (src-tauri/src/local.rs): the
   * index's opaque id, never a path. Such a song plays from disk through the
   * native engine; nothing about it goes to Beatra's servers or YouTube.
   */
  localId?: string
}

export interface User {
  id: string
  name: string | null
  avatar: string | null
  plan: { tier: string; isPremium: boolean }
  links: { premium: string; account: string }
}

export interface AuthStatus {
  signedIn: boolean
  offline: boolean
  user: User | null
}

export interface PlaylistSummary {
  id: string
  name: string
  image: string | null
  trackCount: number
  owner: string | null
}

export interface PlaylistDetail extends PlaylistSummary {
  description: string
  isPublic: boolean
  ownerId: string | null
  tracks: Track[]
}

export interface ArtistSummary {
  id: string
  name: string
  image: string | null
}

/** An artist the listener follows (GET /api/desktop/v1/follows). */
export interface FollowedArtist extends ArtistSummary {
  /** ISO time. */
  followedAt: string
}

export type ReleaseType = "album" | "single" | "ep"

/** An album, single or EP of an artist the listener follows (GET /api/desktop/v1/releases). */
export interface Release {
  /** Deezer's album id. */
  id: string
  title: string
  type: ReleaseType
  artistId: string
  artistName: string
  /** ISO time: the day it came out, at 00:00 UTC. */
  releaseDate: string
  artwork: string | null
  /** New since the app last looked (only when it asked with `since`). */
  isNew?: boolean
}

/** A release with its songs, ready to play. */
export interface ReleaseDetail extends Release {
  tracks: Track[]
}

export interface HomeData {
  forYou: Track[]
  recent: Track[]
  topSongs: Track[]
  topArtists: ArtistSummary[]
  playlists: PlaylistSummary[]
}

export interface Settings {
  /** "auto" or one of the codes in LANGUAGES (src/lib/i18n.ts). */
  language: string
  closeToTray: boolean
  notifications: boolean
  /** A notification when followed artists put out something new (src/lib/releases.ts). */
  releaseNotifications: boolean
  launchAtLogin: boolean
  crossfadeSec: number
  normalize: boolean
  eqEnabled: boolean
  eqPreset: string
  eqBands: number[]
  /** The sound effect after the EQ: one of FX_MODES (src/player/dsp-fx.ts), "off" by default. */
  fxMode: string
  /** How strong the effect is, 0–100 (60 by default). */
  fxAmount: number
  volume: number
  cacheLimitMb: number
  miniOnTop: boolean
  /** Download and install new versions by themselves (on by default). */
  autoUpdate: boolean
  /** Shows the diagnostic log in Settings (the log itself is always kept, in memory). */
  developerMode: boolean
  /** Shows the song on the listener's Discord profile (src-tauri/src/discord.rs). */
  discordPresence: boolean
  /** Discord shows the listener's own files by name too (off: only "own music"; src-tauri/src/controls.rs). */
  discordOwnFiles: boolean
  /** The chosen audio output's id (null: follow the system's default). */
  outputDevice: string | null
  /** System-wide player keys (src-tauri/src/shortcuts.rs), off by default. */
  globalShortcuts: boolean
  // Appearance (src/lib/theme.ts, ui/AppearanceSetting.tsx).
  /** "dark" (the default), "light" or "system" (follows the computer's appearance). */
  theme: "dark" | "light" | "system"
  /** One of ACCENTS' ids (src/lib/theme-core.ts), or "artwork": the playing song's cover. */
  accent: string
  /** Shorter song rows. */
  compactLists: boolean
  /** How the big cover in Now Playing moves (src/ui/coverMotion.ts). */
  coverMotion: "still" | "pulse" | "glow" | "vinyl"

  // ── Integrations: ListenBrainz, Last.fm and the now playing file ──
  /** Send listens to ListenBrainz (src-tauri/src/listenbrainz.rs); the token is in the keychain. */
  listenbrainzEnabled: boolean
  /** Scrobble to Last.fm through Beatra's server (src-tauri/src/lastfm.rs), once connected. On by default. */
  lastfmEnabled: boolean
  /** Write the song playing to files for streaming software (src-tauri/src/nowplaying_file.rs). */
  nowPlayingFileEnabled: boolean
  /** The folder for those files (set only by Rust's folder picker). */
  nowPlayingDir: string | null
  /** now-playing.txt's line: {title}, {artist}, {album}. At most 200 characters, one line. */
  nowPlayingFormat: string

  /** Local files: the chosen music folders (set only through the folder picker: ipc.localFoldersAdd). */
  localFolders: string[]
}

export interface LyricLine {
  time: number
  text: string
}

export interface Lyrics {
  plain: string | null
  synced: LyricLine[] | null
  source: string
}

export interface CacheInfo {
  usedBytes: number
  limitBytes: number
  count: number
}

export interface Prepared {
  mime: string
  size: number
  loudnessDb: number | null
  durationSec: number | null
  cached: boolean
}

export type RepeatMode = "off" | "all" | "one"

export interface ArtistDetail {
  id: string
  name: string
  image: string | null
  bio: string | null
  listeners: number | null
  topSongs: Track[]
  songs: Track[]
  similar: ArtistSummary[]
  playlists: PlaylistSummary[]
}

export type MixKind = "daily" | "discover" | "repeat" | "throwback" | "energy" | "chill" | "artist"

export interface Mix {
  id: string
  kind: MixKind
  index: number
  seedArtists: string[]
  covers: string[]
  tracks: Track[]
}

export type TopResult = { type: "artist"; artist: ArtistSummary } | { type: "song"; song: Track } | { type: "playlist"; playlist: PlaylistSummary }

export interface SearchResults {
  top: TopResult | null
  artists: ArtistSummary[]
  songs: Track[]
  playlists: PlaylistSummary[]
}

export interface UserProfile {
  id: string
  name: string
  avatar: string | null
  isPremium: boolean
  public: boolean
  playlists: PlaylistSummary[]
  topArtists: ArtistSummary[]
  topTracks: Track[]
  recent: Track[]
}
