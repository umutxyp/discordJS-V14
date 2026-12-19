import { test } from "node:test"
import assert from "node:assert/strict"
import { ATTESTED_CLIENTS, PLAIN_CLIENT, clientOrder, isPlainUrl, pickAudio, type Candidate } from "../src/extractor/pick.ts"

const AAC_LC = 'audio/mp4; codecs="mp4a.40.2"'
const HE_AAC = 'audio/mp4; codecs="mp4a.40.5"'
const OPUS = 'audio/webm; codecs="opus"'

function f(itag: number, mime: string, kbps: number, extra: Partial<Candidate> = {}): Candidate {
  return { itag, mime, bitrate: kbps * 1000, contentLength: kbps * 26_000, usable: true, drc: false, original: null, ...extra }
}

// What YouTube's visionOS client answered for a music video (December 2026).
const plainSet = [f(139, HE_AAC, 50), f(140, AAC_LC, 130), f(249, OPUS, 49), f(250, OPUS, 65), f(251, OPUS, 136)]

test("the plain client comes first, the attested ones after it, in their order", () => {
  assert.deepEqual(clientOrder(), [PLAIN_CLIENT, ...ATTESTED_CLIENTS])
  assert.deepEqual(clientOrder(null), [PLAIN_CLIENT, ...ATTESTED_CLIENTS])
})

test("a client whose URL was refused is left out once", () => {
  assert.deepEqual(clientOrder(PLAIN_CLIENT), [...ATTESTED_CLIENTS])
  assert.deepEqual(clientOrder("YTMUSIC"), [PLAIN_CLIENT, "MWEB", "WEB"])
  assert.deepEqual(clientOrder("SOMETHING_ELSE"), [PLAIN_CLIENT, ...ATTESTED_CLIENTS])
})

test("plain URLs: https on googlevideo, nothing left to transform", () => {
  assert.ok(isPlainUrl("https://rr7---sn-abc.googlevideo.com/videoplayback?expire=1797719320&itag=140"))
  assert.ok(!isPlainUrl("https://rr7---sn-abc.googlevideo.com/videoplayback?expire=1&itag=140&n=abcdef"))
  assert.ok(!isPlainUrl("https://rr7---sn-abc.googlevideo.com/videoplayback?s=xyz"))
  assert.ok(!isPlainUrl("http://rr7---sn-abc.googlevideo.com/videoplayback"))
  assert.ok(!isPlainUrl("https://googlevideo.com.evil.example/videoplayback"))
  assert.ok(!isPlainUrl("https://www.youtube.com/videoplayback"))
  assert.ok(!isPlainUrl(""))
  assert.ok(!isPlainUrl(undefined))
  assert.ok(!isPlainUrl("not a url"))
})

test("AAC means itag 140 (AAC-LC), never HE-AAC the native engine cannot decode", () => {
  assert.equal(pickAudio(plainSet, { prefer: "aac", maxKbps: 0 })?.itag, 140)
  // A cap only HE-AAC fits: AAC-LC all the same.
  assert.equal(pickAudio(plainSet, { prefer: "aac", maxKbps: 64 })?.itag, 140)
  // No AAC-LC at all: HE-AAC rather than nothing.
  assert.equal(pickAudio([f(139, HE_AAC, 50), f(251, OPUS, 136)], { prefer: "aac", maxKbps: 0 })?.itag, 139)
  // No AAC at all: nothing (the player asked for AAC because it can play nothing else).
  assert.equal(pickAudio([f(251, OPUS, 136)], { prefer: "aac", maxKbps: 0 }), null)
})

test("Opus: the best that fits the cap; AAC when there is no Opus", () => {
  assert.equal(pickAudio(plainSet, { prefer: "opus", maxKbps: 0 })?.itag, 251)
  assert.equal(pickAudio(plainSet, { prefer: "opus", maxKbps: 128 })?.itag, 251) // 136 kbps is within the VBR slack
  assert.equal(pickAudio(plainSet, { prefer: "opus", maxKbps: 64 })?.itag, 250)
  assert.equal(pickAudio(plainSet, { prefer: "opus", maxKbps: 32 })?.itag, 249) // none fits: the smallest
  assert.equal(pickAudio([f(140, AAC_LC, 130), f(139, HE_AAC, 50)], { prefer: "opus", maxKbps: 0 })?.itag, 140)
})

test("dubbed tracks are skipped when the original is there", () => {
  const dubbed = [
    f(251, OPUS, 150, { original: false, contentLength: 25_150_525 }),
    f(140, AAC_LC, 129, { original: false, contentLength: 21_000_000 }),
    f(251, OPUS, 144, { original: true, contentLength: 24_140_597 }),
    f(140, AAC_LC, 129, { original: true, contentLength: 20_900_000 }),
  ]
  assert.equal(pickAudio(dubbed, { prefer: "opus", maxKbps: 0 })?.contentLength, 24_140_597)
  assert.equal(pickAudio(dubbed, { prefer: "aac", maxKbps: 0 })?.contentLength, 20_900_000)
  // Only dubbed tracks: one of them rather than nothing.
  assert.ok(pickAudio(dubbed.filter((c) => c.original === false), { prefer: "opus", maxKbps: 0 }))
})

test("stable-volume (DRC) variants only when there is nothing else", () => {
  const set = [f(251, OPUS, 140, { drc: true }), f(251, OPUS, 136), f(140, AAC_LC, 130, { drc: true })]
  assert.equal(pickAudio(set, { prefer: "opus", maxKbps: 0 })?.drc, false)
  assert.equal(pickAudio([f(140, AAC_LC, 130, { drc: true })], { prefer: "aac", maxKbps: 0 })?.drc, true)
})

test("unusable or empty streams are never picked", () => {
  assert.equal(pickAudio([f(140, AAC_LC, 130, { usable: false })], { prefer: "aac", maxKbps: 0 }), null)
  assert.equal(pickAudio([f(140, AAC_LC, 130, { contentLength: 0 })], { prefer: "aac", maxKbps: 0 }), null)
  assert.equal(pickAudio([f(18, "video/mp4", 500)], { prefer: "aac", maxKbps: 0 }), null)
  assert.equal(pickAudio([], { prefer: "opus", maxKbps: 0 }), null)
})

test("a download that began with a stream gets the same one again, to carry on", () => {
  // The cap would now choose 250, but the download began with 251 of this size.
  const pinned = pickAudio(plainSet, { prefer: "opus", maxKbps: 64, itag: 251, size: 136 * 26_000 })
  assert.equal(pinned?.itag, 251)
  // The same itag in another size (another language track): not that one.
  const other = pickAudio(plainSet, { prefer: "opus", maxKbps: 0, itag: 251, size: 123 })
  assert.equal(other?.itag, 251)
  assert.equal(other?.contentLength, 136 * 26_000)
  // Gone: the usual choice.
  assert.equal(pickAudio(plainSet, { prefer: "aac", maxKbps: 0, itag: 141 })?.itag, 140)
})
