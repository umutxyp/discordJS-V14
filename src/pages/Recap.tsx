import { useState } from "react"
import { useStore } from "../lib/store"
import { fill, langStore, useT, type Dict } from "../lib/i18n"
import { api, ApiError, cacheKeys, isOfflineError } from "../lib/api"
import { navigate, openLink, toast } from "../lib/app"
import { copyText } from "../lib/clipboard"
import { canCreateSummary, recapIsEmpty, summariesPageLink, summaryLink, type RecapWindow, type SummaryItem } from "../lib/recap-core"
import { playTracks } from "../player/player"
import { Page } from "../ui/Shell"
import { Art, Segmented, Shelf, Switch, useAsync } from "../ui/common"
import { ArtistCard, ShelfSkeleton, openArtist } from "../ui/Cards"
import { TrackList } from "../ui/TrackList"
import { EmptyState, LoadFailed, RowSkeleton } from "../ui/states"
import { confirmStore } from "../ui/Dialog"
import { Chart, External, LinkIcon, Play, Sparkle } from "../ui/icons"

/**
 * "Your recap": the listener's own numbers over the last 30 days or 12
 * months, live from the server (minutes, plays, different songs, favourite
 * hour, top artists and songs, all playable), then the stored Summaries —
 * the website's story of 90 days with an AI-written note, which open and
 * share on beatra.app.
 */
export function RecapPage() {
  const t = useT()
  const lang = useStore(langStore)
  const [win, setWin] = useState<RecapWindow>(30)
  const { data, loading, error, retry } = useAsync(() => api.recap(win), [win, lang], cacheKeys.recap(win))
  const shown = data && data.window === win ? data : null
  const tracks = shown?.topTracks.map((x) => x.track) ?? []
  const playContext = { type: "recap" as const, name: t.recapTitle }

  return (
    <Page title={t.recapTitle}>
      <h1 className="page-title">{t.recapTitle}</h1>
      <div className="recap-toolbar">
        <Segmented<"30" | "365">
          value={String(win) as "30" | "365"}
          options={[
            { value: "30", label: t.recapLast30 },
            { value: "365", label: t.recapLast12 },
          ]}
          onChange={(v) => setWin(v === "365" ? 365 : 30)}
        />
        {shown?.partial && <span className="recap-since">{fill(t.recapSince, { date: formatDate(shown.since, lang) })}</span>}
      </div>

      {error && !shown ? (
        <LoadFailed error={error} title={t.somethingWrong} retry={retry} />
      ) : loading && !shown ? (
        <RecapSkeleton />
      ) : !shown || recapIsEmpty(shown) ? (
        <EmptyState icon={<Chart />} title={t.recapEmptyTitle} body={t.recapEmptyBody} action={{ label: t.search, run: () => navigate({ name: "search" }) }} />
      ) : (
        <>
          <div className="recap-stats">
            <Stat value={shown.minutes.toLocaleString(lang)} label={t.recapMinutes} />
            <Stat value={shown.plays.toLocaleString(lang)} label={t.recapPlays} />
            <Stat value={shown.uniqueSongs.toLocaleString(lang)} label={t.recapUniqueSongs} />
            {shown.favoriteHour != null && <Stat value={formatHour(shown.favoriteHour, lang)} label={t.recapFavoriteHour} />}
          </div>

          {shown.topArtists.length > 0 && (
            <section className="section">
              <div className="section-head">
                <h2>{t.recapTopArtists}</h2>
              </div>
              <Shelf>
                {shown.topArtists.map((a) => (
                  <ArtistCard key={a.id || a.name} artist={a} onOpen={() => openArtist(a)} />
                ))}
              </Shelf>
            </section>
          )}

          <section className="section">
            <div className="section-head">
              <h2>{t.recapTopSongs}</h2>
              <button type="button" className="btn primary" onClick={() => playTracks(tracks, 0, { context: playContext })}>
                <Play size={14} /> {t.playAll}
              </button>
            </div>
            <TrackList tracks={tracks} context={`recap:${win}`} playContext={playContext} />
          </section>
        </>
      )}

      <Summaries />
    </Page>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="recap-stat">
      <div className="recap-stat-value">{value}</div>
      <div className="recap-stat-label">{label}</div>
    </div>
  )
}

function RecapSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="recap-stats">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="recap-stat skeleton" />
        ))}
      </div>
      <section className="section">
        <ShelfSkeleton round />
      </section>
      <RowSkeleton n={6} />
    </div>
  )
}

/** "21:00" or "9 PM", as this language writes an hour. */
function formatHour(hour: number, lang: string): string {
  try {
    return new Date(2000, 0, 1, hour).toLocaleTimeString(lang, { hour: "numeric", minute: "2-digit" })
  } catch {
    return `${hour}:00`
  }
}

function formatDate(iso: string | null, lang: string): string {
  if (!iso) return ""
  try {
    return new Date(iso).toLocaleDateString(lang, { year: "numeric", month: "short", day: "numeric" })
  } catch {
    return iso.slice(0, 10)
  }
}

// ── Stored summaries ────────────────────────────────────────────────────────

