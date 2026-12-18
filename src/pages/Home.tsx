import { useStore } from "../lib/store"
import { useT } from "../lib/i18n"
import { api, cacheKeys } from "../lib/api"
import { navigate } from "../lib/app"
import { langStore } from "../lib/i18n"
import type { Track } from "../lib/types"
import { Page } from "../ui/Shell"
import { useAsync } from "../ui/common"
import { ArtistCard, PlaylistCard, ShelfSkeleton, TrackCard } from "../ui/Cards"

export function Home() {
  const t = useT()
  const lang = useStore(langStore)
  const { data, loading, error, retry } = useAsync(() => api.home(), [lang], cacheKeys.home())

  return (
    <Page title={t.home}>
      <h1 className="page-title">{t.home}</h1>

      {error ? (
        <div className="empty">
          <p>{t.somethingWrong}</p>
          <button className="btn" onClick={retry}>
            {t.retry}
          </button>
        </div>
      ) : (
        <>
          <TrackShelf title={t.madeForYou} tracks={data?.forYou} loading={loading} context="foryou" />
          <TrackShelf title={t.jumpBackIn} tracks={data?.recent} loading={loading} context="recent" onAll={() => navigate({ name: "recent" })} />
          <TrackShelf title={t.topInYourLanguage} tracks={data?.topSongs} loading={loading} context="top" />
          {(loading || (data?.topArtists.length ?? 0) > 0) && (
            <section className="section">
              <div className="section-head">
                <h2>{t.popularArtists}</h2>
              </div>
              {loading && !data ? (
                <ShelfSkeleton round />
              ) : (
                <div className="shelf">
                  {data!.topArtists.map((a) => (
                    <ArtistCard key={a.id || a.name} artist={a} onOpen={() => navigate({ name: "search", q: a.name })} />
                  ))}
                </div>
              )}
            </section>
          )}
          {(loading || (data?.playlists.length ?? 0) > 0) && (
            <section className="section">
              <div className="section-head">
                <h2>{t.popularPlaylists}</h2>
              </div>
              {loading && !data ? (
                <ShelfSkeleton />
              ) : (
                <div className="shelf">
                  {data!.playlists.map((p) => (
                    <PlaylistCard key={p.id} playlist={p} />
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </Page>
  )
}

function TrackShelf({ title, tracks, loading, context, onAll }: { title: string; tracks?: Track[]; loading: boolean; context: string; onAll?: () => void }) {
  const t = useT()
  if (!loading && !tracks?.length) return null
  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        {onAll && tracks && tracks.length > 0 && (
          <button className="link-btn" onClick={onAll}>
            {t.seeAll}
          </button>
        )}
      </div>
      {loading && !tracks ? (
        <ShelfSkeleton />
      ) : (
        <div className="shelf">
          {tracks!.map((tr, i) => (
            <TrackCard key={`${context}:${i}`} track={tr} list={tracks!} index={i} context={context} />
          ))}
        </div>
      )}
    </section>
  )
}
