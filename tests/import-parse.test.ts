import { test } from "node:test"
import assert from "node:assert/strict"
import { MAX_TRACKS, baseName, decodeText, parseDelimited, parseDuration, parseImportFile, parsePlist, splitArtistTitle, unescapeXml, videoIdIn } from "../src/lib/import/parse.ts"

const utf16le = (text: string, bom = true) => {
  const out = new Uint8Array((bom ? 2 : 0) + text.length * 2)
  let o = 0
  if (bom) {
    out[o++] = 0xff
    out[o++] = 0xfe
  }
  for (const ch of text) {
    const c = ch.charCodeAt(0)
    out[o++] = c & 0xff
    out[o++] = c >> 8
  }
  return out
}

test("text in any of the usual encodings", () => {
  assert.equal(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x41, 0xc3, 0xa7])), "Aç")
  assert.equal(decodeText(new TextEncoder().encode("Şımarık")), "Şımarık")
  assert.equal(decodeText(utf16le("Name\tArtist")), "Name\tArtist")
  // Apple's text export without its BOM: told by the zero bytes.
  assert.equal(decodeText(utf16le("Name\tArtist\tAlbum", false)), "Name\tArtist\tAlbum")
  assert.equal(decodeText(new Uint8Array([0xfe, 0xff, 0x00, 0x41, 0x00, 0x42])), "AB")
  // Not UTF-8: Windows' Latin-1.
  assert.equal(decodeText(new Uint8Array([0x43, 0x61, 0x66, 0xe9])), "Café")
})

test("lengths", () => {
  assert.equal(parseDuration("3:45"), 225)
  assert.equal(parseDuration("1:02:03"), 3723)
  assert.equal(parseDuration("369000"), 369)
  assert.equal(parseDuration(369000, "ms"), 369)
  assert.equal(parseDuration("2500", "ms"), 3)
  assert.equal(parseDuration("245"), 245)
  assert.equal(parseDuration(""), 0)
  assert.equal(parseDuration("abc"), 0)
  assert.equal(parseDuration("-5"), 0)
  assert.equal(parseDuration(99999999, "s"), 0)
})

test("artist and title from one line", () => {
  assert.deepEqual(splitArtistTitle("Daft Punk - Get Lucky"), { artist: "Daft Punk", title: "Get Lucky" })
  assert.deepEqual(splitArtistTitle("Sezen Aksu – Gülümse"), { artist: "Sezen Aksu", title: "Gülümse" })
  assert.deepEqual(splitArtistTitle("Jay-Z — 99 Problems"), { artist: "Jay-Z", title: "99 Problems" })
  assert.deepEqual(splitArtistTitle("Just a title"), { artist: "", title: "Just a title" })
  // A hyphen inside a word is not a separator.
  assert.deepEqual(splitArtistTitle("Jay-Z"), { artist: "", title: "Jay-Z" })
})

