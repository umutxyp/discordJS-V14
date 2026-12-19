//! ListenBrainz scrobbling (Settings → Integrations, off until the listener
//! connects an account).
//!
//! ListenBrainz is the open, MetaBrainz-run record of what people listen to.
//! Last.fm is not offered: its API needs an application secret, which cannot
//! be kept secret in an open-source app.
//!
//! The listener pastes their ListenBrainz user token once. It is checked with
//! ListenBrainz, then kept only in the OS keychain (a separate entry from the
//! Beatra sign-in), never in settings.json and never handed back to the page:
//! the page learns only "connected as <name>".
//!
//! The page decides when a song counts as listened (src/lib/scrobble-core.ts:
//! half its length or four minutes, whichever comes first) and reports it
//! here. Every request goes from this file to api.listenbrainz.org only (a
//! client of its own that follows no redirects), with a timeout. A listen that
//! cannot be sent (offline, ListenBrainz busy or rate limiting) waits in a
//! small queue on disk (at most 500, the oldest go first) and is sent later,
//! with growing pauses between tries; the X-RateLimit headers and 429 answers
//! are respected.

use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};
use tokio::sync::Notify;

use crate::error::{AppError, AppResult};
use crate::AppState;

/// The only host this file ever talks to.
const API_HOST: &str = "api.listenbrainz.org";
const VALIDATE_PATH: &str = "/1/validate-token";
const SUBMIT_PATH: &str = "/1/submit-listens";
/// Where the listener finds their token (opened in the browser).
const TOKEN_PAGE: &str = "https://listenbrainz.org/settings/";

/// The keychain entry: same service as the sign-in, its own account name.
const KEYRING_SERVICE: &str = "app.beatra.desktop";
const KEYRING_ACCOUNT: &str = "listenbrainz-token";

/// Listens kept for later at most; past this the oldest are dropped.
pub const QUEUE_MAX: usize = 500;
/// Listens sent together when the queue is emptied.
const BATCH: usize = 50;
/// Each request gives up after this long.
const TIMEOUT: Duration = Duration::from_secs(15);
/// With nothing to wake it, the queue is looked at again this often.
const IDLE_CHECK: Duration = Duration::from_secs(5 * 60);
/// Longest text sent for a name or a title.
const MAX_FIELD: usize = 512;
/// ListenBrainz accepts no listens from before this (its own lower bound, 2002-10-03).
const EARLIEST_LISTEN: i64 = 1_033_430_400;

// ── What is sent ─────────────────────────────────────────────────────────────

/// A song as the page reports it.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LbTrack {
    pub title: String,
    pub artist: Option<String>,
    #[serde(default)]
    pub album: Option<String>,
    /// Seconds; 0 when not known.
    #[serde(default)]
    pub duration: f64,
    #[serde(default)]
    pub video_id: Option<String>,
}

/// One listen, as kept in the queue and sent.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Listen {
    /// Unix seconds when the song started.
    pub listened_at: i64,
    pub artist: String,
    pub title: String,
    #[serde(default)]
    pub album: Option<String>,
    #[serde(default)]
    pub duration_ms: Option<u64>,
    #[serde(default)]
    pub video_id: Option<String>,
}

/// One line of text, without control characters, at most `MAX_FIELD` characters.
fn field(text: &str) -> String {
    let one_line: String = text.chars().map(|c| if c.is_control() { ' ' } else { c }).collect();
    one_line.trim().chars().take(MAX_FIELD).collect::<String>().trim().to_string()
}

