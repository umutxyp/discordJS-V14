/**
 * Playlist files from other services, read into plain song lists. No imports
 * (types only), so every rule here is tested on its own (tests/import-parse.test.ts).
 *
 * The format is told from what the file holds, not from its name:
 * - Spotify through Exportify (https://exportify.net): CSV, "Track Name",
 *   "Artist Name(s)", "Duration (ms)", …; other converters' CSVs alike.
 * - Spotify's own data export: Playlist1.json ({ playlists: [{ name, items:
 *   [{ track: { trackName, artistName } }] }] }), YourLibrary.json ({ tracks:
 *   [{ artist, track }] }) and the streaming history arrays.
 * - Apple Music / iTunes: the XML library or playlist (a property list with a
 *   "Tracks" dictionary) and "Export Playlist" as text (tab-separated,
 *   often UTF-16, headers in the Mac's language).
 * - M3U / M3U8 (#EXTINF:seconds,Artist - Title).
 * - Plain text, one "Artist - Title" per line.
 */

import type { FileFormat, ParsedFile, SourceList, SourceTrack } from "./types"

/** Bigger files are refused before they are read. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024
/** Songs taken from one playlist. */
export const MAX_TRACKS = 1000
/** Playlists listed from one file (a whole account export can hold many). */
const MAX_LISTS = 500
const MAX_FIELD = 300

// ── Text ─────────────────────────────────────────────────────────────────────

/**
 * The file's bytes as text: UTF-8 (with or without its BOM), UTF-16 either
 * way round (with a BOM, or told by its zero bytes, as Apple's text exports
 * are), and Windows' Latin-1 for older files that are not valid UTF-8.
 */
export function decodeText(bytes: Uint8Array): string {
  const decode = (label: string, from = 0, fatal = false) => new TextDecoder(label, { fatal }).decode(bytes.subarray(from))
  let text: string
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) text = decode("utf-8", 3)
  else if (bytes[0] === 0xff && bytes[1] === 0xfe) text = decode("utf-16le", 2)
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) text = decode("utf-16be", 2)
  else {
    // No BOM: UTF-16 text has a zero byte beside almost every Latin letter.
    const n = Math.min(bytes.length, 4096)
    let even = 0
    let odd = 0
    for (let i = 0; i < n; i++) if (bytes[i] === 0) i % 2 ? odd++ : even++
    if (n >= 4 && odd > n / 6 && even < odd / 8) text = decode("utf-16le")
    else if (n >= 4 && even > n / 6 && odd < even / 8) text = decode("utf-16be")
    else {
      try {
        text = decode("utf-8", 0, true)
      } catch {
        text = decode("windows-1252")
      }
    }
  }
  return text.replace(/^\uFEFF/, "").replace(/\u0000/g, "")
}

/** One line, no control characters, not too long. */
export function clean(value: unknown): string {
  if (typeof value !== "string" && typeof value !== "number") return ""
  return String(value)
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b\u2028\u2029]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_FIELD)
}

/**
 * A length as seconds: "3:45", "1:02:03", or a number, in milliseconds when
 * `unit` says so or when it is too big to be seconds. 0 when unknown or absurd.
 */
export function parseDuration(value: unknown, unit: "ms" | "s" | "auto" = "auto"): number {
  if (value == null) return 0
  const text = String(value).trim()
  if (!text) return 0
  const clock = /^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})(?:[.,]\d+)?$/.exec(text)
  let sec: number
  if (clock) sec = Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3])
  else {
    const n = Number(text.replace(",", "."))
    if (!Number.isFinite(n) || n <= 0) return 0
    sec = unit === "ms" || (unit === "auto" && n >= 10000) ? n / 1000 : n
  }
  sec = Math.round(sec)
  return sec > 0 && sec <= 6 * 3600 ? sec : 0
}

