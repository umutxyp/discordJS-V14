import { useEffect } from "react"
import { useStore } from "../lib/store"
import { plural, useT } from "../lib/i18n"
import { api, cacheKeys } from "../lib/api"
import { langStore } from "../lib/i18n"
import { shuffle } from "../lib/format"
import type { Track } from "../lib/types"
import { playTracks, markLiked } from "../player/player"
import { Page } from "../ui/Shell"
import { Art, useAsync } from "../ui/common"
import { TrackList } from "../ui/TrackList"
import { PlaylistCard } from "../ui/Cards"
import { myPlaylistsStore, loadMyPlaylists } from "../ui/ui"
import { Clock, Heart, ListMusic, Play, Shuffle } from "../ui/icons"

/** Header + actions + list, shared by Liked, Recent and playlists. */
function Collection({
  title,
  owner,
  meta,
  cover,
  coverIcon,
  tracks,
  loading,
  error,
  retry,
  emptyText,
  context,
}: {
  title: string
  owner?: string | null
  meta: string
  cover?: string | null
  coverIcon?: React.ReactNode
  tracks: Track[] | null
  loading: boolean
  error: unknown
  retry: () => void
  emptyText: string
  context: string
}) {
  const t = useT()
  return (
    <Page title={title} flush>
      <header className="collection-head">
        {coverIcon ? <div className="cover symbol">{coverIcon}</div> : <Art className="cover" src={cover} />}
        <div className="info">
          <h1>{title}</h1>
          {owner && <div className="owner">{owner}</div>}
          <div className="meta">{meta}</div>
          <div className="actions">
            <button className="btn primary wide" disabled={!tracks?.length} onClick={() => tracks && playTracks(tracks, 0)}>
              <Play size={12} /> {t.playAll}
            </button>
            <button className="btn primary wide" disabled={!tracks?.length} onClick={() => tracks && playTracks(shuffle(tracks), 0)}>
              <Shuffle size={13} /> {t.shuffle}
            </button>
          </div>
        </div>
      </header>
      <div className="collection-body">
        {error ? (
          <div className="empty">
            <p>{t.somethingWrong}</p>
            <button className="btn" onClick={retry}>
              {t.retry}
            </button>
          </div>
        ) : loading && !tracks ? (
          <div className="empty">{t.loading}</div>
        ) : !tracks?.length ? (
          <div className="empty">{emptyText}</div>
        ) : (
          <TrackList tracks={tracks} context={context} />
        )}
      </div>
    </Page>
  )
}

export function Liked() {
  const t = useT()
  const { data, loading, error, retry } = useAsync(() => api.liked(), [], cacheKeys.liked())
  useEffect(() => {
    if (data) markLiked(data.map((x) => x.videoId).filter(Boolean) as string[])
  }, [data])
  return (
    <Collection
      title={t.likedSongs}
      meta={data ? plural(t.songCount, data.length) : ""}
      coverIcon={<Heart size={72} filled />}
      tracks={data}
      loading={loading}
      error={error}
      retry={retry}
      emptyText={t.likedEmpty}
      context="liked"
    />
  )
}

export function Recent() {
  const t = useT()
  const lang = useStore(langStore)
  const { data, loading, error, retry } = useAsync(() => api.home().then((h) => h.recent), [lang])
  return (
    <Collection
      title={t.recentlyPlayed}
      meta={data ? plural(t.songCount, data.length) : ""}
      coverIcon={<Clock size={72} />}
      tracks={data}
      loading={loading}
      error={error}
      retry={retry}
      emptyText={t.recentEmpty}
      context="recent-page"
    />
  )
}

export function PlaylistPage({ id }: { id: string }) {
  const t = useT()
  const { data, loading, error, retry } = useAsync(() => api.playlist(id), [id], cacheKeys.playlist(id))
  return (
    <Collection
      title={data?.name ?? ""}
      owner={data?.owner}
      meta={data ? plural(t.songCount, data.tracks.length) : ""}
      cover={data?.image}
      tracks={data?.tracks ?? null}
      loading={loading}
      error={error}
      retry={retry}
      emptyText={t.empty}
      context={`pl:${id}`}
    />
  )
}

export function Playlists() {
  const t = useT()
  const playlists = useStore(myPlaylistsStore)
  useEffect(() => {
    void loadMyPlaylists()
  }, [])
  return (
    <Page title={t.playlists}>
      <h1 className="page-title">{t.playlists}</h1>
      {playlists == null ? (
        <div className="empty">{t.loading}</div>
      ) : playlists.length === 0 ? (
        <div className="empty">
          <ListMusic size={40} />
          <p>{t.playlistsEmpty}</p>
        </div>
      ) : (
        <div className="grid">
          {playlists.map((p) => (
            <PlaylistCard key={p.id} playlist={p} />
          ))}
        </div>
      )}
    </Page>
  )
}
