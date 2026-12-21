//! The last resort for playback: YouTube's own embedded player.
//!
//! Songs are normally fetched by the app and played through its own audio
//! engine (media.rs). When that fails — this network is being refused, say —
//! the player plays the song in YouTube's embedded player instead, through
//! YouTube's official IFrame Player API, in a hidden window of its own (see
//! fallback_page.js and ytpage.rs), so the listener never sits in silence. The
//! next song tries the normal way again.
//!
//! YouTube plays an embed only on a real web page (not on youtube.com itself,
//! nor in an app's own origin), so the window shows a plain static page of
//! beatra.app, like Beatra's web player. That page is a few hundred bytes,
//! cached by the CDN, and loaded only when the last resort is needed.
//!
//! Only the main window may drive it, and only with the commands below; every
//! value is checked here and again in the page.

use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use crate::error::AppError;
use crate::extractor::is_video_id;
use crate::ytpage::YtPage;
use crate::AppState;

const HOST_PAGE: &str = "https://beatra.app/robots.txt";
const HOST_PATH: &str = "/robots.txt";
/// The window (a whole web view with YouTube's player in it, which keeps
/// running timers even with nothing to play) is closed when the player has
/// not needed it for this long; the next last resort opens it again.
const CLOSE_UNUSED_AFTER: Duration = Duration::from_secs(120);
/// Bumped by each load and stop: a close planned at a stop is called off by
/// whatever came after it.
static USE: AtomicU64 = AtomicU64::new(0);

const PAGE: YtPage = YtPage {
    label: "fallback",
    url: HOST_PAGE,
    script: include_str!("fallback_page.js"),
    global: "__beatraFallback",
    allow: allowed,
};

/// The host page, YouTube's embed, and the Google hosts the embed itself may frame.
fn allowed(url: &url::Url) -> bool {
    if matches!(url.as_str(), "about:blank" | "about:srcdoc") {
        return true;
    }
    if url.scheme() != "https" || !url.username().is_empty() || url.password().is_some() || url.port().is_some() {
        return false;
    }
    let Some(host) = url.host_str() else { return false };
    if host == "beatra.app" {
        return url.path() == HOST_PATH;
    }
    if host == "www.youtube.com" {
        return url.path().starts_with("/embed/");
    }
    const FRAMED: [&str; 7] = ["youtube.com", "youtube-nocookie.com", "google.com", "googleapis.com", "doubleclick.net", "googlesyndication.com", "gstatic.com"];
    FRAMED.iter().any(|d| host == *d || host.ends_with(&format!(".{d}")))
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum FallbackCommand {
    Load {
        id: String,
        #[serde(default)]
        start: f64,
        #[serde(default = "yes")]
        autoplay: bool,
    },
    Play,
    Pause,
    Seek { sec: f64 },
    Volume { value: f64 },
    Stop,
    State,
}

fn yes() -> bool {
    true
}

#[derive(Debug, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FallbackState {
    /// idle, loading, playing, paused, buffering, ended or error.
    pub state: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(default)]
    pub position: f64,
    #[serde(default)]
    pub duration: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

fn check(command: &FallbackCommand) -> bool {
    let finite = |x: f64, max: f64| x.is_finite() && (0.0..=max).contains(&x);
    match command {
        FallbackCommand::Load { id, start, .. } => is_video_id(id) && finite(*start, 86_400.0),
        FallbackCommand::Seek { sec } => finite(*sec, 86_400.0),
        FallbackCommand::Volume { value } => finite(*value, 1.0),
        _ => true,
    }
}

const STATES: [&str; 7] = ["idle", "loading", "playing", "paused", "buffering", "ended", "error"];

#[tauri::command]
pub async fn fallback_command(window: tauri::Window, app: AppHandle, _state: State<'_, AppState>, command: FallbackCommand) -> Result<FallbackState, AppError> {
    if window.label() != "main" {
        return Err(AppError::Forbidden);
    }
    if !check(&command) {
        return Err(AppError::InvalidInput);
    }
    // Only loading a song opens the window; the other commands go to one that is open.
    let page = match &command {
        FallbackCommand::Load { id, start, .. } => {
            USE.fetch_add(1, Ordering::AcqRel);
            log::info!("fallback load {id} at {start:.1} s");
            match PAGE.ready(&app).await {
                Ok(page) => Some(page),
                Err(e) => {
                    log::warn!("fallback {id}: window not ready: {e}");
                    return Err(e);
                }
            }
        }
        _ => PAGE.existing(&app).await,
    };
    let Some(page) = page else {
        return Ok(FallbackState { state: "idle".into(), ..Default::default() });
    };
    if matches!(command, FallbackCommand::Stop) {
        close_when_unused(&app);
    }
    let json = serde_json::to_string(&serde_json::to_string(&command).map_err(|_| AppError::Internal)?).map_err(|_| AppError::Internal)?;
    let Some(answer) = YtPage::eval(&page, format!("window.__beatraFallback ? window.__beatraFallback.command({json}) : ''")).await else {
        log::warn!("fallback: the page did not answer (unavailable)");
        return Err(AppError::Unavailable);
    };
    let mut state: FallbackState = serde_json::from_str(&answer).map_err(|_| {
        log::warn!("fallback: unreadable answer (unavailable)");
        AppError::Unavailable
    })?;
    // Only known values go back to the app.
    if !STATES.contains(&state.state.as_str()) {
        state.state = "loading".into();
    }
    state.id = state.id.filter(|id| is_video_id(id));
    state.error = state.error.map(|e| e.chars().take(100).collect());
    note_error(&state);
    // A day at most: these come from YouTube's page.
    let clean = |x: f64| if x.is_finite() { x.clamp(0.0, 86_400.0) } else { 0.0 };
    state.position = clean(state.position);
    state.duration = clean(state.duration);
    Ok(state)
}

