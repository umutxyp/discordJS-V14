// Which stream the player fetches (src/player/codec.ts).
// Run with `npm test` (Node 22.6+ runs TypeScript directly).

import { test } from "node:test"
import assert from "node:assert/strict"
import { fetchCodec } from "../src/player/codec.ts"
import { FREE_FOR_ALL, parsePlan } from "../src/lib/plan-core.ts"

const premium = parsePlan({ monetized: true, premium: true, tier: "premium", limits: { maxBitrateKbps: null } })
const free = parsePlan({ monetized: true, premium: false, tier: "free", limits: { maxBitrateKbps: 128 } })

test("the native engine fetches Opus only with no bitrate cap", () => {
  assert.equal(fetchCodec({ native: true, nativeOpus: true, maxBitrateKbps: premium.limits.maxBitrateKbps, web: "aac" }), "opus")
  // No Premium mode at all: no cap, the best for everyone.
  assert.equal(fetchCodec({ native: true, nativeOpus: true, maxBitrateKbps: FREE_FOR_ALL.limits.maxBitrateKbps, web: "aac" }), "opus")
  assert.equal(fetchCodec({ native: true, nativeOpus: true, maxBitrateKbps: free.limits.maxBitrateKbps, web: "opus" }), "aac")
})

test("a native engine without Opus (or after an Opus file failed) fetches AAC", () => {
  assert.equal(fetchCodec({ native: true, nativeOpus: false, maxBitrateKbps: null, web: "opus" }), "aac")
})

test("the web engine takes what the web view plays best, whatever the plan", () => {
  assert.equal(fetchCodec({ native: false, nativeOpus: true, maxBitrateKbps: null, web: "aac" }), "aac")
  assert.equal(fetchCodec({ native: false, nativeOpus: false, maxBitrateKbps: 128, web: "opus" }), "opus")
})