test("YouTube links in text", () => {
  assert.equal(videoIdIn("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x"), "dQw4w9WgXcQ")
  assert.equal(videoIdIn("https://music.youtube.com/watch?feature=share&v=dQw4w9WgXcQ"), "dQw4w9WgXcQ")
  assert.equal(videoIdIn("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ")
  assert.equal(videoIdIn("https://notyoutube.com/watch?v=dQw4w9WgXcQ"), null)
  assert.equal(videoIdIn("https://www.youtube.com/watch?v=short"), null)
  assert.equal(videoIdIn("Daft Punk - Get Lucky"), null)
})

test("CSV: quotes, commas and line breaks inside fields", () => {
  const rows = parseDelimited('a,b,c\r\n"x, y","say ""hi""","two\nlines"\n\n1,2,3', ",")
  assert.deepEqual(rows, [
    ["a", "b", "c"],
    ["x, y", 'say "hi"', "two\nlines"],
    ["1", "2", "3"],
  ])
})

test("Exportify CSV", () => {
  const csv = [
    '"Track URI","Track Name","Artist URI(s)","Artist Name(s)","Album URI","Album Name","Album Artist URI(s)","Album Artist Name(s)","Album Release Date","Album Image URL","Disc Number","Track Number","Track Duration (ms)","Track Preview URL","Explicit","Popularity","ISRC","Added By","Added At"',
    '"spotify:track:69kOkLUCkxIZYexIgSG8rq","Get Lucky (feat. Pharrell Williams & Nile Rodgers)","spotify:artist:a,spotify:artist:b","Daft Punk,Pharrell Williams,Nile Rodgers","spotify:album:x","Random Access Memories","","Daft Punk","2013-05-20","","1","8","369626","","false","80","USQX91300108","",""',
    '"spotify:track:2","Bohemian Rhapsody - Remastered 2011","","Queen","","A Night At The Opera, Deluxe","","","","","1","11","354320","","false","80","","",""',
  ].join("\n")
  const parsed = parseImportFile(csv, "Road Trip.csv")!
  assert.equal(parsed.format, "exportify")
  assert.equal(parsed.lists.length, 1)
  assert.equal(parsed.lists[0].name, "Road Trip")
  assert.deepEqual(parsed.lists[0].tracks[0], {
    title: "Get Lucky (feat. Pharrell Williams & Nile Rodgers)",
    artist: "Daft Punk, Pharrell Williams, Nile Rodgers",
    album: "Random Access Memories",
    duration: 370,
  })
  assert.equal(parsed.lists[0].tracks[1].album, "A Night At The Opera, Deluxe")
  assert.equal(parsed.lists[0].tracks[1].duration, 354)
})

test("other converters' CSV: semicolons, several playlists in one file", () => {
  const csv = "Playlist name;Track name;Artist name;Album;Duration\nChill;Song A;Artist A;;3:10\nChill;Song B;Artist B;;\nParty;Song C;Artist C;Album C;200\n"
  const parsed = parseImportFile(csv, "export.csv")!
  assert.equal(parsed.format, "csv")
  assert.deepEqual(
    parsed.lists.map((l) => [l.name, l.tracks.length]),
    [
      ["Chill", 2],
      ["Party", 1],
    ],
  )
  assert.equal(parsed.lists[0].tracks[0].duration, 190)
  assert.equal(parsed.lists[1].tracks[0].duration, 200)
})

test("Spotify account export: Playlist1.json", () => {
  const json = JSON.stringify({
    playlists: [
      {
        name: "Morning",
        lastModifiedDate: "2024-01-01",
        items: [
          { track: { trackName: "Here Comes the Sun - Remastered 2009", artistName: "The Beatles", albumName: "Abbey Road", trackUri: "spotify:track:1" }, episode: null, localTrack: null },
          { track: null, episode: { episodeName: "A podcast" } },
          { track: { trackName: "Holocene", artistName: "Bon Iver", albumName: "Bon Iver" } },
        ],
      },
      { name: "Empty", items: [] },
      { name: "Run", items: [{ track: { trackName: "Stronger", artistName: "Kanye West" } }] },
    ],
  })
  const parsed = parseImportFile(json, "Playlist1.json")!
  assert.equal(parsed.format, "spotify-json")
  assert.deepEqual(
    parsed.lists.map((l) => [l.name, l.tracks.length]),
    [
      ["Morning", 2],
      ["Run", 1],
    ],
  )
  assert.deepEqual(parsed.lists[0].tracks[1], { title: "Holocene", artist: "Bon Iver", album: "Bon Iver", duration: 0 })
})

test("Spotify account export: YourLibrary.json and the listening history", () => {
  const lib = parseImportFile(JSON.stringify({ tracks: [{ artist: "Massive Attack", album: "Mezzanine", track: "Teardrop", uri: "spotify:track:x" }], albums: [] }), "YourLibrary.json")!
  assert.equal(lib.lists.length, 1)
  assert.equal(lib.lists[0].liked, true)
  assert.equal(lib.lists[0].name, "")
  assert.deepEqual(lib.lists[0].tracks[0], { title: "Teardrop", artist: "Massive Attack", album: "Mezzanine", duration: 0 })

  const history = JSON.stringify([
    { endTime: "2024-01-01 10:00", artistName: "Daft Punk", trackName: "One More Time", msPlayed: 1000 },
    { endTime: "2024-01-01 10:05", artistName: "Daft Punk", trackName: "One More Time", msPlayed: 1000 },
    { endTime: "2024-01-01 10:09", artistName: "Air", trackName: "La femme d'argent", msPlayed: 1000 },
  ])
  const h = parseImportFile(history, "StreamingHistory_music_0.json")!
  assert.equal(h.lists[0].tracks.length, 2, "each song once")
  assert.equal(h.lists[0].name, "StreamingHistory music 0")
})

const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple Computer//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Major Version</key><integer>1</integer>
	<key>Tracks</key>
	<dict>
		<key>101</key>
		<dict>
			<key>Track ID</key><integer>101</integer>
			<key>Name</key><string>Simon &#38; Garfunkel&apos;s Song</string>
			<key>Artist</key><string>Simon &amp; Garfunkel</string>
			<key>Album</key><string>Bookends</string>
			<key>Total Time</key><integer>185000</integer>
			<key>Explicit</key><true/>
		</dict>
		<key>102</key>
		<dict>
			<key>Track ID</key><integer>102</integer>
			<key>Name</key><string>Some Podcast</string>
			<key>Podcast</key><true/>
		</dict>
		<key>103</key>
		<dict>
			<key>Track ID</key><integer>103</integer>
			<key>Name</key><string>Gülümse</string>
			<key>Album Artist</key><string>Sezen Aksu</string>
			<key>Total Time</key><integer>250500</integer>
		</dict>
	</dict>
	<key>Playlists</key>
	<array>
		<dict>
			<key>Name</key><string>Library</string>
			<key>Master</key><true/>
			<key>Playlist Items</key>
			<array><dict><key>Track ID</key><integer>101</integer></dict><dict><key>Track ID</key><integer>103</integer></dict></array>
		</dict>
		<dict>
			<key>Name</key><string>Music</string>
			<key>Distinguished Kind</key><integer>4</integer>
			<key>Playlist Items</key><array><dict><key>Track ID</key><integer>101</integer></dict></array>
		</dict>
		<dict>
			<key>Name</key><string>Favourites</string>
			<key>Playlist Items</key>
			<array><dict><key>Track ID</key><integer>103</integer></dict><dict><key>Track ID</key><integer>102</integer></dict></array>
		</dict>
	</array>
</dict>
</plist>`

test("property lists", () => {
  assert.equal(unescapeXml("a &amp; b &lt;c&gt; &#233; &#xE7; &bogus;"), "a & b <c> é ç &bogus;")
  assert.deepEqual(parsePlist("<plist><dict><key>a</key><array><integer>1</integer><true/><string>x</string></array><key>b</key><dict/></dict></plist>"), Object.assign(Object.create(null), { a: [1, true, "x"], b: {} }))
  assert.equal(parsePlist("not xml"), null)
})

test("Apple Music / iTunes XML", () => {
  const parsed = parseImportFile(plist, "Library.xml")!
  assert.equal(parsed.format, "itunes-xml")
  // Apple's own lists ("Music") are left out; the whole library comes last.
  assert.deepEqual(
    parsed.lists.map((l) => [l.name, l.tracks.length]),
    [
      ["Favourites", 1],
      ["Library", 2],
    ],
  )
  assert.deepEqual(parsed.lists[1].tracks[0], { title: "Simon & Garfunkel's Song", artist: "Simon & Garfunkel", album: "Bookends", duration: 185 })
  assert.deepEqual(parsed.lists[0].tracks[0], { title: "Gülümse", artist: "Sezen Aksu", duration: 251 })
})

test("Apple Music 'Export Playlist' text (UTF-16, any language)", () => {
  const en = "Name\tArtist\tComposer\tAlbum\tGrouping\tWork\tMovement Number\tMovement Count\tMovement Name\tGenre\tSize\tTime\tDisc Number\r\nTeardrop\tMassive Attack\t\tMezzanine\t\t\t\t\t\tTrip-Hop\t13254321\t330\t1\r\n"
  const parsed = parseImportFile(decodeText(utf16le(en)), "Chill.txt")!
  assert.equal(parsed.format, "apple-txt")
  assert.deepEqual(parsed.lists[0].tracks[0], { title: "Teardrop", artist: "Massive Attack", album: "Mezzanine", duration: 330 })
  // Headers in a language whose words are not known: places and the seconds column.
  const xx = "Xa\tXb\tXc\tXd\tXe\tXf\tXg\tXh\tXi\r\nŞımarık\tTarkan\t\tÖlürüm Sana\t\tPop\t9000000\t237\t1\r\n"
  assert.deepEqual(parseImportFile(xx, "x.txt")!.lists[0].tracks[0], { title: "Şımarık", artist: "Tarkan", album: "Ölürüm Sana", duration: 237 })
  // Turkish headers.
  const tr = "Ad\tSanatçı\tBesteci\tAlbüm\tGruplama\tTür\tBoyut\tSüre\r\nGülümse\tSezen Aksu\t\tGülümse\t\tPop\t100\t250\r\n"
  assert.deepEqual(parseImportFile(tr, "x.txt")!.lists[0].tracks[0], { title: "Gülümse", artist: "Sezen Aksu", album: "Gülümse", duration: 250 })
})

test("M3U and M3U8", () => {
  const m3u = "#EXTM3U\n#PLAYLIST:Workout\n#EXTINF:237,Tarkan - Şımarık\n/Music/Tarkan/simarik.mp3\n#EXTINF:-1 tvg-id=\"x\",Daft Punk - Around the World\nhttp://example.com/stream\n/Music/Air/01 - Air - La femme d'argent.flac\n#EXTINF:212,Rick Astley - Never Gonna Give You Up\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ\n"
  const parsed = parseImportFile(m3u, "list.m3u8")!
  assert.equal(parsed.format, "m3u")
  const l = parsed.lists[0]
  assert.equal(l.name, "Workout")
  assert.deepEqual(l.tracks[0], { title: "Şımarık", artist: "Tarkan", duration: 237 })
  assert.deepEqual(l.tracks[1], { title: "Around the World", artist: "Daft Punk", duration: 0 })
  assert.deepEqual(l.tracks[2], { title: "La femme d'argent", artist: "Air", duration: 0 })
  assert.deepEqual(l.tracks[3], { title: "Never Gonna Give You Up", artist: "Rick Astley", duration: 212, videoId: "dQw4w9WgXcQ" })
  // Paths only, no #EXTM3U: the extension says it, the file names say the songs.
  const bare = parseImportFile("C:\\Music\\Massive Attack - Teardrop.mp3\r\n", "old.m3u")!
  assert.deepEqual(bare.lists[0].tracks[0], { title: "Teardrop", artist: "Massive Attack", duration: 0 })
})

test("plain text, one song per line", () => {
  const text = "# my list\n1. Daft Punk - Get Lucky (6:09)\n2) Tarkan – Şımarık 3:57\n\nHolocene\nhttps://youtu.be/dQw4w9WgXcQ\nEarth, Wind & Fire - September\n"
  const parsed = parseImportFile(text, "songs.txt")!
  assert.equal(parsed.format, "text")
  assert.deepEqual(parsed.lists[0].tracks, [
    { title: "Get Lucky", artist: "Daft Punk", duration: 369 },
    { title: "Şımarık", artist: "Tarkan", duration: 237 },
    { title: "Holocene", artist: "", duration: 0 },
    { title: "dQw4w9WgXcQ", artist: "", duration: 0, videoId: "dQw4w9WgXcQ" },
    { title: "September", artist: "Earth, Wind & Fire", duration: 0 },
  ])
  assert.equal(parsed.lists[0].name, "songs")
})

test("the format is told by the content, not the name", () => {
  assert.equal(parseImportFile('{"tracks":[{"artist":"A","track":"B"}]}', "list.txt")!.format, "json")
  assert.equal(parseImportFile("#EXTM3U\n#EXTINF:1,A - B\nb.mp3", "list.txt")!.format, "m3u")
  assert.equal(parseImportFile("Track Name,Artist Name(s)\nB,A", "list.txt")!.format, "exportify")
})

test("what is not a list", () => {
  assert.equal(parseImportFile("", "a.csv"), null)
  assert.equal(parseImportFile("   \n\n", "a.txt"), null)
  assert.equal(parseImportFile("{not json", "a.json"), null)
  assert.equal(parseImportFile('{"hello":"world"}', "a.json"), null)
  assert.equal(parseImportFile("<html><body>hi</body></html>", "a.xml"), null)
  assert.equal(parseImportFile("\u0001\u0002\u0003\u0004binary\u0005\u0006\uFFFD\uFFFD", "a.mp3"), null)
})

test("caps: songs per playlist, field length, control characters", () => {
  const many = Array.from({ length: MAX_TRACKS + 25 }, (_, i) => `Artist ${i} - Song ${i}`).join("\n")
  const l = parseImportFile(many, "many.txt")!.lists[0]
  assert.equal(l.tracks.length, MAX_TRACKS)
  assert.equal(l.dropped, 25)
  const long = parseImportFile(`A - ${"x".repeat(500)}`, "a.txt")!.lists[0].tracks[0]
  assert.ok(long.title.length > 200 && long.title.length <= 300)
  assert.equal(parseImportFile("A\u0007B - C\u200bD\n" + "Some Artist - Some Title\n".repeat(10), "a.txt")!.lists[0].tracks[0].artist, "A B")
})

test("file names", () => {
  assert.equal(baseName("C:\\Users\\me\\My_Playlist.csv"), "My Playlist")
  assert.equal(baseName("/home/me/Road Trip.m3u8"), "Road Trip")
  assert.equal(baseName(undefined), "")
})
