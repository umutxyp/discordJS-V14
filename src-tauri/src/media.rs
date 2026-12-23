//! Audio on disk: download, cache, and serve to the player.
//!
//! A song's stream is downloaded in chunks into the app's cache directory and
//! served to the web view's <audio> element through the `media://` scheme.
//! Playback starts as soon as the first bytes are on disk: a range the player
//! asks for that is not there yet waits for the download to reach it. Finished
//! files stay (up to the user's cache limit, least recently played first out),
//! so a song played before starts instantly and plays offline.

use std::collections::HashMap;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, AtomicU8, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use tauri::http::{header, Request, Response, StatusCode};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::io::AsyncWriteExt;
use tokio::sync::Notify;

use crate::error::{AppError, AppResult};
use crate::extractor::{is_video_id, valid_stream_url, Fresh, StreamInfo};
use crate::AppState;

const CHUNK: u64 = 1024 * 1024;
const SERVE_MAX: u64 = 2 * 1024 * 1024;
/// How long a request waits for bytes while the download does not move.
const WAIT_FOR_BYTES: Duration = Duration::from_secs(30);
/// The player is told how far a download is at least this often (in bytes):
/// a song waiting on its download is then not taken for a stuck one.
const PROGRESS_EVERY: u64 = 256 * 1024;
/// A download this young is not stopped as unwanted (see `keep_only`).
const KEEP_GRACE: Duration = Duration::from_secs(5);
/// How long the check of a new stream URL may take before it is skipped.
const PROBE_WAIT: Duration = Duration::from_secs(2);
/// How many bytes the check asks for.
const PROBE_BYTES: u64 = 1024;
/// How many times one download may ask for a new URL (expired, refused).
const MAX_REFRESH: u32 = 3;
/// A download writes what came in to its file once this much has gathered…
const WRITE_BATCH: usize = 256 * 1024;
/// …or once this long has passed since the last write, whichever is first: a
/// slow line still shows its bytes to the player within a moment.
const WRITE_EVERY: Duration = Duration::from_millis(100);
/// Changes to the index (a play counted, a song evicted) reach the disk this
/// long after the first of them, together: not one whole rewrite of the file
/// for each. A finished download and Clear cache write it at once, and a
/// normal quit writes what is still waiting (lib.rs, `before_exit`).
const SAVE_INDEX_AFTER: Duration = Duration::from_secs(5);

/// What a small range from the middle of a stream said about its URL.
#[derive(Debug, PartialEq, Eq)]
enum Probe {
    /// The bytes came: the URL serves the whole file, not just its start.
    Serves,
    /// HTTP 403, 404 or 410: refused or run out.
    Refused(u16),
    /// No clear answer (slow line, another error): the download finds out.
    Unknown,
}

/// The range the check asks for: a kilobyte from the middle. YouTube serves
/// the first megabyte of a song to almost anyone; a URL that will not serve
/// the rest shows it here.
fn probe_range(total: u64) -> Option<(u64, u64)> {
    if total == 0 {
        return None;
    }
    let start = total / 2;
    Some((start, (start + PROBE_BYTES - 1).min(total - 1)))
}

/// A refused or vanished stream URL (as opposed to a server having a bad moment).
fn url_refused(status: u16) -> bool {
    matches!(status, 403 | 404 | 410)
}

const RUNNING: u8 = 0;
const DONE: u8 = 1;
const FAILED: u8 = 2;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Entry {
    file: String,
    mime: String,
    size: u64,
    loudness_db: Option<f64>,
    duration_sec: Option<f64>,
    last_access: u64,
    /// How many times it was played (not just fetched ahead), and when last.
    #[serde(default)]
    plays: u32,
    #[serde(default)]
    last_play: u64,
}

const DAY_SECS: u64 = 24 * 60 * 60;

impl Entry {
    /// How long a song stays on this computer without being played: a few days
    /// if it was only fetched ahead and never played, a month after the last
    /// play, longer the more it is played (up to four months).
    fn keep_secs(&self) -> u64 {
        match self.plays {
            0 => 3 * DAY_SECS,
            n => (30 + 10 * (n as u64 - 1)).min(120) * DAY_SECS,
        }
    }

    fn expired(&self, now: u64) -> bool {
        let since = if self.plays > 0 { self.last_play } else { self.last_access };
        now.saturating_sub(since) > self.keep_secs()
    }

    /// A play is counted once per listening (requests for the start of the
    /// file within ten minutes are the same one).
    fn count_play(&mut self, now: u64) {
        if now.saturating_sub(self.last_play) > 600 {
            self.plays = self.plays.saturating_add(1);
            self.last_play = now;
        }
        self.last_access = now;
    }
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct Index {
    entries: HashMap<String, Entry>,
}

struct Download {
    total: u64,
    mime: String,
    loudness_db: Option<f64>,
    duration_sec: Option<f64>,
    part_path: PathBuf,
    downloaded: AtomicU64,
    state: AtomicU8,
    notify: Notify,
    /// Played while it was still downloading.
    played: std::sync::atomic::AtomicBool,
    /// No longer wanted (the listener moved on): stop, and say nothing.
    cancel: std::sync::atomic::AtomicBool,
    started: std::time::Instant,
}

/// How far a download is, for the native audio engine's reader.
struct DownloadProgress(Arc<Download>);

impl crate::audio::source::Progress for DownloadProgress {
    fn avail(&self) -> crate::audio::source::Avail {
        use crate::audio::source::Avail;
        let have = self.0.downloaded.load(Ordering::Acquire);
        match self.0.state.load(Ordering::Acquire) {
            DONE => Avail::Complete,
            FAILED => Avail::Failed(have),
            _ => Avail::Partial(have),
        }
    }
}

pub struct MediaManager {
    dir: PathBuf,
    index: Mutex<Index>,
    active: Mutex<HashMap<String, Arc<Download>>>,
    /// One prepare at a time per song: a second one (the look-ahead and a
    /// click on the same song, say) waits and then finds the first one's download.
    preparing: Mutex<HashMap<String, Arc<tokio::sync::Mutex<()>>>>,
    /// Gives every download a file of its own.
    part_seq: AtomicU64,
    /// The songs the player still wants (the last `keep_only` call), and which call that was.
    keep: Mutex<(u64, Vec<String>)>,
    limit: AtomicU64,
    http: reqwest::Client,
    /// The index has changes not yet on disk; the saver thread (see `start`)
    /// waits on `index_wake` for it.
    index_dirty: Mutex<bool>,
    index_wake: Condvar,
    /// Held from before the index is copied until its file is renamed into
    /// place: the newest copy is always the one written last. Taken before
    /// `index`, never while holding it.
    index_write: Mutex<()>,
    /// The saver thread could not be started: changes are written at once.
    no_saver: std::sync::atomic::AtomicBool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Prepared {
    mime: String,
    size: u64,
    loudness_db: Option<f64>,
    duration_sec: Option<f64>,
    cached: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheInfo {
    used_bytes: u64,
    limit_bytes: u64,
    count: usize,
}

/// Space the cache always leaves free on its disk: a full disk breaks far
/// more than the cache (the system, other apps, Beatra's own settings).
const DISK_RESERVE: u64 = 2 * 1024 * 1024 * 1024;

/// The cache's limit for now: the one chosen in Settings, or less when the disk
/// is running out — what is stored plus the free space beyond DISK_RESERVE.
/// Unknown free space leaves the chosen limit.
fn effective_limit(chosen: u64, used: u64, available: Option<u64>) -> u64 {
    match available {
        Some(free) => chosen.min(used.saturating_add(free.saturating_sub(DISK_RESERVE))),
        None => chosen,
    }
}

fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn extension(mime: &str) -> &'static str {
    if mime.starts_with("audio/webm") {
        "webm"
    } else {
        "m4a"
    }
}

impl MediaManager {
    pub fn new(app: &AppHandle, http: reqwest::Client, limit_bytes: u64) -> Self {
        let dir = app
            .path()
            .app_cache_dir()
            .unwrap_or_else(|_| std::env::temp_dir().join("beatra-desktop"))
            .join("audio");
        let _ = std::fs::create_dir_all(&dir);

        // Only read here (one small file): checking every entry against the
        // folder, sweeping leftovers and evicting are thousands of file
        // operations, done on a thread of their own once the window is up
        // (see `start`). Until then an entry not checked yet is harmless:
        // `cached` and `on_disk` look at the file's size before trusting it.
        let index: Index = std::fs::read(dir.join("index.json"))
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default();

        Self {
            dir,
            index: Mutex::new(index),
            active: Mutex::new(HashMap::new()),
            preparing: Mutex::new(HashMap::new()),
            part_seq: AtomicU64::new(0),
            keep: Mutex::new((0, Vec::new())),
            limit: AtomicU64::new(limit_bytes),
            http,
            index_dirty: Mutex::new(false),
            index_wake: Condvar::new(),
            index_write: Mutex::new(()),
            no_saver: std::sync::atomic::AtomicBool::new(false),
        }
    }

