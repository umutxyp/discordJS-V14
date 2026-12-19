import { useEffect, useRef, useState } from "react"
import { getVersion } from "@tauri-apps/api/app"
import { useStore } from "../lib/store"
import { fill, useT, LANGUAGES } from "../lib/i18n"
import { ipc } from "../lib/ipc"
import { formatBytes } from "../lib/format"
import { authStore, loadSettings, navigate, settingsStore, updateSettings, toast, openLink } from "../lib/app"
import { planStore, showPremium } from "../lib/plan"
import type { CacheInfo } from "../lib/types"
import { EQ_FREQUENCIES, EQ_PRESETS } from "../player/engine"
import { Page } from "../ui/Shell"
import { Art, Segmented, Switch, VSlider } from "../ui/common"
import { RELEASES_URL, checkForUpdates, restartToUpdate, updateStore, type UpdateStatus } from "../lib/update"

const REPO = "https://github.com/umutxyp/beatra-player"

export function Settings() {
  const t = useT()
  const s = useStore(settingsStore)
  const user = useStore(authStore, (a) => a.user)
  const plan = useStore(planStore)
  const limits = plan.limits
  /** A feature the plan leaves out, with a way to Premium when it is on sale here. */
  const lockNote = showPremium(plan) ? (
    <button className="premium-lock" onClick={() => navigate({ name: "premium" })}>
      {t.premiumBadge}
    </button>
  ) : null
  const [cache, setCache] = useState<CacheInfo | null>(null)
  const [version, setVersion] = useState("")
  const [repairing, setRepairing] = useState(false)
  const update = useStore(updateStore)
  const discord = useDiscordStatus(!!s?.discordPresence)

  useEffect(() => {
    void ipc.cacheInfo().then(setCache, () => {})
    void getVersion().then(setVersion, () => {})
  }, [])

  if (!s)
    return (
      <Page title={t.settings}>
        <div className="empty">
          <p>{t.somethingWrong}</p>
          <button type="button" className="btn" onClick={() => void loadSettings().catch(() => {})}>
            {t.retry}
          </button>
        </div>
      </Page>
    )

  const presetOptions = Object.keys(EQ_PRESETS).map((k) => ({ value: k, label: t.presets[k as keyof typeof t.presets] }))
  const setBand = (i: number, v: number) => {
    const bands = s.eqBands.slice()
    bands[i] = v
    // Saved once the knob rests; the sound follows at once.
    void updateSettings({ eqBands: bands, eqPreset: "custom" }, { debounce: 300 })
  }

  return (
    <Page title={t.settings}>
      <div className="settings">
        <h1 className="page-title">{t.settings}</h1>

        {user && (
          <section className="settings-group">
            <h2>{t.account}</h2>
            <div className="settings-card">
              <div className="setting">
                <Art className="avatar" src={user.avatar} round name={user.name} />
                <div className="s-text">
                  <div style={{ fontWeight: 650 }}>{user.name}</div>
                  <div className="s-hint">
                    {t.signedInAs}
                    {plan.premium || user.plan.isPremium ? ` · ${t.premium}` : plan.monetized ? ` · ${t.free}` : ""}
                  </div>
                </div>
                {showPremium(plan) && (
                  <button className="btn primary" onClick={() => navigate({ name: "premium" })}>
                    {t.getPremium}
                  </button>
                )}
              </div>
              <div className="setting">
                <div className="s-text">
                  <div>{t.privacyData}</div>
                  <div className="s-hint">{t.privacyDataHint}</div>
                </div>
                <button className="btn" onClick={() => navigate({ name: "user", id: user.id })}>
                  {t.viewMyProfile}
                </button>
                <button className="btn" onClick={() => navigate({ name: "privacy" })}>
                  {t.open}
                </button>
              </div>
              <div className="setting">
                <div className="s-text" />
                <button className="btn danger" onClick={() => void ipc.signOut()}>
                  {t.signOut}
                </button>
              </div>
            </div>
          </section>
        )}

        <section className="settings-group">
          <h2>{t.audio}</h2>
          <div className="settings-card">
            <div className="setting">
              <div className="s-text">
                <div>{t.normalize}</div>
                <div className="s-hint">{t.normalizeHint}</div>
              </div>
              <Switch label={t.normalize} on={s.normalize} onChange={(v) => void updateSettings({ normalize: v })} />
            </div>
            <div className="setting">
              <div className="s-text">{t.crossfade}</div>
              {limits.crossfade ? (
                <>
                  <span style={{ color: "var(--text-2)", minWidth: 90, textAlign: "right" }}>{s.crossfadeSec ? `${s.crossfadeSec} ${t.seconds}` : t.crossfadeOff}</span>
                  <input className="range" type="range" min={0} max={12} step={1} value={s.crossfadeSec} style={{ "--pct": `${(s.crossfadeSec / 12) * 100}%` } as React.CSSProperties} onChange={(e) => void updateSettings({ crossfadeSec: Number(e.target.value) })} />
                </>
              ) : (
                lockNote ?? <span style={{ color: "var(--text-2)" }}>{t.crossfadeOff}</span>
              )}
            </div>
            <div className="setting">
              <div className="s-text">{t.equalizer}</div>
              <Switch label={t.equalizer} on={s.eqEnabled} onChange={(v) => void updateSettings({ eqEnabled: v })} />
            </div>
            <div className={s.eqEnabled ? "" : "disabled-block"}>
              <div className="setting" style={{ borderTop: "1px solid var(--hair)" }}>
                <div className="s-text">{t.preset}</div>
                <select
                  value={s.eqPreset in EQ_PRESETS ? s.eqPreset : "custom"}
                  onChange={(e) => {
                    const bands = EQ_PRESETS[e.target.value]
                    if (bands) void updateSettings({ eqPreset: e.target.value, eqBands: bands.slice() })
                  }}
                  className="select"
                >
                  {presetOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                  {!(s.eqPreset in EQ_PRESETS) && <option value="custom">{t.presets.custom}</option>}
                </select>
              </div>
              {!limits.customEq && (
                <div className="setting">
                  <div className="s-hint">{t.customEqPremium}</div>
                  {lockNote}
                </div>
              )}
              <div className={`eq ${limits.customEq ? "" : "disabled-block"}`} aria-disabled={!limits.customEq}>
                {EQ_FREQUENCIES.map((f, i) => (
                  <div className="band" key={f}>
                    <span>{s.eqBands[i] > 0 ? "+" : ""}{s.eqBands[i]}</span>
                    <VSlider label={`${f} Hz`} value={s.eqBands[i] ?? 0} min={-12} max={12} disabled={!limits.customEq} onChange={(v) => setBand(i, v)} />
                    <span>{f >= 1000 ? `${f / 1000}k` : f}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="settings-group">
          <h2>{t.storage}</h2>
          <div className="settings-card">
            <div className="setting">
              <div className="s-text">
                <div>{t.cacheSize}</div>
                <div className="s-hint">{t.cacheHint}</div>
                {cache && <div className="s-hint">{fill(t.cacheUsed, { used: formatBytes(cache.usedBytes), limit: formatBytes(cache.limitBytes), count: cache.count })}</div>}
              </div>
              <Segmented
                value={String(s.cacheLimitMb)}
                options={[1024, 2048, 5120, 10240, 20480]
                  .filter((mb) => mb <= Math.max(limits.cacheLimitMb, 1024))
                  .map((mb) => ({ value: String(mb), label: formatBytes(mb * 1024 * 1024) }))}
                onChange={(v) => void updateSettings({ cacheLimitMb: Number(v) }).then(() => ipc.cacheInfo().then(setCache)).catch(() => {})}
              />
            </div>
            <div className="setting">
              <div className="s-text" />
              <button
                className="btn"
                onClick={() =>
                  void ipc.cacheClear().then(
                    (c) => setCache(c),
                    () => toast(t.somethingWrong),
                  )
                }
              >
                {t.clearCache}
              </button>
            </div>
          </div>
        </section>

        <section className="settings-group">
          <h2>{t.general}</h2>
          <div className="settings-card">
            <div className="setting">
              <div className="s-text">{t.language}</div>
              <select className="select" value={s.language} onChange={(e) => void updateSettings({ language: e.target.value })}>
                <option value="auto">{t.languageAuto}</option>
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="setting">
              <div className="s-text">
                <div>{t.closeToTray}</div>
                <div className="s-hint">{t.closeToTrayHint}</div>
              </div>
              <Switch label={t.closeToTray} on={s.closeToTray} onChange={(v) => void updateSettings({ closeToTray: v })} />
            </div>
            <div className="setting">
              <div className="s-text">{t.notifications}</div>
              <Switch label={t.notifications} on={s.notifications} onChange={(v) => void updateSettings({ notifications: v })} />
            </div>
            <div className="setting">
              <div className="s-text">{t.miniOnTop}</div>
              <Switch label={t.miniOnTop} on={s.miniOnTop} onChange={(v) => void updateSettings({ miniOnTop: v })} />
            </div>
            <div className="setting">
              <div className="s-text">{t.launchAtLogin}</div>
              <Switch label={t.launchAtLogin} on={s.launchAtLogin} onChange={(v) => void updateSettings({ launchAtLogin: v })} />
            </div>
            {discord?.available && (
              <div className="setting">
                <div className="s-text">
                  <div>{t.discordPresence}</div>
                  <div className="s-hint">{t.discordPresenceHint}</div>
                  {s.discordPresence && (
                    <div className="s-hint" aria-live="polite">
                      {discord.connected ? t.discordConnected : t.discordNotRunning}
                    </div>
                  )}
                </div>
                <Switch label={t.discordPresence} on={s.discordPresence} onChange={(v) => void updateSettings({ discordPresence: v })} />
              </div>
            )}
          </div>
        </section>

        <section className="settings-group">
          <h2>{t.updates}</h2>
          <div className="settings-card">
            <div className="setting">
              <div className="s-text">
                <div>{t.autoUpdate}</div>
                <div className="s-hint">{t.autoUpdateHint}</div>
              </div>
              <Switch label={t.autoUpdate} on={s.autoUpdate} onChange={(v) => void updateSettings({ autoUpdate: v })} />
            </div>
            <div className="setting">
              <div className="s-text">
                <div>{fill(t.updateCurrent, { version })}</div>
                <div className="s-hint" aria-live="polite">{updateLine(update, t)}</div>
              </div>
              {update?.phase === "ready" ? (
                <button className="btn primary" onClick={() => void restartToUpdate()}>
                  {t.updateRestart}
                </button>
              ) : update?.phase === "error" ? (
                <button className="btn" onClick={() => openLink(RELEASES_URL)}>
                  {t.updateDownloadPage}
                </button>
              ) : (
                <button className="btn" disabled={update?.phase === "checking" || update?.phase === "downloading"} onClick={() => void checkForUpdates()}>
                  {t.checkUpdates}
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="settings-group">
          <h2>{t.troubleshooting}</h2>
          <div className="settings-card">
            <div className="setting">
              <div className="s-text">
                <div>{t.developerMode}</div>
                <div className="s-hint">{t.developerModeHint}</div>
              </div>
              <Switch label={t.developerMode} on={s.developerMode} onChange={(v) => void updateSettings({ developerMode: v })} />
            </div>
            {s.developerMode && <DevLog />}
            <div className="setting">
              <div className="s-text">
                <div>{t.repairTitle}</div>
                <div className="s-hint">{t.repairHint}</div>
              </div>
              <button
                className="btn"
                disabled={repairing}
                onClick={() => {
                  setRepairing(true)
                  ipc.repairRestart().catch(() => {
                    setRepairing(false)
                    toast(t.somethingWrong)
                  })
                }}
              >
                {t.repairButton}
              </button>
            </div>
          </div>
        </section>

        <section className="settings-group">
          <h2>{t.about}</h2>
          <div className="settings-card">
            <div className="setting">
              <img className="about-mark" src="/brand-wave.png" alt="" draggable={false} />
              <div className="s-text">
                <div style={{ fontWeight: 650 }}>Beatra</div>
                <div className="s-hint">
                  {t.version} {version} · {t.openSource}
                </div>
              </div>
              <button className="btn" onClick={() => openLink(REPO)}>
                {t.viewSource}
              </button>
            </div>
          </div>
        </section>
      </div>
    </Page>
  )
}

/** Whether this build offers Discord Rich Presence, and (while it is on) whether Discord is connected. */
function useDiscordStatus(on: boolean) {
  const [status, setStatus] = useState<{ available: boolean; connected: boolean } | null>(null)
  useEffect(() => {
    let alive = true
    const refresh = () => void ipc.discordStatus().then((s) => alive && setStatus(s), () => {})
    refresh()
    // Connecting takes a moment, and Discord may be opened or closed meanwhile.
    const timer = on ? window.setInterval(() => document.visibilityState === "visible" && refresh(), 3000) : undefined
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [on])
  return status
}

/** The diagnostic log, newest at the bottom, refreshed while it is on screen. */
function DevLog() {
  const t = useT()
  const [text, setText] = useState("")
  const box = useRef<HTMLPreElement>(null)

  const refresh = () =>
    ipc.devLogs().then((next) => {
      const el = box.current
      // Follow new lines only when already at the bottom: reading older ones is not interrupted.
      const atBottom = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 24
      setText(next)
      if (atBottom) requestAnimationFrame(() => box.current && (box.current.scrollTop = box.current.scrollHeight))
    }, () => {})

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh()
    }, 2000)
    return () => clearInterval(timer)
  }, [])

  const copy = async () => {
    try {
      await copyText(await ipc.devLogs())
      toast(t.devLogsCopied)
    } catch {
      toast(t.somethingWrong)
    }
  }

  return (
    <>
      <div className="setting">
        <div className="s-text">
          <div className="s-hint">{t.devLogsHint}</div>
        </div>
        <button className="btn" onClick={() => void copy()}>
          {t.devLogsCopy}
        </button>
        <button className="btn" onClick={() => void ipc.devLogsClear().then(refresh, () => toast(t.somethingWrong))}>
          {t.devLogsClear}
        </button>
      </div>
      <div className="setting">
        <pre className="devlog" ref={box} tabIndex={0} aria-label={t.developerMode}>
          {text}
        </pre>
      </div>
    </>
  )
}

/** The clipboard API, or the older way where the web view does not offer it. */
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return
  } catch {
    // Falls through to the older way.
  }
  const area = document.createElement("textarea")
  area.value = text
  area.setAttribute("readonly", "")
  area.style.position = "fixed"
  area.style.opacity = "0"
  document.body.appendChild(area)
  area.select()
  const ok = document.execCommand("copy")
  area.remove()
  if (!ok) throw new Error("copy failed")
}

function updateLine(u: UpdateStatus | null, t: ReturnType<typeof useT>): string {
  switch (u?.phase) {
    case "checking":
      return t.updateChecking
    case "upToDate":
      return t.updateUpToDate
    case "downloading":
      return fill(t.updateDownloading, { version: u.version ?? "", percent: u.progress != null ? `${Math.round(u.progress * 100)}%` : "" }).trim()
    case "ready":
      return fill(t.updateReadyTitle, { version: u.version ?? "" })
    case "error":
      return u.error === "network" ? t.updateFailedNetwork : t.updateFailedText
    default:
      return ""
  }
}
