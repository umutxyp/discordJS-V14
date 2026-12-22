//! The parts of a music video that are not music (an intro, a skit, an
//! outro), from SponsorBlock's "music_offtopic" category: the player skips
//! them (src/player/player.ts).
//!
//! Private by construction: only the first 4 hex characters of the SHA-256 of
//! the video id leave the machine (the k-anonymity lookup of
//! https://wiki.sponsor.ajay.app/w/API_Docs, `GET /api/skipSegments/<prefix>`);
//! the reply lists every video with that prefix and the one wanted is picked
//! here. Only sponsor.ajay.app is asked, over https, with short timeouts, one
//! request at a time and at most one a second; a reply is size-capped and
//! checked strictly. Answers (also "none") are kept on disk for a week.

use std::collections::HashMap;
use std::path::PathBuf;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager, State};

use crate::error::{AppError, AppResult};
use crate::extractor::is_video_id;
use crate::AppState;

const HOST: &str = "sponsor.ajay.app";
const CATEGORY: &str = "music_offtopic";
/// Hex characters of the hash sent (65 536 buckets: many videos share each).
const PREFIX_LEN: usize = 4;
const TIMEOUT: Duration = Duration::from_secs(8);
/// A reply larger than this is not a segment list for one hash bucket.
const MAX_REPLY: usize = 512 * 1024;
/// Requests at most this often.
const MIN_INTERVAL: Duration = Duration::from_secs(1);
const TTL_SECS: u64 = 7 * 24 * 60 * 60;
const MAX_ENTRIES: usize = 3000;
/// Shorter segments are not worth a jump.
const MIN_SEGMENT_SEC: f64 = 1.0;
const MAX_SEGMENTS: usize = 16;
/// Segments of a video of another length are for another cut of it.
const DURATION_TOLERANCE_SEC: f64 = 3.0;
/// Segments closer than this are one.
const MERGE_GAP_SEC: f64 = 0.5;
/// More than this share of a song "not music" is not believed.
const MAX_SHARE: f64 = 0.5;

/// A checked segment, as cached.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Segment {
    pub start: f64,
    pub end: f64,
    /// The video's length the segment was made on (0: not known).
    pub video_duration: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Entry {
    /// When it was fetched (Unix seconds).
    at: u64,
    segments: Vec<Segment>,
}

#[derive(Default, Serialize, Deserialize)]
struct CacheFile {
    entries: HashMap<String, Entry>,
}

/// The cache, and the pacing of requests.
#[derive(Default)]
pub struct Sponsor {
    cache: std::sync::Mutex<Option<CacheFile>>,
    /// Held while a request runs: one at a time, and when the last one started.
    pace: tokio::sync::Mutex<Option<Instant>>,
}

// ── the reply ────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct RawVideo {
    #[serde(rename = "videoID")]
    video_id: String,
    segments: Vec<RawSegment>,
}

#[derive(Deserialize)]
struct RawSegment {
    segment: Vec<f64>,
    category: String,
    #[serde(rename = "actionType")]
    action_type: Option<String>,
    votes: Option<i64>,
    #[serde(rename = "videoDuration")]
    video_duration: Option<f64>,
    /// Not in this endpoint's replies today (hidden segments are left out by
    /// the server); honoured if it ever is.
    hidden: Option<serde_json::Value>,
    #[serde(rename = "shadowHidden")]
    shadow_hidden: Option<serde_json::Value>,
}

fn truthy(v: &Option<serde_json::Value>) -> bool {
    match v {
        None | Some(serde_json::Value::Null) => false,
        Some(serde_json::Value::Bool(b)) => *b,
        Some(serde_json::Value::Number(n)) => n.as_f64().is_some_and(|x| x != 0.0),
        Some(_) => true,
    }
}

/// The first hex characters of the video id's SHA-256 (what is sent).
fn hash_prefix(video_id: &str) -> String {
    let hash = Sha256::digest(video_id.as_bytes());
    hash.iter().map(|b| format!("{b:02x}")).collect::<String>()[..PREFIX_LEN].to_string()
}