    /// Starts the cache's background work: the start-up check of the folder
    /// (see `check_folder`), then the thread that writes the index a moment
    /// after it changes (see `save_index_later`). Called once, from setup.
    pub fn start(self: &Arc<Self>) {
        let me = self.clone();
        let spawned = std::thread::Builder::new().name("media-cache".into()).spawn(move || {
            me.check_folder();
            loop {
                {
                    let mut dirty = me.index_dirty.lock().unwrap_or_else(|e| e.into_inner());
                    while !*dirty {
                        dirty = me.index_wake.wait(dirty).unwrap_or_else(|e| e.into_inner());
                    }
                }
                std::thread::sleep(SAVE_INDEX_AFTER);
                me.flush_index();
            }
        });
        if let Err(e) = spawned {
            log::warn!("media: the cache's background thread could not start ({e}); the index is written at once");
            self.no_saver.store(true, Ordering::Release);
            self.flush_index();
        }
    }

    /// Whether the index entry's file is really there, complete.
    fn entry_ok(&self, id: &str, e: &Entry) -> bool {
        is_video_id(id)
            && e.file == format!("{id}.{}", extension(&e.mime))
            && std::fs::metadata(self.dir.join(&e.file)).map(|m| m.len() == e.size).unwrap_or(false)
    }

    /// The start-up check, off the main thread: entries whose file is gone or
    /// incomplete are dropped, leftovers deleted, and songs past their keeping
    /// time evicted. Downloads may already run meanwhile: nothing of theirs is
    /// touched (see below).
    fn check_folder(&self) {
        // The files are looked at outside the lock, on a copy of the list;
        // only the ones found wrong are looked at again under it (a download
        // may have just put a new copy in place).
        let listed: Vec<(String, Entry)> =
            self.index.lock().map(|i| i.entries.iter().map(|(id, e)| (id.clone(), e.clone())).collect()).unwrap_or_default();
        let wrong: Vec<String> = listed.into_iter().filter(|(id, e)| !self.entry_ok(id, e)).map(|(id, _)| id).collect();
        if !wrong.is_empty() {
            if let Ok(mut index) = self.index.lock() {
                for id in &wrong {
                    if index.entries.get(id).is_some_and(|e| !self.entry_ok(id, e)) {
                        index.entries.remove(id);
                    }
                }
            }
            self.save_index_later();
        }
        // Unfinished downloads from a previous run are not resumable (their URLs
        // expired), and a song file the index doesn't know (replaced by the same
        // song in another format, say) is only taking up space. A download of
        // this run is in `active` from before its file is made until after it
        // is indexed: each file is checked and deleted while holding that list,
        // so a download starting or finishing meanwhile never loses its file.
        let own_tmp = format!(".{}-", std::process::id());
        if let Ok(read) = std::fs::read_dir(&self.dir) {
            for item in read.flatten() {
                let name = item.file_name();
                let name = name.to_string_lossy();
                let song = name.ends_with(".webm") || name.ends_with(".m4a");
                let part = name.ends_with(".part");
                // An index copy a crash left half-written (retry_queue::write_atomic).
                if name.starts_with("index.json.") && name.ends_with(crate::retry_queue::TMP_SUFFIX) && !name.contains(&own_tmp) {
                    let _ = std::fs::remove_file(item.path());
                    continue;
                }
                if !song && !part {
                    continue;
                }
                let path = item.path();
                let Ok(active) = self.active.lock() else { return };
                // Video ids are all the same length: a file starting with one is that song's.
                if active.iter().any(|(id, dl)| dl.part_path == path || name.starts_with(id.as_str())) {
                    continue;
                }
                let known = song
                    && self.index.lock().map(|i| name.get(..11).and_then(|id| i.entries.get(id)).is_some_and(|e| e.file == name)).unwrap_or(true);
                if !known {
                    let _ = std::fs::remove_file(&path);
                }
                drop(active);
            }
        }
        // Songs left unplayed past their keeping time go at start-up.
        self.evict();
    }

    /// The player asked for the start of a song: it is being played.
    fn count_play(&self, video_id: &str, live: Option<&Arc<Download>>) {
        if let Some(dl) = live {
            dl.played.store(true, Ordering::Release);
            return;
        }
        let counted = self
            .index
            .lock()
            .ok()
            .and_then(|mut index| {
                let e = index.entries.get_mut(video_id)?;
                let before = e.plays;
                e.count_play(now_secs());
                Some(e.plays != before)
            })
            .unwrap_or(false);
        if counted {
            self.save_index_later();
        }
    }

