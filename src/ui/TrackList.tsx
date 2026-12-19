import { ArtistLink } from "./Cards"
import { memo } from "react"
import { useStore } from "../lib/store"
import { formatTime, trackKey } from "../lib/format"
import { useT } from "../lib/i18n"
import type { Track } from "../lib/types"
import { playerStore, playTracks, like, toggle, currentTrack, warm, cancelWarm } from "../player/player"
import { menuStore, openTrackMenu } from "./ui"
import { Art } from "./common"
import { Heart, More, Play } from "./icons"

/** A numbered list of songs; double-click (or the play button) plays from that row. */
export function TrackList({ tracks, showArt = true, context, onPlayTrack }: {
  tracks: Track[]
  showArt?: boolean
  context: string
  /** A row was started (not paused): the search page reports which result was played. */
  onPlayTrack?: (track: Track, index: number) => void
}) {
  const current = useStore(playerStore, (s) => (s.index >= 0 ? s.queue[s.index] : null))
  const playing = useStore(playerStore, (s) => s.playing)
  const liked = useStore(playerStore, (s) => s.liked)
  const menu = useStore(menuStore)
  const currentKey = current ? trackKey(current) : null

  return (
    <div className="tracks" role="list">
      {tracks.map((track, i) => {
        const key = `${context}:${i}`
        return (
          <Row
            key={key}
            rowKey={key}
            track={track}
            index={i}
            showArt={showArt}
            isCurrent={currentKey === trackKey(track)}
            playing={playing}
            liked={!!(track.videoId && liked[track.videoId])}
            menuOpen={menu?.key === key}
            onPlay={() => {
              if (currentKey === trackKey(track) && currentTrack()) toggle()
              else {
                onPlayTrack?.(track, i)
                playTracks(tracks, i)
              }
            }}
          />
        )
      })}
    </div>
  )
}

const Row = memo(function Row({
  track,
  index,
  showArt,
  isCurrent,
  playing,
  liked,
  menuOpen,
  rowKey,
  onPlay,
}: {
  track: Track
  index: number
  showArt: boolean
  isCurrent: boolean
  playing: boolean
  liked: boolean
  menuOpen: boolean
  rowKey: string
  onPlay: () => void
}) {
  const t = useT()
  return (
    <div
      className={`track-row ${isCurrent ? "current" : ""} ${menuOpen ? "menu-open" : ""}`}
      role="listitem"
      onDoubleClick={(e) => {
        // The buttons, the cover and the title already act on a single click.
        if ((e.target as Element).closest("button, a, .t-main")) return
        onPlay()
      }}
      onMouseEnter={() => warm(track)}
      onMouseLeave={cancelWarm}
      onContextMenu={(e) => openTrackMenu(e, track, rowKey)}
    >
      <div className="t-num">
        {isCurrent ? (
          <span className="n">
            <span className={`eq-bars ${playing ? "" : "paused"}`}>
              <i />
              <i />
              <i />
            </span>
          </span>
        ) : (
          <span className="n">{index + 1}</span>
        )}
        <button className="hover-play icon-btn" aria-label={t.play} onClick={(e) => e.detail <= 1 && onPlay()}>
          <Play size={16} />
        </button>
      </div>
      {/* The cover and title play on one click; the rest of the row on a double click. */}
      {/* e.detail: the second click of a double click must not pause what the first started. */}
      <div className="t-main" onClick={(e) => e.detail <= 1 && onPlay()}>
        {showArt && <Art className="t-art" src={track.artwork} />}
        <div className="t-text">
          <div className="t-title">{track.title}</div>
          {track.artist && (
            <div className="t-artist">
              <ArtistLink line={track.artist} />
            </div>
          )}
        </div>
      </div>
      <button className={`icon-btn t-like ${liked ? "on" : ""}`} aria-label={liked ? t.liked : t.like} onClick={() => void like(track)}>
        <Heart size={17} filled={liked} />
      </button>
      <div className="t-dur">{track.duration ? formatTime(track.duration) : ""}</div>
      <button
        className="icon-btn t-more"
        aria-label={t.more}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={(e) => {
          // A second click closes the menu it opened (TrackMenu leaves this click to it).
          if (menuOpen) return menuStore.set(null)
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
          openTrackMenu({ clientX: r.left - 180, clientY: r.bottom + 4, preventDefault() {} }, track, rowKey)
        }}
      >
        <More size={17} />
      </button>
    </div>
  )
})
