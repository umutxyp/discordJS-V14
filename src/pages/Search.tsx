import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react"
import { fill, useT, type Dict } from "../lib/i18n"
import { api, ApiError, cacheKeys } from "../lib/api"
import { peek } from "../lib/cache"
import { authStore, navigate } from "../lib/app"
import { ipc } from "../lib/ipc"
import { useStore } from "../lib/store"
import { artworkAt, trackKey } from "../lib/format"
import { parseYouTubeLink } from "../lib/links"
import { mayBeAgeGated } from "../lib/age-gate"
import { lower } from "../lib/text"
import { linkService } from "../lib/import/services"
import { clearRecentSearches, forgetSearch, recentSearchesStore, rememberSearch } from "../lib/recent"
import { mergeSuggestions, popularFor, suggestKey, type Suggestion } from "../lib/suggest-core"
import type { SearchResults, TopResult, Track } from "../lib/types"
import { playTracks } from "../player/player"
import { ArtistCard, PlaylistCard, openArtist, playArtist } from "../ui/Cards"
import { Page } from "../ui/Shell"
import { Art, Shelf } from "../ui/common"
import { TrackList } from "../ui/TrackList"
import { Clock, Close, CloudOff, Play, Search as SearchIcon } from "../ui/icons"
import { openImport } from "../lib/import/store"
import { EmptyState, RowSkeleton } from "../ui/states"
import { myPlaylistsStore } from "../ui/ui"
import { loadLocalTracks, localTracksStore } from "../lib/local"

type Filter = "all" | "songs" | "artists" | "playlists" | "library"