    pub fn set_limit(&self, bytes: u64) {
        self.limit.store(bytes, Ordering::Relaxed);
        self.evict();
    }

    /// The index changed: the saver thread writes it SAVE_INDEX_AFTER from
    /// now, with whatever else changes meanwhile. Never called holding `index`.
    fn save_index_later(&self) {
        if self.no_saver.load(Ordering::Acquire) {
            return self.save_index_now();
        }
        let mut dirty = self.index_dirty.lock().unwrap_or_else(|e| e.into_inner());
        *dirty = true;
        self.index_wake.notify_one();
    }

    /// Writes the index now if it has changes not on disk yet (the saver
    /// thread, and a normal quit).
    pub fn flush_index(&self) {
        if *self.index_dirty.lock().unwrap_or_else(|e| e.into_inner()) {
            self.save_index_now();
        }
    }

    /// Writes the index now: a copy is taken under the lock and written
    /// outside it, so playback never waits on the disk. Blocking: not on
    /// the async runtime's workers. Never called holding `index`.
    fn save_index_now(&self) {
        let _one_at_a_time = self.index_write.lock().unwrap_or_else(|e| e.into_inner());
        // Cleared before the copy: a change made after it marks it again.
        *self.index_dirty.lock().unwrap_or_else(|e| e.into_inner()) = false;
        let Some(bytes) = self.index.lock().ok().and_then(|index| serde_json::to_vec(&*index).ok()) else { return };
        if let Err(e) = crate::retry_queue::write_atomic(&self.dir.join("index.json"), &bytes) {
            log::warn!("media: the cache index could not be written: {e}");
        }
    }

    /// The saved copy of a song, if it is in a format the player can use:
    /// a player that asks for AAC (macOS) does not get a saved WebM file —
    /// that one is dropped and the song fetched again as AAC.
    fn cached(&self, video_id: &str, prefer: &str) -> Option<Entry> {
        let mut index = self.index.lock().ok()?;
        let entry = index.entries.get_mut(video_id)?;
        let file = self.dir.join(&entry.file);
        // Gone from the folder (the system cleared its caches, say): fetched again.
        let whole = std::fs::metadata(&file).map(|m| m.len() == entry.size).unwrap_or(false);
        if !whole || (prefer == "aac" && entry.mime.starts_with("audio/webm")) {
            if !whole {
                log::warn!("cache {video_id}: file missing or incomplete, fetching again");
            }
            index.entries.remove(video_id);
            drop(index);
            let _ = std::fs::remove_file(file);
            self.save_index_later();
            return None;
        }
        entry.last_access = now_secs();
        Some(entry.clone())
    }

    /// Whether each song plays from disk as it is, with no network: whole in
    /// the cache in a form the engine (`prefer`) reads. Unlike `cached` this
    /// changes nothing: offline, a song that would be fetched again is only
    /// "not here", never deleted.
    /// Blocking (a file looked at per song): not on the async runtime's workers.
    pub fn on_disk(&self, video_ids: &[String], prefer: &str) -> Vec<bool> {
        // The entries are copied under the lock and their files looked at
        // outside it: up to a thousand of them must not hold up playback.
        let found: Vec<Option<(String, u64)>> = match self.index.lock() {
            Ok(index) => video_ids
                .iter()
                .map(|id| {
                    index
                        .entries
                        .get(id)
                        .filter(|e| !(prefer == "aac" && e.mime.starts_with("audio/webm")))
                        .map(|e| (e.file.clone(), e.size))
                })
                .collect(),
            Err(_) => return vec![false; video_ids.len()],
        };
        found
            .into_iter()
            .map(|f| f.is_some_and(|(file, size)| std::fs::metadata(self.dir.join(file)).map(|m| m.len() == size).unwrap_or(false)))
            .collect()
    }

    /// Songs not played for their keeping time go (see `Entry::keep_secs`),
    /// then the least recently played until the cache fits its limit, which a
    /// nearly full disk makes smaller (see `effective_limit`).
    pub fn evict(&self) {
        let chosen = self.limit.load(Ordering::Relaxed);
        let available = fs4::available_space(&self.dir).ok();
        let mut removed = Vec::new();
        if let Ok(mut index) = self.index.lock() {
            let now = now_secs();
            let stale: Vec<String> = index.entries.iter().filter(|(_, e)| e.expired(now)).map(|(id, _)| id.clone()).collect();
            for id in stale {
                if let Some(e) = index.entries.remove(&id) {
                    removed.push(self.dir.join(e.file));
                }
            }
            let mut total: u64 = index.entries.values().map(|e| e.size).sum();
            let limit = effective_limit(chosen, total, available);
            if total > limit {
                let mut order: Vec<(String, u64, u64)> =
                    index.entries.iter().map(|(id, e)| (id.clone(), e.last_access, e.size)).collect();
                order.sort_by_key(|(_, at, _)| *at);
                // The two most recently played always stay (one of them may be playing).
                let keep = order.len().saturating_sub(2);
                for (id, _, size) in order.into_iter().take(keep) {
                    if total <= limit {
                        break;
                    }
                    if let Some(e) = index.entries.remove(&id) {
                        removed.push(self.dir.join(e.file));
                        total = total.saturating_sub(size);
                    }
                }
            }
        }
        if removed.is_empty() {
            return;
        }
        for path in removed {
            let _ = std::fs::remove_file(path);
        }
        self.save_index_later();
    }

    pub fn info(&self) -> CacheInfo {
        let (used, count) = self
            .index
            .lock()
            .map(|i| (i.entries.values().map(|e| e.size).sum(), i.entries.len()))
            .unwrap_or((0, 0));
        CacheInfo { used_bytes: used, limit_bytes: self.limit.load(Ordering::Relaxed), count }
    }

    pub fn clear(&self) {
        let files: Vec<PathBuf> = self
            .index
            .lock()
            .map(|mut i| i.entries.drain().map(|(_, e)| self.dir.join(e.file)).collect())
            .unwrap_or_default();
        for path in files {
            let _ = std::fs::remove_file(path);
        }
        self.save_index_now();
    }

    /// Where the bytes of a song are right now, and how many there are.
    fn locate(&self, video_id: &str) -> Option<(PathBuf, u64, String, Option<Arc<Download>>)> {
        if let Some(dl) = self.active.lock().ok()?.get(video_id).cloned() {
            if dl.state.load(Ordering::Acquire) == RUNNING {
                return Some((dl.part_path.clone(), dl.total, dl.mime.clone(), Some(dl)));
            }
        }
        let index = self.index.lock().ok()?;
        let e = index.entries.get(video_id)?;
        Some((self.dir.join(&e.file), e.size, e.mime.clone(), None))
    }

