import { test } from "node:test"
import assert from "node:assert/strict"
import { catalogueId, playReport, type Listening } from "../src/lib/play-report-core.ts"
import type { Track } from "../src/lib/types.ts"

const song: Track = { videoId: "dQw4w9WgXcQ", trackId: null, songId: null, title: "Song", artist: "Band", duration: 213, artwork: null }
const listening = (over: Partial<Listening> = {}): Listening => ({ id: "p1", track: song, seconds: 95.6, loop: false, notForMe: false, ...over })

test("the catalogue id is sent only when it is an ObjectId", () => {
  assert.equal(catalogueId({ trackId: "64B0C1D2E3F4A5B6C7D8E9F0", songId: null }), "64b0c1d2e3f4a5b6c7d8e9f0")
  assert.equal(catalogueId({ trackId: null, songId: "64b0c1d2e3f4a5b6c7d8e9f0" }), "64b0c1d2e3f4a5b6c7d8e9f0")
  // trackId first (the id Beatra's song links use); a bad one gives way to a good songId.
  assert.equal(catalogueId({ trackId: "aaaaaaaaaaaaaaaaaaaaaaaa", songId: "bbbbbbbbbbbbbbbbbbbbbbbb" }), "aaaaaaaaaaaaaaaaaaaaaaaa")
  assert.equal(catalogueId({ trackId: "spotify:123", songId: "bbbbbbbbbbbbbbbbbbbbbbbb" }), "bbbbbbbbbbbbbbbbbbbbbbbb")
  assert.equal(catalogueId({ trackId: "64b0c1d2e3f4a5b6c7d8e9f", songId: "x" }), null)
  assert.equal(catalogueId({ trackId: null, songId: null }), null)
})

test("a finished play, a skip, and a quit", () => {
  const done = playReport(listening(), "finished", 213, "s1")!
  assert.deepEqual(done, {
    id: "p1",
    videoId: "dQw4w9WgXcQ",
    title: "Song",
    artist: "Band",
    duration: 213,
    listenSec: 96,
    skipped: false,
    skipPosition: 213,
    sessionId: "s1",
    radio: false,
    songId: null,
    loop: false,
    notForMe: false,
  })
  assert.equal(playReport(listening(), "skipped", 40.4, "s1")!.skipped, true)
  assert.equal(playReport(listening(), "skipped", 40.4, "s1")!.skipPosition, 40)
  // Quitting is not a skip: the song counts as heard up to there.
  assert.equal(playReport(listening(), "quit", 40, "s1")!.skipped, false)
  assert.equal(playReport(listening(), "finished", Number.NaN, "s1")!.skipPosition, 0)
})

test("nothing is reported for the listener's own files, an unresolved song, or under a second", () => {
  assert.equal(playReport(listening({ track: { ...song, videoId: null, localId: "abc" } }), "finished", 10, "s1"), null)
  // Even a local file that somehow carries a video id.
  assert.equal(playReport(listening({ track: { ...song, localId: "abc" } }), "finished", 10, "s1"), null)
  assert.equal(playReport(listening({ track: { ...song, videoId: null } }), "finished", 10, "s1"), null)
  assert.equal(playReport(listening({ track: null }), "finished", 10, "s1"), null)
  assert.equal(playReport(listening({ seconds: 0.9 }), "skipped", 1, "s1"), null)
  assert.equal(playReport(listening({ seconds: Number.NaN }), "skipped", 1, "s1"), null)
})

test("radio, catalogue song, loop and not for me travel with the play", () => {
  const r = playReport(listening({ track: { ...song, radio: true, trackId: "64b0c1d2e3f4a5b6c7d8e9f0" }, loop: true }), "finished", 213, "s1")!
  assert.equal(r.radio, true)
  assert.equal(r.songId, "64b0c1d2e3f4a5b6c7d8e9f0")
  assert.equal(r.loop, true)
  // "Not for me" goes with the skip it caused; a song that ended meanwhile was not skipped.
  assert.equal(playReport(listening({ notForMe: true }), "skipped", 30, "s1")!.notForMe, true)
  assert.equal(playReport(listening({ notForMe: true }), "finished", 213, "s1")!.notForMe, false)
  assert.equal(playReport(listening({ notForMe: true }), "quit", 30, "s1")!.notForMe, false)
  assert.equal(playReport(listening({ track: { ...song, artist: null } }), "finished", 1, "s1")!.artist, "")
})
