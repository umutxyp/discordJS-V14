//! The OS media controls: media keys, the macOS Now Playing widget, Windows'
//! media overlay (SMTC) and MPRIS on Linux. They live on the main thread (some
//! platforms require it), so every touch goes through run_on_main_thread.

use std::cell::RefCell;
use std::time::Duration;

use serde::Deserialize;
use serde_json::json;
use souvlaki::{MediaControlEvent, MediaControls, MediaMetadata, MediaPlayback, MediaPosition, PlatformConfig, SeekDirection};
use tauri::{AppHandle, Emitter, Manager};

thread_local! {
    static CONTROLS: RefCell<Option<MediaControls>> = const { RefCell::new(None) };
    static LAST_KEY: RefCell<String> = const { RefCell::new(String::new()) };
}

fn action(app: &AppHandle, name: &str, value: Option<f64>) {
    let _ = app.emit_to("main", "controls:action", json!({ "action": name, "value": value }));
}

pub fn show_main(app: &AppHandle) {
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.unminimize();
        let _ = main.show();
        let _ = main.set_focus();
    }
}

/// Called once from setup (main thread), after the main window exists.
pub fn init(app: &AppHandle) {
    #[cfg(target_os = "windows")]
    let hwnd = app
        .get_webview_window("main")
        .and_then(|w| w.hwnd().ok())
        .map(|h| h.0 as *mut std::ffi::c_void);
    #[cfg(not(target_os = "windows"))]
    let hwnd = None;

    let config = PlatformConfig { dbus_name: "beatra_desktop", display_name: "Beatra", hwnd };
    let mut controls = match MediaControls::new(config) {
        Ok(c) => c,
        Err(err) => {
            log::warn!("media controls unavailable: {err:?}");
            return;
        }
    };
    let handle = app.clone();
    let attached = controls.attach(move |event| match event {
        MediaControlEvent::Play => action(&handle, "play", None),
        MediaControlEvent::Pause => action(&handle, "pause", None),
        MediaControlEvent::Toggle => action(&handle, "toggle", None),
        MediaControlEvent::Next => action(&handle, "next", None),
        MediaControlEvent::Previous => action(&handle, "previous", None),
        MediaControlEvent::Stop => action(&handle, "pause", None),
        MediaControlEvent::Seek(SeekDirection::Forward) => action(&handle, "seekBy", Some(10.0)),
        MediaControlEvent::Seek(SeekDirection::Backward) => action(&handle, "seekBy", Some(-10.0)),
        MediaControlEvent::SeekBy(dir, by) => {
            let s = by.as_secs_f64();
            action(&handle, "seekBy", Some(if matches!(dir, SeekDirection::Forward) { s } else { -s }))
        }
        MediaControlEvent::SetPosition(MediaPosition(at)) => action(&handle, "seek", Some(at.as_secs_f64())),
        MediaControlEvent::Raise => {
            let h = handle.clone();
            let _ = handle.run_on_main_thread(move || show_main(&h));
        }
        _ => {}
    });
    if let Err(err) = attached {
        log::warn!("media controls attach failed: {err:?}");
        return;
    }
    CONTROLS.with(|c| *c.borrow_mut() = Some(controls));
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NowPlaying {
    key: String,
    title: String,
    artist: Option<String>,
    artwork: Option<String>,
    duration: f64,
    position: f64,
    playing: bool,
    stopped: bool,
    #[serde(default)]
    track_id: Option<String>,
    #[serde(default)]
    listen_label: Option<String>,
    #[serde(default)]
    get_label: Option<String>,
}

#[tauri::command(async)]
pub fn controls_update(app: AppHandle, now: NowPlaying) {
    if now.title.len() > 500
        || now.key.len() > 200
        || now.artwork.as_ref().is_some_and(|a| a.len() > 2048)
        || [&now.track_id, &now.listen_label, &now.get_label].iter().any(|v| v.as_ref().is_some_and(|s| s.len() > 200))
    {
        return;
    }
    // try_from: a huge (but finite) number from a page must not bring the app down.
    let duration = (now.duration > 0.0).then(|| Duration::try_from_secs_f64(now.duration).ok()).flatten();
    // Discord's status follows the same report (it runs on a thread of its own).
    crate::discord::now_playing((!now.stopped && !now.title.is_empty() && now.duration.is_finite() && now.position.is_finite()).then(|| crate::discord::Song {
        key: now.key.clone(),
        title: now.title.clone(),
        artist: now.artist.clone(),
        artwork: now.artwork.clone(),
        duration: now.duration,
        position: now.position,
        playing: now.playing,
        track_id: now.track_id.clone(),
        listen_label: now.listen_label.clone(),
        get_label: now.get_label.clone(),
    }));
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        let _busy = crate::watchdog::busy("updating the system's media controls");
        CONTROLS.with(|cell| {
            let mut guard = cell.borrow_mut();
            let Some(controls) = guard.as_mut() else { return };
            let changed = LAST_KEY.with(|k| {
                let mut k = k.borrow_mut();
                if *k != now.key {
                    *k = now.key.clone();
                    true
                } else {
                    false
                }
            });
            if changed {
                // Title and artist at once; the cover follows when it is on disk.
                let _ = controls.set_metadata(MediaMetadata {
                    title: Some(&now.title),
                    artist: now.artist.as_deref(),
                    album: None,
                    cover_url: None,
                    duration,
                });
                if let Some(artwork) = now.artwork.clone() {
                    spawn_cover(handle.clone(), now.key.clone(), now.title.clone(), now.artist.clone(), duration, artwork);
                }
            }
            let progress = Duration::try_from_secs_f64(now.position).ok().map(MediaPosition);
            let playback = if now.stopped {
                MediaPlayback::Stopped
            } else if now.playing {
                MediaPlayback::Playing { progress }
            } else {
                MediaPlayback::Paused { progress }
            };
            let _ = controls.set_playback(playback);
        });
    });
}

