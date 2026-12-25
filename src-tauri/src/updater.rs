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
//! With automatic updates off, the same background checks still run, but a
//! new version is only announced (phase Available, shown as a card and in
//! Settings); it downloads when the person presses Update now.
//!
//! A copy installed by a package manager (Flatpak, Scoop, the AUR, …) is
//! updated by that manager: Beatra then never checks, downloads or installs
//! anything itself, and Settings says where updates come from (`managed`).
//!
//! Status changes reach the UI as "update:status" events.

use std::sync::OnceLock;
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
    /// A newer version was found and is only announced (automatic updates
    /// are off, or a .deb/.rpm install whose package tool asks for a
    /// password): Update now downloads and installs it.
    Available,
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
    /// The package manager that updates this copy ("Flatpak", "Scoop", "AUR",
    /// …): Beatra's own updater then does nothing.
    pub managed: Option<String>,
}

// ── who updates this copy ────────────────────────────────────────────────────

/// Written by distribution packages that install the official build (the AUR
/// package writes "AUR"): its first line names the package manager.
#[cfg(target_os = "linux")]
const PACKAGE_MANAGER_FILE: &str = "/usr/share/beatra/package-manager";

/// The package manager that owns this install, if any, worked out once.
pub fn managed() -> Option<&'static str> {
    static MANAGED: OnceLock<Option<String>> = OnceLock::new();
    MANAGED
        .get_or_init(|| {
            let found = detect_manager(&Probe::current());
            if let Some(name) = &found {
                log::info!("updater: this copy is updated by {name}; Beatra's own updates are off");
            }
            found
        })
        .as_deref()
}

/// What the detection looks at, gathered from the running system (kept apart
/// so the decision itself can be tested).
#[derive(Debug, Default)]
struct Probe {
    os: &'static str,
    /// The FLATPAK_ID environment variable.
    flatpak_id: Option<String>,
    /// /.flatpak-info exists (every Flatpak sandbox has it).
    flatpak_info: bool,
    /// Started from an AppImage (APPIMAGE set): a package's marker file on the
    /// same machine says nothing about it.
    appimage: bool,
    /// The running executable's path.
    exe: Option<String>,
    /// The contents of PACKAGE_MANAGER_FILE.
    marker: Option<String>,
}

impl Probe {
    #[cfg_attr(not(any(target_os = "linux", target_os = "windows")), allow(unused_mut))]
    fn current() -> Self {
        let mut probe = Probe { os: std::env::consts::OS, ..Probe::default() };
        #[cfg(target_os = "linux")]
        {
            use std::io::Read;
            probe.flatpak_id = std::env::var("FLATPAK_ID").ok();
            probe.flatpak_info = std::path::Path::new("/.flatpak-info").exists();
            probe.appimage = std::env::var_os("APPIMAGE").is_some_and(|v| !v.is_empty());
            probe.marker = std::fs::File::open(PACKAGE_MANAGER_FILE).ok().and_then(|f| {
                let mut text = String::new();
                f.take(4096).read_to_string(&mut text).ok().map(|_| text)
            });
        }
        #[cfg(target_os = "windows")]
        {
            probe.exe = std::env::current_exe().ok().map(|p| p.to_string_lossy().into_owned());
        }
        probe
    }
}

/// - Linux: "Flatpak" inside a Flatpak sandbox; otherwise the name in the
///   marker file a distribution package wrote (not for an AppImage).
/// - Windows: "Scoop" when the executable lives under a Scoop apps folder.
fn detect_manager(probe: &Probe) -> Option<String> {
    match probe.os {
        "linux" => {
            if probe.flatpak_id.as_deref().is_some_and(|id| !id.trim().is_empty()) || probe.flatpak_info {
                return Some("Flatpak".into());
            }
            if probe.appimage {
                return None;
            }
            probe.marker.as_deref().and_then(marker_name)
        }
        "windows" => probe
            .exe
            .as_deref()
            .filter(|exe| exe.to_lowercase().replace('/', "\\").contains("\\scoop\\apps\\"))
            .map(|_| "Scoop".into()),
        _ => None,
    }
}

/// The first non-empty line of the marker file, trimmed, without control or
/// invisible formatting characters, at most 40 characters.
fn marker_name(contents: &str) -> Option<String> {
    let line = contents.lines().map(str::trim).find(|l| !l.is_empty())?;
    let name: String = line
        .chars()
        .filter(|c| !c.is_control() && !matches!(c, '\u{200B}'..='\u{200F}' | '\u{202A}'..='\u{202E}' | '\u{2060}'..='\u{2069}' | '\u{FEFF}'))
        .take(40)
        .collect();
    let name = name.trim();
    (!name.is_empty()).then(|| name.to_string())
}

// ── what a found version leads to ────────────────────────────────────────────

#[derive(Debug, Clone, Copy, PartialEq)]
enum Found {
    /// Announce it (phase Available); nothing is downloaded.
    Notify,
    /// Download, verify and install it.
    Download,
}

