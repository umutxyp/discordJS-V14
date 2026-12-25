import { useEffect, useRef, useState } from "react"
import { createStore, useStore } from "../lib/store"
import { fill, langStore, useT, type Dict } from "../lib/i18n"
import { openLink, toast } from "../lib/app"
import {
  CHURN_REASONS,
  MAX_NOTE_LENGTH,
  formatDay,
  formatMoney,
  keepsUntil,
  offerFor,
  prepaidEndingSoon,
  prepaidUntil,
  refreshSubscription,
  renewUrl,
  runSubscriptionAction,
  stopRequest,
  subscriptionStore,
  updatePaymentMethod,
  type ChurnReason,
  type Prepaid,
  type Subscription,
  type SubscriptionError,
} from "../lib/membership"
import { confirmStore, Dialog } from "./Dialog"
import { Switch } from "./common"
import { Check, External } from "./icons"

/**
 * Settings → Premium subscription: the listener's own PayPal subscription,
 * managed here the way the website's manage page does it (status, renewal
 * date and price, pause, resume, cancel, the renewal reminder; the payment
 * method on PayPal's own page). Shown only when Beatra's server says there is
 * such a subscription: Premium from an admin grant, a gift code, lifetime,
 * Discord's store or a booster has nothing to manage and shows nothing here.
 *
 * Premium paid ahead (bank transfer, crypto, a one-time payment), when the
 * server describes it, shows until when it lasts, that it doesn't renew by
 * itself, and a way to buy more time on beatra.app: nothing else, since there
 * is no billing to pause or cancel.
 */

type S = Dict["subscription"]

export function subscriptionErrorText(error: SubscriptionError, s: S, t: Dict): string {
  switch (error) {
    case "notManageable":
      return s.errNotManageable
    case "notActive":
      return s.errNotActive
    case "alreadyCancelled":
      return s.errAlreadyCancelled
    case "reasonRequired":
      return s.errReasonRequired
    case "paypalFailed":
      return s.errPaypal
    case "tooMany":
      return s.errTooMany
    case "signIn":
      return s.errSignIn
    case "offline":
      return s.errOffline
    case "noBrowser":
      return t.signInNoBrowser
    default:
      return t.somethingWrong
  }
}

const STATE_LABEL = { active: "stateActive", suspended: "stateSuspended", renewal_failed: "stateRenewalFailed", cancelled: "stateCancelled" } as const

/** The line under the plan's name: what happens next, in plain words. */
function statusLine(sub: Subscription, s: S, lang: string): string {
  const until = keepsUntil(sub)
  const day = (ms: number) => formatDay(ms, lang)
  switch (sub.state) {
    case "active": {
      const next = sub.nextBillingAt ?? sub.paidThrough
      if (next == null) return s.stateActive
      if (!sub.price) return fill(s.renewsOn, { date: day(next) })
      const price = fill(sub.interval === "yearly" ? s.pricePerYear : s.pricePerMonth, { price: formatMoney(sub.price, lang) })
      return fill(s.renewsOnPrice, { date: day(next), price })
    }
    case "suspended":
      return until != null ? fill(s.pausedUntil, { date: day(until) }) : s.paused
    case "renewal_failed":
      return s.failedHint
    case "cancelled":
      return until != null ? fill(s.cancelledUntil, { date: day(until) }) : s.stateCancelled
  }
}

/**
 * Whether the section belongs on the page, and as what: a subscription to show
 * (or one that could not be loaded for a Premium account), or Premium paid ahead.
 */
export function useSubscriptionSection(signedIn: boolean, premium: boolean): "subscription" | "prepaid" | null {
  const view = useStore(subscriptionStore)
  // Read fresh whenever Settings opens, and when the window comes back (from PayPal's page, the website).
  useEffect(() => {
    if (!signedIn) return
    void refreshSubscription()
    const onFocus = () => void refreshSubscription()
    window.addEventListener("focus", onFocus)
    return () => window.removeEventListener("focus", onFocus)
  }, [signedIn])
  if (!signedIn) return null
  if (view.sub) return "subscription"
  if (prepaidUntil(view.prepaid) != null) return "prepaid"
  return view.status === "error" && premium ? "subscription" : null
}

