//! The song playing, as files for streaming software (OBS and the like):
//! Settings → Integrations → Now playing file, off by default.
//!
//! In a folder the listener picks (with the system's folder picker, from
//! here: the page can neither choose nor change the folder), Beatra keeps:
//! - now-playing.txt: one line, from the listener's template ({title},
//!   {artist}, {album}; "{artist} - {title}" by default), empty when nothing plays;
//! - now-playing.json: title, artist, album, artwork URL, duration, position, playing;
//! - cover.jpg: the cover, when it is a JPEG from the image cache.
//!
//! A folder that already holds files by these names that are not Beatra's (an
//! album's own cover.jpg) is left alone: a "Beatra" folder in it is used.
//!
//! Every file is written whole beside its place, then renamed over it, so a
//! reader never sees half a file. The position alone changes the JSON at most
//! once a second; a new song, play or pause are written at once.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use crate::error::{AppError, AppResult};
use crate::settings::Settings;
use crate::AppState;

pub const DEFAULT_FORMAT: &str = "{artist} - {title}";
/// The longest template, in characters.
pub const MAX_FORMAT: usize = 200;
/// The longest folder path kept.
pub const MAX_DIR: usize = 4096;
const TEXT_FILE: &str = "now-playing.txt";
const JSON_FILE: &str = "now-playing.json";
const COVER_FILE: &str = "cover.jpg";
/// The position alone is written at most this often.
const POSITION_EVERY: Duration = Duration::from_secs(1);

/// A template that can be kept: one line, at most `MAX_FORMAT` characters.
pub fn format_ok(format: &str) -> bool {
    format.chars().count() <= MAX_FORMAT && !format.chars().any(char::is_control)
}

/// A folder path that can be kept: absolute, one line, not too long.
pub fn dir_ok(dir: &str) -> bool {
    dir.len() <= MAX_DIR && !dir.chars().any(char::is_control) && Path::new(dir).is_absolute()
}

/// One line of text from a song's field.
fn clean(text: Option<&str>) -> String {
    text.unwrap_or("").chars().map(|c| if c.is_control() { ' ' } else { c }).collect::<String>().trim().to_string()
}

/// The text line: the template with the song's fields put in. When a field is
/// empty (a song without an album, say), the separators left dangling at the
/// ends ("- Title") are taken off.
pub fn render(format: &str, title: &str, artist: &str, album: &str) -> String {
    let format = if format.trim().is_empty() || !format_ok(format) { DEFAULT_FORMAT } else { format };
    let mut out = String::with_capacity(format.len() + title.len() + artist.len());
    let mut missing = false;
    let mut rest = format;
    while let Some(start) = rest.find('{') {
        out.push_str(&rest[..start]);
        let after = &rest[start..];
        let value = [("{title}", title), ("{artist}", artist), ("{album}", album)].into_iter().find(|(name, _)| after.starts_with(name));
        match value {
            Some((name, value)) => {
                let value = clean(Some(value));
                missing |= value.is_empty();
                out.push_str(&value);
                rest = &after[name.len()..];
            }
            None => {
                out.push('{');
                rest = &after[1..];
            }
        }
    }
    out.push_str(rest);
    let trimmed = out.trim();
    if missing {
        let dangling = |c: char| c.is_whitespace() || "-–—|·•:/,~".contains(c);
        trimmed.trim_matches(dangling).to_string()
    } else {
        trimmed.to_string()
    }
}

/// What the page reports.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NowFile {
    pub title: String,
    pub artist: Option<String>,
    #[serde(default)]
    pub album: Option<String>,
    pub artwork: Option<String>,
    pub duration: f64,
    pub position: f64,
    pub playing: bool,
    pub stopped: bool,
}

#[derive(Debug, Serialize, PartialEq)]
struct JsonState {
    title: Option<String>,
    artist: Option<String>,
    album: Option<String>,
    artwork: Option<String>,
    duration: f64,
    position: f64,
    playing: bool,
}

fn json_state(now: &NowFile) -> JsonState {
    if now.stopped || now.title.trim().is_empty() {
        return JsonState { title: None, artist: None, album: None, artwork: None, duration: 0.0, position: 0.0, playing: false };
    }
    let finite = |v: f64| if v.is_finite() && v >= 0.0 { (v * 10.0).round() / 10.0 } else { 0.0 };
    let opt = |v: Option<&str>| Some(clean(v)).filter(|s| !s.is_empty());
    JsonState {
        title: opt(Some(&now.title)),
        artist: opt(now.artist.as_deref()),
        album: opt(now.album.as_deref()),
        artwork: now.artwork.as_deref().and_then(crate::images::cover_source),
        duration: finite(now.duration),
        position: finite(now.position),
        playing: now.playing,
    }
}

