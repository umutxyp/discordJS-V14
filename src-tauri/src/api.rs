//! The one door from the UI to the Beatra server.
//!
//! The web view cannot make network requests of its own (its CSP allows only
//! the IPC channel). It asks this command, which adds the account token and
//! talks to beatra.app — and only to the paths listed below, so even a bug in
//! the UI cannot turn the app into a proxy for anything else.

use std::collections::HashMap;
use std::time::Duration;

use reqwest::Method;
use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, State};

use crate::auth::base_url;
use crate::error::{AppError, AppResult};
use crate::AppState;

/// Paths the app may call. A path matches when it equals an entry or continues it with `/`.
const ALLOWED_PATHS: &[&str] = &[
    "/api/desktop/v1/me",
    "/api/desktop/v1/home",
    "/api/desktop/v1/radio",
    "/api/desktop/v1/features",
    "/api/desktop/v1/plan",
    "/api/desktop/v1/search",
    "/api/desktop/v1/search/click",
    "/api/desktop/v1/search/suggest",
    "/api/desktop/v1/artist",
    // followed artists and their new releases (an artist's own follow is under /artist)
    "/api/desktop/v1/follows",
    "/api/desktop/v1/releases",
    // one song by its catalogue id, for a beatra://song link (deeplink.rs)
    "/api/desktop/v1/song",
    "/api/desktop/v1/mixes",
    "/api/desktop/v1/account/privacy",
    "/api/desktop/v1/account/export",
    "/api/desktop/v1/account/delete",
    "/api/desktop/v1/user",
    "/api/desktop/v1/ad/next",
    "/api/desktop/v1/ad/complete",
    // "Play on Discord" and "Listen along" (the Beatra bot in the listener's voice channel)
    "/api/desktop/v1/discord/handoff",
    "/api/desktop/v1/discord/session",
    // Last.fm through the server: status, connect, now-playing, scrobble (lastfm.rs)
    "/api/desktop/v1/lastfm",
    // "Your recap" (live numbers), the stored Summaries (list, create, privacy, delete)
    "/api/desktop/v1/summary",
    // "Invite friends": the listener's link and counts
    "/api/desktop/v1/referral",
    "/api/web-player/search",
    "/api/web-player/resolve",
    "/api/web-player/lyrics",
    "/api/web-player/track-played",
    "/api/web-player/feedback",
    "/api/library/liked",
    "/api/playlists",
    "/api/music/songs/search",
    "/api/music/songs/locale-top",
    "/api/search/suggest",
];

const MAX_BODY_BYTES: usize = 256 * 1024;

/// How long one request may take. A handoff to the Discord bot can wait on a
/// voice join and the first song's download (the server allows it 50 s), so
/// it gets longer than the rest.
fn request_timeout(path: &str) -> Duration {
    if path == "/api/desktop/v1/discord/handoff" {
        Duration::from_secs(60)
    } else {
        Duration::from_secs(30)
    }
}
const MAX_RESPONSE_BYTES: usize = 8 * 1024 * 1024;

#[derive(Serialize)]
pub struct ApiResponse {
    pub status: u16,
    pub data: Value,
}

fn path_allowed(path: &str) -> bool {
    if path.len() > 200 || path.contains("..") || path.contains("//") {
        return false;
    }
    if !path.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '/' | '-' | '_')) {
        return false;
    }
    ALLOWED_PATHS
        .iter()
        .any(|p| path == *p || (path.starts_with(p) && path.as_bytes().get(p.len()) == Some(&b'/')))
}

/// The allow-list entry a path falls under, for the diagnostic log: the rest
/// of a path can name a person or a playlist.
fn logged_path(path: &str) -> String {
    match ALLOWED_PATHS.iter().filter(|p| path.starts_with(**p)).max_by_key(|p| p.len()) {
        Some(p) if p.len() == path.len() => path.to_string(),
        Some(p) => format!("{p}/…"),
        None => "?".into(),
    }
}