export function SubscriptionSetting() {
  const t = useT()
  const s = t.subscription
  const lang = useStore(langStore)
  const view = useStore(subscriptionStore)
  const [busy, setBusy] = useState<string | null>(null)
  const sub = view.sub

  if (!sub && view.prepaid) return <PrepaidSetting prepaid={view.prepaid} />

  if (!sub) {
    return (
      <div className="setting">
        <div className="s-text">
          <div>{s.loadFailed}</div>
        </div>
        <button type="button" className="btn" onClick={() => void refreshSubscription()}>
          {t.retry}
        </button>
      </div>
    )
  }

  const fail = (error: SubscriptionError) => toast(subscriptionErrorText(error, s, t), { kind: "error" })

  const setReminder = async (on: boolean) => {
    if (busy) return
    setBusy("reminder")
    const r = await runSubscriptionAction({ action: "reminder", on, source: "manage" })
    setBusy(null)
    if (r.ok) toast(on ? s.reminderOn : s.reminderOff, { kind: "success" })
    else fail(r.error)
  }

  const resume = () =>
    confirmStore.set({
      title: s.resumeTitle,
      text: s.resumeText,
      action: s.resumeButton,
      onConfirm: async () => {
        setBusy("resume")
        const r = await runSubscriptionAction({ action: "resume" })
        setBusy(null)
        if (r.ok) toast(s.resumedDone, { kind: "success" })
        else fail(r.error)
      },
    })

  const payment = async () => {
    if (busy) return
    setBusy("payment")
    const r = await updatePaymentMethod()
    setBusy(null)
    if (r.ok) toast(s.paymentOpened)
    else fail(r.error)
  }

  const plan = sub.tier === "plus" ? s.planPlus : s.planStandard
  const interval = sub.interval === "yearly" ? s.yearly : s.monthly
  const until = keepsUntil(sub)

  return (
    <>
      <div className="setting sub-head">
        <div className="s-text">
          <div className="sub-plan">
            <span>{fill(s.planLine, { plan, interval })}</span>
            <span className={`sub-state ${sub.state}`}>{s[STATE_LABEL[sub.state]]}</span>
          </div>
          <div className={`s-hint ${sub.state === "renewal_failed" ? "s-warn" : ""}`} role={sub.state === "renewal_failed" ? "alert" : undefined}>
            {statusLine(sub, s, lang)}
          </div>
          {sub.memberSince != null && <div className="s-hint">{fill(s.memberSince, { date: formatDay(sub.memberSince, lang) })}</div>}
        </div>
      </div>

      {sub.actions.reminder && (
        <div className="setting">
          <div className="s-text">
            <div>{s.reminder}</div>
            <div className="s-hint">{s.reminderHint}</div>
          </div>
          <Switch label={s.reminder} on={sub.renewalReminder} onChange={(on) => void setReminder(on)} />
        </div>
      )}

      {sub.actions.updatePayment && (
        <div className="setting">
          <div className="s-text">
            <div>{s.payment}</div>
            <div className="s-hint">{s.paymentHint}</div>
          </div>
          <button type="button" className={`btn ${sub.state === "renewal_failed" ? "primary" : ""}`} onClick={() => void payment()} disabled={!!busy} aria-busy={busy === "payment"}>
            {busy === "payment" ? <span className="spinner small" /> : s.paymentButton}
            {busy !== "payment" && <External size={11} />}
          </button>
        </div>
      )}

      {sub.actions.resume && (
        <div className="setting">
          <div className="s-text">
            <div>{s.resume}</div>
            <div className="s-hint">{s.resumeHint}</div>
          </div>
          <button type="button" className="btn primary" onClick={resume} disabled={!!busy} aria-busy={busy === "resume"}>
            {busy === "resume" ? <span className="spinner small" /> : s.resumeButton}
          </button>
        </div>
      )}

      {sub.actions.suspend && (
        <div className="setting">
          <div className="s-text">
            <div>{s.pause}</div>
            <div className="s-hint">{s.pauseHint}</div>
          </div>
          <button type="button" className="btn" data-action="pause" onClick={() => stopDialogStore.set({ action: "suspend" })} disabled={!!busy}>
            {s.pauseButton}
          </button>
        </div>
      )}

      {sub.actions.cancel && (
        <div className="setting">
          <div className="s-text">
            <div>{s.cancel}</div>
            <div className="s-hint">{until != null ? fill(s.activeUntil, { date: formatDay(until, lang) }) : s.cancelHint}</div>
          </div>
          <button type="button" className="btn danger" data-action="cancel" onClick={() => stopDialogStore.set({ action: "cancel" })} disabled={!!busy}>
            {s.cancelButton}
          </button>
        </div>
      )}
    </>
  )
}