/// What was written last, so only changes are written.
#[derive(Default)]
struct Written {
    dir: Option<PathBuf>,
    text: Option<String>,
    /// The JSON without the position: a change here is written at once.
    shape: Option<String>,
    json: Option<String>,
    json_at: Option<Instant>,
    cover: Option<Option<String>>,
    /// Counts cover requests, so a slow one never overwrites a newer one.
    cover_seq: u64,
}

static WRITTEN: Mutex<Option<Written>> = Mutex::new(None);

/// Writes `bytes` to `dir/name` whole: beside it first, then renamed over it.
fn write_atomic(dir: &Path, name: &str, bytes: &[u8]) -> std::io::Result<()> {
    let path = dir.join(name);
    let tmp = dir.join(format!(".{name}.tmp"));
    std::fs::write(&tmp, bytes)?;
    if let Err(e) = std::fs::rename(&tmp, &path) {
        // A reader holding the file open (Windows) can stop the rename: write in place.
        let _ = std::fs::remove_file(&tmp);
        std::fs::write(&path, bytes).map_err(|_| e)?;
    }
    Ok(())
}

/// The folder, when the option is on and the folder is there.
fn target(settings: &Settings) -> Option<PathBuf> {
    if !settings.now_playing_file_enabled {
        return None;
    }
    let dir = PathBuf::from(settings.now_playing_dir.as_deref().filter(|d| dir_ok(d))?);
    dir.is_dir().then_some(dir)
}

fn write(app: &AppHandle, dir: PathBuf, format: &str, now: &NowFile) {
    let state = json_state(now);
    let text = match &state.title {
        Some(title) => render(format, title, state.artist.as_deref().unwrap_or(""), state.album.as_deref().unwrap_or("")),
        None => String::new(),
    };
    let shape = serde_json::to_string(&JsonState { position: 0.0, ..json_state(now) }).unwrap_or_default();
    let json = serde_json::to_string_pretty(&state).unwrap_or_default();
    let cover = state.artwork.clone();

    let Ok(mut guard) = WRITTEN.lock() else { return };
    let written = guard.get_or_insert_with(Written::default);
    if written.dir.as_ref() != Some(&dir) {
        *written = Written { dir: Some(dir.clone()), cover_seq: written.cover_seq, ..Default::default() };
    }
    if written.text.as_ref() != Some(&text) {
        match write_atomic(&dir, TEXT_FILE, text.as_bytes()) {
            Ok(()) => written.text = Some(text),
            Err(e) => log::warn!("now playing file: {TEXT_FILE} not written: {e}"),
        }
    }
    let shape_changed = written.shape.as_ref() != Some(&shape);
    let due = written.json_at.is_none_or(|at| at.elapsed() >= POSITION_EVERY);
    if written.json.as_ref() != Some(&json) && (shape_changed || due) {
        match write_atomic(&dir, JSON_FILE, json.as_bytes()) {
            Ok(()) => {
                written.json = Some(json);
                written.shape = Some(shape);
                written.json_at = Some(Instant::now());
            }
            Err(e) => log::warn!("now playing file: {JSON_FILE} not written: {e}"),
        }
    }
    if written.cover.as_ref() != Some(&cover) {
        written.cover = Some(cover.clone());
        written.cover_seq += 1;
        let seq = written.cover_seq;
        drop(guard);
        write_cover(app, dir, cover, seq);
    }
}

/// cover.jpg: the cover from the image cache when it is a JPEG; no file otherwise.
fn write_cover(app: &AppHandle, dir: PathBuf, artwork: Option<String>, seq: u64) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let source = match artwork {
            Some(url) => app.state::<AppState>().images.now_playing_file(&url).await,
            None => None,
        };
        let bytes = source.filter(|p| p.extension().is_some_and(|x| x == "jpg")).and_then(|p| std::fs::read(p).ok());
        // A newer song came meanwhile: its own request writes.
        if WRITTEN.lock().ok().and_then(|w| w.as_ref().map(|w| w.cover_seq)) != Some(seq) {
            return;
        }
        match bytes {
            Some(bytes) => {
                if let Err(e) = write_atomic(&dir, COVER_FILE, &bytes) {
                    log::warn!("now playing file: {COVER_FILE} not written: {e}");
                }
            }
            None => {
                let _ = std::fs::remove_file(dir.join(COVER_FILE));
            }
        }
    });
}

