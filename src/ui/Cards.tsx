import type { ArtistSummary, Mix, PlaylistSummary, Track } from "../lib/types"
import { fill, plural, useT } from "../lib/i18n"
import { navigate, toast } from "../lib/app"
import { t as dict } from "../lib/i18n"
import { api } from "../lib/api"
import { cancelWarm, playTracks, warm } from "../player/player"
import { openTrackMenu } from "./ui"
import { Art } from "./common"
import { Play } from "./icons"

export function TrackCard({ track, list, index, context }: { track: Track; list: Track[]; index: number; context: string }) {
  const t = useT()
  // One click anywhere on the card plays it (the artist name still opens the artist).
  const play = () => playTracks(list, index)
  return (
    <div
      className="card"
      role="button"
      tabIndex={0}
      aria-label={`${t.play}: ${track.title}`}
      onClick={play}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          play()
        }
      }}
      onMouseEnter={() => warm(track)}
      onMouseLeave={cancelWarm}
      onContextMenu={(e) => openTrackMenu(e, track, `${context}:${index}`)}
    >
      <div className="art">
        <Art src={track.artwork} />
        <button
          className="play-fab"
          aria-label={t.play}
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation()
            play()
          }}
        >
          <Play size={18} />
        </button>
      </div>
      <div className="label" title={track.title}>
        {track.title}
      </div>
      <div className="sub">
        <ArtistLink line={track.artist} />
      </div>
    </div>
  )
}

export function PlaylistCard({ playlist, onOpen }: { playlist: PlaylistSummary; onOpen?: () => void }) {
  const t = useT()
  return (
    <button
      className="card"
      onClick={() => {
        onOpen?.()
        navigate({ name: "playlist", id: playlist.id })
      }}
    >
      <div className="art">
        <Art src={playlist.image} />
      </div>
      <div className="label">{playlist.name}</div>
      <div className="sub">{[playlist.owner, playlist.trackCount ? plural(t.songCount, playlist.trackCount) : null].filter(Boolean).join(" · ")}</div>
    </button>
  )
}

/** An artist opens their page (or, without an id, a search for them). */
export function openArtist(a: ArtistSummary) {
  navigate({ name: "artist", id: a.id, title: a.name, image: a.image })
}

/** The first name in an artist line ("Duman, maNga" → "Duman", "A feat. B" → "A"). */
export function mainArtist(line: string | null | undefined): string | null {
  const name = (line || "").split(/\s*(?:,|&|\bfeat\.?|\bft\.?|\bx\b|\/|;)\s*/i)[0]?.trim()
  return name || null
}

/** Opens the page of the artist named in a song's artist line. */
export function openArtistByName(line: string | null | undefined) {
  const name = mainArtist(line)
  if (name) navigate({ name: "artist", id: "", title: name })
}

/** A link-like artist name: opens their page. */
export function ArtistLink({ line, className }: { line: string | null | undefined; className?: string }) {
  if (!line) return null
  return (
    <button
      className={`artist-link ${className ?? ""}`}
      onClick={(e) => {
        e.stopPropagation()
        openArtistByName(line)
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {line}
    </button>
  )
}

/**
 * Plays an artist: their popular songs, and the radio carries on with similar
 * music after them. Real songs from the artist's page, so the player shows the
 * song that plays (not the artist's name and photo in place of a song).
 */
export async function playArtist(artist: ArtistSummary) {
  try {
    const page = await api.artistPage(artist.id, artist.name, artist.image)
    const songs = page.topSongs.length ? page.topSongs : page.songs
    if (songs.length) return playTracks(songs.slice(0, 20), 0, { radio: true })
  } catch {
    // Offline or no such artist: said below.
  }
  toast(dict().somethingWrong)
}

/** A click opens the artist; the button in the middle of the photo plays them. */
export function ArtistCard({ artist, onOpen, onPlay }: { artist: ArtistSummary; onOpen: () => void; onPlay?: () => void }) {
  const t = useT()
  return (
    <div
      className="card artist"
      role="button"
      tabIndex={0}
      aria-label={artist.name}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onOpen()
        }
      }}
    >
      <div className="art">
        <Art src={artist.image} round name={artist.name} />
        <button
          className="play-fab"
          aria-label={`${t.play}: ${artist.name}`}
          onClick={(e) => {
            e.stopPropagation()
            onPlay?.()
            void playArtist(artist)
          }}
        >
          <Play size={18} />
        </button>
      </div>
      <div className="label">{artist.name}</div>
    </div>
  )
}

export function ShelfSkeleton({ round }: { round?: boolean }) {
  return (
    <div className="shelf">
      {Array.from({ length: 7 }, (_, i) => (
        <div key={i} className="card">
          <div className="art skeleton" style={round ? { borderRadius: "50%" } : undefined} />
          <div className="skeleton" style={{ height: 12, marginTop: 10, width: "80%", borderRadius: 4 }} />
          <div className="skeleton" style={{ height: 10, marginTop: 6, width: "50%", borderRadius: 4 }} />
        </div>
      ))}
    </div>
  )
}

/** One of the listener's own mixes: a mosaic of four covers with its name over it. */
export function MixCard({ mix }: { mix: Mix }) {
  const t = useT()
  const title = mixTitle(mix, t)
  return (
    <div
      className="card mix"
      onClick={() => navigate({ name: "mix", id: mix.id })}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          navigate({ name: "mix", id: mix.id })
        }
      }}
    >
      <div className={`art mosaic kind-${mix.kind}`}>
        <MixCover mix={mix} />
        <span className="mix-name">{title}</span>
        <button
          className="play-fab"
          aria-label={t.play}
          onClick={(e) => {
            e.stopPropagation()
            playTracks(mix.tracks, 0)
          }}
        >
          <Play size={18} />
        </button>
      </div>
      <div className="label">{title}</div>
      <div className="sub">{mixSubtitle(mix, t)}</div>
    </div>
  )
}

export function MixCover({ mix }: { mix: Mix }) {
  const covers = mix.covers.length >= 4 ? mix.covers.slice(0, 4) : mix.covers.slice(0, 1)
  return (
    <div className={`mosaic-grid n${covers.length}`}>
      {covers.map((c, i) => (
        <Art key={i} src={c} />
      ))}
    </div>
  )
}

type Dict = ReturnType<typeof useT>

export function mixTitle(mix: Mix, t: Dict): string {
  switch (mix.kind) {
    case "daily":
      return fill(t.mixDaily, { n: mix.index })
    case "discover":
      return t.mixDiscover
    case "repeat":
      return t.mixRepeat
    case "throwback":
      return t.mixThrowback
    case "energy":
      return t.mixEnergy
    case "chill":
      return t.mixChill
    case "artist":
      return fill(t.mixArtist, { artist: mix.seedArtists[0] ?? "" })
  }
}

export function mixSubtitle(mix: Mix, t: Dict): string {
  if (!mix.seedArtists.length) return plural(t.songCount, mix.tracks.length)
  return fill(t.mixWith, { artists: mix.seedArtists.join(", ") })
}
