import { test } from "node:test"
import assert from "node:assert/strict"
import {
  CHURN_REASONS,
  MAX_NOTE_LENGTH,
  formatDay,
  formatMoney,
  keepsUntil,
  offerFor,
  parseSubscription,
  stopRequest,
  subscriptionError,
  type Subscription,
} from "../src/lib/membership-core.ts"

const NOW = Date.parse("2026-12-23T12:00:00Z")

const answer = (over: Record<string, unknown> = {}) => ({
  manageable: true,
  tier: "plus",
  interval: "monthly",
  state: "active",
  paidThrough: "2027-01-20T00:00:00.000Z",
  nextBillingAt: "2027-01-20T10:00:00.000Z",
  price: { amount: "5.99", currency: "EUR" },
  memberSince: "2026-06-01T00:00:00.000Z",
  renewalReminder: false,
  actions: { suspend: true, resume: false, cancel: true, reminder: true, updatePayment: true },
  ...over,
})

test("nothing to manage: the server's no, a wrong answer, or no answer", () => {
  assert.equal(parseSubscription({ manageable: false }), null)
  // Whatever else comes along, manageable:false wins.
  assert.equal(parseSubscription({ ...answer(), manageable: false }), null)
  assert.equal(parseSubscription({ ...answer(), manageable: "true" }), null)
  assert.equal(parseSubscription(null), null)
  assert.equal(parseSubscription("yes"), null)
  assert.equal(parseSubscription(answer({ state: "expired" })), null)
  assert.equal(parseSubscription(answer({ state: "lifetime" })), null)
})

test("a subscription, field by field", () => {
  const sub = parseSubscription(answer())!
  assert.deepEqual(sub, {
    tier: "plus",
    interval: "monthly",
    state: "active",
    paidThrough: Date.parse("2027-01-20T00:00:00.000Z"),
    nextBillingAt: Date.parse("2027-01-20T10:00:00.000Z"),
    price: { amount: 5.99, currency: "EUR" },
    memberSince: Date.parse("2026-06-01T00:00:00.000Z"),
    renewalReminder: false,
    actions: { suspend: true, resume: false, cancel: true, reminder: true, updatePayment: true },
  })
  const odd = parseSubscription(answer({ tier: "ultra", interval: "weekly", paidThrough: "soon", price: { amount: "1e9", currency: "EUR" }, renewalReminder: "yes" }))!
  assert.equal(odd.tier, "standard")
  assert.equal(odd.interval, "monthly")
  assert.equal(odd.paidThrough, null)
  assert.equal(odd.price, null)
  assert.equal(odd.renewalReminder, false)
  assert.equal(parseSubscription(answer({ price: { amount: "5", currency: "eur" } }))!.price, null)
})

test("a button needs the server's yes and a state that allows it", () => {
  const all = { suspend: true, resume: true, cancel: true, reminder: true, updatePayment: true }
  assert.deepEqual(parseSubscription(answer({ state: "suspended", actions: all }))!.actions, { suspend: false, resume: true, cancel: true, reminder: true, updatePayment: false })
  assert.deepEqual(parseSubscription(answer({ state: "cancelled", actions: all }))!.actions, { suspend: false, resume: false, cancel: false, reminder: false, updatePayment: false })
  assert.deepEqual(parseSubscription(answer({ state: "renewal_failed", actions: all }))!.actions, { suspend: false, resume: false, cancel: false, reminder: false, updatePayment: true })
  assert.deepEqual(parseSubscription(answer({ actions: { suspend: "true" } }))!.actions, { suspend: false, resume: false, cancel: false, reminder: false, updatePayment: false })
  assert.equal(parseSubscription(answer({ actions: null }))!.actions.cancel, false)
})

test("the reasons are the website's, in its order", () => {
  assert.deepEqual([...CHURN_REASONS], ["too_expensive", "not_using", "no_auto_renew", "missing_features", "technical_issues", "switched_alternative", "temporary_break", "server_inactive", "other"])
  assert.equal(MAX_NOTE_LENGTH, 600)
})

