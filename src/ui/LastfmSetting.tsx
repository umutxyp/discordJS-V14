import { useEffect, useRef, useState } from "react"
import { fill, formatCount, useT } from "../lib/i18n"
import { errorCode, integrationsIpc } from "../lib/ipc"
import { authStore, settingsStore, toast, updateSettings } from "../lib/app"
import { lastfmStore, refreshLastfm } from "../lib/lastfm"
import { useStore } from "../lib/store"
import { appVisibility } from "../lib/visibility"
import { confirmStore } from "./Dialog"
import { Switch } from "./common"
import { External } from "./icons"

/** While waiting for the listener to allow Beatra on last.fm, the server is asked this often, for this long. */
const POLL_MS = 4000
const WAIT_MS = 3 * 60_000

/**
 * Settings → Integrations → Last.fm. Shown only when Beatra's server offers it
 * (it holds the Last.fm keys; src-tauri/src/lastfm.rs). Connecting opens
 * last.fm in the browser, where the listener allows Beatra; the server keeps
 * the connection and this row notices it by itself.
 */
export function LastfmSetting() {
  const t = useT()
  const signedIn = useStore(authStore, (a) => a.signedIn)
  const status = useStore(lastfmStore)
  const enabled = useStore(settingsStore, (s) => s?.lastfmEnabled !== false)
  const [waiting, setWaiting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const waitUntil = useRef(0)

  // Fresh from the server when Settings opens, then now and then (the waiting count, a refused connection).
  useEffect(() => {
    if (!signedIn) return
    void refreshLastfm(true)
    const timer = window.setInterval(() => !appVisibility.hidden && void refreshLastfm(false), 15_000)
    return () => clearInterval(timer)
  }, [signedIn])

  // Waiting for the browser: ask the server until the connection shows up, and at once when the window comes back.
  useEffect(() => {
    if (!waiting) return
    const look = () => {
      if (Date.now() > waitUntil.current) {
        setWaiting(false)
        return
      }
      void refreshLastfm(true)
    }
    const timer = window.setInterval(look, POLL_MS)
    const onFocus = () => look()
    window.addEventListener("focus", onFocus)
    return () => {
      clearInterval(timer)
      window.removeEventListener("focus", onFocus)
    }
  }, [waiting])

  // Connected (or connected again) while waiting.
  useEffect(() => {
    if (waiting && status?.connected && !status.invalid) {
      setWaiting(false)
      if (!settingsStore.get()?.lastfmEnabled) void updateSettings({ lastfmEnabled: true })
      toast(status.username ? fill(t.lastfmConnectedAs, { user: status.username }) : t.lastfmConnected, { kind: "success" })
    }
  }, [waiting, status, t])

  if (!signedIn || !status?.available) return null

  const connect = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await integrationsIpc.lastfmConnect()
      waitUntil.current = Date.now() + WAIT_MS
      setWaiting(true)
    } catch (err) {
      const code = errorCode(err)
      setError(code === "no_browser" ? t.signInNoBrowser : code === "network" || code === "timeout" ? t.lastfmOffline : t.lastfmUnavailable)
    } finally {
      setBusy(false)
    }
  }

  const openApps = () => void integrationsIpc.lastfmOpenApps().catch(() => toast(t.signInNoBrowser, { kind: "error" }))

  const disconnect = () =>
    confirmStore.set({
      title: t.lastfmDisconnectTitle,
      text: t.lastfmDisconnectText,
      action: t.lastfmDisconnect,
      danger: true,
      onConfirm: async () => {
        try {
          lastfmStore.set(await integrationsIpc.lastfmDisconnect())
          toast(t.lastfmDisconnected, { action: { label: t.lastfmOpenApps, run: openApps } })
        } catch {
          toast(t.somethingWrong, { kind: "error" })
        }
      },
    })

  const connected = status.connected
  const askConnect = !connected || status.invalid

  return (
    <>
      <div className="setting lastfm">
        <div className="s-text">
          <div>Last.fm</div>
          {waiting ? (
            <div className="s-hint" aria-live="polite">
              {t.lastfmWaiting}
            </div>
          ) : connected ? (
            <>
              <div className="s-hint lb-user">{status.username ? fill(t.lastfmConnectedAs, { user: status.username }) : t.lastfmConnected}</div>
              {status.invalid && (
                <div className="s-hint s-warn" role="alert">
                  {t.lastfmInvalid}
                </div>
              )}
            </>
          ) : (
            <div className="s-hint">{t.lastfmHint}</div>
          )}
          {error && (
            <div className="s-hint s-warn" role="alert">
              {error}
            </div>
          )}
        </div>
        {askConnect && (
          <button type="button" className="btn primary" onClick={() => void connect()} disabled={busy || waiting} aria-busy={busy || waiting}>
            {waiting ? t.lastfmWaitingButton : connected ? t.lastfmReconnect : t.lastfmConnect}
            {!waiting && <External size={11} />}
          </button>
        )}
        {connected && (
          <button type="button" className="btn" onClick={disconnect}>
            {t.lastfmDisconnect}
          </button>
        )}
      </div>
      {connected && !status.invalid && (
        <div className="setting">
          <div className="s-text">
            <div>{t.lastfmSend}</div>
            <div className="s-hint">{t.lastfmSendHint}</div>
            {enabled && status.pending > 0 && <div className="s-hint">{fill(t.lastfmPending, { count: formatCount(status.pending) })}</div>}
          </div>
          <Switch label={t.lastfmSend} on={enabled} onChange={(v) => void updateSettings({ lastfmEnabled: v })} />
        </div>
      )}
    </>
  )
}