/// The folder the files go in, for the one the listener picked: that folder,
/// or a "Beatra" folder in it when it holds a cover.jpg or now-playing.txt of
/// someone else's, which the next song would replace and a stop delete.
/// (now-playing.json is always written, so its absence says Beatra was not here.)
fn folder_for(picked: &Path) -> std::io::Result<PathBuf> {
    let foreign = |dir: &Path| {
        let there = |name: &str| dir.join(name).symlink_metadata().is_ok();
        !there(JSON_FILE) && (there(COVER_FILE) || there(TEXT_FILE))
    };
    if !foreign(picked) {
        return Ok(picked.to_path_buf());
    }
    let own = picked.join("Beatra");
    std::fs::create_dir_all(&own)?;
    if foreign(&own) {
        return Err(std::io::ErrorKind::AlreadyExists.into());
    }
    Ok(own)
}

fn stopped() -> NowFile {
    NowFile { title: String::new(), artist: None, album: None, artwork: None, duration: 0.0, position: 0.0, playing: false, stopped: true }
}

/// The player's report (the page sends it about once a second while the option is on).
#[tauri::command(async)]
pub fn now_playing_file_update(app: AppHandle, now: NowFile) -> AppResult<()> {
    if now.title.len() > 500
        || now.artist.as_ref().is_some_and(|a| a.len() > 500)
        || now.album.as_ref().is_some_and(|a| a.len() > 500)
        || now.artwork.as_ref().is_some_and(|a| a.len() > 2048)
    {
        return Err(AppError::InvalidInput);
    }
    let settings = app.state::<AppState>().settings.get();
    let Some(dir) = target(&settings) else { return Ok(()) };
    write(&app, dir, &settings.now_playing_format, &now);
    Ok(())
}

/// Empties the files (the option is being turned off, or Beatra closes).
#[tauri::command(async)]
pub fn now_playing_file_clear(app: AppHandle) -> AppResult<()> {
    clear(&app);
    Ok(())
}

fn clear(app: &AppHandle) {
    // Written even with the option off: that is when it is cleared.
    let settings = app.state::<AppState>().settings.get();
    let Some(dir) = settings.now_playing_dir.as_deref().filter(|d| dir_ok(d)).map(PathBuf::from).filter(|d| d.is_dir()) else { return };
    write(app, dir, &settings.now_playing_format, &stopped());
}

/// On quit: an empty line, so a stream does not keep showing the last song.
pub fn shutdown(app: &AppHandle) {
    if app.state::<AppState>().settings.get().now_playing_file_enabled {
        clear(app);
    }
}

/// The system's folder picker (the page sends its title in the listener's
/// language). The chosen folder is saved; None when the listener cancelled.
#[tauri::command]
pub async fn now_playing_file_pick_folder(app: AppHandle, title: String) -> AppResult<Option<Settings>> {
    use tauri_plugin_dialog::DialogExt;
    if title.chars().count() > 200 || title.chars().any(char::is_control) {
        return Err(AppError::InvalidInput);
    }
    let state = app.state::<AppState>();
    let mut dialog = app.dialog().file().set_title(title);
    if let Some(dir) = state.settings.get().now_playing_dir.filter(|d| dir_ok(d) && Path::new(d).is_dir()) {
        dialog = dialog.set_directory(dir);
    }
    if let Some(main) = app.get_webview_window("main") {
        dialog = dialog.set_parent(&main);
    }
    let (tx, rx) = tokio::sync::oneshot::channel();
    dialog.pick_folder(move |picked| {
        let _ = tx.send(picked);
    });
    let Some(picked) = rx.await.map_err(|_| AppError::Internal)? else { return Ok(None) };
    let path = picked.into_path().map_err(|_| AppError::InvalidInput)?;
    if !path.is_dir() {
        return Err(AppError::InvalidInput);
    }
    let path = folder_for(&path).map_err(|e| {
        log::warn!("now playing file: the folder cannot be used: {e}");
        AppError::InvalidInput
    })?;
    let dir = path.to_str().filter(|d| dir_ok(d)).ok_or(AppError::InvalidInput)?.to_string();
    // The files of the old folder are emptied before the new one is used.
    clear(&app);
    let next = state.settings.set_now_playing_dir(Some(dir))?;
    Ok(Some(next))
}

/// Opens the folder in the system's file manager.
#[tauri::command]
pub async fn now_playing_file_open_folder(app: AppHandle) -> AppResult<()> {
    use tauri_plugin_opener::OpenerExt;
    let dir = app.state::<AppState>().settings.get().now_playing_dir.filter(|d| dir_ok(d)).ok_or(AppError::InvalidInput)?;
    if !Path::new(&dir).is_dir() {
        return Err(AppError::Unavailable);
    }
    let opened = tauri::async_runtime::spawn_blocking(move || app.opener().open_path(dir, None::<&str>).is_ok()).await;
    if opened.unwrap_or(false) {
        Ok(())
    } else {
        Err(AppError::Unavailable)
    }
}

