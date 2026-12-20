//! "Import playlist" from a Spotify, Deezer or Apple Music link: the playlist's
//! or album's name and songs, read from this device the way a browser would see
//! them (the services' public pages and APIs: no account, no key, no cookies),
//! never through Beatra's server. The songs then go through the same matching
//! on YouTube Music as an imported file (src/lib/import).
//!
//! What the page hands in is only a link. It is read here into a service, a
//! kind (playlist or album) and an id that is checked strictly, and the
//! addresses asked are built from those: https only, a fixed list of hosts,
//! redirects only on the same host (Apple's page adds the name to its address)
//! or, for the services' short links, only when they lead to a playlist or an
//! album on a known host. Size and time caps on everything.
//!
//! Where the songs come from:
//! - Deezer: its public API (api.deezer.com), page by page.
//! - Spotify: the embed page (open.spotify.com/embed/…), whose inlined data
//!   lists the first 100 songs; longer playlists need Exportify's file.
//! - Apple Music: albums from the iTunes lookup API, playlists from the data
//!   Apple inlines in the playlist's own page.

use std::sync::OnceLock;
use std::time::Duration;

use futures_util::StreamExt;
use reqwest::{redirect, Client, StatusCode};
use serde::Serialize;
use serde_json::Value;
use url::Url;

use crate::error::{AppError, AppResult};

/// The import's cap on one list, as for YouTube playlists (src/lib/import/client.ts).
pub const MAX_TRACKS: usize = 1000;
/// Spotify's embed page lists this many songs at most.
const SPOTIFY_EMBED_MAX: usize = 100;
/// Deezer's largest page.
const DEEZER_PAGE: usize = 100;
const MAX_INPUT: usize = 1000;
/// Pages and answers are far smaller (Apple's playlist page is about 0.5 MB).
const MAX_PAGE_BODY: usize = 8 * 1024 * 1024;
const MAX_JSON_BODY: usize = 4 * 1024 * 1024;
/// A short link's landing page, read only for the address in it.
const MAX_SHORT_BODY: usize = 1024 * 1024;
const MAX_HOPS: usize = 4;
/// The whole import of one link, every page included.
const DEADLINE: Duration = Duration::from_secs(90);

/// The services' pages answer a browser; this is one.
const USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

/// Hosts the songs are read from.
const DATA_HOSTS: [&str; 4] = ["api.deezer.com", "open.spotify.com", "itunes.apple.com", "music.apple.com"];
/// The services' short links: only ever followed to a playlist or album link.
const SHORT_HOSTS: [&str; 4] = ["spotify.link", "deezer.page.link", "dzr.page.link", "link.deezer.com"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Service {
    Spotify,
    Deezer,
    Apple,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Playlist,
    Album,
}

/// A playlist or album on one of the services, its id checked.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Target {
    pub service: Service,
    pub kind: Kind,
    pub id: String,
    /// Apple Music's storefront ("us", "tr"): the songs are that country's.
    pub store: String,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Link {
    Target(Target),
    /// A short link (spotify.link, link.deezer.com, …), resolved before reading.
    Short(Url),
}

/// One song as the service lists it (src/lib/import/types.ts SourceTrack).
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LinkTrack {
    pub title: String,
    /// All artists, as the service wrote them.
    pub artist: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub album: Option<String>,
    /// Seconds; 0 when the service did not say.
    pub duration: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub isrc: Option<String>,
}

/// A playlist or album (src/lib/import/types.ts SourceList, and where it came from).
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LinkList {
    pub service: Service,
    pub name: String,
    pub tracks: Vec<LinkTrack>,
    /// Songs past MAX_TRACKS, left out.
    pub dropped: u32,
    /// The service shows only this many songs through a link (Spotify's embed,
    /// a long Apple Music playlist): the rest needs an exported file.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub capped: Option<u32>,
}

// ── Links ──

fn spotify_id(s: &str) -> bool {
    (16..=32).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_alphanumeric())
}

fn digits(s: &str, max: usize) -> bool {
    !s.is_empty() && s.len() <= max && s.bytes().all(|b| b.is_ascii_digit())
}

fn apple_playlist_id(s: &str) -> bool {
    s.len() > 3 && s.len() <= 100 && s.starts_with("pl.") && s[3..].bytes().all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'_' || b == b'-')
}

fn store_code(s: &str) -> bool {
    s.len() == 2 && s.bytes().all(|b| b.is_ascii_lowercase())
}

fn kind_of(segment: &str) -> Option<Kind> {
    match segment.to_ascii_lowercase().as_str() {
        "playlist" => Some(Kind::Playlist),
        "album" => Some(Kind::Album),
        _ => None,
    }
}

fn target(service: Service, kind: Kind, id: &str, store: &str) -> Option<Link> {
    Some(Link::Target(Target { service, kind, id: id.to_string(), store: store.to_string() }))
}

/// `spotify:playlist:ID`, `spotify:album:ID`, `spotify:user:NAME:playlist:ID`.
fn spotify_uri(text: &str) -> Option<Link> {
    let rest = text.strip_prefix("spotify:")?;
    let parts: Vec<&str> = rest.split(':').collect();
    let at = parts.iter().position(|p| kind_of(p).is_some())?;
    let id = parts.get(at + 1)?;
    (parts.len() == at + 2 && spotify_id(id)).then(|| target(Service::Spotify, kind_of(parts[at])?, id, ""))?
}

