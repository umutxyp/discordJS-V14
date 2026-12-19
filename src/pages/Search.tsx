import { useEffect, useRef, useState } from "react"
import { fill, useT } from "../lib/i18n"
import { api, ApiError } from "../lib/api"
import { navigate } from "../lib/app"
import { ipc } from "../lib/ipc"
import { useStore } from "../lib/store"
import { artworkAt, trackKey } from "../lib/format"
import { parseYouTubeLink } from "../lib/links"
import { clearRecentSearches, forgetSearch, recentSearchesStore, rememberSearch } from "../lib/recent"
import type { SearchResults, TopResult, Track } from "../lib/types"
import { playTracks, startRadio } from "../player/player"
import { ArtistCard, PlaylistCard, openArtist } from "../ui/Cards"
import { Page } from "../ui/Shell"
import { Art, Shelf } from "../ui/common"
import { TrackList } from "../ui/TrackList"
import { Clock, Close, Play, Search as SearchIcon } from "../ui/icons"

export function Search({ q = "" }: { q?: string }) {
  const t = useT()
  const [input, setInput] = useState(q)
  const [results, setResults] = useState<(SearchResults & { q: string }) | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [focused, setFocused] = useState(false)
  const recent = useStore(recentSearchesStore)
  const inputRef = useRef<HTMLInputElement>(null)
  /** Plays the pasted link (Enter in the field). */
  const linkPlayer = useRef<(() => void) | null>(null)
  // A YouTube / YouTube Music link is played, not searched for.
  const link = parseYouTubeLink(input)

  useEffect(() => setInput(q), [q])
  useEffect(() => {
    inputRef.current?.focus()
    // The focus event does not come while the window itself is not focused.
    setFocused(document.activeElement === inputRef.current)
  }, [])

  // Debounced: search while typing, but only once the typing pauses. The
  // catalogue's answer (quick) shows at once; the full one, which may wait on
  // the outside search, replaces it when it comes.
  useEffect(() => {
    // Up to 500 characters may be typed (a long link); a search uses 200.
    const query = input.trim().slice(0, 200)
    if (query.length < 2 || parseYouTubeLink(input)) {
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
    if (!results) return
    api.searchPicked(results.q, { type, id, position })
    rememberSearch(results.q)
  }
  const runSearch = (query: string) => {
    setInput(query)
    navigate({ name: "search", q: query.trim() }, true)
    rememberSearch(query)
  }
  const showRecent = focused && !input.trim() && recent.length > 0
  const songPicked = (track: Track, position: number) => (track.songId ? picked("song", track.songId, position) : picked("video", track.videoId, position))

  const empty = results && !results.top && !results.songs.length && !results.artists.length && !results.playlists.length
  const top = results?.top ?? null
  // Next to the best match: its songs (an artist's own first), as in Spotify.
  const side = results ? results.songs.slice(0, 4) : []

  return (
    <Page title={t.search}>
      <div
        className="search-box"
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false)
        }}
      >
        <div className="search-hero">
          <SearchIcon size={20} />
          <input
            maxLength={500}
            ref={inputRef}
            value={input}
            placeholder={t.searchPlaceholder}
            spellCheck={false}
            aria-label={t.search}
            onChange={(e) => {
              setInput(e.target.value)
              navigate({ name: "search", q: e.target.value.trim() }, true)
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return
              if (link?.kind === "video") linkPlayer.current?.()
              else if (!link) rememberSearch(input)
            }}
          />
          {loading && results && <span className="spinner small" />}
        </div>

        {showRecent && (
          // Clicks here keep the focus in the field (WebKit does not focus a clicked button).
          <section className="recent-searches" aria-label={t.recentSearches} onMouseDown={(e) => e.preventDefault()}>
            <div className="section-head">
              <h2>{t.recentSearches}</h2>
              <button type="button" className="link-btn" onClick={clearRecentSearches}>
                {t.clearRecentSearches}
              </button>
            </div>
            <ul className="recent-list">
              {recent.map((item) => (
                <li key={item} className="recent-row">
                  <button type="button" className="recent-q" onClick={() => runSearch(item)}>
                    <Clock size={16} />
                    <span>{item}</span>
                  </button>
                  <button
                    type="button"
                    className="icon-btn x"
                    aria-label={fill(t.removeRecentSearch, { query: item })}
                    title={fill(t.removeRecentSearch, { query: item })}
                    onClick={() => {
                      forgetSearch(item)
                      inputRef.current?.focus()
                    }}
                  >
                    <Close size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {link?.kind === "video" && <LinkResult videoId={link.videoId} playRef={linkPlayer} />}
      {link?.kind === "playlist" && <div className="empty">{t.playlistLinkUnsupported}</div>}
      {!link && !showRecent && !results && !loading && !error && <div className="empty">{t.searchHint}</div>}
      {!link && error && (
        <div className="empty">
          <p>{error}</p>
          <button className="btn" onClick={() => setAttempt((n) => n + 1)}>
            {t.retry}
          </button>
        </div>
      )}
      {!link && loading && !results && <div className="empty">{t.loading}</div>}
      {!link && empty && <div className="empty">{t.noResults}</div>}

      {!link && results && !empty && (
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

/**
 * A pasted YouTube link as the top result: "Play this". Its title and channel
 * come from YouTube (links.rs); until they do, or if they cannot, the link
 * plays under a plain name.
 */
function LinkResult({ videoId, playRef }: { videoId: string; playRef: React.MutableRefObject<(() => void) | null> }) {
  const t = useT()
  const [info, setInfo] = useState<{ title: string; artist: string | null } | null>(null)
  const pending = useRef<Promise<{ title: string; artist: string | null } | null>>(Promise.resolve(null))
  const artwork = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`

  useEffect(() => {
    let alive = true
    setInfo(null)
    pending.current = ipc.linkInfo(videoId).catch(() => null)
    void pending.current.then((i) => alive && setInfo(i))
    return () => {
      alive = false
    }
  }, [videoId])

  const play = async () => {
    // A moment for the name, not more: the song starts either way.
    const known = info ?? (await Promise.race([pending.current, new Promise<null>((r) => setTimeout(() => r(null), 1500))]))
    playTracks([{ videoId, trackId: null, songId: null, title: known?.title || `youtu.be/${videoId}`, artist: known?.artist ?? null, duration: 0, artwork }], 0)
  }
  playRef.current = () => void play()
  useEffect(() => () => void (playRef.current = null), [playRef])

  return (
    <div className="top-result link-result">
      <section>
        <div className="section-head">
          <h2>{t.topResult}</h2>
        </div>
        <div className="top-card" role="button" tabIndex={0} aria-label={`${t.playThis}: ${info?.title ?? t.youtubeLink}`} onClick={() => void play()} onKeyDown={(e) => activate(e, () => void play())}>
          <Art src={artwork} />
          <div>
            <h3>{info?.title ?? t.youtubeLink}</h3>
            <span className="kind-chip">{t.youtubeLink}</span>
            {info?.artist && <span className="top-sub"> · {info.artist}</span>}
          </div>
          <button
            type="button"
            className="btn primary"
            onClick={(e) => {
              e.stopPropagation()
              void play()
            }}
          >
            <Play size={14} /> {t.playThis}
          </button>
        </div>
      </section>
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
