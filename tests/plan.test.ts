import { test } from "node:test"
import assert from "node:assert/strict"
import { FREE_FOR_ALL, parsePlan, safeCheckoutUrl } from "../src/lib/plan-core.ts"

const monetizedFree = {
  monetized: true,
  country: "DE",
  premium: false,
  tier: "free",
  ads: { intervalMinutes: 30, firstPlay: true },
  limits: { maxBitrateKbps: 128, cacheLimitMb: 1024, customEq: false, crossfade: false, playlistLimit: 3, tracksPerPlaylist: 50 },
  package: { monthly: "1.49", yearly: "14.99", currency: "USD" },
  checkoutUrl: "https://beatra.app/en/desktop/premium?from=app",
}

test("Premium mode off means free for all: no ads, no limits, nothing to sell", () => {
  const p = parsePlan({ monetized: false, country: "TR", premium: false, ads: { intervalMinutes: 30 }, package: { monthly: "1.49" }, checkoutUrl: "https://beatra.app/x" })
  assert.equal(p.monetized, false)
  assert.equal(p.ads, null)
  assert.equal(p.package, null)
  assert.equal(p.checkoutUrl, null)
  assert.deepEqual(p.limits, FREE_FOR_ALL.limits)
  assert.equal(p.country, "TR")
})

test("garbage or missing answers fall back to free for all", () => {
  for (const raw of [null, undefined, "x", 42, [], {}, { monetized: "true" }, { monetized: 1 }]) {
    const p = parsePlan(raw)
    assert.equal(p.monetized, false)
    assert.equal(p.ads, null)
    assert.deepEqual(p.limits, FREE_FOR_ALL.limits)
  }
})

test("monetized free account gets ads, limits and the package", () => {
  const p = parsePlan(monetizedFree)
  assert.equal(p.monetized, true)
  assert.deepEqual(p.ads, { intervalMinutes: 30, firstPlay: true })
  assert.equal(p.limits.maxBitrateKbps, 128)
  assert.equal(p.limits.customEq, false)
  assert.equal(p.limits.effects, false)
  assert.equal(p.limits.focusMode, false)
  assert.deepEqual(p.package, { monthly: "1.49", yearly: "14.99", currency: "USD" })
  assert.equal(p.checkoutUrl, "https://beatra.app/en/desktop/premium?from=app")
})

test("Premium accounts never see ads or limits, whatever else the answer says", () => {
  const p = parsePlan({ ...monetizedFree, premium: true, tier: "standard" })
  assert.equal(p.ads, null)
  assert.equal(p.package, null)
  assert.equal(p.checkoutUrl, null)
  assert.deepEqual(p.limits, FREE_FOR_ALL.limits)
})

test("checkout only ever opens on beatra.app over https", () => {
  assert.ok(safeCheckoutUrl("https://beatra.app/tr/desktop/premium"))
  assert.ok(safeCheckoutUrl("https://www.beatra.app/desktop/premium"))
  for (const bad of [
    "http://beatra.app/desktop/premium",
    "https://beatra.app.evil.com/",
    "https://evil.com/?beatra.app",
    "https://beatra.app:8443/",
    "https://user@beatra.app/",
    "javascript:alert(1)",
    "file:///etc/passwd",
    "https://" + "a".repeat(600),
    42,
    null,
  ]) {
    assert.equal(safeCheckoutUrl(bad), null, String(bad))
  }
  assert.equal(parsePlan({ ...monetizedFree, checkoutUrl: "https://evil.com/pay" }).checkoutUrl, null)
})

