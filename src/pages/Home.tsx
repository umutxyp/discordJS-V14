import { useEffect, useState, type ReactNode } from "react"
import { useStore } from "../lib/store"
import { fill, t as dict, useT, type Dict } from "../lib/i18n"
import { api, cacheKeys } from "../lib/api"
import { authStore, navigate, toast } from "../lib/app"
import { langStore } from "../lib/i18n"
import type { Mix, PlaylistSummary, Track } from "../lib/types"
import { playTracks, type PlayContext } from "../player/player"
import { Page } from "../ui/Shell"
import { Art, useAsync, Shelf } from "../ui/common"
import { ArtistCard, MixCard, MixCover, PlaylistCard, ReleaseCard, ShelfSkeleton, TrackCard, mixTitle, openArtist } from "../ui/Cards"
import { myPlaylistsStore } from "../ui/ui"
import { LoadFailed } from "../ui/states"
import { Heart, Play } from "../ui/icons"

export function Home() {
  const t = useT()
  const lang = useStore(langStore)
  const { data, loading, error, retry } = useAsync(() => api.home(), [lang], cacheKeys.home())
  // Asked for here, not in the shelf: the quick-access tiles show them too.
  const mixes = useAsync(() => api.mixes(), [lang], cacheKeys.mixes())

  return (
    <Page title={t.home}>
      <h1 className="page-title home-greeting">
        <Greeting />
      </h1>

      {error ? (
        <LoadFailed error={error} title={t.somethingWrong} retry={retry} />
      ) : (
        <>
          <QuickAccess mixes={mixes.data} loading={mixes.loading} />
          <MixShelf mixes={mixes.data} loading={mixes.loading} />
          <ReleaseShelf />
          <TrackShelf title={t.madeForYou} tracks={data?.forYou} loading={loading} context="foryou" />
          <TrackShelf title={t.jumpBackIn} tracks={data?.recent} loading={loading} context="recent" playContext={{ type: "recent", name: t.recentlyPlayed }} onAll={() => navigate({ name: "recent" })} />
          <TrackShelf title={t.topInYourLanguage} tracks={data?.topSongs} loading={loading} context="top" />
          {(loading || (data?.topArtists.length ?? 0) > 0) && (
            <section className="section">
              <div className="section-head">
                <h2>{t.popularArtists}</h2>
              </div>
              {loading && !data ? (
                <ShelfSkeleton round />
              ) : (
                <Shelf>
                  {data!.topArtists.map((a) => (
                    <ArtistCard key={a.id || a.name} artist={a} onOpen={() => openArtist(a)} />
                  ))}
                </Shelf>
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
                <Shelf>
                  {data!.playlists.map((p) => (
                    <PlaylistCard key={p.id} playlist={p} />
                  ))}
                </Shelf>
              )}
            </section>
          )}
        </>
      )}
    </Page>
  )
}