/// What a pasted link points at; None for anything this cannot read.
pub fn parse_link(input: &str) -> Option<Link> {
    let text = input.trim();
    if text.is_empty() || text.len() > MAX_INPUT || text.chars().any(char::is_whitespace) {
        return None;
    }
    if text.len() > 8 && text[..8].eq_ignore_ascii_case("spotify:") {
        return spotify_uri(&format!("spotify:{}", &text[8..]));
    }
    let lower = text.to_ascii_lowercase();
    let with_scheme = if lower.starts_with("https://") || lower.starts_with("http://") { text.to_string() } else { format!("https://{text}") };
    let url = Url::parse(&with_scheme).ok()?;
    if !matches!(url.scheme(), "https" | "http") || !url.username().is_empty() || url.password().is_some() || url.port().is_some() {
        return None;
    }
    let host = url.host_str()?.to_ascii_lowercase();
    let parts: Vec<&str> = url.path_segments().map(|s| s.filter(|p| !p.is_empty()).collect()).unwrap_or_default();

    if SHORT_HOSTS.contains(&host.as_str()) {
        if parts.is_empty() || url.path().len() > 200 {
            return None;
        }
        let mut short = url.clone();
        short.set_scheme("https").ok()?;
        short.set_fragment(None);
        return Some(Link::Short(short));
    }
    match host.as_str() {
        "open.spotify.com" | "play.spotify.com" => {
            // /intl-tr/playlist/ID, /embed/album/ID, /user/NAME/playlist/ID
            let at = parts.iter().position(|p| kind_of(p).is_some())?;
            let intl = |p: &str| p.len() <= 12 && p.to_ascii_lowercase().starts_with("intl-");
            let embed = |p: &str| p.eq_ignore_ascii_case("embed");
            let prefix_ok = match &parts[..at] {
                [] => true,
                [a] => intl(a) || embed(a),
                [a, b] => (intl(a) && embed(b)) || a.eq_ignore_ascii_case("user"),
                _ => false,
            };
            let id = parts.get(at + 1)?;
            (prefix_ok && spotify_id(id)).then(|| target(Service::Spotify, kind_of(parts[at])?, id, ""))?
        }
        "deezer.com" | "www.deezer.com" => {
            // /playlist/ID, /tr/album/ID, /pt-br/playlist/ID
            let (lang, rest) = match parts.first() {
                Some(p) if kind_of(p).is_none() => (Some(*p), &parts[1..]),
                _ => (None, &parts[..]),
            };
            // "tr", "pt-br"
            let lang_ok = lang.is_none_or(|l| {
                let (a, b) = l.split_once('-').unwrap_or((l, "xx"));
                a.len() == 2 && b.len() == 2 && a.bytes().chain(b.bytes()).all(|c| c.is_ascii_alphabetic())
            });
            let kind = kind_of(rest.first()?)?;
            let id = rest.get(1)?;
            (lang_ok && digits(id, 15)).then(|| target(Service::Deezer, kind, id, ""))?
        }
        "music.apple.com" | "geo.music.apple.com" => {
            // /us/album/NAME/ID, /us/album/ID, /tr/playlist/NAME/pl.ID, /playlist/pl.ID
            let (store, rest) = match parts.first() {
                Some(p) if store_code(&p.to_ascii_lowercase()) => (p.to_ascii_lowercase(), &parts[1..]),
                _ => ("us".to_string(), &parts[..]),
            };
            let kind = kind_of(rest.first()?)?;
            let id = match rest.len() {
                2 => rest[1],
                3 => rest[2],
                _ => return None,
            };
            let ok = match kind {
                Kind::Album => digits(id, 15),
                Kind::Playlist => apple_playlist_id(id),
            };
            ok.then(|| target(Service::Apple, kind, id, &store))?
        }
        _ => None,
    }
}

/// The first playlist or album link in a short link's landing page (spotify.link
/// answers with a page rather than a redirect).
fn link_in_page(html: &str) -> Option<Target> {
    let text = html.replace("\\u002F", "/").replace("\\u002f", "/").replace("\\/", "/").replace("&amp;", "&").replace("&#x2F;", "/");
    for start in ["https://open.spotify.com/", "https://www.deezer.com/", "https://deezer.com/"] {
        let mut from = 0;
        while let Some(at) = text[from..].find(start) {
            let begin = from + at;
            let end = text[begin..].find(|c: char| matches!(c, '"' | '\'' | '<' | '>' | '\\' | '`') || c.is_whitespace()).map_or(text.len(), |e| begin + e);
            if let Some(Link::Target(t)) = parse_link(&text[begin..end.min(begin + MAX_INPUT)]) {
                return Some(t);
            }
            from = begin + start.len();
        }
    }
    None
}

// ── Reading what the services send ──

fn clean(text: Option<&str>, max: usize) -> Option<String> {
    let text: String = text?.chars().map(|c| if c == '\u{a0}' { ' ' } else { c }).filter(|c| !c.is_control()).collect();
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    (!text.is_empty()).then(|| text.chars().take(max).collect())
}

fn str_at<'a>(v: &'a Value, pointer: &str) -> Option<&'a str> {
    v.pointer(pointer).and_then(Value::as_str)
}

fn seconds_from_ms(v: Option<&Value>) -> u32 {
    v.and_then(Value::as_f64).filter(|n| n.is_finite() && *n > 0.0).map_or(0, |ms| (ms / 1000.0).round().min(86_400.0) as u32)
}

fn seconds(v: Option<&Value>) -> u32 {
    v.and_then(Value::as_f64).filter(|n| n.is_finite() && *n > 0.0).map_or(0, |s| s.round().min(86_400.0) as u32)
}

/// "Album – Artist", the name an imported album's playlist gets.
fn album_name(title: Option<String>, artist: Option<String>) -> Option<String> {
    match (title, artist) {
        (Some(t), Some(a)) => Some(format!("{t} – {a}")),
        (t, _) => t,
    }
}

