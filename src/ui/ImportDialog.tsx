import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react"
import { useStore } from "../lib/store"
import { fill, langStore, plural, useT } from "../lib/i18n"
import { isPlaylistLimit } from "../lib/api"
import { isPlaylistNameRejected, tidyPlaylistName } from "../lib/playlist-name"
import { navigate, openLink, toast } from "../lib/app"
import { fold } from "../lib/collection-core"
import { formatTime } from "../lib/format"
import { planStore, showPremium } from "../lib/plan"
import type { PlaylistSummary } from "../lib/types"
import { playTracks } from "../player/player"
import { closeImport, importStore, openImport } from "../lib/import/store"
import { MAX_FILE_BYTES, baseName, decodeText, parseImportFile, splitArtistTitle } from "../lib/import/parse"
import { playlistIdFromUrl } from "../lib/import/youtube"
import { LinkError, MAX_PLAYLIST, YtError } from "../lib/import/client"
import { SERVICE_NAMES, linkService, type LinkService } from "../lib/import/services"
import { addAll, createPlaylist, matchAll, matchTrack, readLink, readPlaylist, trackFor, type MatchProgress, type SaveResult } from "../lib/import/run"
import type { Candidate, MatchResult, ParsedFile, SourceList, SourceTrack } from "../lib/import/types"
import { Dialog } from "./Dialog"
import { Art, Segmented, Switch } from "./common"
import { loadMyPlaylists, myPlaylistsStore } from "./ui"
import { ChevronLeft, Close, Download, External, ListMusic, Play, Search } from "./icons"
import { AlertCircle, CheckCircle } from "./states"

/**
 * "Import playlist": songs from another service into Beatra.
 *
 *   Source → (Choose, when a file holds several playlists) → Matching → Review
 *   → (Pick an existing playlist) → Saving → Done
 *
 * A YouTube or YouTube Music link is read page by page (its songs are
 * YouTube's already). A Spotify, Deezer or Apple Music link is read by the app
 * (src-tauri/src/importlink.rs) into a list of songs, matched like a file's.
 * A file (Exportify's CSV, Spotify's data export, Apple
 * Music's XML or text, M3U, a plain list) is read here in the window, and each
 * song is looked up on YouTube Music from this device (src/lib/import), never
 * through Beatra's server. The listener checks what is uncertain, then the
 * songs go into a new private playlist, an existing one, or straight to the
 * player.
 */

type Status = "pending" | MatchResult["status"]

interface Row {
  key: number
  source: SourceTrack
  status: Status
  candidates: Candidate[]
  /** The upload that will be added; null: nothing chosen (yet). */
  pick: Candidate | null
  removed: boolean
  /** The search itself failed (no network): worth another try. */
  failed?: boolean
  searching?: boolean
}

interface Target {
  id: string
  name: string
}

type Step =
  | { kind: "source" }
  | { kind: "choose"; file: ParsedFile }
  /** `from`: a Spotify, Deezer or Apple Music link (no running count). */
  | { kind: "reading"; count: number; from?: LinkService }
  | { kind: "matching" }
  | { kind: "review" }
  | { kind: "pick" }
  | { kind: "saving"; target: Target; done: number; total: number }
  | { kind: "done"; target: Target; result: SaveResult; skipped: number }

type Filter = "all" | "review" | "found" | "missing"

/** Rows drawn at once in the review list; more on request. */
const PAGE = 150

const thumbOf = (c: Candidate) => c.thumbnail ?? `https://i.ytimg.com/vi/${c.videoId}/hqdefault.jpg`
const count = (n: number) => n.toLocaleString(langStore.get())

function applyResult(row: Row, result: MatchResult | null, failed: boolean): Row {
  if (failed || !result) return { ...row, status: "notfound", candidates: [], pick: null, failed: true, searching: false }
  return { ...row, status: result.status, candidates: result.candidates, pick: result.status === "matched" ? result.candidates[0] : null, failed: false, searching: false }
}

