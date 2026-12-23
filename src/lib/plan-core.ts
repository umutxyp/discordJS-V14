/**
 * The plan answer from the server, checked field by field (no imports, so the
 * rules can be tested on their own). See lib/plan.ts.
 */

export interface PlanLimits {
  maxBitrateKbps: number | null
  cacheLimitMb: number
  customEq: boolean
  crossfade: boolean
  playlistLimit: number | null
  tracksPerPlaylist: number | null
  /** Sound effects (8D audio, concert hall, karaoke…; src/player/dsp-fx.ts). */
  effects: boolean
  /** Focus mode: the full-screen clock with the song. */
  focusMode: boolean
}

export interface Plan {
  monetized: boolean
  country: string | null
  premium: boolean
  tier: string
  ads: { intervalMinutes: number; firstPlay: boolean } | null
  limits: PlanLimits
  package: { monthly: string; yearly: string; currency: string } | null
  checkoutUrl: string | null
}

export const FREE_FOR_ALL: Plan = {
  monetized: false,
  country: null,
  premium: false,
  tier: "free",
  ads: null,
  limits: { maxBitrateKbps: null, cacheLimitMb: 51200, customEq: true, crossfade: true, playlistLimit: null, tracksPerPlaylist: null, effects: true, focusMode: true },
  package: null,
  checkoutUrl: null,
}

const num = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === "number" ? v : NaN
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : null
}
const price = (v: unknown): string | null => (typeof v === "string" && /^\d{1,4}(\.\d{1,2})?$/.test(v) ? v : null)

/** Checkout happens on beatra.app, in the browser; any other address is refused. */
export function safeCheckoutUrl(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 500) return null
  try {
    const u = new URL(v)
    return u.protocol === "https:" && (u.hostname === "beatra.app" || u.hostname === "www.beatra.app") && !u.port && !u.username ? u.href : null
  } catch {
    return null
  }
}

/** The server's answer, checked field by field; anything odd falls back to "free for all". */
export function parsePlan(raw: any): Plan {
  if (!raw || typeof raw !== "object" || raw.monetized !== true) {
    return { ...FREE_FOR_ALL, premium: raw?.premium === true, tier: typeof raw?.tier === "string" ? raw.tier.slice(0, 20) : "free", country: countryOf(raw) }
  }
  const premium = raw.premium === true
  const l = raw.limits && typeof raw.limits === "object" ? raw.limits : {}
  const pkg = raw.package && typeof raw.package === "object" ? raw.package : null
  const monthly = price(pkg?.monthly)
  const yearly = price(pkg?.yearly)
  const interval = num(raw.ads?.intervalMinutes, 5, 24 * 60)
  return {
    monetized: true,
    country: countryOf(raw),
    premium,
    tier: typeof raw.tier === "string" ? raw.tier.slice(0, 20) : premium ? "standard" : "free",
    ads: !premium && raw.ads && interval ? { intervalMinutes: interval, firstPlay: raw.ads.firstPlay !== false } : null,
    limits: premium
      ? FREE_FOR_ALL.limits
      : {
          maxBitrateKbps: l.maxBitrateKbps === null ? null : num(l.maxBitrateKbps, 32, 512),
          cacheLimitMb: num(l.cacheLimitMb, 256, 51200) ?? 1024,
          customEq: l.customEq === true,
          crossfade: l.crossfade === true,
          playlistLimit: l.playlistLimit === null ? null : num(l.playlistLimit, 0, 100000),
          tracksPerPlaylist: l.tracksPerPlaylist === null ? null : num(l.tracksPerPlaylist, 0, 100000),
          // An older server that does not send these yet: not in the free plan.
          effects: l.effects === true,
          focusMode: l.focusMode === true,
        },
    package: !premium && monthly ? { monthly, yearly: yearly ?? "", currency: typeof pkg?.currency === "string" && /^[A-Z]{3}$/.test(pkg.currency) ? pkg.currency : "USD" } : null,
    checkoutUrl: premium ? null : safeCheckoutUrl(raw.checkoutUrl),
  }
}

function countryOf(raw: any): string | null {
  return typeof raw?.country === "string" && /^[A-Z]{2}$/.test(raw.country) ? raw.country : null
}