    /// A song for the native audio engine (src/audio): where its file is, how
    /// big it is, and how far its download is, for a reader that waits for
    /// bytes as `serve` does. None when the song was not prepared.
    pub fn open_reader(&self, video_id: &str) -> Option<crate::audio::source::Media> {
        if !is_video_id(video_id) {
            return None;
        }
        // A download that just finished is moved to its final name and then
        // indexed: in between neither is found for a moment, so look again.
        for attempt in 0..6 {
            if attempt > 1 {
                std::thread::sleep(Duration::from_millis(50));
            }
            let (path, total, mime, live) = self.locate(video_id)?;
            if total == 0 {
                return None;
            }
            if std::fs::File::open(&path).is_err() {
                continue;
            }
            self.count_play(video_id, live.as_ref());
            let cached = live.is_none();
            let progress: Arc<dyn crate::audio::source::Progress> = match live {
                Some(dl) => Arc::new(DownloadProgress(dl)),
                None => Arc::new(crate::audio::source::Complete),
            };
            return Some(crate::audio::source::Media { video_id: video_id.to_string(), path, total, mime, cached, progress });
        }
        None
    }

    pub async fn prepare(self: &Arc<Self>, app: &AppHandle, state: &AppState, video_id: &str, prefer: &str) -> AppResult<Prepared> {
        if !is_video_id(video_id) {
            return Err(AppError::InvalidInput);
        }
        let lock = self
            .preparing
            .lock()
            .map_err(|_| AppError::Internal)?
            .entry(video_id.to_string())
            .or_default()
            .clone();
        let result = {
            let _one_at_a_time = lock.lock().await;
            self.prepare_one(app, state, video_id, prefer).await
        };
        if let Ok(mut preparing) = self.preparing.lock() {
            // Nobody else waiting on it (the map and this call hold the only references).
            if preparing.get(video_id).is_some_and(|l| Arc::ptr_eq(l, &lock) && Arc::strong_count(l) == 2) {
                preparing.remove(video_id);
            }
        }
        result
    }

    async fn prepare_one(self: &Arc<Self>, app: &AppHandle, state: &AppState, video_id: &str, prefer: &str) -> AppResult<Prepared> {
        log::info!("prepare {video_id}: prefer {prefer}");
        if let Some(e) = self.cached(video_id, prefer) {
            log::info!("prepare {video_id}: cached {} ({} bytes)", e.mime, e.size);
            return Ok(Prepared { mime: e.mime, size: e.size, loudness_db: e.loudness_db, duration_sec: e.duration_sec, cached: true });
        }
        if let Some(dl) = self.active.lock().map_err(|_| AppError::Internal)?.get(video_id).cloned() {
            if prefer == "aac" && dl.mime.starts_with("audio/webm") {
                // Of no use to a player that asks for AAC (as `cached` says;
                // or the native engine could not decode it, native.ts): it
                // stops, and the song is fetched again as AAC.
                log::info!("prepare {video_id}: stopping a WebM download, AAC asked for");
                dl.cancel.store(true, Ordering::Release);
            } else if dl.state.load(Ordering::Acquire) != FAILED && !dl.cancel.load(Ordering::Acquire) {
                // A download being stopped as unwanted is not one to join: a new one starts.
                log::info!("prepare {video_id}: already downloading {} ({} bytes)", dl.mime, dl.total);
                return Ok(Prepared {
                    mime: dl.mime.clone(),
                    size: dl.total,
                    loudness_db: dl.loudness_db,
                    duration_sec: dl.duration_sec,
                    cached: false,
                });
            }
        }

        let mut info = state.extractor.resolve_with_preference(app, video_id, prefer, None).await?;
        // A URL that would stop after the first megabyte (refused ranges, run
        // out) is found out now, not a minute into the song.
        if let Probe::Refused(code) = self.probe(video_id, &info).await {
            log::warn!(
                "prepare {video_id}: stream URL refused (HTTP {code}, via {}), resolving again with new sessions",
                info.client.as_deref().unwrap_or("?")
            );
            let fresh = Fresh { reset: true, skip: info.client.clone(), ..Fresh::default() };
            info = state.extractor.resolve_with_preference(app, video_id, prefer, Some(&fresh)).await?;
            if let Probe::Refused(code) = self.probe(video_id, &info).await {
                log::warn!("prepare {video_id}: new stream URL refused too (HTTP {code}) (unavailable)");
                return Err(AppError::Unavailable);
            }
        }
        let prepared = Prepared {
            mime: info.mime.clone(),
            size: info.content_length,
            loudness_db: info.loudness_db,
            duration_sec: info.duration_sec,
            cached: false,
        };
        log::info!("prepare {video_id}: {} ({} bytes), download starts", info.mime, info.content_length);
        let ext = extension(&info.mime);
        let dl = Arc::new(Download {
            total: info.content_length,
            mime: info.mime.clone(),
            loudness_db: info.loudness_db,
            duration_sec: info.duration_sec,
            part_path: self.dir.join(format!("{video_id}-{}.part", self.part_seq.fetch_add(1, Ordering::Relaxed))),
            downloaded: AtomicU64::new(0),
            state: AtomicU8::new(RUNNING),
            notify: Notify::new(),
            played: std::sync::atomic::AtomicBool::new(false),
            cancel: std::sync::atomic::AtomicBool::new(false),
            started: std::time::Instant::now(),
        });
        self.active.lock().map_err(|_| AppError::Internal)?.insert(video_id.to_string(), dl.clone());

        let manager = self.clone();
        let app = app.clone();
        let id = video_id.to_string();
        let prefer = prefer.to_string();
        let final_name = format!("{video_id}.{ext}");
        tauri::async_runtime::spawn(async move {
            let ok = manager.download(&app, &id, &prefer, info, &dl).await;
            if ok && rename_patiently(&id, &dl.part_path, &manager.dir.join(&final_name)).await {
                if let Ok(mut index) = manager.index.lock() {
                    index.entries.insert(
                        id.clone(),
                        Entry {
                            file: final_name,
                            mime: dl.mime.clone(),
                            size: dl.total,
                            loudness_db: dl.loudness_db,
                            duration_sec: dl.duration_sec,
                            last_access: now_secs(),
                            plays: u32::from(dl.played.load(Ordering::Acquire)),
                            last_play: if dl.played.load(Ordering::Acquire) { now_secs() } else { 0 },
                        },
                    );
                }
                // On disk at once: a song in the folder but not in the index
                // would be taken for a leftover at the next start and deleted.
                // Written on a blocking thread, not this async worker.
                let saver = manager.clone();
                let _ = tokio::task::spawn_blocking(move || saver.save_index_now()).await;
                dl.state.store(DONE, Ordering::Release);
                #[cfg(debug_assertions)]
                eprintln!("[media] download of {id} complete ({} bytes)", dl.total);
                log::info!("download {id}: complete ({} bytes)", dl.total);
                let evictor = manager.clone();
                tokio::task::spawn_blocking(move || evictor.evict());
            } else if dl.cancel.load(Ordering::Acquire) {
                dl.state.store(FAILED, Ordering::Release);
                log::info!("download {id}: stopped at {} of {} bytes, no longer needed", dl.downloaded.load(Ordering::Acquire), dl.total);
                let _ = std::fs::remove_file(&dl.part_path);
            } else {
                dl.state.store(FAILED, Ordering::Release);
                #[cfg(debug_assertions)]
                eprintln!("[media] download of {id} stopped at {} of {} bytes", dl.downloaded.load(Ordering::Acquire), dl.total);
                log::warn!("download {id}: failed at {} of {} bytes", dl.downloaded.load(Ordering::Acquire), dl.total);
                let _ = std::fs::remove_file(&dl.part_path);
                // A song that is on disk all the same is not broken off.
                let on_disk = manager.index.lock().map(|i| i.entries.contains_key(&id)).unwrap_or(false);
                if !on_disk {
                    let _ = app.emit_to("main", "media:error", serde_json::json!({ "videoId": id }));
                }
            }
            dl.notify.notify_waiters();
            if let Ok(mut active) = manager.active.lock() {
                // Only its own entry: a newer download of the same song stays.
                if active.get(&id).is_some_and(|d| Arc::ptr_eq(d, &dl)) {
                    active.remove(&id);
                }
            }
        });
        Ok(prepared)
    }

