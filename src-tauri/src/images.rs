//! Artwork, kept on disk.
//!
//! Covers and avatars are shown through the `img:` scheme instead of loading
//! them from the network each time: the first request downloads the picture,
//! every later one (this run or the next) is answered from the cache folder.
//! Only pictures on the image hosts below are fetched, only over HTTPS, only
//! when they really are JPEG, PNG, WebP, GIF or AVIF, and only up to 5 MB.
//! The folder is trimmed to [`LIMIT_BYTES`], least recently used first.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime};

use base64::Engine;
use futures_util::StreamExt;
use sha2::{Digest, Sha256};
use tauri::http::{header, Request, Response, StatusCode};
use tauri::{AppHandle, Manager};
use tokio::sync::Semaphore;

const LIMIT_BYTES: u64 = 200 * 1024 * 1024;
const MAX_IMAGE_BYTES: usize = 5 * 1024 * 1024;
/// A picture that failed is not asked for again for this long.
const FAILURE_PAUSE: Duration = Duration::from_secs(10 * 60);
/// Downloads at the same time; a grid of covers should not flood the network.
const PARALLEL: usize = 6;
/// A file's "last used" time is refreshed at most this often.
const TOUCH_AFTER: Duration = Duration::from_secs(24 * 3600);

/// A cover picture's address as the system's media widget may load it:
/// https on one of the image hosts the app uses, no port or credentials.
pub fn cover_source(raw: &str) -> Option<String> {
    let url = url::Url::parse(raw).ok()?;
    if url.scheme() != "https" || url.port().is_some() || !url.username().is_empty() || url.password().is_some() {
        return None;
    }
    host_allowed(url.host_str()?).then(|| url.to_string())
}

/// Hosts that serve the artwork Beatra's data points to.
pub fn host_allowed(host: &str) -> bool {
    const EXACT: &[&str] = &[
        "beatra.app",
        "www.beatra.app",
        "i.ytimg.com",
        "img.youtube.com",
        "yt3.ggpht.com",
        "cdn.discordapp.com",
        "media.discordapp.net",
        "cdn-images.dzcdn.net",
        "e-cdns-images.dzcdn.net",
        "i.scdn.co",
        "mosaic.scdn.co",
        "image-cdn-fa.spotifycdn.com",
        "image-cdn-ak.spotifycdn.com",
        "pickasso.spotifycdn.com",
        "lastfm.freetls.fastly.net",
    ];
    if EXACT.contains(&host) {
        return true;
    }
    // Numbered shards: i9.ytimg.com, lh3/yt3.googleusercontent.com, i1/a1.sndcdn.com, is1-ssl.mzstatic.com.
    let numbered = |prefix: &str, suffix: &str| {
        host.strip_prefix(prefix)
            .and_then(|rest| rest.strip_suffix(suffix))
            .is_some_and(|n| !n.is_empty() && n.len() <= 2 && n.bytes().all(|b| b.is_ascii_digit()))
    };
    numbered("i", ".ytimg.com")
        || numbered("lh", ".googleusercontent.com")
        || numbered("yt", ".googleusercontent.com")
        || numbered("i", ".sndcdn.com")
        || numbered("a", ".sndcdn.com")
        || numbered("is", "-ssl.mzstatic.com")
}

/// The picture URL carried in an `img:` request path, if it may be fetched.
pub fn source_url(path: &str) -> Option<url::Url> {
    let encoded = path.trim_start_matches('/');
    if encoded.is_empty() || encoded.len() > 4096 {
        return None;
    }
    let bytes = base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(encoded).ok()?;
    let url = url::Url::parse(std::str::from_utf8(&bytes).ok()?).ok()?;
    if url.scheme() != "https" || url.port().is_some() || !url.username().is_empty() || url.password().is_some() {
        return None;
    }
    host_allowed(url.host_str()?).then_some(url)
}

/// The type of a picture, from its first bytes; anything else is refused.
pub fn sniff(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some("image/jpeg")
    } else if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some("image/png")
    } else if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Some("image/webp")
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some("image/gif")
    } else if bytes.len() >= 12 && &bytes[4..8] == b"ftyp" && (&bytes[8..12] == b"avif" || &bytes[8..12] == b"avis") {
        Some("image/avif")
    } else {
        None
    }
}

