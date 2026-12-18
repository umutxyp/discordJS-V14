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
}

#[tauri::command]
pub fn controls_update(app: AppHandle, now: NowPlaying) {
    if now.title.len() > 500 || now.key.len() > 200 {
        return;
    }
    let _ = app.run_on_main_thread(move || {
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
                // Only https artwork, and only from places the app itself shows images from.
                let cover = now.artwork.as_deref().filter(|u| u.starts_with("https://"));
                let _ = controls.set_metadata(MediaMetadata {
                    title: Some(&now.title),
                    artist: now.artist.as_deref(),
                    album: None,
                    cover_url: cover,
                    duration: (now.duration.is_finite() && now.duration > 0.0).then(|| Duration::from_secs_f64(now.duration)),
                });
            }
            let progress = (now.position.is_finite() && now.position >= 0.0)
                .then(|| MediaPosition(Duration::from_secs_f64(now.position)));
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
