//! Anonymous install and "running" count.
//!
//! On first start the app makes a random id (16 random bytes, nothing about the
//! person or the machine) and keeps it in its data folder, so a reinstall on
//! the same machine is not counted twice. While the app runs it tells
//! beatra.app once a minute that this id is running, with the app version and
//! the OS family. That is all: no account, no song, no address is sent here.
//! The server keeps only a hash of the id (website lib/desktop-presence.ts).

use std::path::PathBuf;
use std::time::Duration;

use serde_json::json;
use tauri::{AppHandle, Manager};

use crate::auth::base_url;
use crate::AppState;

const INTERVAL: Duration = Duration::from_secs(60);

fn id_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|dir| dir.join("install-id"))
}

fn is_valid(id: &str) -> bool {
    id.len() == 32 && id.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// The id kept on disk, made on first use.
fn install_id(app: &AppHandle) -> Option<String> {
    let path = id_path(app)?;
    if let Ok(existing) = std::fs::read_to_string(&path) {
        let existing = existing.trim().to_string();
        if is_valid(&existing) {
            return Some(existing);
        }
    }
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).ok()?;
    let id: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    let _ = std::fs::create_dir_all(path.parent()?);
    std::fs::write(&path, &id).ok()?;
    Some(id)
}

fn platform() -> &'static str {
    match std::env::consts::OS {
        "macos" => "macos",
        "windows" => "windows",
        _ => "linux",
    }
}

/// Starts the once-a-minute ping. Failures are ignored: being offline must
/// never bother the person.
pub fn start(app: &AppHandle) {
    // Automated runs (the release smoke test on GitHub's machines, a fresh
    // machine every time) are not installs: they would each count as a new one.
    if std::env::var_os("GITHUB_ACTIONS").is_some() || std::env::var_os("BEATRA_NO_PRESENCE").is_some() {
        log::info!("presence: not counted (automated run)");
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let Some(id) = install_id(&app) else { return };
        let body = json!({ "installId": id, "version": env!("CARGO_PKG_VERSION"), "platform": platform() });
        let url = format!("{}/api/desktop/v1/presence", base_url());
        loop {
            let http = app.state::<AppState>().http.clone();
            let _ = http.post(&url).timeout(Duration::from_secs(15)).json(&body).send().await;
            tokio::time::sleep(INTERVAL).await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::is_valid;

    #[test]
    fn install_ids() {
        assert!(is_valid("0123456789abcdef0123456789abcdef"));
        assert!(!is_valid("0123456789ABCDEF0123456789ABCDEF"));
        assert!(!is_valid("short"));
        assert!(!is_valid("0123456789abcdef0123456789abcdeg"));
    }
}
