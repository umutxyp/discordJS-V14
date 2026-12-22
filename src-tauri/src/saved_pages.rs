//! The library pages as last seen (Home, Liked songs, the playlists and their
//! songs, mixes, followed artists, releases), kept on disk so Beatra shows
//! them offline, even after a restart.
//!
//! The page's own cache (src/lib/cache.ts) keeps small answers in the web
//! view's storage, which holds a few MB at most: a long Liked list does not
//! fit there. Those pages are also written here, one file per page, named by
//! a hash of the cache key (the key itself can hold a name). Each file says
//! whose it is: only the account signed in reads it back, signing out empties
//! the folder, and at most `BUDGET` is kept (the pages seen longest ago go
//! first). A file that cannot be read is no page, never a crash.

use std::path::{Path, PathBuf};
use std::time::SystemTime;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager, State};

use crate::error::{AppError, AppResult};
use crate::AppState;

const DIR: &str = "saved-pages";
/// All the pages together at most; past this the oldest go.
const BUDGET: u64 = 64 * 1024 * 1024;
/// One page at most (an answer from Beatra is at most 8 MB, api.rs).
const MAX_PAGE: usize = 16 * 1024 * 1024;
const MAX_KEY: usize = 300;
/// A temporary file older than this was left by a crash, not by a save still running.
const STALE_TMP: std::time::Duration = std::time::Duration::from_secs(10 * 60);

#[derive(Serialize, Deserialize)]
struct Saved {
    /// The cache key, checked on reading (the file name is only its hash).
    key: String,
    owner: String,
    /// The page's cache entry, as the page wrote it (JSON text).
    entry: String,
}

fn dir(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join(DIR))
}

fn file_name(key: &str) -> String {
    let hash = Sha256::digest(key.as_bytes());
    format!("{}.json", hash.iter().take(16).map(|b| format!("{b:02x}")).collect::<String>())
}

fn key_ok(key: &str) -> bool {
    !key.is_empty() && key.len() <= MAX_KEY && !key.chars().any(char::is_control)
}

fn read(dir: &Path, key: &str, owner: &str) -> Option<String> {
    let bytes = std::fs::read(dir.join(file_name(key))).ok()?;
    let saved: Saved = serde_json::from_slice(&bytes).ok()?;
    (saved.key == key && saved.owner == owner).then_some(saved.entry)
}

fn write(dir: &Path, key: &str, owner: &str, entry: String) -> std::io::Result<()> {
    let bytes = serde_json::to_vec(&Saved { key: key.to_string(), owner: owner.to_string(), entry }).map_err(std::io::Error::other)?;
    crate::retry_queue::write_file(dir, &file_name(key), &bytes)?;
    trim(dir, BUDGET);
    Ok(())
}

/// Drops the pages written longest ago until the folder fits `budget`.
fn trim(dir: &Path, budget: u64) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    let mut files: Vec<(SystemTime, u64, PathBuf)> = entries
        .flatten()
        .filter_map(|e| {
            let meta = e.metadata().ok()?;
            if !meta.is_file() {
                return None;
            }
            let modified = meta.modified().unwrap_or(SystemTime::UNIX_EPOCH);
            // Another save's temporary file (retry_queue::write_atomic) is
            // never a page to drop: removing it would fail that save. One left
            // over by a crash (older than any save takes) is removed.
            if e.file_name().to_string_lossy().ends_with(crate::retry_queue::TMP_SUFFIX) {
                if modified.elapsed().is_ok_and(|age| age > STALE_TMP) {
                    let _ = std::fs::remove_file(e.path());
                }
                return None;
            }
            Some((modified, meta.len(), e.path()))
        })
        .collect();
    let mut total: u64 = files.iter().map(|f| f.1).sum();
    if total <= budget {
        return;
    }
    files.sort_by_key(|f| f.0);
    for (_, len, path) in files {
        if total <= budget {
            break;
        }
        if std::fs::remove_file(&path).is_ok() {
            total = total.saturating_sub(len);
        }
    }
}

/// Signing out (or the account changing): the pages were the last account's.
pub fn clear(app: &AppHandle) {
    if let Some(dir) = dir(app) {
        let _ = std::fs::remove_dir_all(dir);
    }
}

