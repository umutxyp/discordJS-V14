//! The extractor window's only network access: HTTPS requests to YouTube's API.
//! The main window uses it too, for "Import playlist" (src/lib/import/client.ts):
//! a playlist's pages and a search per song on YouTube Music, made from this
//! device rather than through Beatra's server. Same rules for both.
//!
//! youtubei.js needs `fetch`, but the hidden window must not reach anything
//! else. A general HTTP plugin would also take a proxy or follow a redirect
//! wherever it leads, so this small command does the requests itself:
//! https only, three YouTube hosts, redirects only between them, no cookies,
//! no Origin, size and time caps. Bodies travel as base64.

use std::time::Duration;

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use futures_util::StreamExt;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use reqwest::{redirect, Client, Method};
use serde::{Deserialize, Serialize};
use tauri::State;
use url::Url;

use crate::error::{AppError, AppResult};
use crate::AppState;

const HOSTS: [&str; 3] = ["www.youtube.com", "music.youtube.com", "youtubei.googleapis.com"];
const MAX_URL: usize = 8 * 1024;
const MAX_HEADERS: usize = 40;
const MAX_REQUEST_BODY: usize = 1024 * 1024;
/// YouTube's player script, the largest thing fetched, is about 3 MB.
const MAX_RESPONSE_BODY: usize = 16 * 1024 * 1024;

/// Headers the page may not set: the app decides who it is talking to and as whom.
const DROPPED: [&str; 16] = [
    "authorization",
    "connection",
    "content-length",
    "cookie",
    "expect",
    "host",
    "keep-alive",
    "origin",
    "proxy-authorization",
    "proxy-connection",
    "referer",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
    "accept-encoding",
];

#[derive(Debug, Deserialize)]
pub struct YtRequest {
    url: String,
    method: String,
    #[serde(default)]
    headers: Vec<(String, String)>,
    body: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct YtResponse {
    status: u16,
    url: String,
    headers: Vec<(String, String)>,
    body: String,
}

/// The windows that may call yt_fetch: the stream resolver, and the main
/// window for the playlist import. Never the mini player or YouTube's own pages.
fn may_fetch(label: &str) -> bool {
    matches!(label, "extractor" | "main")
}

pub fn allowed(url: &Url) -> bool {
    url.scheme() == "https"
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
        && url.host_str().is_some_and(|h| HOSTS.contains(&h))
}

pub fn client() -> reqwest::Result<Client> {
    Client::builder()
        .https_only(true)
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(30))
        .redirect(redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 5 {
                attempt.error("too many redirects")
            } else if allowed(attempt.url()) {
                attempt.follow()
            } else {
                attempt.stop()
            }
        }))
        .build()
}

fn method(name: &str) -> AppResult<Method> {
    match name.to_ascii_uppercase().as_str() {
        "GET" => Ok(Method::GET),
        "POST" => Ok(Method::POST),
        "HEAD" => Ok(Method::HEAD),
        _ => Err(AppError::InvalidInput),
    }
}

fn headers(list: &[(String, String)]) -> AppResult<HeaderMap> {
    if list.len() > MAX_HEADERS {
        return Err(AppError::InvalidInput);
    }
    let mut map = HeaderMap::new();
    for (name, value) in list {
        let lower = name.to_ascii_lowercase();
        if DROPPED.contains(&lower.as_str()) || lower.starts_with("proxy-") || lower.starts_with("sec-") {
            continue;
        }
        if name.len() > 64 || value.len() > 4096 {
            return Err(AppError::InvalidInput);
        }
        let name = HeaderName::from_bytes(lower.as_bytes()).map_err(|_| AppError::InvalidInput)?;
        let value = HeaderValue::from_str(value).map_err(|_| AppError::InvalidInput)?;
        map.insert(name, value);
    }
    Ok(map)
}

/// The extractor window's fetch (and the main window's, for the playlist import).
#[tauri::command]
pub async fn yt_fetch(window: tauri::Window, state: State<'_, AppState>, request: YtRequest) -> AppResult<YtResponse> {
    if !may_fetch(window.label()) {
        return Err(AppError::Forbidden);
    }
    if request.url.len() > MAX_URL {
        return Err(AppError::InvalidInput);
    }
    let url = Url::parse(&request.url).map_err(|_| AppError::InvalidInput)?;
    if !allowed(&url) {
        return Err(AppError::Forbidden);
    }
    let method = method(&request.method)?;
    let headers = headers(&request.headers)?;
    let body = match request.body {
        Some(text) if text.len() <= MAX_REQUEST_BODY * 4 / 3 + 4 => B64.decode(text).map_err(|_| AppError::InvalidInput)?,
        Some(_) => return Err(AppError::InvalidInput),
        None => Vec::new(),
    };
    if body.len() > MAX_REQUEST_BODY || (method != Method::POST && !body.is_empty()) {
        return Err(AppError::InvalidInput);
    }

    let mut builder = state.yt_http.request(method, url).headers(headers);
    if !body.is_empty() {
        builder = builder.body(body);
    }
    let res = builder.send().await?;
    let status = res.status().as_u16();
    let final_url = res.url().to_string();
    if res.content_length().unwrap_or(0) > MAX_RESPONSE_BODY as u64 {
        return Err(AppError::Unavailable);
    }
    let headers = res
        .headers()
        .iter()
        .filter(|(name, _)| name.as_str() != "set-cookie")
        .filter_map(|(name, value)| Some((name.as_str().to_owned(), value.to_str().ok()?.to_owned())))
        .collect();
    let mut bytes = Vec::new();
    let mut stream = res.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk?;
        if bytes.len() + chunk.len() > MAX_RESPONSE_BODY {
            return Err(AppError::Unavailable);
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(YtResponse { status, url: final_url, headers, body: B64.encode(bytes) })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_youtube_api_hosts() {
        let ok = |u: &str| allowed(&Url::parse(u).unwrap());
        assert!(ok("https://www.youtube.com/youtubei/v1/player"));
        assert!(ok("https://music.youtube.com/youtubei/v1/player"));
        assert!(ok("https://youtubei.googleapis.com/youtubei/v1/next"));
        assert!(!ok("http://www.youtube.com/"));
        assert!(!ok("https://www.youtube.com:8443/"));
        assert!(!ok("https://user@www.youtube.com/"));
        assert!(!ok("https://youtube.com.evil.example/"));
        assert!(!ok("https://127.0.0.1/"));
        assert!(!ok("https://m.youtube.com/"));
    }

    #[test]
    fn only_the_resolver_and_main_windows() {
        assert!(may_fetch("extractor"));
        assert!(may_fetch("main"));
        assert!(!may_fetch("mini"));
        assert!(!may_fetch("attest"));
        assert!(!may_fetch(""));
    }

    #[test]
    fn headers_are_filtered() {
        let list = vec![
            ("Origin".to_string(), "".to_string()),
            ("Cookie".to_string(), "a=b".to_string()),
            ("Proxy-Authorization".to_string(), "x".to_string()),
            ("X-Goog-Visitor-Id".to_string(), "abc".to_string()),
            ("Content-Type".to_string(), "application/json".to_string()),
        ];
        let map = headers(&list).unwrap();
        assert_eq!(map.len(), 2);
        assert!(map.contains_key("x-goog-visitor-id"));
        assert!(headers(&[("Bad Name".into(), "x".into())]).is_err());
        assert!(headers(&[("X-A".into(), "line\nbreak".into())]).is_err());
        assert!(method("DELETE").is_err());
        assert!(method("post").is_ok());
    }
}
