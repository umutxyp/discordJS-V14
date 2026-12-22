import { useT } from "../lib/i18n"
import { api, cacheKeys } from "../lib/api"
import { Page } from "../ui/Shell"
import { useAsync } from "../ui/common"
import { ArtistCard, ReleaseCard, ShelfSkeleton, openArtist } from "../ui/Cards"
import { Mic } from "../ui/icons"
import { EmptyState, LoadFailed } from "../ui/states"

/** The artists the listener follows, and what they put out in the last 30 days. */
export function FollowingPage() {
  const t = useT()
  const follows = useAsync(() => api.follows(), [], cacheKeys.follows())
  const releases = useAsync(() => api.releases(), [], cacheKeys.releases())
  const artists = follows.data ?? []
  const fresh = releases.data ?? []

  return (
    <Page title={t.followingNav}>
      <div className="page-head">
        <h1 className="page-title">{t.followingNav}</h1>
      </div>
      {follows.error && !follows.data ? (
        <LoadFailed error={follows.error} title={t.somethingWrong} retry={follows.retry} primary />
      ) : follows.loading && !follows.data ? (
        <ShelfSkeleton round />
      ) : !artists.length ? (
        <EmptyState icon={<Mic size={40} />} title={t.followingEmptyTitle} body={t.followingEmptyBody} />
      ) : (
        <>
          {fresh.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2>{t.newReleases}</h2>
              </div>
              <div className="grid">
                {fresh.map((r) => (
                  <ReleaseCard key={r.id} release={r} />
                ))}
              </div>
            </section>
          )}
          <section className="section">
            <div className="section-head">
              <h2>{t.followedArtists}</h2>
            </div>
            <div className="grid">
              {artists.map((a) => (
                <ArtistCard key={a.id} artist={a} onOpen={() => openArtist(a)} />
              ))}
            </div>
          </section>
        </>
      )}
    </Page>
  )
}