    /// Stops the downloads of songs the player no longer wants: the ones the
    /// listener skipped past. A download younger than KEEP_GRACE is left alone
    /// (a request for it may have overtaken this call); it is looked at again
    /// a little later, unless a newer call came in meanwhile.
    pub fn keep_only(self: &Arc<Self>, ids: Vec<String>) {
        let seq = match self.keep.lock() {
            Ok(mut k) => {
                k.0 += 1;
                k.1 = ids;
                k.0
            }
            Err(_) => return,
        };
        if self.cancel_unwanted() {
            let me = self.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(KEEP_GRACE + Duration::from_secs(1)).await;
                if me.keep.lock().map(|k| k.0 == seq).unwrap_or(false) {
                    me.cancel_unwanted();
                }
            });
        }
    }

    /// Cancels what is not kept; true when a young download had to be spared.
    fn cancel_unwanted(&self) -> bool {
        let Ok(keep) = self.keep.lock().map(|k| k.1.clone()) else { return false };
        let Ok(active) = self.active.lock() else { return false };
        let mut spared = false;
        for (id, dl) in active.iter() {
            if keep.contains(id) || dl.state.load(Ordering::Acquire) != RUNNING || dl.cancel.load(Ordering::Acquire) {
                continue;
            }
            if dl.started.elapsed() < KEEP_GRACE {
                spared = true;
                continue;
            }
            dl.cancel.store(true, Ordering::Release);
        }
        spared
    }

    /// Asks for a kilobyte from the middle of the stream. Sent on the client
    /// the download uses, so the connection it opens is the one the first
    /// chunk goes over: on a working URL this costs one round trip.
    async fn probe(&self, video_id: &str, info: &StreamInfo) -> Probe {
        let Some((start, end)) = probe_range(info.content_length) else { return Probe::Unknown };
        let started = std::time::Instant::now();
        let url = format!("{}&range={start}-{end}", info.url);
        let answer = tokio::time::timeout(PROBE_WAIT, async {
            let res = self.http.get(&url).timeout(PROBE_WAIT).send().await.ok()?;
            let status = res.status().as_u16();
            if url_refused(status) {
                return Some(Probe::Refused(status));
            }
            if !res.status().is_success() {
                return Some(Probe::Unknown);
            }
            // Exactly what was asked for; reading stops as soon as there is more.
            let want = end - start + 1;
            let mut got = 0u64;
            let mut body = res.bytes_stream();
            while let Some(chunk) = body.next().await {
                got += chunk.ok()?.len() as u64;
                if got > want {
                    break;
                }
            }
            Some(if got == want { Probe::Serves } else { Probe::Unknown })
        })
        .await
        .ok()
        .flatten()
        .unwrap_or(Probe::Unknown);
        log::info!("probe {video_id}: {answer:?} in {} ms", started.elapsed().as_millis());
        answer
    }

