//! Bridge to the hidden "extractor" window.
//!
//! Finding a song's audio stream is done by youtubei.js, a JavaScript library,
//! running in a hidden web view of its own (extractor.html). That window may
//! fetch YouTube's API and nothing else, never sees the Beatra token, and can
//! only answer through `extract_reply`. This module sends it a request and
//! waits for the answer; every answer is checked before it is used.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::json;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tokio::sync::{oneshot, watch};

use crate::error::{AppError, AppResult};
use crate::AppState;

const REQUEST_TIMEOUT: Duration = Duration::from_secs(25);
/// The resolver window and the attestation's window (two whole web views, a
/// process each on Windows) are closed when no song has been resolved for
/// this long; the next one opens them again. The next song in the list is
/// resolved 40 s ahead (src/player/player.ts), so it never waits for that.
const CLOSE_UNUSED_AFTER: Duration = Duration::from_secs(600);
/// Bumped as a resolve starts and ends: a close planned earlier is called off.
static USE: AtomicU64 = AtomicU64::new(0);
/// Held while the resolver window is looked up and opened, or closed.
static WINDOW_LOCK: Mutex<()> = Mutex::new(());

/// Marks the resolver windows in use while it lives; when it goes, they are
/// closed once nothing has used them for CLOSE_UNUSED_AFTER.
struct InUse(AppHandle);

impl InUse {
    fn new(app: &AppHandle) -> Self {
        USE.fetch_add(1, Ordering::AcqRel);
        Self(app.clone())
    }
}

impl Drop for InUse {
    fn drop(&mut self) {
        close_when_unused(&self.0);
    }
}

fn close_when_unused(app: &AppHandle) {
    let at = USE.fetch_add(1, Ordering::AcqRel) + 1;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(CLOSE_UNUSED_AFTER).await;
        if USE.load(Ordering::Acquire) != at {
            return;
        }
        let bridge = &app.state::<AppState>().extractor;
        if bridge.pending.lock().map(|p| !p.is_empty()).unwrap_or(true) {
            return;
        }
        bridge.ready_tx.send_replace(false);
        {
            // Not while a resolve is opening the window (see `window`).
            let _one_at_a_time = WINDOW_LOCK.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(window) = app.get_webview_window("extractor") {
                let _ = window.destroy();
            }
        }
        crate::ytpage::close_window(&app, "attest");
        log::info!("resolver: no song resolved for {} min, its windows are closed", CLOSE_UNUSED_AFTER.as_secs() / 60);
    });
}
const READY_TIMEOUT: Duration = Duration::from_secs(20);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StreamInfo {
    pub url: String,
    pub mime: String,
    pub content_length: u64,
    pub itag: u32,
    pub bitrate: u32,
    pub loudness_db: Option<f64>,
    pub duration_sec: Option<f64>,
    /// Which YouTube client the URL came from (one of `CLIENTS`), so a
    /// refused URL can be asked for again from another one.
    #[serde(default)]
    pub client: Option<String>,
}

/// The clients the resolver page asks (src/extractor/pick.ts); anything else it names is dropped.
const CLIENTS: [&str; 4] = ["VISIONOS", "YTMUSIC", "MWEB", "WEB"];

