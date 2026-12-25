//! Plays reported to Beatra (POST /api/web-player/track-played): the
//! listener's history, Recently Played, the picks on Home and their recap.
//!
//! The page decides what a play was (src/lib/play-report-core.ts: finished,
//! skipped, or cut short by a quit; never one of the listener's own files) and
//! hands it here. Each play waits in a queue on disk (retry_queue.rs: at most
//! 2000, about a week offline; the oldest go first) and is sent one at a time,
//! with growing pauses after failures, so a play made offline is not lost.
//! When the network comes back (`plays_wake`, from the page's "online" and a
//! sign-in check that reaches the server again) the pause is over at once and
//! a backlog goes out one after another, oldest first (at most 5 a second), so
//! the dates arrive in order. The server takes a late play (it says when it
//! ended, `playedAt`) up to 7 days old, within a daily budget and never
//! overlapping another; older ones are dropped here, and one the server sets
//! aside on purpose (`ignored`) is not sent again.
//!
//! Quitting: the page keeps this file told how far the song playing has got
//! (`plays_progress`, every few seconds and on play/pause). However Beatra
//! ends (the window, the tray, Cmd+Q, a restart into an update), `exit_begin`
//! queues that song as heard up to then (quitting is not a skip) and the queue
//! gets up to 1.5 s to go out; what is left goes at the next start. The page
//! cannot be asked at that point: on macOS Cmd+Q ends the event loop at once,
//! and the web view's calls come in on the main thread, which the exit holds.
//!
//! The queue belongs to the signed-in account: signing out empties it, and a
//! play kept for another account is never sent as this one's.

use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use reqwest::Method;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::Notify;

use crate::error::{AppError, AppResult};
use crate::retry_queue::{backoff_delay, QueueItem};
use crate::AppState;

const PATH: &str = "/api/web-player/track-played";
/// Plays kept for later at most; past this the oldest are dropped. A week
/// offline at about 17 songs an hour is ~2,800: the newest 2000 are kept.
pub const QUEUE_MAX: usize = 2000;
const QUEUE_FILE: &str = "plays-queue.json";
/// The server takes a late play up to 7 days old: an hour less here, so one
/// sent at the edge still counts.
const MAX_AGE_MS: i64 = (7 * 24 - 1) * 3600 * 1000;
/// A play from further ahead than this was stamped by a clock that jumped.
const FUTURE_MS: i64 = 5 * 60 * 1000;
/// A clock before this (2026-01-01) is not set (a flat battery, say): nothing
/// is dated or thrown away by it; the queue waits until it is right.
const CLOCK_FLOOR_MS: i64 = 1_767_225_600_000;
/// Between two plays of a backlog: at most 5 requests a second.
const PACE: Duration = Duration::from_millis(200);
/// While a backlog drains, the file is written at most this often (each
/// write is the whole queue); a play sent again after a crash is harmless,
/// the server dates it by `playedAt` onto the same rows.
const SAVE_EVERY: Duration = Duration::from_secs(3);
/// With nothing to wake it, the queue is looked at again this often.
const IDLE_CHECK: Duration = Duration::from_secs(5 * 60);
/// How long a quit waits for the queue to go out.
const QUIT_WAIT: Duration = Duration::from_millis(1500);
/// How far a song can have played on since the page last said where it was
/// (it says so every 5 s while playing).
const PROGRESS_SLACK_SEC: f64 = 10.0;
/// Plays just reported, remembered so a late progress note does not bring one back.
const REPORTED_MAX: usize = 32;
/// Longest text sent for a title or an artist.
const MAX_FIELD: usize = 512;
/// Longest a song or a listen can be, in seconds (a day).
const MAX_SEC: f64 = 86_400.0;

// ── What is sent ─────────────────────────────────────────────────────────────

/// A play as the page reports it (src/lib/play-report-core.ts, PlayReport).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayIn {
    /// The page's own id for this play.
    pub id: String,
    pub video_id: String,
    pub title: String,
    #[serde(default)]
    pub artist: Option<String>,
    /// Seconds; 0 when not known.
    #[serde(default)]
    pub duration: f64,
    pub listen_sec: f64,
    #[serde(default)]
    pub skipped: bool,
    #[serde(default)]
    pub skip_position: f64,
    pub session_id: String,
    #[serde(default)]
    pub radio: bool,
    #[serde(default)]
    pub song_id: Option<String>,
    /// Repeat one played the song again.
    #[serde(default, rename = "loop")]
    pub repeat: bool,
    #[serde(default)]
    pub not_for_me: bool,
}