export function Search({ q = "" }: { q?: string }) {
  const t = useT()
  const [input, setInput] = useState(q)
  const [results, setResults] = useState<(SearchResults & { q: string }) | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [filter, setFilter] = useState<Filter>("all")
  const recent = useStore(recentSearchesStore)
  // Offline Beatra's search cannot be asked: the library (saved Liked songs,
  // playlists, the listener's own files) is searched instead.
  const offline = useStore(authStore, (a) => a.offline)
  /** Popular searches completing what is typed, and the text they were asked for. */
  const [popular, setPopular] = useState<{ key: string; list: string[] }>({ key: "", list: [] })
  const inputRef = useRef<HTMLInputElement>(null)
  /** Plays the pasted link (Enter in the field). */
  const linkPlayer = useRef<(() => void) | null>(null)
  // A YouTube / YouTube Music link is played, not searched for; a Spotify,
  // Deezer or Apple Music playlist or album is offered to the import.
  const link = pastedLink(input)

  useEffect(() => setInput(q), [q])
  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  // Debounced: search while typing, but only once the typing pauses. The
  // catalogue's answer (quick) shows at once; the full one, which may wait on
  // the outside search, replaces it when it comes.
  useEffect(() => {
    // Up to 500 characters may be typed (a long link); a search uses 200.
    const query = input.trim().slice(0, 200)
    if (query.length < 2 || pastedLink(input) || offline) {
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
  }, [input, t, attempt, offline])

  // Popular searches while typing: asked after a short pause (one request per
  // typed text, kept ten minutes), shown only for the text they were asked for.
  useEffect(() => {
    const key = parseYouTubeLink(input) || offline ? "" : suggestKey(input)
    if (!key) return
    let alive = true
    const timer = setTimeout(() => {
      api.searchSuggest(key).then((list) => {
        if (alive) setPopular({ key, list })
      })
    }, 150)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [input, offline])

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
    inputRef.current?.focus()
  }
  const query = input.trim()
  // Nothing typed: recent searches and moods to start from.
  const idle = !query
  const searching = !link && query.length >= 2
  const typedKey = suggestKey(input)
  const suggestions = searching ? mergeSuggestions(input, recent, popularFor(popular, typedKey)) : []
  // While the row closes, it keeps showing what it showed (a smooth fold, not a blink).
  const lastSuggestions = useRef<Suggestion[]>([])
  if (suggestions.length) lastSuggestions.current = suggestions
  const shownSuggestions = suggestions.length ? suggestions : lastSuggestions.current
  const songPicked = (track: Track, position: number) => (track.songId ? picked("song", track.songId, position) : picked("video", track.videoId, position))

  const empty = results && !results.top && !results.songs.length && !results.artists.length && !results.playlists.length
  // No songs for words YouTube checks the age for: say so, and that the song's link plays it.
  const ageGated = !!results && !results.songs.length && mayBeAgeGated(results.q)
  const noSongs = ageGated ? { title: t.ageGateTitle, body: t.ageGateText } : { title: t.noResults }
  const top = results?.top ?? null
  // Next to the best match: its songs (an artist's own first), as in Spotify.
  const side = results ? results.songs.slice(0, 4) : []
  const filters: { value: Filter; label: string }[] = [
    { value: "all", label: t.filterAll },
    { value: "songs", label: t.songs },
    { value: "artists", label: t.artists },
    { value: "playlists", label: t.playlists },
    { value: "library", label: t.filterLibrary },
  ]
  // The library is searched here, from what is saved: it answers even when the search fails.
  const remote = filter !== "library" && !offline

  return (
    <Page title={t.search}>
      <div className="search-box">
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
          {loading && results && remote && <span className="spinner small" />}
        </div>

        {searching && (
          // The filters, and next to them popular searches completing what is
          // typed: they fade in and out on the same line, so nothing below
          // moves. Clicks on them keep the focus in the field.
          <div className="search-tools">
            <div className="filter-chips" role="group" aria-label={t.searchFilters}>
              {filters.map((f) => (
                <button key={f.value} type="button" className={`chip ${filter === f.value ? "on" : ""}`} aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
                  {f.label}
                </button>
              ))}
            </div>
            <div
              className={`search-suggest ${suggestions.length ? "open" : ""}`}
              role="group"
              aria-label={t.suggestedSearches}
              aria-hidden={!suggestions.length}
              onMouseDown={(e) => e.preventDefault()}
            >
              {shownSuggestions.map((s) => (
                <button key={s.query} type="button" className="chip suggest-chip" tabIndex={suggestions.length ? 0 : -1} title={s.query} onClick={() => runSearch(s.query)}>
                  {s.recent ? <Clock size={14} /> : <SearchIcon size={14} />}
                  <span>{s.query}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {idle && recent.length > 0 && (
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

      {idle && <BrowseMoods onPick={runSearch} />}

      {link?.kind === "video" && <LinkResult videoId={link.videoId} playRef={linkPlayer} />}
      {(link?.kind === "playlist" || link?.kind === "import") && <EmptyState title={t.importPlaylist} body={t.importIntro} action={{ label: t.importContinue, run: () => openImport({ url: input }), primary: true }} />}
      {!link && !idle && !searching && <div className="empty">{t.searchHint}</div>}

      {searching && offline && (
        <>
          <EmptyState compact icon={<CloudOff size={28} />} title={t.searchOfflineTitle} body={t.searchOfflineBody} />
          <LibraryResults query={query} />
        </>
      )}
      {searching && !offline && filter === "library" && <LibraryResults query={query} />}

      {searching && remote && error && <EmptyState icon={<SearchIcon size={28} />} title={error} action={{ label: t.retry, run: () => setAttempt((n) => n + 1) }} />}
      {searching && remote && !error && loading && !results && <RowSkeleton n={6} />}
      {searching && remote && !error && empty && <EmptyState icon={<SearchIcon size={28} />} {...noSongs} />}

      {searching && remote && results && !empty && filter === "all" && (
        <>
          {/* An artist or a list was found, but YouTube kept the songs back. */}
          {ageGated && <EmptyState compact {...noSongs} />}
          {/* No best match: the songs take the whole width, under no "Top result" heading. */}
          {top ? (
            <div className="top-result">
              <section>
                <div className="section-head">
                  <h2>{t.topResult}</h2>
                </div>
                <TopCard top={top} songs={results.songs} onPicked={picked} />
              </section>
              {side.length > 0 && (
                <section>
                  <div className="section-head">
                    <h2>{t.songs}</h2>
                  </div>
                  <TrackList tracks={side} context={`s-top:${results.q}`} playContext={{ type: "search", name: results.q }} onPlayTrack={songPicked} />
                </section>
              )}
            </div>
          ) : (
            side.length > 0 && (
              <section className="section">
                <div className="section-head">
                  <h2>{t.songs}</h2>
                </div>
                <TrackList tracks={side} context={`s-top:${results.q}`} playContext={{ type: "search", name: results.q }} onPlayTrack={songPicked} />
              </section>
            )
          )}

          {results.artists.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2>{t.artists}</h2>
                <button type="button" className="link-btn" onClick={() => setFilter("artists")}>
                  {t.seeAll}
                </button>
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
                    onPlay={() => picked("artist", a.id, i)}
                  />
                ))}
              </Shelf>
            </section>
          )}

          {results.songs.length > 4 && (
            <section className="section">
              <div className="section-head">
                <h2>{t.moreSongs}</h2>
                <button type="button" className="link-btn" onClick={() => setFilter("songs")}>
                  {t.seeAll}
                </button>
              </div>
              <TrackList tracks={results.songs.slice(4)} context={`s-songs:${results.q}`} playContext={{ type: "search", name: results.q }} onPlayTrack={(track, i) => songPicked(track, i + 4)} />
            </section>
          )}

          {results.playlists.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2>{t.playlists}</h2>
                <button type="button" className="link-btn" onClick={() => setFilter("playlists")}>
                  {t.seeAll}
                </button>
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

      {searching && remote && results && !empty && filter === "songs" &&
        (results.songs.length ? (
          <TrackList tracks={results.songs} context={`s-all-songs:${results.q}`} playContext={{ type: "search", name: results.q }} onPlayTrack={songPicked} />
        ) : (
          <EmptyState compact {...noSongs} />
        ))}

      {searching && remote && results && !empty && filter === "artists" &&
        (results.artists.length ? (
          <div className="grid">
            {results.artists.map((a, i) => (
              <ArtistCard
                key={a.id || a.name}
                artist={a}
                onOpen={() => {
                  picked("artist", a.id, i)
                  openArtist(a)
                }}
                onPlay={() => picked("artist", a.id, i)}
              />
            ))}
          </div>
        ) : (
          <EmptyState compact title={t.noResults} />
        ))}

      {searching && remote && results && !empty && filter === "playlists" &&
        (results.playlists.length ? (
          <div className="grid">
            {results.playlists.map((p, i) => (
              <PlaylistCard key={p.id} playlist={p} onOpen={() => picked("playlist", p.id, i)} />
            ))}
          </div>
        ) : (
          <EmptyState compact title={t.noResults} />
        ))}
    </Page>
  )
}

/** Moods and genres to start from, each a search. Colours drawn here: no artwork of anyone's. */
const MOODS: { id: keyof Dict["moods"]; from: string; to: string }[] = [
  { id: "chill", from: "#2f80ed", to: "#56ccf2" },
  { id: "focus", from: "#4b6cb7", to: "#182848" },
  { id: "workout", from: "#f12711", to: "#f5af19" },
  { id: "rainyDay", from: "#536976", to: "#292e49" },
  { id: "party", from: "#ee0979", to: "#ff6a00" },
  { id: "sleep", from: "#2c3e50", to: "#4ca1af" },
  { id: "roadTrip", from: "#f7971e", to: "#c0392b" },
  { id: "nineties", from: "#8e2de2", to: "#4a00e0" },
  { id: "turkishPop", from: "#e52d27", to: "#b31217" },
  { id: "rap", from: "#11998e", to: "#0b5345" },
  { id: "rock", from: "#c31432", to: "#240b36" },
  { id: "lofi", from: "#c471f5", to: "#7f53ac" },
]

function BrowseMoods({ onPick }: { onPick: (query: string) => void }) {
  const t = useT()
  return (
    <section className="section">
      <div className="section-head">
        <h2>{t.browseAll}</h2>
        <button type="button" className="link-btn" onClick={() => openImport()}>
          {t.importPlaylist}
        </button>
      </div>
      <div className="mood-grid">
        {MOODS.map((m) => (
          <button key={m.id} type="button" className="mood-tile" style={{ backgroundImage: `linear-gradient(135deg, ${m.from}, ${m.to})` }} onClick={() => onPick(t.moods[m.id])}>
            <span>{t.moods[m.id]}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

/** Letters compared without case or accents: "beyonce" finds "Beyoncé". */
function fold(text: string): string {
  return lower(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
}

/** Every word of the search somewhere in the text. */
function matches(words: string[], text: string): boolean {
  const hay = fold(text)
  return words.every((w) => hay.includes(w))
}

/** At most this many songs per library list, as many as a page can usefully show. */
const LIBRARY_MAX = 100

/** The songs whose folded text (`folded[i]` for `songs[i]`) has every word, the first `max` of them. */
function pick(songs: Track[], folded: string[], words: string[], max: number): Track[] {
  const out: Track[] = []
  for (let i = 0; i < songs.length && out.length < max; i++) {
    const hay = folded[i]
    if (words.every((w) => hay.includes(w))) out.push(songs[i])
  }
  return out
}

/**
 * "In your library": the liked songs and the listener's own playlists that
 * match, searched on this computer from what is saved (fetched if it is not).
 */
function LibraryResults({ query }: { query: string }) {
  const t = useT()
  const [liked, setLiked] = useState<Track[] | null>(() => peek<Track[]>(cacheKeys.liked()) ?? null)
  const [failed, setFailed] = useState(false)
  const playlists = useStore(myPlaylistsStore)
  const local = useStore(localTracksStore)
  useEffect(() => {
    void loadLocalTracks()
    let alive = true
    api.liked().then(
      (list) => alive && setLiked(list),
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
    }
  }, [])

  // Each song's folded text is worked out once per list, not again on every
  // key pressed: folding thousands of titles per keystroke made typing lag.
  const likedText = useMemo(() => (liked ?? []).map((s) => fold(`${s.title} ${s.artist ?? ""}`)), [liked])
  const localTracks = local?.tracks
  const localText = useMemo(() => (localTracks ?? []).map((s) => fold(`${s.title} ${s.artist ?? ""}`)), [localTracks])
  // The lists follow the typing a moment behind, so the field itself stays
  // quick: React draws the new results when it has time, and drops a draw
  // that a newer key press has already overtaken.
  const shown = useDeferredValue(query)
  const words = useMemo(() => fold(shown).split(/\s+/).filter(Boolean), [shown])
  const songs = useMemo(() => pick(liked ?? [], likedText, words, LIBRARY_MAX), [liked, likedText, words])
  const files = useMemo(() => pick(localTracks ?? [], localText, words, LIBRARY_MAX), [localTracks, localText, words])
  const lists = useMemo(() => (playlists ?? []).filter((p) => matches(words, p.name)), [playlists, words])

  if (!liked && !failed && !files.length) return <RowSkeleton n={4} />
  if (!songs.length && !lists.length && !files.length) return <EmptyState icon={<SearchIcon size={28} />} title={fill(t.libraryNoMatch, { query: shown })} />
  return (
    <>
      {songs.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>{t.likedSongs}</h2>
          </div>
          <TrackList tracks={songs} context={`s-lib:${shown}`} playContext={{ type: "liked", name: t.likedSongs }} />
        </section>
      )}
      {files.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>{t.localFiles}</h2>
          </div>
          <TrackList tracks={files} context={`s-local:${shown}`} playContext={{ type: "local", name: t.localFiles }} />
        </section>
      )}
      {lists.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>{t.playlists}</h2>
          </div>
          <div className="grid">
            {lists.map((p) => (
              <PlaylistCard key={p.id} playlist={p} />
            ))}
          </div>
        </section>
      )}
    </>
  )
}

function TopCard({ top, songs, onPicked }: { top: TopResult; songs: Track[]; onPicked: (type: "artist" | "song" | "playlist" | "video", id: string | null | undefined, position: number) => void }) {
  const t = useT()
  if (top.type === "artist") {
    const a = top.artist
    const own = songs.filter((s) => lower(s.artist || "").includes(lower(a.name)))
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
            if (own.length) playTracks(own, 0, { context: { type: "artist", id: a.id, name: a.name } })
            else void playArtist(a)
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
/** A link pasted into Search: a YouTube video or playlist, or another app's playlist or album. */
function pastedLink(input: string) {
  return parseYouTubeLink(input) ?? (linkService(input) ? ({ kind: "import" } as const) : null)
}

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
