//! Service announcements from Beatra (an outage, an important notice).
//!
//! Written in the admin panel on beatra.app and fetched here with nothing but
//! the app version, OS family and language. Everything that comes back is
//! checked again before the UI sees it: plain text within length limits, a link
//! only to Beatra's own site or this project on GitHub. A new announcement
//! marked for it is also shown as a system notification, once.

use std::collections::VecDeque;
use std::path::PathBuf;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_notification::NotificationExt;

use crate::auth::base_url;
use crate::error::{AppError, AppResult};
use crate::AppState;

const MAX_ITEMS: usize = 5;
const SEEN_LIMIT: usize = 200;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Announcement {
    pub id: String,
    pub level: String,
    pub title: String,
    pub body: String,
    pub link: Option<String>,
    pub created_at: Option<String>,
}

#[derive(Deserialize)]
struct Raw {
    id: Option<String>,
    level: Option<String>,
    title: Option<String>,
    body: Option<String>,
    link: Option<String>,
    notify: Option<bool>,
    #[serde(rename = "createdAt")]
    created_at: Option<String>,
}

#[derive(Deserialize)]
struct Reply {
    #[serde(default)]
    announcements: Vec<Raw>,
}

/// Plain text: no control characters, no direction overrides, at most `max` characters.
fn clean_text(text: &str, max: usize) -> String {
    let filtered: String = text
        .chars()
        .filter(|c| !matches!(c, '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}' | '\u{200E}' | '\u{200F}'))
        .map(|c| if c == '\n' || !c.is_control() { c } else { ' ' })
        .collect();
    let trimmed = filtered.trim();
    trimmed.chars().take(max).collect()
}

/// Only https links to beatra.app or this project's GitHub pages.
fn clean_link(link: &str) -> Option<String> {
    let url = url::Url::parse(link).ok()?;
    if url.scheme() != "https" || !url.username().is_empty() || url.password().is_some() || url.port().is_some() {
        return None;
    }
    let ok = match url.host_str()? {
        "beatra.app" | "www.beatra.app" => true,
        "github.com" => url.path() == "/umutxyp/beatra-player" || url.path().starts_with("/umutxyp/beatra-player/"),
        _ => false,
    };
    ok.then(|| url.to_string())
}

fn clean(raw: Raw) -> Option<(Announcement, bool)> {
    let id = raw.id.filter(|id| !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'))?;
    let level = match raw.level.as_deref() {
        Some(l @ ("info" | "warning" | "critical")) => l.to_string(),
        _ => "info".into(),
    };
    let title = clean_text(raw.title.as_deref().unwrap_or(""), 120);
    let body = clean_text(raw.body.as_deref().unwrap_or(""), 1000);
    if title.is_empty() && body.is_empty() {
        return None;
    }
    let link = raw.link.as_deref().and_then(clean_link);
    let created_at = raw.created_at.filter(|d| d.len() <= 40);
    Some((Announcement { id, level, title, body, link, created_at }, raw.notify.unwrap_or(false)))
}

fn seen_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("announcements-seen.json"))
}

fn load_seen(app: &AppHandle) -> VecDeque<String> {
    seen_path(app)
        .and_then(|p| std::fs::read(p).ok())
        .and_then(|b| serde_json::from_slice::<VecDeque<String>>(&b).ok())
        .unwrap_or_default()
}

fn save_seen(app: &AppHandle, seen: &VecDeque<String>) {
    if let Some(path) = seen_path(app) {
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        if let Ok(bytes) = serde_json::to_vec(seen) {
            let _ = std::fs::write(path, bytes);
        }
    }
}

const LANGUAGES: [&str; 30] = [
    "en", "tr", "de", "fr", "es", "it", "pt", "ru", "uk", "pl", "nl", "sv", "no", "da", "fi", "ro", "ja", "ko", "zh-CN", "zh-TW", "id",
    "ms", "fil", "vi", "th", "hi", "bn", "ur", "ar", "fa",
];

/// Fetch the announcements that apply to this copy, in `lang` (the UI's language).
#[tauri::command]
pub async fn announcements_fetch(app: AppHandle, state: State<'_, AppState>, lang: String) -> AppResult<Vec<Announcement>> {
    let lang = if LANGUAGES.contains(&lang.as_str()) { lang } else { "en".into() };
    let platform = match std::env::consts::OS {
        "macos" => "macos",
        "windows" => "windows",
        _ => "linux",
    };
    let res = state
        .http
        .get(format!("{}/api/desktop/v1/announcements", base_url()))
        .query(&[("version", env!("CARGO_PKG_VERSION")), ("platform", platform), ("lang", lang.as_str())])
        .timeout(Duration::from_secs(15))
        .send()
        .await?;
    if !res.status().is_success() {
        return Err(AppError::Unavailable);
    }
    // A reply larger than this is not an announcement list.
    let bytes = res.bytes().await?;
    if bytes.len() > 256 * 1024 {
        return Err(AppError::Unavailable);
    }
    let reply: Reply = serde_json::from_slice(&bytes).map_err(|_| AppError::Unavailable)?;
    let items: Vec<(Announcement, bool)> = reply.announcements.into_iter().filter_map(clean).take(MAX_ITEMS).collect();

    // System notification for new ones that ask for it, once each.
    let mut seen = load_seen(&app);
    let mut changed = false;
    for (item, notify) in &items {
        if seen.contains(&item.id) {
            continue;
        }
        seen.push_back(item.id.clone());
        changed = true;
        if *notify {
            let title = if item.title.is_empty() { "Beatra".to_string() } else { item.title.clone() };
            let body: String = item.body.chars().take(240).collect();
            let _ = app.notification().builder().title(title).body(body).show();
        }
    }
    if changed {
        while seen.len() > SEEN_LIMIT {
            seen.pop_front();
        }
        save_seen(&app, &seen);
    }
    Ok(items.into_iter().map(|(a, _)| a).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn links() {
        assert!(clean_link("https://beatra.app/status").is_some());
        assert!(clean_link("https://www.beatra.app/").is_some());
        assert!(clean_link("https://github.com/umutxyp/beatra-player/releases").is_some());
        assert!(clean_link("https://github.com/umutxyp/beatra-player").is_some());
        assert!(clean_link("https://github.com/umutxyp/beatra-player-evil").is_none());
        assert!(clean_link("https://github.com/someone/else").is_none());
        assert!(clean_link("http://beatra.app/").is_none());
        assert!(clean_link("https://beatra.app.evil.example/").is_none());
        assert!(clean_link("https://user@beatra.app/").is_none());
        assert!(clean_link("https://beatra.app:8443/").is_none());
        assert!(clean_link("javascript:alert(1)").is_none());
    }

    #[test]
    fn text() {
        assert_eq!(clean_text("  Hello\u{202E}dlrow \u{0007}x ", 100), "Hellodlrow  x");
        assert_eq!(clean_text("line1\nline2", 100), "line1\nline2");
        assert_eq!(clean_text("abcdef", 3), "abc");
    }

    #[test]
    fn items() {
        let raw = |id: &str, level: &str| Raw {
            id: Some(id.into()),
            level: Some(level.into()),
            title: Some("T".into()),
            body: Some("B".into()),
            link: Some("https://evil.example".into()),
            notify: Some(true),
            created_at: None,
        };
        let (a, notify) = clean(raw("abc123", "critical")).unwrap();
        assert_eq!(a.level, "critical");
        assert!(a.link.is_none());
        assert!(notify);
        assert_eq!(clean(raw("x", "weird")).unwrap().0.level, "info");
        assert!(clean(raw("bad id!", "info")).is_none());
    }
}