/// One play, as kept in the queue and sent.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Play {
    pub id: String,
    /// The account signed in when it was played (None: not known yet then).
    #[serde(default)]
    pub owner: Option<String>,
    /// When the play ended, ms since the epoch.
    pub played_at: i64,
    pub video_id: String,
    pub title: String,
    pub artist: String,
    pub duration: u32,
    pub listen: u32,
    pub skipped: bool,
    pub skip_position: u32,
    pub session_id: String,
    #[serde(default)]
    pub radio: bool,
    #[serde(default)]
    pub song_id: Option<String>,
    #[serde(default, rename = "loop")]
    pub repeat: bool,
    #[serde(default)]
    pub not_for_me: bool,
}

impl QueueItem for Play {
    fn same(&self, other: &Self) -> bool {
        self.id == other.id
    }
}

pub type Queue = crate::retry_queue::RetryQueue<Play, QUEUE_MAX>;

/// One line of text, without control characters, at most `MAX_FIELD` characters.
fn field(text: &str) -> String {
    let one_line: String = text.chars().map(|c| if c.is_control() { ' ' } else { c }).collect();
    one_line.trim().chars().take(MAX_FIELD).collect::<String>().trim().to_string()
}

/// An id made of letters, digits, `-` and `_`, at most `max` long.
fn token_ok(s: &str, max: usize) -> bool {
    !s.is_empty() && s.len() <= max && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// Whole seconds, within a day; 0 for nonsense.
fn secs(v: f64) -> u32 {
    if v.is_finite() && v > 0.0 {
        v.min(MAX_SEC).round() as u32
    } else {
        0
    }
}

/// A catalogue song id: the server's 24-hex ObjectId, nothing else.
fn object_id(id: Option<&str>) -> Option<String> {
    let id = id?;
    (id.len() == 24 && id.chars().all(|c| c.is_ascii_hexdigit())).then(|| id.to_ascii_lowercase())
}

impl Play {
    /// The play for a report; None when it says nothing (under a second heard)
    /// or is malformed.
    pub fn from_input(p: &PlayIn, played_at: i64, owner: Option<String>) -> Option<Self> {
        let title = field(&p.title);
        let listen = secs(p.listen_sec);
        if !token_ok(&p.id, 64) || p.video_id.len() != 11 || !token_ok(&p.video_id, 11) || !token_ok(&p.session_id, 64) || title.is_empty() || listen < 1 {
            return None;
        }
        Some(Self {
            id: p.id.clone(),
            owner,
            played_at,
            video_id: p.video_id.clone(),
            title,
            artist: field(p.artist.as_deref().unwrap_or("")),
            duration: secs(p.duration),
            listen,
            skipped: p.skipped,
            skip_position: secs(p.skip_position),
            session_id: p.session_id.clone(),
            radio: p.radio,
            song_id: object_id(p.song_id.as_deref()),
            repeat: p.repeat,
            not_for_me: p.not_for_me,
        })
    }

    /// The request's body, sent at `now` (ms).
    pub fn body(&self) -> Value {
        let mut v = json!({
            "videoId": self.video_id,
            "title": self.title,
            "artist": self.artist,
            "duration": self.duration,
            "listenDuration": self.listen,
            "totalListen": self.listen,
            "isIncremental": false,
            "skipped": self.skipped,
            "skipPosition": self.skip_position,
            "sessionId": self.session_id,
            "radio": self.radio,
        });
        if let Some(id) = &self.song_id {
            v["songId"] = json!(id);
        }
        if self.repeat {
            v["loop"] = json!(true);
        }
        if self.not_for_me {
            v["notForMe"] = json!(true);
        }
        // Always when it ended: the server dates the rows by it, so a play sent
        // again (a quit cut the first answer off after the server wrote it)
        // lands on the same rows instead of new ones. Only a play older than
        // 2 minutes counts toward the late plays the server takes per day.
        v["playedAt"] = json!(self.played_at);
        v
    }

    /// May go out now, signed in as `me`. While it is not known who is signed in
    /// (just after a sign-in), a play that has an owner waits: it could be the
    /// account before's.
    fn sendable(&self, me: Option<&str>) -> bool {
        self.owner.is_none() || self.owner.as_deref() == me
    }

    /// Still worth keeping at `now`, signed in as `me` (None: not known yet).
    fn keep(&self, now: i64, me: Option<&str>) -> bool {
        let fresh = now - self.played_at <= MAX_AGE_MS;
        let theirs = match (me, self.owner.as_deref()) {
            (Some(me), Some(owner)) => me == owner,
            _ => true,
        };
        fresh && theirs
    }
}

/// Makes the queue fit to send at `now`: plays too old or another account's
/// go; a play dated ahead of `now` (the clock was set forward when it was
/// stamped, or back since) is dated `now` instead, once, so it is neither
/// lost nor refused as from the future, and a send again keeps that date.
/// Says whether anything changed.
fn tidy(q: &mut Queue, now: i64, me: Option<&str>) -> bool {
    let before = q.len();
    let mut changed = false;
    for p in q.items.iter_mut() {
        if p.played_at > now + FUTURE_MS {
            p.played_at = now;
            changed = true;
        }
    }
    q.items.retain(|p| p.keep(now, me));
    changed || q.len() != before
}

/// The song playing as Beatra quits: heard up to then, and not skipped.
/// `since`: how long ago the page said where it was; `playing`: whether it
/// was playing then (a paused song has not moved on).
fn quit_play(p: &PlayIn, playing: bool, since: Duration, now: i64, owner: Option<String>) -> Option<Play> {
    let more = if playing { since.as_secs_f64().min(PROGRESS_SLACK_SEC) } else { 0.0 };
    let mut listen = p.listen_sec + more;
    if p.duration.is_finite() && p.duration > 0.0 {
        listen = listen.min(p.duration);
    }
    let at_quit = PlayIn { listen_sec: listen, skipped: false, skip_position: p.skip_position + more, not_for_me: false, ..p.clone() };
    Play::from_input(&at_quit, now, owner)
}

/// What the server's answer means.
#[derive(Debug, PartialEq, Eq)]
pub enum Outcome {
    Sent,
    /// Taken, but set aside on purpose (too late, past the day's budget,
    /// overlapping another play): sending it again would be set aside too.
    Ignored(String),
    /// Try again later (offline, rate limited, the server unwell, the sign-in
    /// lapsed); seconds to wait when said.
    Retry(Option<u64>),
    /// Refused: sending it again would not help.
    Drop,
}

/// 401 is what is left after api.rs refreshed the token once: kept until the
/// listener signs in again (or out, which empties the queue).
pub fn outcome(status: u16, data: &Value) -> Outcome {
    let retry_after = data.get("retryAfter").and_then(Value::as_u64).map(|s| s.clamp(1, 3600));
    match status {
        200..=299 => match data.get("ignored").and_then(Value::as_str) {
            Some(why) => Outcome::Ignored(why.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '_').take(32).collect()),
            None => Outcome::Sent,
        },
        401 | 408 | 429 | 500..=599 => Outcome::Retry(retry_after),
        _ => Outcome::Drop,
    }
}

