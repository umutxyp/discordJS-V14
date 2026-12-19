import { test } from "node:test"
import assert from "node:assert/strict"
import { MATCHED, UNCERTAIN, bareTitle, classify, matchKey, normalize, scoreCandidate, searchQuery, similarity, splitArtists } from "../src/lib/import/match.ts"
import { runPool } from "../src/lib/import/pool.ts"
import type { Candidate, SourceTrack } from "../src/lib/import/types.ts"

const src = (artist: string, title: string, duration = 0, album?: string): SourceTrack => (album ? { artist, title, duration, album } : { artist, title, duration })
let n = 0
const cand = (artist: string, title: string, duration: number, videoType = "ATV"): Candidate => ({ videoId: `vid${String(n++).padStart(8, "0")}`, artist, title, duration, videoType })

test("normalizing", () => {
  assert.equal(normalize("Beyoncé & JAY-Z"), "beyonce and jay z")
  assert.equal(normalize("ŞIMARIK"), "simarik")
  assert.equal(normalize("Şımarık"), "simarik")
  assert.equal(normalize("Guns N' Roses"), "guns n roses")
  assert.equal(normalize("Sigur Rós — Hoppípolla!"), "sigur ros hoppipolla")
  assert.equal(normalize("夜に駆ける"), "夜に駆ける")
  assert.equal(normalize("Straße"), "strasse")
})

test("titles without what only describes the recording", () => {
  assert.equal(bareTitle("Get Lucky (feat. Pharrell Williams & Nile Rodgers)"), "Get Lucky")
  assert.equal(bareTitle("Bohemian Rhapsody - Remastered 2011"), "Bohemian Rhapsody")
  assert.equal(bareTitle("Hotel California - Live"), "Hotel California")
  assert.equal(bareTitle("Blinding Lights [Official Video]"), "Blinding Lights")
  assert.equal(bareTitle("Stronger ft. Someone"), "Stronger")
  // Brackets that are part of the name stay.
  assert.equal(bareTitle("(I Can't Get No) Satisfaction"), "(I Can't Get No) Satisfaction")
  assert.equal(bareTitle("Part 1 - The Beginning"), "Part 1 - The Beginning")
})

test("artists and the search words", () => {
  assert.deepEqual(splitArtists("Daft Punk, Pharrell Williams & Nile Rodgers"), ["daft punk", "pharrell williams", "nile rodgers"])
  assert.deepEqual(splitArtists("Luis Fonsi feat. Daddy Yankee"), ["luis fonsi", "daddy yankee"])
  assert.equal(searchQuery(src("Daft Punk, Pharrell Williams", "Get Lucky (feat. Pharrell Williams)")), "Daft Punk Get Lucky")
  assert.equal(searchQuery(src("", "Levitating")), "Levitating")
  // A version the source asks for stays in the words.
  assert.equal(searchQuery(src("Eagles", "Hotel California - Live")), "Eagles Hotel California - Live")
  assert.equal(searchQuery(src("Nirvana", "About a Girl (Live) [MTV Unplugged]")), "Nirvana About a Girl Live MTV Unplugged")
  assert.equal(matchKey(src("Tarkan", "Şımarık", 237)), matchKey(src("TARKAN", "Simarik", 238)))
})

test("similarity", () => {
  assert.equal(similarity("get lucky", "get lucky"), 1)
  assert.ok(similarity("get lucky", "get lucky radio edit") >= 0.85)
  assert.ok(similarity("get lucky", "lose yourself") < 0.3)
  assert.ok(similarity("夜に駆ける", "夜に駆けるa") > 0.8)
  assert.equal(similarity("", "x"), 0)
})

test("the label's own upload wins over covers, karaoke and the wrong length", () => {
  const s = src("Daft Punk, Pharrell Williams, Nile Rodgers", "Get Lucky (feat. Pharrell Williams & Nile Rodgers)", 369)
  const real = cand("Daft Punk, Pharrell Williams & Nile Rodgers", "Get Lucky (feat. Pharrell Williams and Nile Rodgers)", 370)
  const r = classify(s, [
    cand("Raga, SAMBATA", "Got Lucky", 202),
    cand("Leo", "Get Lucky (Metal Cover)", 209),
    cand("Sunfly Karaoke", "Get Lucky Originally Performed By Daft Punk (Karaoke Version)", 255),
    cand("Daft Punk", "Get Lucky (Radio Edit)", 248),
    real,
  ])
  assert.equal(r.status, "matched")
  assert.equal(r.candidates[0].videoId, real.videoId)
  assert.ok(r.score >= MATCHED)
  assert.ok(r.candidates.length <= 5)
})

