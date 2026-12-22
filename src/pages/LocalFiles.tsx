import { memo, useEffect, useMemo, useState, type SVGProps } from "react"
import { useStore } from "../lib/store"
import { fill, plural, useT, langStore, type Dict } from "../lib/i18n"
import { shuffle } from "../lib/format"
import { fold, nextSort, totalMinutes, viewOrder, type Sort } from "../lib/collection-core"
import { navigate } from "../lib/app"
import type { Track } from "../lib/types"
import type { LocalTrack } from "../lib/ipc"
import { playTracks, type PlayContext } from "../player/player"
import { addLocalFolder, loadLocalStatus, loadLocalTracks, localDetailsStore, localFailedStore, localStatusStore, localTracksStore, rescanLocal } from "../lib/local"
import { Page } from "../ui/Shell"
import { Art, Segmented } from "../ui/common"
import { TrackList, TrackListHeader } from "../ui/TrackList"
import { ChevronLeft, Close, Gear, Play, Search, Shuffle } from "../ui/icons"
import { EmptyState, RowSkeleton } from "../ui/states"

/**
 * Local files: the music on the listener's computer (src-tauri/src/local.rs),
 * played by the same player as everything else. Songs, albums and artists,
 * a filter that also looks at the album, the songs' own sort, and the scan's
 * progress. Nothing here talks to Beatra's servers.
 */

type P = SVGProps<SVGSVGElement> & { size?: number }

/** A folder with a note: the sidebar's and the empty state's mark for local files. */
export const FolderIcon = ({ size = 20, ...rest }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
    <path d="M3.5 7.5V17a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V9a1.5 1.5 0 0 0-1.5-1.5h-7L10 5.5H5A1.5 1.5 0 0 0 3.5 7z" />
    <path d="M13.5 15.2v-4.4l3-.8" />
    <circle cx="12.3" cy="15.3" r="1.3" />
  </svg>
)

type Tab = "songs" | "albums" | "artists"

interface Group {
  key: string
  name: string
  /** The album's artist (albums), or how many albums (artists). */
  sub: string
  cover: string | null
  tracks: Track[]
}

const TAB_KEY = "beatra:local:tab"

function readTab(): Tab {
  try {
    const v = localStorage.getItem(TAB_KEY)
    return v === "albums" || v === "artists" ? v : "songs"
  } catch {
    return "songs"
  }
}

/** "1 h 12 min" or "48 min"; nothing when no song has a length. */
function totalLength(tracks: Track[], t: Dict): string | null {
  const minutes = totalMinutes(tracks)
  if (!minutes) return null
  const h = Math.floor(minutes / 60)
  return h ? fill(t.lengthHoursMinutes, { h, m: minutes % 60 }) : fill(t.lengthMinutes, { m: minutes })
}

/** The songs grouped into albums (by album and its artist) or artists, in the order the songs come. */
function groupBy(tracks: Track[], details: Map<string, LocalTrack>, by: "albums" | "artists", t: Dict): Group[] {
  const groups = new Map<string, Group>()
  for (const track of tracks) {
    const d = track.localId ? details.get(track.localId) : undefined
    const artist = d?.albumArtist || track.artist || ""
    const key = by === "albums" ? `${fold(artist)}\u0000${fold(d?.album ?? "")}` : fold(artist)
    let g = groups.get(key)
    if (!g) {
      g = by === "albums" ? { key, name: d?.album || t.localUnknownAlbum, sub: artist || t.localUnknownArtist, cover: null, tracks: [] } : { key, name: artist || t.localUnknownArtist, sub: "", cover: null, tracks: [] }
      groups.set(key, g)
    }
    g.tracks.push(track)
    if (!g.cover && track.artwork) g.cover = track.artwork
  }
  const list = [...groups.values()]
  if (by === "albums") {
    // An album's songs by disc and number.
    for (const g of list) {
      g.tracks.sort((a, b) => {
        const da = details.get(a.localId!)
        const db = details.get(b.localId!)
        return (da?.discNo ?? 0) - (db?.discNo ?? 0) || (da?.trackNo ?? 1e9) - (db?.trackNo ?? 1e9)
      })
      const year = details.get(g.tracks[0].localId!)?.year
      if (year) g.sub = `${g.sub} · ${year}`
    }
  }
  return list
}

