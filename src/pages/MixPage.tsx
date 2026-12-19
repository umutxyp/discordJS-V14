import { plural, useT } from "../lib/i18n"
import { api } from "../lib/api"
import { shuffle } from "../lib/format"
import { playTracks } from "../player/player"
import { Page } from "../ui/Shell"
import { useAsync } from "../ui/common"
import { TrackList } from "../ui/TrackList"
import { MixCover, mixSubtitle, mixTitle } from "../ui/Cards"
import { Play, Shuffle } from "../ui/icons"
import { EmptyState, RowSkeleton } from "../ui/states"

/** One of the listener's daily mixes. */
export function MixPage({ id }: { id: string }) {
  const t = useT()
  const { data, loading, error, retry } = useAsync(() => api.mix(id), [id], undefined, "mix")
  const title = data ? mixTitle(data, t) : ""
  const ctx = data ? { type: "mix" as const, id, name: title } : undefined
  return (
    <Page title={title} flush>
      <header className="collection-head">
        <div className={`cover mosaic kind-${data?.kind ?? "daily"}`}>{data && <MixCover mix={data} />}</div>
        <div className="info">
          <span className="kind-chip">{t.madeForYouLabel}</span>
          <h1>{title}</h1>
          {data && <div className="owner">{mixSubtitle(data, t)}</div>}
          {data && <div className="meta">{plural(t.songCount, data.tracks.length)}</div>}
          <div className="actions">
            <button className="btn primary wide" disabled={!data?.tracks.length} onClick={() => data && playTracks(data.tracks, 0, { context: ctx })}>
              <Play size={12} /> {t.playAll}
            </button>
            <button className="btn wide" disabled={!data?.tracks.length} onClick={() => data && playTracks(shuffle(data.tracks), 0, { context: ctx })}>
              <Shuffle size={13} /> {t.shuffle}
            </button>
          </div>
        </div>
      </header>
      <div className="collection-body">
        {error && !data ? (
          <EmptyState title={t.mixGone} action={{ label: t.retry, run: retry, primary: true }} />
        ) : loading && !data ? (
          <RowSkeleton n={8} />
        ) : data ? (
          <TrackList tracks={data.tracks} context={`mix:${id}`} playContext={ctx} />
        ) : null}
      </div>
    </Page>
  )
}
