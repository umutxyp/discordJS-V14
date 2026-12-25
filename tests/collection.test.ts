import { test } from "node:test"
import assert from "node:assert/strict"
import { artistLink, fold, followRows, moveItem, nextLikedPage, nextSort, parseSort, playlistLink, removeSongs, songLink, sortToString, totalMinutes, viewOrder } from "../src/lib/collection-core.ts"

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

// ── Taking songs out of a playlist ───────────────────────────────────────────

const song = (videoId: string | null, title = `Song ${videoId}`) => ({ videoId, title, artist: "Lumen" })
type Song = ReturnType<typeof song> & { lookedUp?: true }

/** A playlist on the server; `checks`: whether it compares the song at a place with the one expected there. */
function server(songs: Song[], checks = true) {
  const now = songs.slice()
  const asked: [number, string | null][] = []
  let reads = 0
  return {
    now,
    asked,
    reads: () => reads,
    async remove(index: number, expect: string | null) {
      asked.push([index, expect])
      if (index >= now.length) throw { status: 400, data: { error: "Invalid track index" } }
      if (checks && expect && now[index].videoId !== expect) throw { status: 409, data: { code: "TRACK_MOVED" } }
      now.splice(index, 1)
    },
    async read() {
      reads++
      return now.slice()
    },
  }
}
const left = (s: { now: Song[] }) => s.now.map((x) => x.videoId ?? x.title)

test("songs are taken out from the last to the first, each named to the server", async () => {
  const rows = ["a", "b", "c", "d"].map((id) => song(id))
  const s = server(rows)
  assert.equal(await removeSongs(rows, [0, 2, 0], s), null)
  assert.deepEqual(left(s), ["b", "d"])
  assert.deepEqual(s.asked, [[2, "c"], [0, "a"]])
  assert.equal(s.reads(), 0)
})

test("a playlist changed elsewhere: the song meant is taken out where it is now, never its neighbour", async () => {
  const rows = ["a", "b", "c", "d"].map((id) => song(id))
  // "a" was removed on the website meanwhile.
  const s = server(rows.slice(1))
  assert.deepEqual(await removeSongs(rows, [1], s), { list: [song("c"), song("d")], stayed: 0 })
  assert.deepEqual(left(s), ["c", "d"])
  // The last place no longer exists.
  const shorter = server(rows.slice(1))
  assert.deepEqual(await removeSongs(rows, [3], shorter), { list: [song("b"), song("c")], stayed: 0 })
  // Several, of which one was still where it was, and one is gone already.
  const more = server([song("x"), ...rows.slice(2)])
  assert.deepEqual(await removeSongs(rows, [1, 2, 3], more), { list: [song("x")], stayed: 0 })
})

test("a song that is there more often than was asked for stays", async () => {
  const rows = ["a", "b", "c"].map((id) => song(id))
  const s = server(["b", "x", "c", "b"].map((id) => song(id)))
  const after = await removeSongs(rows, [1, 2], s)
  assert.equal(after?.stayed, 1)
  assert.deepEqual(left(s), ["b", "x", "b"])
  // Both copies asked for: both go, wherever they are.
  const two = server(["x", "b", "b"].map((id) => song(id)))
  assert.deepEqual(await removeSongs(["b", "x", "b"].map((id) => song(id)), [0, 2], two), { list: [song("x")], stayed: 0 })
})

test("a change made after one that failed or found another list looks its song up first", async () => {
  // Worked out on a list without "a", which the server still has. An older server does not compare.
  const s = server(["a", "b", "c", "d"].map((id) => song(id)), false)
  assert.deepEqual(await removeSongs(["b", "c", "d"].map((id) => song(id)), [1], s, true), { list: ["a", "b", "d"].map((id) => song(id)), stayed: 0 })
  assert.deepEqual(left(s), ["a", "b", "d"])
})

test("after a change that found another list, the page is given the list as it is, also when nothing else moved", async () => {
  // The page went back to b, c, d (the change before said so), and "c" is still to go.
  const rows = ["b", "c", "d"].map((id) => song(id))
  const s = server(rows)
  assert.deepEqual(await removeSongs(rows, [1], s, true), { list: [song("b"), song("d")], stayed: 0 })
  assert.deepEqual(left(s), ["b", "d"])
})

test("a song without a video id on the server is looked up too, and its id from the app is not sent", async () => {
  const rows: Song[] = [song("a"), { ...song("v", "Only on another platform"), lookedUp: true }, song("c")]
  const s = server([song("a"), song(null, "Only on another platform"), song("c")])
  assert.equal(await removeSongs(rows, [1], s), null, "the list was as the app had it")
  assert.deepEqual(s.asked, [[1, null]])
  assert.deepEqual(left(s), ["a", "c"])
  // The same with a row put before it elsewhere.
  const moved = server([song("z"), song("a"), song(null, "Only on another platform"), song("c")])
  assert.deepEqual(await removeSongs(rows, [1], moved), { list: [song("z"), song("a"), song("c")], stayed: 0 })
  assert.deepEqual(left(moved), ["z", "a", "c"])
  // Twice in the list: the one asked for goes.
  const twice = [song(null, "Same"), song("a"), song(null, "Same")]
  const pair = server(twice)
  assert.equal(await removeSongs(twice, [2], pair), null)
  assert.deepEqual(left(pair), ["Same", "a"])
})

test("any other refusal is a failure, and so is a list that moves twice", async () => {
  const rows = ["a", "b"].map((id) => song(id))
  const refused = { ...server(rows), remove: async () => Promise.reject({ status: 403, data: {} }) }
  await assert.rejects(removeSongs(rows, [0], refused), { status: 403 })
  assert.equal(refused.reads(), 0)
  const restless = { ...server(rows), remove: async () => Promise.reject({ status: 409, data: { code: "TRACK_MOVED" } }) }
  await assert.rejects(removeSongs(rows, [0], restless), { status: 409 })
  assert.equal(restless.reads(), 1)
})

test("songs chosen in a list stay chosen when it changes under the choice, never the rows they were in", () => {
  const key = (x: string) => x
  const follow = (before: string, next: string, chosen: number[]) => [...followRows([...before], [...next], new Set(chosen), key)].sort((a, b) => a - b)
  // "a" is gone: c and e are one row further up.
  assert.deepEqual(follow("abcdef", "bcdef", [2, 4]), [1, 3])
  assert.deepEqual(follow("abc", "xabc", [0, 2]), [1, 3])
  // Another order.
  assert.deepEqual(follow("abc", "cba", [0]), [2])
  // Gone itself: let go, not passed on to the next one.
  assert.deepEqual(follow("abc", "ac", [1]), [])
  assert.deepEqual(follow("abc", "", [0, 1, 2]), [])
  // Twice in the list: the one meant, and one when only one is left.
  assert.deepEqual(follow("abab", "xabab", [2]), [3])
  assert.deepEqual(follow("aba", "ba", [0, 2]), [1])
  // Nothing moved: the same choice, so nothing is drawn again.
  const chosen = new Set([1])
  assert.equal(followRows([..."abc"], [..."abcd"], chosen, key), chosen)
  assert.equal(followRows([..."abc"], [..."cba"], new Set<number>(), key).size, 0)
})