function Summaries() {
  const t = useT()
  const lang = useStore(langStore)
  const { data, loading, error, retry } = useAsync(() => api.summaries(), [], cacheKeys.summaries())
  const [creating, setCreating] = useState(false)
  const [keepPrivate, setKeepPrivate] = useState(false)
  const canCreate = !!data && canCreateSummary(data.usage)

  const create = async () => {
    if (creating) return
    setCreating(true)
    try {
      await api.createSummary(!(data?.premium && keepPrivate))
      toast(t.summaryCreated, { kind: "success" })
    } catch (e) {
      toast(createError(e, t, lang), { kind: "error" })
    } finally {
      setCreating(false)
    }
  }

  return (
    <section className="section recap-summaries">
      <div className="section-head">
        <h2>{t.summariesTitle}</h2>
        {data && (
          <div className="recap-create">
            {data.premium && (
              <label className="recap-private">
                <span>{t.summaryKeepPrivate}</span>
                <Switch label={t.summaryKeepPrivate} on={keepPrivate} onChange={setKeepPrivate} />
              </label>
            )}
            <button type="button" className="btn primary" disabled={creating || !canCreate} onClick={() => void create()}>
              {creating ? <span className="spinner small" /> : <Sparkle size={14} />} {creating ? t.summaryCreating : t.summaryCreate}
            </button>
          </div>
        )}
      </div>
      <p className="recap-note">{t.summariesHint}</p>
      {data && <p className="recap-note">{data.premium ? t.summaryPublicNotePremium : t.summaryPublicNote}</p>}
      {data && !canCreate && data.usage.nextAvailableAt && <p className="recap-note">{fill(t.summaryNextAt, { date: formatDate(data.usage.nextAvailableAt, lang) })}</p>}

      {error && !data ? (
        <LoadFailed compact error={error} title={t.somethingWrong} retry={retry} />
      ) : loading && !data ? (
        <RowSkeleton n={2} />
      ) : data && data.items.length === 0 ? (
        <EmptyState compact icon={<Sparkle />} title={t.summariesEmpty} />
      ) : (
        <div className="summary-list">
          {data?.items.map((s) => (
            <SummaryRow key={s.shareId} item={s} premium={data.premium} />
          ))}
        </div>
      )}
    </section>
  )
}

function createError(e: unknown, t: Dict, lang: string): string {
  if (isOfflineError(e)) return t.offlineAction
  if (!(e instanceof ApiError)) return t.somethingWrong
  const code = e.data?.error
  if (code === "limit_reached") {
    const next = typeof e.data?.usage?.nextAvailableAt === "string" ? e.data.usage.nextAvailableAt : null
    return next ? fill(t.summaryNextAt, { date: formatDate(next, lang) }) : t.summaryLimit
  }
  if (code === "insufficient_listening" || code === "no_data") {
    const hours = Number(e.data?.required)
    return fill(t.summaryNeedListening, { hours: Number.isFinite(hours) && hours > 0 ? hours : 5 })
  }
  if (code === "rate_limited") return t.tooManyTries
  return t.somethingWrong
}

function SummaryRow({ item, premium }: { item: SummaryItem; premium: boolean }) {
  const t = useT()
  const lang = useStore(langStore)
  const [busy, setBusy] = useState(false)
  // A private one has no public page: it opens on the website's own list, where its owner sees it.
  const link = summaryLink(item.shareId, lang)
  const openUrl = item.isPublic ? link : summariesPageLink(lang)
  const range = item.seasonStart && item.seasonEnd ? fill(t.summaryRange, { start: formatDate(item.seasonStart, lang), end: formatDate(item.seasonEnd, lang) }) : formatDate(item.createdAt, lang)
  const meta = [fill(t.recapMinutesShort, { count: item.minutes }), item.topArtist, item.topTrack].filter(Boolean).join(" · ")

  const run = async (work: () => Promise<unknown>, done?: string) => {
    if (busy) return
    setBusy(true)
    try {
      await work()
      if (done) toast(done, { kind: "success" })
    } catch (e) {
      toast(e instanceof ApiError && e.data?.error === "premium_required" ? t.summaryPremiumOnly : t.somethingWrong, { kind: "error" })
    } finally {
      setBusy(false)
    }
  }

  const remove = () =>
    confirmStore.set({
      title: t.summaryDeleteTitle,
      text: t.summaryDeleteConfirm,
      action: t.delete,
      danger: true,
      onConfirm: () => run(() => api.deleteSummary(item.shareId), t.summaryDeleted),
    })

  return (
    <div className="summary-row">
      <Art className="summary-art" src={item.topTrackCover || item.topArtistImage} name={item.topArtist} />
      <div className="summary-text">
        <div className="summary-title">
          <span>{range}</span>
          <span className={`summary-badge ${item.isPublic ? "public" : ""}`}>{item.isPublic ? t.summaryPublic : t.summaryPrivate}</span>
        </div>
        <div className="summary-meta">{meta}</div>
        {item.aiSummary && <p className="summary-ai">{item.aiSummary}</p>}
      </div>
      <div className="summary-actions">
        {link && (
          <>
            <button type="button" className="btn" onClick={() => openLink(openUrl || link)}>
              <External size={14} /> {t.open}
            </button>
            <button
              type="button"
              className="btn"
              disabled={!item.isPublic}
              title={item.isPublic ? undefined : t.summaryPrivateNoLink}
              onClick={() => copyText(link).then(() => toast(t.linkCopied), () => toast(t.somethingWrong, { kind: "error" }))}
            >
              <LinkIcon size={14} /> {t.copyLink}
            </button>
          </>
        )}
        {premium && (
          <button type="button" className="btn" disabled={busy} onClick={() => void run(() => api.setSummaryPublic(item.shareId, !item.isPublic))}>
            {item.isPublic ? t.summaryMakePrivate : t.summaryMakePublic}
          </button>
        )}
        <button type="button" className="btn danger" disabled={busy} onClick={remove}>
          {t.delete}
        </button>
      </div>
    </div>
  )
}