export function ImportDialog() {
  const t = useT()
  const request = useStore(importStore)
  const plan = useStore(planStore)
  const playlists = useStore(myPlaylistsStore)

  const [step, setStep] = useState<Step>({ kind: "source" })
  const [error, setError] = useState<string | null>(null)
  const [link, setLink] = useState("")
  const [dragOver, setDragOver] = useState(false)
  const [rows, setRows] = useState<Row[]>([])
  const [origin, setOrigin] = useState<"youtube" | "file">("file")
  const [name, setName] = useState("")
  const [isPublic, setPublic] = useState(false)
  /** `capped`: the link showed only this many songs (Spotify's embed, a long Apple Music playlist). */
  const [notes, setNotes] = useState<{ unavailable: number; truncated: boolean; capped?: { count: number; service: LinkService } }>({ unavailable: 0, truncated: false })
  /** null: chosen for the listener (the songs to check first, when there are any). */
  const [filter, setFilter] = useState<Filter | null>(null)
  const [shown, setShown] = useState(PAGE)
  const [busy, setBusy] = useState(false)
  const [limitHit, setLimitHit] = useState(false)
  const [fileName, setFileName] = useState("")

  /** The work under way (reading, matching, saving): stopped when the dialog closes. */
  const work = useRef<AbortController | null>(null)
  /** "Review now" stopped the matching: what was not looked up yet is shown as not found. */
  const reviewEarly = useRef(false)
  /** Puts the matching's results that are still waiting into the rows at once (see runMatching). */
  const flushMatches = useRef<() => void>(() => {})
  const stepBox = useRef<HTMLDivElement>(null)

  const stop = () => {
    work.current?.abort()
    work.current = null
  }
  const begin = () => {
    stop()
    const ctl = new AbortController()
    work.current = ctl
    return ctl
  }

  // A fresh start each time it opens; a link it was opened with is read at once.
  useEffect(() => {
    if (!request) return
    stop()
    setStep({ kind: "source" })
    setError(null)
    setRows([])
    setName("")
    setPublic(false)
    setLimitHit(false)
    setFileName("")
    setLink(request.url ?? "")
    if (request.url) void startLink(request.url)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.seq])

  // Each step announces itself: the focus moves to it (the heading is read out).
  useEffect(() => {
    if (step.kind !== "source") stepBox.current?.focus({ preventScroll: true })
  }, [step.kind])

  const close = () => {
    const saving = step.kind === "saving"
    stop()
    closeImport()
    if (saving) toast(t.importStoppedByYou)
  }

  // ── Sources ──

  async function startLink(text: string) {
    const id = playlistIdFromUrl(text)
    if (!id) {
      const service = linkService(text)
      if (service) return startServiceLink(text, service)
      // A link from another app (Tidal, Amazon Music, …): say what to do instead.
      return setError(/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}\//i.test(text.trim()) && !/youtu\.?be/i.test(text) ? t.importServiceLink : t.importLinkInvalid)
    }
    setError(null)
    const ctl = begin()
    setStep({ kind: "reading", count: 0 })
    try {
      const list = await readPlaylist(id, { signal: ctl.signal, onProgress: (n) => !ctl.signal.aborted && setStep((s) => (s.kind === "reading" ? { kind: "reading", count: n } : s)) })
      if (ctl.signal.aborted) return
      if (!list.items.length) {
        setStep({ kind: "source" })
        return setError(t.importNoSongs)
      }
      setOrigin("youtube")
      setRows(list.items.map((c, i) => ({ key: i, source: { title: c.title, artist: c.artist, duration: c.duration, videoId: c.videoId, artwork: c.thumbnail }, status: "matched", candidates: [c], pick: c, removed: false })))
      setName(tidyPlaylistName(list.title) || t.importDefaultName)
      setNotes({ unavailable: list.unavailable, truncated: list.truncated })
      setFilter(null)
      setShown(PAGE)
      setStep({ kind: "review" })
    } catch (e) {
      if (ctl.signal.aborted) return
      setStep({ kind: "source" })
      const code = e instanceof YtError ? e.code : "network"
      setError(code === "private" ? t.importPrivate : code === "not_found" ? t.importNotFound : code === "busy" ? t.importBusy : t.importNetwork)
    }
  }

  async function startServiceLink(text: string, service: LinkService) {
    setError(null)
    const ctl = begin()
    setStep({ kind: "reading", count: 0, from: service })
    try {
      const list = await readLink(text)
      if (ctl.signal.aborted) return
      if (!list.tracks.length) {
        setStep({ kind: "source" })
        return setError(t.importNoSongs)
      }
      setFileName("")
      startList(list, "", list.capped ? { count: list.capped, service: list.service } : undefined)
    } catch (e) {
      if (ctl.signal.aborted) return
      setStep({ kind: "source" })
      const code = e instanceof LinkError ? e.code : "network"
      const name = SERVICE_NAMES[service]
      setError(code === "invalid" ? t.importLinkInvalid : code === "not_found" ? t.importLinkNotFound : code === "busy" ? fill(t.importServiceBusy, { service: name }) : fill(t.importServiceNetwork, { service: name }))
    }
  }

  async function startFile(file: File) {
    setError(null)
    if (file.size > MAX_FILE_BYTES) return setError(t.importTooBig)
    let parsed: ParsedFile | null
    try {
      parsed = parseImportFile(decodeText(new Uint8Array(await file.arrayBuffer())), file.name)
    } catch {
      return setError(t.importReadFailed)
    }
    if (!parsed) return setError(t.importUnreadable)
    setFileName(baseName(file.name))
    if (parsed.lists.length === 1) startList(parsed.lists[0], baseName(file.name))
    else setStep({ kind: "choose", file: parsed })
  }

  function chooseFile() {
    // Made when needed rather than kept in the dialog: a hidden field would sit in the Tab order.
    const input = document.createElement("input")
    input.type = "file"
    input.accept = ".csv,.json,.xml,.txt,.m3u,.m3u8,.tsv,text/plain,text/csv,application/json,application/xml,audio/x-mpegurl"
    input.style.display = "none"
    input.addEventListener("change", () => {
      const file = input.files?.[0]
      input.remove()
      if (file) void startFile(file)
    })
    document.body.appendChild(input)
    input.click()
  }

  function listName(list: SourceList, fallback = fileName) {
    return tidyPlaylistName(list.name) || (list.liked ? t.likedSongs : tidyPlaylistName(fallback)) || t.importDefaultName
  }

  function startList(list: SourceList, fallback = fileName, capped?: { count: number; service: LinkService }) {
    const fresh: Row[] = list.tracks.map((s, i) => ({ key: i, source: s, status: "pending", candidates: [], pick: null, removed: false }))
    setOrigin("file")
    setRows(fresh)
    setName(listName(list, fallback))
    setNotes({ unavailable: 0, truncated: list.dropped > 0, capped })
    void runMatching(fresh)
  }

  async function runMatching(list: Row[]) {
    const ctl = begin()
    reviewEarly.current = false
    setStep({ kind: "matching" })
    // Results are gathered and put into the rows together, at most ten times
    // a second: one update per song copied the whole list each time (slow
    // for a thousand songs) and drew the dialog again for every one.
    let waiting: MatchProgress[] = []
    let timer = 0
    const flush = () => {
      window.clearTimeout(timer)
      timer = 0
      const done = waiting
      waiting = []
      // Stopped (closed, cancelled, or another list started): dropped. "Review now" keeps them.
      if (!done.length || (ctl.signal.aborted && !reviewEarly.current)) return
      const byIndex = new Map(done.map((p) => [p.index, p]))
      setRows((rs) =>
        rs.map((r, i) => {
          const p = byIndex.get(i)
          return p ? applyResult(r, p.result, p.failed) : r
        }),
      )
    }
    flushMatches.current = flush
    const { failed } = await matchAll(
      list.map((r) => r.source),
      (progress) => {
        waiting.push(progress)
        if (!timer) timer = window.setTimeout(flush, 100)
      },
      ctl.signal,
    )
    flush()
    if (ctl.signal.aborted && !reviewEarly.current) return
    if (!ctl.signal.aborted && failed === list.length) {
      setStep({ kind: "source" })
      return setError(t.importNetwork)
    }
    toReview()
  }

  function toReview() {
    // "Review now": what was found before it was pressed goes in first.
    flushMatches.current()
    setRows((rs) => rs.map((r) => (r.status === "pending" ? { ...r, status: "notfound" as const, failed: true } : r)))
    setFilter(null)
    setShown(PAGE)
    setStep({ kind: "review" })
  }

  // ── Review ──

  const update = (key: number, change: (r: Row) => Row) => setRows((rs) => rs.map((r) => (r.key === key ? change(r) : r)))

  async function retry(key: number, text: string) {
    const row = rows.find((r) => r.key === key)
    if (!row) return
    const { artist, title } = splitArtistTitle(text)
    if (!title) return
    const source: SourceTrack = { ...row.source, title, artist, videoId: undefined }
    update(key, (r) => ({ ...r, searching: true }))
    try {
      const result = await matchTrack(source)
      update(key, (r) => applyResult({ ...r, source }, result, false))
    } catch {
      update(key, (r) => ({ ...r, searching: false, failed: true }))
    }
  }

  const counts = useMemo(() => {
    let found = 0
    let check = 0
    let missing = 0
    let done = 0
    for (const r of rows) {
      if (r.status !== "pending") done++
      if (r.removed) continue
      if (r.status === "matched" || (r.pick && r.status === "uncertain")) found++
      else if (r.status === "uncertain") check++
      else if (r.status === "notfound") missing++
    }
    return { found, check, missing, done }
  }, [rows])

  const chosen = rows.filter((r) => !r.removed && r.pick)
  const perPlaylist = plan.limits.tracksPerPlaylist
  const atPlaylistLimit = limitHit || (plan.limits.playlistLimit != null && playlists != null && playlists.length >= plan.limits.playlistLimit)
  const premium = showPremium(plan)

  const view: Filter = filter ?? (counts.check ? "review" : "all")
  const visible = rows.filter((r) =>
    view === "all"
      ? true
      : view === "found"
        ? !r.removed && !!r.pick
        : view === "review"
          ? !r.removed && !r.pick && r.status === "uncertain"
          : !r.removed && !r.pick && r.status === "notfound",
  )

  const tracksToAdd = () => chosen.map((r) => trackFor(r.source, r.pick!, origin === "youtube"))
  const finalName = () => name.trim().slice(0, 100) || t.importDefaultName

  function playNow() {
    const tracks = tracksToAdd()
    if (!tracks.length) return
    playTracks(tracks, 0, { context: { type: "playlist", name: finalName() } })
    close()
  }

  async function createAndSave() {
    if (busy || !chosen.length) return
    setBusy(true)
    try {
      const created = await createPlaylist(finalName(), isPublic)
      void save({ id: created.id, name: created.name || finalName() }, 0)
    } catch (e) {
      if (isPlaylistLimit(e)) setLimitHit(true)
      else toast(isPlaylistNameRejected(e) ? t.playlistNameRejected : t.somethingWrong, { kind: "error" })
    } finally {
      setBusy(false)
    }
  }

  async function save(target: Target, alreadyIn: number) {
    const tracks = tracksToAdd()
    // The plan's songs-per-playlist limit (the server says so too; nobody meets a wall mid-way).
    const room = perPlaylist == null ? tracks.length : Math.max(0, perPlaylist - alreadyIn)
    const list = tracks.slice(0, room)
    const ctl = begin()
    setStep({ kind: "saving", target, done: 0, total: list.length })
    const result = await addAll(target.id, list, (done) => !ctl.signal.aborted && setStep((s) => (s.kind === "saving" ? { ...s, done } : s)), ctl.signal)
    void loadMyPlaylists()
    if (list.length < tracks.length && !result.stopped) result.stopped = "limit"
    if (work.current === ctl) work.current = null
    // Closed while saving: the toast from close() said so.
    if (!importStore.get()) return
    setStep({ kind: "done", target, result, skipped: tracks.length - list.length })
  }

  // ── Steps ──

  let body: ReactNode
  if (step.kind === "source") {
    body = (
      <div className="imp-source">
        <p className="dialog-text">{t.importIntro}</p>
        {error && (
          <p className="imp-error" role="alert">
            <AlertCircle size={16} /> <span>{error}</span>
          </p>
        )}
        <form
          className="imp-link"
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            void startLink(link)
          }}
        >
          <label className="field">
            <span>{t.importLinkLabel}</span>
            <input value={link} maxLength={1000} spellCheck={false} autoComplete="off" placeholder={t.importLinkPlaceholder} onChange={(e) => setLink(e.target.value)} />
          </label>
          <button type="submit" className="btn primary" disabled={!link.trim()}>
            {t.importContinue}
          </button>
        </form>
        <div className="imp-or" aria-hidden="true">
          <span>{t.importOr}</span>
        </div>
        <div
          className={`imp-drop ${dragOver ? "over" : ""}`}
          onDragOver={(e) => {
            if (![...e.dataTransfer.types].includes("Files")) return
            e.preventDefault()
            e.dataTransfer.dropEffect = "copy"
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragOver(false)
            const file = e.dataTransfer.files?.[0]
            if (file) void startFile(file)
          }}
        >
          <Download size={22} />
          <div className="imp-drop-text">
            <b>{t.importDropHint}</b>
            <span>{t.importFormats}</span>
          </div>
          <button type="button" className="btn" onClick={chooseFile}>
            {t.importChooseFile}
          </button>
        </div>
        <Help />
      </div>
    )
  } else if (step.kind === "choose") {
    body = (
      <StepBox ref={stepBox} title={t.importChooseList} onBack={() => setStep({ kind: "source" })}>
        <ul className="imp-lists">
          {step.file.lists.map((l, i) => (
            <li key={i}>
              <button type="button" className="imp-list-item" onClick={() => startList(l)}>
                <ListMusic size={18} />
                <span className="grow ellipsis">{listName(l)}</span>
                <span className="imp-sub">{plural(t.songCount, l.tracks.length)}</span>
              </button>
            </li>
          ))}
        </ul>
      </StepBox>
    )
  } else if (step.kind === "reading") {
    body = (
      <StepBox ref={stepBox} title={t.importReadingTitle}>
        <div className="imp-wait" role="status">
          <span className="spinner" />
          <span>{step.from ? fill(t.importReadingFrom, { service: SERVICE_NAMES[step.from] }) : fill(t.importReading, { songs: plural(t.songCount, step.count) })}</span>
        </div>
        <div className="dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              stop()
              setStep({ kind: "source" })
            }}
          >
            {t.cancel}
          </button>
        </div>
      </StepBox>
    )
  } else if (step.kind === "matching") {
    const total = rows.length
    const recent = rows.filter((r) => r.status !== "pending").slice(-4).reverse()
    body = (
      <StepBox ref={stepBox} title={t.importMatching}>
        <p className="dialog-text">{t.importMatchingHint}</p>
        <Progress done={counts.done} total={total} label={fill(t.importProgress, { done: count(counts.done), total: count(total) })} />
        <div className="imp-tally" aria-live="polite">
          <span className="st-found">
            <CheckCircle size={15} /> {t.importFilterFound} <b>{count(counts.found)}</b>
          </span>
          <span className="st-check">
            <AlertCircle size={15} /> {t.importFilterReview} <b>{count(counts.check)}</b>
          </span>
          <span className="st-missing">
            <Close size={14} /> {t.importFilterMissing} <b>{count(counts.missing)}</b>
          </span>
        </div>
        <ul className="imp-recent" aria-hidden="true">
          {recent.map((r) => (
            <li key={r.key} className={`st-${r.status}`}>
              <span className="ellipsis">
                {r.source.artist ? `${r.source.artist} – ` : ""}
                {r.source.title}
              </span>
            </li>
          ))}
        </ul>
        <div className="dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              stop()
              setStep({ kind: "source" })
            }}
          >
            {t.cancel}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!counts.done}
            onClick={() => {
              reviewEarly.current = true
              stop()
              toReview()
            }}
          >
            {t.importReviewNow}
          </button>
        </div>
      </StepBox>
    )
  } else if (step.kind === "review") {
    const toCheck = rows.filter((r) => !r.removed && !r.pick && r.status === "uncertain")
    const over = perPlaylist != null && chosen.length > perPlaylist
    body = (
      <StepBox ref={stepBox} title={t.importReviewTitle} onBack={() => setStep({ kind: "source" })}>
        <div className="imp-name">
          <label className="field grow">
            <span>{t.playlistName}</span>
            <input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="imp-public">
            <span>{t.publicPlaylist}</span>
            <Switch label={t.publicPlaylist} on={isPublic} onChange={setPublic} />
          </div>
        </div>
        {origin === "file" && (
          <div className="imp-filter">
            <Segmented<Filter>
              value={view}
              onChange={(f) => {
                setFilter(f)
                setShown(PAGE)
              }}
              options={[
                { value: "all", label: `${t.importFilterAll} ${count(rows.length)}` },
                { value: "found", label: `${t.importFilterFound} ${count(counts.found)}` },
                { value: "review", label: `${t.importFilterReview} ${count(counts.check)}` },
                { value: "missing", label: `${t.importFilterMissing} ${count(counts.missing)}` },
              ]}
            />
            {view === "review" && toCheck.length > 0 && (
              <button type="button" className="link-btn" onClick={() => setRows((rs) => rs.map((r) => (!r.removed && !r.pick && r.status === "uncertain" && r.candidates[0] ? { ...r, pick: r.candidates[0] } : r)))}>
                {t.importAcceptAll}
              </button>
            )}
          </div>
        )}
        {(notes.truncated || notes.unavailable > 0) && (
          <p className="imp-note">
            {notes.truncated && fill(t.importTruncated, { count: count(MAX_PLAYLIST) })} {notes.unavailable > 0 && fill(t.importUnavailable, { count: count(notes.unavailable) })}
          </p>
        )}
        {notes.capped && (
          <p className="imp-note">
            {fill(notes.capped.service === "spotify" ? t.importLinkCappedSpotify : t.importLinkCapped, { count: count(notes.capped.count) })}{" "}
            {notes.capped.service === "spotify" && (
              <button type="button" className="link-btn" onClick={() => openLink("https://exportify.net")}>
                {t.importOpenExportify} <External size={12} />
              </button>
            )}
          </p>
        )}
        {visible.length ? (
          <ol className="imp-rows">
            {visible.slice(0, shown).map((r) => (
              <ImportRow
                key={r.key}
                row={r}
                index={r.key}
                youtube={origin === "youtube"}
                onPick={(c) => update(r.key, (x) => ({ ...x, pick: c, removed: false }))}
                onRemove={() => update(r.key, (x) => ({ ...x, removed: true }))}
                onRestore={() => update(r.key, (x) => ({ ...x, removed: false }))}
                onRetry={(text) => void retry(r.key, text)}
              />
            ))}
          </ol>
        ) : (
          <p className="imp-empty">{t.importNothingHere}</p>
        )}
        {visible.length > shown && (
          <button type="button" className="btn imp-more" onClick={() => setShown((n) => n + PAGE)}>
            {t.importShowMore}
          </button>
        )}
        {over && <LimitNote text={fill(t.importPerPlaylistLimit, { count: count(perPlaylist!) })} premium={premium} />}
        {atPlaylistLimit && <LimitNote text={t.playlistLimitReached} premium={premium} />}
        <div className="imp-footer">
          <span className="imp-ready">{chosen.length ? fill(t.importReady, { songs: plural(t.songCount, chosen.length) }) : t.importNoneToAdd}</span>
          <div className="dialog-actions">
            <button type="button" className="btn" disabled={!chosen.length} onClick={playNow}>
              <Play size={12} /> {t.importPlayNow}
            </button>
            <button
              type="button"
              className="btn"
              disabled={!chosen.length}
              onClick={() => {
                if (!playlists) void loadMyPlaylists()
                setStep({ kind: "pick" })
              }}
            >
              {t.importAddExisting}
            </button>
            <button type="button" className="btn primary" disabled={!chosen.length || atPlaylistLimit || busy} onClick={() => void createAndSave()}>
              {busy ? <span className="spinner small" /> : t.importCreate}
            </button>
          </div>
        </div>
      </StepBox>
    )
  } else if (step.kind === "pick") {
    body = (
      <StepBox ref={stepBox} title={t.importPickTitle} onBack={() => setStep({ kind: "review" })}>
        <PickPlaylist playlists={playlists} onPick={(p) => void save({ id: p.id, name: p.name }, p.trackCount)} />
      </StepBox>
    )
  } else if (step.kind === "saving") {
    body = (
      <StepBox ref={stepBox} title={fill(t.importSaving, { name: step.target.name })}>
        <Progress done={step.done} total={step.total} label={fill(t.importProgress, { done: count(step.done), total: count(step.total) })} />
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={stop}>
            {t.importStop}
          </button>
        </div>
      </StepBox>
    )
  } else {
    const { result, target } = step
    const whole = !result.stopped && !result.failed
    body = (
      <StepBox ref={stepBox} title={whole ? t.importDoneTitle : t.importStoppedTitle}>
        <div className={`imp-done ${whole ? "ok" : "partial"}`}>
          {whole ? <CheckCircle size={40} /> : <AlertCircle size={40} />}
          <p className="imp-done-main">{fill(t.importAdded, { songs: plural(t.songCount, result.added), name: target.name })}</p>
          {result.already > 0 && <p>{fill(t.importAlready, { count: count(result.already) })}</p>}
          {result.failed > 0 && <p>{fill(t.importFailed, { count: count(result.failed) })}</p>}
          {result.stopped === "user" && <p>{t.importStoppedByYou}</p>}
          {result.stopped === "error" && <p>{t.importStoppedError}</p>}
          {result.stopped === "limit" && <LimitNote text={t.importStoppedLimit} premium={premium} />}
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={close}>
            {t.close}
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              close()
              navigate({ name: "playlist", id: target.id })
            }}
          >
            {t.importOpenPlaylist}
          </button>
        </div>
      </StepBox>
    )
  }

  return (
    <Dialog open={!!request} title={t.importPlaylist} onClose={close} className="import-sheet">
      {body}
    </Dialog>
  )
}