/// The JSON inside `<script … id="ID" …>…</script>`.
fn script_json<'a>(html: &'a str, id: &str) -> Option<&'a str> {
    let marker = format!("id=\"{id}\"");
    let at = html.find(&marker)?;
    let open = html[..at].rfind("<script")?;
    // The marker belongs to that tag (no '>' between them).
    if html[open..at].contains('>') {
        return None;
    }
    let start = at + html[at..].find('>')? + 1;
    let end = start + html[start..].find("</script>")?;
    Some(&html[start..end])
}

/// Spotify's embed page: `__NEXT_DATA__` → props.pageProps.state.data.entity.
pub fn parse_spotify(html: &str, kind: Kind) -> Option<LinkList> {
    let data: Value = serde_json::from_str(script_json(html, "__NEXT_DATA__")?).ok()?;
    let entity = data.pointer("/props/pageProps/state/data/entity")?;
    let name = clean(entity.get("name").and_then(Value::as_str).or_else(|| entity.get("title").and_then(Value::as_str)), 200)?;
    let list = entity.get("trackList").and_then(Value::as_array)?;
    let album = (kind == Kind::Album).then(|| name.clone());
    let tracks: Vec<LinkTrack> = list
        .iter()
        .filter_map(|t| {
            Some(LinkTrack {
                title: clean(t.get("title").and_then(Value::as_str), 300)?,
                artist: clean(t.get("subtitle").and_then(Value::as_str), 300).unwrap_or_default(),
                album: album.clone(),
                duration: seconds_from_ms(t.get("duration")),
                isrc: None,
            })
        })
        .collect();
    let capped = (kind == Kind::Playlist && list.len() >= SPOTIFY_EMBED_MAX).then_some(list.len() as u32);
    let name = if kind == Kind::Album { album_name(Some(name), clean(entity.get("subtitle").and_then(Value::as_str), 200))? } else { name };
    Some(LinkList { service: Service::Spotify, name, tracks, dropped: 0, capped })
}

/// Deezer's error answer, as an app error: a quota hit (code 4) is "busy",
/// anything else (no such list, a private one) "unavailable".
fn deezer_error(v: &Value) -> Option<AppError> {
    let e = v.get("error")?;
    Some(if e.get("code").and_then(Value::as_i64) == Some(4) { AppError::Busy } else { AppError::Unavailable })
}

/// A Deezer playlist's or album's own answer: the list's name, the album's
/// title (for its songs, which do not repeat it) and the song count.
pub fn parse_deezer_info(v: &Value, kind: Kind) -> AppResult<(String, Option<String>, usize)> {
    if let Some(e) = deezer_error(v) {
        return Err(e);
    }
    let title = clean(v.get("title").and_then(Value::as_str), 200).ok_or(AppError::Unavailable)?;
    let total = v.get("nb_tracks").and_then(Value::as_u64).unwrap_or(0) as usize;
    Ok(match kind {
        Kind::Playlist => (title, None, total),
        Kind::Album => (album_name(Some(title.clone()), clean(str_at(v, "/artist/name"), 200)).unwrap_or_default(), Some(title), total),
    })
}

/// One page of a Deezer playlist's or album's songs, and whether there is another.
pub fn parse_deezer_page(v: &Value, album: Option<&str>) -> AppResult<(Vec<LinkTrack>, bool)> {
    if let Some(e) = deezer_error(v) {
        return Err(e);
    }
    let rows = v.get("data").and_then(Value::as_array).ok_or(AppError::Unavailable)?;
    let tracks = rows
        .iter()
        .filter_map(|t| {
            let isrc = clean(t.get("isrc").and_then(Value::as_str), 20).filter(|i| i.len() == 12 && i.bytes().all(|b| b.is_ascii_alphanumeric()));
            Some(LinkTrack {
                title: clean(t.get("title").and_then(Value::as_str), 300)?,
                artist: clean(str_at(t, "/artist/name"), 300).unwrap_or_default(),
                album: clean(str_at(t, "/album/title"), 300).or_else(|| album.map(str::to_string)),
                duration: seconds(t.get("duration")),
                isrc,
            })
        })
        .collect();
    let more = v.get("next").and_then(Value::as_str).is_some_and(|n| !n.is_empty()) && !rows.is_empty();
    Ok((tracks, more))
}

/// The iTunes lookup answer for an album (`entity=song`): the album, then its songs.
pub fn parse_itunes_album(v: &Value) -> Option<LinkList> {
    let results = v.get("results").and_then(Value::as_array)?;
    let collection = results.iter().find(|r| str_at(r, "/wrapperType") == Some("collection"))?;
    let album = clean(str_at(collection, "/collectionName"), 300)?;
    let name = album_name(Some(album.clone()), clean(str_at(collection, "/artistName"), 200))?;
    let mut songs: Vec<&Value> = results.iter().filter(|r| str_at(r, "/wrapperType") == Some("track") && str_at(r, "/kind") == Some("song")).collect();
    let num = |r: &Value, k: &str| r.get(k).and_then(Value::as_u64).unwrap_or(0);
    songs.sort_by_key(|r| (num(r, "discNumber"), num(r, "trackNumber")));
    let tracks = songs
        .into_iter()
        .filter_map(|s| {
            Some(LinkTrack {
                title: clean(str_at(s, "/trackName"), 300)?,
                artist: clean(str_at(s, "/artistName"), 300).unwrap_or_default(),
                album: Some(album.clone()),
                duration: seconds_from_ms(s.get("trackTimeMillis")),
                isrc: None,
            })
        })
        .collect();
    Some(LinkList { service: Service::Apple, name, tracks, dropped: 0, capped: None })
}

