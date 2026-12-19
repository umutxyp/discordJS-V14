import { test } from "node:test"
import assert from "node:assert/strict"
import { findAll, isPrivateList, playlistIdFromUrl, readItem, readPlaylistPage, readSearch } from "../src/lib/import/youtube.ts"

// Rows as YouTube Music sends them (trimmed to the fields that are read).
const SONG_ROWS: any[] = [{"flexColumns":[{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[{"text":"Got Lucky","navigationEndpoint":{"watchEndpoint":{"videoId":"iJVMe_vnlEM","watchEndpointMusicSupportedConfigs":{"watchEndpointMusicConfig":{"musicVideoType":"MUSIC_VIDEO_TYPE_ATV"}}}}}]}}},{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[{"text":"Raga","navigationEndpoint":{"browseEndpoint":{"browseId":"UCejrQ4mlwXxXW8JZkUMYQdA","browseEndpointContextSupportedConfigs":{"browseEndpointContextMusicConfig":{"pageType":"MUSIC_PAGE_TYPE_ARTIST"}}}}},{"text":", "},{"text":"SAMBATA","navigationEndpoint":{"browseEndpoint":{"browseId":"UCYWkybRayjiXEz4rWIlaXqQ","browseEndpointContextSupportedConfigs":{"browseEndpointContextMusicConfig":{"pageType":"MUSIC_PAGE_TYPE_ARTIST"}}}}},{"text":", "},{"text":"Seysey"},{"text":" & "},{"text":"UZIII","navigationEndpoint":{"browseEndpoint":{"browseId":"UCuAk79FINAaC8HiXw2C8wRg","browseEndpointContextSupportedConfigs":{"browseEndpointContextMusicConfig":{"pageType":"MUSIC_PAGE_TYPE_ARTIST"}}}}},{"text":" • "},{"text":"NO FORMULA","navigationEndpoint":{"browseEndpoint":{"browseId":"MPREb_KPSDUX7uHIh","browseEndpointContextSupportedConfigs":{"browseEndpointContextMusicConfig":{"pageType":"MUSIC_PAGE_TYPE_ALBUM"}}}}},{"text":" • "},{"text":"3:22"}]}}},{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[{"text":"133K plays"}]}}}],"playlistItemData":{"videoId":"iJVMe_vnlEM"},"thumbnail":{"musicThumbnailRenderer":{"thumbnail":{"thumbnails":[{"url":"https://yt3.googleusercontent.com/nbmCkmkVhlov5D9zOPjmR-Snw9AvNpUmnmrN9-0_A3KksiNZZq6M7pBTPZ4dUczobxpVT5_mASaplVc=w120-h120-l90-rj","width":120,"height":120}]}}}},{"flexColumns":[{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[{"text":"Get Lucky (feat. Pharrell Williams and Nile Rodgers)","navigationEndpoint":{"watchEndpoint":{"videoId":"4D7u5KF7SP8","watchEndpointMusicSupportedConfigs":{"watchEndpointMusicConfig":{"musicVideoType":"MUSIC_VIDEO_TYPE_ATV"}}}}}]}}},{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[{"text":"Daft Punk","navigationEndpoint":{"browseEndpoint":{"browseId":"UCRr1xG_2WIDs18a6cIiCxeA","browseEndpointContextSupportedConfigs":{"browseEndpointContextMusicConfig":{"pageType":"MUSIC_PAGE_TYPE_ARTIST"}}}}},{"text":", "},{"text":"Pharrell Williams","navigationEndpoint":{"browseEndpoint":{"browseId":"UCJw8VyO6e3v6S0327AsgwcQ","browseEndpointContextSupportedConfigs":{"browseEndpointContextMusicConfig":{"pageType":"MUSIC_PAGE_TYPE_ARTIST"}}}}},{"text":" & "},{"text":"Nile Rodgers","navigationEndpoint":{"browseEndpoint":{"browseId":"UCThde8ccpEr6sP8dIHZ-ceQ","browseEndpointContextSupportedConfigs":{"browseEndpointContextMusicConfig":{"pageType":"MUSIC_PAGE_TYPE_ARTIST"}}}}},{"text":" • "},{"text":"Random Access Memories","navigationEndpoint":{"browseEndpoint":{"browseId":"MPREb_K8qWMWVqXGi","browseEndpointContextSupportedConfigs":{"browseEndpointContextMusicConfig":{"pageType":"MUSIC_PAGE_TYPE_ALBUM"}}}}},{"text":" • "},{"text":"6:10"}]}}},{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[{"text":"1.9B plays"}]}}}],"playlistItemData":{"videoId":"4D7u5KF7SP8"},"thumbnail":{"musicThumbnailRenderer":{"thumbnail":{"thumbnails":[{"url":"https://yt3.googleusercontent.com/N55arCGj69gtw6thXK8JUPisxoVYiwuIEQ7I6SGlkEyNcSJ7xIWPe76Vuu1SiUqRyx5w9qvR_zV8fV3CWQ=w120-h120-l90-rj","width":120,"height":120}]}}}}]
const VIDEO_ROWS: any[] = [{"flexColumns":[{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[{"text":"تاركان - مدللة (أغنية تركية مترجمة) TARKAN - ŞIMARIK","navigationEndpoint":{"watchEndpoint":{"videoId":"XVR1ebFR1aU","watchEndpointMusicSupportedConfigs":{"watchEndpointMusicConfig":{"musicVideoType":"MUSIC_VIDEO_TYPE_UGC"}}}}}]}}},{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[{"text":"WORDS 4 All","navigationEndpoint":{"browseEndpoint":{"browseId":"UC_8vaLje28qlcI4_QcoOwCQ","browseEndpointContextSupportedConfigs":{"browseEndpointContextMusicConfig":{"pageType":"MUSIC_PAGE_TYPE_USER_CHANNEL"}}}}},{"text":" • "},{"text":"1.2M views"},{"text":" • "},{"text":"3:59"}]}}}],"playlistItemData":{"videoId":"XVR1ebFR1aU"},"thumbnail":{"musicThumbnailRenderer":{"thumbnail":{"thumbnails":[{"url":"https://i.ytimg.com/vi/XVR1ebFR1aU/hqdefault.jpg?sqp=-oaymwEWCJADEOEBIAQqCggAEOADGC0guwJIWg&rs=AMzJL3mK-29UaScGEkHlPf1bU2ZVVOc4Mw","width":400,"height":225}]}}}}]
const PLAYLIST_ROWS: any[] = [{"flexColumns":[{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[{"text":"BELLAKEO","navigationEndpoint":{"watchEndpoint":{"videoId":"fOT0BUpITw8","watchEndpointMusicSupportedConfigs":{"watchEndpointMusicConfig":{"musicVideoType":"MUSIC_VIDEO_TYPE_OMV"}}}}}]}}},{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[{"text":"Peso Pluma","navigationEndpoint":{"browseEndpoint":{"browseId":"UCzmabbKsmXlWnI9N2kKQ4lA","browseEndpointContextSupportedConfigs":{"browseEndpointContextMusicConfig":{"pageType":"MUSIC_PAGE_TYPE_ARTIST"}}}}},{"text":" & "},{"text":"Anitta","navigationEndpoint":{"browseEndpoint":{"browseId":"UCI99G32byWj1aH13pbxnTEw","browseEndpointContextSupportedConfigs":{"browseEndpointContextMusicConfig":{"pageType":"MUSIC_PAGE_TYPE_ARTIST"}}}}}]}}},{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[]}}}],"fixedColumns":[{"musicResponsiveListItemFixedColumnRenderer":{"text":{"runs":[{"text":"3:55"}]}}}],"playlistItemData":{"videoId":"fOT0BUpITw8"},"thumbnail":{"musicThumbnailRenderer":{"thumbnail":{"thumbnails":[{"url":"https://i.ytimg.com/vi/fOT0BUpITw8/hqdefault.jpg?sqp=-oaymwEWCJADEOEBIAQqCggAEOADGC0guwJIWg&rs=AMzJL3lQxUm6qlQgfTVJOZ69azKFd_rx-Q","width":400,"height":225}]}}}},{"flexColumns":[{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[{"text":"FN8","navigationEndpoint":{"watchEndpoint":{"videoId":"NFvDHYMzj9U","watchEndpointMusicSupportedConfigs":{"watchEndpointMusicConfig":{"musicVideoType":"MUSIC_VIDEO_TYPE_OMV"}}}}}]}}},{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[{"text":"Arcangel","navigationEndpoint":{"browseEndpoint":{"browseId":"UCVcAt8IIKIeubRSigcYXgtA","browseEndpointContextSupportedConfigs":{"browseEndpointContextMusicConfig":{"pageType":"MUSIC_PAGE_TYPE_ARTIST"}}}}}]}}},{"musicResponsiveListItemFlexColumnRenderer":{"text":{"runs":[]}}}],"fixedColumns":[{"musicResponsiveListItemFixedColumnRenderer":{"text":{"runs":[{"text":"10:50"}]}}}],"playlistItemData":{"videoId":"NFvDHYMzj9U"},"thumbnail":{"musicThumbnailRenderer":{"thumbnail":{"thumbnails":[{"url":"https://i.ytimg.com/vi/NFvDHYMzj9U/hqdefault.jpg?sqp=-oaymwEWCJADEOEBIAQqCggAEOADGC0guwJIWg&rs=AMzJL3kuggSz9AVzvMV1a33giFKuJMuCag","width":400,"height":225}]}}}}]

