import { test } from "node:test"
import assert from "node:assert/strict"
import { FOLLOWABLE_ID, isoTime, parseRelease, parseReleases, releaseNotification } from "../src/lib/releases-core.ts"
import type { Release } from "../src/lib/types.ts"

const image = (v: unknown) => (typeof v === "string" && v.startsWith("https://") ? v : null)
const raw = (extra: Record<string, unknown> = {}) => ({
  deezerAlbumId: "302127",
  title: "Discovery",
  type: "album",
  artistId: "0123456789abcdef01234567",
  artistName: "Daft Punk",
  releaseDate: "2026-12-18T00:00:00.000Z",
  artwork: "https://beatra.app/img/x.jpg",
  ...extra,
})

test("a release from the server: checked field by field", () => {
  assert.deepEqual(parseRelease(raw(), image), {
    id: "302127",
    title: "Discovery",
    type: "album",
    artistId: "0123456789abcdef01234567",
    artistName: "Daft Punk",
    releaseDate: "2026-12-18T00:00:00.000Z",
    artwork: "https://beatra.app/img/x.jpg",
  })
  assert.equal(parseRelease(raw({ isNew: true }), image)?.isNew, true)
  assert.equal(parseRelease(raw({ artwork: "javascript:alert(1)" }), image)?.artwork, null)
  // Control characters and runs of spaces in names become one space.
  assert.equal(parseRelease(raw({ title: "  Daft\u0000  Punk\n Live " }), image)?.title, "Daft Punk Live")
  for (const bad of [
    { deezerAlbumId: "../x" },
    { deezerAlbumId: "" },
    { type: "compile" },
    { artistId: "abc" },
    { title: "   " },
    { artistName: null },
    { releaseDate: "yesterday" },
    { releaseDate: "2026-12-18" },
  ]) {
    assert.equal(parseRelease(raw(bad), image), null, JSON.stringify(bad))
  }
  assert.equal(parseRelease(null, image), null)
  assert.deepEqual(parseReleases("x", image), [])
  assert.equal(parseReleases(Array.from({ length: 80 }, () => raw()), image).length, 50)
})

test("only catalogue artists can be followed; times are ISO only", () => {
  assert.ok(FOLLOWABLE_ID.test("0123456789abcdef01234567"))
  for (const bad of ["", "a0", "0123456789ABCDEF01234567", "0123456789abcdef012345678"]) assert.ok(!FOLLOWABLE_ID.test(bad))
  assert.equal(isoTime("2026-12-20T06:00:00.000Z"), "2026-12-20T06:00:00.000Z")
  for (const bad of [null, 1734000000000, "2026-12-20", "not a date", `2026-12-20T06:00:00.${"0".repeat(40)}Z`]) assert.equal(isoTime(bad), null)
})

const words = { many: "New from artists you follow", one: "New from {artist}", more: "+{count} more" }
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k]))
const rel = (artistName: string, title: string): Release => ({ id: "1", title, type: "single", artistId: "0123456789abcdef01234567", artistName, releaseDate: "2026-12-18T00:00:00.000Z", artwork: null })

test("one notification for everything new", () => {
  assert.equal(releaseNotification([], words, fill), null)
  assert.deepEqual(releaseNotification([rel("Duman", "Yeni Şarkı")], words, fill), { title: "New from Duman", body: "Yeni Şarkı" })
  assert.deepEqual(releaseNotification([rel("A", "One"), rel("B", "Two")], words, fill), { title: "New from artists you follow", body: "A – One\nB – Two" })
  const five = releaseNotification([rel("A", "1"), rel("B", "2"), rel("C", "3"), rel("D", "4"), rel("E", "5")], words, fill)
  assert.equal(five?.body, "A – 1\nB – 2\nC – 3\n+2 more")
})