/// "Name - Single" / "Name - EP": the album's own name, for the search.
fn apple_album(title: String) -> String {
    for suffix in [" - Single", " - EP"] {
        if let Some(base) = title.strip_suffix(suffix) {
            if !base.is_empty() {
                return base.to_string();
            }
        }
    }
    title
}

/// An Apple Music playlist's page: the data it inlines for its own renderer
/// (`serialized-server-data`): a `trackLockup` section with the songs, a
/// `containerDetailHeaderLockup` with the name and the song count.
pub fn parse_apple_playlist(html: &str) -> Option<LinkList> {
    let data: Value = serde_json::from_str(script_json(html, "serialized-server-data")?).ok()?;
    let sections = data.pointer("/data/0/data/sections").and_then(Value::as_array)?;
    let section = |kind: &str| sections.iter().find(|s| str_at(s, "/itemKind") == Some(kind));
    let items = section("trackLockup").and_then(|s| s.get("items")).and_then(Value::as_array)?;
    let header = section("containerDetailHeaderLockup").and_then(|s| s.pointer("/items/0"));
    let name = header.and_then(|h| clean(str_at(h, "/title"), 200)).unwrap_or_default();
    let tracks: Vec<LinkTrack> = items
        .iter()
        .filter_map(|t| {
            let artist = clean(str_at(t, "/artistName"), 300).or_else(|| clean(str_at(t, "/subtitleLinks/0/title"), 300))?;
            Some(LinkTrack {
                title: clean(str_at(t, "/title"), 300)?,
                artist,
                album: clean(str_at(t, "/tertiaryLinks/0/title"), 300).map(apple_album),
                duration: seconds_from_ms(t.get("duration")),
                isrc: None,
            })
        })
        .collect();
    let total = header.and_then(|h| h.get("trackCount")).and_then(Value::as_u64).unwrap_or(0) as usize;
    let capped = (total > items.len() && !items.is_empty()).then_some(items.len() as u32);
    Some(LinkList { service: Service::Apple, name, tracks, dropped: 0, capped })
}

// ── Requests ──

fn data_allowed(url: &Url) -> bool {
    url.scheme() == "https"
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
        && url.host_str().is_some_and(|h| DATA_HOSTS.contains(&h))
}

/// Follows a redirect only on the host it started from (music.apple.com adds the name).
fn data_client() -> AppResult<&'static Client> {
    static CLIENT: OnceLock<Option<Client>> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            Client::builder()
            .user_agent(USER_AGENT)
            .https_only(true)
            .connect_timeout(Duration::from_secs(10))
            .timeout(Duration::from_secs(20))
            .redirect(redirect::Policy::custom(|attempt| {
                let same_host = attempt.previous().first().and_then(Url::host_str) == attempt.url().host_str();
                if attempt.previous().len() >= 3 {
                    attempt.error("too many redirects")
                } else if same_host && data_allowed(attempt.url()) {
                    attempt.follow()
                } else {
                    attempt.stop()
                }
            }))
            .build()
            .ok()
        })
        .as_ref()
        .ok_or(AppError::Internal)
}

/// Never follows anything: each hop of a short link is checked here.
fn short_client() -> AppResult<&'static Client> {
    static CLIENT: OnceLock<Option<Client>> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            Client::builder()
                .user_agent(USER_AGENT)
                .https_only(true)
                .connect_timeout(Duration::from_secs(10))
                .timeout(Duration::from_secs(12))
                .redirect(redirect::Policy::none())
                .build()
                .ok()
        })
        .as_ref()
        .ok_or(AppError::Internal)
}