    /// Fetch the whole stream in chunks. A URL that stops working mid-way
    /// (run out after some hours, or a range refused) is resolved again, the
    /// same stream asked for, and the download carries on from the same byte;
    /// a stream of another size cannot carry on and the download stops (the
    /// player then goes on another way).
    async fn download(&self, app: &AppHandle, video_id: &str, prefer: &str, mut info: StreamInfo, dl: &Download) -> bool {
        let Ok(mut file) = tokio::fs::File::create(&dl.part_path).await else {
            log::error!("download {video_id}: could not create the file in the cache folder");
            return false;
        };
        let mut offset: u64 = 0;
        let mut refreshes = 0u32;
        let mut last_emit = 0u64;

        while offset < dl.total {
            if dl.cancel.load(Ordering::Acquire) {
                return false;
            }
            let end = (offset + CHUNK - 1).min(dl.total - 1);
            let mut attempt = 0;
            loop {
                attempt += 1;
                let url = format!("{}&range={}-{}", info.url, offset, end);
                let res = self.http.get(&url).timeout(Duration::from_secs(30)).send().await;
                match res {
                    Ok(r) if r.status().is_success() => {
                        let mut stream = r.bytes_stream();
                        let mut wrote_any = false;
                        let mut stream_failed = false;
                        // What came in is gathered and written in batches (see
                        // WRITE_BATCH), not one write and flush per network
                        // packet of a few KB (each a trip to a blocking thread).
                        // `offset` counts what came in; the player is shown a
                        // byte only once it is written (see `commit`).
                        let mut pending: Vec<u8> = Vec::with_capacity(WRITE_BATCH);
                        let mut written_at = tokio::time::Instant::now();
                        loop {
                            let next = if pending.is_empty() {
                                stream.next().await
                            } else {
                                // Bytes are waiting: a line that goes quiet does
                                // not keep them from the player past WRITE_EVERY.
                                match tokio::time::timeout_at(written_at + WRITE_EVERY, stream.next()).await {
                                    Ok(next) => next,
                                    Err(_) => {
                                        if !commit(&mut file, &mut pending, dl, offset).await {
                                            log::error!("download {video_id}: could not write to the cache folder");
                                            return false;
                                        }
                                        written_at = tokio::time::Instant::now();
                                        continue;
                                    }
                                }
                            };
                            let Some(item) = next else { break };
                            let Ok(bytes) = item else {
                                stream_failed = true;
                                break;
                            };
                            let room = (end + 1).saturating_sub(offset) as usize;
                            let slice = &bytes[..bytes.len().min(room)];
                            pending.extend_from_slice(slice);
                            offset += slice.len() as u64;
                            wrote_any = true;
                            if offset > end || pending.len() >= WRITE_BATCH || written_at.elapsed() >= WRITE_EVERY {
                                if !commit(&mut file, &mut pending, dl, offset).await {
                                    log::error!("download {video_id}: could not write to the cache folder");
                                    return false;
                                }
                                written_at = tokio::time::Instant::now();
                                if offset - last_emit >= PROGRESS_EVERY {
                                    last_emit = offset;
                                    let _ = app.emit_to(
                                        "main",
                                        "media:progress",
                                        serde_json::json!({ "videoId": video_id, "downloaded": offset, "total": dl.total }),
                                    );
                                }
                            }
                            if offset > end {
                                break;
                            }
                        }
                        // Whatever is still gathered goes to the file before
                        // anything else (a retry carries on from `offset`).
                        if !commit(&mut file, &mut pending, dl, offset).await {
                            log::error!("download {video_id}: could not write to the cache folder");
                            return false;
                        }
                        if offset > end {
                            break;
                        }
                        // A dropped connection: carry on from where it stopped. A
                        // connection that brought bytes before it dropped starts
                        // the count of tries again (a slow line is not a dead one).
                        if wrote_any {
                            attempt = 0;
                        }
                        if (stream_failed || !wrote_any) && attempt >= 4 {
                            log::warn!("download {video_id}: connection kept dropping at {offset} of {}", dl.total);
                            return false;
                        }
                        if !stream_failed && wrote_any {
                            break;
                        }
                    }
                    Ok(r) if url_refused(r.status().as_u16()) && refreshes < MAX_REFRESH => {
                        refreshes += 1;
                        let status = r.status().as_u16();
                        drop(r);
                        log::warn!(
                            "download {video_id}: HTTP {status} at {offset}-{end} (via {}), resolving again ({refreshes} of {MAX_REFRESH})",
                            info.client.as_deref().unwrap_or("?")
                        );
                        // The same stream, so the bytes on disk still fit. The
                        // first time a new URL is all it takes (they run out); a
                        // URL refused again gets new sessions and another client.
                        let again = refreshes > 1;
                        let fresh = Fresh {
                            reset: again,
                            skip: if again { info.client.clone() } else { None },
                            itag: Some(info.itag),
                            size: Some(dl.total),
                        };
                        match app.state::<AppState>().extractor.resolve_with_preference(app, video_id, prefer, Some(&fresh)).await {
                            Ok(fresh) if fresh.itag == info.itag && fresh.content_length == dl.total && valid_stream_url(&fresh.url).is_some() => {
                                log::info!("download {video_id}: carrying on at {offset} with a new URL (via {})", fresh.client.as_deref().unwrap_or("?"));
                                info = fresh;
                                attempt = 0;
                                continue;
                            }
                            Ok(fresh) => {
                                log::warn!(
                                    "download {video_id}: new stream differs (itag {} with {} bytes, was itag {} with {})",
                                    fresh.itag,
                                    fresh.content_length,
                                    info.itag,
                                    dl.total
                                );
                                return false;
                            }
                            Err(e) => {
                                log::warn!("download {video_id}: resolving again failed: {e}");
                                return false;
                            }
                        }
                    }
                    Ok(r) => {
                        #[cfg(debug_assertions)]
                        eprintln!("[media] chunk {offset}-{end} of {video_id}: HTTP {}", r.status());
                        log::warn!("download {video_id}: HTTP {} at {offset}-{end} (attempt {attempt})", r.status().as_u16());
                        if attempt >= 3 || url_refused(r.status().as_u16()) {
                            return false;
                        }
                    }
                    Err(e) if attempt < 4 => log::warn!("download {video_id}: {} at {offset} (attempt {attempt})", e.without_url()),
                    Err(e) => {
                        log::warn!("download {video_id}: {} at {offset}, giving up", e.without_url());
                        return false;
                    }
                }
                tokio::time::sleep(Duration::from_millis(400 * attempt as u64)).await;
            }

            if offset >= dl.total {
                last_emit = offset;
                let _ = app.emit_to(
                    "main",
                    "media:progress",
                    serde_json::json!({ "videoId": video_id, "downloaded": offset, "total": dl.total }),
                );
            }
        }
        file.flush().await.is_ok() && file.sync_all().await.is_ok()
    }
}

/// Writes what a download gathered to its file and only then counts it as
/// there (`offset`: every byte that came in, now all written). Flushed before
/// it is counted: tokio writes in the background, and media:// and the native
/// engine's reader read what is counted. False when the write failed.
async fn commit(file: &mut tokio::fs::File, pending: &mut Vec<u8>, dl: &Download, offset: u64) -> bool {
    if pending.is_empty() {
        return true;
    }
    if file.write_all(pending).await.is_err() || file.flush().await.is_err() {
        return false;
    }
    pending.clear();
    dl.downloaded.store(offset, Ordering::Release);
    dl.notify.notify_waiters();
    true
}

/// Moves a finished download to its final name. On Windows a virus scanner
/// may hold a file that was just written for a moment: try a few times
/// (about a second in all) before giving up.
async fn rename_patiently(video_id: &str, from: &Path, to: &Path) -> bool {
    let mut wait = 50;
    for attempt in 1..=5 {
        match std::fs::rename(from, to) {
            Ok(()) => return true,
            Err(e) if attempt < 5 => {
                log::warn!("download {video_id}: moving the finished file failed ({e}), trying again");
                tokio::time::sleep(Duration::from_millis(wait)).await;
                wait *= 2;
            }
            Err(e) => {
                log::error!("download {video_id}: moving the finished file failed ({e}), giving up");
            }
        }
    }
    false
}

// ── media:// ─────────────────────────────────────────────────────────────────

fn parse_range(value: &str, total: u64) -> Option<(u64, Option<u64>)> {
    let spec = value.trim().strip_prefix("bytes=")?;
    if spec.contains(',') {
        return None;
    }
    let (a, b) = spec.split_once('-')?;
    if a.is_empty() {
        // Suffix range: the last N bytes.
        let n: u64 = b.parse().ok()?;
        if n == 0 {
            return None;
        }
        return Some((total.saturating_sub(n), Some(total - 1)));
    }
    let start: u64 = a.parse().ok()?;
    let end = if b.is_empty() { None } else { Some(b.parse::<u64>().ok()?) };
    if let Some(e) = end {
        if e < start {
            return None;
        }
    }
    Some((start, end))
}