pub struct ImageCache {
    dir: PathBuf,
    http: reqwest::Client,
    gate: Semaphore,
    /// One download per picture, however many tiles ask for it at once.
    inflight: Mutex<HashMap<String, Arc<tokio::sync::Mutex<()>>>>,
    failed: Mutex<HashMap<String, Instant>>,
    writes: AtomicU64,
}

impl ImageCache {
    pub fn new(app: &AppHandle) -> Self {
        let dir = app
            .path()
            .app_cache_dir()
            .unwrap_or_else(|_| std::env::temp_dir().join("beatra-desktop"))
            .join("images");
        let _ = std::fs::create_dir_all(&dir);
        let http = reqwest::Client::builder()
            .no_gzip()
            .user_agent(format!("BeatraDesktop/{} ({})", env!("CARGO_PKG_VERSION"), std::env::consts::OS))
            .https_only(true)
            .connect_timeout(Duration::from_secs(8))
            .timeout(Duration::from_secs(20))
            // A redirect may only lead to another allowed image host.
            .redirect(reqwest::redirect::Policy::custom(|attempt| {
                let ok = attempt.previous().len() < 3
                    && attempt.url().scheme() == "https"
                    && attempt.url().host_str().is_some_and(host_allowed);
                if ok {
                    attempt.follow()
                } else {
                    attempt.stop()
                }
            }))
            .build()
            .unwrap_or_default();
        let cache = Self {
            dir,
            http,
            gate: Semaphore::new(PARALLEL),
            inflight: Mutex::new(HashMap::new()),
            failed: Mutex::new(HashMap::new()),
            writes: AtomicU64::new(0),
        };
        let dir = cache.dir.clone();
        std::thread::spawn(move || trim(&dir, LIMIT_BYTES));
        cache
    }

    fn file_for(&self, url: &str) -> PathBuf {
        let hash = Sha256::digest(url.as_bytes());
        self.dir.join(hash.iter().map(|b| format!("{b:02x}")).collect::<String>())
    }

    /// The picture from the cache folder, if it is there. Read on a blocking
    /// thread (as local.rs's covers are): every img:// request lands here, on
    /// the async runtime's workers, which the media:// answers share.
    async fn read(&self, path: &Path) -> Option<(Vec<u8>, &'static str)> {
        let path = path.to_path_buf();
        tauri::async_runtime::spawn_blocking(move || read_file(&path)).await.ok().flatten()
    }

    async fn get(&self, url: &url::Url) -> Option<(Vec<u8>, &'static str)> {
        let key = url.as_str().to_string();
        let path = self.file_for(&key);
        if let Some(hit) = self.read(&path).await {
            return Some(hit);
        }
        if self.failed.lock().ok()?.get(&key).is_some_and(|at| at.elapsed() < FAILURE_PAUSE) {
            return None;
        }

        let lock = {
            let mut map = self.inflight.lock().ok()?;
            map.entry(key.clone()).or_default().clone()
        };
        let result = {
            let _guard = lock.lock().await;
            // Another request may have fetched it while this one waited.
            match self.read(&path).await {
                Some(hit) => Some(hit),
                None => self.download(url, &path).await,
            }
        };
        if let Ok(mut map) = self.inflight.lock() {
            if Arc::strong_count(&lock) <= 2 {
                map.remove(&key);
            }
        }
        if result.is_none() {
            if let Ok(mut failed) = self.failed.lock() {
                if failed.len() > 2000 {
                    failed.retain(|_, at| at.elapsed() < FAILURE_PAUSE);
                }
                failed.insert(key, Instant::now());
            }
        }
        result
    }

    async fn download(&self, url: &url::Url, path: &PathBuf) -> Option<(Vec<u8>, &'static str)> {
        let _permit = self.gate.acquire().await.ok()?;
        let res = self.http.get(url.clone()).send().await.ok()?;
        if !res.status().is_success() || res.content_length().is_some_and(|n| n as usize > MAX_IMAGE_BYTES) {
            return None;
        }
        let mut bytes = Vec::with_capacity(res.content_length().unwrap_or(32 * 1024) as usize);
        let mut stream = res.bytes_stream();
        while let Some(chunk) = stream.next().await {
            let chunk = chunk.ok()?;
            if bytes.len() + chunk.len() > MAX_IMAGE_BYTES {
                return None;
            }
            bytes.extend_from_slice(&chunk);
        }
        let mime = sniff(&bytes)?;

        // Write next to the final name and rename, so a half-written file is never served.
        let tmp = path.with_extension("part");
        if tokio::fs::write(&tmp, &bytes).await.is_ok() && tokio::fs::rename(&tmp, path).await.is_err() {
            let _ = tokio::fs::remove_file(&tmp).await;
        }
        if self.writes.fetch_add(1, Ordering::Relaxed) % 200 == 199 {
            let dir = self.dir.clone();
            std::thread::spawn(move || trim(&dir, LIMIT_BYTES));
        }
        Some((bytes, mime))
    }

