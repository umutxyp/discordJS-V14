import { test } from "node:test"
import assert from "node:assert/strict"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { lower, upper } from "../src/lib/text.ts"

test("case folding is the same on a Turkish system", () => {
  assert.equal(lower("IMAGINE"), "imagine")
  assert.equal(lower("İstanbul"), "istanbul")
  assert.equal(lower("ISTANBUL"), "istanbul")
  assert.equal(lower("ılık"), "ılık")
  assert.equal(upper("imagine"), "IMAGINE")
})

test("no case change that follows the system's language", () => {
  const files: string[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.(ts|tsx)$/.test(name) && !p.endsWith(join("lib", "text.ts"))) files.push(p)
    }
  }
  walk("src")
  for (const f of files) assert.doesNotMatch(readFileSync(f, "utf8"), /\.toLocale(Lower|Upper)Case\(\s*\)/, f)
})