/** "Good evening, Umut": by the hour on this computer, and kept current while the page stays open. */
function Greeting() {
  const t = useT()
  const name = useStore(authStore, (a) => a.user?.name?.trim() || "")
  const [hour, setHour] = useState(() => new Date().getHours())
  useEffect(() => {
    const timer = window.setInterval(() => setHour(new Date().getHours()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return <>{greeting(t, hour, name)}</>
}

export function greeting(t: Dict, hour: number, name: string): string {
  const part = hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 18 ? "afternoon" : "evening"
  if (!name) return part === "morning" ? t.goodMorning : part === "afternoon" ? t.goodAfternoon : t.goodEvening
  // A long display name would push the greeting to two lines.
  const short = name.length > 24 ? `${name.slice(0, 23)}…` : name
  return fill(part === "morning" ? t.greetMorning : part === "afternoon" ? t.greetAfternoon : t.greetEvening, { name: short })
}

// ── Quick access ────────────────────────────────────────────────────────────

interface Tile {
  key: string
  title: string
  cover: ReactNode
  open: () => void
  /** Loads the songs (when they are not at hand) and plays them. */
  play: () => Promise<void> | void
}

/**
 * Liked Songs and the listener's mixes and playlists as small tiles at the top
 * of Home (eight, four or six as the width allows), each with a play button on
 * hover: one click from opening the app to music.
 */
function QuickAccess({ mixes, loading }: { mixes: Mix[] | null; loading: boolean }) {
  const t = useT()
  const playlists = useStore(myPlaylistsStore)
  if (loading && !mixes && !playlists) {
    return (
      <div className="quick-grid" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="quick-tile skeleton" />
        ))}
      </div>
    )
  }

  const tiles: Tile[] = [
    {
      key: "liked",
      title: t.likedSongs,
      cover: (
        <span className="quick-cover liked">
          <Heart size={20} filled />
        </span>
      ),
      open: () => navigate({ name: "liked" }),
      play: () => loadAndPlay(() => api.liked(), { type: "liked", name: t.likedSongs }),
    },
  ]
  // The listener's own playlists first (up to four), then today's mixes fill the rest.
  const own = (playlists ?? []).slice(0, 4).map((p) => playlistTile(p))
  const fromMixes = (mixes ?? []).map((m) => mixTile(m, t))
  tiles.push(...own, ...fromMixes)
  // Fewer than four own playlists: more of them is better than nothing.
  if (tiles.length < 8) tiles.push(...(playlists ?? []).slice(4, 4 + 8 - tiles.length).map((p) => playlistTile(p)))

  return (
    <section className="quick-grid" aria-label={t.quickAccess}>
      {tiles.slice(0, 8).map((tile) => (
        <QuickTile key={tile.key} tile={tile} />
      ))}
    </section>
  )
}

function playlistTile(p: PlaylistSummary): Tile {
  return {
    key: `p:${p.id}`,
    title: p.name,
    // A 56 px tile: the small picture is sharp enough, and far lighter to load.
    cover: <Art className="quick-cover" src={p.image} small />,
    open: () => navigate({ name: "playlist", id: p.id }),
    play: () => loadAndPlay(() => api.playlist(p.id).then((d) => d.tracks), { type: "playlist", id: p.id, name: p.name }),
  }
}

function mixTile(m: Mix, t: Dict): Tile {
  return {
    key: `m:${m.id}`,
    title: mixTitle(m, t),
    cover: (
      <span className={`quick-cover mosaic kind-${m.kind}`}>
        <MixCover mix={m} />
      </span>
    ),
    open: () => navigate({ name: "mix", id: m.id }),
    play: () => playTracks(m.tracks, 0, { context: { type: "mix", id: m.id, name: mixTitle(m, t) } }),
  }
}

async function loadAndPlay(load: () => Promise<Track[]>, context?: PlayContext) {
  try {
    const tracks = await load()
    if (tracks.length) playTracks(tracks, 0, { context })
  } catch {
    toast(dict().somethingWrong, { kind: "error" })
  }
}

function QuickTile({ tile }: { tile: Tile }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const play = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (busy) return
    setBusy(true)
    try {
      await tile.play()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="quick-tile">
      <button type="button" className="quick-open" onClick={tile.open}>
        {tile.cover}
        <span className="quick-title" title={tile.title}>
          {tile.title}
        </span>
      </button>
      <button type="button" className="play-fab quick-play" aria-label={`${t.play}: ${tile.title}`} onClick={(e) => void play(e)} disabled={busy}>
        {busy ? <span className="spinner small" /> : <Play size={16} />}
      </button>
    </div>
  )
}

// ── Shelves ─────────────────────────────────────────────────────────────────

function TrackShelf({ title, tracks, loading, context, playContext, onAll }: { title: string; tracks?: Track[]; loading: boolean; context: string; playContext?: PlayContext; onAll?: () => void }) {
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
        <Shelf>
          {tracks!.map((tr, i) => (
            <TrackCard key={`${context}:${i}`} track={tr} list={tracks!} index={i} context={context} playContext={playContext} />
          ))}
        </Shelf>
      )}
    </section>
  )
}

/** "Made for you": the listener's daily mixes, built on the server once a day. */
function MixShelf({ mixes, loading }: { mixes: Mix[] | null; loading: boolean }) {
  const t = useT()
  if (!loading && !mixes?.length) return null
  return (
    <section className="section">
      <div className="section-head">
        <h2>{t.yourMixes}</h2>
      </div>
      {loading && !mixes ? (
        <ShelfSkeleton />
      ) : (
        <Shelf>
          {mixes!.map((m) => (
            <MixCard key={m.id} mix={m} />
          ))}
        </Shelf>
      )}
    </section>
  )
}

/**
 * "New from artists you follow": the last 30 days. Nothing at all for someone
 * who follows nobody, or whose artists put out nothing lately (no skeleton
 * either: most listeners would only ever see it vanish).
 */
function ReleaseShelf() {
  const t = useT()
  const { data } = useAsync(() => api.releases(), [], cacheKeys.releases())
  if (!data?.length) return null
  return (
    <section className="section">
      <div className="section-head">
        <h2>{t.newFromFollowed}</h2>
        <button className="link-btn" onClick={() => navigate({ name: "following" })}>
          {t.seeAll}
        </button>
      </div>
      <Shelf>
        {data.map((r) => (
          <ReleaseCard key={r.id} release={r} />
        ))}
      </Shelf>
    </section>
  )
}
