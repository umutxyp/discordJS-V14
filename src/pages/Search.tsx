import { useEffect, useRef, useState } from "react"
import { useT } from "../lib/i18n"
import { api, ApiError } from "../lib/api"
import { navigate } from "../lib/app"
import { artworkAt, trackKey } from "../lib/format"
import type { SearchResults, TopResult, Track } from "../lib/types"
import { playTracks, startRadio } from "../player/player"
import { ArtistCard, PlaylistCard, openArtist } from "../ui/Cards"
import { Page } from "../ui/Shell"
import { Art, Shelf } from "../ui/common"
import { TrackList } from "../ui/TrackList"
import { Play, Search as SearchIcon } from "../ui/icons"

export function Search({ q = "" }: { q?: string }) {
  const t = useT()
  const [input, setInput] = useState(q)
  const [results, setResults] = useState<(SearchResults & { q: string }) | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => setInput(q), [q])
  useEffect(() => inputRef.current?.focus(), [])

  // Debounced: search while typing, but only once the typing pauses. The
  // catalogue's answer (quick) shows at once; the full one, which may wait on
  // the outside search, replaces it when it comes.
  useEffect(() => {
    const query = input.trim()
    if (query.length < 2) {
      setResults(null)
      setLoading(false)
      return
    }
    let alive = true
    let fullDone = false
    setLoading(true)
    const timer = setTimeout(() => {
      api.searchQuick(query).then(
        (r) => {
          if (!alive || fullDone) return
          setResults({ q: query, ...r })
          setError(null)
        },
        () => {}, // the full search answers for both
      )
      api.searchAll(query).then(
        (r) => {
          fullDone = true
          if (!alive) return
          setResults({ q: query, ...r })
          setError(null)
          setLoading(false)
        },
        (e) => {
          fullDone = true
          if (!alive) return
          setError(e instanceof ApiError && e.voteRequired ? t.voteRequired : t.somethingWrong)
          setLoading(false)
        },
      )
    }, 250)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [input, t, attempt])

  // What is opened or played from the results teaches the search (counted on the server, once a day per result).
  const picked = (type: "artist" | "song" | "playlist" | "video", id: string | null | undefined, position: number) => {
    if (results) api.searchPicked(results.q, { type, id, position })
  }
  const songPicked = (track: Track, position: number) => (track.songId ? picked("song", track.songId, position) : picked("video", track.videoId, position))

  const empty = results && !results.top && !results.songs.length && !results.artists.length && !results.playlists.length
  const top = results?.top ?? null
  // Next to the best match: its songs (an artist's own first), as in Spotify.
  const side = results ? results.songs.slice(0, 4) : []

  return (
    <Page title={t.search}>
      <div className="search-hero">
        <SearchIcon size={20} />
        <input
          maxLength={200}
          ref={inputRef}
          value={input}
          placeholder={t.searchPlaceholder}
          spellCheck={false}
          onChange={(e) => {
            setInput(e.target.value)
            navigate({ name: "search", q: e.target.value.trim() }, true)
          }}
        />
        {loading && results && <span className="spinner small" />}
      </div>

      {!results && !loading && !error && <div className="empty">{t.searchHint}</div>}
      {error && (
        <div className="empty">
          <p>{error}</p>
          <button className="btn" onClick={() => setAttempt((n) => n + 1)}>
            {t.retry}
          </button>
        </div>
      )}
      {loading && !results && <div className="empty">{t.loading}</div>}
      {empty && <div className="empty">{t.noResults}</div>}

      {results && !empty && (
        <>
          <div className="top-result">
            <section>
              <div className="section-head">
                <h2>{t.topResult}</h2>
              </div>
              {top && <TopCard top={top} songs={results.songs} onPicked={picked} />}
            </section>
            {side.length > 0 && (
              <section>
                <div className="section-head">
                  <h2>{t.songs}</h2>
                </div>
                <TrackList tracks={side} context={`s-top:${results.q}`} onPlayTrack={songPicked} />
              </section>
            )}
          </div>

          {results.artists.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2>{t.artists}</h2>
              </div>
              <Shelf>
                {results.artists.map((a, i) => (
                  <ArtistCard
                    key={a.id || a.name}
                    artist={a}
                    onOpen={() => {
                      picked("artist", a.id, i)
                      openArtist(a)
                    }}
                    onRadio={() => picked("artist", a.id, i)}
                  />
                ))}
              </Shelf>
            </section>
          )}

          {results.songs.length > 4 && (
            <section className="section">
              <div className="section-head">
                <h2>{t.moreSongs}</h2>
              </div>
              <TrackList tracks={results.songs.slice(4)} context={`s-songs:${results.q}`} onPlayTrack={(track, i) => songPicked(track, i + 4)} />
            </section>
          )}

          {results.playlists.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2>{t.playlists}</h2>
              </div>
              <Shelf>
                {results.playlists.map((p, i) => (
                  <PlaylistCard key={p.id} playlist={p} onOpen={() => picked("playlist", p.id, i)} />
                ))}
              </Shelf>
            </section>
          )}
        </>
      )}
    </Page>
  )
}

