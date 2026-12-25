import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useStore } from "../lib/store"
import { fill, plural, useT, langStore } from "../lib/i18n"
import { api, cacheKeys, failText, isPlaylistLimit, likedProgressStore } from "../lib/api"
import { formatTime, shuffle, trackKey } from "../lib/format"
import { moveItem, nextSort, parseSort, playlistLink, removeSongs, sortToString, totalMinutes, viewOrder, type Sort } from "../lib/collection-core"
import type { Track } from "../lib/types"
import { playTracks, markLiked, type PlayContext } from "../player/player"
import { Page } from "../ui/Shell"
import { Art, useAsync } from "../ui/common"
import { TrackList, TrackListHeader } from "../ui/TrackList"
import { PlaylistCard } from "../ui/Cards"
import { myPlaylistsStore, loadMyPlaylists, myPlaylistsFailedStore } from "../ui/ui"
import { openCreatePlaylist, openEditPlaylist } from "../ui/Dialog"
import { confirmDeletePlaylist, copyLink } from "../ui/PlaylistMenu"
import { authStore, navigate, toast } from "../lib/app"
import { Check, Clock, Close, Heart, LinkIcon, ListMusic, Play, Plus, Search, Shuffle } from "../ui/icons"
import { openImport } from "../lib/import/store"
import { EmptyState, LoadFailed, RowSkeleton } from "../ui/states"

// ── Sorting, remembered per list ─────────────────────────────────────────────

const SORT_PREFIX = "beatra:sort:"

function readSort(list: string): Sort | null {
  try {
    return parseSort(localStorage.getItem(SORT_PREFIX + list))
  } catch {
    return null
  }
}

function writeSort(list: string, sort: Sort | null) {
  try {
    const value = sortToString(sort)
    if (value) localStorage.setItem(SORT_PREFIX + list, value)
    else localStorage.removeItem(SORT_PREFIX + list)
  } catch {
    // Storage full or off: the order lasts for this visit only.
  }
}

/** "1 h 12 min" or "48 min"; nothing when no song has a length. */
function totalLength(tracks: Track[], t: ReturnType<typeof useT>): string | null {
  const minutes = totalMinutes(tracks)
  if (!minutes) return null
  const h = Math.floor(minutes / 60)
  return h ? fill(t.lengthHoursMinutes, { h, m: minutes % 60 }) : fill(t.lengthMinutes, { m: minutes })
}

