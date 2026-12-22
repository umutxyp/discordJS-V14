import { useEffect, useState } from "react"
import { useStore } from "../lib/store"
import { fill, useT } from "../lib/i18n"
import { ipc } from "../lib/ipc"
import { api, ApiError, failText } from "../lib/api"
import { authStore, navigate, signIn, toast } from "../lib/app"
import { Page } from "../ui/Shell"
import { Switch } from "../ui/common"
import { Dialog } from "../ui/Dialog"
import { SignInLink } from "../ui/SignInLink"

type Privacy = { settings: Record<string, boolean>; keys: string[] }

/**
 * Privacy and data, all in the app: who sees what on the profile, a copy of
 * everything Beatra keeps (sent by email), and deleting the account. The rules
 * are the website's, enforced by the server; nothing here needs the browser
 * except the extra sign-in a deletion asks for.
 */
export function PrivacyPage() {
  const t = useT()
  const user = useStore(authStore, (a) => a.user)
  const [privacy, setPrivacy] = useState<Privacy | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const load = () => {
    setFailed(false)
    api.privacy().then(setPrivacy, () => setFailed(true))
  }
  useEffect(load, [])

  const save = async (patch: { settings?: Record<string, boolean>; mode?: "public" | "private" }, what: string) => {
    if (!privacy || busy) return
    const before = privacy
    // Shown at once; put back if the server says no.
    if (patch.settings) setPrivacy({ ...privacy, settings: { ...privacy.settings, ...patch.settings } })
    setBusy(what)
    try {
      setPrivacy(await api.setPrivacy(patch))
    } catch (e) {
      setPrivacy(before)
      toast(failText(e, t.privacySaveFailed))
    } finally {
      setBusy(null)
    }
  }

  const requestExport = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const r = await api.exportData()
      toast(r.emailSent ? fill(t.exportSent, { email: r.email }) : t.exportFailed)
    } catch (e) {
      const d = e instanceof ApiError ? (e.data as any) : null
      if (d?.error === "cooldown") toast(fill(t.exportCooldown, { minutes: String(Math.max(1, Math.ceil(Number(d.retryAfterSec) / 60) || 10)) }))
      else if (d?.error === "no_email") toast(t.exportNoEmail)
      else if (e instanceof ApiError && e.status === 429) toast(t.tooManyTries)
      else toast(t.exportFailed)
    } finally {
      setExporting(false)
    }
  }

  const labels = t.privacyKeys as Record<string, { label: string; hint: string }>
  const keys = privacy?.keys.filter((k) => labels[k]) ?? []
  const profileKeys = keys.filter((k) => k !== "notifyOnChange")

  return (
    <Page title={t.privacyData}>
      <div className="settings">
        <h1 className="page-title">{t.privacyData}</h1>

        <section className="settings-group">
          <h2>{t.privacyVisibility}</h2>
          <div className="settings-card">
            {failed ? (
              <div className="setting">
                <div className="s-text">{t.somethingWrong}</div>
                <button className="btn" onClick={load}>
                  {t.retry}
                </button>
              </div>
            ) : !privacy ? (
              <div className="setting">
                <div className="s-text s-hint">{t.loading}</div>
              </div>
            ) : (
              <>
                <div className="setting">
                  <div className="s-text">
                    {user && (
                      <button className="link-btn" onClick={() => navigate({ name: "user", id: user.id })}>
                        {t.viewMyProfile}
                      </button>
                    )}
                  </div>
                  <button className="btn" disabled={!!busy} onClick={() => void save({ mode: "public" }, "mode")}>
                    {t.privacyAllPublic}
                  </button>
                  <button className="btn" disabled={!!busy} onClick={() => void save({ mode: "private" }, "mode")}>
                    {t.privacyAllPrivate}
                  </button>
                </div>
                {[...profileKeys, ...keys.filter((k) => k === "notifyOnChange")].map((k) => (
                  <div className="setting" key={k}>
                    <div className="s-text">
                      <div>{labels[k].label}</div>
                      <div className="s-hint">{labels[k].hint}</div>
                    </div>
                    <Switch
                      on={privacy.settings[k] === true}
                      label={labels[k].label}
                      onChange={(v) => void save({ settings: { [k]: v } }, k)}
                    />
                  </div>
                ))}
              </>
            )}
          </div>
        </section>

        <section className="settings-group">
          <h2>{t.exportTitle}</h2>
          <div className="settings-card">
            <div className="setting">
              <div className="s-text">
                <div className="s-hint">{t.exportHint}</div>
              </div>
              <button className="btn" disabled={exporting} onClick={() => void requestExport()}>
                {t.exportButton}
              </button>
            </div>
          </div>
        </section>

        <section className="settings-group">
          <h2>{t.accountDelete.title}</h2>
          <div className="settings-card">
            <div className="setting">
              <div className="s-text">
                <div className="s-hint">{t.accountDelete.subtitle}</div>
              </div>
              <button className="btn danger" onClick={() => setDeleting(true)}>
                {t.accountDelete.openButton}
              </button>
            </div>
          </div>
        </section>
      </div>
      <DeleteAccountDialog open={deleting} onClose={() => setDeleting(false)} />
    </Page>
  )
}

interface Blocker {
  kind: "personal" | "guild" | "custom_bot"
  name: string | null
  managedByDiscord: boolean
}

function parseBlockers(list: unknown[]): Blocker[] {
  return list
    .filter((b): b is Record<string, unknown> => !!b && typeof b === "object")
    .map((b) => ({
      kind: b.kind === "guild" || b.kind === "custom_bot" ? b.kind : "personal",
      name: typeof b.name === "string" ? b.name.slice(0, 100) : null,
      managedByDiscord: b.managedByDiscord === true,
    }))
}