/// The player stopped using the embed: the window goes once it has stayed
/// unused for CLOSE_UNUSED_AFTER (a load meanwhile keeps it).
fn close_when_unused(app: &AppHandle) {
    let at = USE.fetch_add(1, Ordering::AcqRel) + 1;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(CLOSE_UNUSED_AFTER).await;
        if USE.load(Ordering::Acquire) != at {
            return;
        }
        if let Some(window) = app.get_webview_window(PAGE.label) {
            log::info!("fallback: unused for {} s, its window is closed", CLOSE_UNUSED_AFTER.as_secs());
            let _ = window.destroy();
        }
    });
}

/// Notes an error the embed reports, once (the player asks for the state many
/// times a second).
fn note_error(state: &FallbackState) {
    static LAST: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);
    let now = (state.state == "error").then(|| format!("{} {}", state.id.as_deref().unwrap_or("-"), state.error.as_deref().unwrap_or("")));
    let Ok(mut last) = LAST.lock() else { return };
    if *last != now {
        if let Some(text) = &now {
            log::warn!("fallback error: {text}");
        }
        *last = now;
    }
}

/// Development aid (BEATRA_SELFTEST=fallback:<id>): plays a song in the embed
/// at volume 0 for a few seconds and prints what it reports.
#[cfg(debug_assertions)]
pub async fn selftest(app: &AppHandle, id: &str) {
    let started = std::time::Instant::now();
    let page = match PAGE.ready(app).await {
        Ok(p) => p,
        Err(e) => return eprintln!("[selftest] fallback window failed: {e:?}"),
    };
    let send = |cmd: serde_json::Value| {
        let page = page.clone();
        async move {
            let json = serde_json::to_string(&cmd.to_string()).unwrap_or_default();
            YtPage::eval(&page, format!("window.__beatraFallback.command({json})")).await.unwrap_or_default()
        }
    };
    send(serde_json::json!({ "kind": "volume", "value": 0.0 })).await;
    eprintln!("[selftest] fallback load: {}", send(serde_json::json!({ "kind": "load", "id": id, "start": 30.0, "autoplay": true })).await);
    for _ in 0..14 {
        tokio::time::sleep(std::time::Duration::from_secs(1)).await;
        eprintln!("[selftest] fallback {:>5.1?}: {}", started.elapsed(), send(serde_json::json!({ "kind": "state" })).await);
    }
    send(serde_json::json!({ "kind": "stop" })).await;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn navigation() {
        let ok = |s: &str| allowed(&url::Url::parse(s).unwrap());
        assert!(ok(HOST_PAGE));
        assert!(!ok("https://beatra.app/"));
        assert!(!ok("https://beatra.app/api/desktop/v1/plan"));
        assert!(ok("https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1"));
        assert!(ok("https://imasdk.googleapis.com/js/core/bridge.html"));
        assert!(ok("about:blank"));
        assert!(!ok("https://www.youtube.com/watch?v=dQw4w9WgXcQ"));
        assert!(!ok("http://www.youtube.com/embed/x"));
        assert!(!ok("https://evil.example/"));
        assert!(!ok("https://notgoogle.com/"));
        assert!(!ok("https://google.com.evil.example/"));
    }

    #[test]
    fn commands_checked() {
        let load = |id: &str, start: f64| check(&FallbackCommand::Load { id: id.into(), start, autoplay: true });
        assert!(load("dQw4w9WgXcQ", 0.0));
        assert!(load("dQw4w9WgXcQ", 120.5));
        assert!(!load("bad", 0.0));
        assert!(!load("dQw4w9WgXcQ", -1.0));
        assert!(!load("dQw4w9WgXcQ", f64::NAN));
        assert!(!check(&FallbackCommand::Volume { value: 2.0 }));
        assert!(check(&FallbackCommand::Volume { value: 0.5 }));
        assert!(!check(&FallbackCommand::Seek { sec: f64::INFINITY }));
    }
}