/** Premium paid ahead: until when, that it doesn't renew, and where to buy more. */
function PrepaidSetting({ prepaid }: { prepaid: Prepaid }) {
  const t = useT()
  const s = t.subscription
  const lang = useStore(langStore)
  const until = prepaidUntil(prepaid)
  if (until == null) return null
  const soon = prepaidEndingSoon(prepaid)
  const plan = prepaid.tier === "plus" ? s.planPlus : s.planStandard

  return (
    <>
      <div className="setting sub-head">
        <div className="s-text">
          <div className="sub-plan">
            <span>{plan}</span>
            <span className="sub-state prepaid">{s.statePrepaid}</span>
          </div>
          <div className="s-hint">{fill(s.prepaidUntil, { date: formatDay(until, lang) })}</div>
          <div className="s-hint">{s.prepaidHint}</div>
        </div>
      </div>

      <div className="setting">
        <div className="s-text">
          <div>{s.renew}</div>
          <div className={`s-hint ${soon ? "s-warn" : ""}`}>{soon ? s.renewSoonHint : s.renewHint}</div>
        </div>
        <button type="button" className={`btn ${soon ? "primary" : ""}`} data-action="renew" onClick={() => openLink(renewUrl(lang))}>
          {s.renewButton}
          <External size={11} />
        </button>
      </div>
    </>
  )
}

// ── Cancel / pause: the question in front of both, as on the website ────────

export const stopDialogStore = createStore<{ action: "cancel" | "suspend" } | null>(null)

/**
 * Asks why before a cancel or a pause (the server refuses either without an
 * answer), and offers the better way out an answer has: a reminder before
 * each renewal, or pausing instead. Closing it leaves the subscription as it
 * was: nobody is kept subscribed by a form they cannot finish.
 */