// ── State ────────────────────────────────────────────────────────────────────

/// Where the song playing has got, as the page last said.
struct Progress {
    play: PlayIn,
    playing: bool,
    at: Instant,
    owner: Option<String>,
}

pub struct Plays {
    queue: Mutex<Queue>,
    progress: Mutex<Option<Progress>>,
    reported: Mutex<VecDeque<String>>,
    /// No request before this (rate limited).
    blocked_until: Mutex<Option<Instant>>,
    wake: Notify,
    /// The network is back (`plays_wake`): the pause after failures starts over.
    fresh_start: AtomicBool,
    /// Sent plays not yet written off the file, and when it was last written.
    unsaved: AtomicBool,
    saved_at: Mutex<Instant>,
    /// One request at a time, the background sender's or the quit's.
    sending: tokio::sync::Mutex<()>,
    /// The quit's steps ran (before_exit can run twice).
    quitting: AtomicBool,
    dir: Option<PathBuf>,
}

impl Plays {
    fn new(app: &AppHandle) -> Self {
        let dir = app.path().app_data_dir().ok();
        Self {
            queue: Mutex::new(Queue::load(dir.as_deref(), QUEUE_FILE)),
            progress: Mutex::new(None),
            reported: Mutex::new(VecDeque::new()),
            blocked_until: Mutex::new(None),
            wake: Notify::new(),
            fresh_start: AtomicBool::new(false),
            unsaved: AtomicBool::new(false),
            saved_at: Mutex::new(Instant::now()),
            sending: tokio::sync::Mutex::new(()),
            quitting: AtomicBool::new(false),
            dir,
        }
    }

