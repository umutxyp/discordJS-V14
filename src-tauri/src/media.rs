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
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use tauri::http::{header, Request, Response, StatusCode};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::io::AsyncWriteExt;
use tokio::sync::Notify;

use crate::error::{AppError, AppResult};
use crate::extractor::{is_video_id, valid_stream_url, StreamInfo};
use crate::AppState;

const CHUNK: u64 = 1024 * 1024;
const SERVE_MAX: u64 = 2 * 1024 * 1024;
const WAIT_FOR_BYTES: Duration = Duration::from_secs(30);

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
}

pub struct MediaManager {
    dir: PathBuf,
    index: Mutex<Index>,
    active: Mutex<HashMap<String, Arc<Download>>>,
    limit: AtomicU64,
    http: reqwest::Client,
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

        let mut index: Index = std::fs::read(dir.join("index.json"))
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default();
        // Keep only entries whose file is really there, complete.
        index.entries.retain(|id, e| {
            is_video_id(id)
                && e.file == format!("{id}.{}", extension(&e.mime))
                && std::fs::metadata(dir.join(&e.file)).map(|m| m.len() == e.size).unwrap_or(false)
        });
        // Unfinished downloads from a previous run are not resumable (their URLs expired).
        if let Ok(read) = std::fs::read_dir(&dir) {
            for item in read.flatten() {
                if item.path().extension().and_then(|e| e.to_str()) == Some("part") {
                    let _ = std::fs::remove_file(item.path());
                }
            }
        }

