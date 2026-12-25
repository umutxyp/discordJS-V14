import { beforeEach, test } from "node:test"
import assert from "node:assert/strict"
import { rust, until } from "./helpers/app.ts"
import type { Track } from "../src/lib/types.ts"

// What the app asks Beatra's server for, and when, over a stand-in for Rust.

type Request = { method: string; path: string; body: any }
/** Answers one request, now or once a test lets it. */
let answer: (r: Request) => unknown = () => ({})
rust.on("api_request", async (r: Request) => ({ status: 200, data: (await answer(r)) ?? {} }))
const account = { signedIn: true, offline: false, user: { id: "1", name: null, avatar: null, plan: { tier: "standard", isPremium: true }, links: { premium: "", account: "" } } }
rust.on("auth_status", () => account)
const asked = (method: string, path: string) => rust.calls.filter((c) => c.cmd === "api_request" && c.args.method === method && c.args.path === path)

const { authStore } = await import("../src/lib/app.ts")
const { api } = await import("../src/lib/api.ts")
const { imageUrl } = await import("../src/lib/format.ts")
const { planStore, refreshPlan } = await import("../src/lib/plan.ts")
const { refreshSubscription, runSubscriptionAction, subscriptionStore } = await import("../src/lib/membership.ts")
const { like } = await import("../src/player/player.ts")

const MEMBERSHIP = "/api/desktop/v1/membership"
const PLAN = "/api/desktop/v1/plan"
const membership = (state: string) => ({ manageable: true, tier: "standard", interval: "monthly", state, actions: {} })
const plan = (premium: boolean) => ({ monetized: true, premium, tier: premium ? "standard" : "free" })

/** Something the test lets go of when it wants to. */
function hold() {
  let release = () => {}
  const until = new Promise<void>((r) => (release = r))
  return { until, release }
}

beforeEach(() => {
  rust.calls.length = 0
  answer = () => ({})
  authStore.set({ ...account, ready: true })
})

test("after an action the subscription is asked for again, also with an older question on its way", async () => {
  const early = hold()
  let state = "active"
  answer = async (r) => {
    if (r.path !== MEMBERSHIP) return plan(true)
    if (r.method === "POST") {
      state = "cancelled"
      return { ok: true, state }
    }
    // The first question is answered as things were, and late.
    const now = membership(state)
    if (asked("GET", MEMBERSHIP).length === 1) await early.until
    return now
  }
  const first = refreshSubscription()
  assert.equal(refreshSubscription(), first, "one question at a time")
  const action = runSubscriptionAction({ action: "cancel", reason: "other" })
  await until(() => asked("GET", MEMBERSHIP).length === 2, "the subscription is asked for again")
  assert.deepEqual(await action, { ok: true, state: "cancelled", already: false })
  assert.equal(subscriptionStore.get().sub?.state, "cancelled")
  early.release()
  await first
  assert.equal(subscriptionStore.get().sub?.state, "cancelled", "the late answer does not count")
  // And the next look asks again.
  state = "active"
  await refreshSubscription()
  assert.equal(subscriptionStore.get().sub?.state, "active")
})

test("after an action the plan is asked for again, also with an older question on its way", async () => {
  const early = hold()
  let premium = true
  answer = async (r) => {
    if (r.method === "POST") {
      premium = false
      return { ok: true, state: "cancelled" }
    }
    if (r.path !== PLAN) return membership("active")
    const now = plan(premium)
    if (asked("GET", PLAN).length === 1) await early.until
    return now
  }
  void refreshPlan(true)
  await until(() => asked("GET", PLAN).length === 1, "the plan is asked for")
  const action = runSubscriptionAction({ action: "cancel", reason: "other" })
  await until(() => asked("GET", MEMBERSHIP).length === 1, "the action is done")
  early.release()
  await action
  assert.equal(planStore.get().premium, false)
})

test("a song taken out of a playlist is named to the server, or not at all when it has no id there", async () => {
  await api.removeFromPlaylist("p1", 3, "kJQP7kiw5Fk")
  await api.removeFromPlaylist("p1", 4, null)
  const sent = asked("DELETE", "/api/playlists/p1/tracks").map((c) => JSON.parse(JSON.stringify(c.args.body)))
  assert.deepEqual(sent, [{ trackIndex: 3, expect: "kJQP7kiw5Fk" }, { trackIndex: 4 }])
})

test("a song whose video id the app looked up says so", async () => {
  answer = (r) => (r.path === "/api/web-player/resolve" ? { videoId: "kJQP7kiw5Fk" } : {})
  const song: Track = { videoId: null, trackId: "t1", songId: null, title: "Only on another platform", artist: "Lumen", duration: 200, artwork: null }
  await like(song)
  assert.equal(song.videoId, "kJQP7kiw5Fk")
  assert.equal(song.lookedUp, true)
})

test("pictures: https, the site's own paths and the covers of own files", () => {
  const cover = "localcover://localhost/0123456789abcdef0123456789abcdef"
  assert.equal(imageUrl(cover), cover)
  assert.equal(imageUrl("https://i.ytimg.com/vi/x/hqdefault.jpg"), "https://i.ytimg.com/vi/x/hqdefault.jpg")
  assert.equal(imageUrl("/images/yt/x"), "https://beatra.app/images/yt/x")
  for (const other of ["localcover://localhost/x", "http://example.com/a.jpg", "file:///a.jpg", "javascript:alert(1)", 1, null]) assert.equal(imageUrl(other), null)
})