    fn pending(&self) -> usize {
        self.queue.lock().map(|q| q.len()).unwrap_or(0)
    }

    fn save_queue(&self) {
        self.unsaved.store(false, Ordering::SeqCst);
        if let Ok(mut at) = self.saved_at.lock() {
            *at = Instant::now();
        }
        let Some(dir) = &self.dir else { return };
        // The snapshot is taken under the file's write lock, so of two saves
        // racing the newer queue is always the one left on disk.
        let saved = crate::retry_queue::save_ordered(dir, QUEUE_FILE, || self.queue.lock().ok().map(|q| q.to_bytes()));
        if let Err(e) = saved {
            log::warn!("plays: queue not kept: {e}");
        }
    }

    /// After a play went out: the file follows, at once when the queue is
    /// empty, else at most every `SAVE_EVERY` while a backlog drains.
    fn save_after_send(&self) {
        let due = self.pending() == 0 || self.saved_at.lock().map(|at| at.elapsed() >= SAVE_EVERY).unwrap_or(true);
        if due {
            self.save_queue();
        } else {
            self.unsaved.store(true, Ordering::SeqCst);
        }
    }

    /// Writes what a drain left unwritten (it paused, or the app is quitting).
    fn save_if_unsaved(&self) {
        if self.unsaved.load(Ordering::SeqCst) {
            self.save_queue();
        }
    }

    /// Queues a play, on disk at once: the app may end any moment after.
    fn push(&self, play: Play) {
        let dropped = self.queue.lock().map(|mut q| q.push(play)).unwrap_or(0);
        if dropped > 0 {
            log::warn!("plays: the queue is full ({QUEUE_MAX}); the oldest waiting play was dropped");
        }
        self.save_queue();
    }

    /// The play was reported: its progress note is done with, and a later one is ignored.
    fn reported(&self, id: &str) {
        if let Ok(mut p) = self.progress.lock() {
            if p.as_ref().is_some_and(|p| p.play.id == id) {
                *p = None;
            }
        }
        if let Ok(mut r) = self.reported.lock() {
            r.push_back(id.to_string());
            while r.len() > REPORTED_MAX {
                r.pop_front();
            }
        }
    }

    fn was_reported(&self, id: &str) -> bool {
        self.reported.lock().map(|r| r.iter().any(|x| x == id)).unwrap_or(false)
    }

