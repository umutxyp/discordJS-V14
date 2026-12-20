import { test } from "node:test"
import assert from "node:assert/strict"
import { canCreateSummary, parseRecap, parseReferral, parseSummaryList, recapIsEmpty, summariesPageLink, summaryLink, tzOffsetMinutes } from "../src/lib/recap-core.ts"

const toTrack = (row: any) => (row && typeof row.title === "string" && row.title ? { title: row.title as string } : null)
const image = (v: unknown) => (typeof v === "string" && v.startsWith("https://") ? v : null)
const SHARE = "0b9a1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d"

test("a recap is checked and shaped; songs the app cannot play are left out", () => {
  const r = parseRecap(
    {
      recap: {
        window: 30,
        since: "2026-11-20T10:00:00.000Z",
        partial: true,
        minutes: 812.4,
        plays: 240,
        uniqueSongs: 130,
        favoriteHour: 22,
        topArtists: [{ id: "duman", name: " Duman ", image: "https://x/a.jpg", plays: 30, minutes: 90 }, { id: "../x", name: "Bad id" }, { name: "" }],
        topTracks: [{ title: "Bal", plays: 12, minutes: 40 }, { title: "" }, { title: "Elleri Ellerime", plays: -3 }],
      },
    },
    toTrack,
    image,
  )
  assert.ok(r)
  assert.equal(r.window, 30)
  assert.equal(r.partial, true)
  assert.equal(r.minutes, 812)
  assert.equal(r.favoriteHour, 22)
  assert.deepEqual(r.topArtists.map((a) => [a.id, a.name]), [["duman", "Duman"], ["", "Bad id"]])
  assert.deepEqual(r.topTracks.map((t) => [t.track.title, t.stat.plays]), [["Bal", 12], ["Elleri Ellerime", 0]])
})

test("anything that is not a recap is refused", () => {
  assert.equal(parseRecap(null, toTrack, image), null)
  assert.equal(parseRecap({ recap: { window: 7, since: "2026-01-01" } }, toTrack, image), null)
  assert.equal(parseRecap({ recap: { window: 365, since: "yesterday" } }, toTrack, image), null)
  const r = parseRecap({ recap: { window: 365, since: "2026-01-01T00:00:00Z", favoriteHour: 24 } }, toTrack, image)
  assert.equal(r?.favoriteHour, null)
  assert.deepEqual(r?.topTracks, [])
})

test("too little listening shows the empty state", () => {
  assert.equal(recapIsEmpty(null), true)
  assert.equal(recapIsEmpty({ plays: 2, minutes: 100, topTracks: [{}] as any }), true)
  assert.equal(recapIsEmpty({ plays: 20, minutes: 10, topTracks: [{}] as any }), true)
  assert.equal(recapIsEmpty({ plays: 20, minutes: 60, topTracks: [] }), true)
  assert.equal(recapIsEmpty({ plays: 20, minutes: 60, topTracks: [{}] as any }), false)
})

test("the timezone goes to the server as minutes east of UTC, within ±14 h", () => {
  const at = (offset: number) => ({ getTimezoneOffset: () => offset }) as Date
  assert.equal(tzOffsetMinutes(at(-180)), 180)
  assert.equal(tzOffsetMinutes(at(300)), -300)
  assert.equal(tzOffsetMinutes(at(-2000)), 840)
})

test("stored summaries: only real share ids, and the quota decides the button", () => {
  const list = parseSummaryList(
    {
      items: [
        { shareId: SHARE, isPublic: false, minutes: 300, topArtist: "Duman", topTrackCover: "https://x/c.jpg", aiSummary: "  Nice.  " },
        { shareId: "not-a-uuid" },
      ],
      usage: { used: 1, max: 1, nextAvailableAt: "2027-01-10T00:00:00.000Z" },
      premium: true,
    },
    image,
  )
  assert.equal(list.items.length, 1)
  assert.equal(list.items[0].isPublic, false)
  assert.equal(list.items[0].aiSummary, "Nice.")
  assert.equal(list.premium, true)
  assert.equal(canCreateSummary(list.usage, Date.parse("2026-12-20T00:00:00Z")), false)
  assert.equal(canCreateSummary(list.usage, Date.parse("2027-01-11T00:00:00Z")), true)
  assert.equal(canCreateSummary({ used: 0, max: 1, unlimited: false, nextAvailableAt: null }), true)
  assert.equal(canCreateSummary({ used: 9, max: 1, unlimited: true, nextAvailableAt: null }), true)
})

test("links point at beatra.app only", () => {
  assert.equal(summaryLink(SHARE, "tr"), `https://beatra.app/tr/summary/${SHARE}?ref=desktop-share`)
  assert.equal(summaryLink(SHARE, "zh-CN"), `https://beatra.app/zh-CN/summary/${SHARE}?ref=desktop-share`)
  assert.equal(summaryLink(SHARE, "../x"), `https://beatra.app/en/summary/${SHARE}?ref=desktop-share`)
  assert.equal(summaryLink("../../admin", "en"), null)
  assert.equal(summariesPageLink("de"), "https://beatra.app/de/summary?ref=desktop-share")
  assert.deepEqual(parseReferral({ link: "https://beatra.app/desktop?invite=ABCD2345", joined: 3, active: 9 }), { link: "https://beatra.app/desktop?invite=ABCD2345", joined: 3, active: 3 })
  assert.equal(parseReferral({ link: "https://evil.example/desktop?invite=ABCD2345", joined: 1 }), null)
  assert.equal(parseReferral({ link: "https://beatra.app/desktop?invite=abcd2345" }), null)
})
