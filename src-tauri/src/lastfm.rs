//! Last.fm scrobbling (Settings → Integrations), through Beatra's server.
//!
//! Last.fm's API needs an application secret, which an open-source app cannot
//! keep. So this file never talks to Last.fm: it asks beatra.app (api.rs, the
//! listener's own Beatra sign-in), which holds the secret and the listener's
//! Last.fm session key (sealed) and passes the calls on:
//!   GET/DELETE /api/desktop/v1/lastfm        status / disconnect
//!   POST /api/desktop/v1/lastfm/connect      the last.fm page to allow Beatra
//!   POST /api/desktop/v1/lastfm/now-playing  "now playing" (best effort)
//!   POST /api/desktop/v1/lastfm/scrobble     finished listens, up to 50
//!
//! The option exists only while the server says `available` (it has its
//! Last.fm keys); otherwise the page hides it and nothing here sends anything.
//!
//! The page decides when a song counts as listened (src/lib/scrobble-core.ts:
//! half its length or four minutes, and Last.fm takes only tracks longer than
//! 30 seconds) and reports it here. Finished listens wait in a small queue on
//! disk (retry_queue.rs: at most 2000, about a week offline; the oldest go first) and are sent in
//! batches, with growing pauses after failures, so nothing is lost offline.
//! The queue belongs to the Beatra account that made it: signing out empties
//! it, and another account never sends it.

use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use reqwest::Method;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};
use tokio::sync::Notify;

use crate::error::{AppError, AppResult};
use crate::retry_queue::{backoff_delay, QueueItem};
use crate::AppState;

const STATUS_PATH: &str = "/api/desktop/v1/lastfm";
const CONNECT_PATH: &str = "/api/desktop/v1/lastfm/connect";
const NOW_PLAYING_PATH: &str = "/api/desktop/v1/lastfm/now-playing";
const SCROBBLE_PATH: &str = "/api/desktop/v1/lastfm/scrobble";
/// Where the listener can also remove Beatra from their Last.fm account.
const APPS_PAGE: &str = "https://www.last.fm/settings/applications";
/// The only page the server may send the browser to.
const AUTH_HOST: &str = "www.last.fm";
const AUTH_PATH: &str = "/api/auth/";

/// Scrobbles kept for later at most; past this the oldest are dropped. A
/// week offline is ~2,800 songs: the newest 2000 (Last.fm takes them up to
/// 14 days old, 50 to a request).
pub const QUEUE_MAX: usize = 2000;
const QUEUE_FILE: &str = "lastfm-queue.json";
const LINK_FILE: &str = "lastfm.json";
/// Scrobbles sent together (Last.fm's own batch limit).
const BATCH: usize = 50;
/// A batch stays under the server's 32 KB body cap.
const BATCH_BYTES: usize = 30 * 1024;
/// With nothing to wake it, the queue is looked at again this often.
const IDLE_CHECK: Duration = Duration::from_secs(5 * 60);
/// Longest text sent for a name or a title.
const MAX_FIELD: usize = 512;
/// Last.fm counts only tracks longer than this (seconds).
pub const MIN_TRACK_SEC: f64 = 30.0;
/// Last.fm ignores scrobbles older than two weeks: they are not kept.
const MAX_AGE_SEC: i64 = 14 * 24 * 3600;

// ── What is sent ─────────────────────────────────────────────────────────────

/// A song as the page reports it.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LfTrack {
    pub title: String,
    pub artist: Option<String>,
    #[serde(default)]
    pub album: Option<String>,
    /// Seconds; 0 when not known.
    #[serde(default)]
    pub duration: f64,
}

/// One scrobble, as kept in the queue and sent.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Scrobble {
    /// Unix seconds when the song started.
    pub timestamp: i64,
    pub artist: String,
    pub title: String,
    #[serde(default)]
    pub album: Option<String>,
    /// Whole seconds, when known.
    #[serde(default)]
    pub duration: Option<u32>,
}