/** Header + actions + list, shared by Liked, Recent and playlists. */
function Collection({
  title,
  owner,
  description,
  visibility,
  cover,
  coverIcon,
  tracks,
  loading,
  loadingMore,
  error,
  retry,
  emptyText,
  context,
  playContext,
  extra,
  onReorder,
  onRemove,
  below,
}: {
  title: string
  owner?: ReactNode
  description?: string
  /** "Public" or "Private", for the listener's own playlists. */
  visibility?: string
  cover?: string | null
  coverIcon?: ReactNode
  tracks: Track[] | null
  loading: boolean
  /** More songs are on their way (long liked lists come page by page). */
  loadingMore?: boolean
  error: unknown
  retry: () => void
  emptyText: string
  context: string
  /** What the songs are, for "Playing from" (the queue, Now Playing). */
  playContext?: PlayContext
  /** More buttons next to Play and Shuffle (edit, delete…). */
  extra?: ReactNode
  /** The listener's own playlist: songs can be moved (not while sorted or filtered). */
  onReorder?: (from: number, line: number) => void
  onRemove?: (saved: number[]) => void
  /** Under the songs (songs to add, for a playlist that has few). */
  below?: ReactNode
}) {
  const t = useT()
  const lang = useStore(langStore)
  const [sort, setSortState] = useState<Sort | null>(() => readSort(context))
  const [filter, setFilter] = useState("")
  useEffect(() => {
    setSortState(readSort(context))
    setFilter("")
  }, [context])
  const setSort = (next: Sort | null) => {
    setSortState(next)
    writeSort(context, next)
  }

  const order = useMemo(() => (tracks ? viewOrder(tracks, sort, filter, lang) : []), [tracks, sort, filter, lang])
  const plain = !sort && !filter.trim()
  const shown = useMemo(() => (tracks ? (plain ? tracks : order.map((i) => tracks[i])) : null), [tracks, order, plain])
  const length = tracks ? totalLength(tracks, t) : null
  const meta = tracks ? [plural(t.songCount, tracks.length), length, visibility].filter(Boolean).join(" · ") : ""

  return (
    <Page title={title} flush>
      <header className="collection-head">
        {coverIcon ? <div className="cover symbol">{coverIcon}</div> : <Art className="cover" src={cover} />}
        <div className="info">
          <h1>{title}</h1>
          {owner && <div className="owner">{owner}</div>}
          {description && (
            <p className="description" title={description}>
              {description}
            </p>
          )}
          <div className="meta">{meta}</div>
          {/* Not before the songs are here: no lone disabled buttons while loading. */}
          {(tracks || extra) && (
            <div className="actions">
              <button className="btn primary wide" disabled={!shown?.length} onClick={() => shown && playTracks(shown, 0, { context: playContext })}>
                <Play size={12} /> {t.playAll}
              </button>
              <button className="btn wide" disabled={!shown?.length} onClick={() => shown && playTracks(shuffle(shown), 0, { context: playContext })}>
                <Shuffle size={13} /> {t.shuffle}
              </button>
              {extra}
              {!!tracks && tracks.length > 1 && (
                <label className="filter-field">
                  <Search size={14} />
                  <input
                    type="text"
                    value={filter}
                    maxLength={100}
                    spellCheck={false}
                    placeholder={t.filterSongs}
                    aria-label={t.filterSongs}
                    onChange={(e) => setFilter(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && filter) {
                        e.preventDefault()
                        e.stopPropagation()
                        setFilter("")
                      }
                    }}
                  />
                  {filter && (
                    <button type="button" className="clear" aria-label={t.clearFilter} title={t.clearFilter} onClick={() => setFilter("")}>
                      <Close size={12} />
                    </button>
                  )}
                </label>
              )}
            </div>
          )}
        </div>
      </header>
      <div className="collection-body">
        {error && !tracks ? (
          <LoadFailed error={error} title={t.somethingWrong} retry={retry} primary />
        ) : loading && !tracks ? (
          <RowSkeleton n={8} />
        ) : !tracks?.length ? (
          below ? (
            <>
              <p className="collection-empty-line">{emptyText}</p>
              {below}
            </>
          ) : (
            <EmptyState icon={coverIcon} title={emptyText} />
          )
        ) : (
          <>
            <TrackListHeader sort={sort} onSort={(by) => setSort(by ? nextSort(sort, by) : null)} />
            {shown!.length ? (
              <TrackList
                tracks={shown!}
                indexes={plain ? undefined : order}
                context={context}
                playContext={playContext}
                onReorder={plain ? onReorder : undefined}
                onRemove={onRemove}
              />
            ) : (
              <div className="empty">{fill(t.noFilterMatches, { q: filter.trim() })}</div>
            )}
            {loadingMore && (
              <div className="tracks-more" role="status">
                <span className="spinner small" /> {t.loadingMoreSongs}
              </div>
            )}
            {below}
          </>
        )}
      </div>
    </Page>
  )
}

export function Liked() {
  const t = useT()
  const { data, loading, error, retry } = useAsync(() => api.liked(), [], cacheKeys.liked())
  // Page by page on the way: shown as they come, until the whole list is in.
  const progress = useStore(likedProgressStore)
  const tracks = progress && (!data || progress.length > data.length) ? progress : data
  useEffect(() => {
    if (tracks) markLiked(tracks.map((x) => x.videoId).filter(Boolean) as string[])
  }, [tracks])
  return (
    <Collection
      title={t.likedSongs}
      coverIcon={<Heart size={72} filled />}
      tracks={tracks}
      loading={loading}
      loadingMore={!!progress}
      error={error}
      retry={retry}
      emptyText={t.likedEmpty}
      context="liked"
      playContext={{ type: "liked", name: t.likedSongs }}
    />
  )
}