test("a video named 'Artist - Title' by someone else's channel", () => {
  const s = src("Tarkan", "Şımarık", 237)
  const omv = cand("Tarkan", "Sımarık", 192, "OMV")
  const ugc = cand("Some Channel", "TARKAN - ŞIMARIK (Official Audio)", 238, "UGC")
  const r = classify(s, [omv, ugc])
  // Right length, and the artist is in the title: taken.
  assert.equal(r.candidates[0].videoId, ugc.videoId)
  assert.equal(r.status, "matched")
})

test("a length off by more than 10% is never taken without asking", () => {
  const s = src("Queen", "Bohemian Rhapsody", 354)
  const r = classify(s, [cand("Queen", "Bohemian Rhapsody", 420)])
  assert.equal(r.status, "uncertain")
  assert.ok(r.score < MATCHED && r.score >= UNCERTAIN)
})

test("someone else's song of the same name asks", () => {
  const s = src("Sezen Aksu", "Gece Gölgenin Rahatına Bak", 0)
  const r = classify(s, [cand("Çağatay Akman", "Gece Gölgenin Rahatına Bak", 164)])
  assert.equal(r.status, "uncertain")
})

test("nothing like it: not found", () => {
  const s = src("Nobody Artist Xyz", "Some Obscure Song That Doesnt Exist", 200)
  assert.equal(classify(s, [cand("Citizen Soldier", "Words That Don't Exist", 183)]).status, "notfound")
  assert.equal(classify(s, []).status, "notfound")
  assert.equal(classify(s, []).score, 0)
})

test("versions the source asked for", () => {
  const live = src("Eagles", "Hotel California - Live", 0)
  const studio = cand("Eagles", "Hotel California", 391)
  const onStage = cand("Eagles", "Hotel California (Live on MTV, 1994)", 430, "OMV")
  assert.equal(classify(live, [studio, onStage]).candidates[0].videoId, onStage.videoId)
  // Without "live" in the source, the studio take.
  assert.equal(classify(src("Eagles", "Hotel California", 391), [onStage, studio]).candidates[0].videoId, studio.videoId)
  const acoustic = src("Artist", "Song (Acoustic)", 200)
  assert.ok(scoreCandidate(acoustic, cand("Artist", "Song (Acoustic Version)", 200)) > scoreCandidate(acoustic, cand("Artist", "Song", 200)))
})

test("no artist in the source: the title and length decide", () => {
  const r = classify(src("", "Levitating", 203), [cand("Dua Lipa", "Levitating", 204), cand("Someone", "Levitating (Sped Up)", 160)])
  assert.equal(r.status, "matched")
  assert.equal(r.candidates[0].artist, "Dua Lipa")
})

test("the same video twice is one candidate", () => {
  const c = cand("Queen", "Bohemian Rhapsody", 355)
  assert.equal(classify(src("Queen", "Bohemian Rhapsody", 354), [c, { ...c }, c]).candidates.length, 1)
})

test("the pool: a few at a time, in order, stops when asked", async () => {
  let running = 0
  let most = 0
  const started: number[] = []
  const rests: number[] = []
  await runPool(
    10,
    async (i) => {
      started.push(i)
      running++
      most = Math.max(most, running)
      await new Promise((r) => setTimeout(r, 2))
      running--
    },
    { concurrency: 3, pauseMs: 100, sleep: async (ms) => void rests.push(ms) },
  )
  assert.deepEqual(started, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  assert.equal(most, 3)
  assert.ok(rests.length >= 7 && rests.every((ms) => ms >= 100 && ms <= 150))

  const stop = new AbortController()
  const done: number[] = []
  await runPool(
    100,
    async (i) => {
      done.push(i)
      if (i === 4) stop.abort()
    },
    { concurrency: 2, signal: stop.signal },
  )
  assert.ok(done.length <= 6, `stopped soon after the abort (${done.length})`)

  const errors: number[] = []
  const ok: number[] = []
  await runPool(
    4,
    async (i) => {
      if (i % 2) throw new Error("x")
      ok.push(i)
    },
    { concurrency: 1 },
    (i) => errors.push(i),
  )
  assert.deepEqual(ok, [0, 2])
  assert.deepEqual(errors, [1, 3])
})