function TopCard({ top, songs, onPicked }: { top: TopResult; songs: Track[]; onPicked: (type: "artist" | "song" | "playlist" | "video", id: string | null | undefined, position: number) => void }) {
  const t = useT()
  if (top.type === "artist") {
    const a = top.artist
    const own = songs.filter((s) => (s.artist || "").toLocaleLowerCase().includes(a.name.toLocaleLowerCase()))
    const open = () => {
      onPicked("artist", a.id, 0)
      openArtist(a)
    }
    return (
      <div className="top-card artist" onClick={open} role="button" tabIndex={0} onKeyDown={(e) => activate(e, open)}>
        <Art src={a.image} round name={a.name} />
        <div>
          <h3>{a.name}</h3>
          <span className="kind-chip">{t.artistLabel}</span>
        </div>
        <button
          className="play-fab big"
          aria-label={t.play}
          onClick={(e) => {
            e.stopPropagation()
            onPicked("artist", a.id, 0)
            if (own.length) playTracks(own, 0)
            else startRadio({ videoId: null, trackId: null, songId: null, title: a.name, artist: a.name, duration: 0, artwork: a.image })
          }}
        >
          <Play size={20} />
        </button>
      </div>
    )
  }
  if (top.type === "playlist") {
    const p = top.playlist
    const open = () => {
      onPicked("playlist", p.id, 0)
      navigate({ name: "playlist", id: p.id })
    }
    return (
      <div className="top-card" onClick={open} role="button" tabIndex={0} onKeyDown={(e) => activate(e, open)}>
        <Art src={p.image} />
        <div>
          <h3>{p.name}</h3>
          <span className="kind-chip">{t.playlistLabel}</span>
          {p.owner && <span className="top-sub"> · {p.owner}</span>}
        </div>
      </div>
    )
  }
  const song = top.song
  const list = [song, ...songs.filter((s) => s !== song && trackKey(s) !== trackKey(song))]
  const play = () => {
    if (song.songId) onPicked("song", song.songId, 0)
    else onPicked("video", song.videoId, 0)
    playTracks(list, 0)
  }
  return (
    <div className="top-card" role="button" tabIndex={0} onClick={play} onKeyDown={(e) => activate(e, play)}>
      <Art src={artworkAt(song.artwork, "lg")} />
      <div>
        <h3>{song.title}</h3>
        <span className="kind-chip">{t.songLabel}</span>
        {song.artist && <span className="top-sub"> · {song.artist}</span>}
      </div>
      <button
        className="play-fab big"
        aria-label={t.play}
        onClick={(e) => {
          e.stopPropagation()
          play()
        }}
      >
        <Play size={20} />
      </button>
    </div>
  )
}

/** Enter or Space on a focused card (not on a button inside it). */
function activate(e: React.KeyboardEvent, run: () => void) {
  if (e.target !== e.currentTarget) return
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault()
    run()
  }
}