/// A check the person asked for (Check for updates, Update now) always
/// downloads. A background check downloads only with automatic updates on,
/// and never for a .deb/.rpm install: its package tool asks for the
/// administrator password, which must not appear out of the blue.
fn when_found(manual: bool, auto_update: bool, system_package: bool) -> Found {
    if manual || (auto_update && !system_package) {
        Found::Download
    } else {
        Found::Notify
    }
}

/// A .deb or .rpm install (updated through dpkg/rpm, with a password prompt).
fn system_package() -> bool {
    use tauri::utils::config::BundleType;
    cfg!(target_os = "linux") && matches!(tauri::utils::platform::bundle_type(), Some(BundleType::Deb | BundleType::Rpm))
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
    inner.status.managed = managed().map(Into::into);
    let _ = app.emit("update:status", inner.status.clone());
}

/// The download's progress. Each step is sent from a task of its own, and
/// tasks may run out of order: a step older than the one shown, or one that
/// arrives after the download ended (Ready, or an error), is dropped.
async fn set_progress(app: &AppHandle, fraction: f32) {
    let state = app.state::<AppState>();
    let mut inner = state.updater.inner.lock().await;
    if inner.status.phase != Phase::Downloading || inner.status.progress.is_some_and(|p| p >= fraction) {
        return;
    }
    inner.status.progress = Some(fraction);
    inner.status.current = env!("CARGO_PKG_VERSION").into();
    inner.status.managed = managed().map(Into::into);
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
    if managed().is_some() {
        return Ok(());
    }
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
                // A version already announced stays announced.
                if s.phase != Phase::Available {
                    s.phase = Phase::Idle;
                }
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
        // A background check leaves an announced version on screen while it
        // looks again (the card would otherwise blink every few hours).
        if manual || s.phase != Phase::Available {
            s.phase = Phase::Checking;
            s.version = None;
        }
        s.error = None;
        s.progress = None;
    })
    .await;

    // Windows: the installer ends this process (std::process::exit) as soon as
    // it is started, so the usual exit steps (audio stopped, the now-playing
    // file cleared, Discord told) run just before, as on a normal quit. The
    // plugin's own hook (cleanup_before_exit) is kept.
    #[cfg(target_os = "windows")]
    let updater = {
        let handle = app.clone();
        app.updater_builder()
            .on_before_exit(move || {
                crate::before_exit(&handle);
                handle.cleanup_before_exit();
            })
            .build()
    }
    .map_err(fail)?;
    #[cfg(not(target_os = "windows"))]
    let updater = app.updater().map_err(fail)?;
    // Bounded: a connection that stalls must not leave the updater busy for good
    // (every later check would then return at once and nothing would happen).
    let checked = tokio::time::timeout(CHECK_TIMEOUT, updater.check()).await.map_err(|_| {
        log::warn!("updater: no answer within {} s", CHECK_TIMEOUT.as_secs());
        "network"
    })?;
    let Some(update) = checked.map_err(fail)? else {
        set(app, |s| {
            s.phase = Phase::UpToDate;
            s.version = None;
            s.notes = None;
        })
        .await;
        return Ok(());
    };

    let version = update.version.clone();
    let notes = update.body.clone();
    let auto_update = app.state::<AppState>().settings.get().auto_update;
    if when_found(manual, auto_update, system_package()) == Found::Notify {
        log::info!("updater: version {version} available; it downloads when the person asks");
        set(app, |s| {
            s.phase = Phase::Available;
            s.version = Some(version.clone());
            s.notes = notes.clone();
            s.progress = None;
        })
        .await;
        return Ok(());
    }
    log::info!("updater: version {version} found, downloading");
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
                        tauri::async_runtime::spawn(async move { set_progress(&handle, fraction).await });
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
        // Tens of MB unpacked and written: on a blocking thread, not one of
        // the async runtime's workers (which the media:// answers share).
        let installed = tauri::async_runtime::spawn_blocking(move || update.install(&bytes)).await.map_err(|_| "install")?;
        installed.map_err(fail)?;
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