export function LocalFiles() {
  const t = useT()
  const lang = useStore(langStore)
  // Only what the page lays out by: the status changes a few times a second
  // while a scan runs (its count), and that is drawn by ScanProgress alone.
  const hasStatus = useStore(localStatusStore, (s) => !!s)
  const hasFolders = useStore(localStatusStore, (s) => !!s?.folders.length)
  const scanning = useStore(localStatusStore, (s) => !!s?.scanning)
  const library = useStore(localTracksStore)
  const details = useStore(localDetailsStore)
  const failed = useStore(localFailedStore)
  const [tab, setTabState] = useState<Tab>(readTab)
  const [open, setOpen] = useState<Group | null>(null)
  const [filter, setFilter] = useState("")
  const [sort, setSort] = useState<Sort | null>(null)

  useEffect(() => {
    void loadLocalStatus().then(() => loadLocalTracks())
  }, [])

  const setTab = (next: Tab) => {
    setTabState(next)
    setOpen(null)
    try {
      localStorage.setItem(TAB_KEY, next)
    } catch {
      // The tab lasts for this visit only.
    }
  }

  const tracks = library?.tracks ?? null
  // The filter looks at the title, the artist and the album.
  const matching = useMemo(() => {
    if (!tracks) return null
    const words = fold(filter).split(" ").filter(Boolean)
    if (!words.length) return tracks
    return tracks.filter((x) => {
      const hay = fold(`${x.title} ${x.artist ?? ""} ${(x.localId && details.get(x.localId)?.album) || ""}`)
      return words.every((w) => hay.includes(w))
    })
  }, [tracks, details, filter])
  const groups = useMemo(() => (matching && tab !== "songs" ? groupBy(matching, details, tab, t) : []), [matching, details, tab, t])
  // An open album or artist follows the library as it changes (a scan ended).
  const openNow = open ? (groups.find((g) => g.key === open.key) ?? null) : null
  const listed = openNow ? openNow.tracks : matching
  const order = useMemo(() => (listed ? viewOrder(listed, sort, "", lang) : []), [listed, sort, lang])
  const shown = useMemo(() => (listed ? (sort ? order.map((i) => listed[i]) : listed) : null), [listed, order, sort])

  const context: PlayContext = openNow ? { type: "local", name: openNow.name } : { type: "local", name: t.localFiles }
  const meta = useMemo(() => (tracks ? [plural(t.songCount, tracks.length), totalLength(tracks, t)].filter(Boolean).join(" · ") : ""), [tracks, t])
  const playable = (tab === "songs" || openNow) && !!shown?.length

  let body
  if (!hasStatus && !failed) body = <RowSkeleton n={8} />
  else if (!hasFolders)
    body = (
      <EmptyState
        icon={<FolderIcon size={30} />}
        title={t.localEmptyTitle}
        body={t.localEmptyBody}
        action={{ label: t.localAddFolder, run: () => void addLocalFolder(), primary: true }}
      />
    )
  else if (failed && !tracks) body = <EmptyState title={t.somethingWrong} action={{ label: t.retry, run: () => void loadLocalTracks(true), primary: true }} />
  else if (!tracks || (!tracks.length && scanning)) body = <RowSkeleton n={8} />
  else if (!tracks.length)
    body = (
      <EmptyState
        icon={<FolderIcon size={30} />}
        title={t.localNoMusicTitle}
        body={t.localNoMusicBody}
        action={
          <>
            <button type="button" className="btn primary" onClick={() => void addLocalFolder()}>
              {t.localAddFolder}
            </button>
            <button type="button" className="btn" onClick={rescanLocal}>
              {t.localScanAgain}
            </button>
          </>
        }
      />
    )
  else if (tab !== "songs" && !openNow)
    body = groups.length ? (
      <div className="grid local-grid">
        {groups.map((g) => (
          <GroupCard key={g.key} group={g} round={tab === "artists"} sub={tab === "artists" ? plural(t.songCount, g.tracks.length) : g.sub} onOpen={setOpen} />
        ))}
      </div>
    ) : (
      <div className="empty">{fill(t.noFilterMatches, { q: filter.trim() })}</div>
    )
  else
    body = (
      <>
        {openNow && (
          <div className="local-open-head">
            <button type="button" className="btn" onClick={() => setOpen(null)}>
              <ChevronLeft size={14} /> {tab === "albums" ? t.albums : t.artists}
            </button>
            <Art className="local-open-art" src={openNow.cover} round={tab === "artists"} />
            <div className="local-open-text">
              <h2>{openNow.name}</h2>
              <div className="meta">{[tab === "albums" ? openNow.sub : null, plural(t.songCount, openNow.tracks.length), totalLength(openNow.tracks, t)].filter(Boolean).join(" · ")}</div>
            </div>
          </div>
        )}
        <TrackListHeader sort={sort} onSort={(by) => setSort(by ? nextSort(sort, by) : null)} />
        {shown?.length ? (
          <TrackList tracks={shown} context={`local:${openNow?.key ?? "all"}`} playContext={context} />
        ) : (
          <div className="empty">{fill(t.noFilterMatches, { q: filter.trim() })}</div>
        )}
      </>
    )

  return (
    <Page title={t.localFiles} flush>
      <header className="collection-head">
        <div className="cover symbol">
          <FolderIcon size={72} strokeWidth={1.4} />
        </div>
        <div className="info">
          <h1>{t.localFiles}</h1>
          <div className="meta" aria-live="polite">
            {meta}
            {scanning && <ScanProgress />}
          </div>
          {hasFolders && (
            <div className="actions">
              <button className="btn primary wide" disabled={!playable} onClick={() => shown && playTracks(shown, 0, { context })}>
                <Play size={12} /> {t.playAll}
              </button>
              <button className="btn wide" disabled={!playable} onClick={() => shown && playTracks(shuffle(shown), 0, { context })}>
                <Shuffle size={13} /> {t.shuffle}
              </button>
              <button className="btn" disabled={scanning} onClick={rescanLocal}>
                {t.localScanAgain}
              </button>
              <button className="icon-btn" aria-label={t.localManageFolders} title={t.localManageFolders} onClick={() => navigate({ name: "settings" })}>
                <Gear size={17} />
              </button>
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
        {!!tracks?.length && (
          <div className="local-tabs">
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { value: "songs", label: t.songs },
                { value: "albums", label: t.albums },
                { value: "artists", label: t.artists },
              ]}
            />
          </div>
        )}
        {body}
      </div>
    </Page>
  )
}