/**
 * The website's deletion screen, in the app: what goes and what stays, the
 * same three boxes, the account name typed out, and (asked by the server when
 * the sign-in is older than a few minutes) one more sign-in in the browser.
 */
function DeleteAccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT()
  const d = t.accountDelete
  const [info, setInfo] = useState<{ confirmations: string[]; blockers: Blocker[]; username: string } | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [ticked, setTicked] = useState<Record<string, boolean>>({})
  const [name, setName] = useState("")
  const [phase, setPhase] = useState<"idle" | "deleting" | "reauth" | "signingIn">("idle")
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setInfo(null)
    setLoadFailed(false)
    setTicked({})
    setName("")
    setPhase("idle")
    setMessage(null)
    api.deleteInfo().then(
      (r) => setInfo({ ...r, blockers: parseBlockers(r.blockers) }),
      () => setLoadFailed(true),
    )
  }, [open])

  const confirmLabels = d.confirm as Record<string, string>
  const boxes = info?.confirmations.filter((c) => confirmLabels[c]) ?? []
  const allTicked = boxes.length > 0 && boxes.length === info?.confirmations.length && boxes.every((c) => ticked[c])
  const nameOk = !!info?.username && name.trim().toLowerCase() === info.username.trim().toLowerCase()
  const blocked = (info?.blockers.length ?? 0) > 0
  const canDelete = !!info && !blocked && allTicked && nameOk && (phase === "idle" || phase === "reauth")

  const remove = async () => {
    if (!info || !canDelete) return
    setPhase("deleting")
    setMessage(null)
    try {
      await api.deleteAccount(info.confirmations, name)
      onClose()
      toast(t.accountDeleted)
      await ipc.signOut().catch(() => {})
    } catch (e) {
      const err = e instanceof ApiError ? (e.data as any)?.error : null
      if (err === "reauth_required") {
        setPhase("reauth")
        setMessage(t.deleteReauth)
        return
      }
      if (err === "blocked") {
        setInfo({ ...info, blockers: parseBlockers((e as ApiError).data?.blockers ?? []) })
      } else if (err === "username_mismatch") {
        setMessage(t.deleteNameMismatch)
      } else if (e instanceof ApiError && e.status === 429) {
        setMessage(t.tooManyTries)
      } else {
        setMessage(d.deleteError)
      }
      setPhase("idle")
    }
  }

  const signInAgain = async () => {
    setPhase("signingIn")
    try {
      await signIn()
      setPhase("reauth")
      setMessage(null)
    } catch {
      setPhase("reauth")
    }
  }

  // Closing while the browser sign-in still waits ends that sign-in too.
  const close = () => {
    if (phase === "signingIn") void ipc.cancelSignIn().catch(() => {})
    onClose()
  }

  return (
    <Dialog open={open} title={d.modalTitle} className="delete-sheet" onClose={phase === "deleting" ? () => {} : close}>
      <div className="delete-dialog">
        <p className="dialog-text">{d.modalSubtitle}</p>
        {loadFailed ? (
          <p className="dialog-error">{d.loadError}</p>
        ) : !info ? (
          <p className="dialog-text">{t.loading}</p>
        ) : blocked ? (
          <div className="delete-blockers">
            <p>{d.blockedIntro}</p>
            <ul>
              {info.blockers.map((b, i) => (
                <li key={i}>
                  <strong>{b.kind === "guild" ? fill(d.blockerGuild, { name: b.name ?? "" }) : b.kind === "custom_bot" ? d.blockerCustomBot : d.blockerPersonal}</strong>
                  <span>{b.managedByDiscord ? d.blockerDiscord : d.blockerPaypal}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <div className="delete-what">
              <strong>{d.deletedTitle}</strong>
              <ul>
                {[d.itemListening, d.itemProfile, d.itemPlaylists, d.itemSettings, d.itemEmails, d.itemSessions].map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <p>
                <strong>{d.retainedTitle}</strong> {d.retainedBody}
              </p>
            </div>
            <div className="delete-boxes">
              {boxes.map((c) => (
                <label key={c} className="check">
                  <input type="checkbox" checked={!!ticked[c]} onChange={(e) => setTicked((s) => ({ ...s, [c]: e.target.checked }))} />
                  <span>{confirmLabels[c]}</span>
                </label>
              ))}
            </div>
            <label className="field">
              <span>{fill(t.deleteNameLabel, { name: info.username })}</span>
              <input value={name} maxLength={100} autoComplete="off" spellCheck={false} onChange={(e) => setName(e.target.value)} />
            </label>
          </>
        )}
        {message && <p className="dialog-error">{message}</p>}
        {phase === "signingIn" && <SignInLink className="in-dialog" />}
        <div className="dialog-actions">
          <button className="btn" disabled={phase === "deleting"} onClick={close}>
            {d.keep}
          </button>
          {phase === "reauth" || phase === "signingIn" ? (
            <>
              <button className="btn" disabled={phase === "signingIn"} onClick={() => void signInAgain()}>
                {phase === "signingIn" ? t.signInWaiting : t.deleteReauthButton}
              </button>
              <button className="btn danger-fill" disabled={!canDelete} onClick={() => void remove()}>
                {d.confirmButton}
              </button>
            </>
          ) : (
            <button className="btn danger-fill" disabled={!canDelete} onClick={() => void remove()}>
              {phase === "deleting" ? d.deleting : d.confirmButton}
            </button>
          )}
        </div>
      </div>
    </Dialog>
  )
}
