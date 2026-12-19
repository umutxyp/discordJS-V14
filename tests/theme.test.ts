import { test } from "node:test"
import assert from "node:assert/strict"
import { ACCENTS, accentVars, blendVars, contrast, parseHex, parseStored, pickVivid, presetHex, type AccentVars } from "../src/lib/theme-core.ts"

const hex = (h: string) => parseHex(h)!
// The surfaces accent text sits on (app.css): dark cards and panels, the light sidebar and white.
const DARK = ["#1e1e1e", "#252525", "#2a2a2a", "#2c2c2e"]
const LIGHT = ["#ffffff", "#f7f7f9", "#f0f0f3", "#ececf0"]

function readable(v: AccentVars, label: string) {
  for (const bg of DARK) assert.ok(contrast(hex(v["--accent-text-dark"]), hex(bg)) >= 4.5, `${label}: dark text on ${bg}`)
  for (const bg of LIGHT) assert.ok(contrast(hex(v["--accent-text-light"]), hex(bg)) >= 4.5, `${label}: light text on ${bg}`)
}

test("the Beatra blue is drawn exactly as before", () => {
  const v = accentVars(presetHex("beatra"))
  assert.equal(v["--accent"], "#1f72fe")
  assert.equal(v["--accent-hover"], "#3a85ff")
  assert.equal(v["--accent-text-dark"], "#5aa2ff")
  assert.equal(v["--on-accent"], "#ffffff")
  assert.equal(v["--accent-rgb"], "31, 114, 254")
  readable(v, "beatra")
})

test("every preset: text on a filled accent and accent text meet WCAG AA", () => {
  for (const a of ACCENTS) {
    const v = accentVars(a.hex)
    if (a.id !== "beatra") assert.ok(contrast(hex(v["--accent"]), hex(v["--on-accent"])) >= 4.5, `${a.id} on-accent`)
    readable(v, a.id)
  }
})

test("any cover colour becomes a readable accent", () => {
  for (const c of ["#ffee00", "#00ff00", "#7f7f7f", "#ff0000", "#0000ff", "#3a1d00", "#ff88cc", "#00b3b3", "#123456"]) {
    const v = accentVars(c)
    assert.ok(contrast(hex(v["--accent"]), hex(v["--on-accent"])) >= 4.5, `${c} on-accent`)
    readable(v, c)
  }
})

test("a cover's vivid colour is picked; grey covers give none", () => {
  const px = (rgb: number[], n: number) => Array.from({ length: n }, () => [...rgb, 255]).flat()
  // Mostly dark, a big patch of orange and a speck of blue.
  const orange = pickVivid([...px([10, 10, 10], 600), ...px([240, 120, 30], 300), ...px([20, 60, 250], 10)])
  assert.ok(orange)
  const [r, g, b] = hex(orange!)
  assert.ok(r > g && g > b, orange!)
  assert.equal(pickVivid([...px([128, 128, 128], 500), ...px([250, 250, 250], 300)]), null)
  assert.equal(pickVivid([]), null)
  // See-through pixels don't count.
  assert.equal(pickVivid(Array.from({ length: 400 }, () => [255, 0, 0, 0]).flat()), null)
})

test("gliding between two accents", () => {
  const a = accentVars("#1f72fe")
  const b = accentVars("#d92d20")
  assert.deepEqual(blendVars(a, b, 1), b)
  assert.equal(blendVars(a, b, 0)["--accent"], a["--accent"])
  const mid = blendVars(a, b, 0.5)
  assert.match(mid["--accent"], /^#[0-9a-f]{6}$/)
  assert.equal(mid["--accent-rgb"], hex(mid["--accent"]).join(", "))
})

test("what is kept in localStorage is checked before use", () => {
  assert.equal(parseStored(null), null)
  assert.equal(parseStored("{"), null)
  assert.equal(parseStored(JSON.stringify({ theme: "neon", accent: "beatra" })), null)
  const ok = parseStored(JSON.stringify({ theme: "light", accent: "green", compact: true }))
  assert.equal(ok?.theme, "light")
  assert.equal(ok?.compact, true)
  assert.equal(ok?.vars["--accent"], "#1db954")
  // A value that could break out of a CSS declaration is not used.
  const evil = parseStored(JSON.stringify({ theme: "dark", accent: "artwork", vars: { ...accentVars("#ff0000"), "--accent": "red;}body{display:none" } }))
  assert.equal(evil?.vars["--accent"], "#1f72fe")
})
