import { useEffect, useRef, useState } from "react"
import { useT } from "../lib/i18n"
import { ipc, errorCode } from "../lib/ipc"
import { authStore, signIn as startSignIn } from "../lib/app"
import { imageUrl } from "../lib/format"
import { WindowControls } from "../ui/Shell"
import { Download, ListMusic, Quote } from "../ui/icons"
import { AnnouncementBar } from "../ui/AnnouncementBar"
import { SignInLink } from "../ui/SignInLink"
import { markWelcomed } from "../ui/WhatsNew"

/** First run / signed out — laid out like Apple's "What's New" sheet. */
export function Welcome() {
  const t = useT()
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stalled, setStalled] = useState(false)
  const attempt = useRef(0)
  // Signing in for the first time: "What's new" has nothing to tell yet.
  useEffect(markWelcomed, [])

  const signIn = async () => {
    const mine = ++attempt.current
    setError(null)
    setStalled(false)
    setWaiting(true)
    try {
      const status = await startSignIn()
      if (mine !== attempt.current) return
      authStore.set({ ...status, user: status.user && { ...status.user, avatar: imageUrl(status.user.avatar) }, ready: true })
    } catch (e) {
      // A newer attempt (Open again) replaced this one: it reports for itself.
      if (mine !== attempt.current) return
      setError(signInMessage(errorCode(e), t))
    } finally {
      if (mine === attempt.current) setWaiting(false)
    }
  }

  // The app can't see the browser tab. If the person comes back here while we
  // still wait, they probably closed it or gave up: offer to open it again.
  useEffect(() => {
    if (!waiting) return
    let timer = 0
    const back = () => {
      if (document.visibilityState === "hidden") return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setStalled(true), 1500)
    }
    const away = () => window.clearTimeout(timer)
    const quiet = window.setTimeout(() => setStalled(true), 45_000)
    window.addEventListener("focus", back)
    window.addEventListener("blur", away)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(quiet)
      window.removeEventListener("focus", back)
      window.removeEventListener("blur", away)
    }
  }, [waiting])

  return (
    <div className="welcome">
      <div className="top-drag drag" data-tauri-drag-region>
        <WindowControls />
      </div>
      <div className="welcome-announcement">
        <AnnouncementBar />
      </div>
      <div className="sheet">
        <img className="logo" src="/brand-wave.png" alt="Beatra" draggable={false} />
        <h1>{t.welcomeTitle}</h1>
        <p className="welcome-lead">{t.welcomeExisting}</p>
        <div className="features">
          <div className="feature">
            <Download size={28} />
            <div>
              <b>{t.featureQualityTitle}</b>
              <span>{t.featureQualityText}</span>
            </div>
          </div>
          <div className="feature">
            <ListMusic size={28} />
            <div>
              <b>{t.featureLibraryTitle}</b>
              <span>{t.featureLibraryText}</span>
            </div>
          </div>
          <div className="feature">
            <Quote size={28} />
            <div>
              <b>{t.featureLyricsTitle}</b>
              <span>{t.featureLyricsText}</span>
            </div>
          </div>
        </div>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {waiting ? (
          <>
            <div className="waiting" aria-live="polite">
              <span className="spinner" /> {stalled ? t.signInStalled : t.signInWaiting}
            </div>
            <div className="actions">
              {stalled && (
                <button className="btn lg primary" onClick={() => void signIn()}>
                  {t.signInReopen}
                </button>
              )}
              <button className="btn lg" onClick={() => void ipc.cancelSignIn()}>
                {t.cancel}
              </button>
            </div>
            <SignInLink prominent={stalled} />
          </>
        ) : (
          <button className="btn lg primary" onClick={() => void signIn()}>
            {t.signInDiscord}
          </button>
        )}
        <div className="note">{t.privacyNote}</div>
      </div>
    </div>
  )
}

function signInMessage(code: string, t: ReturnType<typeof useT>): string | null {
  switch (code) {
    case "sign_in_cancelled":
      return null // the person pressed Cancel here
    case "sign_in_denied":
      return t.signInDenied
    case "timeout":
      return t.signInTimeout
    case "network":
      return t.signInNetwork
    case "no_browser":
      return t.signInNoBrowser
    default:
      return t.signInFailed
  }
}