const wrap = (rows: any[]) => ({ contents: { tabbedSearchResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [{ musicShelfRenderer: { contents: rows.map((r) => ({ musicResponsiveListItemRenderer: r })) } }] } } } }] } } })

test("playlist links", () => {
  assert.equal(playlistIdFromUrl("https://www.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI"), "PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI")
  assert.equal(playlistIdFromUrl("https://music.youtube.com/playlist?list=OLAK5uy_abc-DEF_123&si=x"), "OLAK5uy_abc-DEF_123")
  assert.equal(playlistIdFromUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabc123&index=3"), "PLabc123")
  assert.equal(playlistIdFromUrl("youtube.com/playlist?list=PLabc123"), "PLabc123")
  assert.equal(playlistIdFromUrl("m.youtube.com/playlist?list=PLabc123"), "PLabc123")
  assert.equal(playlistIdFromUrl("https://music.youtube.com/browse/VLPLabc123"), "PLabc123")
  assert.equal(playlistIdFromUrl("  https://www.youtube.com/playlist?list=PLabc123  "), "PLabc123")
  // Not a playlist, or not YouTube's.
  assert.equal(playlistIdFromUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), null)
  assert.equal(playlistIdFromUrl("https://www.youtube.com/channel/UC123?list=PLabc"), null)
  assert.equal(playlistIdFromUrl("https://youtube.com.evil.example/playlist?list=PLabc123"), null)
  assert.equal(playlistIdFromUrl("https://user@www.youtube.com/playlist?list=PLabc123"), null)
  assert.equal(playlistIdFromUrl("https://www.youtube.com:8443/playlist?list=PLabc123"), null)
  assert.equal(playlistIdFromUrl("https://www.youtube.com/playlist?list=PL/../x"), null)
  assert.equal(playlistIdFromUrl("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M"), null)
  assert.equal(playlistIdFromUrl("Daft Punk Get Lucky"), null)
  assert.equal(playlistIdFromUrl(""), null)
  assert.ok(isPrivateList("LL") && isPrivateList("WL") && !isPrivateList("PLabc123"))
})