fn read_range(path: &Path, start: u64, len: usize) -> std::io::Result<Vec<u8>> {
    let mut file = std::fs::File::open(path)?;
    file.seek(SeekFrom::Start(start))?;
    let mut buf = vec![0u8; len];
    file.read_exact(&mut buf)?;
    Ok(buf)
}

/// The app's own pages: the only ones that may read songs (the player's
/// equalizer reads them through Web Audio, which needs CORS) and cover
/// pixels (the accent colour taken from the artwork, images.rs).
pub(crate) fn is_app_origin(origin: &str) -> bool {
    matches!(origin, "tauri://localhost" | "http://tauri.localhost" | "https://tauri.localhost")
        || (cfg!(debug_assertions) && origin == "http://127.0.0.1:1420")
}

/// Response headers for whoever asked: the CORS grant only for the app itself.
fn response(status: StatusCode, origin: Option<&str>) -> tauri::http::response::Builder {
    let builder = Response::builder()
        .status(status)
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .header(header::VARY, "Origin");
    match origin {
        Some(origin) => builder.header(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin),
        None => builder,
    }
}

fn plain(status: StatusCode, origin: Option<&str>) -> Response<Vec<u8>> {
    response(status, origin).body(Vec::new()).unwrap_or_default()
}

/// Serves a request and notes in the diagnostic log every answer that is not
/// the part of a song asked for.
pub async fn serve(app: AppHandle, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let origin = request.headers().get(header::ORIGIN).map(|v| v.to_str().unwrap_or("?").to_owned());
    let range = request.headers().get(header::RANGE).and_then(|v| v.to_str().ok()).unwrap_or("none").to_owned();
    let path = request.uri().path().to_owned();
    let response = serve_request(app, request).await;
    let status = response.status();
    if status == StatusCode::FORBIDDEN {
        log::warn!("media {path}: refused origin {:?}", origin.as_deref().unwrap_or(""));
    } else if status != StatusCode::PARTIAL_CONTENT {
        log::warn!(
            "media {path}: HTTP {} (range {range}, origin {})",
            status.as_u16(),
            if origin.is_some() { "present" } else { "absent" }
        );
    }
    response
}

async fn serve_request(app: AppHandle, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    // A page of anyone else (the hidden YouTube and beatra.app windows, say)
    // may neither read the songs nor learn which ones are kept.
    let origin = match request.headers().get(header::ORIGIN).map(|v| v.to_str().unwrap_or("")) {
        Some(o) if is_app_origin(o) => Some(o.to_owned()),
        Some(_) => return plain(StatusCode::FORBIDDEN, None),
        None => None,
    };
    let origin = origin.as_deref();
    let video_id = request.uri().path().trim_start_matches('/').to_string();
    if !is_video_id(&video_id) {
        return plain(StatusCode::NOT_FOUND, origin);
    }
    let manager = app.state::<AppState>().media.clone();

    // A song that finishes downloading is moved to its final name and then
    // indexed: a request in between finds neither for a moment, so it looks again.
    for attempt in 0..6 {
        if attempt > 1 {
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
        let Some((path, total, mime, live)) = manager.locate(&video_id) else {
            return plain(StatusCode::NOT_FOUND, origin);
        };
        if total == 0 {
            return plain(StatusCode::NOT_FOUND, origin);
        }
        let range = request.headers().get(header::RANGE).and_then(|v| v.to_str().ok());
        let (start, end) = match range {
            Some(r) => match parse_range(r, total) {
                Some(v) => v,
                None => {
                    return response(StatusCode::RANGE_NOT_SATISFIABLE, origin)
                        .header(header::CONTENT_RANGE, format!("bytes */{total}"))
                        .body(Vec::new())
                        .unwrap_or_default()
                }
            },
            None => (0, None),
        };
        if start >= total {
            return response(StatusCode::RANGE_NOT_SATISFIABLE, origin)
                .header(header::CONTENT_RANGE, format!("bytes */{total}"))
                .body(Vec::new())
                .unwrap_or_default();
        }
        if start == 0 {
            manager.count_play(&video_id, live.as_ref());
        }
        let last = end.unwrap_or(total - 1).min(total - 1).min(start + SERVE_MAX - 1);

        if let Some(dl) = &live {
            // Wait until the download has every byte asked for. Never answer
            // with less: the macOS player takes a short answer for all there
            // is, and a song cut off inside one of its ~10 s fragments then
            // "plays" on in silence from there.
            // The deadline moves while the download does: only a download
            // that stands still for WAIT_FOR_BYTES is given up on.
            let mut deadline = tokio::time::Instant::now() + WAIT_FOR_BYTES;
            let mut seen = dl.downloaded.load(Ordering::Acquire);
            loop {
                let have = dl.downloaded.load(Ordering::Acquire);
                let st = dl.state.load(Ordering::Acquire);
                if have > last || st == DONE {
                    break;
                }
                if have != seen {
                    seen = have;
                    deadline = tokio::time::Instant::now() + WAIT_FOR_BYTES;
                }
                if st == FAILED || tokio::time::Instant::now() >= deadline {
                    return plain(StatusCode::SERVICE_UNAVAILABLE, origin);
                }
                let _ = tokio::time::timeout(Duration::from_millis(200), dl.notify.notified()).await;
            }
            if dl.state.load(Ordering::Acquire) != RUNNING {
                // Finished (and moved) while we waited: look it up again.
                continue;
            }
        }

        let len = (last - start + 1) as usize;
        let read = tokio::task::spawn_blocking(move || read_range(&path, start, len)).await;
        let Ok(Ok(bytes)) = read else {
            // The file moved from .part to its final name between lookup and read.
            continue;
        };
        return response(StatusCode::PARTIAL_CONTENT, origin)
            .header(header::CONTENT_TYPE, mime)
            .header(header::CONTENT_RANGE, format!("bytes {start}-{last}/{total}"))
            .header(header::CONTENT_LENGTH, bytes.len().to_string())
            .header(header::ACCEPT_RANGES, "bytes")
            .header(header::CACHE_CONTROL, "no-store")
            .body(bytes)
            .unwrap_or_default();
    }
    plain(StatusCode::SERVICE_UNAVAILABLE, origin)
}

// ── commands ─────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn media_prepare(app: AppHandle, state: State<'_, AppState>, video_id: String, prefer: Option<String>) -> AppResult<Prepared> {
    let prefer = match prefer.as_deref() {
        Some("aac") => "aac",
        _ => "opus",
    };
    // Development aid: BEATRA_FORCE_FALLBACK makes every song fail the normal
    // way, to exercise the last-resort player. Not in release builds.
    #[cfg(debug_assertions)]
    if std::env::var_os("BEATRA_FORCE_FALLBACK").is_some() {
        return Err(AppError::Unavailable);
    }
    let media = state.media.clone();
    let result = media.prepare(&app, &state, &video_id, prefer).await;
    if let Err(e) = &result {
        log::warn!("prepare {video_id}: failed: {e}");
    }
    #[cfg(debug_assertions)]
    if let Err(e) = &result {
        eprintln!("[media] prepare {video_id}: {e:?}");
    }
    result
}

