/** One playable song, whatever API it came from (see normalizeTrack). */
export interface Track {
  /** YouTube video id — what is downloaded and played. Null until resolved. */
  videoId: string | null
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
  launchAtLogin: boolean
  crossfadeSec: number
  normalize: boolean
  eqEnabled: boolean
  eqPreset: string
  eqBands: number[]
  volume: number
  cacheLimitMb: number
  miniOnTop: boolean
  /** Download and install new versions by themselves (on by default). */
  autoUpdate: boolean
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
