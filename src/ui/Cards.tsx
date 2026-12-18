import type { ArtistSummary, PlaylistSummary, Track } from "../lib/types"
import { plural, useT } from "../lib/i18n"
import { navigate } from "../lib/app"
import { cancelWarm, playTracks, startRadio, warm } from "../player/player"
import { openTrackMenu } from "./ui"
import { Art } from "./common"
import { Play, Radio } from "./icons"

export function TrackCard({ track, list, index, context }: { track: Track; list: Track[]; index: number; context: string }) {
  const t = useT()
  return (
    <div
      className="card"
      onDoubleClick={() => playTracks(list, index)}
      onMouseEnter={() => warm(track)}
      onMouseLeave={cancelWarm}
      onContextMenu={(e) => openTrackMenu(e, track, `${context}:${index}`)}
    >
      <div className="art">
        <Art src={track.artwork} />
        <button className="play-fab" aria-label={t.play} onClick={() => playTracks(list, index)}>
          <Play size={18} />
        </button>
      </div>
      <div className="label" title={track.title}>
        {track.title}
      </div>
      <div className="sub">{track.artist}</div>
    </div>
  )
}

export function PlaylistCard({ playlist }: { playlist: PlaylistSummary }) {
  const t = useT()
  return (
    <button className="card" onClick={() => navigate({ name: "playlist", id: playlist.id })}>
      <div className="art">
        <Art src={playlist.image} />
      </div>
      <div className="label">{playlist.name}</div>
      <div className="sub">{[playlist.owner, playlist.trackCount ? plural(t.songCount, playlist.trackCount) : null].filter(Boolean).join(" · ")}</div>
    </button>
  )
}

/** Artists have no page in the desktop app yet; a click starts radio from their search. */
export function ArtistCard({ artist, onOpen }: { artist: ArtistSummary; onOpen: () => void }) {
  const t = useT()
  return (
    <div className="card artist" onClick={onOpen}>
      <div className="art">
        <Art src={artist.image} round name={artist.name} />
        <button
          className="play-fab"
          aria-label={t.startRadio}
          onClick={(e) => {
            e.stopPropagation()
            startRadio({ videoId: null, trackId: null, songId: null, title: artist.name, artist: artist.name, duration: 0, artwork: artist.image })
          }}
        >
          <Radio size={18} />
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