const YT_VIDEO = /(?:^|[\s/.])(?:(?:www\.|m\.|music\.)?youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/i

/** The video id of a YouTube link found in the text, if there is one. */
export function videoIdIn(text: string): string | null {
  return YT_VIDEO.exec(text)?.[1] ?? null
}

const SEPARATOR = /\s+[-–—]\s+/

/** "Artist - Title" → its two halves; without a dash it is all title. */
export function splitArtistTitle(text: string): { artist: string; title: string } {
  const m = SEPARATOR.exec(text)
  if (!m || m.index === 0) return { artist: "", title: clean(text) }
  const artist = clean(text.slice(0, m.index))
  const title = clean(text.slice(m.index + m[0].length))
  return title ? { artist, title } : { artist: "", title: clean(text) }
}

function track(title: unknown, artist: unknown, duration = 0, album?: unknown): SourceTrack | null {
  const t = clean(title)
  if (!t) return null
  const a = clean(artist)
  const al = clean(album)
  return al ? { title: t, artist: a, album: al, duration } : { title: t, artist: a, duration }
}

function list(name: string, tracks: (SourceTrack | null)[], extra: Partial<SourceList> = {}): SourceList {
  const all = tracks.filter((t): t is SourceTrack => !!t)
  return { name: clean(name), tracks: all.slice(0, MAX_TRACKS), dropped: Math.max(0, all.length - MAX_TRACKS), ...extra }
}

/** The file name without its folder and extension, for a playlist's name. */
export function baseName(fileName: string | undefined): string {
  if (!fileName) return ""
  return clean(fileName.replace(/^.*[\\/]/, "").replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[_]+/g, " "))
}

// ── Delimited text (CSV, TSV) ────────────────────────────────────────────────

/** RFC 4180 rows: quoted fields may hold the delimiter, quotes ("") and line breaks. */
export function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += c
    } else if (c === '"' && field === "") quoted = true
    else if (c === delimiter) {
      row.push(field)
      field = ""
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++
      row.push(field)
      rows.push(row)
      row = []
      field = ""
    } else field += c
  }
  if (field !== "" || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""))
}

function guessDelimiter(firstLine: string): string {
  const counts: [string, number][] = [",", ";", "\t", "|"].map((d) => {
    let n = 0
    let quoted = false
    for (const c of firstLine) {
      if (c === '"') quoted = !quoted
      else if (c === d && !quoted) n++
    }
    return [d, n]
  })
  counts.sort((a, b) => b[1] - a[1])
  return counts[0][1] > 0 ? counts[0][0] : ""
}

// Column names, as exporters write them (and Apple's in the Mac's language).
const TITLE_NAMES = [
  "track name", "track title", "title", "song", "song name", "song title", "name", "track", "trackname",
  "titel", "titre", "nom", "título", "titulo", "nombre", "nome", "naam", "ad", "şarkı", "şarkı adı", "başlık",
  "название", "имя", "nazwa", "tytuł", "namn", "navn", "nimi", "名前", "タイトル", "曲名", "이름", "제목", "名称", "歌曲名", "名稱", "標題", "الاسم", "nama", "tên",
]
const ARTIST_NAMES = [
  "artist name(s)", "artist name", "artist names", "artist", "artists", "artist(s)", "artistname", "performer", "interpret",
  "künstler", "artiste", "artista", "artiest", "sanatçı", "исполнитель", "wykonawca", "artist/band", "esittäjä",
  "アーティスト", "아티스트", "艺人", "表演者", "藝人", "演出者", "الفنان", "nghệ sĩ",
]
const ALBUM_NAMES = ["album name", "album", "album title", "albüm", "álbum", "альбом", "アルバム", "앨범", "专辑", "專輯", "الألبوم"]
const DURATION_NAMES = [
  "duration (ms)", "duration_ms", "duration ms", "duration", "length", "time", "total time", "duration (s)",
  "dauer", "zeit", "durée", "durata", "duración", "duração", "duur", "tijd", "süre", "длительность", "время", "czas",
  "längd", "tid", "kesto", "時間", "長さ", "재생 시간", "시간", "时长", "時間長度", "المدة", "thời lượng",
]
const PLAYLIST_NAMES = ["playlist name", "playlist", "playlist title", "list name"]
const LINK_NAMES = ["url", "link", "youtube url", "youtube link", "video url"]