    pub fn clear(&self) {
        if let Ok(entries) = std::fs::read_dir(&self.dir) {
            for entry in entries.flatten() {
                let _ = std::fs::remove_file(entry.path());
            }
        }
        if let Ok(mut failed) = self.failed.lock() {
            failed.clear();
        }
    }

    /// The network is back: pictures that failed meanwhile are asked for again.
    pub fn forget_failures(&self) {
        if let Ok(mut failed) = self.failed.lock() {
            failed.clear();
        }
    }

    pub fn used_bytes(&self) -> u64 {
        std::fs::read_dir(&self.dir)
            .map(|entries| entries.flatten().filter_map(|e| e.metadata().ok()).map(|m| m.len()).sum())
            .unwrap_or(0)
    }

    /// The cover for the OS "now playing" widgets, as a local file.
    ///
    /// The OS would otherwise fetch the URL itself: from any host, on its own
    /// terms, and (in older media-control code) crashing the app when the
    /// picture would not load. Here it comes through this cache, so only from
    /// the allowed hosts, and only a JPEG or PNG (the formats every platform's
    /// widget decodes) is handed over, from a file with the matching extension.
    /// (see `cover_source`)
    #[cfg_attr(target_os = "windows", allow(dead_code))]
    pub async fn now_playing_file(&self, raw: &str) -> Option<PathBuf> {
        let url = url::Url::parse(&cover_source(raw)?).ok()?;
        let (bytes, mime) = self.get(&url).await?;
        let ext = match mime {
            "image/jpeg" => "jpg",
            "image/png" => "png",
            _ => return None,
        };
        // Named after the picture, so a widget still reading the last one is
        // never handed a half-written file; written whole, then renamed.
        let hash = Sha256::digest(url.as_str().as_bytes());
        let name: String = hash.iter().take(8).map(|b| format!("{b:02x}")).collect();
        let path = self.dir.join(format!("now-{name}.{ext}"));
        if !path.exists() {
            let tmp = self.dir.join(format!("now-{name}.tmp"));
            tokio::fs::write(&tmp, &bytes).await.ok()?;
            tokio::fs::rename(&tmp, &path).await.ok()?;
            // Only the last few stay; the rest of the folder is the cache's.
            let keep = path.clone();
            let dir = self.dir.clone();
            tokio::task::spawn_blocking(move || prune_now_playing(&dir, &keep));
        }
        Some(path)
    }
}

/// A cached picture and its type; a file used again after TOUCH_AFTER gets a
/// new "last used" time, so trimming keeps it. Blocking.
fn read_file(path: &Path) -> Option<(Vec<u8>, &'static str)> {
    let bytes = std::fs::read(path).ok()?;
    let mime = sniff(&bytes)?;
    let stale = std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.elapsed().ok())
        .is_some_and(|age| age > TOUCH_AFTER);
    if stale {
        if let Ok(f) = std::fs::File::options().write(true).open(path) {
            let _ = f.set_modified(SystemTime::now());
        }
    }
    Some((bytes, mime))
}

/// Removes older now-playing copies, keeping the newest three (and `keep`).
fn prune_now_playing(dir: &PathBuf, keep: &PathBuf) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    let mut files: Vec<(PathBuf, SystemTime)> = entries
        .flatten()
        .filter(|e| e.file_name().to_str().is_some_and(|n| n.starts_with("now-")))
        .filter_map(|e| Some((e.path(), e.metadata().ok()?.modified().ok()?)))
        .collect();
    files.sort_by(|a, b| b.1.cmp(&a.1));
    for (path, _) in files.into_iter().skip(3) {
        if &path != keep {
            let _ = std::fs::remove_file(path);
        }
    }
}