test("a song row from a search", () => {
  const c = readItem(SONG_ROWS[1])!
  assert.equal(c.videoId, "4D7u5KF7SP8")
  assert.equal(c.title, "Get Lucky (feat. Pharrell Williams and Nile Rodgers)")
  assert.equal(c.artist, "Daft Punk, Pharrell Williams & Nile Rodgers")
  assert.equal(c.album, "Random Access Memories")
  assert.equal(c.duration, 370)
  assert.equal(c.videoType, "ATV")
  // The cover at a useful size, from YouTube's own image hosts only.
  assert.match(c.thumbnail!, /^https:\/\/(lh|yt)\d\.googleusercontent\.com\/.*=w544-h544/)
  // Artists without a link of their own are kept too.
  assert.equal(readItem(SONG_ROWS[0])!.artist, "Raga, SAMBATA, Seysey & UZIII")
})

test("a video row from a search", () => {
  const c = readItem(VIDEO_ROWS[0])!
  assert.equal(c.videoId, "XVR1ebFR1aU")
  assert.equal(c.artist, "WORDS 4 All")
  assert.equal(c.duration, 239)
  assert.equal(c.videoType, "UGC")
  assert.equal(c.album, undefined)
})

test("rows that are not songs are left out", () => {
  assert.equal(readItem(null), null)
  assert.equal(readItem({}), null)
  const noId = JSON.parse(JSON.stringify(SONG_ROWS[1]))
  delete noId.playlistItemData
  noId.flexColumns[0].musicResponsiveListItemFlexColumnRenderer.text.runs[0].navigationEndpoint.watchEndpoint.videoId = "../../x"
  assert.equal(readItem(noId), null)
  const badThumb = JSON.parse(JSON.stringify(SONG_ROWS[1]))
  badThumb.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails = [{ url: "https://evil.example/x.jpg" }]
  assert.equal(readItem(badThumb)!.thumbnail, null)
})