/// Whether the chosen folder is still there (Settings warns when it is gone).
#[tauri::command(async)]
pub fn now_playing_file_status(app: AppHandle) -> Value {
    let dir = app.state::<AppState>().settings.get().now_playing_dir.filter(|d| dir_ok(d));
    json!({ "folderExists": dir.is_some_and(|d| Path::new(&d).is_dir()) })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn templates() {
        assert!(format_ok(DEFAULT_FORMAT));
        assert!(format_ok(""));
        assert!(format_ok(&"é".repeat(200)));
        assert!(!format_ok(&"x".repeat(201)));
        assert!(!format_ok("{title}\n{artist}"));
        assert!(!format_ok("a\u{7}b"));
    }

    #[test]
    fn rendering() {
        assert_eq!(render(DEFAULT_FORMAT, "Song", "Band", "LP"), "Band - Song");
        assert_eq!(render("♪ {title} · {artist} ({album})", "Song", "Band", "LP"), "♪ Song · Band (LP)");
        // No artist: no dangling separator.
        assert_eq!(render(DEFAULT_FORMAT, "Song", "", ""), "Song");
        assert_eq!(render("{title} | {album}", "Song", "Band", ""), "Song");
        // Unknown braces stay as they are; a value cannot add a line.
        assert_eq!(render("{title} {nope} {", "A\nB", "", ""), "A B {nope} {");
        // A broken or empty template falls back to the default.
        assert_eq!(render("", "Song", "Band", ""), "Band - Song");
        assert_eq!(render("{title}\n", "Song", "Band", ""), "Band - Song");
        // A value that looks like a placeholder is not expanded again.
        assert_eq!(render("{artist}: {title}", "{artist}", "X", ""), "X: {artist}");
    }

    #[test]
    fn folders() {
        assert!(!dir_ok("relative/dir"));
        assert!(!dir_ok(""));
        #[cfg(unix)]
        {
            assert!(dir_ok("/Users/me/OBS"));
            assert!(!dir_ok("/Users/me/\nOBS"));
            assert!(!dir_ok(&format!("/{}", "a".repeat(MAX_DIR))));
        }
        #[cfg(windows)]
        assert!(dir_ok(r"C:\Users\me\OBS"));
    }

    #[test]
    fn json_when_stopped_and_playing() {
        let s = json_state(&stopped());
        assert_eq!((s.title, s.playing, s.position), (None, false, 0.0));
        let now = NowFile {
            title: "Song".into(),
            artist: Some("Band".into()),
            album: None,
            artwork: Some("https://i.ytimg.com/vi/x/hq.jpg".into()),
            duration: 200.04,
            position: f64::NAN,
            playing: true,
            stopped: false,
        };
        let s = json_state(&now);
        assert_eq!((s.title.as_deref(), s.duration, s.position), (Some("Song"), 200.0, 0.0));
        assert_eq!(s.artwork.as_deref(), Some("https://i.ytimg.com/vi/x/hq.jpg"));
        let evil = NowFile { artwork: Some("file:///etc/passwd".into()), ..now };
        assert_eq!(json_state(&evil).artwork, None);
    }

    #[test]
    fn a_folder_with_its_own_cover_is_left_alone() {
        let root = std::env::temp_dir().join(format!("beatra-np-folder-{}", std::process::id()));
        let album = root.join("Album");
        std::fs::create_dir_all(&album).unwrap();
        // An empty folder is used as it is.
        assert_eq!(folder_for(&album).unwrap(), album);
        // One with a cover of its own: a folder inside it, the cover untouched.
        std::fs::write(album.join(COVER_FILE), b"mine").unwrap();
        assert_eq!(folder_for(&album).unwrap(), album.join("Beatra"));
        assert_eq!(std::fs::read(album.join(COVER_FILE)).unwrap(), b"mine");
        // Picked again once Beatra has written there: the same folder.
        std::fs::write(album.join("Beatra").join(JSON_FILE), b"{}").unwrap();
        std::fs::write(album.join("Beatra").join(COVER_FILE), b"ours").unwrap();
        assert_eq!(folder_for(&album).unwrap(), album.join("Beatra"));
        assert_eq!(folder_for(&album.join("Beatra")).unwrap(), album.join("Beatra"));
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn atomic_write_replaces() {
        let dir = std::env::temp_dir().join(format!("beatra-np-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        write_atomic(&dir, TEXT_FILE, b"one").unwrap();
        write_atomic(&dir, TEXT_FILE, b"two").unwrap();
        assert_eq!(std::fs::read_to_string(dir.join(TEXT_FILE)).unwrap(), "two");
        assert!(!dir.join(format!(".{TEXT_FILE}.tmp")).exists());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