/// Fetches the cover through the image cache (allowed hosts, JPEG/PNG only) and
/// hands the widget a local file — if the song is still the one playing.
fn spawn_cover(app: AppHandle, key: String, title: String, artist: Option<String>, duration: Option<Duration>, artwork: String) {
    // Windows: the widget is handed the picture's https address, which it loads
    // by itself. A local file would make souvlaki wait on the main thread for
    // Windows to open it (StorageFile ... join()), and while the main thread
    // waits, no command from the page is answered: the whole app froze after
    // the first song started (version blank, buttons dead, pages loading).
    #[cfg(target_os = "windows")]
    {
        let Some(cover) = crate::images::cover_source(&artwork) else { return };
        let _ = app.run_on_main_thread(move || {
            if LAST_KEY.with(|k| *k.borrow() != key) {
                return;
            }
            let _busy = crate::watchdog::busy("giving the system's media controls the cover");
            CONTROLS.with(|cell| {
                if let Some(controls) = cell.borrow_mut().as_mut() {
                    let _ = controls.set_metadata(MediaMetadata {
                        title: Some(&title),
                        artist: artist.as_deref(),
                        album: None,
                        cover_url: Some(&cover),
                        duration,
                    });
                }
            });
        });
    }
    #[cfg(not(target_os = "windows"))]
    tauri::async_runtime::spawn(async move {
        let images = app.state::<crate::AppState>().images.clone();
        let Some(path) = images.now_playing_file(&artwork).await else { return };
        let Some(cover) = cover_url(&path) else { return };
        let _ = app.run_on_main_thread(move || {
            if LAST_KEY.with(|k| *k.borrow() != key) {
                return;
            }
            let _busy = crate::watchdog::busy("giving the system's media controls the cover");
            CONTROLS.with(|cell| {
                if let Some(controls) = cell.borrow_mut().as_mut() {
                    let _ = controls.set_metadata(MediaMetadata {
                        title: Some(&title),
                        artist: artist.as_deref(),
                        album: None,
                        cover_url: Some(&cover),
                        duration,
                    });
                }
            });
        });
    });
}

/// A local file as each platform's widget wants it: Windows' code takes the
/// bare path after `file://`; macOS and MPRIS want a proper file URL.
#[cfg(not(target_os = "windows"))]
fn cover_url(path: &std::path::Path) -> Option<String> {
    url::Url::from_file_path(path).ok().map(|u| u.to_string())
}