pub async fn request(
    app: &AppHandle,
    state: &AppState,
    method: Method,
    path: &str,
    query: Option<&HashMap<String, String>>,
    body: Option<&Value>,
) -> AppResult<ApiResponse> {
    if !path_allowed(path) {
        return Err(AppError::Forbidden);
    }
    let url = format!("{}{}", base_url(), path);

    let mut retried = false;
    loop {
        let token = match state.auth.access_token(app, &state.http, retried).await {
            Ok(t) => Some(t),
            Err(AppError::NotSignedIn) => None,
            Err(e) => return Err(e),
        };
        let mut req = state.http.request(method.clone(), &url).timeout(request_timeout(path));
        if let Some(q) = query {
            req = req.query(q);
        }
        if let Some(b) = body {
            req = req.json(b);
        }
        if let Some(t) = &token {
            req = req.bearer_auth(t);
        }
        let res = req.send().await?;
        let status = res.status().as_u16();

        if !(200..300).contains(&status) {
            log::warn!("api {method} {}: HTTP {status}", logged_path(path));
        }
        // A 401 on a token we believed valid: refresh once and try again.
        if status == 401 && token.is_some() && !retried {
            retried = true;
            continue;
        }

        if let Some(len) = res.content_length() {
            if len as usize > MAX_RESPONSE_BYTES {
                return Err(AppError::Unavailable);
            }
        }
        let bytes = res.bytes().await?;
        if bytes.len() > MAX_RESPONSE_BYTES {
            return Err(AppError::Unavailable);
        }
        let data = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
        return Ok(ApiResponse { status, data });
    }
}

#[tauri::command]
pub async fn api_request(
    app: AppHandle,
    state: State<'_, AppState>,
    method: String,
    path: String,
    query: Option<HashMap<String, String>>,
    body: Option<Value>,
) -> AppResult<ApiResponse> {
    let method = match method.as_str() {
        "GET" => Method::GET,
        "POST" => Method::POST,
        "PUT" => Method::PUT,
        "PATCH" => Method::PATCH,
        "DELETE" => Method::DELETE,
        _ => return Err(AppError::InvalidInput),
    };
    if let Some(q) = &query {
        if q.len() > 20 || q.iter().any(|(k, v)| k.len() > 64 || v.len() > 500) {
            return Err(AppError::InvalidInput);
        }
    }
    if let Some(b) = &body {
        if serde_json::to_vec(b).map(|v| v.len()).unwrap_or(usize::MAX) > MAX_BODY_BYTES {
            return Err(AppError::InvalidInput);
        }
    }
    request(&app, &state, method, &path, query.as_ref(), body.as_ref()).await
}

#[cfg(test)]
mod tests {
    use super::{path_allowed, request_timeout};
    use std::time::Duration;

    #[test]
    fn handoff_waits_longer() {
        assert_eq!(request_timeout("/api/desktop/v1/discord/handoff"), Duration::from_secs(60));
        assert_eq!(request_timeout("/api/desktop/v1/discord/session"), Duration::from_secs(30));
        assert_eq!(request_timeout("/api/desktop/v1/home"), Duration::from_secs(30));
    }

    #[test]
    fn allow_list() {
        assert!(path_allowed("/api/desktop/v1/home"));
        assert!(path_allowed("/api/playlists"));
        assert!(path_allowed("/api/playlists/abc-123/tracks"));
        assert!(!path_allowed("/api/playlistsX"));
        assert!(!path_allowed("/api/desktop/v1/auth/token"));
        assert!(!path_allowed("/api/admin"));
        assert!(path_allowed("/api/desktop/v1/ad/next"));
        assert!(path_allowed("/api/desktop/v1/search/click"));
        assert!(path_allowed("/api/desktop/v1/discord/handoff"));
        assert!(path_allowed("/api/desktop/v1/discord/session"));
        assert!(!path_allowed("/api/desktop/v1/discord"));
        assert!(!path_allowed("/api/desktop/v1/discord/handoffX"));
        assert!(path_allowed("/api/desktop/v1/lastfm"));
        assert!(path_allowed("/api/desktop/v1/lastfm/scrobble"));
        assert!(!path_allowed("/api/lastfm/callback"));
        assert!(path_allowed("/api/desktop/v1/artist/0123456789abcdef01234567/follow"));
        assert!(path_allowed("/api/desktop/v1/follows"));
        assert!(path_allowed("/api/desktop/v1/releases"));
        assert!(path_allowed("/api/desktop/v1/releases/302127/tracks"));
        assert!(!path_allowed("/api/desktop/v1/releasesX"));
        assert!(path_allowed("/api/desktop/v1/search/suggest"));
        assert!(!path_allowed("/api/desktop/v1/ad"));
        assert!(!path_allowed("/api/admin/desktop/settings"));
        assert!(!path_allowed("/api/playlists/../admin"));
        assert!(!path_allowed("/api/playlists//x"));
        assert!(!path_allowed("/api/playlists?x=1"));
        assert!(!path_allowed("https://evil.example/api/playlists"));
        assert!(!path_allowed("/api/playlists/%2e%2e"));
        assert!(path_allowed("/api/desktop/v1/summary"));
        assert!(path_allowed("/api/desktop/v1/summary/list"));
        assert!(path_allowed("/api/desktop/v1/summary/0b9a1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d"));
        assert!(path_allowed("/api/desktop/v1/referral"));
        assert!(!path_allowed("/api/desktop/v1/summaryX"));
        assert!(!path_allowed("/api/summary"));
    }
}