async fn read_body(res: reqwest::Response, max: usize) -> AppResult<Vec<u8>> {
    if res.content_length().is_some_and(|n| n as usize > max) {
        return Err(AppError::Unavailable);
    }
    let mut bytes = Vec::new();
    let mut stream = res.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk?;
        if bytes.len() + chunk.len() > max {
            return Err(AppError::Unavailable);
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

fn status_error(status: StatusCode) -> AppError {
    match status.as_u16() {
        429 => AppError::Busy,
        500..=599 => AppError::Network,
        _ => AppError::Unavailable,
    }
}

async fn get(url: &str, max: usize) -> AppResult<Vec<u8>> {
    let parsed = Url::parse(url).map_err(|_| AppError::InvalidInput)?;
    if !data_allowed(&parsed) {
        return Err(AppError::Forbidden);
    }
    let res = data_client()?.get(parsed).header("accept-language", "en-US,en;q=0.9").send().await?;
    if !res.status().is_success() {
        return Err(status_error(res.status()));
    }
    read_body(res, max).await
}

async fn get_json(url: &str) -> AppResult<Value> {
    serde_json::from_slice(&get(url, MAX_JSON_BODY).await?).map_err(|_| AppError::Unavailable)
}

async fn get_page(url: &str) -> AppResult<String> {
    Ok(String::from_utf8_lossy(&get(url, MAX_PAGE_BODY).await?).into_owned())
}

/// A short link, hop by hop, to the playlist or album it leads to.
async fn resolve_short(mut url: Url) -> AppResult<Target> {
    for _ in 0..MAX_HOPS {
        let res = short_client()?.get(url.clone()).send().await?;
        let status = res.status();
        if status.is_redirection() {
            let location = res.headers().get("location").and_then(|v| v.to_str().ok()).ok_or(AppError::Unavailable)?;
            let next = url.join(location).map_err(|_| AppError::Unavailable)?;
            match parse_link(next.as_str()) {
                Some(Link::Target(t)) => return Ok(t),
                Some(Link::Short(s)) => url = s,
                // Not a playlist or an album (a song, the service's "link not found" page).
                None => return Err(AppError::Unavailable),
            }
        } else if status.is_success() {
            let body = read_body(res, MAX_SHORT_BODY).await?;
            return link_in_page(&String::from_utf8_lossy(&body)).ok_or(AppError::Unavailable);
        } else {
            return Err(status_error(status));
        }
    }
    Err(AppError::Unavailable)
}

async fn read_deezer(t: &Target) -> AppResult<LinkList> {
    let kind = if t.kind == Kind::Album { "album" } else { "playlist" };
    let (name, album, total) = parse_deezer_info(&get_json(&format!("https://api.deezer.com/{kind}/{}", t.id)).await?, t.kind)?;
    let mut tracks = Vec::new();
    let mut index = 0;
    while tracks.len() < MAX_TRACKS {
        let url = format!("https://api.deezer.com/{kind}/{}/tracks?limit={DEEZER_PAGE}&index={index}", t.id);
        let (page, more) = parse_deezer_page(&get_json(&url).await?, album.as_deref())?;
        tracks.extend(page);
        index += DEEZER_PAGE;
        if !more || index >= MAX_TRACKS {
            break;
        }
        // Deezer allows 50 requests in 5 seconds; a thousand songs is ten.
        tokio::time::sleep(Duration::from_millis(150)).await;
    }
    tracks.truncate(MAX_TRACKS);
    let dropped = if tracks.len() >= MAX_TRACKS { total.saturating_sub(MAX_TRACKS) as u32 } else { 0 };
    Ok(LinkList { service: Service::Deezer, name, tracks, dropped, capped: None })
}

async fn read_spotify(t: &Target) -> AppResult<LinkList> {
    let kind = if t.kind == Kind::Album { "album" } else { "playlist" };
    let html = get_page(&format!("https://open.spotify.com/embed/{kind}/{}", t.id)).await?;
    parse_spotify(&html, t.kind).ok_or(AppError::Unavailable)
}

async fn read_apple(t: &Target) -> AppResult<LinkList> {
    match t.kind {
        Kind::Album => {
            let url = format!("https://itunes.apple.com/lookup?id={}&country={}&entity=song&limit=200", t.id, t.store);
            parse_itunes_album(&get_json(&url).await?).ok_or(AppError::Unavailable)
        }
        Kind::Playlist => {
            let html = get_page(&format!("https://music.apple.com/{}/playlist/{}", t.store, t.id)).await?;
            parse_apple_playlist(&html).ok_or(AppError::Unavailable)
        }
    }
}

async fn read(input: &str) -> AppResult<LinkList> {
    let target = match parse_link(input).ok_or(AppError::InvalidInput)? {
        Link::Target(t) => t,
        Link::Short(url) => resolve_short(url).await?,
    };
    let mut list = match target.service {
        Service::Deezer => read_deezer(&target).await?,
        Service::Spotify => read_spotify(&target).await?,
        Service::Apple => read_apple(&target).await?,
    };
    if list.tracks.len() > MAX_TRACKS {
        list.dropped += (list.tracks.len() - MAX_TRACKS) as u32;
        list.tracks.truncate(MAX_TRACKS);
    }
    Ok(list)
}

/// A Spotify, Deezer or Apple Music playlist or album, from its link.
#[tauri::command(async)]
pub async fn import_link(url: String) -> AppResult<LinkList> {
    match tokio::time::timeout(DEADLINE, read(&url)).await {
        Ok(result) => result,
        Err(_) => Err(AppError::Timeout),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn t(service: Service, kind: Kind, id: &str, store: &str) -> Option<Link> {
        target(service, kind, id, store)
    }

    #[test]
    fn spotify_links() {
        let pl = || t(Service::Spotify, Kind::Playlist, "37i9dQZF1DXcBWIGoYBM5M", "");
        assert_eq!(parse_link("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc123"), pl());
        assert_eq!(parse_link("open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M"), pl());
        assert_eq!(parse_link("https://open.spotify.com/intl-tr/playlist/37i9dQZF1DXcBWIGoYBM5M"), pl());
        assert_eq!(parse_link("https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M"), pl());
        assert_eq!(parse_link("https://open.spotify.com/user/someone/playlist/37i9dQZF1DXcBWIGoYBM5M"), pl());
        assert_eq!(parse_link("spotify:playlist:37i9dQZF1DXcBWIGoYBM5M"), pl());
        assert_eq!(parse_link("spotify:user:someone:playlist:37i9dQZF1DXcBWIGoYBM5M"), pl());
        assert_eq!(parse_link("https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy"), t(Service::Spotify, Kind::Album, "4aawyAB9vmqN3uQ7FjRGTy", ""));
        assert_eq!(parse_link("spotify:album:4aawyAB9vmqN3uQ7FjRGTy"), t(Service::Spotify, Kind::Album, "4aawyAB9vmqN3uQ7FjRGTy", ""));
        // A song, an artist, a bad id, someone else's host.
        assert_eq!(parse_link("https://open.spotify.com/track/3zOYmiNOuyDL0ClxJcEJ0T"), None);
        assert_eq!(parse_link("https://open.spotify.com/artist/0TnOYISbd1XYRBk9myaseg"), None);
        assert_eq!(parse_link("https://open.spotify.com/playlist/../../x"), None);
        assert_eq!(parse_link("https://open.spotify.com/foo/playlist/37i9dQZF1DXcBWIGoYBM5M"), None);
        assert_eq!(parse_link("https://open.spotify.com.evil.example/playlist/37i9dQZF1DXcBWIGoYBM5M"), None);
        assert_eq!(parse_link("https://user@open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M"), None);
        assert_eq!(parse_link("https://open.spotify.com:8443/playlist/37i9dQZF1DXcBWIGoYBM5M"), None);
        assert_eq!(parse_link("spotify:track:3zOYmiNOuyDL0ClxJcEJ0T"), None);
        assert_eq!(parse_link("spotify:playlist:37i9dQZF1DXcBWIGoYBM5M:extra"), None);
    }

    #[test]
    fn deezer_links() {
        assert_eq!(parse_link("https://www.deezer.com/playlist/908622995"), t(Service::Deezer, Kind::Playlist, "908622995", ""));
        assert_eq!(parse_link("https://www.deezer.com/tr/playlist/908622995?utm_source=deezer"), t(Service::Deezer, Kind::Playlist, "908622995", ""));
        assert_eq!(parse_link("deezer.com/en/album/302127"), t(Service::Deezer, Kind::Album, "302127", ""));
        assert_eq!(parse_link("https://www.deezer.com/pt-br/album/302127"), t(Service::Deezer, Kind::Album, "302127", ""));
        assert_eq!(parse_link("https://www.deezer.com/track/116348632"), None);
        assert_eq!(parse_link("https://www.deezer.com/playlist/abc"), None);
        assert_eq!(parse_link("https://www.deezer.com/some/thing/playlist/1"), None);
        assert_eq!(parse_link("https://www.deezer.com/deezer-links-404"), None);
    }

    #[test]
    fn apple_links() {
        assert_eq!(
            parse_link("https://music.apple.com/us/album/in-between-dreams/1440857781"),
            t(Service::Apple, Kind::Album, "1440857781", "us")
        );
        assert_eq!(parse_link("https://music.apple.com/tr/album/1440857781?i=1440857786"), t(Service::Apple, Kind::Album, "1440857781", "tr"));
        assert_eq!(
            parse_link("https://music.apple.com/us/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb"),
            t(Service::Apple, Kind::Playlist, "pl.f4d106fed2bd41149aaacabb233eb5eb", "us")
        );
        assert_eq!(parse_link("https://music.apple.com/pe/playlist/pl.u-abc123XYZ"), t(Service::Apple, Kind::Playlist, "pl.u-abc123XYZ", "pe"));
        assert_eq!(parse_link("music.apple.com/playlist/pl.u-abc123XYZ"), t(Service::Apple, Kind::Playlist, "pl.u-abc123XYZ", "us"));
        assert_eq!(parse_link("https://music.apple.com/us/song/better-together/1440857786"), None);
        assert_eq!(parse_link("https://music.apple.com/us/playlist/x/1440857786"), None);
        assert_eq!(parse_link("https://music.apple.com/us/album/x/pl.abc"), None);
        assert_eq!(parse_link("https://music.apple.com/usa/album/x/1"), None);
    }

    #[test]
    fn short_and_other_links() {
        assert!(matches!(parse_link("https://spotify.link/AbC123"), Some(Link::Short(u)) if u.as_str() == "https://spotify.link/AbC123"));
        assert!(matches!(parse_link("http://link.deezer.com/s/30abc"), Some(Link::Short(u)) if u.scheme() == "https"));
        assert!(matches!(parse_link("deezer.page.link/xyz"), Some(Link::Short(_))));
        assert_eq!(parse_link("https://spotify.link/"), None);
        assert_eq!(parse_link("https://tidal.com/browse/playlist/abc"), None);
        assert_eq!(parse_link("https://www.youtube.com/playlist?list=PLabc"), None);
        assert_eq!(parse_link("Daft Punk Get Lucky"), None);
        assert_eq!(parse_link(""), None);
        assert_eq!(parse_link("ftp://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M"), None);
    }

    #[test]
    fn short_link_pages() {
        let page = r#"<html><head><meta property="og:url" content="https:\/\/open.spotify.com\/playlist\/37i9dQZF1DXcBWIGoYBM5M?si=x&amp;y=1"></head>
            <a href="https://open.spotify.com/track/3zOYmiNOuyDL0ClxJcEJ0T">x</a></html>"#;
        assert_eq!(link_in_page(page).map(|t| t.id), Some("37i9dQZF1DXcBWIGoYBM5M".to_string()));
        let page = r#"<script>location.href = "https://www.deezer.com/tr/album/302127?deferredFl=1";</script>"#;
        assert_eq!(link_in_page(page).map(|t| (t.service, t.kind)), Some((Service::Deezer, Kind::Album)));
        assert_eq!(link_in_page("<a href=\"https://open.spotify.com/track/3zOYmiNOuyDL0ClxJcEJ0T\">"), None);
        assert_eq!(link_in_page("<a href=\"https://evil.example/?u=https://open.spotify.com.evil/playlist/37i9dQZF1DXcBWIGoYBM5M\">"), None);
    }

    const SPOTIFY_PLAYLIST: &str = r#"<!DOCTYPE html><html><body><div id="__next"></div><script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"state":{"data":{"entity":{"type":"playlist","name":"Today’s Top Hits","title":"Today’s Top Hits","subtitle":"Spotify","trackList":[{"uri":"spotify:track:3zOYmiNOuyDL0ClxJcEJ0T","title":"Stop The Wedding!","subtitle":"Ashe","duration":198840},{"uri":"spotify:track:6OmhkSOpvYBokMKQxpIGx2","title":"Global Warming (feat. Sensato)","subtitle":"Pitbull,\u00a0Sensato","duration":85400},{"uri":"spotify:track:x","title":"","subtitle":"Nobody","duration":1}]}}}}}}</script></body></html>"#;

    #[test]
    fn spotify_embed() {
        let list = parse_spotify(SPOTIFY_PLAYLIST, Kind::Playlist).unwrap();
        assert_eq!(list.name, "Today’s Top Hits");
        assert_eq!(list.tracks.len(), 2);
        assert_eq!(list.tracks[0], LinkTrack { title: "Stop The Wedding!".into(), artist: "Ashe".into(), album: None, duration: 199, isrc: None });
        assert_eq!(list.tracks[1].artist, "Pitbull, Sensato");
        assert_eq!(list.capped, None);

        let album = SPOTIFY_PLAYLIST.replace("\"type\":\"playlist\",\"name\":\"Today’s Top Hits\"", "\"type\":\"album\",\"name\":\"Global Warming\"").replace("\"subtitle\":\"Spotify\"", "\"subtitle\":\"Pitbull\"");
        let list = parse_spotify(&album, Kind::Album).unwrap();
        assert_eq!(list.name, "Global Warming – Pitbull");
        assert_eq!(list.tracks[0].album.as_deref(), Some("Global Warming"));

        // The embed's ceiling: 100 songs means there may be more.
        let rows: Vec<String> = (0..100).map(|i| format!(r#"{{"title":"Song {i}","subtitle":"A","duration":1000}}"#)).collect();
        let full = format!(r#"<script id="__NEXT_DATA__" type="application/json">{{"props":{{"pageProps":{{"state":{{"data":{{"entity":{{"name":"Big","trackList":[{}]}}}}}}}}}}}}</script>"#, rows.join(","));
        let list = parse_spotify(&full, Kind::Playlist).unwrap();
        assert_eq!((list.tracks.len(), list.capped), (100, Some(100)));

        assert!(parse_spotify("<html>no data</html>", Kind::Playlist).is_none());
        assert!(parse_spotify(r#"<script id="__NEXT_DATA__" type="application/json">{"props":{}}</script>"#, Kind::Playlist).is_none());
        assert!(parse_spotify(r#"<script id="__NEXT_DATA__" type="application/json">{not json</script>"#, Kind::Playlist).is_none());
    }

    #[test]
    fn deezer_answers() {
        let info: Value = serde_json::from_str(r#"{"id":908622995,"title":"En mode 60","nb_tracks":1250,"public":true}"#).unwrap();
        assert_eq!(parse_deezer_info(&info, Kind::Playlist).unwrap(), ("En mode 60".to_string(), None, 1250));
        let info: Value = serde_json::from_str(r#"{"id":302127,"title":"Discovery","nb_tracks":14,"artist":{"name":"Daft Punk"}}"#).unwrap();
        assert_eq!(parse_deezer_info(&info, Kind::Album).unwrap(), ("Discovery – Daft Punk".to_string(), Some("Discovery".to_string()), 14));
        let missing: Value = serde_json::from_str(r#"{"error":{"type":"DataException","message":"no data","code":800}}"#).unwrap();
        assert!(matches!(parse_deezer_info(&missing, Kind::Playlist), Err(AppError::Unavailable)));
        let quota: Value = serde_json::from_str(r#"{"error":{"type":"Exception","message":"Quota limit exceeded","code":4}}"#).unwrap();
        assert!(matches!(parse_deezer_page(&quota, None), Err(AppError::Busy)));

        let page: Value = serde_json::from_str(
            r#"{"data":[{"id":116348632,"title":"Hey Jude (Remastered 2015)","isrc":"GBUM71505902","duration":429,"artist":{"name":"The Beatles"},"album":{"title":"1 (Remastered 2015)"}},
                {"id":1,"title":"No artist","duration":0,"isrc":"bad"},{"id":2,"duration":10}],"total":1250,"next":"https://api.deezer.com/playlist/908622995/tracks?limit=100&index=100"}"#,
        )
        .unwrap();
        let (tracks, more) = parse_deezer_page(&page, None).unwrap();
        assert!(more);
        assert_eq!(tracks.len(), 2);
        assert_eq!(
            tracks[0],
            LinkTrack { title: "Hey Jude (Remastered 2015)".into(), artist: "The Beatles".into(), album: Some("1 (Remastered 2015)".into()), duration: 429, isrc: Some("GBUM71505902".into()) }
        );
        assert_eq!((tracks[1].artist.as_str(), tracks[1].isrc.as_deref()), ("", None));

        // An album's songs carry no album of their own.
        let page: Value = serde_json::from_str(r#"{"data":[{"title":"One More Time","duration":320,"artist":{"name":"Daft Punk"}}],"total":14}"#).unwrap();
        let (tracks, more) = parse_deezer_page(&page, Some("Discovery")).unwrap();
        assert!(!more);
        assert_eq!(tracks[0].album.as_deref(), Some("Discovery"));
    }

    #[test]
    fn itunes_album() {
        let v: Value = serde_json::from_str(
            r#"{"resultCount":4,"results":[
                {"wrapperType":"collection","collectionType":"Album","artistName":"Jack Johnson","collectionName":"In Between Dreams (Bonus Track Version)"},
                {"wrapperType":"track","kind":"song","artistName":"Jack Johnson","trackName":"Never Know","trackTimeMillis":212000,"discNumber":1,"trackNumber":2},
                {"wrapperType":"track","kind":"song","artistName":"Jack Johnson","trackName":"Better Together","trackTimeMillis":207679,"discNumber":1,"trackNumber":1},
                {"wrapperType":"track","kind":"music-video","artistName":"Jack Johnson","trackName":"A video","trackTimeMillis":1}]}"#,
        )
        .unwrap();
        let list = parse_itunes_album(&v).unwrap();
        assert_eq!(list.name, "In Between Dreams (Bonus Track Version) – Jack Johnson");
        assert_eq!(list.tracks.iter().map(|t| t.title.as_str()).collect::<Vec<_>>(), ["Better Together", "Never Know"]);
        assert_eq!(list.tracks[0].duration, 208);
        assert_eq!(list.tracks[0].album.as_deref(), Some("In Between Dreams (Bonus Track Version)"));
        assert!(parse_itunes_album(&serde_json::from_str(r#"{"resultCount":0,"results":[]}"#).unwrap()).is_none());
    }

    const APPLE_PLAYLIST: &str = r#"<html><head></head><body><script type="application/json" id="serialized-server-data">{"data":[{"intent":{"$kind":"PlaylistDetailPageIntent"},"data":{"sections":[
        {"id":"playlist-detail-header-section","itemKind":"containerDetailHeaderLockup","items":[{"title":"Today’s Hits","trackCount":3}]},
        {"id":"track-list","itemKind":"trackLockup","items":[
            {"title":"Housewife","artistName":"Tate McRae","duration":208810,"tertiaryLinks":[{"title":"Housewife - Single"}],"subtitleLinks":[{"title":"Tate McRae"}]},
            {"title":"White Keys","duration":180000,"tertiaryLinks":[{"title":"White Keys - EP"}],"subtitleLinks":[{"title":"Dominic Fike"}]},
            {"title":"","artistName":"Nobody"}]},
        {"itemKind":"bubbleLockup","items":[]}]}}],"userTokenHash":"x"}</script></body></html>"#;

    #[test]
    fn apple_playlist_page() {
        let list = parse_apple_playlist(APPLE_PLAYLIST).unwrap();
        assert_eq!(list.name, "Today’s Hits");
        assert_eq!(list.tracks.len(), 2);
        assert_eq!(list.tracks[0], LinkTrack { title: "Housewife".into(), artist: "Tate McRae".into(), album: Some("Housewife".into()), duration: 209, isrc: None });
        assert_eq!((list.tracks[1].artist.as_str(), list.tracks[1].album.as_deref()), ("Dominic Fike", Some("White Keys")));
        assert_eq!(list.capped, None);

        // The page lists fewer songs than the playlist has.
        let long = APPLE_PLAYLIST.replace("\"trackCount\":3", "\"trackCount\":250");
        assert_eq!(parse_apple_playlist(&long).unwrap().capped, Some(3));
        assert!(parse_apple_playlist("<html></html>").is_none());
        assert!(parse_apple_playlist(r#"<script id="serialized-server-data">{"data":[]}</script>"#).is_none());
    }

    #[test]
    fn scripts_and_hosts() {
        assert_eq!(script_json(r#"<script type="a" id="x">{"a":1}</script>"#, "x"), Some(r#"{"a":1}"#));
        // The id in some other tag is not a script.
        assert_eq!(script_json(r#"<div id="x">{}</div><script>1</script>"#, "x"), None);
        let ok = |u: &str| data_allowed(&Url::parse(u).unwrap());
        assert!(ok("https://api.deezer.com/playlist/1"));
        assert!(ok("https://open.spotify.com/embed/playlist/x"));
        assert!(ok("https://itunes.apple.com/lookup?id=1"));
        assert!(ok("https://music.apple.com/us/playlist/pl.x"));
        assert!(!ok("http://api.deezer.com/playlist/1"));
        assert!(!ok("https://www.deezer.com/playlist/1"));
        assert!(!ok("https://api.deezer.com:444/playlist/1"));
        assert!(!ok("https://spotify.link/x"));
    }

    #[test]
    fn serialized_shape() {
        let list = LinkList {
            service: Service::Deezer,
            name: "N".into(),
            tracks: vec![LinkTrack { title: "T".into(), artist: "A".into(), album: None, duration: 3, isrc: None }],
            dropped: 0,
            capped: None,
        };
        assert_eq!(serde_json::to_string(&list).unwrap(), r#"{"service":"deezer","name":"N","tracks":[{"title":"T","artist":"A","duration":3}],"dropped":0}"#);
    }

    /// Asks the services for real: `cargo test -- --ignored import_link_live`.
    #[tokio::test]
    #[ignore]
    async fn import_link_live() {
        let dz = read("https://www.deezer.com/playlist/908622995").await.unwrap();
        assert!(!dz.tracks.is_empty() && !dz.name.is_empty(), "{dz:?}");
        let dza = read("https://www.deezer.com/album/302127").await.unwrap();
        assert!(dza.tracks.len() >= 10, "{dza:?}");
        let sp = read("https://open.spotify.com/playlist/37i9dQZF1DX5Ejj0EkURtP").await.unwrap();
        assert_eq!(sp.capped, Some(100), "{:?}", sp.name);
        let spa = read("https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy").await.unwrap();
        assert!(spa.tracks.len() > 10 && spa.capped.is_none());
        let am = read("https://music.apple.com/us/album/in-between-dreams-bonus-track-version/1440857781").await.unwrap();
        assert!(am.tracks.len() > 10, "{am:?}");
        let ap = read("https://music.apple.com/us/playlist/pl.f4d106fed2bd41149aaacabb233eb5eb").await.unwrap();
        assert!(ap.tracks.len() > 10 && !ap.name.is_empty(), "{:?}", ap.name);
        assert!(matches!(read("https://www.deezer.com/playlist/1").await, Err(AppError::Unavailable)));
        assert!(matches!(read("https://link.deezer.com/s/30abcd").await, Err(AppError::Unavailable)));
        assert!(matches!(read("https://open.spotify.com/track/3zOYmiNOuyDL0ClxJcEJ0T").await, Err(AppError::InvalidInput)));
    }
}
