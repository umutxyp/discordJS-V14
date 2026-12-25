import { useEffect, useRef, useState, type ReactNode } from "react"
import { createStore, useStore } from "../lib/store"
import { fill, plural, useT } from "../lib/i18n"
import { api, failText, isPlaylistLimit } from "../lib/api"
import { isPlaylistNameRejected } from "../lib/playlist-name"
import { navigate, toast } from "../lib/app"
import { showPremium } from "../lib/plan"
import type { PlaylistSummary, Track } from "../lib/types"
import { loadMyPlaylists } from "./ui"
import { Switch, useEaseHeight, usePresence } from "./common"

/**
 * A centred sheet over a dimmed window. Escape or a click outside closes it.
 * `className` is added to the sheet, for a sheet with a layout of its own.
 */
/** The sheets open now, the last one on top. */
const openDialogs: object[] = []

export function Dialog({ open, title, onClose, children, className }: { open: boolean; title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const { mounted, shown } = usePresence(open, 220)
  const box = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  // The latest onClose, without re-running the effect below (it changes on
  // every render of the caller, and re-running would move the focus).
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    const me = {}
    openDialogs.push(me)
    const top = () => openDialogs[openDialogs.length - 1] === me
    // What Tab can reach inside: no disabled or hidden fields (focus would leave the sheet).
    const reachable = () =>
      [...(box.current?.querySelectorAll<HTMLElement>("input, textarea, select, button, a[href], [tabindex]:not([tabindex='-1'])") ?? [])].filter(
        (el) => !(el as HTMLInputElement).disabled && el.getClientRects().length > 0 && !el.closest("[inert]"),
      )
    const onKey = (e: KeyboardEvent) => {
      // Only the sheet on top answers, and its Escape closes nothing under it
      // (Now Playing, another sheet). Caught before the page's own listeners.
      if (!top()) return
      if (e.key === "Escape") {
        // A menu (or a drop-down list) opened from inside the sheet closes first, on its own.
        if (document.querySelector(".menu:not([inert])")) return
        e.preventDefault()
        e.stopPropagation()
        closeRef.current()
        return
      }
      // Keep Tab inside the dialog.
      if (e.key === "Tab" && box.current) {
        const items = reachable()
        if (!items.length) return
        const first = items[0]
        const last = items[items.length - 1]
        const inside = box.current.contains(document.activeElement)
        if (!inside) {
          e.preventDefault()
          ;(e.shiftKey ? last : first).focus()
        } else if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener("keydown", onKey, true)
    return () => {
      window.removeEventListener("keydown", onKey, true)
      openDialogs.splice(openDialogs.indexOf(me), 1)
      // Give the focus back to what had it.
      before?.focus?.()
    }
  }, [open])
  // Focus the first field (or the main button) once the sheet is in the page:
  // on the render that sets `open`, it is not mounted yet.
  useEffect(() => {
    if (open && mounted) box.current?.querySelector<HTMLElement>("input, textarea, button.primary")?.focus()
  }, [open, mounted])
  useEaseHeight(box, content, mounted)
  if (!mounted) return null
  return (
    <div className={`dialog-backdrop ${shown ? "open" : ""}`} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className={className ? `dialog ${className}` : "dialog"} role="dialog" aria-modal="true" aria-label={title}>
        <div ref={content} className="dialog-content">
          <h2>{title}</h2>
          {children}
        </div>
      </div>
    </div>
  )
}

// ── Create / edit a playlist ────────────────────────────────────────────────

interface PlaylistDialogState {
  mode: "create" | "edit"
  id?: string
  name: string
  description: string
  isPublic: boolean
  /** Added right after creating (from "Add to playlist" for one song or several). */
  addTracks?: Track[]
}

export const playlistDialogStore = createStore<PlaylistDialogState | null>(null)

export function openCreatePlaylist(add?: Track | Track[]) {
  const addTracks = add ? (Array.isArray(add) ? add : [add]) : undefined
  playlistDialogStore.set({ mode: "create", name: "", description: "", isPublic: false, addTracks: addTracks?.length ? addTracks : undefined })
}

export function openEditPlaylist(p: { id: string; name: string; description: string; isPublic: boolean }) {
  playlistDialogStore.set({ mode: "edit", id: p.id, name: p.name, description: p.description, isPublic: p.isPublic })
}

export function PlaylistDialog() {
  const t = useT()
  const state = useStore(playlistDialogStore)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [isPublic, setPublic] = useState(false)
  const [busy, setBusy] = useState(false)
  const last = useRef(state)
  if (state) last.current = state
  const view = state ?? last.current

  useEffect(() => {
    if (!state) return
    setName(state.name)
    setDescription(state.description)
    setPublic(state.isPublic)
    setBusy(false)
  }, [state])

  const close = () => playlistDialogStore.set(null)
  const valid = name.trim().length > 0 && name.trim().length <= 100

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!state || !valid || busy) return
    setBusy(true)
    try {
      if (state.mode === "create") {
        const created: PlaylistSummary = await api.createPlaylist(name, isPublic, description)
        // One at a time, in order: the server takes one song per request.
        let added = 0
        let failed = 0
        let why = ""
        for (const track of state.addTracks ?? []) {
          try {
            await api.addToPlaylist(created.id, track)
            added++
          } catch (e: any) {
            // Already in it (the same song chosen twice): nothing went wrong.
            if (e?.status === 409) continue
            failed++
            // At the plan's limit, or offline, the rest cannot be added either: said instead of how many.
            why = isPlaylistLimit(e) ? t.playlistLimitReached : failText(e, "")
            if (why) break
          }
        }
        toast(
          !added
            ? t.playlistCreated
            : added === 1
              ? fill(t.addedToPlaylist, { name: created.name })
              : fill(t.addedSongsToPlaylist, { songs: plural(t.songCount, added), name: created.name }),
        )
        if (failed) toast(why || fill(t.importFailed, { count: failed }), { kind: "error" })
        close()
        void loadMyPlaylists()
        if (!state.addTracks) navigate({ name: "playlist", id: created.id })
      } else if (state.id) {
        await api.updatePlaylist(state.id, { name, description, isPublic })
        toast(t.playlistSaved)
        close()
        void loadMyPlaylists()
      }
    } catch (err) {
      setBusy(false)
      if (isPlaylistLimit(err)) {
        close()
        toast(t.playlistLimitReached)
        if (showPremium()) navigate({ name: "premium" })
      } else {
        toast(isPlaylistNameRejected(err) ? t.playlistNameRejected : failText(err, t.somethingWrong), { kind: "error" })
      }
    }
  }

  return (
    <Dialog open={!!state} title={view?.mode === "edit" ? t.editPlaylist : t.newPlaylist} onClose={close}>
      <form className="dialog-form" onSubmit={submit}>
        <label className="field">
          <span>{t.playlistName}</span>
          <input value={name} maxLength={100} placeholder={t.playlistNamePlaceholder} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>{t.playlistDescription}</span>
          <textarea value={description} maxLength={300} rows={3} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="field row">
          <div>
            <div>{t.publicPlaylist}</div>
            <div className="s-hint">{t.publicPlaylistHint}</div>
          </div>
          <Switch label={t.publicPlaylist} on={isPublic} onChange={setPublic} />
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={close}>
            {t.cancel}
          </button>
          <button type="submit" className="btn primary" disabled={!valid || busy}>
            {busy ? <span className="spinner small" /> : view?.mode === "edit" ? t.save : t.create}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

// ── Confirm ────────────────────────────────────────────────────────────────

interface ConfirmState {
  title: string
  text: string
  action: string
  danger?: boolean
  onConfirm: () => Promise<void> | void
}

export const confirmStore = createStore<ConfirmState | null>(null)

export function ConfirmDialog() {
  const t = useT()
  const state = useStore(confirmStore)
  const last = useRef(state)
  if (state) last.current = state
  const view = state ?? last.current
  const [busy, setBusy] = useState(false)
  useEffect(() => setBusy(false), [state])
  const close = () => confirmStore.set(null)
  return (
    <Dialog open={!!state} title={view?.title ?? ""} onClose={close}>
      <p className="dialog-text">{view?.text}</p>
      <div className="dialog-actions">
        <button className="btn" onClick={close}>
          {t.cancel}
        </button>
        <button
          className={`btn primary ${view?.danger ? "danger-fill" : ""}`}
          disabled={busy}
          onClick={async () => {
            if (!state) return
            setBusy(true)
            try {
              await state.onConfirm()
            } finally {
              close()
            }
          }}
        >
          {view?.action}
        </button>
      </div>
    </Dialog>
  )
}