        let manager = Self {
            dir,
            index: Mutex::new(index),
            active: Mutex::new(HashMap::new()),
            limit: AtomicU64::new(limit_bytes),
            http,
        };
        manager.save_index();
        manager
    }

    pub fn set_limit(&self, bytes: u64) {
        self.limit.store(bytes, Ordering::Relaxed);
        self.evict();
    }

    fn save_index(&self) {
        let Ok(index) = self.index.lock() else { return };
        if let Ok(bytes) = serde_json::to_vec(&*index) {
            let tmp = self.dir.join("index.json.tmp");
            if std::fs::write(&tmp, bytes).is_ok() {
                let _ = std::fs::rename(&tmp, self.dir.join("index.json"));
            }
        }
    }

    fn cached(&self, video_id: &str) -> Option<Entry> {
        let mut index = self.index.lock().ok()?;
        let entry = index.entries.get_mut(video_id)?;
        entry.last_access = now_secs();
        Some(entry.clone())
    }

    /// Least recently played files go first until the cache fits its limit.
    fn evict(&self) {
        let limit = self.limit.load(Ordering::Relaxed);
        let mut removed = Vec::new();
        if let Ok(mut index) = self.index.lock() {
            let mut total: u64 = index.entries.values().map(|e| e.size).sum();
            if total <= limit {
                return;
            }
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
        for path in removed {
            let _ = std::fs::remove_file(path);
        }
        self.save_index();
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
        self.save_index();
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

    pub async fn prepare(self: &Arc<Self>, app: &AppHandle, state: &AppState, video_id: &str, prefer: &str) -> AppResult<Prepared> {
        if !is_video_id(video_id) {
            return Err(AppError::InvalidInput);
        }
        if let Some(e) = self.cached(video_id) {
            return Ok(Prepared { mime: e.mime, size: e.size, loudness_db: e.loudness_db, duration_sec: e.duration_sec, cached: true });
        }
        if let Some(dl) = self.active.lock().map_err(|_| AppError::Internal)?.get(video_id).cloned() {
            if dl.state.load(Ordering::Acquire) != FAILED {
                return Ok(Prepared {
                    mime: dl.mime.clone(),
                    size: dl.total,
                    loudness_db: dl.loudness_db,
                    duration_sec: dl.duration_sec,
                    cached: false,
                });
            }
        }

        let info = state.extractor.resolve_with_preference(app, video_id, prefer, false).await?;
        let prepared = Prepared {
            mime: info.mime.clone(),
            size: info.content_length,
            loudness_db: info.loudness_db,
            duration_sec: info.duration_sec,
            cached: false,
        };
        let ext = extension(&info.mime);
        let dl = Arc::new(Download {
            total: info.content_length,
            mime: info.mime.clone(),
            loudness_db: info.loudness_db,
            duration_sec: info.duration_sec,
            part_path: self.dir.join(format!("{video_id}.part")),
            downloaded: AtomicU64::new(0),
            state: AtomicU8::new(RUNNING),
            notify: Notify::new(),
        });
        self.active.lock().map_err(|_| AppError::Internal)?.insert(video_id.to_string(), dl.clone());

        let manager = self.clone();
        let app = app.clone();
        let id = video_id.to_string();
        let prefer = prefer.to_string();
        let final_name = format!("{video_id}.{ext}");
        tauri::async_runtime::spawn(async move {
            let ok = manager.download(&app, &id, &prefer, info, &dl).await;
            if ok && std::fs::rename(&dl.part_path, manager.dir.join(&final_name)).is_ok() {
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
                        },
                    );
                }
                dl.state.store(DONE, Ordering::Release);
                #[cfg(debug_assertions)]
                eprintln!("[media] download of {id} complete ({} bytes)", dl.total);
                manager.evict();
            } else {
                dl.state.store(FAILED, Ordering::Release);
                #[cfg(debug_assertions)]
                eprintln!("[media] download of {id} stopped at {} of {} bytes", dl.downloaded.load(Ordering::Acquire), dl.total);
                let _ = std::fs::remove_file(&dl.part_path);
                let _ = app.emit_to("main", "media:error", serde_json::json!({ "videoId": id }));
            }
            dl.notify.notify_waiters();
            if let Ok(mut active) = manager.active.lock() {
                active.remove(&id);
            }
        });
        Ok(prepared)
    }

    /// Fetch the whole stream in chunks. A URL that stops working mid-way is
    /// resolved again once (stream URLs expire); the size must stay the same.
    async fn download(&self, app: &AppHandle, video_id: &str, prefer: &str, mut info: StreamInfo, dl: &Download) -> bool {
        let Ok(mut file) = tokio::fs::File::create(&dl.part_path).await else { return false };
        let mut offset: u64 = 0;
        let mut refreshed = false;
        let mut last_emit = 0u64;

        while offset < dl.total {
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
                        while let Some(item) = stream.next().await {
                            let Ok(bytes) = item else {
                                stream_failed = true;
                                break;
                            };
                            let room = (end + 1).saturating_sub(offset) as usize;
                            let slice = &bytes[..bytes.len().min(room)];
                            if file.write_all(slice).await.is_err() {
                                return false;
                            }
                            offset += slice.len() as u64;
                            wrote_any = true;
                            dl.downloaded.store(offset, Ordering::Release);
                            dl.notify.notify_waiters();
                            if offset > end {
                                break;
                            }
                        }
                        if offset > end {
                            break;
                        }
                        // A dropped connection: carry on from where it stopped.
                        if (stream_failed || !wrote_any) && attempt >= 4 {
                            return false;
                        }
                        if !stream_failed && wrote_any {
                            break;
                        }
                    }
                    Ok(r) if matches!(r.status().as_u16(), 403 | 410) && !refreshed => {
                        refreshed = true;
                        match app.state::<AppState>().extractor.resolve_with_preference(app, video_id, prefer, true).await {
                            Ok(fresh) if fresh.content_length == dl.total && valid_stream_url(&fresh.url).is_some() => {
                                info = fresh;
                                continue;
                            }
                            _ => return false,
                        }
                    }
                    Ok(r) => {
                        #[cfg(debug_assertions)]
                        eprintln!("[media] chunk {offset}-{end} of {video_id}: HTTP {}", r.status());
                        if attempt >= 3 || r.status().as_u16() == 403 {
                            return false;
                        }
                    }
                    Err(_) if attempt < 4 => {}
                    Err(_) => return false,
                }
                tokio::time::sleep(Duration::from_millis(400 * attempt as u64)).await;
            }

            if offset - last_emit >= 4 * CHUNK || offset >= dl.total {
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

fn plain(status: StatusCode) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .body(Vec::new())
        .unwrap_or_default()
}