/// A resolve that must not come from the cache: the URL from before was
/// refused or has run out.
#[derive(Debug, Default, Clone)]
pub struct Fresh {
    /// Start the resolver's sessions over (a new visitor; the page does it at most every 20 s).
    pub reset: bool,
    /// The client whose URL was refused: asked last, not at all.
    pub skip: Option<String>,
    /// The stream a download already began with, so it can carry on from where it is.
    pub itag: Option<u32>,
    pub size: Option<u64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractReply {
    id: u64,
    #[serde(default)]
    ready: bool,
    stream: Option<StreamInfo>,
    error: Option<String>,
}

pub struct ExtractorBridge {
    next_id: AtomicU64,
    pending: Mutex<HashMap<u64, oneshot::Sender<Result<StreamInfo, String>>>>,
    ready_tx: watch::Sender<bool>,
    /// Resolved streams, reused until shortly before their URL expires.
    cache: Mutex<HashMap<String, (StreamInfo, u64)>>,
    /// Highest audio bitrate to pick, in kbps (0: the best there is). Set from
    /// the account's plan (`set_quality_cap`); the server decides the plan.
    max_kbps: AtomicU32,
    /// Requests in a row that got no answer at all: a hung or crashed resolver page.
    silent: AtomicU32,
}

/// After this many unanswered requests in a row the resolver window is rebuilt.
const SILENT_LIMIT: u32 = 2;

impl Default for ExtractorBridge {
    fn default() -> Self {
        Self {
            next_id: AtomicU64::new(1),
            pending: Mutex::new(HashMap::new()),
            ready_tx: watch::channel(false).0,
            cache: Mutex::new(HashMap::new()),
            max_kbps: AtomicU32::new(0),
            silent: AtomicU32::new(0),
        }
    }
}

pub fn is_video_id(id: &str) -> bool {
    id.len() == 11 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// Only HTTPS URLs on YouTube's media servers are ever downloaded. The
/// answer is when the URL runs out (seconds since the epoch).
pub fn valid_stream_url(raw: &str) -> Option<u64> {
    stream_url_expiry(raw, now_secs())
}

/// Stream URLs live about six hours; no claim of more is believed.
const MAX_URL_LIFE: u64 = 8 * 3600;

fn stream_url_expiry(raw: &str, now: u64) -> Option<u64> {
    let url = url::Url::parse(raw).ok()?;
    if url.scheme() != "https" || url.port().is_some() || !url.username().is_empty() || url.password().is_some() {
        return None;
    }
    let host = url.host_str()?;
    // A name on YouTube's media servers, not the bare domain or an address.
    let Some(sub) = host.strip_suffix(".googlevideo.com") else { return None };
    if sub.is_empty() || !sub.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.') {
        return None;
    }
    // No `expire` (or nonsense): an hour, as a guess on the safe side.
    let expire = url
        .query_pairs()
        .find(|(k, _)| k == "expire")
        .and_then(|(_, v)| v.parse::<u64>().ok())
        .unwrap_or(now + 3600);
    Some(expire.min(now + MAX_URL_LIFE))
}

fn valid_mime(mime: &str) -> bool {
    mime.starts_with("audio/webm") || mime.starts_with("audio/mp4")
}

impl ExtractorBridge {
    fn window(&self, app: &AppHandle) -> AppResult<WebviewWindow> {
        // One look-or-open at a time: two songs resolved at once after the
        // window was closed for being unused would otherwise both build it,
        // and the second build fails ("label already exists", so that song
        // fails), or on Linux empties the data folder the first one just took.
        // A plain mutex: nothing below awaits, and no caller runs on the main
        // thread (which `build` waits on).
        let _one_at_a_time = WINDOW_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(w) = app.get_webview_window("extractor") {
            return Ok(w);
        }
        self.ready_tx.send_replace(false);
        let builder = WebviewWindowBuilder::new(app, "extractor", WebviewUrl::App("extractor.html".into()))
            .title("Beatra resolver")
            .visible(false)
            .focused(false)
            .skip_taskbar(true)
            .inner_size(200.0, 200.0);
        // Storage of its own: nothing the main window keeps is readable here.
        // On Linux not as a private ("incognito") web view: there Tauri adds
        // the app's own tauri:// pages to a web context once, the main
        // window's, and a private view gets a fresh context without them, so
        // this page came up blank and no song could be resolved (every Linux
        // version until 0.3.15). A data folder of its own is a context of its
        // own, with the app's pages in it; emptied before each opening, it
        // keeps nothing from one to the next, as a private view would.
        #[cfg(target_os = "linux")]
        let builder = {
            let dir = app.path().app_cache_dir().map_err(|_| AppError::Internal)?.join("resolver-webview");
            let _ = std::fs::remove_dir_all(&dir);
            builder.data_directory(dir)
        };
        #[cfg(not(target_os = "linux"))]
        let builder = builder.incognito(true);
        let window = builder
            // Only its own page; it has no reason to go anywhere else.
            .on_navigation(|url| crate::windows::is_app_url(url))
            // Hidden web views are throttled by default; resolving must not wait on timers.
            .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
            .on_page_load(|w, p| crate::windows::hidden_page_log(&w, &p))
            .build()?;
        crate::windows::hidden_console_to_stdout(&window);
        Ok(window)
    }

    /// The plan's bitrate cap in kbps (0: none), for the diagnostic log.
    pub fn quality_cap(&self) -> u32 {
        self.max_kbps.load(Ordering::Relaxed)
    }

    /// Opens the resolver window ahead of time, so its proof-of-origin token
    /// is minted in the background before the first song is asked for.
    pub fn warm(&self, app: &AppHandle) {
        if let Err(e) = self.window(app) {
            log::warn!("resolver window could not open: {e:?}");
        }
        close_when_unused(app);
    }