test("cancel and pause bodies: the note trimmed, capped, left out when empty", () => {
  assert.deepEqual(stopRequest("cancel", "other", "  too \n\n loud  ", "tr"), { action: "cancel", reason: "other", note: "too loud", locale: "tr" })
  assert.deepEqual(stopRequest("suspend", "temporary_break", "   ", "en"), { action: "suspend", reason: "temporary_break", locale: "en" })
  const long = stopRequest("cancel", "other", "x".repeat(900), "en")
  assert.equal(long.action === "cancel" && long.note?.length, MAX_NOTE_LENGTH)
})

test("every failure has a message", () => {
  assert.equal(subscriptionError(409, "not_manageable"), "notManageable")
  assert.equal(subscriptionError(409, "not_active"), "notActive")
  assert.equal(subscriptionError(409, "already_cancelled"), "alreadyCancelled")
  assert.equal(subscriptionError(400, "reason_required"), "reasonRequired")
  assert.equal(subscriptionError(502, "paypal_failed"), "paypalFailed")
  assert.equal(subscriptionError(429, "rate_limited"), "tooMany")
  assert.equal(subscriptionError(429, undefined), "tooMany")
  assert.equal(subscriptionError(401, "unauthorized"), "signIn")
  assert.equal(subscriptionError(null, "not_signed_in"), "signIn")
  assert.equal(subscriptionError(null, "busy"), "tooMany")
  assert.equal(subscriptionError(null, "network"), "offline")
  assert.equal(subscriptionError(null, "timeout"), "offline")
  assert.equal(subscriptionError(null, "no_browser"), "noBrowser")
  assert.equal(subscriptionError(400, "invalid_request"), "failed")
  assert.equal(subscriptionError(500, { toString: () => "x" }), "failed")
})

test("the better way out an answer has, as the website offers it", () => {
  const sub = parseSubscription(answer())!
  assert.equal(offerFor(sub, "cancel", null, NOW), null)
  assert.equal(offerFor(sub, "suspend", "too_expensive", NOW), null)
  assert.equal(offerFor(sub, "cancel", "no_auto_renew", NOW), "remind")
  assert.equal(offerFor({ ...sub, renewalReminder: true }, "cancel", "no_auto_renew", NOW), null)
  assert.equal(offerFor(sub, "cancel", "temporary_break", NOW), "pause")
  assert.equal(offerFor(sub, "cancel", "too_expensive", NOW), "pause")
  assert.equal(offerFor(sub, "cancel", "technical_issues", NOW), null)
  assert.equal(offerFor(sub, "cancel", "other", NOW), null)
  // In the first week, any answer but a technical one: keep it and be told before the charge.
  const fresh: Subscription = { ...sub, memberSince: NOW - 2 * 864e5 }
  assert.equal(offerFor(fresh, "cancel", "other", NOW), "earlyRemind")
  assert.equal(offerFor(fresh, "cancel", "technical_issues", NOW), null)
  // Paused: nothing to pause, no reminder to offer from the cancel question.
  const paused = parseSubscription(answer({ state: "suspended", actions: { resume: true, cancel: true, reminder: true } }))!
  assert.equal(offerFor(paused, "cancel", "temporary_break", NOW), null)
})

test("dates and prices in the app's language", () => {
  assert.equal(formatDay(Date.parse("2027-01-20T12:00:00Z"), "en"), "January 20, 2027")
  assert.match(formatDay(Date.parse("2027-01-20T12:00:00Z"), "tr"), /20 Ocak 2027/)
  assert.equal(formatMoney({ amount: 5.99, currency: "EUR" }, "en"), "€5.99")
  assert.match(formatMoney({ amount: 5.99, currency: "EUR" }, "de"), /5,99\s€/)
  // A language tag Intl does not take still gives something readable.
  assert.equal(formatMoney({ amount: 5, currency: "USD" }, "??"), "5.00 USD")
})

test("Premium kept until: only a date still ahead", () => {
  const sub = parseSubscription(answer())!
  assert.equal(keepsUntil(sub, NOW), Date.parse("2027-01-20T00:00:00.000Z"))
  assert.equal(keepsUntil(sub, Date.parse("2027-02-01T00:00:00Z")), null)
  assert.equal(keepsUntil({ ...sub, paidThrough: null }, NOW), null)
})