    fn clear(&self) {
        if let Ok(mut p) = self.progress.lock() {
            *p = None;
        }
        if let Ok(mut q) = self.queue.lock() {
            if q.len() == 0 {
                return;
            }
            q.clear();
        }
        self.save_queue();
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

    /// Sends the oldest waiting play. Ok(true): more are waiting; Err: try again later.
    async fn send_one(&self, app: &AppHandle) -> Result<bool, ()> {
        let _one = self.sending.lock().await;
        let state = app.state::<AppState>();
        let now = now_ms();
        if now < CLOCK_FLOOR_MS {
            return Err(());
        }
        let me = state.auth.user_id().await;
        let (next, pruned) = {
            let Ok(mut q) = self.queue.lock() else { return Ok(false) };
            let pruned = tidy(&mut q, now, me.as_deref());
            (q.batch(1).pop(), pruned)
        };
        if pruned {
            self.save_queue();
        }
        let Some(play) = next else { return Ok(false) };
        if !play.sendable(me.as_deref()) {
            return Err(());
        }
        let result = match crate::api::request(app, &state, Method::POST, PATH, None, Some(&play.body())).await {
            Ok(res) => outcome(res.status, &res.data),
            Err(_) => Outcome::Retry(None),
        };
        match result {
            Outcome::Sent | Outcome::Ignored(_) | Outcome::Drop => {
                match &result {
                    Outcome::Drop => log::warn!("plays: a waiting play was refused; dropped"),
                    Outcome::Ignored(why) => log::info!("plays: a late play was set aside by the server ({why}); dropped"),
                    _ => {}
                }
                if let Ok(mut q) = self.queue.lock() {
                    q.ack(std::slice::from_ref(&play));
                }
                self.save_after_send();
                if result == Outcome::Sent {
                    // Recently Played and the picks on Home follow every play.
                    let _ = app.emit_to("main", "plays:sent", ());
                }
                Ok(self.pending() > 0)
            }
            Outcome::Retry(after) => {
                if let Some(secs) = after {
                    self.block(secs);
                }
                Err(())
            }
        }
    }
}

/// Empties the queue in the background: a backlog goes out one play after
/// another (`PACE` apart); after a failure it waits longer each time; a new
/// play or the network coming back wakes it sooner.
async fn sender(app: AppHandle) {
    let mut failures = 0u32;
    loop {
        let plays = app.state::<Plays>();
        if plays.fresh_start.swap(false, Ordering::SeqCst) {
            failures = 0;
        }
        if let Some(wait) = plays.blocked_for() {
            plays.save_if_unsaved();
            tokio::time::sleep(wait).await;
            continue;
        }
        if plays.pending() == 0 {
            plays.save_if_unsaved();
            let _ = tokio::time::timeout(IDLE_CHECK, plays.wake.notified()).await;
            continue;
        }
        match plays.send_one(&app).await {
            Ok(true) => {
                failures = 0;
                tokio::time::sleep(PACE).await;
            }
            Ok(false) => {
                failures = 0;
                plays.save_if_unsaved();
                let _ = tokio::time::timeout(IDLE_CHECK, plays.wake.notified()).await;
            }
            Err(()) => {
                plays.save_if_unsaved();
                failures = failures.saturating_add(1);
                if failures == 1 {
                    log::info!("plays: {} waiting; sent later", plays.pending());
                }
                let _ = tokio::time::timeout(backoff_delay(failures), plays.wake.notified()).await;
            }
        }
    }
}

/// Called once from setup: what waits from before goes out now.
pub fn init(app: &AppHandle) {
    app.manage(Plays::new(app));
    tauri::async_runtime::spawn(sender(app.clone()));
}

/// The network is back (the page saw it, or the sign-in check reached the
/// server again): what waits goes out now, with no pause left from the
/// failures before. The scrobblers' queues are woken too.
pub fn network_back(app: &AppHandle) {
    if let Some(plays) = app.try_state::<Plays>() {
        plays.fresh_start.store(true, Ordering::SeqCst);
        plays.wake.notify_one();
    }
    crate::lastfm::enabled_changed(app, true);
    crate::listenbrainz::enabled_changed(app, true);
    // Covers that failed while offline are asked for again.
    if let Some(state) = app.try_state::<AppState>() {
        state.images.forget_failures();
    }
}

/// The Beatra account signed out: the plays waiting were its own.
pub fn signed_out(app: &AppHandle) {
    if let Some(plays) = app.try_state::<Plays>() {
        plays.clear();
    }
}

/// A quit's sending under way: `wait` gives it what is left of its 1.5 s.
pub struct ExitFlush {
    done: Option<mpsc::Receiver<()>>,
    until: Instant,
}

impl ExitFlush {
    pub fn wait(self) {
        if let Some(rx) = self.done {
            let _ = rx.recv_timeout(self.until.saturating_duration_since(Instant::now()));
        }
    }
}

/// As Beatra ends (before_exit): the song playing is queued as heard up to
/// now, and the queue starts going out on a thread of its own, so the rest of
/// the exit runs meanwhile. Not on the async runtime's threads: the Windows
/// updater runs the exit steps from one, where blocking on it would panic.
pub fn exit_begin(app: &AppHandle) -> ExitFlush {
    let until = Instant::now() + QUIT_WAIT;
    let nothing = ExitFlush { done: None, until };
    let Some(plays) = app.try_state::<Plays>() else { return nothing };
    if plays.quitting.swap(true, Ordering::SeqCst) {
        return nothing;
    }
    let progress = plays.progress.lock().ok().and_then(|mut p| p.take());
    if let Some(p) = progress {
        if let Some(play) = quit_play(&p.play, p.playing, p.at.elapsed(), now_ms(), p.owner) {
            log::info!("plays: the song playing is kept ({} s heard)", play.listen);
            plays.push(play);
        }
    }
    if plays.pending() == 0 || plays.blocked_for().is_some() {
        plays.save_if_unsaved();
        return nothing;
    }
    let (tx, rx) = mpsc::channel();
    let handle = app.clone();
    let spawned = std::thread::Builder::new().name("plays-exit".into()).spawn(move || {
        tauri::async_runtime::block_on(async {
            let plays = handle.state::<Plays>();
            // Only with an access token at hand: a token refresh cut off by
            // the process ending could cost the sign-in (auth.rs). The plays
            // wait on disk for the next start instead.
            if !handle.state::<AppState>().auth.has_valid_access().await {
                plays.save_if_unsaved();
                return;
            }
            let _ = tokio::time::timeout(QUIT_WAIT, async {
                while let Ok(true) = plays.send_one(&handle).await {
                    tokio::time::sleep(PACE).await;
                }
            })
            .await;
            plays.save_if_unsaved();
        });
        let _ = tx.send(());
    });
    match spawned {
        Ok(_) => ExitFlush { done: Some(rx), until },
        Err(_) => nothing,
    }
}

fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

// ── Commands ─────────────────────────────────────────────────────────────────

/// A play that ended: queued (on disk) and sent soon.
#[tauri::command]
pub async fn plays_report(app: AppHandle, play: PlayIn) -> AppResult<()> {
    let plays = app.try_state::<Plays>().ok_or(AppError::Unavailable)?;
    plays.reported(&play.id);
    let state = app.state::<AppState>();
    let auth = &state.auth;
    // Signed out: there is no account to tell (the server would refuse it).
    if !auth.has_refresh().await {
        return Ok(());
    }
    let owner = auth.user_id().await;
    let p = Play::from_input(&play, now_ms(), owner).ok_or(AppError::InvalidInput)?;
    plays.push(p);
    plays.wake.notify_one();
    Ok(())
}

/// The page saw the network come back: the waiting plays (and scrobbles) go now.
#[tauri::command]
pub fn plays_wake(app: AppHandle) {
    network_back(&app);
}

/// Where the song playing has got (None: nothing to keep), for a quit.
#[tauri::command]
pub async fn plays_progress(app: AppHandle, play: Option<PlayIn>, playing: bool) -> AppResult<()> {
    let plays = app.try_state::<Plays>().ok_or(AppError::Unavailable)?;
    // A note that arrives after its play was reported is old news.
    let mut play = play.filter(|p| !plays.was_reported(&p.id));
    let state = app.state::<AppState>();
    // Signed out: nothing is kept to report at a quit (as in plays_report).
    if play.is_some() && !state.auth.has_refresh().await {
        play = None;
    }
    let owner = match &play {
        Some(_) => state.auth.user_id().await,
        None => None,
    };
    if let Ok(mut p) = plays.progress.lock() {
        *p = play.map(|play| Progress { play, playing, at: Instant::now(), owner });
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_800_000_000_000;

    fn input(id: &str) -> PlayIn {
        PlayIn {
            id: id.into(),
            video_id: "dQw4w9WgXcQ".into(),
            title: " Song\n".into(),
            artist: Some("Band".into()),
            duration: 213.4,
            listen_sec: 95.6,
            skipped: false,
            skip_position: 95.0,
            session_id: "0b9a1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d".into(),
            radio: false,
            song_id: None,
            repeat: false,
            not_for_me: false,
        }
    }

    fn play(id: &str, played_at: i64, owner: Option<&str>) -> Play {
        Play::from_input(&input(id), played_at, owner.map(str::to_string)).unwrap()
    }

    #[test]
    fn plays_from_reports() {
        let p = play("a", NOW, Some("u1"));
        assert_eq!((p.title.as_str(), p.duration, p.listen, p.skip_position), ("Song", 213, 96, 95));
        // Under a second heard, or malformed: nothing to send.
        assert!(Play::from_input(&PlayIn { listen_sec: 0.4, ..input("a") }, NOW, None).is_none());
        assert!(Play::from_input(&PlayIn { listen_sec: f64::NAN, ..input("a") }, NOW, None).is_none());
        assert!(Play::from_input(&PlayIn { video_id: "short".into(), ..input("a") }, NOW, None).is_none());
        assert!(Play::from_input(&PlayIn { video_id: "dQw4w9WgX/Q".into(), ..input("a") }, NOW, None).is_none());
        assert!(Play::from_input(&PlayIn { title: " \n".into(), ..input("a") }, NOW, None).is_none());
        assert!(Play::from_input(&PlayIn { session_id: "a b".into(), ..input("a") }, NOW, None).is_none());
        assert!(Play::from_input(&input(""), NOW, None).is_none());
        // Only a real ObjectId is sent as the catalogue song.
        let with = |id: &str| Play::from_input(&PlayIn { song_id: Some(id.into()), ..input("a") }, NOW, None).unwrap().song_id;
        assert_eq!(with("64B0C1D2E3F4A5B6C7D8E9F0"), Some("64b0c1d2e3f4a5b6c7d8e9f0".into()));
        assert_eq!(with("64b0c1d2e3f4a5b6c7d8e9f"), None);
        assert_eq!(with("xyz"), None);
    }

    #[test]
    fn the_body_the_server_takes() {
        let mut p = play("a", NOW, None);
        let b = p.body();
        assert_eq!(b["videoId"], "dQw4w9WgXcQ");
        assert_eq!(b["listenDuration"], 96);
        assert_eq!(b["totalListen"], 96);
        assert_eq!(b["isIncremental"], false);
        assert_eq!(b["skipped"], false);
        assert_eq!(b["radio"], false);
        // The optional fields only when they say something.
        for key in ["songId", "loop", "notForMe"] {
            assert!(b.get(key).is_none(), "{key}");
        }
        // When it ended, always: a play sent twice dates the same rows.
        assert_eq!(b["playedAt"], NOW);
        p.song_id = Some("64b0c1d2e3f4a5b6c7d8e9f0".into());
        p.repeat = true;
        p.not_for_me = true;
        let b = p.body();
        assert_eq!(b["songId"], "64b0c1d2e3f4a5b6c7d8e9f0");
        assert_eq!(b["loop"], true);
        assert_eq!(b["notForMe"], true);
        assert_eq!(b["playedAt"], NOW);
    }

    #[test]
    fn what_is_still_worth_sending() {
        let p = play("a", NOW, Some("u1"));
        assert!(p.keep(NOW, Some("u1")));
        // A week offline, less the hour of margin, still goes.
        assert_eq!(MAX_AGE_MS, 167 * 3600 * 1000);
        assert!(p.keep(NOW + 6 * 24 * 3600 * 1000, Some("u1")));
        assert!(p.keep(NOW + MAX_AGE_MS, None));
        assert!(!p.keep(NOW + MAX_AGE_MS + 1, Some("u1")));
        // Another account's play is never sent as this one's.
        assert!(!p.keep(NOW, Some("u2")));
        assert!(play("b", NOW, None).keep(NOW, Some("u2")));
        // Kept while nobody knows who is signed in, but not sent then.
        assert!(p.keep(NOW, None) && !p.sendable(None));
        assert!(p.sendable(Some("u1")) && !p.sendable(Some("u2")));
        assert!(play("b", NOW, None).sendable(None));
    }

    #[test]
    fn the_clock_floor_is_in_the_past() {
        // 2026-01-01T00:00:00Z, before any play this version makes.
        assert_eq!(CLOCK_FLOOR_MS, 1_767_225_600_000);
        assert!(now_ms() > CLOCK_FLOOR_MS);
    }

    #[test]
    fn tidying_before_a_send() {
        let mut q = Queue::default();
        q.push(play("old", NOW - MAX_AGE_MS - 1, None));
        q.push(play("theirs", NOW - 1000, Some("u2")));
        q.push(play("ok", NOW - 1000, Some("u1")));
        q.push(play("ahead", NOW + FUTURE_MS - 1, Some("u1")));
        // Stamped by a clock set a day ahead: dated now, kept in its place.
        q.push(play("jumped", NOW + 24 * 3600 * 1000, Some("u1")));
        assert!(tidy(&mut q, NOW, Some("u1")));
        let left: Vec<(String, i64)> = q.batch(10).into_iter().map(|p| (p.id, p.played_at)).collect();
        assert_eq!(
            left,
            vec![("ok".into(), NOW - 1000), ("ahead".into(), NOW + FUTURE_MS - 1), ("jumped".into(), NOW)]
        );
        // Once dated, a later look keeps that date (a play sent again lands on the same rows).
        assert!(!tidy(&mut q, NOW + 60_000, Some("u1")));
        assert_eq!(q.batch(10)[2].played_at, NOW);
    }

    #[test]
    fn queue_keeps_each_play_once_and_the_newest_2000() {
        let mut q = Queue::default();
        let mut dropped = 0;
        for i in 0..2050 {
            dropped += q.push(play(&format!("p{i}"), NOW + i, None));
        }
        assert_eq!(q.push(play("p2049", NOW, None)), 0);
        assert_eq!(dropped, 50);
        assert_eq!(q.len(), QUEUE_MAX);
        assert_eq!(q.batch(1)[0].id, "p50");
        let back = Queue::parse(&q.to_bytes());
        assert_eq!(back.batch(QUEUE_MAX), q.batch(QUEUE_MAX));
        // A file from an older or broken version is an empty queue.
        assert_eq!(Queue::parse(b"{nope").len(), 0);
    }

    #[test]
    fn a_quit_is_a_listen_up_to_then() {
        let p = PlayIn { skipped: true, not_for_me: true, listen_sec: 40.0, ..input("a") };
        // Playing: it went on since the last note, but not past what a note could miss.
        let q = quit_play(&p, true, Duration::from_secs(3), NOW, Some("u1".into())).unwrap();
        assert_eq!((q.listen, q.skipped, q.not_for_me, q.played_at, q.owner.as_deref()), (43, false, false, NOW, Some("u1")));
        assert_eq!(quit_play(&p, true, Duration::from_secs(600), NOW, None).unwrap().listen, 50);
        // Paused: where it was.
        assert_eq!(quit_play(&p, false, Duration::from_secs(600), NOW, None).unwrap().listen, 40);
        // Never longer than the song.
        let near_end = PlayIn { listen_sec: 210.0, ..input("a") };
        assert_eq!(quit_play(&near_end, true, Duration::from_secs(9), NOW, None).unwrap().listen, 213);
    }

    #[test]
    fn what_answers_mean() {
        let none = Value::Null;
        assert_eq!(outcome(200, &none), Outcome::Sent);
        assert_eq!(outcome(201, &none), Outcome::Sent);
        assert_eq!(outcome(200, &json!({ "ok": true })), Outcome::Sent);
        // Set aside on purpose by the server: not sent again.
        for why in ["late_limit", "overlap", "playedAt"] {
            assert_eq!(outcome(200, &json!({ "ignored": why })), Outcome::Ignored(why.into()));
        }
        assert_eq!(outcome(200, &json!({ "ignored": "a b\n<x>" })), Outcome::Ignored("abx".into()));
        assert_eq!(outcome(429, &json!({ "retryAfter": 120 })), Outcome::Retry(Some(120)));
        assert_eq!(outcome(429, &json!({ "retryAfter": 999_999 })), Outcome::Retry(Some(3600)));
        assert_eq!(outcome(503, &none), Outcome::Retry(None));
        assert_eq!(outcome(401, &none), Outcome::Retry(None));
        assert_eq!(outcome(400, &none), Outcome::Drop);
        assert_eq!(outcome(404, &none), Outcome::Drop);
        assert_eq!(outcome(413, &none), Outcome::Drop);
    }

    #[test]
    fn the_page_shape_parses() {
        let p: PlayIn = serde_json::from_value(json!({
            "id": "a", "videoId": "dQw4w9WgXcQ", "title": "Song", "artist": "", "duration": 200,
            "listenSec": 12, "skipped": true, "skipPosition": 12, "sessionId": "s-1", "radio": true,
            "songId": null, "loop": true, "notForMe": true
        }))
        .unwrap();
        assert!(p.repeat && p.not_for_me && p.radio && p.skipped);
    }
}