const header = (h: string) => clean(h).toLowerCase().replace(/^\uFEFF/, "")

function column(headers: string[], names: string[]): number {
  for (const name of names) {
    const i = headers.indexOf(name)
    if (i >= 0) return i
  }
  return -1
}

interface TableResult {
  format: FileFormat
  lists: SourceList[]
}

/**
 * A CSV or TSV with a header row. Returns null when no column can be told to
 * hold the songs' titles.
 */
function parseTable(text: string, fallbackName: string): TableResult | null {
  const firstLine = text.slice(0, text.search(/\r|\n|$/))
  const delimiter = guessDelimiter(firstLine)
  if (!delimiter) return null
  const rows = parseDelimited(text, delimiter)
  if (rows.length < 2) return null
  const headers = rows[0].map(header)
  let title = column(headers, TITLE_NAMES)
  let artist = column(headers, ARTIST_NAMES)
  if (artist < 0) artist = headers.findIndex((h) => /artist/.test(h) && !/uri|id\b|genre|url/.test(h))
  let album = column(headers, ALBUM_NAMES)
  let duration = column(headers, DURATION_NAMES)
  if (duration < 0) duration = headers.findIndex((h) => /duration|length/.test(h))
  const playlist = column(headers, PLAYLIST_NAMES)
  const link = column(headers, LINK_NAMES)
  // Apple's "Export Playlist": tab-separated, Name, Artist, Composer, Album… in
  // the Mac's language; where the words are not known, the places are.
  const apple = delimiter === "\t" && headers.length >= 8
  if (apple && title < 0) title = 0
  if (apple && artist < 0) artist = 1
  if (apple && album < 0) album = 3
  if (title < 0) return null
  if (apple && duration < 0) duration = secondsColumn(rows.slice(1), headers.length, [title, artist, album])

  const durationUnit: "ms" | "s" | "auto" = duration >= 0 && /ms|millis/.test(headers[duration]) ? "ms" : apple ? "s" : "auto"
  const exportify = headers.includes("track uri") || headers.includes("spotify id") || (headers.includes("artist name(s)") && headers.includes("track name"))
  const groups = new Map<string, (SourceTrack | null)[]>()
  for (const row of rows.slice(1)) {
    const t = track(row[title], artist >= 0 ? splitArtists(row[artist] ?? "") : "", duration >= 0 ? parseDuration(row[duration], durationUnit) : 0, album >= 0 ? row[album] : undefined)
    const id = link >= 0 ? videoIdIn(row[link] ?? "") : null
    if (t && id) t.videoId = id
    const key = playlist >= 0 ? clean(row[playlist]) : ""
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(t)
  }
  const lists = [...groups].slice(0, MAX_LISTS).map(([name, tracks]) => list(name || fallbackName, tracks))
  return { format: exportify ? "exportify" : apple ? "apple-txt" : "csv", lists }
}

/** Exportify separates several artists with commas (older versions with ", "). */
function splitArtists(value: string): string {
  return clean(value)
    .split(/\s*,\s*/)
    .filter(Boolean)
    .join(", ")
}

/** The column whose values are all whole seconds a song could last (Apple's "Time"). */
function secondsColumn(rows: string[][], width: number, skip: number[]): number {
  const sample = rows.slice(0, 50)
  for (let c = 0; c < width; c++) {
    if (skip.includes(c)) continue
    const values = sample.map((r) => (r[c] ?? "").trim()).filter(Boolean)
    if (values.length && values.every((v) => /^\d{1,5}$/.test(v) && +v >= 5 && +v <= 6 * 3600)) return c
  }
  return -1
}

// ── JSON (Spotify's data export) ─────────────────────────────────────────────

