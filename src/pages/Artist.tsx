import { useRef, useState } from "react"
import { plural, useT } from "../lib/i18n"
import { api, ApiError, cacheKeys } from "../lib/api"
import { playTracks, startRadio } from "../player/player"
import { Page } from "../ui/Shell"
import { Art, useAsync, useEaseHeight, Shelf } from "../ui/common"
import { TrackList } from "../ui/TrackList"
import { ArtistCard, PlaylistCard, openArtist } from "../ui/Cards"
import { LinkIcon, Play, Radio, Shuffle } from "../ui/icons"
import { copyLink } from "../ui/PlaylistMenu"
import { artistLink } from "../lib/collection-core"
import { shuffle } from "../lib/format"
import { EmptyState, RowSkeleton } from "../ui/states"

/** An artist: their most played songs, the rest of the catalogue, similar artists. */
export function ArtistPage({ id, title, image }: { id: string; title?: string; image?: string | null }) {
  const t = useT()
  const { data, loading, error, retry } = useAsync(() => api.artistPage(id, title, image), [id, title], cacheKeys.artistPage(id, title))
  const [more, setMore] = useState(false)
  // "Show more" and "Show less": the list opens and closes smoothly, the rest of the page moving with it.
  const topBox = useRef<HTMLDivElement>(null)
  const topList = useRef<HTMLDivElement>(null)
  const name = data?.name ?? title ?? ""
  const ctx = { type: "artist" as const, id, name }
  const top = data?.topSongs ?? []
  const all = data ? [...top, ...data.songs.filter((s) => !top.some((x) => x.videoId && x.videoId === s.videoId))] : []
  // From the artist's most played song, as it is: the player shows that song
  // (its own title, cover and length), not the artist's name and photo.
  const radio = () => top[0] && startRadio(top[0])
  // The website's page for the artist, when they have one (a catalogue id).
  const link = artistLink(data?.id || id)
  useEaseHeight(topBox, topList, top.length > 5)

  return (
    <Page title={name} flush>
      <header className="collection-head artist-head">
        <Art className="cover round" src={data?.image || image} round name={name} />
        <div className="info">
          <span className="kind-chip">{t.artistLabel}</span>
          <h1>{name}</h1>
          {data?.listeners ? <div className="meta">{plural(t.listenerCount, data.listeners)}</div> : null}
          <div className="actions">
            <button className="btn primary wide" disabled={!all.length} onClick={() => playTracks(all, 0, { context: ctx })}>
              <Play size={12} /> {t.playAll}
            </button>
            <button className="btn wide" disabled={!all.length} onClick={() => playTracks(shuffle(all), 0, { context: ctx })}>
              <Shuffle size={13} /> {t.shuffle}
            </button>
            <button className="btn" disabled={!top.length} onClick={radio}>
              <Radio size={14} /> {t.startRadio}
            </button>
            {link && (
              <button className="btn" onClick={() => copyLink(link)}>
                <LinkIcon size={14} /> {t.copyLink}
              </button>
            )}
          </div>
        </div>
      </header>
      <div className="collection-body">
        {error && !data ? (
          <EmptyState title={error instanceof ApiError && error.status === 404 ? t.artistNotFound : t.somethingWrong} action={{ label: t.retry, run: retry, primary: true }} />
        ) : loading && !data ? (
          <RowSkeleton n={6} />
        ) : data ? (
          <>
            {top.length > 0 && (
              <section className="section">
                <div className="section-head">
                  <h2>{t.popularSongs}</h2>
                  {top.length > 5 && (
                    <button className="link-btn" onClick={() => setMore((m) => !m)}>
                      {more ? t.showLess : t.showMore}
                    </button>
                  )}
                </div>
                <div ref={topBox}>
                  <div ref={topList}>
                    <TrackList tracks={more ? top : top.slice(0, 5)} context={`artist-top:${id}`} playContext={ctx} />
                  </div>
                </div>
              </section>
            )}
            {data.songs.length > 0 && (
              <section className="section">
                <div className="section-head">
                  <h2>{t.songs}</h2>
                </div>
                <TrackList tracks={all.slice(top.length)} context={`artist-songs:${id}`} playContext={ctx} />
              </section>
            )}
            {data.similar.length > 0 && (
              <section className="section">
                <div className="section-head">
                  <h2>{t.similarArtists}</h2>
                </div>
                <Shelf>
                  {data.similar.map((a) => (
                    <ArtistCard key={a.id || a.name} artist={a} onOpen={() => openArtist(a)} />
                  ))}
                </Shelf>
              </section>
            )}
            {data.playlists.length > 0 && (
              <section className="section">
                <div className="section-head">
                  <h2>{t.featuredIn}</h2>
                </div>
                <Shelf>
                  {data.playlists.map((p) => (
                    <PlaylistCard key={p.id} playlist={p} />
                  ))}
                </Shelf>
              </section>
            )}
            {data.bio && (
              <section className="section about-artist">
                <div className="section-head">
                  <h2>{t.about}</h2>
                </div>
                <p>{data.bio}</p>
              </section>
            )}
          </>
        ) : null}
      </div>
    </Page>
  )
}
