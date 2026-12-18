// Checks every translation in src/locales against English: same keys, same
// {placeholders}, and the plural forms each language needs (CLDR rules).
//   node scripts/check-locales.mjs [code …]
import { readFileSync, readdirSync } from "node:fs"

const dir = new URL("../src/locales/", import.meta.url)
const en = JSON.parse(readFileSync(new URL("en.json", dir)))
const wanted = process.argv.slice(2)
const files = readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "en.json" && (!wanted.length || wanted.includes(f.slice(0, -5))))
const holes = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",")
let failed = 0

for (const file of files) {
  const code = file.slice(0, -5)
  const problems = []
  let data
  try {
    data = JSON.parse(readFileSync(new URL(file, dir)))
  } catch (e) {
    console.log(`✗ ${code}: invalid JSON (${e.message})`)
    failed++
    continue
  }
  const walk = (ref, got, path) => {
    for (const [k, v] of Object.entries(ref)) {
      const p = path ? `${path}.${k}` : k
      if (!(k in got)) problems.push(`missing ${p}`)
      else if (typeof v === "object") {
        if (k === "songCount" || k === "listenerCount") {
          const cats = new Intl.PluralRules(code).resolvedOptions().pluralCategories
          for (const c of cats) if (typeof got[k]?.[c] !== "string") problems.push(`${p} needs "${c}" (${cats.join("/")})`)
          for (const c of Object.keys(got[k] ?? {})) if (!cats.includes(c)) problems.push(`${p} has unused "${c}"`)
          for (const c of Object.keys(got[k] ?? {})) if (!String(got[k][c]).includes("{count}")) problems.push(`${p}.${c} lacks {count}`)
        } else walk(v, got[k] ?? {}, p)
      } else {
        if (typeof got[k] !== "string" || !got[k].trim()) problems.push(`empty ${p}`)
        else if (holes(v) !== holes(got[k])) problems.push(`placeholders differ in ${p}: "${got[k]}"`)
      }
    }
    for (const k of Object.keys(got)) if (!(k in ref)) problems.push(`unknown key ${path ? path + "." : ""}${k}`)
  }
  walk(en, data, "")
  if (problems.length) {
    failed++
    console.log(`✗ ${code}\n  ${problems.join("\n  ")}`)
  } else console.log(`✓ ${code}`)
}
if (!files.length) console.log("no translations found")
process.exit(failed ? 1 : 0)