/// This video's usable segments from a reply (a list for the whole bucket).
/// A reply that is not the expected shape is an error, not "none".
fn parse_reply(bytes: &[u8], video_id: &str) -> AppResult<Vec<Segment>> {
    let videos: Vec<RawVideo> = serde_json::from_slice(bytes).map_err(|_| AppError::Unavailable)?;
    let Some(video) = videos.into_iter().find(|v| v.video_id == video_id) else { return Ok(Vec::new()) };
    let mut out: Vec<Segment> = video
        .segments
        .into_iter()
        .filter_map(|s| {
            if s.category != CATEGORY || s.action_type.as_deref().is_some_and(|a| a != "skip") {
                return None;
            }
            if s.votes.unwrap_or(0) < 0 || truthy(&s.hidden) || truthy(&s.shadow_hidden) {
                return None;
            }
            let [start, end] = s.segment[..] else { return None };
            let video_duration = s.video_duration.unwrap_or(0.0);
            let sane = |x: f64| x.is_finite() && (0.0..=24.0 * 3600.0).contains(&x);
            if !sane(start) || !sane(end) || !sane(video_duration) || end - start < MIN_SEGMENT_SEC {
                return None;
            }
            Some(Segment { start, end, video_duration })
        })
        .collect();
    out.sort_by(|a, b| a.start.total_cmp(&b.start));
    out.truncate(MAX_SEGMENTS * 2);
    Ok(out)
}

/// The segments for a song of `duration` seconds (if known): within it, made
/// on a video of its length, merged, and believable.
pub fn fit(segments: &[Segment], duration: Option<f64>) -> Vec<[f64; 2]> {
    let duration = duration.filter(|d| d.is_finite() && *d > 0.0);
    let mut spans: Vec<[f64; 2]> = segments
        .iter()
        .filter_map(|s| {
            let mut end = s.end;
            if let Some(d) = duration {
                if s.video_duration > 0.0 && (s.video_duration - d).abs() > DURATION_TOLERANCE_SEC {
                    return None;
                }
                if s.start >= d || end > d + DURATION_TOLERANCE_SEC {
                    return None;
                }
                end = end.min(d);
            }
            (end - s.start >= MIN_SEGMENT_SEC).then_some([s.start, end])
        })
        .collect();
    spans.sort_by(|a, b| a[0].total_cmp(&b[0]));
    let mut merged: Vec<[f64; 2]> = Vec::new();
    for s in spans {
        match merged.last_mut() {
            Some(last) if s[0] <= last[1] + MERGE_GAP_SEC => last[1] = last[1].max(s[1]),
            _ => merged.push(s),
        }
    }
    merged.truncate(MAX_SEGMENTS);
    if let Some(d) = duration {
        let total: f64 = merged.iter().map(|s| s[1] - s[0]).sum();
        if total > d * MAX_SHARE {
            return Vec::new();
        }
    }
    merged
}

// ── the cache ────────────────────────────────────────────────────────────────

fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// Next to the audio cache.
fn cache_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_cache_dir().ok().map(|d| d.join("sponsorblock.json"))
}

fn load_cache(app: &AppHandle) -> CacheFile {
    let mut file: CacheFile = cache_path(app)
        .and_then(|p| std::fs::read(p).ok())
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default();
    let now = now_secs();
    file.entries.retain(|id, e| is_video_id(id) && fresh(e, now) && e.segments.len() <= MAX_SEGMENTS * 2);
    file
}

fn fresh(e: &Entry, now: u64) -> bool {
    e.at <= now && now - e.at < TTL_SECS
}

impl Sponsor {
    fn cached(&self, app: &AppHandle, video_id: &str) -> Option<Vec<Segment>> {
        let mut cache = self.cache.lock().ok()?;
        let file = cache.get_or_insert_with(|| load_cache(app));
        file.entries.get(video_id).filter(|e| fresh(e, now_secs())).map(|e| e.segments.clone())
    }

    fn remember(&self, app: &AppHandle, video_id: &str, segments: &[Segment]) {
        let Some(path) = cache_path(app) else { return };
        let (Some(dir), Some(name)) = (path.parent(), path.file_name().and_then(|n| n.to_str())) else { return };
        // The snapshot is taken under the file's write lock (and the write
        // goes through a temporary file of its own), so of two songs answered
        // at once the file always ends up with both, never the older copy.
        let _ = crate::retry_queue::save_ordered(dir, name, || {
            let Ok(mut cache) = self.cache.lock() else { return None };
            let file = cache.get_or_insert_with(|| load_cache(app));
            let now = now_secs();
            file.entries.insert(video_id.to_string(), Entry { at: now, segments: segments.to_vec() });
            if file.entries.len() > MAX_ENTRIES {
                file.entries.retain(|_, e| fresh(e, now));
                while file.entries.len() > MAX_ENTRIES {
                    let Some(oldest) = file.entries.iter().min_by_key(|(_, e)| e.at).map(|(k, _)| k.clone()) else { break };
                    file.entries.remove(&oldest);
                }
            }
            serde_json::to_vec(&*file).ok()
        });
    }
}

