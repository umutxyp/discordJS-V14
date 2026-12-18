import { useT } from "../lib/i18n"
import { useStore } from "../lib/store"
import { api, ApiError, cacheKeys } from "../lib/api"
import { authStore, navigate } from "../lib/app"
import { Page } from "../ui/Shell"
import { Art, useAsync, Shelf } from "../ui/common"
import { TrackList } from "../ui/TrackList"
import { ArtistCard, PlaylistCard, openArtist } from "../ui/Cards"

/** Someone's profile: only what their privacy settings show (the server decides). */
export function UserPage({ id }: { id: string }) {
  const t = useT()
  const me = useStore(authStore, (a) => a.user?.id)
  const { data, loading, error, retry } = useAsync(() => api.user(id), [id], cacheKeys.user(id))
  const own = !!me && me === id
  const empty = !!data && !data.playlists.length && !data.topArtists.length && !data.topTracks.length && !data.recent.length

  return (
    <Page title={data?.name ?? ""} flush>
      <header className="collection-head artist-head">
        <Art className="cover round" src={data?.avatar} round name={data?.name ?? ""} />
        <div className="info">
          <span className="kind-chip">{t.profileLabel}</span>
          <h1>{data?.name ?? ""}</h1>
          {data?.isPremium && <div className="meta">{t.premium}</div>}
          {own && (
            <div className="actions">
              <button className="btn" onClick={() => navigate({ name: "privacy" })}>
                {t.privacyData}
              </button>
            </div>
          )}
        </div>
      </header>
      <div className="collection-body">
        {error && !data ? (
          <div className="empty">
            <p>{error instanceof ApiError && error.status === 404 ? t.userNotFound : t.somethingWrong}</p>
            <button className="btn" onClick={retry}>
              {t.retry}
            </button>
          </div>
        ) : loading && !data ? (
          <div className="empty">{t.loading}</div>
        ) : data ? (
          <>
            {!data.public && <div className="empty">{own ? t.profilePrivateOwn : t.profilePrivate}</div>}
            {data.public && empty && <div className="empty">{t.profileEmpty}</div>}
            {data.topArtists.length > 0 && (
              <section className="section">
                <div className="section-head">
                  <h2>{t.profileTopArtists}</h2>
                </div>
                <Shelf>
                  {data.topArtists.map((a) => (
                    <ArtistCard key={a.id || a.name} artist={a} onOpen={() => openArtist(a)} />
                  ))}
                </Shelf>
              </section>
            )}
            {data.topTracks.length > 0 && (
              <section className="section">
                <div className="section-head">
                  <h2>{t.profileTopTracks}</h2>
                </div>
                <TrackList tracks={data.topTracks} context={`user-top:${id}`} />
              </section>
            )}
            {data.recent.length > 0 && (
              <section className="section">
                <div className="section-head">
                  <h2>{t.recentlyPlayed}</h2>
                </div>
                <TrackList tracks={data.recent} context={`user-recent:${id}`} />
              </section>
            )}
            {data.playlists.length > 0 && (
              <section className="section">
                <div className="section-head">
                  <h2>{t.playlists}</h2>
                </div>
                <Shelf>
                  {data.playlists.map((p) => (
                    <PlaylistCard key={p.id} playlist={p} />
                  ))}
                </Shelf>
              </section>
            )}
          </>
        ) : null}
      </div>
    </Page>
  )
}
