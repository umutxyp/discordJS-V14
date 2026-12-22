import { isValidElement, type ReactNode, type SVGProps } from "react"
import { useT } from "../lib/i18n"
import { useStore } from "../lib/store"
import { authStore } from "../lib/app"
import { isOfflineError } from "../lib/api"
import { CloudOff } from "./icons"

/**
 * The states every list shares: nothing in it yet (EmptyState) and its rows
 * on their way (RowSkeleton). One look for them across the app, instead of a
 * line of grey text here and a spinner there.
 */

export function EmptyState({
  icon,
  title,
  body,
  action,
  compact,
}: {
  icon?: ReactNode
  title: string
  body?: ReactNode
  /** A button under the text: `{ label, run }`, or any element (two buttons, a link). */
  action?: ReactNode | { label: string; run: () => void; primary?: boolean }
  /** Less space around it, for a section of a page rather than a whole page. */
  compact?: boolean
}) {
  return (
    <div className={`empty-state ${compact ? "compact" : ""}`}>
      {icon && (
        <div className="es-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <p className="es-title">{title}</p>
      {body && <p className="es-body">{body}</p>}
      {action != null && (
        <div className="es-action">
          {isAction(action) ? (
            <button type="button" className={`btn ${action.primary ? "primary" : ""}`} onClick={action.run}>
              {action.label}
            </button>
          ) : (
            action
          )}
        </div>
      )}
    </div>
  )
}

/**
 * A page (or a part of one) that could not load. Offline it says so, and that
 * it comes back by itself once connected (pages fetch anew then, app.ts);
 * otherwise `title`, with Try again either way.
 */
export function LoadFailed({ error, title, retry, primary, compact }: { error: unknown; title: string; retry: () => void; primary?: boolean; compact?: boolean }) {
  const t = useT()
  const offline = useStore(authStore, (a) => a.offline) || isOfflineError(error)
  const action = { label: t.retry, run: retry, primary }
  if (offline) return <EmptyState compact={compact} icon={<CloudOff size={28} />} title={t.offlineTitle} body={t.offlinePageBody} action={action} />
  return <EmptyState compact={compact} title={title} action={action} />
}

function isAction(a: unknown): a is { label: string; run: () => void; primary?: boolean } {
  return !!a && typeof a === "object" && !isValidElement(a) && typeof (a as { run?: unknown }).run === "function"
}

/**
 * Rows of a song list while it loads: the shape of what is coming (artwork,
 * two lines, the length), so the page does not jump when it arrives.
 */
export function RowSkeleton({ n = 6, art = true }: { n?: number; art?: boolean }) {
  const t = useT()
  return (
    <div className="tracks row-skeleton" role="status" aria-busy="true" aria-label={t.loading}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="track-row sk-row" aria-hidden="true">
          <span className="skeleton sk-num" />
          <span className="t-main">
            {art && <span className="skeleton sk-art" />}
            <span className="sk-lines">
              {/* Lines of different lengths, as real titles are. */}
              <span className="skeleton sk-line" style={{ width: `${46 + ((i * 37) % 38)}%` }} />
              <span className="skeleton sk-line sub" style={{ width: `${24 + ((i * 23) % 22)}%` }} />
            </span>
          </span>
          <span />
          <span className="skeleton sk-dur" />
          <span />
        </div>
      ))}
    </div>
  )
}

// ── Glyphs used by these states and the toasts (same stroke family as icons.tsx) ──

type P = SVGProps<SVGSVGElement> & { size?: number }

function Svg({ size = 20, children, ...rest }: P & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  )
}

export const CheckCircle = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8.2 12.3 2.6 2.6 5-5.4" />
  </Svg>
)
export const AlertCircle = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5.5M12 16.4v.1" />
  </Svg>
)
export const Keyboard = (p: P) => (
  <Svg {...p}>
    <rect x="2.5" y="6" width="19" height="12" rx="2" />
    <path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9" />
  </Svg>
)
export const Bug = (p: P) => (
  <Svg {...p}>
    <rect x="7" y="8" width="10" height="12" rx="5" />
    <path d="M9.5 8a2.5 2.5 0 0 1 5 0M12 13v7M3.5 13H7M17 13h3.5M4.5 8.5 7.4 10M19.5 8.5 16.6 10M4.5 19l3-2M19.5 19l-3-2" />
  </Svg>
)
export const Copy = (p: P) => (
  <Svg {...p}>
    <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
    <path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" />
  </Svg>
)
export const Window = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4.5" width="18" height="15" rx="2" />
    <path d="M3 9h18M15.5 6.8h.01M18 6.8h.01" />
  </Svg>
)
export const Grip = (p: P) => (
  <Svg {...p}>
    <path d="M4 7h16M4 12h16M4 17h10" />
  </Svg>
)
export const Speaker = (p: P) => (
  <Svg {...p}>
    <rect x="6" y="3" width="12" height="18" rx="2" />
    <circle cx="12" cy="14" r="3" />
    <path d="M12 7h.01" />
  </Svg>
)
