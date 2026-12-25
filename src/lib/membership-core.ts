/**
 * The listener's own Premium subscription as Beatra's server describes it
 * (GET /api/desktop/v1/membership), checked field by field, and the rules of
 * Settings → Premium subscription that need no page (no imports, so they can
 * be tested on their own). See lib/membership.ts.
 *
 * The server decides everything: only a real recurring subscription this
 * account pays for comes back as `manageable`. An admin grant, a gift code, a
 * one-time purchase, lifetime, Discord's store or a booster's Premium comes
 * back as `{ manageable: false }`, and the app shows nothing for it.
 *
 * One exception, when the server tells it: Premium paid ahead for a number of
 * months (bank transfer, crypto, a one-time card payment) comes back as
 * `{ manageable: false, prepaid: { tier, paidThrough } }`. Nothing renews, so
 * there is nothing to cancel; the app shows until when it lasts and a way to
 * buy more time. A server that does not send `prepaid` (or sends it for a date
 * already past) gets the old behaviour: nothing shown.
 */

export type SubscriptionState = "active" | "suspended" | "renewal_failed" | "cancelled"

export interface SubscriptionActions {
  suspend: boolean
  resume: boolean
  cancel: boolean
  reminder: boolean
  updatePayment: boolean
}

export interface Subscription {
  tier: "standard" | "plus"
  interval: "monthly" | "yearly"
  state: SubscriptionState
  /** The end of what has been paid for (ms), or null. */
  paidThrough: number | null
  /** The next charge (ms), only while billing runs. */
  nextBillingAt: number | null
  price: { amount: number; currency: string } | null
  memberSince: number | null
  renewalReminder: boolean
  actions: SubscriptionActions
}

/** Premium paid ahead that does not renew by itself (bank transfer, crypto, a one-time payment). */
export interface Prepaid {
  tier: "standard" | "plus"
  /** Where the paid time ends (ms). */
  paidThrough: number
}

/** The same list, in the same order, as the website's cancel question (lib/churn-reasons.ts there). */
export const CHURN_REASONS = [
  "too_expensive",
  "not_using",
  "no_auto_renew",
  "missing_features",
  "technical_issues",
  "switched_alternative",
  "temporary_break",
  "server_inactive",
  "other",
] as const

export type ChurnReason = (typeof CHURN_REASONS)[number]

/** The server refuses a longer note (MAX_NOTE_LENGTH there). */
export const MAX_NOTE_LENGTH = 600

const STATES: readonly string[] = ["active", "suspended", "renewal_failed", "cancelled"]

function time(value: unknown): number | null {
  if (typeof value !== "string" || value.length > 40) return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) && ms > 0 ? ms : null
}

function price(value: unknown): Subscription["price"] {
  if (!value || typeof value !== "object") return null
  const { amount, currency } = value as Record<string, unknown>
  if (typeof amount !== "string" || !/^\d{1,7}(\.\d{1,2})?$/.test(amount)) return null
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) return null
  return { amount: Number(amount), currency }
}

/** The server's answer, or null when there is nothing to manage (or the answer is not one). */
export function parseSubscription(data: unknown): Subscription | null {
  if (!data || typeof data !== "object") return null
  const d = data as Record<string, unknown>
  if (d.manageable !== true) return null
  if (typeof d.state !== "string" || !STATES.includes(d.state)) return null
  const a = (d.actions && typeof d.actions === "object" ? d.actions : {}) as Record<string, unknown>
  const state = d.state as SubscriptionState
  return {
    tier: d.tier === "plus" ? "plus" : "standard",
    interval: d.interval === "yearly" ? "yearly" : "monthly",
    state,
    paidThrough: time(d.paidThrough),
    nextBillingAt: time(d.nextBillingAt),
    price: price(d.price),
    memberSince: time(d.memberSince),
    renewalReminder: d.renewalReminder === true,
    // A button shows only when the server offers it AND the state allows it.
    actions: {
      suspend: a.suspend === true && state === "active",
      resume: a.resume === true && state === "suspended",
      cancel: a.cancel === true && (state === "active" || state === "suspended"),
      reminder: a.reminder === true && (state === "active" || state === "suspended"),
      updatePayment: a.updatePayment === true && (state === "active" || state === "renewal_failed"),
    },
  }
}

/**
 * Prepaid Premium from the same answer, or null. Only beside
 * `manageable: false` (a subscription to manage always wins) and only with a
 * real end date: Premium "until" nothing would be a promise the app can't keep.
 */
export function parsePrepaid(data: unknown): Prepaid | null {
  if (!data || typeof data !== "object") return null
  const d = data as Record<string, unknown>
  if (d.manageable !== false || !d.prepaid || typeof d.prepaid !== "object") return null
  const p = d.prepaid as Record<string, unknown>
  const paidThrough = time(p.paidThrough)
  if (paidThrough == null) return null
  return { tier: p.tier === "plus" ? "plus" : "standard", paidThrough }
}