/// The signed-in account's id (from /me, or the profile kept for offline).
async fn owner(state: &AppState) -> Option<String> {
    state.auth.user_id().await
}

// ── Commands ─────────────────────────────────────────────────────────────────

/// A page as last saved for this account, if it is.
#[tauri::command]
pub async fn pages_get(app: AppHandle, state: State<'_, AppState>, key: String) -> AppResult<Option<String>> {
    if !key_ok(&key) {
        return Err(AppError::InvalidInput);
    }
    let (Some(dir), Some(me)) = (dir(&app), owner(&state).await) else { return Ok(None) };
    Ok(tauri::async_runtime::spawn_blocking(move || read(&dir, &key, &me)).await.ok().flatten())
}

/// Saves a page for this account (nothing while the account is not known yet).
#[tauri::command]
pub async fn pages_put(app: AppHandle, state: State<'_, AppState>, key: String, entry: String) -> AppResult<()> {
    if !key_ok(&key) || entry.len() > MAX_PAGE {
        return Err(AppError::InvalidInput);
    }
    let (Some(dir), Some(me)) = (dir(&app), owner(&state).await) else { return Ok(()) };
    let written = tauri::async_runtime::spawn_blocking(move || write(&dir, &key, &me, entry)).await;
    if let Ok(Err(e)) = written {
        log::warn!("saved pages: not kept: {e}");
    }
    Ok(())
}

/// Forgets every saved page (the page's cache was wiped).
/// The folder is emptied on a blocking thread: a command marked async still
/// runs on the async runtime's workers, which the media:// and img:// answers share.
#[tauri::command]
pub async fn pages_clear(app: AppHandle) {
    let _ = tauri::async_runtime::spawn_blocking(move || clear(&app)).await;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pages_round_trip_for_their_owner_only() {
        let dir = std::env::temp_dir().join(format!("beatra-saved-pages-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        write(&dir, "playlist:abc", "u1", r#"{"v":[1],"t":5}"#.into()).unwrap();
        assert_eq!(read(&dir, "playlist:abc", "u1").as_deref(), Some(r#"{"v":[1],"t":5}"#));
        // Another account never sees it; another key is another file.
        assert_eq!(read(&dir, "playlist:abc", "u2"), None);
        assert_eq!(read(&dir, "playlist:abd", "u1"), None);
        // A damaged file is no page.
        std::fs::write(dir.join(file_name("liked")), b"{\"key\":").unwrap();
        assert_eq!(read(&dir, "liked", "u1"), None);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_oldest_pages_go_past_the_budget() {
        let dir = std::env::temp_dir().join(format!("beatra-saved-pages-trim-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        for (i, name) in ["a", "b", "c"].iter().enumerate() {
            let path = dir.join(file_name(name));
            std::fs::write(&path, vec![b'x'; 100]).unwrap();
            let at = SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(1_000 + i as u64);
            std::fs::File::options().write(true).open(&path).unwrap().set_modified(at).unwrap();
        }
        // Another save's temporary file is no page: never dropped, never counted.
        let saving = dir.join(format!("{}.1-2{}", file_name("d"), crate::retry_queue::TMP_SUFFIX));
        std::fs::write(&saving, vec![b'x'; 1000]).unwrap();
        trim(&dir, 250);
        assert!(saving.exists());
        assert!(!dir.join(file_name("a")).exists());
        assert!(dir.join(file_name("b")).exists() && dir.join(file_name("c")).exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn keys() {
        assert!(key_ok("home:en"));
        assert!(key_ok("artistPage:v2:n:sezen aksu"));
        assert!(!key_ok(""));
        assert!(!key_ok("a\nb"));
        assert!(!key_ok(&"k".repeat(MAX_KEY + 1)));
        assert_ne!(file_name("a"), file_name("b"));
        // A key never reaches the file name: 32 hex digits and ".json", nothing else.
        let name = file_name("../../x");
        assert!(name.len() == 37 && name.ends_with(".json") && name[..32].chars().all(|c| c.is_ascii_hexdigit()));
    }
}