const str = (v: unknown) => (typeof v === "string" ? v : "")

function jsonTrack(o: any): SourceTrack | null {
  if (!o || typeof o !== "object") return null
  // Playlist1.json items wrap the song in `track` (an episode in `episode`).
  if (o.track && typeof o.track === "object") return jsonTrack(o.track)
  const title = str(o.trackName) || str(o.track) || str(o.title) || str(o.name) || str(o.master_metadata_track_name) || str(o.song)
  let artist = str(o.artistName) || str(o.master_metadata_album_artist_name) || (typeof o.artist === "string" ? o.artist : str(o.artist?.name))
  if (!artist && Array.isArray(o.artists)) artist = o.artists.map((a: any) => (typeof a === "string" ? a : str(a?.name))).filter(Boolean).join(", ")
  const album = str(o.albumName) || (typeof o.album === "string" ? o.album : str(o.album?.name)) || str(o.master_metadata_album_album_name)
  const ms = o.durationMs ?? o.duration_ms
  const duration = ms != null ? parseDuration(ms, "ms") : parseDuration(o.duration ?? o.length)
  const t = track(title, artist, duration, album)
  const id = videoIdIn(str(o.url) || str(o.link))
  if (t && id) t.videoId = id
  return t
}

/** A listening history names a song once per play: once is enough here. */
function unique(tracks: (SourceTrack | null)[]): SourceTrack[] {
  const seen = new Set<string>()
  const out: SourceTrack[] = []
  for (const t of tracks) {
    if (!t) continue
    const key = `${t.artist.toLowerCase()}|${t.title.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(t)
  }
  return out
}

function parseJson(data: any, fallbackName: string): SourceList[] {
  if (Array.isArray(data)) return [list(fallbackName, unique(data.map(jsonTrack)))]
  if (!data || typeof data !== "object") return []
  const lists: SourceList[] = []
  if (Array.isArray(data.playlists)) {
    for (const p of data.playlists.slice(0, MAX_LISTS)) {
      if (!p || typeof p !== "object") continue
      const items = Array.isArray(p.items) ? p.items : Array.isArray(p.tracks) ? p.tracks : []
      lists.push(list(str(p.name) || fallbackName, items.map(jsonTrack)))
    }
  }
  // YourLibrary.json: the saved ("liked") songs.
  if (Array.isArray(data.tracks)) lists.push(list(str(data.name), data.tracks.map(jsonTrack), data.name ? {} : { liked: true }))
  else if (Array.isArray(data.items) && !lists.length) lists.push(list(str(data.name) || fallbackName, data.items.map(jsonTrack)))
  else if (Array.isArray(data.songs) && !lists.length) lists.push(list(str(data.name) || fallbackName, data.songs.map(jsonTrack)))
  return lists
}

// ── Apple's property list (iTunes / Music XML) ───────────────────────────────

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }

export function unescapeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,4});/gi, (all, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ""
    }
    return ENTITIES[e.toLowerCase()] ?? all
  })
}

/**
 * A property list as plain values (dict → object, array → array). Small and
 * strict: what is not a plist comes out as null.
 */
export function parsePlist(xml: string): unknown {
  const tokens = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z]+)[^>]*?(\/?)>|([^<]+)/g
  type Tok = { close: boolean; name: string; empty: boolean } | { text: string }
  const list: Tok[] = []
  for (let m = tokens.exec(xml); m; m = tokens.exec(xml)) {
    if (m[2]) list.push({ close: m[1] === "/", name: m[2].toLowerCase(), empty: m[3] === "/" })
    else if (m[4] !== undefined) list.push({ text: m[4] })
  }
  let i = 0
  const skipText = () => {
    while (i < list.length && "text" in list[i]) i++
  }
  const textUntil = (name: string): string => {
    let out = ""
    while (i < list.length) {
      const t = list[i++]
      if ("text" in t) out += t.text
      else if (t.close && t.name === name) break
    }
    return unescapeXml(out)
  }
  const value = (depth: number): unknown => {
    skipText()
    const t = list[i++]
    if (!t || "text" in t || t.close || depth > 40) return undefined
    if (t.empty) return t.name === "true" ? true : t.name === "false" ? false : t.name === "dict" ? {} : t.name === "array" ? [] : null
    switch (t.name) {
      case "plist":
        return value(depth + 1)
      case "dict": {
        const out: Record<string, unknown> = Object.create(null)
        for (;;) {
          skipText()
          const k = list[i]
          if (!k || "text" in k) return out
          if (k.close) {
            i++
            return out
          }
          if (k.name !== "key") {
            value(depth + 1)
            continue
          }
          i++
          const key = textUntil("key")
          out[key] = value(depth + 1)
        }
      }
      case "array": {
        const out: unknown[] = []
        for (;;) {
          skipText()
          const k = list[i]
          if (!k || "text" in k) return out
          if (k.close) {
            i++
            return out
          }
          out.push(value(depth + 1))
        }
      }
      case "string":
      case "date":
      case "data":
        return textUntil(t.name)
      case "integer":
      case "real":
        return Number(textUntil(t.name).trim())
      case "true":
      case "false": {
        textUntil(t.name)
        return t.name === "true"
      }
      default:
        textUntil(t.name)
        return null
    }
  }
  try {
    return value(0) ?? null
  } catch {
    return null
  }
}

function itunesLists(root: any, fallbackName: string): SourceList[] {
  if (!root || typeof root !== "object" || !root.Tracks || typeof root.Tracks !== "object") return []
  const byId = new Map<string, SourceTrack>()
  for (const [id, raw] of Object.entries(root.Tracks as Record<string, any>)) {
    if (!raw || typeof raw !== "object" || raw.Podcast === true || raw.Movie === true || raw["TV Show"] === true) continue
    const t = track(raw.Name, raw.Artist || raw["Album Artist"], parseDuration(raw["Total Time"], "ms"), raw.Album)
    if (t) byId.set(String(raw["Track ID"] ?? id), t)
  }
  const lists: SourceList[] = []
  let master: SourceList | null = null
  for (const p of Array.isArray(root.Playlists) ? root.Playlists.slice(0, MAX_LISTS) : []) {
    if (!p || typeof p !== "object" || p.Folder === true || p["Distinguished Kind"] != null || p.Visible === false) continue
    const items = Array.isArray(p["Playlist Items"]) ? p["Playlist Items"] : []
    const tracks = items.map((it: any) => byId.get(String(it?.["Track ID"])) ?? null)
    if (p.Master === true) master = list("", tracks)
    else if (tracks.some(Boolean)) lists.push(list(str(p.Name) || fallbackName, tracks))
  }
  if (master?.tracks.length) lists.push({ ...master, name: fallbackName })
  if (!lists.length && byId.size) lists.push(list(fallbackName, [...byId.values()]))
  return lists
}

// ── M3U ──────────────────────────────────────────────────────────────────────

function parseM3u(lines: string[], fallbackName: string): SourceList {
  let name = fallbackName
  let info: { duration: number; text: string } | null = null
  const tracks: (SourceTrack | null)[] = []
  const flush = (location: string | null) => {
    const id = location ? videoIdIn(location) : null
    let text = info?.text ?? ""
    if (!text && location && !id) {
      // No #EXTINF: the file's own name usually reads "Artist - Title".
      let file = location.replace(/[?#].*$/, "").replace(/^.*[\\/]/, "")
      try {
        file = decodeURIComponent(file)
      } catch {
        /* not encoded */
      }
      text = file.replace(/\.[A-Za-z0-9]{2,5}$/, "").replace(/^\d{1,3}[\s.\-_]+(?=\S)/, "")
    }
    if (text || id) {
      const { artist, title } = splitArtistTitle(text)
      const t = track(title || id, artist, info?.duration ?? 0)
      if (t && id) t.videoId = id
      tracks.push(t)
    }
    info = null
  }
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (/^#EXTINF:/i.test(line)) {
      if (info) flush(null)
      const rest = line.slice(8)
      const comma = rest.indexOf(",")
      const head = comma >= 0 ? rest.slice(0, comma) : rest
      const sec = Number(head.trim().split(/\s/)[0])
      info = { duration: sec > 0 ? parseDuration(sec, "s") : 0, text: comma >= 0 ? rest.slice(comma + 1) : "" }
    } else if (/^#PLAYLIST:/i.test(line)) name = clean(line.slice(10)) || name
    else if (!line.startsWith("#")) flush(line)
  }
  if (info) flush(null)
  return list(name, tracks)
}

// ── Plain text ───────────────────────────────────────────────────────────────

function parseLines(lines: string[], fallbackName: string): SourceList {
  const tracks: (SourceTrack | null)[] = []
  for (const raw of lines) {
    let line = clean(raw)
    if (!line || line.startsWith("#") || line.startsWith("//") || raw.length > 600) continue
    const id = videoIdIn(line)
    if (id && /^\S+$/.test(line)) {
      tracks.push({ title: id, artist: "", duration: 0, videoId: id })
      continue
    }
    // "1. Artist - Title", "Artist - Title (3:45)", "Artist - Title 3:45".
    line = line.replace(/^\d{1,4}[.)]\s+/, "")
    let duration = 0
    const time = /\s*[([]?\s*((?:\d{1,2}:)?\d{1,3}:\d{2})\s*[)\]]?$/.exec(line)
    if (time && time.index > 0) {
      duration = parseDuration(time[1])
      line = line.slice(0, time.index)
    }
    const { artist, title } = splitArtistTitle(line)
    tracks.push(track(title, artist, duration))
  }
  return list(fallbackName, tracks)
}

// ── All together ─────────────────────────────────────────────────────────────

/**
 * The playlists in a file, told by what it holds (the name only breaks a tie).
 * Null when nothing in it reads as a song list.
 */
export function parseImportFile(text: string, fileName?: string): ParsedFile | null {
  const body = text.replace(/^\uFEFF/, "")
  const head = body.trimStart().slice(0, 2000)
  const ext = (/\.([A-Za-z0-9]{1,5})$/.exec(fileName ?? "")?.[1] ?? "").toLowerCase()
  const name = baseName(fileName)
  // Unreadable bytes (a picture, a zip): not a list.
  const bad = (body.slice(0, 20000).match(/[\uFFFD\u0001-\u0008\u000e-\u001a]/g)?.length ?? 0) / Math.max(1, Math.min(body.length, 20000))
  if (!head.trim() || bad > 0.02) return null

  const done = (format: FileFormat, lists: SourceList[]): ParsedFile | null => {
    const kept = lists.filter((l) => l.tracks.length)
    return kept.length ? { format, lists: kept } : null
  }

  if (head.startsWith("<")) {
    if (/<plist|<!DOCTYPE plist|<key>Tracks<\/key>/i.test(body.slice(0, 5000))) return done("itunes-xml", itunesLists(parsePlist(body), name))
    return null
  }
  if (head.startsWith("{") || head.startsWith("[")) {
    try {
      const lists = parseJson(JSON.parse(body), name)
      const spotify = /"(trackName|artistName|master_metadata_track_name)"/.test(body.slice(0, 200000))
      return done(spotify ? "spotify-json" : "json", lists)
    } catch {
      return null
    }
  }
  const lines = body.split(/\r\n|\n|\r/)
  if (/^#EXTM3U/i.test(head) || /^#EXTINF:/im.test(body.slice(0, 20000)) || ext === "m3u" || ext === "m3u8") return done("m3u", [parseM3u(lines, name)])
  const table = parseTable(body, name)
  if (table) return done(table.format, table.lists)
  return done("text", [parseLines(lines, name)])
}