test("a search answer", () => {
  const list = readSearch(wrap([...SONG_ROWS, ...VIDEO_ROWS]))
  assert.deepEqual(
    list.map((c) => c.videoId),
    ["iJVMe_vnlEM", "4D7u5KF7SP8", "XVR1ebFR1aU"],
  )
  assert.deepEqual(readSearch({}), [])
  assert.deepEqual(readSearch(null), [])
})

test("a playlist's first page and its continuation", () => {
  const first = {
    header: {},
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [{ musicResponsiveHeaderRenderer: { title: { runs: [{ text: "Popular Music Videos" }] } } }] } } } }],
        secondaryContents: {
          sectionListRenderer: {
            contents: [
              {
                musicPlaylistShelfRenderer: {
                  contents: [
                    ...PLAYLIST_ROWS.map((r) => ({ musicResponsiveListItemRenderer: r })),
                    // A deleted video: no id, left out and counted.
                    { musicResponsiveListItemRenderer: { flexColumns: [{ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Deleted video" }] } } }] } },
                    { continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: "TOKEN-2" } } } },
                  ],
                },
              },
            ],
          },
        },
      },
    },
  }
  const page = readPlaylistPage(first)
  assert.equal(page.title, "Popular Music Videos")
  assert.equal(page.items.length, 2)
  assert.equal(page.unavailable, 1)
  assert.equal(page.continuation, "TOKEN-2")
  assert.deepEqual(
    { ...page.items[0], thumbnail: undefined },
    { videoId: "fOT0BUpITw8", title: "BELLAKEO", artist: "Peso Pluma & Anitta", album: undefined, duration: 235, videoType: "OMV", thumbnail: undefined },
  )

  const next = { onResponseReceivedActions: [{ appendContinuationItemsAction: { continuationItems: PLAYLIST_ROWS.slice(1).map((r) => ({ musicResponsiveListItemRenderer: r })) } }] }
  const second = readPlaylistPage(next)
  assert.equal(second.title, null)
  assert.equal(second.items.length, 1)
  assert.equal(second.continuation, null)
})

test("the answer is searched with bounds", () => {
  let deep: any = { leaf: { x: 1 } }
  for (let i = 0; i < 5000; i++) deep = { a: deep }
  assert.equal(findAll(deep, "leaf").length, 1)
  const many = Array.from({ length: 100 }, () => ({ item: {} }))
  assert.equal(findAll(many, "item", 10).length, 10)
})
