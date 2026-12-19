//! Automatic updates from the project's GitHub releases.
//!
//! Everything happens here, in Rust: the check, the download (streamed by the
//! updater plugin's own HTTP client, never through the web view) and the
//! signature check against the public key in tauri.conf.json. A release not
//! signed with the project's private key (kept only in the repository's
//! secrets) is refused.
//!
//! - macOS and Linux: the new version is written over the old one as soon as
//!   it is downloaded; it runs from the next start. Nothing is interrupted.
//! - Windows: the installer has to replace the running program, so it runs
//!   when the person presses Restart (and Beatra starts again), or else when
//!   Beatra quits (and it does not start again): never in the middle of a song.
//!
//! Status changes reach the UI as "update:status" events.

use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_updater::{Update, UpdaterExt};
use tokio::sync::Mutex;

use crate::error::{AppError, AppResult};
use crate::AppState;

const FIRST_CHECK: Duration = Duration::from_secs(15);
const CHECK_EVERY: Duration = Duration::from_secs(4 * 3600);
/// After a check that could not reach the server: try again sooner (a passing
/// network hiccup should not cost four hours), then fall back to CHECK_EVERY.
const RETRY_AFTER: [Duration; 3] = [Duration::from_secs(120), Duration::from_secs(600), Duration::from_secs(1800)];
/// The update manifest is a few KB.
const CHECK_TIMEOUT: Duration = Duration::from_secs(30);
/// The largest package (the AppImage) is about 85 MB, on a slow link too.
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(45 * 60);

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Phase {
    #[default]
    Idle,
    Checking,
    UpToDate,
    Downloading,
    /// Downloaded and verified: a restart finishes it.
    Ready,
    Error,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    pub phase: Phase,
    pub current: String,
    pub version: Option<String>,
    pub notes: Option<String>,
    /// 0..=1 while downloading, when the size is known.
    pub progress: Option<f32>,
    /// A short code: "network", "signature", "install", "unsupported".
    pub error: Option<String>,
}

#[derive(Default)]
struct Inner {
    status: UpdateStatus,
    /// Windows: the verified installer and its release, until Restart or quit.
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    pending: Option<(Update, Vec<u8>)>,
    busy: bool,
}

#[derive(Default)]
pub struct UpdaterState {
    inner: Mutex<Inner>,
}

async fn set(app: &AppHandle, change: impl FnOnce(&mut UpdateStatus)) {
    let state = app.state::<AppState>();
    let mut inner = state.updater.inner.lock().await;
    change(&mut inner.status);
    inner.status.current = env!("CARGO_PKG_VERSION").into();
    let _ = app.emit("update:status", inner.status.clone());
}

fn error_code(err: &tauri_plugin_updater::Error) -> &'static str {
    use tauri_plugin_updater::Error as E;
    match err {
        E::Minisign(_) | E::Base64(_) | E::SignatureUtf8(_) => "signature",
        E::Reqwest(_) | E::Network(_) | E::ReleaseNotFound => "network",
        E::UnsupportedArch | E::UnsupportedOs | E::TargetNotFound(_) | E::TargetsNotFound(_) => "unsupported",
        _ => "install",
    }
}

/// The short code for an updater error, with the error itself in the diagnostic log.
fn fail(err: tauri_plugin_updater::Error) -> &'static str {
    let code = error_code(&err);
    log::warn!("updater: {} ({code})", crate::error::error_chain(&err));
    code
}

/// Check, and when there is a newer version download and verify it.
async fn run(app: &AppHandle, manual: bool) -> AppResult<()> {
    {
        let state = app.state::<AppState>();
        let mut inner = state.updater.inner.lock().await;
        if inner.busy || inner.status.phase == Phase::Ready {
            return Ok(());
        }
        inner.busy = true;
    }
    let result = check_and_download(app, manual).await;
    app.state::<AppState>().updater.inner.lock().await.busy = false;
    if let Err(code) = &result {
        log::warn!("update failed: {code}");
        // A background check that could not reach the server is tried again
        // soon (see `start`); it shows no error unless the person asked.
        let quiet = !manual && *code == "network";
        let code = code.to_string();
        set(app, |s| {
            if quiet {
                s.phase = Phase::Idle;
                s.error = None;
            } else {
                s.phase = Phase::Error;
                s.error = Some(code);
            }
            s.progress = None;
        })
        .await;
    }
    result.map_err(|e| if e == "network" { AppError::Network } else { AppError::Unavailable })
}

