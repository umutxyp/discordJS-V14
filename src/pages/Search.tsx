import { useEffect, useRef, useState } from "react"
import { useT } from "../lib/i18n"
import { api, ApiError } from "../lib/api"
import { navigate } from "../lib/app"
import { artworkAt } from "../lib/format"
import type { Track } from "../lib/types"
import { playTracks } from "../player/player"
import { Page } from "../ui/Shell"
import { Art } from "../ui/common"
import { TrackList } from "../ui/TrackList"
import { Play, Search as SearchIcon, Sparkle } from "../ui/icons"

interface Results {
  q: string
  songs: Track[]
  more: Track[]
  vibe: string | null
}

export function Search({ q = "" }: { q?: string }) {
  const t = useT()
  const [input, setInput] = useState(q)
  const [results, setResults] = useState<Results | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => setInput(q), [q])
  useEffect(() => inputRef.current?.focus(), [])

  // Debounced: search while typing, but only once the typing pauses.
  useEffect(() => {
    const query = input.trim()
    if (query.length < 2) {
      setResults(null)
      setLoading(false)
      return
    }
    let alive = true
    setLoading(true)
    const timer = setTimeout(() => {
      api.search(query).then(
        (r) => {
          if (!alive) return
          setResults({ q: query, ...r })
          setError(null)
          setLoading(false)
        },
        (e) => {
          if (!alive) return
          setError(e instanceof ApiError && e.voteRequired ? t.voteRequired : t.somethingWrong)
          setLoading(false)
        },
      )
    }, 320)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [input, t])

  const all = results ? [...results.songs, ...results.more] : []
  const top = all[0]

  return (
    <Page title={t.search}>
      <div className="search-hero">
        <SearchIcon size={20} />
        <input
          ref={inputRef}
          value={input}
          placeholder={t.searchPlaceholder}
          spellCheck={false}
          onChange={(e) => {
            setInput(e.target.value)
            navigate({ name: "search", q: e.target.value.trim() }, true)
          }}
        />
      </div>

      {!results && !loading && !error && <div className="empty">{t.searchHint}</div>}
      {error && <div className="empty">{error}</div>}
      {loading && !results && <div className="empty">{t.loading}</div>}

      {results && all.length === 0 && <div className="empty">{t.noResults}</div>}

      {results && top && (
        <>
          {results.vibe && (
            <div className="vibe-chip">
              <Sparkle size={14} /> {results.vibe}
            </div>
          )}
          <div className="top-result">
            <div className="top-card" onDoubleClick={() => playTracks(all, 0)}>
              <Art src={artworkAt(top.artwork, "lg")} />
              <div>
                <h3>{top.title}</h3>
                <div style={{ color: "var(--text-2)", marginTop: 4 }}>{top.artist}</div>
              </div>
              <button className="btn primary wide" onClick={() => playTracks(all, 0)}>
                <Play size={13} /> {t.play}
              </button>
            </div>
            <div>
              <TrackList tracks={all.slice(1, 5)} context={`s-top:${results.q}`} />
            </div>
          </div>
          {results.songs.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2>{t.songs}</h2>
              </div>
              <TrackList tracks={results.songs} context={`s-songs:${results.q}`} />
            </section>
          )}
          {results.more.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2>{t.fromYouTube}</h2>
              </div>
              <TrackList tracks={results.more} context={`s-more:${results.q}`} />
            </section>
          )}
        </>
      )}
    </Page>
  )
}