export function Recent() {
  const t = useT()
  const lang = useStore(langStore)
  const { data, loading, error, retry } = useAsync(() => api.home().then((h) => h.recent), [lang], undefined, "home:")
  return (
    <Collection
      title={t.recentlyPlayed}
      coverIcon={<Clock size={72} />}
      tracks={data}
      loading={loading}
      error={error}
      retry={retry}
      emptyText={t.recentEmpty}
      context="recent-page"
      playContext={{ type: "recent", name: t.recentlyPlayed }}
    />
  )
}

/** A playlist with fewer songs than this offers songs to add under them. */
const SHORT_PLAYLIST = 10

export function PlaylistPage({ id }: { id: string }) {
  const t = useT()
  const { data, loading, error, retry } = useAsync(() => api.playlist(id), [id], cacheKeys.playlist(id))
  const me = useStore(authStore, (a) => a.user?.id ?? null)
  const mine = !!data && !!me && data.ownerId === me
  // Moves and removals show at once; the server's copy replaces them when it
  // comes back with none of them still on the way.
  const [local, setLocal] = useState<Track[] | null>(null)
  const pending = useRef(0)
  const chain = useRef<Promise<unknown>>(Promise.resolve())
  useEffect(() => {
    if (!pending.current) setLocal(null)
  }, [data])
  const tracks = local ?? data?.tracks ?? null
  const link = data?.isPublic ? playlistLink(data.id) : null

  // One change at a time, in order: each one is told to the server after the one before.
  // Goes up when a change fails, or finds that the server has another list: the changes
  // queued after it (`outdated`) were worked out on a list the server never had, so the
  // places they name are wrong. A move is then dropped; a removal looks its songs up.
  const round = useRef(0)
  const queue = (work: (outdated: boolean) => Promise<unknown> | undefined, failed: (e: unknown) => void) => {
    pending.current++
    const mine = round.current
    chain.current = chain.current
      .then(() => work(mine !== round.current))
      .catch((e) => {
        round.current++
        failed(e)
        // Back to what the server has.
        setLocal(null)
        retry()
      })
      .finally(() => {
        pending.current--
      })
  }

  const reorder = (from: number, line: number) => {
    const base = local ?? data?.tracks
    const moved = base && moveItem(base, from, line)
    if (!moved) return
    setLocal(moved.list)
    queue(
      (outdated) => {
        if (!outdated) return api.movePlaylistTrack(id, from, moved.to)
        toast(t.reorderFailed)
      },
      (e) => toast(failText(e, t.reorderFailed)),
    )
  }

  const remove = (saved: number[]) => {
    const base = local ?? data?.tracks
    if (!base || !saved.length) return
    const drop = new Set(saved)
    setLocal(base.filter((_, i) => !drop.has(i)))
    queue(
      async (outdated) => {
        const server = { read: () => api.playlistNow(id), remove: (index: number, expect: string | null) => api.removeFromPlaylist(id, index, expect) }
        const other = await removeSongs(base, saved, server, outdated)
        if (other) {
          round.current++
          setLocal(other.list)
        }
        toast(other?.stayed ? t.somethingWrong : drop.size === 1 ? t.removedFromPlaylist : fill(t.removedSongsFromPlaylist, { songs: plural(t.songCount, drop.size) }))
        void loadMyPlaylists()
      },
      (e) => toast(failText(e, t.somethingWrong)),
    )
  }

  const copy = link ? (
    <button className="btn" onClick={() => copyLink(link)}>
      <LinkIcon size={14} /> {t.copyLink}
    </button>
  ) : null
  const extra =
    mine && data ? (
      <>
        <button className="btn" onClick={() => openEditPlaylist(data)}>
          {t.edit}
        </button>
        {copy}
        <button className="btn danger" onClick={() => confirmDeletePlaylist(data)}>
          {t.delete}
        </button>
      </>
    ) : (
      copy
    )
  return (
    <Collection
      extra={extra}
      title={data?.name ?? ""}
      owner={
        data?.owner ? (
          data.ownerId ? (
            <button className="artist-link" onClick={() => navigate({ name: "user", id: data.ownerId! })}>
              {data.owner}
            </button>
          ) : (
            data.owner
          )
        ) : null
      }
      description={data?.description || undefined}
      visibility={mine && data ? (data.isPublic ? t.publicPlaylist : t.privatePlaylist) : undefined}
      cover={data?.image}
      tracks={tracks}
      loading={loading}
      error={error}
      retry={retry}
      emptyText={mine ? t.playlistEmptyOwn : t.empty}
      context={mine ? `own:${id}` : `pl:${id}`}
      playContext={data ? { type: "playlist", id, name: data.name } : undefined}
      onReorder={mine ? reorder : undefined}
      onRemove={mine ? remove : undefined}
      below={mine && data && tracks && tracks.length < SHORT_PLAYLIST ? <PlaylistSuggestions key={id} playlist={data} tracks={tracks} /> : undefined}
    />
  )
}

