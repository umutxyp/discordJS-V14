import { invoke } from "@tauri-apps/api/core"
import { createStore } from "./store"
import { ipc } from "./ipc"
import { cached, invalidate, onWipe, peek, DAY, MINUTE } from "./cache"
import { langStore } from "./i18n"
import { authStore } from "./app"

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
export const planStore = createStore<Plan>(peek<Plan>(KEY) ?? FREE_FOR_ALL)

onWipe(() => planStore.set(FREE_FOR_ALL))

/** Asks the server again when the saved answer is older than 10 minutes (or always, with `force`). */
export async function refreshPlan(force = false): Promise<Plan> {
  if (force) invalidate(KEY)
  try {
    const plan = await cached(KEY, { fresh: 10 * MINUTE, keep: DAY, persist: true }, async () => {
      const res = await ipc.api("GET", "/api/desktop/v1/plan", { query: { locale: langStore.get() } })
      // A server without Premium mode yet (404) means free for all, like "off".
      if (res.status === 404) return FREE_FOR_ALL
      if (res.status < 200 || res.status >= 300) throw new Error(`http_${res.status}`)
      return parsePlan(res.data)
    })
    planStore.set(plan)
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

// The account says Premium but the saved plan doesn't (bought a moment ago):
// ask the server again rather than show the free plan's limits.
authStore.subscribe(() => {
  if (authStore.get().user?.plan.isPremium && planStore.get().monetized && !planStore.get().premium) void refreshPlan(true)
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
