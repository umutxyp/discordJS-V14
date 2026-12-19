import { test } from "node:test"
import assert from "node:assert/strict"
import { artistLink, fold, moveItem, nextLikedPage, nextSort, parseSort, playlistLink, songLink, sortToString, totalMinutes, viewOrder } from "../src/lib/collection-core.ts"

const rows = [
  { title: "Şarkı Söylemek Lazım", artist: "Barış Manço", duration: 245 },
  { title: "Afterglow", artist: "Lumen", duration: 0 },
  { title: "ISTANBUL", artist: "Duman", duration: 180 },
  { title: "café del mar", artist: null, duration: 300 },
]

test("the filter ignores accents, letter case and the Turkish dotted and dotless i", () => {
  assert.equal(fold("İSTANBUL"), "istanbul")
  assert.equal(fold("ışık"), "isik")
  assert.equal(fold("  Café  DEL   Mar "), "cafe del mar")
  assert.deepEqual(viewOrder(rows, null, "sarki"), [0])
  assert.deepEqual(viewOrder(rows, null, "istanbul"), [2])
  assert.deepEqual(viewOrder(rows, null, "barış sarkı"), [0])
  assert.deepEqual(viewOrder(rows, null, "CAFE"), [3])
  assert.deepEqual(viewOrder(rows, null, "   "), [0, 1, 2, 3])
})

test("sorting by title, artist and length; songs without one go last", () => {
  assert.deepEqual(viewOrder(rows, { by: "title", dir: 1 }, "", "tr"), [1, 3, 2, 0])
  assert.deepEqual(viewOrder(rows, { by: "duration", dir: 1 }, ""), [2, 0, 3, 1])
  assert.deepEqual(viewOrder(rows, { by: "duration", dir: -1 }, ""), [3, 0, 2, 1])
  assert.deepEqual(viewOrder(rows, { by: "artist", dir: 1 }, "", "en"), [0, 2, 1, 3])
  assert.deepEqual(viewOrder(rows, { by: "artist", dir: -1 }, "", "en"), [1, 2, 0, 3])
})

test("a header click sorts, sorts the other way, then goes back to the list's order", () => {
  let s = nextSort(null, "title")
  assert.deepEqual(s, { by: "title", dir: 1 })
  s = nextSort(s, "title")
  assert.deepEqual(s, { by: "title", dir: -1 })
  assert.equal(nextSort(s, "title"), null)
  assert.deepEqual(nextSort(s, "artist"), { by: "artist", dir: 1 })
  assert.deepEqual(parseSort(sortToString({ by: "duration", dir: -1 })), { by: "duration", dir: -1 })
  assert.equal(parseSort("nonsense"), null)
  assert.equal(parseSort(null), null)
})

test("moving a song to a drop line", () => {
  const list = ["a", "b", "c", "d"]
  assert.deepEqual(moveItem(list, 0, 4), { list: ["b", "c", "d", "a"], to: 3 })
  assert.deepEqual(moveItem(list, 3, 0), { list: ["d", "a", "b", "c"], to: 0 })
  assert.deepEqual(moveItem(list, 1, 3), { list: ["a", "c", "b", "d"], to: 2 })
  assert.equal(moveItem(list, 1, 1), null)
  assert.equal(moveItem(list, 1, 2), null)
  assert.equal(moveItem(list, 9, 0), null)
})

test("total length in minutes", () => {
  assert.equal(totalMinutes(rows), 12)
  assert.equal(totalMinutes([]), 0)
})

test("share links only for the website's ids", () => {
  assert.equal(songLink("64b7f0c2a1d3e4f5a6b7c8d9"), "https://beatra.app/go/song/64b7f0c2a1d3e4f5a6b7c8d9?ref=desktop-share")
  assert.equal(songLink("../evil"), null)
  assert.equal(songLink(null), null)
  assert.equal(playlistLink("64b7f0c2a1d3e4f5a6b7c8d9"), "https://beatra.app/playlist/64b7f0c2a1d3e4f5a6b7c8d9?ref=desktop-share")
  assert.equal(playlistLink("p0"), null)
  assert.equal(artistLink("64b7f0c2a1d3e4f5a6b7c8d9"), "https://beatra.app/artists/64b7f0c2a1d3e4f5a6b7c8d9?ref=desktop-share")
  assert.equal(artistLink("64b7f0c2a1d3e4f5a6b7"), null)
  assert.equal(artistLink(""), null)
})

test("paging liked songs: hasMore, total, or a full page", () => {
  assert.deepEqual(nextLikedPage({ hasMore: true, total: 250 }, 100, 100, 0), { offset: 100 })
  assert.equal(nextLikedPage({ hasMore: false, total: 250 }, 50, 100, 200), null)
  assert.deepEqual(nextLikedPage({ total: 250 }, 100, 100, 100), { offset: 200 })
  assert.equal(nextLikedPage({ total: 200 }, 100, 100, 100), null)
  assert.deepEqual(nextLikedPage({}, 100, 100, 0), { offset: 100 })
  assert.equal(nextLikedPage({}, 60, 100, 0), null)
  assert.equal(nextLikedPage({ hasMore: true }, 0, 100, 0), null)
})