// ── Songs to add, under a new or short playlist of the listener's ───────────

/**
 * A search for songs to put in the playlist, and songs that would suit it
 * (picked by the radio from the songs it has, or popular songs while it is
 * empty). The + adds one at once.
 */
function PlaylistSuggestions({ playlist, tracks }: { playlist: { id: string; name: string }; tracks: Track[] }) {
  const t = useT()
  const [q, setQ] = useState("")
  const [results, setResults] = useState<{ q: string; songs: Track[] | null; failed: boolean }>({ q: "", songs: null, failed: false })
  const [picks, setPicks] = useState<{ songs: Track[] | null; failed: boolean }>({ songs: null, failed: false })
  const [round, setRound] = useState(0)
  const [added, setAdded] = useState<ReadonlySet<string>>(() => new Set())
  const inList = useMemo(() => new Set(tracks.map(trackKey)), [tracks])
  // The songs the picks were made from: those of the playlist when it was opened (or refreshed).
  const seeds = useRef(tracks)

  // The search, a moment after the typing stops.
  useEffect(() => {
    const words = q.trim()
    if (words.length < 2) return setResults({ q: "", songs: null, failed: false })
    let alive = true
    const timer = setTimeout(() => {
      api.searchAll(words).then(
        (r) => alive && setResults({ q: words, songs: r.songs.slice(0, 8), failed: false }),
        () => alive && setResults({ q: words, songs: null, failed: true }),
      )
    }, 300)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [q])

  useEffect(() => {
    let alive = true
    setPicks({ songs: null, failed: false })
    const from = round ? tracks : seeds.current
    seeds.current = from
    const ask = from.length
      ? api.radio(shuffle(from).slice(0, 5), from.map((x) => x.videoId).filter(Boolean) as string[], 12)
      : api.home().then((h) => (h.topSongs.length ? h.topSongs : h.forYou).slice(0, 12))
    ask.then(
      (songs) => alive && setPicks({ songs: songs.map((s) => ({ ...s, radio: undefined })), failed: false }),
      () => alive && setPicks({ songs: null, failed: true }),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round])

  const add = (track: Track) => {
    const k = trackKey(track)
    setAdded((s) => new Set(s).add(k))
    api.addToPlaylist(playlist.id, track).then(
      () => {
        toast(fill(t.addedToPlaylist, { name: playlist.name }))
        void loadMyPlaylists()
      },
      (e) => {
        setAdded((s) => {
          const next = new Set(s)
          next.delete(k)
          return next
        })
        toast(isPlaylistLimit(e) ? t.playlistLimitReached : e?.status === 409 ? t.alreadyInPlaylist : failText(e, t.somethingWrong))
      },
    )
  }

  const row = (track: Track, i: number, list: Track[]) => {
    const k = trackKey(track)
    const done = added.has(k) || inList.has(k)
    return (
      <div key={`${k}:${i}`} className="suggest-row">
        <button className="s-main" onClick={() => playTracks(list, i)} aria-label={`${t.play}: ${track.title}`}>
          <Art className="t-art" src={track.artwork} small />
          <span className="t-text">
            <span className="t-title">{track.title}</span>
            {track.artist && <span className="t-artist">{track.artist}</span>}
          </span>
        </button>
        <span className="t-dur">{track.duration ? formatTime(track.duration) : ""}</span>
        <button className={`icon-btn s-add ${done ? "done" : ""}`} disabled={done} aria-label={done ? fill(t.addedToPlaylist, { name: playlist.name }) : fill(t.addToNamedPlaylist, { name: playlist.name })} title={done ? undefined : fill(t.addToNamedPlaylist, { name: playlist.name })} onClick={() => add(track)}>
          {done ? <Check size={16} /> : <Plus size={16} />}
        </button>
      </div>
    )
  }

  const searching = q.trim().length >= 2
  const found = results.q === q.trim() ? results : null
  const shownPicks = picks.songs?.filter((s) => !inList.has(trackKey(s)) || added.has(trackKey(s))).slice(0, 10) ?? null

  return (
    <section className="suggest">
      <h2>{t.findSongsForPlaylist}</h2>
      <label className="filter-field wide">
        <Search size={14} />
        <input value={q} maxLength={200} spellCheck={false} placeholder={t.searchSongsToAdd} aria-label={t.searchSongsToAdd} onChange={(e) => setQ(e.target.value)} />
        {q && (
          <button type="button" className="clear" aria-label={t.clearFilter} title={t.clearFilter} onClick={() => setQ("")}>
            <Close size={12} />
          </button>
        )}
      </label>
      {searching && (
        <div className="suggest-list" aria-live="polite">
          {!found ? (
            <div className="suggest-note">
              <span className="spinner small" /> {t.loading}
            </div>
          ) : found.failed ? (
            <div className="suggest-note">{t.somethingWrong}</div>
          ) : !found.songs?.length ? (
            <div className="suggest-note">{t.noResults}</div>
          ) : (
            found.songs.map((s, i, list) => row(s, i, list))
          )}
        </div>
      )}
      <div className="section-head">
        <h2>{t.recommended}</h2>
        <button className="link-btn" onClick={() => setRound((r) => r + 1)} disabled={!picks.songs && !picks.failed}>
          {t.refresh}
        </button>
      </div>
      <p className="suggest-hint">{seeds.current.length ? t.recommendedFromPlaylist : t.recommendedPopular}</p>
      <div className="suggest-list">
        {picks.failed ? (
          <div className="suggest-note">
            {t.somethingWrong}{" "}
            <button className="link-btn" onClick={() => setRound((r) => r + 1)}>
              {t.retry}
            </button>
          </div>
        ) : !shownPicks ? (
          Array.from({ length: 4 }, (_, i) => <div key={i} className="suggest-row skeleton" />)
        ) : !shownPicks.length ? (
          <div className="suggest-note">{t.empty}</div>
        ) : (
          shownPicks.map((s, i, list) => row(s, i, list))
        )}
      </div>
    </section>
  )
}

export function Playlists() {
  const t = useT()
  const playlists = useStore(myPlaylistsStore)
  const failed = useStore(myPlaylistsFailedStore)
  useEffect(() => {
    void loadMyPlaylists()
  }, [])
  return (
    <Page title={t.playlists}>
      <div className="page-head">
        <h1 className="page-title">{t.playlists}</h1>
        <button className="btn" onClick={() => openImport()}>
          {t.importPlaylist}
        </button>
        <button className="btn primary" onClick={() => openCreatePlaylist()}>
          + {t.newPlaylist}
        </button>
      </div>
      {playlists == null ? (
        failed ? (
          <div className="empty">
            <p>{t.somethingWrong}</p>
            <button type="button" className="btn" onClick={() => void loadMyPlaylists()}>
              {t.retry}
            </button>
          </div>
        ) : (
          <div className="empty">{t.loading}</div>
        )
      ) : playlists.length === 0 ? (
        <div className="empty">
          <ListMusic size={40} />
          <p>{t.playlistsEmptyNew}</p>
          <button className="btn primary" onClick={() => openCreatePlaylist()}>
            {t.newPlaylist}
          </button>
          <button className="btn" onClick={() => openImport()}>
            {t.importPlaylist}
          </button>
        </div>
      ) : (
        <div className="grid">
          <button className="new-playlist-card" onClick={() => openCreatePlaylist()}>
            <span className="plus" aria-hidden="true">
              +
            </span>
            <span>{t.newPlaylist}</span>
          </button>
          {playlists.map((p) => (
            <PlaylistCard key={p.id} playlist={p} />
          ))}
        </div>
      )}
    </Page>
  )
}