/// One line of text, without control characters, at most `MAX_FIELD` characters.
fn field(text: &str) -> String {
    let one_line: String = text.chars().map(|c| if c.is_control() { ' ' } else { c }).collect();
    one_line.trim().chars().take(MAX_FIELD).collect::<String>().trim().to_string()
}

impl Scrobble {
    /// The scrobble for a reported song; None without an artist or a title, or
    /// for a track of 30 seconds or less (Last.fm would not count it).
    pub fn from_track(track: &LfTrack, timestamp: i64) -> Option<Self> {
        let artist = field(track.artist.as_deref().unwrap_or(""));
        let title = field(&track.title);
        if artist.is_empty() || title.is_empty() {
            return None;
        }
        let known = track.duration.is_finite() && track.duration > 0.0 && track.duration < 86_400.0;
        if known && track.duration <= MIN_TRACK_SEC {
            return None;
        }
        Some(Self {
            timestamp,
            artist,
            title,
            album: track.album.as_deref().map(field).filter(|a| !a.is_empty()),
            duration: known.then(|| track.duration.round() as u32),
        })
    }

    fn json(&self) -> Value {
        let mut v = json!({ "title": self.title, "artist": self.artist });
        if let Some(album) = &self.album {
            v["album"] = json!(album);
        }
        if let Some(d) = self.duration {
            v["duration"] = json!(d);
        }
        v
    }
}

impl QueueItem for Scrobble {
    fn same(&self, other: &Self) -> bool {
        self.timestamp == other.timestamp && self.artist == other.artist && self.title == other.title
    }
}

pub type Queue = crate::retry_queue::RetryQueue<Scrobble, QUEUE_MAX>;

/// The body for "now playing".
pub fn now_playing_body(s: &Scrobble) -> Value {
    s.json()
}

/// The body for finished listens.
pub fn scrobbles_body(list: &[Scrobble]) -> Value {
    let items: Vec<Value> = list
        .iter()
        .map(|s| {
            let mut v = s.json();
            v["timestamp"] = json!(s.timestamp);
            v
        })
        .collect();
    json!({ "scrobbles": items })
}

/// The oldest scrobbles that fit one request (at most `BATCH`, under `BATCH_BYTES`).
pub fn fit_batch(mut list: Vec<Scrobble>) -> Vec<Scrobble> {
    list.truncate(BATCH);
    while list.len() > 1 && serde_json::to_vec(&scrobbles_body(&list)).map(|b| b.len()).unwrap_or(usize::MAX) > BATCH_BYTES {
        list.pop();
    }
    list
}

/// What the server's answer means.
#[derive(Debug, PartialEq, Eq)]
pub enum Outcome {
    Sent,
    /// Try again later (offline, rate limited, Last.fm or Beatra unwell, signed out); seconds to wait when said.
    Retry(Option<u64>),
    /// Last.fm no longer accepts the connection: keep the scrobbles, ask the listener to connect again.
    Reconnect,
    /// Not connected (any more), or Last.fm is not offered: the scrobbles have nowhere to go.
    Disconnected,
    /// The data is refused: sending it again would not help.
    Drop,
}

pub fn outcome(status: u16, data: &Value) -> Outcome {
    let error = data.get("error").and_then(Value::as_str).unwrap_or("");
    let retry_after = data.get("retryAfter").and_then(Value::as_u64).map(|s| s.clamp(1, 3600));
    match status {
        200..=299 => Outcome::Sent,
        403 if error == "lastfm_reconnect" => Outcome::Reconnect,
        404 | 409 => Outcome::Disconnected,
        401 | 408 | 429 | 500..=599 => Outcome::Retry(retry_after),
        _ => Outcome::Drop,
    }
}

/// The connect page the server answered, if it is Last.fm's own (https, www.last.fm/api/auth/).
pub fn auth_page(data: &Value) -> Option<url::Url> {
    let url = url::Url::parse(data.get("url")?.as_str()?).ok()?;
    let ok = url.scheme() == "https"
        && url.host_str() == Some(AUTH_HOST)
        && url.port().is_none()
        && url.path() == AUTH_PATH
        && url.username().is_empty()
        && url.password().is_none();
    ok.then_some(url)
}

