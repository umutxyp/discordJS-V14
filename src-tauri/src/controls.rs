//! The OS media controls: media keys, the macOS Now Playing widget, Windows'
//! media overlay (SMTC) and MPRIS on Linux. They live on the main thread (some
//! platforms require it), so every touch goes through run_on_main_thread.

use std::cell::RefCell;
use std::panic::AssertUnwindSafe;
use std::sync::atomic::{AtomicU64, Ordering};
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
    crate::windows::memory_follow(app);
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
    // Without the window's handle souvlaki panics (it expects one on Windows),
    // and this runs in setup, on the main thread.
    #[cfg(target_os = "windows")]
    if hwnd.is_none() {
        log::warn!("media controls unavailable: no handle for the main window");
        return;
    }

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
    /// For the tray menu: whether the song is liked, and the player's modes.
    #[serde(default)]
    liked: Option<bool>,
    #[serde(default)]
    shuffle: Option<bool>,
    /// "off", "all" or "one".
    #[serde(default)]
    repeat: Option<String>,
    /// One of the listener's own files (local.rs): Discord shows it without Beatra's links.
    #[serde(default)]
    local: bool,
    /// What Discord says, in the listener's language, while one of their own
    /// files plays and Settings → Show my own files is off.
    #[serde(default)]
    own_music_label: Option<String>,
    /// "Paused" in the listener's language, for Discord while paused.
    #[serde(default)]
    paused_label: Option<String>,
}

/// What Discord's status is told. One of the listener's own files shows its
/// title, artist and cover only when they turned that on (`own_files`);
/// otherwise Discord gets nothing of the file, only that they are listening
/// to their own music. Decided here, from the app's own setting, so no page
/// can send a file's name past it.
fn discord_song(now: &NowPlaying, own_files: bool) -> Option<crate::discord::Song> {
    if now.stopped || now.title.is_empty() || !now.duration.is_finite() || !now.position.is_finite() {
        return None;
    }
    if now.local && !own_files {
        return Some(crate::discord::Song {
            key: "own-music".into(),
            title: now.own_music_label.clone().filter(|l| !l.trim().is_empty()).unwrap_or_else(|| "Beatra".into()),
            artist: None,
            artwork: None,
            duration: now.duration,
            position: now.position,
            playing: now.playing,
            track_id: None,
            listen_label: now.listen_label.clone(),
            get_label: now.get_label.clone(),
            paused_label: now.paused_label.clone(),
            local: true,
        });
    }
    Some(crate::discord::Song {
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
        paused_label: now.paused_label.clone(),
        local: now.local,
    })
}

#[tauri::command(async)]
pub fn controls_update(app: AppHandle, now: NowPlaying) {
    if now.title.len() > 500
        || now.key.len() > 200
        || now.artwork.as_ref().is_some_and(|a| a.len() > 2048)
        || [&now.track_id, &now.listen_label, &now.get_label, &now.own_music_label, &now.paused_label].iter().any(|v| v.as_ref().is_some_and(|s| s.len() > 200))
        || now.artist.as_ref().is_some_and(|a| a.len() > 500)
        || now.repeat.as_ref().is_some_and(|r| r.len() > 8)
    {
        return;
    }
    // The tray menu's first line, its Like item and its Shuffle and Repeat ticks.
    crate::windows::tray_now_playing(&app, &now.title, now.artist.as_deref(), now.stopped, now.liked, now.shuffle, now.repeat.as_deref());
    // try_from: a huge (but finite) number from a page must not bring the app down.
    let duration = (now.duration > 0.0).then(|| media_time(now.duration)).flatten();
    // Discord's status follows the same report (it runs on a thread of its own).
    let own_files = app.try_state::<crate::AppState>().is_some_and(|s| s.settings.get().discord_own_files);
    crate::discord::now_playing(discord_song(&now, own_files));
    // Only the newest report is worth showing: one that waited (see
    // `with_controls`) and was overtaken is dropped.
    let seq = SEQ.fetch_add(1, Ordering::Relaxed) + 1;
    let handle = app.clone();
    with_controls(app, "updating the system's media controls", RETRIES, move |controls| {
        if SEQ.load(Ordering::Relaxed) != seq {
            return;
        }
        let changed = LAST_KEY.with(|k| match k.try_borrow_mut() {
            Ok(mut k) if *k != now.key => {
                *k = now.key.clone();
                true
            }
            Ok(_) => false,
            Err(_) => true,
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
                spawn_cover(handle, now.key.clone(), now.title.clone(), now.artist.clone(), duration, artwork);
            }
        }
        let progress = media_time(now.position).map(MediaPosition);
        let playback = if now.stopped {
            MediaPlayback::Stopped
        } else if now.playing {
            MediaPlayback::Playing { progress }
        } else {
            MediaPlayback::Paused { progress }
        };
        let _ = controls.set_playback(playback);
    });
}

/// The longest length or position handed to the OS widgets.
const MAX_MEDIA_SECS: f64 = 7.0 * 24.0 * 3600.0;

/// A length or position from the page as the OS widgets take it: none when it
/// is not a number, below zero or beyond a week. Linux's MPRIS code turns it
/// into microseconds in an i64 with `unwrap`, on its own D-Bus thread when
/// the desktop asks for the position, where a panic is not caught.
fn media_time(secs: f64) -> Option<Duration> {
    if secs > MAX_MEDIA_SECS {
        return None;
    }
    Duration::try_from_secs_f64(secs).ok()
}

