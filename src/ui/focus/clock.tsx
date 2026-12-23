import { memo, useEffect, useMemo, useState } from "react"
import { useStore } from "../../lib/store"
import { langStore, type Lang } from "../../lib/i18n"
import { appVisibility } from "../../lib/visibility"

/**
 * Focus mode's clock: the time as the app's language writes it (12 or 24
 * hours, its own digits) and the date, drawn again once a minute, on the
 * minute. Two faces: plain digits with a softly pulsing colon, and flip
 * cards that turn over when the minute changes.
 */

function formats(lang: Lang) {
  const make = (options: Intl.DateTimeFormatOptions) => {
    try {
      return new Intl.DateTimeFormat(lang, options)
    } catch {
      return new Intl.DateTimeFormat(undefined, options)
    }
  }
  return {
    time: make({ hour: "numeric", minute: "2-digit" }),
    flip: make({ hour: "2-digit", minute: "2-digit" }),
    date: make({ weekday: "long", day: "numeric", month: "long" }),
  }
}

export interface TimeParts {
  hour: string
  /** What stands between the hour and the minutes (":" or "."). */
  sep: string
  minute: string
  /** AM/PM or its like, null in a 24-hour language. */
  period: string | null
  /** The language puts it before the time (Korean, Chinese…). */
  periodFirst: boolean
}

export function timeParts(format: Intl.DateTimeFormat, now: Date): TimeParts {
  const parts = format.formatToParts(now)
  const hourAt = parts.findIndex((p) => p.type === "hour")
  const minuteAt = parts.findIndex((p) => p.type === "minute")
  const periodAt = parts.findIndex((p) => p.type === "dayPeriod")
  const sep =
    parts
      .slice(hourAt + 1, minuteAt)
      .map((p) => p.value)
      .join("")
      .trim() || ":"
  return {
    hour: parts[hourAt]?.value ?? "",
    sep,
    minute: parts[minuteAt]?.value ?? "",
    period: periodAt >= 0 ? parts[periodAt].value.trim() : null,
    periodFirst: periodAt >= 0 && periodAt < hourAt,
  }
}

const toNextMinute = (d: Date) => 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 30

/** The current minute: a new Date once a minute, on the minute, and when the window shows again. */
export function useMinute(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer = 0
    const tick = () => {
      const d = new Date()
      setNow((was) => (was.getMinutes() === d.getMinutes() && was.getHours() === d.getHours() && was.getDate() === d.getDate() ? was : d))
      clearTimeout(timer)
      timer = window.setTimeout(tick, toNextMinute(d))
    }
    timer = window.setTimeout(tick, toNextMinute(new Date()))
    // Timers wait while the window is hidden, and the system's clock may have moved meanwhile.
    const onVisibility = () => {
      if (!appVisibility.hidden) tick()
    }
    appVisibility.addEventListener("visibilitychange", onVisibility)
    return () => {
      clearTimeout(timer)
      appVisibility.removeEventListener("visibilitychange", onVisibility)
    }
  }, [])
  return now
}

export function useClockFormats() {
  const lang = useStore(langStore)
  return useMemo(() => formats(lang), [lang])
}

/** Plain digits: hours, a softly pulsing colon, minutes, AM/PM smaller on its side. */
export const DigitalClock = memo(function DigitalClock({ now }: { now: Date }) {
  const f = useClockFormats()
  const p = timeParts(f.time, now)
  return (
    <time dateTime={now.toISOString()} className={`focus-time ${p.periodFirst ? "period-first" : ""}`}>
      <span className="focus-digits">
        {p.hour}
        <span className="focus-colon">{p.sep}</span>
        {p.minute}
      </span>
      {p.period && <span className="focus-period">{p.period}</span>}
    </time>
  )
})

/**
 * One split-flap card. When its value changes the old top leaf falls over
 * the hinge, darkening as it turns from the light, and the new bottom leaf
 * lands after it with a small bounce, its shadow passing over the halves
 * under it (CSS animations, restarted by their key); still, it simply shows
 * the new value.
 */
function FlipCard({ value, still, children }: { value: string; still: boolean; children?: React.ReactNode }) {
  const [state, setState] = useState({ value, prev: value, turn: 0 })
  if (state.value !== value) setState({ value, prev: state.value, turn: state.turn + 1 })
  const turning = state.turn > 0 && !still
  return (
    <div className="flip-card">
      <div className="flip-half top">
        <span>{value}</span>
      </div>
      <div className="flip-half bottom">
        <span>{turning ? state.prev : value}</span>
      </div>
      {turning && (
        <div key={state.turn} className="flip-turn">
          {/* The leaf's shadow: over the new top as it uncovers it, over the old bottom as it falls onto it. */}
          <div className="flip-shade top" />
          <div className="flip-shade bottom" />
          <div className="flip-half top leaf">
            <span>{state.prev}</span>
          </div>
          <div className="flip-half bottom leaf">
            <span>{value}</span>
          </div>
        </div>
      )}
      <div className="flip-hinge">
        <i />
        <i />
      </div>
      {children}
    </div>
  )
}

export const FlipClock = memo(function FlipClock({ now, still }: { now: Date; still: boolean }) {
  const f = useClockFormats()
  const p = timeParts(f.flip, now)
  return (
    <time dateTime={now.toISOString()} className="flip-clock">
      <FlipCard value={p.hour} still={still}>
        {p.period && <span className="flip-period">{p.period}</span>}
      </FlipCard>
      <FlipCard value={p.minute} still={still} />
    </time>
  )
})

export const DateLine = memo(function DateLine({ now }: { now: Date }) {
  const f = useClockFormats()
  return <div className="focus-date">{f.date.format(now)}</div>
})
