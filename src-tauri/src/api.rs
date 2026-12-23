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
    // Last.fm through the server: status, connect, now-playing, scrobble (lastfm.rs)
    "/api/desktop/v1/lastfm",
    // what plays now, for the live card on the web profile (lib/integrations.ts)
    "/api/desktop/v1/now-playing",
    // "Your recap" (live numbers), the stored Summaries (list, create, privacy, delete)
    "/api/desktop/v1/summary",
    // "Invite friends": the listener's link and counts
    "/api/desktop/v1/referral",
    // Settings → Premium subscription: GET the plan, POST an action (EXACT_ONLY below)
    "/api/desktop/v1/membership",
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

/// Entries that match only themselves (no deeper path), with the only methods
/// they take: a billing action must never ride on a path or method nobody wrote.
const EXACT_ONLY: &[(&str, &[&str])] = &[("/api/desktop/v1/membership", &["GET", "POST"])];

const MAX_BODY_BYTES: usize = 256 * 1024;

/// How long one request may take.
const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);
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
    ALLOWED_PATHS.iter().any(|p| {
        path == *p
            || (path.starts_with(p) && path.as_bytes().get(p.len()) == Some(&b'/') && !EXACT_ONLY.iter().any(|(e, _)| e == p))
    })
}

/// The method is one the path takes (every method, except for the EXACT_ONLY entries).
fn method_allowed(path: &str, method: &Method) -> bool {
    match EXACT_ONLY.iter().find(|(p, _)| *p == path) {
        Some((_, methods)) => methods.contains(&method.as_str()),
        None => true,
    }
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
    if !path_allowed(path) || !method_allowed(path, &method) {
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
        let mut req = state.http.request(method.clone(), &url).timeout(REQUEST_TIMEOUT);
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

        let bytes = crate::body::read_limited(res, MAX_RESPONSE_BYTES).await?;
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
    use super::{method_allowed, path_allowed};
    use reqwest::Method;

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
        // "Play on Discord" and "Listen along" are gone, and their routes with them.
        assert!(!path_allowed("/api/desktop/v1/discord/handoff"));
        assert!(!path_allowed("/api/desktop/v1/discord/session"));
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
        assert!(path_allowed("/api/desktop/v1/membership"));
        assert!(!path_allowed("/api/desktop/v1/membership/x"));
        assert!(!path_allowed("/api/desktop/v1/membershipX"));
        assert!(!path_allowed("/api/membership/details"));
        assert!(!path_allowed("/api/premium/cancel"));
    }

    #[test]
    fn methods() {
        assert!(method_allowed("/api/desktop/v1/membership", &Method::GET));
        assert!(method_allowed("/api/desktop/v1/membership", &Method::POST));
        assert!(!method_allowed("/api/desktop/v1/membership", &Method::DELETE));
        assert!(!method_allowed("/api/desktop/v1/membership", &Method::PUT));
        assert!(!method_allowed("/api/desktop/v1/membership", &Method::PATCH));
        assert!(method_allowed("/api/playlists/abc", &Method::DELETE));
    }
}