/// Deletes the least recently used pictures until the folder fits `limit`.
fn trim(dir: &PathBuf, limit: u64) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    let mut files: Vec<(PathBuf, u64, SystemTime)> = entries
        .flatten()
        .filter_map(|e| {
            let meta = e.metadata().ok()?;
            meta.is_file().then(|| (e.path(), meta.len(), meta.modified().unwrap_or(SystemTime::UNIX_EPOCH)))
        })
        .collect();
    // Leftovers of an interrupted write.
    files.retain(|(path, _, _)| {
        let part = path.extension().is_some_and(|x| x == "part");
        if part {
            let _ = std::fs::remove_file(path);
        }
        !part
    });
    let mut total: u64 = files.iter().map(|f| f.1).sum();
    if total <= limit {
        return;
    }
    files.sort_by_key(|f| f.2);
    // Trim to 80% so this does not run again after the next few downloads.
    for (path, size, _) in files {
        if total <= limit / 10 * 8 {
            break;
        }
        if std::fs::remove_file(&path).is_ok() {
            total = total.saturating_sub(size);
        }
    }
}

fn plain(status: StatusCode) -> Response<Vec<u8>> {
    Response::builder().status(status).body(Vec::new()).unwrap_or_default()
}

pub async fn serve(app: AppHandle, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    if request.method() != tauri::http::Method::GET {
        return plain(StatusCode::METHOD_NOT_ALLOWED);
    }
    let Some(url) = source_url(request.uri().path()) else {
        return plain(StatusCode::NOT_FOUND);
    };
    // Only the app's own pages may read the pixels (the accent colour "From
    // artwork" draws the cover on a canvas); any other page can't.
    let origin = request
        .headers()
        .get(header::ORIGIN)
        .and_then(|v| v.to_str().ok())
        .filter(|o| crate::media::is_app_origin(o))
        .map(str::to_owned);
    let cache = app.state::<crate::AppState>().images.clone();
    match cache.get(&url).await {
        Some((bytes, mime)) => {
            let mut builder = Response::builder()
                .status(StatusCode::OK)
                .header(header::CONTENT_TYPE, mime)
                // The same address always means the same picture.
                .header(header::CACHE_CONTROL, "public, max-age=31536000, immutable")
                .header("X-Content-Type-Options", "nosniff")
                .header(header::VARY, "Origin");
            if let Some(origin) = &origin {
                builder = builder.header(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin.as_str());
            }
            builder.body(bytes).unwrap_or_else(|_| plain(StatusCode::INTERNAL_SERVER_ERROR))
        }
        None => plain(StatusCode::NOT_FOUND),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn enc(s: &str) -> String {
        format!("/{}", base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(s))
    }

    #[test]
    fn hosts() {
        assert!(host_allowed("i.ytimg.com"));
        assert!(host_allowed("i9.ytimg.com"));
        assert!(host_allowed("lh3.googleusercontent.com"));
        assert!(host_allowed("is5-ssl.mzstatic.com"));
        assert!(host_allowed("cdn-images.dzcdn.net"));
        assert!(!host_allowed("evil.ytimg.com.example"));
        assert!(!host_allowed("ix.ytimg.com"));
        assert!(!host_allowed("i123.ytimg.com"));
        assert!(!host_allowed("googleusercontent.com"));
        assert!(!host_allowed("localhost"));
        assert!(!host_allowed("127.0.0.1"));
    }

    #[test]
    fn urls() {
        assert!(source_url(&enc("https://i.ytimg.com/vi/abc/hqdefault.jpg")).is_some());
        assert!(source_url(&enc("http://i.ytimg.com/vi/abc/hqdefault.jpg")).is_none());
        assert!(source_url(&enc("https://i.ytimg.com:8443/x.jpg")).is_none());
        assert!(source_url(&enc("https://user@i.ytimg.com/x.jpg")).is_none());
        assert!(source_url(&enc("https://example.com/x.jpg")).is_none());
        assert!(source_url(&enc("file:///etc/passwd")).is_none());
        assert!(source_url("/not base64!").is_none());
        assert!(source_url("/").is_none());
    }

    #[test]
    fn types() {
        assert_eq!(sniff(&[0xFF, 0xD8, 0xFF, 0xE0]), Some("image/jpeg"));
        assert_eq!(sniff(b"\x89PNG\r\n\x1a\n...."), Some("image/png"));
        assert_eq!(sniff(b"RIFF\0\0\0\0WEBPVP8 "), Some("image/webp"));
        assert_eq!(sniff(b"<svg xmlns=\"http://www.w3.org/2000/svg\">"), None);
        assert_eq!(sniff(b"<html>"), None);
    }
}
