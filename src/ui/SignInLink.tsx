import { useEffect, useState } from "react"
import { useT } from "../lib/i18n"
import { useStore } from "../lib/store"
import { signInLinkStore } from "../lib/app"
import { copyText } from "../lib/clipboard"

/**
 * While a sign-in waits for the browser: its link, to copy into a browser by
 * hand. Quiet at first; it comes forward when the browser could not be opened,
 * or when the page asks (`prominent`: the person came back without finishing).
 * Where even copying fails, the link is shown to select.
 */
export function SignInLink({ prominent = false, className = "" }: { prominent?: boolean; className?: string }) {
  const t = useT()
  const link = useStore(signInLinkStore)
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)

  useEffect(() => {
    setCopied(false)
    setCopyFailed(false)
  }, [link?.url])
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  if (!link) return null
  const failed = link.opened === false
  const copy = async () => {
    try {
      await copyText(link.url)
      setCopied(true)
    } catch {
      setCopyFailed(true)
    }
  }

  return (
    <div className={`sign-in-link${failed || prominent ? " loud" : ""} ${className}`}>
      <p role={failed ? "alert" : undefined}>{failed ? t.signInLinkFailed : t.signInLinkHint}</p>
      {(failed || copyFailed) && (
        <input className="sign-in-url" readOnly value={link.url} aria-label={t.signInLinkLabel} spellCheck={false} onFocus={(e) => e.currentTarget.select()} />
      )}
      <button className={`btn${failed ? " primary" : ""}`} onClick={() => void copy()}>
        <span aria-live="polite">{copied ? t.signInLinkCopied : t.signInCopyLink}</span>
      </button>
    </div>
  )
}