/// A YouTube video id: 11 characters of [A-Za-z0-9_-].
fn video_id_ok(id: &str) -> bool {
    id.len() == 11 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

impl Listen {
    /// The listen for a reported song, or None when it has no artist or title.
    pub fn from_track(track: &LbTrack, listened_at: i64) -> Option<Self> {
        let artist = field(track.artist.as_deref().unwrap_or(""));
        let title = field(&track.title);
        if artist.is_empty() || title.is_empty() {
            return None;
        }
        let duration_ms = (track.duration.is_finite() && track.duration > 0.0 && track.duration < 86_400.0).then(|| (track.duration * 1000.0).round() as u64);
        Some(Self {
            listened_at,
            artist,
            title,
            album: track.album.as_deref().map(field).filter(|a| !a.is_empty()),
            duration_ms,
            video_id: track.video_id.clone().filter(|id| video_id_ok(id)),
        })
    }

    fn same(&self, other: &Listen) -> bool {
        self.listened_at == other.listened_at && self.artist == other.artist && self.title == other.title
    }

    fn metadata(&self) -> Value {
        let mut info = json!({
            "media_player": "Beatra",
            "submission_client": "Beatra Desktop",
            "submission_client_version": env!("CARGO_PKG_VERSION"),
        });
        if let Some(ms) = self.duration_ms {
            info["duration_ms"] = json!(ms);
        }
        if let Some(id) = &self.video_id {
            info["origin_url"] = json!(format!("https://www.youtube.com/watch?v={id}"));
            info["music_service"] = json!("youtube.com");
        }
        let mut meta = json!({ "artist_name": self.artist, "track_name": self.title, "additional_info": info });
        if let Some(album) = &self.album {
            meta["release_name"] = json!(album);
        }
        meta
    }
}

/// The body for "playing now" (no time: ListenBrainz keeps it until the song would end).
pub fn playing_now_body(listen: &Listen) -> Value {
    json!({ "listen_type": "playing_now", "payload": [{ "track_metadata": listen.metadata() }] })
}

/// The body for finished listens: "single" for one, "import" for several.
pub fn listens_body(listens: &[Listen]) -> Value {
    let kind = if listens.len() == 1 { "single" } else { "import" };
    let payload: Vec<Value> = listens.iter().map(|l| json!({ "listened_at": l.listened_at, "track_metadata": l.metadata() })).collect();
    json!({ "listen_type": kind, "payload": payload })
}

/// A user token as ListenBrainz gives them out (a UUID); anything else is not sent anywhere.
pub fn token_ok(token: &str) -> bool {
    (8..=64).contains(&token.len()) && token.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
}

/// A ListenBrainz user name as shown to the listener.
fn user_ok(name: &str) -> bool {
    !name.is_empty() && name.chars().count() <= 64 && !name.chars().any(char::is_control)
}

/// The URL for one of the two endpoints used; nothing else can be built.
fn endpoint(path: &str) -> Option<url::Url> {
    match path {
        VALIDATE_PATH | SUBMIT_PATH => url::Url::parse(&format!("https://{API_HOST}{path}")).ok(),
        _ => None,
    }
}

// ── The queue and the pauses ─────────────────────────────────────────────────

/// Listens waiting to be sent, oldest first.
#[derive(Debug, Default, Serialize, Deserialize)]
pub struct RetryQueue {
    items: VecDeque<Listen>,
}

impl RetryQueue {
    pub fn len(&self) -> usize {
        self.items.len()
    }

    /// Adds a listen (once); past `QUEUE_MAX` the oldest go.
    pub fn push(&mut self, listen: Listen) {
        if self.items.iter().any(|l| l.same(&listen)) {
            return;
        }
        self.items.push_back(listen);
        while self.items.len() > QUEUE_MAX {
            self.items.pop_front();
        }
    }

    /// The oldest `n`, to send.
    pub fn batch(&self, n: usize) -> Vec<Listen> {
        self.items.iter().take(n).cloned().collect()
    }

    /// Removes the listens that were sent (whatever was added or dropped meanwhile).
    pub fn ack(&mut self, sent: &[Listen]) {
        self.items.retain(|l| !sent.iter().any(|s| s.same(l)));
    }

    pub fn clear(&mut self) {
        self.items.clear();
    }

    /// From the file; a broken file is an empty queue, and only the newest `QUEUE_MAX` are kept.
    pub fn parse(bytes: &[u8]) -> Self {
        let mut queue: Self = serde_json::from_slice(bytes).unwrap_or_default();
        while queue.items.len() > QUEUE_MAX {
            queue.items.pop_front();
        }
        queue
    }
}

/// The pause after `failures` failed tries in a row: 30 s, doubling, at most 30 minutes.
pub fn backoff_delay(failures: u32) -> Duration {
    let secs = 30u64.saturating_mul(1u64 << failures.saturating_sub(1).min(10));
    Duration::from_secs(secs.min(30 * 60))
}

/// How long to wait before the next request, from an answer's status and its
/// X-RateLimit-Remaining and X-RateLimit-Reset-In headers.
pub fn rate_limit_wait(status: u16, remaining: Option<&str>, reset_in: Option<&str>) -> Option<Duration> {
    let reset = reset_in.and_then(|v| v.trim().parse::<u64>().ok()).map(|s| s.clamp(1, 3600));
    if status == 429 {
        return Some(Duration::from_secs(reset.unwrap_or(60)));
    }
    let remaining = remaining.and_then(|v| v.trim().parse::<i64>().ok())?;
    (remaining <= 0).then(|| Duration::from_secs(reset.unwrap_or(10)))
}

/// What an answer means for the listens in it.
#[derive(Debug, PartialEq, Eq)]
pub enum Outcome {
    Sent,
    /// Try again later (offline, rate limited, ListenBrainz unwell).
    Retry,
    /// The token is no longer accepted: keep the listens, ask the listener to connect again.
    Unauthorized,
    /// ListenBrainz refuses this data: sending it again would not help.
    Drop,
}

pub fn outcome(status: u16) -> Outcome {
    match status {
        200..=299 => Outcome::Sent,
        401 => Outcome::Unauthorized,
        408 | 429 | 500..=599 => Outcome::Retry,
        _ => Outcome::Drop,
    }
}

// ── State ────────────────────────────────────────────────────────────────────

#[derive(Default)]
struct Account {
    loaded: bool,
    token: Option<String>,
    user: Option<String>,
    /// ListenBrainz said 401 to the saved token.
    rejected: bool,
    /// The keychain could not keep the token: it lasts until Beatra closes.
    session_only: bool,
}

pub struct ListenBrainz {
    http: Option<reqwest::Client>,
    account: tokio::sync::Mutex<Account>,
    queue: Mutex<RetryQueue>,
    /// No request before this (rate limit).
    blocked_until: Mutex<Option<Instant>>,
    wake: Notify,
    dir: Option<PathBuf>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LbStatus {
    connected: bool,
    user: Option<String>,
    /// The saved token stopped working: connect again.
    rejected: bool,
    session_only: bool,
    /// Listens waiting to be sent.
    pending: usize,
}

#[derive(Serialize, Deserialize, Default)]
struct SavedUser {
    user: Option<String>,
}

impl ListenBrainz {
    pub fn new(app: &AppHandle) -> Self {
        let http = reqwest::Client::builder()
            .user_agent(format!("BeatraDesktop/{} (+https://beatra.app/desktop)", env!("CARGO_PKG_VERSION")))
            .https_only(true)
            // The token travels in a header: never follow a redirect anywhere.
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(10))
            .timeout(TIMEOUT)
            .build()
            .map_err(|e| log::warn!("listenbrainz: no client: {e}"))
            .ok();
        let dir = app.path().app_data_dir().ok();
        let queue = dir
            .as_ref()
            .and_then(|d| std::fs::read(d.join("listenbrainz-queue.json")).ok())
            .map(|b| RetryQueue::parse(&b))
            .unwrap_or_default();
        Self { http, account: Default::default(), queue: Mutex::new(queue), blocked_until: Mutex::new(None), wake: Notify::new(), dir }
    }

    fn pending(&self) -> usize {
        self.queue.lock().map(|q| q.len()).unwrap_or(0)
    }

    fn save_queue(&self) {
        let Some(dir) = &self.dir else { return };
        let Ok(bytes) = self.queue.lock().map(|q| serde_json::to_vec(&*q).unwrap_or_default()) else { return };
        let _ = std::fs::create_dir_all(dir);
        let path = dir.join("listenbrainz-queue.json");
        let tmp = dir.join("listenbrainz-queue.json.tmp");
        if let Err(e) = std::fs::write(&tmp, bytes).and_then(|()| std::fs::rename(&tmp, &path)) {
            log::warn!("listenbrainz: queue not kept: {e}");
        }
    }

    fn enqueue(&self, listen: Listen) {
        if let Ok(mut q) = self.queue.lock() {
            q.push(listen);
        }
        self.save_queue();
    }

    fn user_file(&self) -> Option<PathBuf> {
        self.dir.as_ref().map(|d| d.join("listenbrainz.json"))
    }

    fn save_user(&self, user: Option<&str>) {
        let Some(path) = self.user_file() else { return };
        match user {
            Some(user) => {
                let _ = std::fs::create_dir_all(path.parent().unwrap_or(&path));
                let bytes = serde_json::to_vec(&SavedUser { user: Some(user.to_string()) }).unwrap_or_default();
                let _ = std::fs::write(&path, bytes);
            }
            None => {
                let _ = std::fs::remove_file(&path);
            }
        }
    }

    /// The account, read from the keychain on first use.
    async fn account(&self) -> tokio::sync::MutexGuard<'_, Account> {
        let mut account = self.account.lock().await;
        if !account.loaded {
            account.loaded = true;
            account.token = keyring_get().await;
            if account.token.is_some() {
                account.user = self
                    .user_file()
                    .and_then(|p| std::fs::read(p).ok())
                    .and_then(|b| serde_json::from_slice::<SavedUser>(&b).ok())
                    .and_then(|s| s.user)
                    .filter(|u| user_ok(u));
            }
        }
        account
    }

    async fn status(&self) -> LbStatus {
        let account = self.account().await;
        LbStatus {
            connected: account.token.is_some(),
            user: account.user.clone(),
            rejected: account.rejected,
            session_only: account.session_only,
            pending: self.pending(),
        }
    }

    fn blocked_for(&self) -> Option<Duration> {
        let until = (*self.blocked_until.lock().ok()?)?;
        until.checked_duration_since(Instant::now())
    }

    /// Sends a body to an endpoint with the token; the answer's status, after
    /// noting any rate limit it announces. Err: no answer at all.
    async fn send(&self, path: &str, token: &str, body: Option<&Value>) -> Result<(u16, Option<Value>), AppError> {
        let http = self.http.as_ref().ok_or(AppError::Internal)?;
        let url = endpoint(path).ok_or(AppError::Internal)?;
        // Belt and braces: whatever happens to the code above, only this host.
        if url.host_str() != Some(API_HOST) || url.scheme() != "https" {
            return Err(AppError::Forbidden);
        }
        let request = match body {
            Some(body) => http.post(url).json(body),
            None => http.get(url),
        };
        let response = request.header("Authorization", format!("Token {token}")).send().await?;
        let status = response.status().as_u16();
        let header = |name: &str| response.headers().get(name).and_then(|v| v.to_str().ok()).map(str::to_string);
        if let Some(wait) = rate_limit_wait(status, header("X-RateLimit-Remaining").as_deref(), header("X-RateLimit-Reset-In").as_deref()) {
            log::info!("listenbrainz: rate limited for {}s", wait.as_secs());
            if let Ok(mut until) = self.blocked_until.lock() {
                *until = Some(Instant::now() + wait);
            }
        }
        // Only small JSON answers are read (the token check's).
        let json = if path == VALIDATE_PATH { response.json::<Value>().await.ok() } else { None };
        Ok((status, json))
    }

    /// The token, when listens may be sent now (connected, accepted, option on).
    async fn usable_token(&self, app: &AppHandle) -> Option<String> {
        if !app.state::<AppState>().settings.get().listenbrainz_enabled {
            return None;
        }
        let account = self.account().await;
        if account.rejected {
            return None;
        }
        account.token.clone()
    }

    async fn mark_rejected(&self) {
        log::warn!("listenbrainz: the saved token was refused");
        self.account.lock().await.rejected = true;
    }

    /// Sends the oldest waiting listens. Ok(true): more are waiting.
    async fn flush_batch(&self, token: &str) -> Result<bool, Outcome> {
        let batch = self.queue.lock().map(|q| q.batch(BATCH)).unwrap_or_default();
        if batch.is_empty() {
            return Ok(false);
        }
        let body = listens_body(&batch);
        let result = match self.send(SUBMIT_PATH, token, Some(&body)).await {
            Ok((status, _)) => outcome(status),
            Err(_) => Outcome::Retry,
        };
        match result {
            Outcome::Sent | Outcome::Drop => {
                if result == Outcome::Drop {
                    log::warn!("listenbrainz: {} waiting listens refused; dropped", batch.len());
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
/// time; a listen sent live (the network is back), connecting, or turning the
/// option on wakes it sooner.
async fn flusher(app: AppHandle) {
    let mut failures = 0u32;
    loop {
        let lb = app.state::<ListenBrainz>();
        if let Some(wait) = lb.blocked_for() {
            tokio::time::sleep(wait).await;
            continue;
        }
        let token = if lb.pending() > 0 { lb.usable_token(&app).await } else { None };
        let Some(token) = token else {
            let _ = tokio::time::timeout(IDLE_CHECK, lb.wake.notified()).await;
            continue;
        };
        match lb.flush_batch(&token).await {
            Ok(more) => {
                failures = 0;
                if !more {
                    let _ = tokio::time::timeout(IDLE_CHECK, lb.wake.notified()).await;
                }
            }
            Err(Outcome::Unauthorized) => lb.mark_rejected().await,
            Err(_) => {
                failures = failures.saturating_add(1);
                let _ = tokio::time::timeout(backoff_delay(failures), lb.wake.notified()).await;
            }
        }
    }
}

/// Called once from setup.
pub fn init(app: &AppHandle) {
    app.manage(ListenBrainz::new(app));
    tauri::async_runtime::spawn(flusher(app.clone()));
}

/// The setting was turned on: send what waits.
pub fn enabled_changed(app: &AppHandle, on: bool) {
    if on {
        if let Some(lb) = app.try_state::<ListenBrainz>() {
            lb.wake.notify_one();
        }
    }
}

// ── keychain ─────────────────────────────────────────────────────────────────

async fn keyring_get() -> Option<String> {
    #[cfg(debug_assertions)]
    if std::env::var_os("BEATRA_SELFTEST").is_some() {
        return None;
    }
    tokio::task::spawn_blocking(|| {
        keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT)
            .ok()?
            .get_password()
            .ok()
            .filter(|t| token_ok(t))
    })
    .await
    .ok()
    .flatten()
}

/// Whether the keychain kept it.
async fn keyring_set(token: String) -> bool {
    let saved = tokio::task::spawn_blocking(move || {
        let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT)?;
        // macOS: made anew so it belongs to this build's signature (see auth.rs).
        #[cfg(target_os = "macos")]
        let _ = entry.delete_credential();
        entry.set_password(&token)
    })
    .await;
    matches!(saved, Ok(Ok(())))
}

async fn keyring_delete() {
    let _ = tokio::task::spawn_blocking(|| {
        if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT) {
            let _ = entry.delete_credential();
        }
    })
    .await;
}

// ── Commands ─────────────────────────────────────────────────────────────────

fn now_secs() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

#[tauri::command]
pub async fn listenbrainz_status(app: AppHandle) -> AppResult<LbStatus> {
    let lb = app.try_state::<ListenBrainz>().ok_or(AppError::Unavailable)?;
    Ok(lb.status().await)
}

/// Checks a token with ListenBrainz and keeps it in the keychain.
/// Errors: "invalid_input" (not a token), "forbidden" (ListenBrainz refused it),
/// "network" / "timeout" (no answer).
#[tauri::command]
pub async fn listenbrainz_connect(app: AppHandle, token: String) -> AppResult<LbStatus> {
    let lb = app.try_state::<ListenBrainz>().ok_or(AppError::Unavailable)?;
    let token = token.trim().to_string();
    if !token_ok(&token) {
        return Err(AppError::InvalidInput);
    }
    let (status, json) = lb.send(VALIDATE_PATH, &token, None).await?;
    let json = json.unwrap_or(Value::Null);
    let valid = status == 200 && json.get("valid").and_then(Value::as_bool) == Some(true);
    if !valid {
        log::info!("listenbrainz: token refused ({status})");
        return Err(match outcome(status) {
            Outcome::Retry => AppError::Unavailable,
            _ => AppError::Forbidden,
        });
    }
    let user = json.get("user_name").and_then(Value::as_str).map(field).filter(|u| user_ok(u));
    let kept = keyring_set(token.clone()).await;
    if !kept {
        // No usable keychain (Linux without a Secret Service): for this session
        // only. Never written to a plain file.
        log::warn!("listenbrainz: the keychain could not keep the token; it lasts for this session only");
    }
    lb.save_user(user.as_deref());
    {
        let mut account = lb.account.lock().await;
        *account = Account { loaded: true, token: Some(token), user, rejected: false, session_only: !kept };
    }
    lb.wake.notify_one();
    log::info!("listenbrainz: connected");
    Ok(lb.status().await)
}

/// Forgets the token (keychain entry deleted), the name and the waiting listens.
#[tauri::command]
pub async fn listenbrainz_disconnect(app: AppHandle) -> AppResult<LbStatus> {
    let lb = app.try_state::<ListenBrainz>().ok_or(AppError::Unavailable)?;
    keyring_delete().await;
    lb.save_user(None);
    {
        let mut account = lb.account.lock().await;
        *account = Account { loaded: true, ..Default::default() };
    }
    if let Ok(mut q) = lb.queue.lock() {
        q.clear();
    }
    lb.save_queue();
    log::info!("listenbrainz: disconnected");
    Ok(lb.status().await)
}

/// "Playing now": best effort, never kept for later.
#[tauri::command]
pub async fn listenbrainz_playing_now(app: AppHandle, track: LbTrack) -> AppResult<()> {
    let lb = app.try_state::<ListenBrainz>().ok_or(AppError::Unavailable)?;
    let Some(token) = lb.usable_token(&app).await else { return Ok(()) };
    let Some(listen) = Listen::from_track(&track, now_secs()) else { return Ok(()) };
    if lb.blocked_for().is_some() {
        return Ok(());
    }
    if let Ok((status, _)) = lb.send(SUBMIT_PATH, &token, Some(&playing_now_body(&listen))).await {
        if outcome(status) == Outcome::Unauthorized {
            lb.mark_rejected().await;
        }
    }
    Ok(())
}

/// A finished listen (the page applied the half-or-four-minutes rule).
#[tauri::command]
pub async fn listenbrainz_listen(app: AppHandle, track: LbTrack, listened_at: i64) -> AppResult<()> {
    let lb = app.try_state::<ListenBrainz>().ok_or(AppError::Unavailable)?;
    if !app.state::<AppState>().settings.get().listenbrainz_enabled {
        return Ok(());
    }
    let now = now_secs();
    if !(EARLIEST_LISTEN..=now + 300).contains(&listened_at) {
        return Err(AppError::InvalidInput);
    }
    let Some(listen) = Listen::from_track(&track, listened_at) else { return Ok(()) };
    let token = {
        let account = lb.account().await;
        if account.token.is_none() {
            return Ok(());
        }
        (!account.rejected).then(|| account.token.clone()).flatten()
    };
    // Refused token or rate limited: kept for later.
    let Some(token) = token.filter(|_| lb.blocked_for().is_none()) else {
        lb.enqueue(listen);
        return Ok(());
    };
    let result = match lb.send(SUBMIT_PATH, &token, Some(&listens_body(std::slice::from_ref(&listen)))).await {
        Ok((status, _)) => outcome(status),
        Err(_) => Outcome::Retry,
    };
    match result {
        Outcome::Sent => {
            // The network works: anything waiting can go now.
            if lb.pending() > 0 {
                lb.wake.notify_one();
            }
        }
        Outcome::Retry => lb.enqueue(listen),
        Outcome::Unauthorized => {
            lb.mark_rejected().await;
            lb.enqueue(listen);
        }
        Outcome::Drop => log::warn!("listenbrainz: a listen was refused; dropped"),
    }
    Ok(())
}

/// Opens ListenBrainz's settings page, where the token is, in the browser.
#[tauri::command]
pub async fn listenbrainz_open_settings(app: AppHandle) -> AppResult<()> {
    let url = url::Url::parse(TOKEN_PAGE).map_err(|_| AppError::Internal)?;
    if crate::browser::open(&app, &url).await {
        Ok(())
    } else {
        Err(AppError::NoBrowser)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn listen(at: i64, title: &str) -> Listen {
        Listen { listened_at: at, artist: "Artist".into(), title: title.into(), album: None, duration_ms: Some(200_000), video_id: None }
    }

    #[test]
    fn only_the_api_host() {
        assert_eq!(endpoint(VALIDATE_PATH).unwrap().as_str(), "https://api.listenbrainz.org/1/validate-token");
        assert_eq!(endpoint(SUBMIT_PATH).unwrap().host_str(), Some("api.listenbrainz.org"));
        assert!(endpoint("/1/user/x/listens").is_none());
        assert!(endpoint("@evil.example/").is_none());
    }

    #[test]
    fn tokens() {
        assert!(token_ok("2f9e9a2c-8d0b-4c5e-9f1a-7b6c5d4e3f2a"));
        assert!(!token_ok(""));
        assert!(!token_ok("short"));
        assert!(!token_ok("abc def ghi jkl"));
        assert!(!token_ok("abcdefgh\r\nX-Evil: 1"));
        assert!(!token_ok(&"a".repeat(65)));
    }

    #[test]
    fn listens_from_tracks() {
        let track = LbTrack { title: " Song\n ".into(), artist: Some("Band".into()), album: Some("".into()), duration: 213.4, video_id: Some("dQw4w9WgXcQ".into()) };
        let l = Listen::from_track(&track, 1_700_000_000).unwrap();
        assert_eq!((l.title.as_str(), l.artist.as_str(), l.album.clone(), l.duration_ms), ("Song", "Band", None, Some(213_400)));
        let body = listens_body(std::slice::from_ref(&l));
        assert_eq!(body["listen_type"], "single");
        let meta = &body["payload"][0]["track_metadata"];
        assert_eq!(body["payload"][0]["listened_at"], 1_700_000_000);
        assert_eq!(meta["artist_name"], "Band");
        assert_eq!(meta["additional_info"]["origin_url"], "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
        assert_eq!(meta["additional_info"]["submission_client"], "Beatra Desktop");
        assert_eq!(meta["additional_info"]["media_player"], "Beatra");
        assert_eq!(meta["additional_info"]["duration_ms"], 213_400);
        assert!(meta.get("release_name").is_none());
        // No artist, or a bad video id.
        assert!(Listen::from_track(&LbTrack { artist: None, ..track.clone() }, 1).is_none());
        let odd = Listen::from_track(&LbTrack { video_id: Some("../../x".into()), album: Some("LP".into()), ..track }, 1).unwrap();
        assert_eq!(odd.video_id, None);
        let body = playing_now_body(&odd);
        assert_eq!(body["listen_type"], "playing_now");
        assert!(body["payload"][0].get("listened_at").is_none());
        assert_eq!(body["payload"][0]["track_metadata"]["release_name"], "LP");
        assert!(body["payload"][0]["track_metadata"]["additional_info"].get("origin_url").is_none());
        assert_eq!(listens_body(&[listen(1, "a"), listen(2, "b")])["listen_type"], "import");
    }

    #[test]
    fn retry_queue_keeps_the_newest_500() {
        let mut q = RetryQueue::default();
        for i in 0..520 {
            q.push(listen(i, "t"));
        }
        assert_eq!(q.len(), QUEUE_MAX);
        assert_eq!(q.batch(1)[0].listened_at, 20);
        // The same listen twice is one.
        q.push(listen(519, "t"));
        assert_eq!(q.len(), QUEUE_MAX);
        // Sent ones go, even if others were added or dropped meanwhile.
        let sent = q.batch(50);
        q.push(listen(10_000, "new"));
        q.ack(&sent);
        // 20 was dropped by the overflow, 21..=69 were sent: 70 is the oldest now.
        assert_eq!(q.len(), QUEUE_MAX - 49);
        assert_eq!(q.batch(1)[0].listened_at, 70);
        // Round trip through the file; a broken file is empty.
        let bytes = serde_json::to_vec(&q).unwrap();
        assert_eq!(RetryQueue::parse(&bytes).len(), q.len());
        assert_eq!(RetryQueue::parse(b"{nope").len(), 0);
        let mut big = RetryQueue::default();
        big.items = (0..700).map(|i| listen(i, "t")).collect();
        let parsed = RetryQueue::parse(&serde_json::to_vec(&big).unwrap());
        assert_eq!((parsed.len(), parsed.batch(1)[0].listened_at), (QUEUE_MAX, 200));
    }

    #[test]
    fn pauses_and_rate_limits() {
        assert_eq!(backoff_delay(1), Duration::from_secs(30));
        assert_eq!(backoff_delay(2), Duration::from_secs(60));
        assert_eq!(backoff_delay(4), Duration::from_secs(240));
        assert_eq!(backoff_delay(20), Duration::from_secs(1800));
        assert_eq!(backoff_delay(u32::MAX), Duration::from_secs(1800));
        assert_eq!(rate_limit_wait(429, None, Some("12")), Some(Duration::from_secs(12)));
        assert_eq!(rate_limit_wait(429, None, None), Some(Duration::from_secs(60)));
        assert_eq!(rate_limit_wait(200, Some("0"), Some("7")), Some(Duration::from_secs(7)));
        assert_eq!(rate_limit_wait(200, Some("5"), Some("7")), None);
        assert_eq!(rate_limit_wait(200, None, None), None);
        assert_eq!(rate_limit_wait(429, None, Some("999999")), Some(Duration::from_secs(3600)));
        assert_eq!(outcome(200), Outcome::Sent);
        assert_eq!(outcome(401), Outcome::Unauthorized);
        assert_eq!(outcome(429), Outcome::Retry);
        assert_eq!(outcome(503), Outcome::Retry);
        assert_eq!(outcome(400), Outcome::Drop);
    }
}