async fn check_and_download(app: &AppHandle, manual: bool) -> Result<(), &'static str> {
    set(app, |s| {
        s.phase = Phase::Checking;
        s.error = None;
        s.version = None;
        s.progress = None;
    })
    .await;

    let updater = app.updater().map_err(fail)?;
    // Bounded: a connection that stalls must not leave the updater busy for good
    // (every later check would then return at once and nothing would happen).
    let checked = tokio::time::timeout(CHECK_TIMEOUT, updater.check()).await.map_err(|_| {
        log::warn!("updater: no answer within {} s", CHECK_TIMEOUT.as_secs());
        "network"
    })?;
    let Some(update) = checked.map_err(fail)? else {
        set(app, |s| s.phase = Phase::UpToDate).await;
        return Ok(());
    };

    let version = update.version.clone();
    // A .deb or .rpm install is updated by the system package tool, which asks
    // for the administrator password: never out of the blue in the background,
    // only when the person presses Check for updates.
    #[cfg(target_os = "linux")]
    if !manual {
        use tauri::utils::config::BundleType;
        if matches!(tauri::utils::platform::bundle_type(), Some(BundleType::Deb | BundleType::Rpm)) {
            log::info!("updater: version {version} available; a deb/rpm install updates when asked");
            set(app, |s| {
                s.phase = Phase::Idle;
                s.version = Some(version.clone());
            })
            .await;
            return Ok(());
        }
    }
    #[cfg(not(target_os = "linux"))]
    let _ = manual;
    log::info!("updater: version {version} found, downloading");
    let notes = update.body.clone();
    set(app, |s| {
        s.phase = Phase::Downloading;
        s.version = Some(version.clone());
        s.notes = notes.clone();
        s.progress = Some(0.0);
    })
    .await;

    // Progress, at most every 2 %, so the UI isn't flooded.
    let mut received: u64 = 0;
    let mut last_step: i32 = -1;
    let handle = app.clone();
    let download = update
        .download(
            move |chunk, total| {
                received += chunk as u64;
                if let Some(total) = total.filter(|t| *t > 0) {
                    let fraction = (received as f32 / total as f32).min(1.0);
                    let step = (fraction * 50.0) as i32;
                    if step != last_step {
                        last_step = step;
                        let handle = handle.clone();
                        tauri::async_runtime::spawn(async move { set(&handle, |s| s.progress = Some(fraction)).await });
                    }
                }
            },
            || {},
        );
    let bytes = tokio::time::timeout(DOWNLOAD_TIMEOUT, download)
        .await
        .map_err(|_| {
            log::warn!("updater: download not finished within {} min", DOWNLOAD_TIMEOUT.as_secs() / 60);
            "network"
        })?
        .map_err(fail)?;

    #[cfg(not(target_os = "windows"))]
    {
        // Written over the installed app now; it runs from the next start.
        update.install(&bytes).map_err(fail)?;
    }
    #[cfg(target_os = "windows")]
    {
        app.state::<AppState>().updater.inner.lock().await.pending = Some((update, bytes));
    }

    set(app, |s| {
        s.phase = Phase::Ready;
        s.progress = None;
    })
    .await;
    Ok(())
}

/// Background checks while automatic updates are on.
pub fn start(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(FIRST_CHECK).await;
        let mut misses = 0usize;
        loop {
            let mut wait = CHECK_EVERY;
            if app.state::<AppState>().settings.get().auto_update {
                match run(&app, false).await {
                    Err(AppError::Network) if misses < RETRY_AFTER.len() => {
                        wait = RETRY_AFTER[misses];
                        misses += 1;
                        log::info!("updater: trying again in {} min", wait.as_secs() / 60);
                    }
                    _ => misses = 0,
                }
            }
            tokio::time::sleep(wait).await;
        }
    });
}

/// Windows: a downloaded update is installed when Beatra quits, without
/// starting it again. (macOS and Linux installed it already.)
pub fn install_on_exit(app: &AppHandle) {
    #[cfg(target_os = "windows")]
    {
        // try_state: an exit before setup managed the state must not panic
        // here, inside the event loop.
        let Some(state) = app.try_state::<AppState>() else { return };
        // A check may hold the lock for a moment: wait for it briefly rather
        // than lose a downloaded update.
        let mut pending = None;
        for _ in 0..40 {
            if let Ok(mut inner) = state.updater.inner.try_lock() {
                pending = inner.pending.take();
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(50));
        }
        if let Some((update, bytes)) = pending {
            if let Err(e) = update.restart_after_install(false).install(&bytes) {
                log::error!("updater: install on exit failed: {e}");
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    let _ = app;
}

// ── commands ─────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn update_status(state: State<'_, AppState>) -> AppResult<UpdateStatus> {
    let mut status = state.updater.inner.lock().await.status.clone();
    status.current = env!("CARGO_PKG_VERSION").into();
    Ok(status)
}

/// "Check for updates" in Settings: checks now and, if there is one, downloads
/// it at once (also with automatic updates off: the person asked for it).
#[tauri::command]
pub async fn update_check(app: AppHandle) -> AppResult<()> {
    run(&app, true).await
}

/// Restart into the downloaded version.
#[tauri::command]
pub async fn update_restart(app: AppHandle, state: State<'_, AppState>) -> AppResult<()> {
    if state.updater.inner.lock().await.status.phase != Phase::Ready {
        return Err(AppError::InvalidInput);
    }
    #[cfg(target_os = "windows")]
    {
        let pending = state.updater.inner.lock().await.pending.take();
        if let Some((update, bytes)) = pending {
            // Runs the installer and ends this process; it starts Beatra again.
            update.install(&bytes).map_err(|e| {
                log::error!("updater: install failed: {e}");
                AppError::Internal
            })?;
        }
        let _ = app;
        return Ok(());
    }
    #[cfg(not(target_os = "windows"))]
    {
        app.restart();
    }
}
