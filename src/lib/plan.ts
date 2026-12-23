import { invoke } from "@tauri-apps/api/core"
import { createStore } from "./store"
import { ipc } from "./ipc"
import { cached, onWipe, peek, DAY, MINUTE } from "./cache"
import { langStore } from "./i18n"
import { authStore, isOffline, onBackOnline, refreshAuth } from "./app"

/**
 * What the listener's plan allows, as Beatra's server decides it
 * (GET /api/desktop/v1/plan): whether Premium mode is on for them (per
 * country, set in the admin panel), whether they have Premium, ads, limits,
 * and the package to buy.
 *
 * The server enforces what matters (ads, account limits); the app follows the
 * same answer so nobody meets a wall the server would put up. Until an answer
 * arrives, or when the server has none, everything is free: Premium mode off
 * means no Premium, no ads and no limits anywhere in the app.
 */

import { FREE_FOR_ALL, parsePlan, type Plan } from "./plan-core"

export { FREE_FOR_ALL, parsePlan, safeCheckoutUrl, type Plan, type PlanLimits } from "./plan-core"

const KEY = "plan"
// A plan saved by an earlier version may lack limits added since (effects and
// focus mode came in 0.3.20): it is read again by the same rules as a fresh
// answer, so a missing switch follows the plan (on with Premium, or where
// Premium mode is off) instead of reading as "not allowed".
const revive = (saved: Plan | undefined): Plan | undefined => (saved && typeof saved === "object" ? parsePlan(saved) : undefined)

export const planStore = createStore<Plan>(revive(peek<Plan>(KEY)) ?? FREE_FOR_ALL)

onWipe(() => planStore.set(FREE_FOR_ALL))

/** Asks the server again when the saved answer is older than 10 minutes (or always, with `force`). */
export async function refreshPlan(force = false): Promise<Plan> {
  // Offline there is no one to ask: the saved plan stands (and a check every
  // few seconds, from the Premium page, would only fail).
  if (isOffline()) return planStore.get()
  // Forced: the server is asked now; the saved answer stays until a new one
  // comes (offline it is kept, cache.ts), instead of being thrown away first.
  const policy = force ? { fresh: 0, keep: 0, persist: true } : { fresh: 10 * MINUTE, keep: DAY, persist: true }
  try {
    const asked = authStore.get().user?.id
    const plan = await cached(KEY, policy, async () => {
      const res = await ipc.api("GET", "/api/desktop/v1/plan", { query: { locale: langStore.get() } })
      // A server without Premium mode yet (404) means free for all, like "off".
      const fresh = res.status === 404 ? FREE_FOR_ALL : res.status >= 200 && res.status < 300 ? parsePlan(res.data) : null
      if (!fresh) throw new Error(`http_${res.status}`)
      // The answer shows at once, also when it arrives in the background
      // after a saved one was returned (cache.ts: kept while revalidating).
      // (Not if the account changed meanwhile: a signed-out one's plan stays out.)
      if (authStore.get().user?.id === asked) planStore.set(fresh)
      return fresh
    })
    planStore.set(revive(plan) ?? FREE_FOR_ALL)
  } catch {
    /* keep what we have */
  }
  return planStore.get()
}

/**
 * Whether to show anything about Premium at all: never to an account that has
 * it, even while the saved plan still says otherwise.
 */
export const showPremium = (p: Plan = planStore.get()) =>
  p.monetized && !p.premium && !authStore.get().user?.plan.isPremium && !!p.package && !!p.checkoutUrl

// Back online: a purchase made meanwhile shows at once.
onBackOnline(() => void refreshPlan(true))

// The account says Premium but the saved plan doesn't (bought a moment ago):
// ask the server again rather than show the free plan's limits.
authStore.subscribe(() => {
  if (authStore.get().user?.plan.isPremium && planStore.get().monetized && !planStore.get().premium) void refreshPlan(true)
})

// The other way round: Premium ended (or began) and the plan already knows,
// but the account the sidebar shows is from earlier. It is read again, at
// most every 5 minutes, so an ended Premium shows as ended (and the Premium
// page comes back) without waiting for the next start.
let accountAsked = 0
planStore.subscribe(() => {
  const plan = planStore.get()
  const user = authStore.get().user
  if (!plan.monetized || !user || plan.premium === user.plan.isPremium || Date.now() - accountAsked < 5 * MINUTE) return
  accountAsked = Date.now()
  void refreshAuth()
})

// The audio quality cap lives in Rust, where streams are chosen.
let appliedCap: number | null | undefined
planStore.subscribe(() => {
  const cap = planStore.get().limits.maxBitrateKbps
  if (cap === appliedCap) return
  appliedCap = cap
  void invoke("set_quality_cap", { kbps: cap }).catch(() => {})
})
void invoke("set_quality_cap", { kbps: planStore.get().limits.maxBitrateKbps }).catch(() => {})
