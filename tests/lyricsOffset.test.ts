import { test } from "node:test"
import assert from "node:assert/strict"
import {
  OFFSETS_MAX,
  cleanOffset,
  getLyricsOffset,
  lyricsOffsetKey,
  nudgeLyricsOffset,
  parseOffsets,
  setLyricsOffset,
  syncedLineAt,
  withOffset,
} from "../src/lib/lyricsOffset.ts"

test("offsets are kept to a tenth of a second, within ±30 s", () => {
  assert.equal(cleanOffset(0.5), 0.5)
  assert.equal(cleanOffset(0.1 + 0.2), 0.3)
  assert.equal(cleanOffset(-45), -30)
  assert.equal(cleanOffset(Number.NaN), 0)
  assert.ok(Object.is(cleanOffset(-0.01), 0))
})

test("the song's key: catalogue id, else video, else its name", () => {
  assert.equal(lyricsOffsetKey({ trackId: "t1", videoId: "v1", title: "A", artist: "B" }), "t1")
  assert.equal(lyricsOffsetKey({ trackId: null, videoId: "v1", title: "A", artist: "B" }), "v1")
  assert.equal(lyricsOffsetKey({ trackId: null, videoId: null, title: "A", artist: null }), "|A")
})

test("at most 500 songs: the ones changed longest ago go first", () => {
  let list: [string, number][] = []
  for (let i = 0; i < OFFSETS_MAX + 20; i++) list = withOffset(list, `s${i}`, 0.5)
  assert.equal(list.length, OFFSETS_MAX)
  assert.equal(list[0][0], "s20")
  // Changed again: newest, so kept longest.
  list = withOffset(list, "s20", 1)
  assert.deepEqual(list[list.length - 1], ["s20", 1])
  assert.equal(list[0][0], "s21")
  // Back to zero: forgotten.
  list = withOffset(list, "s20", 0)
  assert.equal(list.some(([k]) => k === "s20"), false)
})

test("a broken or hand-edited list is cleaned", () => {
  assert.deepEqual(parseOffsets(null), [])
  assert.deepEqual(parseOffsets("{nope"), [])
  assert.deepEqual(parseOffsets('{"a":1}'), [])
  assert.deepEqual(parseOffsets('[["a",1.04],["b","x"],[5,1],["c",0],["a",2],["d",99]]'), [["a", 2], ["d", 30]])
})

test("the sung line moves with the offset", () => {
  const lines = [{ time: 10 }, { time: 20 }, { time: 30 }]
  assert.equal(syncedLineAt(lines, 5), -1)
  assert.equal(syncedLineAt(lines, 20), 1)
  // Lyrics shown 2 s later: at 20 s the first line is still sung.
  assert.equal(syncedLineAt(lines, 20, 2), 0)
  assert.equal(syncedLineAt(lines, 22, 2), 1)
  // Shown earlier.
  assert.equal(syncedLineAt(lines, 19, -1), 1)
  assert.equal(syncedLineAt(null, 19), -1)
})

test("saved per song in localStorage", () => {
  const data = new Map<string, string>()
  ;(globalThis as any).localStorage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) }
  assert.equal(getLyricsOffset("song"), 0)
  nudgeLyricsOffset("song", 0.5)
  nudgeLyricsOffset("song", 0.5)
  assert.equal(getLyricsOffset("song"), 1)
  assert.deepEqual(JSON.parse(data.get("beatra.lyricsOffsets.v1")!), [["song", 1]])
  setLyricsOffset("song", 0)
  assert.equal(getLyricsOffset("song"), 0)
  assert.equal(getLyricsOffset(""), 0)
})