/** The date prepaid Premium lasts to, when it is still ahead. */
export function prepaidUntil(p: Prepaid | null, now: number = Date.now()): number | null {
  return p && p.paidThrough > now ? p.paidThrough : null
}

/** A week or less left: the moment to offer more time first. */
export function prepaidEndingSoon(p: Prepaid | null, now: number = Date.now()): boolean {
  const until = prepaidUntil(p, now)
  return until != null && until - now <= 7 * 864e5
}

/**
 * Where more time is bought: beatra.app's desktop Premium page, in the app's
 * language (the same page the plan's checkoutUrl points to, which the server
 * leaves out while Premium is active). Opened through Rust, which allows
 * beatra.app only.
 */
export function renewUrl(lang: string): string {
  const locale = /^[a-z]{2,3}(-[A-Z]{2})?$/.test(lang) ? lang : "en"
  return `https://beatra.app/${locale}/desktop/premium?from=app`
}

/** What an action asks of the server (the server checks it all again). */
export type SubscriptionRequest =
  | { action: "cancel" | "suspend"; reason: ChurnReason; note?: string; locale?: string }
  | { action: "resume" }
  | { action: "reminder"; on: boolean; source?: "manage" | "cancel_flow" }

/** The body for a cancel or pause: the note trimmed and capped, left out when empty. */
export function stopRequest(action: "cancel" | "suspend", reason: ChurnReason, note: string, locale: string): SubscriptionRequest {
  const clean = note.replace(/\s+/g, " ").trim().slice(0, MAX_NOTE_LENGTH)
  return { action, reason, ...(clean ? { note: clean } : {}), locale }
}

/**
 * Every way an action can fail, as the message the person reads:
 * the server's codes (app/api/desktop/v1/membership) and the app's own
 * (src-tauri/src/error.rs).
 */
export type SubscriptionError =
  | "notManageable"
  | "notActive"
  | "alreadyCancelled"
  | "reasonRequired"
  | "paypalFailed"
  | "tooMany"
  | "signIn"
  | "offline"
  | "noBrowser"
  | "failed"

export function subscriptionError(status: number | null, code: unknown): SubscriptionError {
  switch (code) {
    case "not_manageable":
      return "notManageable"
    case "not_active":
      return "notActive"
    case "already_cancelled":
      return "alreadyCancelled"
    case "reason_required":
      return "reasonRequired"
    case "paypal_failed":
      return "paypalFailed"
    case "rate_limited":
    case "busy":
      return "tooMany"
    case "unauthorized":
    case "not_signed_in":
      return "signIn"
    case "network":
    case "timeout":
      return "offline"
    case "no_browser":
      return "noBrowser"
  }
  if (status === 429) return "tooMany"
  if (status === 401) return "signIn"
  return "failed"
}

/**
 * The better way out the cancel question offers for an answer, as on the
 * website (CancelReasonModal there): a reminder instead of auto-renewal
 * worries, pausing instead of a break. Only ways the app can take itself
 * (the website's half-price offer and moving to a server plan need its pages).
 */
export type Offer = "remind" | "earlyRemind" | "pause" | null

const PAUSE_REASONS: readonly ChurnReason[] = ["temporary_break", "not_using", "server_inactive", "too_expensive"]
const EARLY_DAYS = 7

export function offerFor(sub: Subscription, action: "cancel" | "suspend", reason: ChurnReason | null, now: number = Date.now()): Offer {
  if (action !== "cancel" || !reason || sub.state !== "active") return null
  const canRemind = sub.actions.reminder && !sub.renewalReminder
  if (reason === "no_auto_renew" && canRemind) return "remind"
  const early = sub.memberSince != null && now - sub.memberSince < EARLY_DAYS * 864e5
  if (early && canRemind && reason !== "technical_issues") return "earlyRemind"
  if (PAUSE_REASONS.includes(reason) && sub.actions.suspend) return "pause"
  return null
}

/** A date in the app's language ("20 January 2027"). */
export function formatDay(ms: number, lang: string): string {
  try {
    return new Intl.DateTimeFormat(lang, { year: "numeric", month: "long", day: "numeric" }).format(ms)
  } catch {
    return new Date(ms).toISOString().slice(0, 10)
  }
}

/** A price in the app's language ("€5.99"). */
export function formatMoney(p: { amount: number; currency: string }, lang: string): string {
  try {
    return new Intl.NumberFormat(lang, { style: "currency", currency: p.currency }).format(p.amount)
  } catch {
    return `${p.amount.toFixed(2)} ${p.currency}`
  }
}

/** The date the person keeps Premium to, when it is still ahead. */
export function keepsUntil(sub: Subscription, now: number = Date.now()): number | null {
  return sub.paidThrough != null && sub.paidThrough > now ? sub.paidThrough : null
}