/// How many times a change waits for the controls to be free (see `with_controls`).
const RETRIES: u8 = 20;
/// Counts the reports from the page: the newest one wins.
static SEQ: AtomicU64 = AtomicU64::new(0);

/// Runs `work` on the main thread with the media controls, never twice at once
/// and never bringing the app down.
///
/// On Windows a call into the media overlay (SMTC) can pump the window
/// messages while it waits, so the next main-thread task can start in the
/// middle of it. That task then found the controls still in use, the RefCell
/// panicked, and a panic in the window procedure ends the process: Beatra
/// closed a second after every start (the song restored from the last session
/// reached the overlay, its cover right behind it). Now a task that finds the
/// controls in use tries again a moment later, and a failure is logged.
fn with_controls(app: AppHandle, what: &'static str, retries: u8, work: impl FnOnce(&mut MediaControls) + Send + 'static) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        let _busy = crate::watchdog::busy(what);
        let pending = CONTROLS.with(|cell| match cell.try_borrow_mut() {
            Ok(mut guard) => {
                if let Some(controls) = guard.as_mut() {
                    if std::panic::catch_unwind(AssertUnwindSafe(|| work(controls))).is_err() {
                        log::error!("{what}: failed (see the panic above); Beatra carries on");
                        crate::crash::survived();
                    }
                }
                None
            }
            Err(_) => Some(work),
        });
        let Some(work) = pending else { return };
        if retries == 0 {
            log::warn!("{what}: the media controls stayed busy; skipped");
            return;
        }
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_millis(50)).await;
            with_controls(handle, what, retries - 1, work);
        });
    });
}

/// Fetches the cover through the image cache (allowed hosts, JPEG/PNG only) and
/// hands the widget a local file — if the song is still the one playing.
fn spawn_cover(app: AppHandle, key: String, title: String, artist: Option<String>, duration: Option<Duration>, artwork: String) {
    let show = move |app: AppHandle, cover: String| {
        with_controls(app, "giving the system's media controls the cover", RETRIES, move |controls| {
            if LAST_KEY.with(|k| k.try_borrow().map(|k| *k != key).unwrap_or(true)) {
                return;
            }
            let _ = controls.set_metadata(MediaMetadata {
                title: Some(&title),
                artist: artist.as_deref(),
                album: None,
                cover_url: Some(&cover),
                duration,
            });
        });
    };
    // Windows: the widget is handed the picture's https address, which it loads
    // by itself. A local file would make souvlaki wait on the main thread for
    // Windows to open it (StorageFile ... join()), and while the main thread
    // waits, no command from the page is answered: the whole app froze after
    // the first song started (version blank, buttons dead, pages loading).
    #[cfg(target_os = "windows")]
    {
        let Some(cover) = crate::images::cover_source(&artwork) else { return };
        show(app, cover);
    }
    #[cfg(not(target_os = "windows"))]
    tauri::async_runtime::spawn(async move {
        let images = app.state::<crate::AppState>().images.clone();
        let Some(path) = images.now_playing_file(&artwork).await else { return };
        let Some(cover) = cover_url(&path) else { return };
        show(app, cover);
    });
}

/// A local file as each platform's widget wants it: Windows' code takes the
/// bare path after `file://`; macOS and MPRIS want a proper file URL.
#[cfg(not(target_os = "windows"))]
fn cover_url(path: &std::path::Path) -> Option<String> {
    url::Url::from_file_path(path).ok().map(|u| u.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn media_times_from_the_page_are_bounded() {
        assert_eq!(media_time(0.0), Some(Duration::ZERO));
        assert_eq!(media_time(212.5), Some(Duration::from_secs_f64(212.5)));
        assert_eq!(media_time(MAX_MEDIA_SECS), Some(Duration::from_secs_f64(MAX_MEDIA_SECS)));
        for bad in [-1.0, f64::NAN, f64::INFINITY, MAX_MEDIA_SECS + 1.0, 1e300] {
            assert_eq!(media_time(bad), None, "{bad}");
        }
    }

    fn now(local: bool) -> NowPlaying {
        serde_json::from_value(json!({
            "key": "local:9f2c", "title": "voice memo 3", "artist": "Me", "artwork": "localcover://localhost/0123456789abcdef0123456789abcdef",
            "duration": 120.0, "position": 4.0, "playing": true, "stopped": false, "local": local,
            "ownMusicLabel": "Listening to their own music",
        }))
        .unwrap()
    }

    #[test]
    fn own_files_reach_discord_only_when_allowed() {
        let hidden = discord_song(&now(true), false).unwrap();
        assert_eq!(hidden.title, "Listening to their own music");
        assert_eq!((hidden.artist, hidden.artwork, hidden.track_id), (None, None, None));
        assert_eq!(hidden.key, "own-music");
        assert!(hidden.local);
        let shown = discord_song(&now(true), true).unwrap();
        assert_eq!((shown.title.as_str(), shown.artist.as_deref()), ("voice memo 3", Some("Me")));
        // A Beatra song is not affected by the option.
        assert_eq!(discord_song(&now(false), false).unwrap().title, "voice memo 3");
        // Without a label from the page: still nothing of the file.
        let mut bare = now(true);
        bare.own_music_label = None;
        assert_eq!(discord_song(&bare, false).unwrap().title, "Beatra");
        // Stopped: Discord is cleared.
        let mut stopped = now(true);
        stopped.stopped = true;
        assert!(discord_song(&stopped, false).is_none());
    }
}