// ── Pieces ───────────────────────────────────────────────────────────────────

/** A step's heading (focused when the step opens, so it is read out) and an optional way back. */
const StepBox = function StepBox({ ref, title, onBack, children }: { ref: React.Ref<HTMLDivElement>; title: string; onBack?: () => void; children: ReactNode }) {
  const t = useT()
  return (
    <div className="imp-step">
      <div className="imp-step-head">
        {onBack && (
          <button type="button" className="icon-btn imp-back" aria-label={t.back} title={t.back} onClick={onBack}>
            <ChevronLeft size={16} />
          </button>
        )}
        <h3 ref={ref} tabIndex={-1}>
          {title}
        </h3>
      </div>
      {children}
    </div>
  )
}

function Progress({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0
  return (
    <div className="imp-progress-wrap">
      <div className="imp-progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-valuetext={label}>
        {/* Slid in, not resized (app.css): the sheet is not laid out again at each song. */}
        <span style={{ "--rest": `${100 - pct}%` } as React.CSSProperties} />
      </div>
      <span className="imp-progress-text">{label}</span>
    </div>
  )
}

function LimitNote({ text, premium }: { text: string; premium: boolean }) {
  const t = useT()
  return (
    <p className="imp-note warn">
      <AlertCircle size={15} /> <span className="grow">{text}</span>
      {premium && (
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            closeImport()
            navigate({ name: "premium" })
          }}
        >
          {t.getPremium}
        </button>
      )}
    </p>
  )
}

