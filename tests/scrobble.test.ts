import { test } from "node:test"
import assert from "node:assert/strict"
import { LASTFM_MIN_SEC, ListenTracker, scrobbleThreshold } from "../src/lib/scrobble-core.ts"

test("half the song or four minutes, whichever comes first", () => {
  assert.equal(scrobbleThreshold(180), 90)
  assert.equal(scrobbleThreshold(600), 240)
  assert.equal(scrobbleThreshold(0), 240)
  assert.equal(scrobbleThreshold(Number.NaN), 240)
})

/** Plays `key` from `from` for `seconds`, in quarter-second reports. */
function play(tr: ListenTracker, key: string, from: number, seconds: number, duration: number, t0 = 0) {
  const events = []
  for (let i = 0; i <= seconds * 4; i++) events.push(...tr.update({ key, position: from + i / 4, duration, playing: true, now: t0 + i * 250 }))
  return events
}

test("playing now at the start, one listen once enough was heard", () => {
  const tr = new ListenTracker()
  const first = play(tr, "a", 0, 89, 180, 1000)
  assert.deepEqual(first, [{ type: "playingNow", startedAt: 1000 }])
  const more = play(tr, "a", 89.25, 10, 180, 1000 + 89_250)
  assert.deepEqual(more, [{ type: "listen", startedAt: 1000 }])
  // Not twice.
  assert.deepEqual(play(tr, "a", 99.5, 60, 180), [])
})

test("seeking ahead does not count as listening", () => {
  const tr = new ListenTracker()
  play(tr, "a", 0, 10, 180)
  // Jump to near the end: still only ~10 s heard.
  assert.deepEqual(play(tr, "a", 170, 9, 180), [])
})

test("paused time does not count", () => {
  const tr = new ListenTracker()
  play(tr, "a", 0, 50, 180)
  for (let i = 0; i < 400; i++) assert.deepEqual(tr.update({ key: "a", position: 50, duration: 180, playing: false, now: i }), [])
  assert.deepEqual(play(tr, "a", 50, 35, 180), [])
  assert.equal(play(tr, "a", 85.25, 6, 180).filter((e) => e.type === "listen").length, 1)
})

test("another song, or the same song again from the start, is a new listen", () => {
  const tr = new ListenTracker()
  play(tr, "a", 0, 100, 180)
  const b = play(tr, "b", 0, 100, 180)
  assert.deepEqual(b.map((e) => e.type), ["playingNow", "listen"])
  // Repeat one: back to 0 after playing.
  const again = play(tr, "b", 0, 100, 180)
  assert.deepEqual(again.map((e) => e.type), ["playingNow", "listen"])
  // Nothing loaded: nothing.
  assert.deepEqual(tr.update({ key: null, position: 0, duration: 0, playing: false, now: 0 }), [])
})

test("a long song counts after four minutes", () => {
  const tr = new ListenTracker()
  const events = play(tr, "long", 0, 241, 900)
  assert.deepEqual(events.map((e) => e.type), ["playingNow", "listen"])
})

test("Last.fm: a track of 30 seconds or less never counts; an unknown length still does", () => {
  const lf = new ListenTracker({ minDuration: LASTFM_MIN_SEC })
  assert.deepEqual(play(lf, "jingle", 0, 30, 30).map((e) => e.type), ["playingNow"])
  assert.deepEqual(play(lf, "short", 0, 20, 31).map((e) => e.type), ["playingNow", "listen"])
  assert.deepEqual(play(lf, "live", 0, 241, 0).map((e) => e.type), ["playingNow", "listen"])
  // ListenBrainz has no such floor.
  assert.deepEqual(play(new ListenTracker(), "jingle", 0, 30, 30).map((e) => e.type), ["playingNow", "listen"])
})