    /// Resolve a video's best audio stream. `prefer` is "opus" (WebM) or "aac"
    /// (MP4), whichever the player can decode; the other is the fallback.
    /// Without `fresh` a stream resolved before is reused while its URL has
    /// more than ten minutes to live.
    pub async fn resolve_with_preference(&self, app: &AppHandle, video_id: &str, prefer: &str, fresh: Option<&Fresh>) -> AppResult<StreamInfo> {
        let refresh = fresh.is_some();
        if !is_video_id(video_id) {
            return Err(AppError::InvalidInput);
        }
        let prefer = if prefer == "aac" { "aac" } else { "opus" };
        let max_kbps = self.max_kbps.load(Ordering::Relaxed);
        let cache_key = format!("{video_id}:{prefer}:{max_kbps}");
        if !refresh {
            if let Ok(cache) = self.cache.lock() {
                if let Some((info, expires)) = cache.get(&cache_key) {
                    if *expires > now_secs() + 600 {
                        log::info!("resolve {video_id}: known stream {} itag {}", info.mime, info.itag);
                        return Ok(info.clone());
                    }
                }
            }
        }

        log::info!("resolve {video_id}: prefer {prefer}, cap {max_kbps} kbps{}", if refresh { ", fresh URL" } else { "" });
        let _in_use = InUse::new(app);
        if let Err(e) = self.window(app) {
            log::error!("resolve {video_id}: resolver window could not open: {e:?}");
            return Err(e);
        }
        let mut ready = self.ready_tx.subscribe();
        if !*ready.borrow() {
            tokio::time::timeout(READY_TIMEOUT, ready.wait_for(|r| *r))
                .await
                .map_err(|_| {
                    log::error!("resolve {video_id}: resolver window never became ready (timeout)");
                    AppError::Timeout
                })?
                .map_err(|_| AppError::Internal)?;
        }

        let id = self.next_id.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = oneshot::channel();
        self.pending.lock().map_err(|_| AppError::Internal)?.insert(id, tx);
        let fresh = fresh.cloned().unwrap_or_default();
        let skip = fresh.skip.filter(|c| CLIENTS.contains(&c.as_str()));
        let request = json!({
            "id": id,
            "videoId": video_id,
            "prefer": prefer,
            "maxKbps": max_kbps,
            "fresh": fresh.reset,
            "skip": skip,
            "itag": fresh.itag,
            "size": fresh.size,
        });
        if let Err(e) = app.emit_to("extractor", "extract:request", request) {
            log::error!("resolve {video_id}: could not reach the resolver window: {e}");
            return Err(e.into());
        }

        let outcome = tokio::time::timeout(REQUEST_TIMEOUT, rx).await;
        if let Ok(mut pending) = self.pending.lock() {
            pending.remove(&id);
        }
        let info = match outcome {
            Ok(Ok(Ok(info))) => {
                self.silent.store(0, Ordering::Relaxed);
                info
            }
            Ok(Ok(Err(reason))) => {
                self.silent.store(0, Ordering::Relaxed);
                log::warn!("resolve {video_id}: unavailable: {reason}");
                return Err(AppError::Unavailable);
            }
            _ => {
                log::warn!("resolve {video_id}: no answer within {} s (timeout)", REQUEST_TIMEOUT.as_secs());
                // A page that no longer answers (its renderer crashed or hung) would
                // fail every song until a restart: open a fresh one instead.
                if self.silent.fetch_add(1, Ordering::Relaxed) + 1 >= SILENT_LIMIT {
                    self.silent.store(0, Ordering::Relaxed);
                    log::warn!("resolver window did not answer {SILENT_LIMIT} times in a row: rebuilding it");
                    self.ready_tx.send_replace(false);
                    if let Some(w) = app.get_webview_window("extractor") {
                        let _ = w.destroy();
                    }
                }
                return Err(AppError::Timeout);
            }
        };

        let expires = valid_stream_url(&info.url).ok_or_else(|| {
            let host = url::Url::parse(&info.url).ok().and_then(|u| u.host_str().map(str::to_owned)).unwrap_or_default();
            log::warn!("resolve {video_id}: rejected stream URL (host {host:?}) (unavailable)");
            AppError::Unavailable
        })?;
        if !valid_mime(&info.mime) || info.content_length == 0 || info.content_length > 512 * 1024 * 1024 {
            log::warn!("resolve {video_id}: rejected {} ({} bytes) (unavailable)", info.mime, info.content_length);
            return Err(AppError::Unavailable);
        }
        // Numbers from YouTube's answer, kept to sensible ranges.
        let mut info = info;
        info.client = info.client.filter(|c| CLIENTS.contains(&c.as_str()));
        log::info!(
            "resolve {video_id}: {} itag {} {} kbps, {} bytes, via {}",
            info.mime,
            info.itag,
            info.bitrate / 1000,
            info.content_length,
            info.client.as_deref().unwrap_or("?")
        );
        info.duration_sec = info.duration_sec.filter(|d| d.is_finite() && *d > 0.0 && *d <= 86_400.0);
        info.loudness_db = info.loudness_db.filter(|l| l.is_finite() && (-60.0..=60.0).contains(l));
        if let Ok(mut cache) = self.cache.lock() {
            if cache.len() > 500 {
                cache.clear();
            }
            cache.insert(cache_key, (info.clone(), expires));
        }
        Ok(info)
    }
}

#[tauri::command]
pub async fn resolve_stream(app: AppHandle, state: State<'_, AppState>, video_id: String, prefer: Option<String>) -> AppResult<StreamInfo> {
    state
        .extractor
        .resolve_with_preference(&app, &video_id, prefer.as_deref().unwrap_or("opus"), None)
        .await
}

/// The audio quality the plan allows: `None` for the best, otherwise a cap
/// between 32 and 512 kbps.
#[tauri::command(async)]
pub fn set_quality_cap(state: State<'_, AppState>, kbps: Option<u32>) -> AppResult<()> {
    let value = match kbps {
        None => 0,
        Some(k) if (32..=512).contains(&k) => k,
        Some(_) => return Err(AppError::InvalidInput),
    };
    if state.extractor.max_kbps.swap(value, Ordering::Relaxed) != value {
        log::info!("quality cap: {}", if value == 0 { "none".to_string() } else { format!("{value} kbps") });
    }
    Ok(())
}

/// The extractor window's only way to talk back.
#[tauri::command(async)]
pub fn extract_reply(window: tauri::Window, state: State<'_, AppState>, reply: ExtractReply) -> AppResult<()> {
    if window.label() != "extractor" {
        return Err(AppError::Forbidden);
    }
    let bridge = &state.extractor;
    if reply.ready {
        log::info!("resolver ready");
        bridge.ready_tx.send_replace(true);
        return Ok(());
    }
    let sender = bridge.pending.lock().map_err(|_| AppError::Internal)?.remove(&reply.id);
    if let Some(tx) = sender {
        let result = match (reply.stream, reply.error) {
            (Some(stream), _) => Ok(stream),
            (None, Some(err)) => Err(err.chars().take(200).collect()),
            (None, None) => Err("empty".into()),
        };
        let _ = tx.send(result);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: u64 = 1_797_700_000;

    #[test]
    fn stream_urls_only_on_youtube_media_servers() {
        let ok = |u: &str| stream_url_expiry(u, NOW).is_some();
        assert!(ok("https://rr7---sn-8pxuuxa-q5qk.googlevideo.com/videoplayback?expire=1797719320&itag=140"));
        assert!(!ok("http://rr7---sn-8pxuuxa-q5qk.googlevideo.com/videoplayback?expire=1797719320"));
        assert!(!ok("https://googlevideo.com/videoplayback"));
        assert!(!ok("https://.googlevideo.com/videoplayback"));
        assert!(!ok("https://rr7.googlevideo.com.evil.example/videoplayback"));
        assert!(!ok("https://rr7.googlevideo.com:8443/videoplayback"));
        assert!(!ok("https://user@rr7.googlevideo.com/videoplayback"));
        assert!(!ok("https://www.youtube.com/videoplayback"));
        assert!(!ok("not a url"));
    }

    #[test]
    fn expiry_comes_from_the_url_within_reason() {
        let at = |u: &str| stream_url_expiry(u, NOW).unwrap();
        // What YouTube hands out: about six hours.
        assert_eq!(at("https://rr1.googlevideo.com/videoplayback?itag=140&expire=1797719320"), 1_797_719_320);
        // Already run out: said so, so the cache never reuses it.
        assert_eq!(at("https://rr1.googlevideo.com/videoplayback?expire=1797600000"), 1_797_600_000);
        // None, or nonsense: an hour.
        assert_eq!(at("https://rr1.googlevideo.com/videoplayback?itag=140"), NOW + 3600);
        assert_eq!(at("https://rr1.googlevideo.com/videoplayback?expire=soon"), NOW + 3600);
        // More than a URL lives: capped.
        assert_eq!(at("https://rr1.googlevideo.com/videoplayback?expire=9999999999"), NOW + MAX_URL_LIFE);
    }

    #[test]
    fn video_ids() {
        assert!(is_video_id("dQw4w9WgXcQ"));
        assert!(is_video_id("a-_b0c1d2e3"));
        assert!(!is_video_id("dQw4w9WgXc"));
        assert!(!is_video_id("dQw4w9WgXc/"));
        assert!(!is_video_id("../../etc/x"));
    }
}
