import { useEffect, useRef, useState } from "react"
import { useStore } from "../lib/store"
import { fill, formatPercent, langStore, useT } from "../lib/i18n"
import { navigate, toast, openLink } from "../lib/app"
import { planStore, refreshPlan, safeCheckoutUrl, showPremium } from "../lib/plan"
import { Page } from "../ui/Shell"
import { Segmented } from "../ui/common"

/**
 * The Premium package, inside the app. It appears only where Premium mode is
 * on for the listener (the server decides, per country). Paying happens on
 * beatra.app in the browser (card, PayPal, bank transfer or crypto, whichever
 * that page offers in the listener's country); the app then notices the new plan
 * by itself (it asks every few seconds while it waits, and when it is focused).
 */
export function Premium() {
  const t = useT()
  const plan = useStore(planStore)
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly")
  const [waiting, setWaiting] = useState(false)
  const waitUntil = useRef(0)

  useEffect(() => {
    void refreshPlan(true)
  }, [])

  // Waiting for the payment: look every 5 s for 15 minutes, and on focus.
  useEffect(() => {
    if (!waiting) return
    const check = async () => {
      const p = await refreshPlan(true)
      if (p.premium) {
        setWaiting(false)
        toast(t.premiumActive)
      } else if (Date.now() > waitUntil.current) setWaiting(false)
    }
    const timer = setInterval(() => void check(), 5000)
    window.addEventListener("focus", check)
    return () => {
      clearInterval(timer)
      window.removeEventListener("focus", check)
    }
  }, [waiting, t])

  if (plan.premium) {
    return (
      <Page title={t.premium}>
        <section className="premium-done">
          <h2>{t.premiumActiveTitle}</h2>
          <p>{t.premiumActiveText}</p>
          <button className="btn primary" onClick={() => navigate({ name: "home" })}>
            {t.home}
          </button>
        </section>
      </Page>
    )
  }

  if (!showPremium(plan) || !plan.package) {
    // Premium mode is off here: nothing to sell.
    return (
      <Page title={t.premium}>
        <section className="premium-done">
          <p>{t.premiumNotNeeded}</p>
        </section>
      </Page>
    )
  }

  const pkg = plan.package
  const hasYearly = !!pkg.yearly
  const chosen = hasYearly ? period : "monthly"
  const amount = chosen === "yearly" ? pkg.yearly : pkg.monthly
  const money = (v: string) => {
    try {
      // In the app's language, not the system's.
      return new Intl.NumberFormat(langStore.get(), { style: "currency", currency: pkg.currency }).format(Number(v))
    } catch {
      return `${v} ${pkg.currency}`
    }
  }
  const saving = hasYearly ? Math.round((1 - Number(pkg.yearly) / (Number(pkg.monthly) * 12)) * 100) : 0

  const perks: [string, string][] = [
    [t.perkNoAds, t.perkNoAdsText],
    [t.perkQuality, t.perkQualityText],
    [t.perkOffline, fill(t.perkOfflineText, { free: formatGb(plan.limits.cacheLimitMb) })],
    [t.perkSound, t.perkSoundText],
    [t.perkEffects, t.perkEffectsText],
    [t.perkFocus, t.perkFocusText],
    [t.perkPlaylists, t.perkPlaylistsText],
    [t.perkEverywhere, t.perkEverywhereText],
  ]

  const buy = () => {
    const url = safeCheckoutUrl(plan.checkoutUrl)
    if (!url) return
    const u = new URL(url)
    u.searchParams.set("period", chosen)
    waitUntil.current = Date.now() + 15 * 60_000
    setWaiting(true)
    openLink(u.href)
  }

  return (
    <Page title={t.premium}>
      <section className="premium">
        <header className="premium-hero">
          <h1>{t.premiumTitle}</h1>
          <p>{t.premiumSubtitle}</p>
        </header>

        <ul className="premium-perks">
          {perks.map(([title, text]) => (
            <li key={title}>
              <span className="perk-check" aria-hidden="true">✓</span>
              <div>
                <b>{title}</b>
                <span>{text}</span>
              </div>
            </li>
          ))}
        </ul>

        <div className="premium-buy">
          {hasYearly && (
            <Segmented
              value={period}
              options={[
                { value: "monthly", label: t.monthly },
                { value: "yearly", label: saving > 0 ? `${t.yearly} · −${formatPercent(saving)}` : t.yearly },
              ]}
              onChange={(v) => setPeriod(v as "monthly" | "yearly")}
            />
          )}
          <div className="premium-price">
            <b>{money(amount)}</b>
            <span>{chosen === "yearly" ? t.perYear : t.perMonth}</span>
          </div>
          <button className="btn primary big" onClick={buy} disabled={waiting}>
            {waiting ? t.waitingForPayment : t.continueToPayment}
          </button>
          <p className="premium-fine">{waiting ? t.waitingForPaymentText : t.premiumFine}</p>
          {waiting && (
            <button className="link-btn" onClick={() => void refreshPlan(true).then((p) => p.premium && toast(t.premiumActive))}>
              {t.checkAgain}
            </button>
          )}
        </div>
      </section>
    </Page>
  )
}

function formatGb(mb: number): string {
  return mb >= 1024 ? `${Math.round((mb / 1024) * 10) / 10} GB` : `${mb} MB`
}