/** One song of the review: what the source listed, what was found, and what to do about it. */
function ImportRow({ row, index, youtube, onPick, onRemove, onRestore, onRetry }: { row: Row; index: number; youtube: boolean; onPick: (c: Candidate) => void; onRemove: () => void; onRestore: () => void; onRetry: (text: string) => void }) {
  const t = useT()
  const [open, setOpen] = useState(row.status === "uncertain" && !row.pick)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(() => [row.source.artist, row.source.title].filter(Boolean).join(" - "))
  const state = row.removed ? "removed" : row.pick ? "found" : row.status === "uncertain" ? "check" : "missing"
  const label = { found: t.importFilterFound, check: t.importFilterReview, missing: t.importFilterMissing, removed: t.importStatusRemoved }[state]
  // A new result arrived (a retry): show what it offers.
  useEffect(() => {
    if (row.status === "uncertain" && !row.pick) setOpen(true)
    if (row.status !== "notfound") setEditing(false)
  }, [row.status, row.pick])

  const src = row.source
  return (
    <li className={`imp-row st-${state}`}>
      <div className="imp-line">
        <span className="imp-num">{index + 1}</span>
        {!youtube && (
          <div className="imp-src">
            <div className="imp-title ellipsis" title={src.title}>
              {src.title}
            </div>
            <div className="imp-sub ellipsis">
              {src.artist}
              {src.duration ? ` · ${formatTime(src.duration)}` : ""}
            </div>
          </div>
        )}
        <div className="imp-match">
          {row.searching ? (
            <span className="spinner small" />
          ) : row.pick ? (
            <>
              <Art className="imp-art" src={thumbOf(row.pick)} />
              <div className="imp-pick">
                <div className="imp-title ellipsis" title={row.pick.title}>
                  {row.pick.title}
                </div>
                <div className="imp-sub ellipsis">
                  {row.pick.artist}
                  {row.pick.duration ? ` · ${formatTime(row.pick.duration)}` : ""}
                </div>
              </div>
            </>
          ) : (
            <span className="imp-none">{row.failed ? t.importSearchFailed : row.status === "uncertain" ? t.importChooseMatch : t.importNoMatch}</span>
          )}
        </div>
        {!youtube && <span className={`imp-badge st-${state}`}>{label}</span>}
        <div className="imp-actions">
          {row.removed ? (
            <button type="button" className="link-btn" onClick={onRestore}>
              {t.undo}
            </button>
          ) : (
            <>
              {row.candidates.length > (row.pick ? 1 : 0) && (
                <button type="button" className="link-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
                  {t.importChange}
                </button>
              )}
              {!row.pick && !row.candidates.length && !youtube && (
                <button type="button" className="link-btn" aria-expanded={editing} onClick={() => setEditing((e) => !e)}>
                  {t.importEditSearch}
                </button>
              )}
              <button type="button" className="icon-btn imp-remove" aria-label={t.importRemove} title={t.importRemove} onClick={onRemove}>
                <Close size={14} />
              </button>
            </>
          )}
        </div>
      </div>
      {open && !row.removed && row.candidates.length > 0 && (
        <div className="imp-choices" role="radiogroup" aria-label={t.importChooseMatch}>
          {row.candidates.slice(0, 3).map((c) => (
            <button
              type="button"
              key={c.videoId}
              role="radio"
              aria-checked={row.pick?.videoId === c.videoId}
              className={`imp-choice ${row.pick?.videoId === c.videoId ? "on" : ""}`}
              onClick={() => {
                onPick(c)
                setOpen(false)
              }}
            >
              <Art className="imp-art" src={thumbOf(c)} />
              <span className="imp-pick">
                <span className="imp-title ellipsis">{c.title}</span>
                <span className="imp-sub ellipsis">
                  {c.artist}
                  {c.duration ? ` · ${formatTime(c.duration)}` : ""}
                </span>
              </span>
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={false}
            className="imp-choice none"
            onClick={() => {
              onRemove()
              setOpen(false)
            }}
          >
            {t.importNoneOfThese}
          </button>
        </div>
      )}
      {(editing || (row.status === "uncertain" && open)) && !row.removed && !youtube && (
        <form
          className="imp-retry"
          onSubmit={(e) => {
            e.preventDefault()
            if (text.trim()) onRetry(text.trim())
          }}
        >
          <input value={text} maxLength={200} spellCheck={false} aria-label={t.importEditSearch} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="btn" disabled={!text.trim() || row.searching}>
            <Search size={13} /> {t.importSearchAgain}
          </button>
        </form>
      )}
    </li>
  )
}

function PickPlaylist({ playlists, onPick }: { playlists: PlaylistSummary[] | null; onPick: (p: PlaylistSummary) => void }) {
  const t = useT()
  const [q, setQ] = useState("")
  const words = fold(q)
  const list = playlists?.filter((p) => !words || fold(p.name).includes(words)) ?? []
  if (playlists == null) {
    return (
      <div className="imp-wait" role="status">
        <span className="spinner" /> <span>{t.loading}</span>
      </div>
    )
  }
  if (!playlists.length) return <p className="imp-empty">{t.importNoPlaylists}</p>
  return (
    <>
      {playlists.length > 6 && (
        <label className="imp-find">
          <Search size={13} />
          <input value={q} maxLength={100} spellCheck={false} placeholder={t.findPlaylist} aria-label={t.findPlaylist} onChange={(e) => setQ(e.target.value)} />
        </label>
      )}
      <ul className="imp-lists">
        {list.map((p) => (
          <li key={p.id}>
            <button type="button" className="imp-list-item" onClick={() => onPick(p)}>
              <Art className="imp-art" src={p.image} />
              <span className="grow ellipsis">{p.name}</span>
              <span className="imp-sub">{plural(t.songCount, p.trackCount)}</span>
            </button>
          </li>
        ))}
      </ul>
      {!list.length && <p className="imp-empty">{t.noPlaylistsFound}</p>}
    </>
  )
}

/** Where each service's export comes from; links open in the browser. */
function Help() {
  const t = useT()
  const item = (title: string, text: string, links?: { label: string; url: string }[]) => (
    <details className="imp-help-item">
      <summary>{title}</summary>
      <p>{text}</p>
      {links && (
        <p className="imp-help-links">
          {links.map((l) => (
            <button key={l.url} type="button" className="link-btn" onClick={() => openLink(l.url)}>
              {l.label} <External size={12} />
            </button>
          ))}
        </p>
      )}
    </details>
  )
  return (
    <section className="imp-help" aria-label={t.importHelpTitle}>
      <h3>{t.importHelpTitle}</h3>
      {item(t.importHelpSpotifyTitle, t.importHelpSpotify, [
        { label: t.importOpenExportify, url: "https://exportify.net" },
        { label: t.importOpenSpotifyData, url: "https://www.spotify.com/account/privacy/" },
      ])}
      {item(t.importHelpAppleTitle, t.importHelpApple)}
      {item(t.importHelpDeezerTitle, t.importHelpDeezer)}
      {item(t.importHelpYouTubeTitle, t.importHelpYouTube)}
      {item(t.importHelpOtherTitle, t.importHelpOther)}
    </section>
  )
}

/** Settings → Account: a row that opens the import (self-contained; see the report for where it goes). */
export function ImportSetting() {
  const t = useT()
  return (
    <div className="setting">
      <div className="s-text">
        <div>{t.importFromApps}</div>
        <div className="s-hint">{t.importIntro}</div>
      </div>
      <button type="button" className="btn" onClick={() => openImport()}>
        {t.importPlaylist}
      </button>
    </div>
  )
}