/// Which of these songs play with no network (whole on disk): the player
/// skips the others while offline, and lists mark them.
/// The files are looked at on a blocking thread: a command marked async would
/// run on the async runtime's workers, which the media:// answers share.
#[tauri::command]
pub async fn media_on_disk(state: State<'_, AppState>, video_ids: Vec<String>, prefer: Option<String>) -> AppResult<Vec<bool>> {
    if video_ids.len() > 1000 || !video_ids.iter().all(|id| is_video_id(id)) {
        return Err(AppError::InvalidInput);
    }
    let prefer = if prefer.as_deref() == Some("aac") { "aac" } else { "opus" };
    let media = state.media.clone();
    tauri::async_runtime::spawn_blocking(move || media.on_disk(&video_ids, prefer)).await.map_err(|_| AppError::Internal)
}

/// The songs the player still wants downloaded (the one before, the current
/// one and the next): every other download stops.
#[tauri::command(async)]
pub fn media_keep(state: State<'_, AppState>, video_ids: Vec<String>) -> AppResult<()> {
    if video_ids.len() > 8 || !video_ids.iter().all(|id| is_video_id(id)) {
        return Err(AppError::InvalidInput);
    }
    state.media.keep_only(video_ids);
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaStatus {
    cached: bool,
    downloading: bool,
    downloaded: u64,
    total: u64,
}

#[tauri::command(async)]
pub fn media_status(state: State<'_, AppState>, video_id: String) -> AppResult<MediaStatus> {
    if !is_video_id(&video_id) {
        return Err(AppError::InvalidInput);
    }
    let media = &state.media;
    if let Some(dl) = media.active.lock().map_err(|_| AppError::Internal)?.get(&video_id) {
        return Ok(MediaStatus {
            cached: false,
            downloading: dl.state.load(Ordering::Acquire) == RUNNING,
            downloaded: dl.downloaded.load(Ordering::Acquire),
            total: dl.total,
        });
    }
    let index = media.index.lock().map_err(|_| AppError::Internal)?;
    Ok(match index.entries.get(&video_id) {
        Some(e) => MediaStatus { cached: true, downloading: false, downloaded: e.size, total: e.size },
        None => MediaStatus { cached: false, downloading: false, downloaded: 0, total: 0 },
    })
}

#[tauri::command(async)]
pub fn cache_info(app: AppHandle) -> CacheInfo {
    let state = app.state::<AppState>();
    state.media.info()
}

/// Deletes on a blocking thread (see `media_on_disk`).
#[tauri::command]
pub async fn cache_clear(app: AppHandle) -> CacheInfo {
    let state = app.state::<AppState>();
    let (media, images) = (state.media.clone(), state.images.clone());
    let cleared = tauri::async_runtime::spawn_blocking(move || {
        media.clear();
        images.clear();
    })
    .await;
    if cleared.is_err() {
        log::warn!("cache: clearing stopped part-way");
    }
    state.media.info()
}

#[cfg(test)]
mod tests {
    use super::effective_limit;

    fn entry(plays: u32, last_access: u64, last_play: u64) -> Entry {
        Entry { file: "x.m4a".into(), mime: "audio/mp4".into(), size: 1, loudness_db: None, duration_sec: None, last_access, plays, last_play }
    }

    #[test]
    fn a_nearly_full_disk_shrinks_the_limit() {
        const GB: u64 = 1024 * 1024 * 1024;
        // Plenty of room: the chosen limit.
        assert_eq!(effective_limit(50 * GB, 3 * GB, Some(400 * GB)), 50 * GB);
        // 6 GB free: what is stored plus all but the 2 GB reserve.
        assert_eq!(effective_limit(50 * GB, 3 * GB, Some(6 * GB)), 7 * GB);
        // Under the reserve: nothing more is kept than what is there.
        assert_eq!(effective_limit(50 * GB, 3 * GB, Some(GB)), 3 * GB);
        // Free space unknown: the chosen limit.
        assert_eq!(effective_limit(50 * GB, 3 * GB, None), 50 * GB);
    }

    #[test]
    fn keeping_time() {
        let now = 1_000 * DAY_SECS;
        // Fetched ahead, never played: gone after three days.
        assert!(!entry(0, now - 2 * DAY_SECS, 0).expired(now));
        assert!(entry(0, now - 4 * DAY_SECS, 0).expired(now));
        // Played once: a month after the last play.
        assert!(!entry(1, now, now - 29 * DAY_SECS).expired(now));
        assert!(entry(1, now, now - 31 * DAY_SECS).expired(now));
        // Played often: longer, up to four months.
        assert!(!entry(5, now, now - 60 * DAY_SECS).expired(now));
        assert!(!entry(50, now, now - 119 * DAY_SECS).expired(now));
        assert!(entry(50, now, now - 121 * DAY_SECS).expired(now));
    }

    #[test]
    fn one_play_per_listening() {
        let mut e = entry(0, 0, 0);
        e.count_play(10_000);
        e.count_play(10_100);
        assert_eq!(e.plays, 1);
        e.count_play(10_000 + 700);
        assert_eq!(e.plays, 2);
    }

    use super::{parse_range, probe_range, url_refused, Entry, DAY_SECS, PROBE_BYTES};

    #[test]
    fn probe_asks_for_a_kilobyte_from_the_middle() {
        assert_eq!(probe_range(0), None);
        assert_eq!(probe_range(1), Some((0, 0)));
        assert_eq!(probe_range(3_449_447), Some((1_724_723, 1_724_723 + PROBE_BYTES - 1)));
        // Never past the end.
        assert_eq!(probe_range(1500), Some((750, 1499)));
    }

    #[test]
    fn refused_urls() {
        for code in [403, 404, 410] {
            assert!(url_refused(code));
        }
        for code in [200, 206, 429, 500, 503] {
            assert!(!url_refused(code));
        }
    }

    #[test]
    fn ranges() {
        assert_eq!(parse_range("bytes=0-", 100), Some((0, None)));
        assert_eq!(parse_range("bytes=0-1", 100), Some((0, Some(1))));
        assert_eq!(parse_range("bytes=10-20", 100), Some((10, Some(20))));
        assert_eq!(parse_range("bytes=-10", 100), Some((90, Some(99))));
        assert_eq!(parse_range("bytes=20-10", 100), None);
        assert_eq!(parse_range("bytes=0-1,5-6", 100), None);
        assert_eq!(parse_range("items=0-1", 100), None);
        assert_eq!(parse_range("bytes=x-", 100), None);
    }
}
