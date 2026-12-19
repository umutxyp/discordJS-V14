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
import { myPlaylistsStore, loadMyPlaylists, myPlaylistsFailedStore } from "../ui/ui"
import { confirmStore, openCreatePlaylist, openEditPlaylist } from "../ui/Dialog"
import { authStore, navigate, toast } from "../lib/app"
import { fill } from "../lib/i18n"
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
  extra,
}: {
  title: string
  owner?: React.ReactNode
  meta: string
  cover?: string | null
  coverIcon?: React.ReactNode
  tracks: Track[] | null
  loading: boolean
  error: unknown
  retry: () => void
  emptyText: string
  context: string
  /** More buttons next to Play and Shuffle (edit, delete…). */
  extra?: React.ReactNode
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
          {/* Not before the songs are here: no lone disabled buttons while loading. */}
          {(tracks || extra) && <div className="actions">
            <button className="btn primary wide" disabled={!tracks?.length} onClick={() => tracks && playTracks(tracks, 0)}>
              <Play size={12} /> {t.playAll}
            </button>
            <button className="btn wide" disabled={!tracks?.length} onClick={() => tracks && playTracks(shuffle(tracks), 0)}>
              <Shuffle size={13} /> {t.shuffle}
            </button>
            {extra}
          </div>}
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
  const { data, loading, error, retry } = useAsync(() => api.home().then((h) => h.recent), [lang], undefined, "home:")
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
  const me = useStore(authStore, (a) => a.user?.id ?? null)
  const mine = !!data && !!me && data.ownerId === me
  const extra = mine && data ? (
    <>
      <button className="btn" onClick={() => openEditPlaylist(data)}>
        {t.edit}
      </button>
      <button
        className="btn danger"
        onClick={() =>
          confirmStore.set({
            title: t.deletePlaylist,
            text: fill(t.deletePlaylistConfirm, { name: data.name }),
            action: t.delete,
            danger: true,
            onConfirm: async () => {
              try {
                await api.deletePlaylist(id)
                toast(t.playlistDeleted)
                void loadMyPlaylists()
                navigate({ name: "playlists" })
              } catch {
                toast(t.somethingWrong)
              }
            },
          })
        }
      >
        {t.delete}
      </button>
    </>
  ) : null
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
      meta={data ? plural(t.songCount, data.tracks.length) : ""}
      cover={data?.image}
      tracks={data?.tracks ?? null}
      loading={loading}
      error={error}
      retry={retry}
      emptyText={t.empty}
      context={mine ? `own:${id}` : `pl:${id}`}
    />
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
        </div>
      ) : (
        <div className="grid">
          <button className="new-playlist-card" onClick={() => openCreatePlaylist()}>
            <span className="plus" aria-hidden="true">+</span>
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