/** How far the scan has got, the one part of the page that follows its count. */
function ScanProgress() {
  const t = useT()
  const lang = useStore(langStore)
  const scanned = useStore(localStatusStore, (s) => s?.scanned ?? 0)
  return (
    <span className="local-scan" role="status">
      <span className="spinner small" aria-hidden="true" /> {scanned ? fill(t.localScanProgress, { count: scanned.toLocaleString(lang) }) : t.localScanning}
    </span>
  )
}

/**
 * An album or artist. Memoised, with `onOpen` taking the group (the page
 * passes its state setter), so the grid is not drawn again when only
 * something else on the page changed.
 */
const GroupCard = memo(function GroupCard({ group, sub, round, onOpen }: { group: Group; sub: string; round: boolean; onOpen: (group: Group) => void }) {
  const t = useT()
  const open = () => onOpen(group)
  return (
    <div
      className={`card ${round ? "artist" : ""}`}
      role="button"
      tabIndex={0}
      aria-label={`${group.name}, ${sub}`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          open()
        }
      }}
    >
      <div className="art">
        <Art src={group.cover} round={round} name={round ? group.name : undefined} />
        <button
          className="play-fab"
          aria-label={`${t.play}: ${group.name}`}
          onClick={(e) => {
            e.stopPropagation()
            playTracks(group.tracks, 0, { context: { type: "local", name: group.name } })
          }}
        >
          <Play size={18} />
        </button>
      </div>
      <div className="label">{group.name}</div>
      <div className="sub">{sub}</div>
    </div>
  )
})
