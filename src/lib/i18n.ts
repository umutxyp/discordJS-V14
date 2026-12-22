import { createStore, useStore } from "./store"
import en from "../locales/en.json"

/**
 * Interface strings. English (src/locales/en.json) is the source; every other
 * language is a JSON file of the same shape, loaded only when chosen. A key a
 * translation lacks falls back to English, so a missing string never shows
 * as blank.
 *
 * The languages are the same 30 as the Beatra website and bot.
 */

export type Dict = typeof en

export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "tr", name: "Türkçe" },
  { code: "de", name: "Deutsch" },
  { code: "fr", name: "Français" },
  { code: "es", name: "Español" },
  { code: "it", name: "Italiano" },
  { code: "pt", name: "Português" },
  { code: "ru", name: "Русский" },
  { code: "uk", name: "Українська" },
  { code: "pl", name: "Polski" },
  { code: "nl", name: "Nederlands" },
  { code: "sv", name: "Svenska" },
  { code: "no", name: "Norsk" },
  { code: "da", name: "Dansk" },
  { code: "fi", name: "Suomi" },
  { code: "ro", name: "Română" },
  { code: "ja", name: "日本語" },
  { code: "ko", name: "한국어" },
  { code: "zh-CN", name: "简体中文" },
  { code: "zh-TW", name: "繁體中文" },
  { code: "id", name: "Bahasa Indonesia" },
  { code: "ms", name: "Bahasa Melayu" },
  { code: "fil", name: "Filipino" },
  { code: "vi", name: "Tiếng Việt" },
  { code: "th", name: "ไทย" },
  { code: "hi", name: "हिन्दी" },
  { code: "bn", name: "বাংলা" },
  { code: "ur", name: "اردو" },
  { code: "ar", name: "العربية" },
  { code: "fa", name: "فارسی" },
] as const

export type Lang = (typeof LANGUAGES)[number]["code"]
const CODES = LANGUAGES.map((l) => l.code) as readonly string[]
const RTL = new Set(["ar", "fa", "ur"])

const files = import.meta.glob<{ default: Partial<Dict> }>(["../locales/*.json", "!../locales/en.json"])

/** The system language, matched to the closest one we have. */
/** The operating system's languages, read by the Rust side (more reliable than the web view's). */
let osLocales: string[] | null = null
async function loadOsLocales(): Promise<string[]> {
  if (osLocales) return osLocales
  try {
    const { invoke } = await import("@tauri-apps/api/core")
    const list = await invoke<string[]>("system_locales")
    osLocales = Array.isArray(list) ? list.filter((l) => typeof l === "string") : []
  } catch {
    osLocales = []
  }
  return osLocales
}

/** The first of the system's languages that Beatra speaks; English otherwise. */
export function systemLang(): Lang {
  const web = navigator.languages?.length ? navigator.languages : [navigator.language || "en"]
  for (const tag of [...(osLocales ?? []), ...web]) {
    const lower = tag.toLowerCase()
    if (lower.startsWith("zh")) return /tw|hk|mo|hant/.test(lower) ? "zh-TW" : "zh-CN"
    if (lower.startsWith("nb") || lower.startsWith("nn")) return "no"
    if (lower.startsWith("tl")) return "fil"
    const base = lower.split("-")[0]
    const hit = CODES.find((c) => c.toLowerCase() === base)
    if (hit) return hit as Lang
  }
  return "en"
}

export const langStore = createStore<Lang>("en")
const dictStore = createStore<Dict>(en)

function merge(base: Dict, over: Partial<Dict>): Dict {
  const out: any = { ...base }
  for (const [k, v] of Object.entries(over)) {
    if (v == null || v === "") continue
    out[k] = typeof v === "object" && !Array.isArray(v) ? { ...(base as any)[k], ...v } : v
  }
  return out
}

export async function setLanguage(choice: string) {
  const auto = choice === "auto" || !CODES.includes(choice)
  if (auto) await loadOsLocales()
  const lang: Lang = auto ? systemLang() : (choice as Lang)
  let dict = en
  if (lang !== "en") {
    const load = files[`../locales/${lang}.json`]
    if (load) dict = merge(en, (await load()).default)
  }
  dictStore.set(dict)
  langStore.set(lang)
  document.documentElement.lang = lang
  document.documentElement.dir = RTL.has(lang) ? "rtl" : "ltr"
}

export function t(): Dict {
  return dictStore.get()
}

export function useT(): Dict {
  return useStore(dictStore)
}

/** The current language's digits (Persian ۰–۹, Bengali ০–৯…), or null for 0–9. */
let digits: { lang: string; map: string[] | null } = { lang: "", map: null }
function digitMap(): string[] | null {
  const lang = langStore.get()
  if (digits.lang !== lang) {
    let map: string[] | null = null
    try {
      const f = new Intl.NumberFormat(lang, { useGrouping: false })
      const d = Array.from({ length: 10 }, (_, i) => f.format(i))
      map = d[1] === "1" ? null : d
    } catch {
      // An unknown language: plain digits.
    }
    digits = { lang, map }
  }
  return digits.map
}

/** Writes 0–9 in `text` with the language's own digits (times, sizes), as counts already are. */
export function localDigits(text: string): string {
  const map = digitMap()
  return map ? text.replace(/[0-9]/g, (c) => map[Number(c)]) : text
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => {
    const v = values[k]
    // Numbers in the language's own digits, like the counts (plural) are.
    return typeof v === "number" ? localDigits(String(v)) : String(v ?? "")
  })
}

/**
 * The current language's number and plural formatters, made once per
 * language: building an Intl formatter is far slower than using one, and
 * counts and percentages are written on every draw of many rows.
 */
let formatters: { lang: string; count: Intl.NumberFormat; percent: Intl.NumberFormat | null; plural: Intl.PluralRules } | null = null
function formattersFor(lang: string) {
  if (formatters?.lang !== lang) {
    let percent: Intl.NumberFormat | null = null
    try {
      percent = new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 0 })
    } catch {
      // An unknown language: percentages written plainly (formatPercent).
    }
    formatters = { lang, count: new Intl.NumberFormat(lang), percent, plural: new Intl.PluralRules(lang) }
  }
  return formatters
}

/** A number as the app's language writes it (not the system's): 1,234 · 1.234 · ١٬٢٣٤. */
export function formatCount(n: number): string {
  return formattersFor(langStore.get()).count.format(n)
}

/** A percentage as the app's language writes it: 20% · %20 · 20 % · ٢٠٪. */
export function formatPercent(n: number): string {
  let percent: Intl.NumberFormat | null = null
  try {
    percent = formattersFor(langStore.get()).percent
  } catch {
    // An unknown language: written plainly below.
  }
  return percent ? percent.format(n / 100) : `${n}%`
}

/** A count with the right plural form for the current language. */
export function plural(forms: Record<string, string>, count: number): string {
  const f = formattersFor(langStore.get())
  const rule = f.plural.select(count)
  const template = forms[rule] ?? forms.other ?? Object.values(forms)[0] ?? ""
  return fill(template, { count: f.count.format(count) })
}
