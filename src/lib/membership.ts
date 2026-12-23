import { createStore } from "./store"
import { ipc, errorCode } from "./ipc"
import { langStore } from "./i18n"
import { authStore, isOffline, refreshAuth } from "./app"
import { onWipe } from "./cache"
import { refreshPlan } from "./plan"
import { parseSubscription, subscriptionError, type Subscription, type SubscriptionError, type SubscriptionRequest } from "./membership-core"

export * from "./membership-core"

/**
 * Settings → Premium subscription: the listener's own recurring Premium, as
 * Beatra's server describes it (GET /api/desktop/v1/membership), and the
 * actions on it (POST, the same rules as the website's manage page; the server
 * decides and checks every one). Kept in memory only: billing is always read
 * fresh when Settings opens.
 */

export interface SubscriptionView {
  /** idle: not asked yet (or signed out); loading: asking; ready: answered; error: no answer. */
  status: "idle" | "loading" | "ready" | "error"
  /** The subscription when there is one to manage, otherwise null. */
  sub: Subscription | null
}

export const subscriptionStore = createStore<SubscriptionView>({ status: "idle", sub: null })

onWipe(() => subscriptionStore.set({ status: "idle", sub: null }))
// Another account (or none): nothing of the last one's billing stays.
let owner = authStore.get().user?.id ?? null
authStore.subscribe(() => {
  const id = authStore.get().user?.id ?? null
  if (id === owner) return
  owner = id
  subscriptionStore.set({ status: "idle", sub: null })
})

let asking: Promise<void> | null = null

/** Asks the server again (one request at a time). */
export function refreshSubscription(): Promise<void> {
  if (asking) return asking
  const user = authStore.get().user?.id
  if (!user || isOffline()) {
    subscriptionStore.set((v) => (user ? { ...v, status: v.status === "ready" ? "ready" : "error" } : { status: "idle", sub: null }))
    return Promise.resolve()
  }
  subscriptionStore.set((v) => ({ ...v, status: v.status === "ready" ? "ready" : "loading" }))
  asking = (async () => {
    try {
      const res = await ipc.api("GET", "/api/desktop/v1/membership")
      if (authStore.get().user?.id !== user) return
      if (res.status >= 200 && res.status < 300) subscriptionStore.set({ status: "ready", sub: parseSubscription(res.data) })
      // A server that does not offer this yet: nothing to show, like "not manageable".
      else if (res.status === 404) subscriptionStore.set({ status: "ready", sub: null })
      else subscriptionStore.set((v) => ({ ...v, status: v.status === "ready" ? "ready" : "error" }))
    } catch {
      subscriptionStore.set((v) => ({ ...v, status: v.status === "ready" ? "ready" : "error" }))
    } finally {
      asking = null
    }
  })()
  return asking
}

/** After any change: the subscription, the plan and the account all read again, so the whole app follows. */
async function settle(): Promise<void> {
  await Promise.allSettled([refreshSubscription(), refreshPlan(true), refreshAuth()])
}

export type ActionResult = { ok: true; state: string; already: boolean } | { ok: false; error: SubscriptionError }

/** One action (cancel, pause, resume, the reminder). The server answers in plain codes. */
export async function runSubscriptionAction(request: SubscriptionRequest): Promise<ActionResult> {
  const body = request.action === "cancel" || request.action === "suspend" ? { ...request, locale: request.locale ?? langStore.get() } : request
  let result: ActionResult
  try {
    const res = await ipc.api("POST", "/api/desktop/v1/membership", { body })
    const data = (res.data && typeof res.data === "object" ? res.data : {}) as Record<string, unknown>
    result =
      res.status >= 200 && res.status < 300 && data.ok === true
        ? { ok: true, state: typeof data.state === "string" ? data.state : "", already: data.already === true }
        : { ok: false, error: subscriptionError(res.status, data.error) }
  } catch (err) {
    result = { ok: false, error: subscriptionError(null, errorCode(err)) }
  }
  // Also after a refusal: the subscription may have changed elsewhere (the website, PayPal).
  await settle()
  return result
}

/** Opens PayPal's own page for the payment method (Rust checks it is PayPal's). */
export async function updatePaymentMethod(): Promise<{ ok: true } | { ok: false; error: SubscriptionError }> {
  try {
    const out = await ipc.premiumUpdatePayment()
    if (out.ok) return { ok: true }
    void settle()
    return { ok: false, error: subscriptionError(null, out.error) }
  } catch (err) {
    return { ok: false, error: subscriptionError(null, errorCode(err)) }
  }
}