/// Background checks: with automatic updates on they download what they find,
/// with them off they only announce it. None for a package-managed copy.
pub fn start(app: &AppHandle) {
    if managed().is_some() {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(FIRST_CHECK).await;
        let mut misses = 0usize;
        loop {
            let mut wait = CHECK_EVERY;
            match run(&app, false).await {
                Err(AppError::Network) if misses < RETRY_AFTER.len() => {
                    wait = RETRY_AFTER[misses];
                    misses += 1;
                    log::info!("updater: trying again in {} min", wait.as_secs() / 60);
                }
                _ => misses = 0,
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
    status.managed = managed().map(Into::into);
    Ok(status)
}

/// "Check for updates" in Settings and "Update now" on an announced version:
/// checks now and, if there is one, downloads it at once (also with automatic
/// updates off: the person asked for it). Does nothing for a package-managed
/// copy.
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
            if let Err(e) = update.install(&bytes) {
                log::error!("updater: install failed: {e}");
                // Kept, so Restart can be tried again (and quitting still installs it).
                state.updater.inner.lock().await.pending = Some((update, bytes));
                return Err(AppError::Internal);
            }
        }
        let _ = app;
        return Ok(());
    }
    #[cfg(not(target_os = "windows"))]
    {
        app.restart();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn linux() -> Probe {
        Probe { os: "linux", ..Probe::default() }
    }

    #[test]
    fn flatpak_is_recognised() {
        assert_eq!(detect_manager(&Probe { flatpak_id: Some("app.beatra.Beatra".into()), ..linux() }).as_deref(), Some("Flatpak"));
        assert_eq!(detect_manager(&Probe { flatpak_info: true, ..linux() }).as_deref(), Some("Flatpak"));
        // Ahead of a marker file, and also when started as an AppImage inside one.
        let both = Probe { flatpak_info: true, appimage: true, marker: Some("AUR\n".into()), ..linux() };
        assert_eq!(detect_manager(&both).as_deref(), Some("Flatpak"));
        assert_eq!(detect_manager(&Probe { flatpak_id: Some("  ".into()), ..linux() }), None);
    }

    #[test]
    fn marker_file_names_the_manager() {
        assert_eq!(detect_manager(&Probe { marker: Some("AUR\n".into()), ..linux() }).as_deref(), Some("AUR"));
        assert_eq!(detect_manager(&Probe { marker: Some("\n\n   Nix  \nignored\n".into()), ..linux() }).as_deref(), Some("Nix"));
        assert_eq!(detect_manager(&Probe { marker: Some("\n \t\n".into()), ..linux() }), None);
        assert_eq!(detect_manager(&Probe { marker: Some(String::new()), ..linux() }), None);
        // An AppImage is never a package's copy.
        assert_eq!(detect_manager(&Probe { marker: Some("AUR".into()), appimage: true, ..linux() }), None);
        assert_eq!(detect_manager(&linux()), None);
    }

    #[test]
    fn marker_name_is_cleaned_and_short() {
        assert_eq!(marker_name("A\u{0007}U\u{202E}R\r\n").as_deref(), Some("AUR"));
        assert_eq!(marker_name(&"x".repeat(100)).map(|n| n.chars().count()), Some(40));
        assert_eq!(marker_name("\u{200B}\u{FEFF}"), None);
        assert_eq!(marker_name("Gentoo GURU").as_deref(), Some("Gentoo GURU"));
    }

    #[test]
    fn scoop_on_windows_only() {
        let win = |exe: &str| Probe { os: "windows", exe: Some(exe.into()), ..Probe::default() };
        assert_eq!(detect_manager(&win(r"C:\Users\me\scoop\apps\beatra\current\Beatra.exe")).as_deref(), Some("Scoop"));
        assert_eq!(detect_manager(&win(r"D:\Tools\SCOOP\Apps\beatra\0.3.9\Beatra.exe")).as_deref(), Some("Scoop"));
        assert_eq!(detect_manager(&win("C:/Users/me/scoop/apps/beatra/current/Beatra.exe")).as_deref(), Some("Scoop"));
        assert_eq!(detect_manager(&win(r"C:\Users\me\AppData\Local\Beatra\Beatra.exe")), None);
        assert_eq!(detect_manager(&win(r"C:\scoopapps\Beatra.exe")), None);
        // Linux-only signals mean nothing on Windows, and the other way round.
        assert_eq!(detect_manager(&Probe { os: "windows", flatpak_info: true, marker: Some("AUR".into()), ..Probe::default() }), None);
        assert_eq!(detect_manager(&Probe { exe: Some("/home/me/scoop/apps/x".into()), ..linux() }), None);
        assert_eq!(detect_manager(&Probe { os: "macos", flatpak_info: true, ..Probe::default() }), None);
    }

    #[test]
    fn found_version_downloads_or_is_announced() {
        // Automatic updates on: downloaded in the background, as before.
        assert_eq!(when_found(false, true, false), Found::Download);
        // Off: only announced; Update now (a manual check) downloads it.
        assert_eq!(when_found(false, false, false), Found::Notify);
        assert_eq!(when_found(true, false, false), Found::Download);
        // .deb/.rpm: the password prompt only when asked for.
        assert_eq!(when_found(false, true, true), Found::Notify);
        assert_eq!(when_found(false, false, true), Found::Notify);
        assert_eq!(when_found(true, true, true), Found::Download);
        assert_eq!(when_found(true, false, true), Found::Download);
    }

    #[test]
    fn status_serialises_for_the_page() {
        let status = UpdateStatus { phase: Phase::Available, managed: Some("Flatpak".into()), ..UpdateStatus::default() };
        let json = serde_json::to_value(&status).unwrap();
        assert_eq!(json["phase"], "available");
        assert_eq!(json["managed"], "Flatpak");
        assert_eq!(serde_json::to_value(Phase::UpToDate).unwrap(), "upToDate");
    }
}