test("sound effects and focus mode: free for all, in Premium, or when the free plan says so", () => {
  assert.equal(FREE_FOR_ALL.limits.effects, true)
  assert.equal(FREE_FOR_ALL.limits.focusMode, true)
  const premium = parsePlan({ ...monetizedFree, premium: true })
  assert.equal(premium.limits.effects, true)
  assert.equal(premium.limits.focusMode, true)
  const granted = parsePlan({ ...monetizedFree, limits: { ...monetizedFree.limits, effects: true, focusMode: true } })
  assert.equal(granted.limits.effects, true)
  assert.equal(granted.limits.focusMode, true)
  // Anything but true (or an older server that does not send them) leaves them out.
  for (const v of [undefined, null, "true", 1, {}]) {
    const p = parsePlan({ ...monetizedFree, limits: { ...monetizedFree.limits, effects: v, focusMode: v } })
    assert.equal(p.limits.effects, false, String(v))
    assert.equal(p.limits.focusMode, false, String(v))
  }
})

test("out-of-range or wrong-typed numbers are refused", () => {
  const p = parsePlan({
    ...monetizedFree,
    ads: { intervalMinutes: 0.01 },
    limits: { maxBitrateKbps: 99999, cacheLimitMb: -5, customEq: "yes", crossfade: 1, playlistLimit: "3" },
    package: { monthly: "1.49; DROP", currency: "usd" },
  })
  assert.equal(p.ads, null, "a silly interval means no ads rather than constant ads")
  assert.equal(p.limits.maxBitrateKbps, null)
  assert.equal(p.limits.cacheLimitMb, 1024)
  assert.equal(p.limits.customEq, false)
  assert.equal(p.limits.crossfade, false)
  assert.equal(p.limits.playlistLimit, null)
  assert.equal(p.package, null)
})

test("country codes must be two capital letters", () => {
  assert.equal(parsePlan({ ...monetizedFree, country: "de" }).country, null)
  assert.equal(parsePlan({ ...monetizedFree, country: "<script>" }).country, null)
  assert.equal(parsePlan({ ...monetizedFree, country: "DE" }).country, "DE")
})

test("a plan saved by 0.3.19 (no effects or focus mode yet) reads as its plan allows", () => {
  const oldLimits = { maxBitrateKbps: null, cacheLimitMb: 51200, customEq: true, crossfade: true, playlistLimit: null, tracksPerPlaylist: null }
  // Premium: everything, as the server says now.
  const premium = parsePlan({ monetized: true, country: "TR", premium: true, tier: "standard", ads: null, limits: oldLimits, package: null, checkoutUrl: null })
  assert.equal(premium.limits.effects, true)
  assert.equal(premium.limits.focusMode, true)
  // Premium mode off: free for all.
  const off = parsePlan({ ...FREE_FOR_ALL, limits: oldLimits })
  assert.equal(off.limits.effects, true)
  assert.equal(off.limits.focusMode, true)
  // A free account where Premium mode applies: not until the server says so.
  const free = parsePlan({ monetized: true, country: "TR", premium: false, tier: "free", ads: { intervalMinutes: 30, firstPlay: true }, limits: { ...oldLimits, maxBitrateKbps: 128, cacheLimitMb: 1024, customEq: false, crossfade: false }, package: { monthly: "4.99", yearly: "39.99", currency: "USD" }, checkoutUrl: "https://beatra.app/tr/desktop/premium?from=app" })
  assert.equal(free.limits.effects, false)
  assert.equal(free.limits.focusMode, false)
})

test("reading a parsed plan again changes nothing", () => {
  const answers = [
    { monetized: false },
    { monetized: true, country: "DE", premium: true, tier: "plus", limits: {} },
    { monetized: true, country: "US", premium: false, tier: "free", ads: { intervalMinutes: 45, firstPlay: false }, limits: { maxBitrateKbps: 128, cacheLimitMb: 2048, customEq: true, crossfade: false, effects: true, focusMode: false, playlistLimit: 10, tracksPerPlaylist: 200 }, package: { monthly: "4.99", yearly: "39.99", currency: "EUR" }, checkoutUrl: "https://beatra.app/de/desktop/premium?from=app" },
  ]
  for (const raw of answers) {
    const once = parsePlan(raw)
    assert.deepEqual(parsePlan(JSON.parse(JSON.stringify(once))), once)
  }
})