fn username_ok(name: &str) -> bool {
    !name.is_empty() && name.chars().count() <= 64 && !name.chars().any(char::is_control)
}

// ── State ────────────────────────────────────────────────────────────────────

/// What the server last said about this account's Last.fm, kept on disk so a
/// start without network still knows.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
struct Link {
    /// The Beatra account this is about.
    owner: Option<String>,
    available: bool,
    connected: bool,
    username: Option<String>,
    invalid: bool,
}

impl Link {
    fn from_server(owner: Option<String>, data: &Value) -> Self {
        let available = data.get("available").and_then(Value::as_bool) == Some(true);
        let connected = available && data.get("connected").and_then(Value::as_bool) == Some(true);
        Self {
            owner,
            available,
            connected,
            username: connected.then(|| data.get("username").and_then(Value::as_str).map(field).filter(|u| username_ok(u))).flatten(),
            invalid: connected && data.get("invalid").and_then(Value::as_bool) == Some(true),
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LfStatus {
    /// The server offers Last.fm (show the option at all).
    available: bool,
    connected: bool,
    username: Option<String>,
    /// Last.fm no longer accepts the connection: connect again.
    invalid: bool,
    /// Scrobbles waiting to be sent.
    pending: usize,
}

pub struct Lastfm {
    link: Mutex<Link>,
    queue: Mutex<Queue>,
    /// No request before this (rate limit, Last.fm busy).
    blocked_until: Mutex<Option<Instant>>,
    wake: Notify,
    dir: Option<PathBuf>,
}

impl Lastfm {
    fn new(app: &AppHandle) -> Self {
        let dir = app.path().app_data_dir().ok();
        let queue = Queue::load(dir.as_deref(), QUEUE_FILE);
        let link = dir
            .as_ref()
            .and_then(|d| std::fs::read(d.join(LINK_FILE)).ok())
            .and_then(|b| serde_json::from_slice::<Link>(&b).ok())
            .unwrap_or_default();
        Self { link: Mutex::new(link), queue: Mutex::new(queue), blocked_until: Mutex::new(None), wake: Notify::new(), dir }
    }

    fn link(&self) -> Link {
        self.link.lock().map(|l| l.clone()).unwrap_or_default()
    }

    fn pending(&self) -> usize {
        self.queue.lock().map(|q| q.len()).unwrap_or(0)
    }

    fn status(&self) -> LfStatus {
        let link = self.link();
        LfStatus { available: link.available, connected: link.connected, username: link.username, invalid: link.invalid, pending: self.pending() }
    }

    fn save_queue(&self) {
        let Some(dir) = &self.dir else { return };
        // The snapshot is taken under the file's write lock, so of two saves
        // racing the newer queue is always the one left on disk.
        let saved = crate::retry_queue::save_ordered(dir, QUEUE_FILE, || self.queue.lock().ok().map(|q| q.to_bytes()));
        if let Err(e) = saved {
            log::warn!("lastfm: queue not kept: {e}");
        }
    }

    fn set_link(&self, next: Link) {
        let changed = self.link.lock().map(|mut l| std::mem::replace(&mut *l, next.clone()) != next).unwrap_or(false);
        if !changed {
            return;
        }
        if let Some(dir) = &self.dir {
            let path = dir.join(LINK_FILE);
            if next == Link::default() {
                let _ = std::fs::remove_file(path);
            } else {
                let _ = std::fs::create_dir_all(dir);
                let _ = std::fs::write(path, serde_json::to_vec(&next).unwrap_or_default());
            }
        }
    }

    fn clear_queue(&self) {
        if let Ok(mut q) = self.queue.lock() {
            if q.len() == 0 {
                return;
            }
            q.clear();
        }
        self.save_queue();
    }

    fn mark(&self, f: impl FnOnce(&mut Link)) {
        let mut next = self.link();
        f(&mut next);
        self.set_link(next);
    }

    fn blocked_for(&self) -> Option<Duration> {
        let until = (*self.blocked_until.lock().ok()?)?;
        until.checked_duration_since(Instant::now())
    }

    fn block(&self, secs: u64) {
        if let Ok(mut until) = self.blocked_until.lock() {
            *until = Some(Instant::now() + Duration::from_secs(secs.clamp(1, 3600)));
        }
    }

    /// Whether scrobbles may be sent now: connected and accepted, the option on, and
    /// the account signed in is the one the connection (and the queue) belongs to.
    async fn usable(&self, app: &AppHandle) -> bool {
        let link = self.link();
        if !(link.available && link.connected && !link.invalid && app.state::<AppState>().settings.get().lastfm_enabled) {
            return false;
        }
        let me = app.state::<AppState>().auth.user_id().await;
        me.is_some() && me == link.owner
    }

    /// What the server's answer means for the link; the outcome itself.
    fn note(&self, status: u16, data: &Value) -> Outcome {
        let result = outcome(status, data);
        match &result {
            Outcome::Reconnect => {
                log::warn!("lastfm: the connection is no longer accepted");
                self.mark(|l| l.invalid = true);
            }
            Outcome::Disconnected => {
                log::info!("lastfm: not connected (HTTP {status})");
                self.mark(|l| {
                    l.connected = false;
                    l.invalid = false;
                    l.username = None;
                    if status == 404 {
                        l.available = false;
                    }
                });
                self.clear_queue();
            }
            Outcome::Retry(Some(secs)) => self.block(*secs),
            _ => {}
        }
        result
    }

    /// Sends the oldest waiting scrobbles. Ok(true): more are waiting.
    async fn flush_batch(&self, app: &AppHandle) -> Result<bool, Outcome> {
        let batch = fit_batch(self.queue.lock().map(|q| q.batch(BATCH)).unwrap_or_default());
        if batch.is_empty() {
            return Ok(false);
        }
        let state = app.state::<AppState>();
        let body = scrobbles_body(&batch);
        let result = match crate::api::request(app, &state, Method::POST, SCROBBLE_PATH, None, Some(&body)).await {
            Ok(res) => self.note(res.status, &res.data),
            Err(_) => Outcome::Retry(None),
        };
        match result {
            Outcome::Sent | Outcome::Drop => {
                if result == Outcome::Drop {
                    log::warn!("lastfm: {} waiting scrobbles refused; dropped", batch.len());
                }
                if let Ok(mut q) = self.queue.lock() {
                    q.ack(&batch);
                }
                self.save_queue();
                Ok(self.pending() > 0)
            }
            other => Err(other),
        }
    }
}

/// Empties the queue in the background: after a failure it waits longer each
/// time; a new scrobble, connecting, or turning the option on wakes it sooner.
async fn flusher(app: AppHandle) {
    let mut failures = 0u32;
    loop {
        let lf = app.state::<Lastfm>();
        if let Some(wait) = lf.blocked_for() {
            tokio::time::sleep(wait).await;
            continue;
        }
        if lf.pending() == 0 || !lf.usable(&app).await {
            let _ = tokio::time::timeout(IDLE_CHECK, lf.wake.notified()).await;
            continue;
        }
        match lf.flush_batch(&app).await {
            Ok(more) => {
                failures = 0;
                if !more {
                    let _ = tokio::time::timeout(IDLE_CHECK, lf.wake.notified()).await;
                }
            }
            // The link changed (marked invalid or disconnected): the loop looks again.
            Err(Outcome::Reconnect | Outcome::Disconnected) => {}
            Err(_) => {
                failures = failures.saturating_add(1);
                let _ = tokio::time::timeout(backoff_delay(failures), lf.wake.notified()).await;
            }
        }
    }
}

/// Called once from setup.
pub fn init(app: &AppHandle) {
    app.manage(Lastfm::new(app));
    tauri::async_runtime::spawn(flusher(app.clone()));
}

/// The setting was turned on: send what waits.
pub fn enabled_changed(app: &AppHandle, on: bool) {
    if on {
        if let Some(lf) = app.try_state::<Lastfm>() {
            lf.wake.notify_one();
        }
    }
}

/// The Beatra account signed out: its connection and waiting scrobbles are forgotten here.
pub fn signed_out(app: &AppHandle) {
    if let Some(lf) = app.try_state::<Lastfm>() {
        lf.set_link(Link::default());
        lf.clear_queue();
    }
}

fn now_secs() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

// ── Commands ─────────────────────────────────────────────────────────────────

/// The Last.fm status. `refresh`: ask the server (at start, when Settings
/// opens, while connecting); otherwise what is known. Offline, what is known.
#[tauri::command]
pub async fn lastfm_status(app: AppHandle, refresh: bool) -> AppResult<LfStatus> {
    let lf = app.try_state::<Lastfm>().ok_or(AppError::Unavailable)?;
    if refresh {
        let state = app.state::<AppState>();
        match crate::api::request(&app, &state, Method::GET, STATUS_PATH, None, None).await {
            Ok(res) if res.status == 200 => {
                let before = lf.link();
                // Who is signed in; not yet known (should not happen after a 200): the owner stays.
                let me = state.auth.user_id().await.or_else(|| before.owner.clone());
                if before.owner.is_some() && before.owner != me {
                    // Another account: the waiting scrobbles were not theirs.
                    lf.clear_queue();
                }
                lf.set_link(Link::from_server(me, &res.data));
                lf.wake.notify_one();
            }
            // Not signed in (or an old server without Last.fm): nothing to offer.
            Ok(res) if res.status == 401 || res.status == 404 => {
                if let Ok(mut l) = lf.link.lock() {
                    l.available = false;
                }
            }
            _ => {}
        }
    }
    Ok(lf.status())
}

/// Opens Last.fm's page where the listener allows Beatra; the server then
/// keeps the connection, and the page looks for it (lastfm_status).
/// Errors: "unavailable" (not offered, or the server could not start it), "no_browser".
#[tauri::command]
pub async fn lastfm_connect(app: AppHandle) -> AppResult<()> {
    let state = app.state::<AppState>();
    let res = crate::api::request(&app, &state, Method::POST, CONNECT_PATH, None, Some(&json!({}))).await?;
    if res.status == 401 {
        return Err(AppError::NotSignedIn);
    }
    if res.status != 200 {
        return Err(AppError::Unavailable);
    }
    let url = auth_page(&res.data).ok_or(AppError::Unavailable)?;
    if crate::browser::open(&app, &url).await {
        Ok(())
    } else {
        Err(AppError::NoBrowser)
    }
}

/// Forgets the connection on the server and the waiting scrobbles here.
#[tauri::command]
pub async fn lastfm_disconnect(app: AppHandle) -> AppResult<LfStatus> {
    let lf = app.try_state::<Lastfm>().ok_or(AppError::Unavailable)?;
    let state = app.state::<AppState>();
    let res = crate::api::request(&app, &state, Method::DELETE, STATUS_PATH, None, None).await?;
    if !(200..300).contains(&res.status) {
        return Err(AppError::Unavailable);
    }
    lf.mark(|l| {
        l.connected = false;
        l.invalid = false;
        l.username = None;
    });
    lf.clear_queue();
    log::info!("lastfm: disconnected");
    Ok(lf.status())
}

/// "Now playing": best effort, never kept for later.
#[tauri::command]
pub async fn lastfm_now_playing(app: AppHandle, track: LfTrack) -> AppResult<()> {
    let lf = app.try_state::<Lastfm>().ok_or(AppError::Unavailable)?;
    if !lf.usable(&app).await || lf.blocked_for().is_some() {
        return Ok(());
    }
    // A short track still shows as playing; it is just not scrobbled.
    let Some(s) = Scrobble::from_track(&LfTrack { duration: 0.0, ..track.clone() }, now_secs()) else { return Ok(()) };
    let s = Scrobble { duration: Scrobble::from_track(&track, 0).and_then(|t| t.duration), ..s };
    let state = app.state::<AppState>();
    if let Ok(res) = crate::api::request(&app, &state, Method::POST, NOW_PLAYING_PATH, None, Some(&now_playing_body(&s))).await {
        // A busy Last.fm only quiets now playing on the server; the queue keeps its own pace.
        if !matches!(outcome(res.status, &res.data), Outcome::Retry(_)) {
            lf.note(res.status, &res.data);
        }
    }
    Ok(())
}

/// A finished listen (the page applied the half-or-four-minutes rule): queued and sent soon.
#[tauri::command]
pub async fn lastfm_scrobble(app: AppHandle, track: LfTrack, started_at: i64) -> AppResult<()> {
    let lf = app.try_state::<Lastfm>().ok_or(AppError::Unavailable)?;
    let now = now_secs();
    if !(now - MAX_AGE_SEC..=now + 300).contains(&started_at) {
        return Err(AppError::InvalidInput);
    }
    let link = lf.link();
    if !(link.available && link.connected) || !app.state::<AppState>().settings.get().lastfm_enabled {
        return Ok(());
    }
    // Signed in as someone else than the connection's account: not theirs to send.
    let me = app.state::<AppState>().auth.user_id().await;
    if me.is_some() && me != link.owner {
        return Ok(());
    }
    let Some(s) = Scrobble::from_track(&track, started_at) else { return Ok(()) };
    if let Ok(mut q) = lf.queue.lock() {
        q.push(s);
    }
    lf.save_queue();
    lf.wake.notify_one();
    Ok(())
}

/// Opens Last.fm's applications page, where Beatra's access can be removed there too.
#[tauri::command]
pub async fn lastfm_open_apps(app: AppHandle) -> AppResult<()> {
    let url = url::Url::parse(APPS_PAGE).map_err(|_| AppError::Internal)?;
    if crate::browser::open(&app, &url).await {
        Ok(())
    } else {
        Err(AppError::NoBrowser)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn track(title: &str, duration: f64) -> LfTrack {
        LfTrack { title: title.into(), artist: Some("Band".into()), album: None, duration }
    }

    #[test]
    fn scrobbles_from_tracks() {
        let s = Scrobble::from_track(&LfTrack { album: Some(" LP ".into()), ..track(" Song\n", 213.4) }, 1_700_000_000).unwrap();
        assert_eq!((s.title.as_str(), s.artist.as_str(), s.album.as_deref(), s.duration), ("Song", "Band", Some("LP"), Some(213)));
        // Last.fm takes only tracks longer than 30 seconds; an unknown length is fine.
        assert!(Scrobble::from_track(&track("Intro", 30.0), 1).is_none());
        assert!(Scrobble::from_track(&track("Short", 31.0), 1).is_some());
        assert_eq!(Scrobble::from_track(&track("Live", 0.0), 1).unwrap().duration, None);
        assert_eq!(Scrobble::from_track(&track("Odd", f64::NAN), 1).unwrap().duration, None);
        // No artist, or no title: nothing (a local file without tags).
        assert!(Scrobble::from_track(&LfTrack { artist: None, ..track("Song", 200.0) }, 1).is_none());
        assert!(Scrobble::from_track(&LfTrack { artist: Some("  ".into()), ..track("Song", 200.0) }, 1).is_none());
        assert!(Scrobble::from_track(&track("", 200.0), 1).is_none());
    }

    #[test]
    fn bodies() {
        let s = Scrobble::from_track(&track("Song", 200.0), 1_700_000_000).unwrap();
        assert_eq!(now_playing_body(&s), json!({ "title": "Song", "artist": "Band", "duration": 200 }));
        let body = scrobbles_body(&[s.clone()]);
        assert_eq!(body["scrobbles"][0]["timestamp"], 1_700_000_000);
        assert!(body["scrobbles"][0].get("album").is_none());
        // A batch stays under the server's body cap, however long the names.
        let long = "ş".repeat(600);
        let many: Vec<Scrobble> = (0..50)
            .map(|i| Scrobble { timestamp: i, artist: field(&long), title: field(&long), album: Some(field(&long)), duration: Some(200) })
            .collect();
        let fitted = fit_batch(many);
        assert!(!fitted.is_empty() && fitted.len() < 50);
        assert!(serde_json::to_vec(&scrobbles_body(&fitted)).unwrap().len() <= BATCH_BYTES);
        assert_eq!(fitted[0].timestamp, 0);
        assert_eq!(fit_batch((0..60).map(|i| Scrobble { timestamp: i, ..s.clone() }).collect()).len(), 50);
    }

    #[test]
    fn server_answers() {
        assert_eq!(outcome(200, &json!({ "accepted": 1 })), Outcome::Sent);
        assert_eq!(outcome(403, &json!({ "error": "lastfm_reconnect" })), Outcome::Reconnect);
        assert_eq!(outcome(403, &json!({ "error": "forbidden" })), Outcome::Drop);
        assert_eq!(outcome(409, &json!({ "error": "lastfm_not_connected" })), Outcome::Disconnected);
        assert_eq!(outcome(404, &Value::Null), Outcome::Disconnected);
        assert_eq!(outcome(503, &json!({ "error": "lastfm_busy", "retryAfter": 120 })), Outcome::Retry(Some(120)));
        assert_eq!(outcome(503, &json!({ "retryAfter": 999_999 })), Outcome::Retry(Some(3600)));
        assert_eq!(outcome(429, &json!({ "error": "rate_limited" })), Outcome::Retry(None));
        assert_eq!(outcome(401, &json!({ "error": "unauthorized" })), Outcome::Retry(None));
        assert_eq!(outcome(400, &json!({ "error": "invalid_request" })), Outcome::Drop);
        assert_eq!(outcome(413, &Value::Null), Outcome::Drop);
    }

    #[test]
    fn only_last_fm_s_own_auth_page() {
        let ok = json!({ "url": "https://www.last.fm/api/auth/?api_key=abc&cb=https%3A%2F%2Fbeatra.app%2Fapi%2Flastfm%2Fcallback%3Fstate%3Dx" });
        assert!(auth_page(&ok).is_some());
        for bad in [
            "http://www.last.fm/api/auth/?api_key=abc",
            "https://www.last.fm.evil.example/api/auth/",
            "https://evil.example/api/auth/",
            "https://www.last.fm/api/other",
            "https://user@www.last.fm/api/auth/",
            "https://www.last.fm:8443/api/auth/",
            "javascript:alert(1)",
        ] {
            assert!(auth_page(&json!({ "url": bad })).is_none(), "{bad}");
        }
        assert!(auth_page(&json!({})).is_none());
    }

    #[test]
    fn links_from_the_server() {
        let l = Link::from_server(Some("u1".into()), &json!({ "available": true, "connected": true, "username": "rj", "invalid": false }));
        assert!(l.available && l.connected && !l.invalid);
        assert_eq!(l.username.as_deref(), Some("rj"));
        let off = Link::from_server(Some("u1".into()), &json!({ "available": false, "connected": true, "username": "rj" }));
        assert!(!off.available && !off.connected && off.username.is_none());
        let bad = Link::from_server(None, &json!({ "available": true, "connected": true, "username": "x".repeat(70), "invalid": true }));
        assert!(bad.invalid && bad.username.is_none());
        let odd = Link::from_server(None, &json!({ "available": true, "connected": true, "username": "a\u{0}b" }));
        assert_eq!(odd.username.as_deref(), Some("a b"));
        // Kept on disk and read back.
        let back: Link = serde_json::from_slice(&serde_json::to_vec(&l).unwrap()).unwrap();
        assert_eq!(back, l);
        assert_eq!(serde_json::from_str::<Link>("{}").unwrap(), Link::default());
    }
}
