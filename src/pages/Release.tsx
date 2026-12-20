import { langStore, plural, useT } from "../lib/i18n"
import { useStore } from "../lib/store"
import { api, cacheKeys } from "../lib/api"
import { navigate } from "../lib/app"
import { shuffle } from "../lib/format"
import { playTracks } from "../player/player"
import { Page } from "../ui/Shell"
import { Art, useAsync } from "../ui/common"
import { TrackList } from "../ui/TrackList"
import { releaseDay, releaseTypeLabel } from "../ui/Cards"
import { Play, Shuffle } from "../ui/icons"
import { EmptyState, RowSkeleton } from "../ui/states"

/** An album, single or EP of an artist the listener follows, with its songs. */
export function ReleasePage({ id, title }: { id: string; title?: string }) {
  const t = useT()
  const lang = useStore(langStore)
  const { data, loading, error, retry } = useAsync(() => api.release(id), [id], cacheKeys.release(id))
  const name = data?.title ?? title ?? ""
  const ctx = { type: "album" as const, id, name }
  const tracks = data?.tracks ?? []
  return (
    <Page title={name} flush>
      <header className="collection-head">
        <Art className="cover" src={data?.artwork} />
        <div className="info">
          <span className="kind-chip">{data ? releaseTypeLabel(data.type, t) : t.releaseAlbum}</span>
          <h1>{name}</h1>
          {data && (
            <div className="owner">
              <button className="artist-link" onClick={() => navigate({ name: "artist", id: data.artistId, title: data.artistName })}>
                {data.artistName}
              </button>
            </div>
          )}
          {data && <div className="meta">{[releaseDay(data.releaseDate, lang), tracks.length ? plural(t.songCount, tracks.length) : null].filter(Boolean).join(" · ")}</div>}
          <div className="actions">
            <button className="btn primary wide" disabled={!tracks.length} onClick={() => playTracks(tracks, 0, { context: ctx })}>
              <Play size={12} /> {t.playAll}
            </button>
            <button className="btn wide" disabled={!tracks.length} onClick={() => playTracks(shuffle(tracks), 0, { context: ctx })}>
              <Shuffle size={13} /> {t.shuffle}
            </button>
          </div>
        </div>
      </header>
      <div className="collection-body">
        {error && !data ? (
          <EmptyState title={t.releaseGone} action={{ label: t.retry, run: retry, primary: true }} />
        ) : loading && !data ? (
          <RowSkeleton n={8} />
        ) : data ? (
          <TrackList tracks={tracks} context={`release:${id}`} playContext={ctx} />
        ) : null}
      </div>
    </Page>
  )
}