// ── the request ──────────────────────────────────────────────────────────────

fn request_url(prefix: &str) -> AppResult<url::Url> {
    let mut url = url::Url::parse(&format!("https://{HOST}/api/skipSegments/{prefix}")).map_err(|_| AppError::Internal)?;
    url.query_pairs_mut()
        .append_pair("categories", &format!("[\"{CATEGORY}\"]"))
        .append_pair("actionTypes", "[\"skip\"]");
    // Nowhere else, ever.
    if url.scheme() != "https" || url.host_str() != Some(HOST) || url.port().is_some() {
        return Err(AppError::Internal);
    }
    Ok(url)
}

async fn fetch(http: &reqwest::Client, video_id: &str) -> AppResult<Vec<Segment>> {
    let url = request_url(&hash_prefix(video_id))?;
    let mut res = http.get(url).timeout(TIMEOUT).send().await?;
    if res.url().host_str() != Some(HOST) {
        return Err(AppError::Unavailable);
    }
    // No segments for any video of this bucket.
    if res.status() == reqwest::StatusCode::NOT_FOUND {
        return Ok(Vec::new());
    }
    if !res.status().is_success() {
        return Err(AppError::Unavailable);
    }
    if res.content_length().is_some_and(|n| n > MAX_REPLY as u64) {
        return Err(AppError::Unavailable);
    }
    let mut body = Vec::new();
    while let Some(chunk) = res.chunk().await? {
        if body.len() + chunk.len() > MAX_REPLY {
            return Err(AppError::Unavailable);
        }
        body.extend_from_slice(&chunk);
    }
    parse_reply(&body, video_id)
}

