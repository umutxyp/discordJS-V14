import { useEffect, useRef, useState } from "react"
import { fill, formatCount, useT } from "../lib/i18n"
import { errorCode, integrationsIpc, type ListenBrainzStatus } from "../lib/ipc"
import { settingsStore, toast, updateSettings } from "../lib/app"
import { useStore } from "../lib/store"
import { appVisibility } from "../lib/visibility"
import { confirmStore } from "./Dialog"
import { Switch } from "./common"
import { External } from "./icons"

/**
 * Settings → Integrations → ListenBrainz: connect with a user token (checked
 * by ListenBrainz, then kept in the OS keychain by src-tauri/src/listenbrainz.rs;
 * the page never sees it again), then send listens on or off, or disconnect.
 */
export function ListenBrainzSetting() {
  const t = useT()
  const enabled = useStore(settingsStore, (s) => !!s?.listenbrainzEnabled)
  const [status, setStatus] = useState<ListenBrainzStatus | null>(null)
  const [failed, setFailed] = useState(false)
  const [token, setToken] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let live = true
    const load = () =>
      integrationsIpc.listenbrainzStatus().then(
        (s) => live && (s ? setStatus(s) : setFailed(true)),
        () => live && setFailed(true),
      )
    void load()
    // The waiting count and a refused token change while Settings is open.
    const timer = window.setInterval(() => !appVisibility.hidden && void load(), 15_000)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [])

  if (failed && !status) return null

  const connect = async (e: React.FormEvent) => {
    e.preventDefault()
    const value = token.trim()
    if (!value || busy) return
    setBusy(true)
    setError(null)
    try {
      const s = await integrationsIpc.listenbrainzConnect(value)
      setStatus(s)
      setToken("")
      // Connecting is asking for it: sending starts at once.
      if (!settingsStore.get()?.listenbrainzEnabled) await updateSettings({ listenbrainzEnabled: true })
      toast(s.user ? fill(t.listenbrainzConnectedAs, { user: s.user }) : t.listenbrainzConnected, { kind: "success" })
    } catch (err) {
      const code = errorCode(err)
      setError(
        code === "invalid_input"
          ? t.listenbrainzNotToken
          : code === "forbidden"
            ? t.listenbrainzBadToken
            : code === "network" || code === "timeout" || code === "unavailable"
              ? t.listenbrainzOffline
              : t.somethingWrong,
      )
      input.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  const disconnect = () =>
    confirmStore.set({
      title: t.listenbrainzDisconnectTitle,
      text: t.listenbrainzDisconnectText,
      action: t.listenbrainzDisconnect,
      danger: true,
      onConfirm: async () => {
        try {
          setStatus(await integrationsIpc.listenbrainzDisconnect())
          await updateSettings({ listenbrainzEnabled: false })
        } catch {
          toast(t.somethingWrong, { kind: "error" })
        }
      },
    })

  const openTokenPage = () => void integrationsIpc.listenbrainzOpenSettings().catch(() => toast(t.somethingWrong, { kind: "error" }))
  const connected = !!status?.connected
  const askToken = !connected || !!status?.rejected

  return (
    <>
      <div className="setting listenbrainz">
        <div className="s-text">
          <div>ListenBrainz</div>
          {!status ? (
            <div className="s-hint">{t.loading}</div>
          ) : connected ? (
            <>
              <div className="s-hint lb-user">{status.user ? fill(t.listenbrainzConnectedAs, { user: status.user }) : t.listenbrainzConnected}</div>
              {status.rejected && (
                <div className="s-hint s-warn" role="alert">
                  {t.listenbrainzRejected}
                </div>
              )}
              {status.sessionOnly && <div className="s-hint s-warn">{t.listenbrainzSessionOnly}</div>}
            </>
          ) : (
            <div className="s-hint">{t.listenbrainzHint}</div>
          )}
        </div>
        {connected && (
          <button type="button" className="btn" onClick={disconnect}>
            {t.listenbrainzDisconnect}
          </button>
        )}
      </div>
      {status && askToken && (
        <form className="setting lb-connect" onSubmit={(e) => void connect(e)}>
          <div className="s-text">
            <label className="lb-token">
              <span>{t.listenbrainzToken}</span>
              <input
                ref={input}
                type="password"
                dir="ltr"
                value={token}
                maxLength={64}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                aria-invalid={!!error}
                aria-describedby="lb-token-hint"
                onChange={(e) => {
                  setToken(e.target.value)
                  setError(null)
                }}
              />
            </label>
            <div id="lb-token-hint" className={`s-hint${error ? " s-warn" : ""}`} aria-live="polite">
              {error ?? t.listenbrainzTokenHint}{" "}
              {!error && (
                <button type="button" className="link-btn" onClick={openTokenPage}>
                  {t.listenbrainzGetToken} <External size={11} />
                </button>
              )}
            </div>
          </div>
          <button type="submit" className="btn primary" disabled={busy || !token.trim()} aria-busy={busy}>
            {busy ? t.listenbrainzChecking : t.listenbrainzConnect}
          </button>
        </form>
      )}
      {connected && !status?.rejected && (
        <div className="setting">
          <div className="s-text">
            <div>{t.listenbrainzSend}</div>
            <div className="s-hint">{t.listenbrainzSendHint}</div>
            {enabled && status && status.pending > 0 && <div className="s-hint">{fill(t.listenbrainzPending, { count: formatCount(status.pending) })}</div>}
          </div>
          <Switch label={t.listenbrainzSend} on={enabled} onChange={(v) => void updateSettings({ listenbrainzEnabled: v })} />
        </div>
      )}
    </>
  )
}