export function StopSubscriptionDialog() {
  const t = useT()
  const s = t.subscription
  const lang = useStore(langStore)
  const state = useStore(stopDialogStore)
  const sub = useStore(subscriptionStore, (v) => v.sub)
  const last = useRef(state)
  if (state) last.current = state
  const action = (state ?? last.current)?.action ?? "cancel"
  const [reason, setReason] = useState<ChurnReason | null>(null)
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const list = useRef<HTMLDivElement>(null)

  // A fresh question every time it opens: an answer left from last time would be sent unread.
  useEffect(() => {
    if (!state) return
    setReason(null)
    setNote("")
    setBusy(false)
  }, [state])

  const close = () => {
    if (!busy) stopDialogStore.set(null)
  }

  const done = (kind: "cancel" | "suspend", state: string) => {
    const now = subscriptionStore.get().sub
    const until = now ? keepsUntil(now) : null
    const date = until != null ? formatDay(until, lang) : null
    if (kind === "cancel") toast(state === "cancelled" && date ? fill(s.cancelledDone, { date }) : s.cancelledDoneNow, { kind: "success" })
    else toast(date ? fill(s.pausedDone, { date }) : s.pausedDoneNow, { kind: "success" })
  }

  const stop = async (kind: "cancel" | "suspend") => {
    if (!reason || busy) return
    setBusy(true)
    const r = await runSubscriptionAction(stopRequest(kind, reason, note, lang))
    setBusy(false)
    stopDialogStore.set(null)
    if (r.ok) done(kind, r.state)
    else toast(subscriptionErrorText(r.error, s, t), { kind: "error" })
  }

  const remind = async () => {
    if (busy) return
    setBusy(true)
    const r = await runSubscriptionAction({ action: "reminder", on: true, source: "cancel_flow" })
    setBusy(false)
    stopDialogStore.set(null)
    if (r.ok) toast(s.keptDone, { kind: "success" })
    else toast(subscriptionErrorText(r.error, s, t), { kind: "error" })
  }

  const offer = sub ? offerFor(sub, action, reason) : null
  const until = sub ? keepsUntil(sub) : null

  // Arrow keys move along the answers (one tab stop for the group, like the app's other radio groups).
  const keys = (e: React.KeyboardEvent) => {
    const at = reason ? CHURN_REASONS.indexOf(reason) : -1
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (at + step + CHURN_REASONS.length) % CHURN_REASONS.length
    setReason(CHURN_REASONS[next])
    list.current?.querySelectorAll<HTMLElement>("[role=radio]")[next]?.focus()
  }

  return (
    <Dialog open={!!state && !!sub} title={action === "cancel" ? s.cancelTitle : s.pauseTitle} onClose={close} className="stop-sub-dialog">
      {action === "cancel" && until != null && <p className="dialog-text sub-until">{fill(s.activeUntil, { date: formatDay(until, lang) })}</p>}
      <p className="dialog-text">{s.prompt}</p>
      <div className="sub-reasons" role="radiogroup" aria-label={s.prompt} ref={list} onKeyDown={keys}>
        {CHURN_REASONS.map((code, i) => {
          const on = reason === code
          return (
            <button
              type="button"
              key={code}
              role="radio"
              aria-checked={on}
              tabIndex={on || (!reason && i === 0) ? 0 : -1}
              className={`sub-reason ${on ? "on" : ""}`}
              onClick={() => setReason(code)}
            >
              <span className="sub-dot" aria-hidden="true">
                {on && <Check size={11} />}
              </span>
              {s.reasons[code]}
            </button>
          )
        })}
      </div>

      {offer && (
        <div className="sub-offer" aria-live="polite">
          <div className="sub-offer-title">{offer === "remind" ? s.offerRemindTitle : offer === "earlyRemind" ? s.offerEarlyRemindTitle : s.offerPauseTitle}</div>
          <div className="s-hint">{offer === "remind" ? s.offerRemindBody : offer === "earlyRemind" ? s.offerEarlyRemindBody : s.offerPauseBody}</div>
          <button type="button" className="btn" disabled={busy} onClick={() => void (offer === "pause" ? stop("suspend") : remind())}>
            {offer === "pause" ? s.offerPauseCta : s.offerRemindCta}
          </button>
        </div>
      )}

      <label className="field sub-note">
        <span>{s.noteLabel}</span>
        <textarea value={note} rows={3} maxLength={MAX_NOTE_LENGTH} placeholder={s.notePlaceholder} onChange={(e) => setNote(e.target.value.slice(0, MAX_NOTE_LENGTH))} />
        <span className="sub-count" aria-hidden="true">
          {note.length}/{MAX_NOTE_LENGTH}
        </span>
      </label>

      <div className="dialog-actions">
        <button type="button" className="btn" onClick={close} disabled={busy}>
          {s.keep}
        </button>
        <button type="button" className="btn primary danger-fill" disabled={!reason || busy} aria-busy={busy} onClick={() => void stop(action)}>
          {busy ? <span className="spinner small" /> : action === "cancel" ? s.confirmCancel : s.confirmPause}
        </button>
      </div>
    </Dialog>
  )
}