/// The song's segments that are not music, as `[start, end]` seconds, for a
/// song of `duration_sec` (its real length, when known).
#[tauri::command(async)]
pub async fn sponsor_segments(
    app: AppHandle,
    state: State<'_, AppState>,
    sponsor: State<'_, Sponsor>,
    video_id: String,
    duration_sec: Option<f64>,
) -> AppResult<Vec<[f64; 2]>> {
    if !is_video_id(&video_id) {
        return Err(AppError::InvalidInput);
    }
    if duration_sec.is_some_and(|d| !d.is_finite() || !(0.0..=24.0 * 3600.0).contains(&d)) {
        return Err(AppError::InvalidInput);
    }
    if let Some(segments) = sponsor.cached(&app, &video_id) {
        return Ok(fit(&segments, duration_sec));
    }
    let segments = {
        let mut last = sponsor.pace.lock().await;
        // Asked again while waiting its turn: answered from the cache.
        if let Some(segments) = sponsor.cached(&app, &video_id) {
            return Ok(fit(&segments, duration_sec));
        }
        if let Some(wait) = last.and_then(|t| MIN_INTERVAL.checked_sub(t.elapsed())) {
            tokio::time::sleep(wait).await;
        }
        *last = Some(Instant::now());
        match fetch(&state.http, &video_id).await {
            Ok(s) => s,
            Err(e) => {
                log::info!("sponsorblock {video_id}: no answer ({e})");
                return Err(e);
            }
        }
    };
    sponsor.remember(&app, &video_id, &segments);
    let fitted = fit(&segments, duration_sec);
    log::info!("sponsorblock {video_id}: {} segment(s) not music", fitted.len());
    Ok(fitted)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: &str = "kJQP7kiw5Fk";

    fn seg(start: f64, end: f64, video_duration: f64) -> Segment {
        Segment { start, end, video_duration }
    }

    #[test]
    fn only_the_hash_prefix_is_sent() {
        assert_eq!(hash_prefix(ID), "f1d9");
        let url = request_url(&hash_prefix(ID)).unwrap();
        assert_eq!(url.host_str(), Some("sponsor.ajay.app"));
        assert_eq!(url.scheme(), "https");
        assert!(!url.as_str().contains(ID));
        assert_eq!(url.path(), "/api/skipSegments/f1d9");
        let q: Vec<(String, String)> = url.query_pairs().into_owned().collect();
        assert_eq!(q, vec![("categories".into(), "[\"music_offtopic\"]".into()), ("actionTypes".into(), "[\"skip\"]".into())]);
    }

    #[test]
    fn a_real_reply_is_read() {
        // As sponsor.ajay.app answered for this prefix (trimmed).
        let reply = br#"[{"videoID":"F9N_B2y5qdk","segments":[{"category":"music_offtopic","actionType":"skip","segment":[0,8.772],"UUID":"f7","videoDuration":281.936,"locked":0,"votes":0,"description":""}]},
            {"videoID":"kJQP7kiw5Fk","segments":[{"category":"music_offtopic","actionType":"skip","segment":[249.38,281.521],"UUID":"e0","videoDuration":281.521,"locked":1,"votes":4,"description":""},{"category":"music_offtopic","actionType":"skip","segment":[0,21.808434],"UUID":"72","videoDuration":282,"locked":1,"votes":41,"description":""}]}]"#;
        let got = parse_reply(reply, ID).unwrap();
        assert_eq!(got, vec![seg(0.0, 21.808434, 282.0), seg(249.38, 281.521, 281.521)]);
        assert_eq!(fit(&got, Some(281.5)), vec![[0.0, 21.808434], [249.38, 281.5]]);
        // Another video of the bucket: none for this one.
        assert!(parse_reply(br#"[{"videoID":"F9N_B2y5qdk","segments":[]}]"#, ID).unwrap().is_empty());
        assert!(parse_reply(b"[]", ID).unwrap().is_empty());
    }

    #[test]
    fn a_strange_reply_is_refused_or_cleaned() {
        // Not the shape: an error (not cached as "none").
        assert!(parse_reply(b"{\"videoID\":\"kJQP7kiw5Fk\"}", ID).is_err());
        assert!(parse_reply(b"<html>", ID).is_err());
        assert!(parse_reply(br#"[{"videoID":"kJQP7kiw5Fk","segments":[{"segment":["a",2],"category":"music_offtopic"}]}]"#, ID).is_err());
        // Segments that are not usable are left out.
        let reply = br#"[{"videoID":"kJQP7kiw5Fk","segments":[
            {"segment":[10,20],"category":"sponsor","actionType":"skip","votes":5},
            {"segment":[10,20],"category":"music_offtopic","actionType":"mute","votes":5},
            {"segment":[10,20],"category":"music_offtopic","actionType":"skip","votes":-1},
            {"segment":[10,20],"category":"music_offtopic","actionType":"skip","votes":3,"hidden":1},
            {"segment":[10,20],"category":"music_offtopic","actionType":"skip","votes":3,"shadowHidden":true},
            {"segment":[20,10],"category":"music_offtopic","actionType":"skip","votes":3},
            {"segment":[-5,10],"category":"music_offtopic","actionType":"skip","votes":3},
            {"segment":[10,10.5],"category":"music_offtopic","actionType":"skip","votes":3},
            {"segment":[1,2,3],"category":"music_offtopic","actionType":"skip","votes":3},
            {"segment":[10,1e300],"category":"music_offtopic","actionType":"skip","votes":3},
            {"segment":[30,40],"category":"music_offtopic","votes":0}
        ]}]"#;
        assert_eq!(parse_reply(reply, ID).unwrap(), vec![seg(30.0, 40.0, 0.0)]);
    }

    #[test]
    fn segments_fit_the_song() {
        // Overlapping and touching segments are one.
        let s = [seg(0.0, 10.0, 200.0), seg(5.0, 12.0, 200.0), seg(12.3, 15.0, 200.0), seg(100.0, 110.0, 200.0)];
        assert_eq!(fit(&s, Some(200.0)), vec![[0.0, 15.0], [100.0, 110.0]]);
        // Made on a video of another length: another cut of it.
        assert!(fit(&[seg(0.0, 10.0, 260.0)], Some(200.0)).is_empty());
        // Past the song's end: left out; a little past it: up to the end.
        assert!(fit(&[seg(210.0, 220.0, 0.0)], Some(200.0)).is_empty());
        assert!(fit(&[seg(150.0, 230.0, 0.0)], Some(200.0)).is_empty());
        assert_eq!(fit(&[seg(190.0, 201.0, 0.0)], Some(200.0)), vec![[190.0, 200.0]]);
        // Most of the song "not music": not believed.
        assert!(fit(&[seg(0.0, 80.0, 200.0), seg(100.0, 130.0, 200.0)], Some(200.0)).is_empty());
        // No length known: only merged.
        assert_eq!(fit(&[seg(5.0, 8.0, 0.0), seg(1.0, 6.0, 0.0)], None), vec![[1.0, 8.0]]);
    }
}