pub async fn serve(app: AppHandle, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let video_id = request.uri().path().trim_start_matches('/').to_string();
    if !is_video_id(&video_id) {
        return plain(StatusCode::NOT_FOUND);
    }
    let manager = app.state::<AppState>().media.clone();

    for _ in 0..2 {
        let Some((path, total, mime, live)) = manager.locate(&video_id) else {
            return plain(StatusCode::NOT_FOUND);
        };
        if total == 0 {
            return plain(StatusCode::NOT_FOUND);
        }
        let range = request.headers().get(header::RANGE).and_then(|v| v.to_str().ok());
        let (start, end) = match range {
            Some(r) => match parse_range(r, total) {
                Some(v) => v,
                None => {
                    return Response::builder()
                        .status(StatusCode::RANGE_NOT_SATISFIABLE)
                        .header(header::CONTENT_RANGE, format!("bytes */{total}"))
                        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                        .body(Vec::new())
                        .unwrap_or_default()
                }
            },
            None => (0, None),
        };
        if start >= total {
            return Response::builder()
                .status(StatusCode::RANGE_NOT_SATISFIABLE)
                .header(header::CONTENT_RANGE, format!("bytes */{total}"))
                .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                .body(Vec::new())
                .unwrap_or_default();
        }
        let mut last = end.unwrap_or(total - 1).min(total - 1).min(start + SERVE_MAX - 1);

        if let Some(dl) = &live {
            // Wait until the download has reached the first byte asked for.
            let deadline = tokio::time::Instant::now() + WAIT_FOR_BYTES;
            loop {
                let have = dl.downloaded.load(Ordering::Acquire);
                let st = dl.state.load(Ordering::Acquire);
                if have > start || st == DONE {
                    break;
                }
                if st == FAILED || tokio::time::Instant::now() >= deadline {
                    return plain(StatusCode::SERVICE_UNAVAILABLE);
                }
                let _ = tokio::time::timeout(Duration::from_millis(200), dl.notify.notified()).await;
            }
            if dl.state.load(Ordering::Acquire) == RUNNING {
                last = last.min(dl.downloaded.load(Ordering::Acquire).saturating_sub(1));
            } else {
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
        return Response::builder()
            .status(StatusCode::PARTIAL_CONTENT)
            .header(header::CONTENT_TYPE, mime)
            .header(header::CONTENT_RANGE, format!("bytes {start}-{last}/{total}"))
            .header(header::CONTENT_LENGTH, bytes.len().to_string())
            .header(header::ACCEPT_RANGES, "bytes")
            .header(header::CACHE_CONTROL, "no-store")
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
            .body(bytes)
            .unwrap_or_default();
    }
    plain(StatusCode::SERVICE_UNAVAILABLE)
}

// ── commands ─────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn media_prepare(app: AppHandle, state: State<'_, AppState>, video_id: String, prefer: Option<String>) -> AppResult<Prepared> {
    let prefer = match prefer.as_deref() {
        Some("aac") => "aac",
        _ => "opus",
    };
    let media = state.media.clone();
    let result = media.prepare(&app, &state, &video_id, prefer).await;
    #[cfg(debug_assertions)]
    if let Err(e) = &result {
        eprintln!("[media] prepare {video_id}: {e:?}");
    }
    result
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaStatus {
    cached: bool,
    downloading: bool,
    downloaded: u64,
    total: u64,
}

#[tauri::command]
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

#[tauri::command]
pub fn cache_info(state: State<'_, AppState>) -> CacheInfo {
    state.media.info()
}

#[tauri::command]
pub fn cache_clear(state: State<'_, AppState>) -> CacheInfo {
    state.media.clear();
    state.images.clear();
    state.media.info()
}

#[cfg(test)]
mod tests {
    use super::parse_range;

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
