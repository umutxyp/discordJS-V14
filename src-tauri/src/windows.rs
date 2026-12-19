//! Windows: the main window (glass on macOS and Windows 11), the mini player,
//! the tray, and the small OS hooks the UI needs.

use serde_json::{json, Value};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;

use crate::controls::show_main;
use crate::error::{AppError, AppResult};
use crate::AppState;

/// The app's own pages (and the blank frames they make); nothing else may load
/// in its windows.
pub fn is_app_url(url: &url::Url) -> bool {
    match url.scheme() {
        "tauri" => url.host_str() == Some("localhost"),
        "http" | "https" if url.host_str() == Some("tauri.localhost") => true,
        "about" => matches!(url.path(), "blank" | "srcdoc"),
        "http" if cfg!(debug_assertions) => url.host_str() == Some("127.0.0.1") && url.port() == Some(1420),
        _ => false,
    }
}

/// Mica (and Acrylic that keeps up while dragging) exist from Windows 11 on.
#[cfg(target_os = "windows")]
fn windows_11() -> bool {
    windows_version::OsVersion::current().build >= 22000
}

/// What a window shows behind the page where there is no glass.
#[cfg(not(target_os = "macos"))]
const SOLID: tauri::window::Color = tauri::window::Color(28, 28, 30, 255);

/// 1280×820, or less on a small screen, so the title bar never starts off-screen.
fn main_size(app: &AppHandle) -> (f64, f64) {
    let (mut w, mut h) = (1280.0, 820.0);
    if let Ok(Some(monitor)) = app.primary_monitor() {
        let area = monitor.work_area();
        let scale = monitor.scale_factor().max(1.0);
        w = f64::min(w, area.size.width as f64 / scale * 0.92);
        h = f64::min(h, area.size.height as f64 / scale * 0.92);
    }
    (w.max(720.0), h.max(520.0))
}

pub fn create_main(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let (width, height) = main_size(app);
    let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("Beatra")
        .inner_size(width, height)
        .min_inner_size(720.0, 520.0)
        .center()
        // The design is dark; light system themes must not turn the glass light.
        .theme(Some(tauri::Theme::Dark))
        .on_navigation(is_app_url);

    #[cfg(target_os = "macos")]
    let builder = {
        use tauri::utils::config::WindowEffectsConfig;
        use tauri::window::{Effect, EffectState};
        builder
            .title_bar_style(tauri::TitleBarStyle::Overlay)
            .hidden_title(true)
            .transparent(true)
            .traffic_light_position(tauri::LogicalPosition::new(20.0, 26.0))
            .effects(WindowEffectsConfig {
                effects: vec![Effect::Sidebar],
                state: Some(EffectState::FollowsWindowActiveState),
                ..Default::default()
            })
    };

    #[cfg(target_os = "windows")]
    let builder = {
        use tauri::utils::config::WindowEffectsConfig;
        use tauri::window::Effect;
        let builder = builder.decorations(false);
        if windows_11() {
            builder.transparent(true).effects(WindowEffectsConfig {
                effects: vec![Effect::Mica],
                ..Default::default()
            })
        } else {
            // Windows 10 has no Mica: a solid window, without the white edge
            // it draws around frameless windows that have a shadow.
            builder.background_color(SOLID).shadow(false)
        }
    };

    #[cfg(target_os = "linux")]
    let builder = builder.decorations(false).background_color(SOLID);

    builder.build()
}

fn mini_position_file(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("mini-position.json"))
}

/// Where the person left the mini player, kept for the next time it opens.
pub fn remember_mini(app: &AppHandle, mini: &WebviewWindow) {
    if let (Ok(pos), Some(path)) = (mini.outer_position(), mini_position_file(app)) {
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(path, format!("[{},{}]", pos.x, pos.y));
    }
}

/// The remembered spot, if it is still on one of the screens.
fn remembered_mini(app: &AppHandle, mini: &WebviewWindow) -> Option<tauri::PhysicalPosition<i32>> {
    let text = std::fs::read_to_string(mini_position_file(app)?).ok()?;
    let [x, y]: [i32; 2] = serde_json::from_str(&text).ok()?;
    let size = mini.outer_size().ok()?;
    let fits = app.available_monitors().ok()?.iter().any(|m| {
        let a = m.work_area();
        x >= a.position.x
            && y >= a.position.y
            && x + size.width as i32 <= a.position.x + a.size.width as i32
            && y + size.height as i32 <= a.position.y + a.size.height as i32
    });
    fits.then(|| tauri::PhysicalPosition::new(x, y))
}

/// Where the person left it, else the bottom-right corner of the main window's screen.
fn place_mini(app: &AppHandle, mini: &WebviewWindow) {
    if let Some(pos) = remembered_mini(app, mini) {
        let _ = mini.set_position(pos);
        return;
    }
    let monitor = app
        .get_webview_window("main")
        .and_then(|m| m.current_monitor().ok().flatten())
        .or_else(|| mini.primary_monitor().ok().flatten());
    if let (Some(monitor), Ok(size)) = (monitor, mini.outer_size()) {
        let area = monitor.work_area();
        let margin = (20.0 * monitor.scale_factor()) as i32;
        let x = area.position.x + area.size.width as i32 - size.width as i32 - margin;
        let y = area.position.y + area.size.height as i32 - size.height as i32 - margin;
        let _ = mini.set_position(tauri::PhysicalPosition::new(x, y));
    }
}

/// Show the mini player in the corner and tuck the main window away, or the reverse.
pub fn toggle_mini(app: &AppHandle) -> AppResult<()> {
    if let Some(mini) = app.get_webview_window("mini") {
        if mini.is_visible().unwrap_or(false) {
            remember_mini(app, &mini);
            mini.hide()?;
            show_main(app);
        } else {
            place_mini(app, &mini);
            mini.show()?;
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.hide();
            }
        }
        return Ok(());
    }

    let on_top = app.state::<AppState>().settings.get().mini_on_top;
    let builder = WebviewWindowBuilder::new(app, "mini", WebviewUrl::App("mini.html".into()))
        .title("Beatra Mini Player")
        .inner_size(380.0, 112.0)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .decorations(false)
        .always_on_top(on_top)
        .skip_taskbar(true)
        .visible(false)
        .theme(Some(tauri::Theme::Dark))
        .on_navigation(is_app_url);

    #[cfg(target_os = "macos")]
    let builder = {
        use tauri::utils::config::WindowEffectsConfig;
        use tauri::window::{Effect, EffectState};
        builder.transparent(true).effects(WindowEffectsConfig {
            effects: vec![Effect::HudWindow],
            state: Some(EffectState::Active),
            radius: Some(18.0),
            ..Default::default()
        })
    };
    #[cfg(target_os = "windows")]
    let builder = {
        use tauri::utils::config::WindowEffectsConfig;
        use tauri::window::Effect;
        if windows_11() {
            builder.transparent(true).effects(WindowEffectsConfig {
                effects: vec![Effect::Mica],
                ..Default::default()
            })
        } else {
            builder.background_color(SOLID).shadow(false)
        }
    };
    #[cfg(target_os = "linux")]
    let builder = builder.background_color(SOLID);

    let mini = builder.build()?;
    place_mini(app, &mini);
    mini.show()?;
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.hide();
    }
    Ok(())
}

/// The tray icon was made (see `build_tray`).
static TRAY: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Closing the main window may only hide it while there is a way back to it:
/// the tray icon, or on macOS the Dock icon.
pub fn can_hide() -> bool {
    cfg!(target_os = "macos") || TRAY.load(std::sync::atomic::Ordering::Acquire)
}

/// The tray icon and its menu. Beatra works without them, so a failure is
/// logged and the app carries on: on Linux the tray needs an AppIndicator
/// library (libayatana-appindicator3), and where none is installed making
/// the icon panics; that ended the start-up before the window showed.
pub fn build_tray(app: &AppHandle) {
    match std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| tray(app))) {
        Ok(Ok(())) => TRAY.store(true, std::sync::atomic::Ordering::Release),
        Ok(Err(e)) => log::warn!("tray icon unavailable: {e}"),
        Err(_) => {
            log::warn!("tray icon unavailable (see the panic above); Beatra carries on without it");
            crate::crash::survived();
        }
    }
}

fn tray(app: &AppHandle) -> tauri::Result<()> {
    let toggle = MenuItem::with_id(app, "toggle", "Play / Pause", true, None::<&str>)?;
    let next = MenuItem::with_id(app, "next", "Next", true, None::<&str>)?;
    let previous = MenuItem::with_id(app, "previous", "Previous", true, None::<&str>)?;
    let show = MenuItem::with_id(app, "show", "Show Beatra", true, None::<&str>)?;
    let mini = MenuItem::with_id(app, "mini", "Mini Player", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Beatra", true, None::<&str>)?;
    app.manage(TrayItems(std::sync::Mutex::new(vec![
        toggle.clone(),
        next.clone(),
        previous.clone(),
        show.clone(),
        mini.clone(),
        quit.clone(),
    ])));
    let menu = Menu::with_items(
        app,
        &[
            &toggle,
            &next,
            &previous,
            &PredefinedMenuItem::separator(app)?,
            &show,
            &mini,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;
    let icon = tauri::image::Image::from_bytes(include_bytes!("../icons/tray.png"))?;
    let builder = TrayIconBuilder::with_id("beatra");
    // macOS draws the menu-bar icon as a template (it follows light/dark mode).
    #[cfg(target_os = "macos")]
    let builder = builder.icon_templated(icon);
    #[cfg(not(target_os = "macos"))]
    let builder = builder.icon(icon);
    builder
        .tooltip("Beatra")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            id @ ("toggle" | "next" | "previous") => {
                let _ = app.emit_to("main", "controls:action", json!({ "action": id, "value": null }));
            }
            "show" => show_main(app),
            "mini" => {
                // Not here on the main thread: the first time, this makes the
                // mini player's web view, and Tauri warns that making one from
                // an event handler can deadlock on Windows (WebView2). The
                // command `mini_toggle` runs off the main thread too.
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    if let Err(e) = toggle_mini(&app) {
                        log::warn!("mini player from the tray: {e}");
                    }
                });
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

// ── commands ─────────────────────────────────────────────────────────────────

#[tauri::command(async)]
pub fn window_action(app: AppHandle, window: tauri::Window, state: State<'_, AppState>, action: String) -> AppResult<()> {
    match (window.label(), action.as_str()) {
        ("main", "minimize") => window.minimize()?,
        ("main", "toggle_maximize") => {
            if window.is_maximized()? {
                window.unmaximize()?
            } else {
                window.maximize()?
            }
        }
        ("main", "close") => {
            if state.settings.get().close_to_tray && can_hide() {
                window.hide()?
            } else {
                app.exit(0)
            }
        }
        ("main", "quit") => app.exit(0),
        (_, "show_main") => show_main(&app),
        _ => return Err(AppError::InvalidInput),
    }
    Ok(())
}

#[tauri::command(async)]
pub fn mini_toggle(app: AppHandle) -> AppResult<()> {
    toggle_mini(&app)
}

/// Main window → mini player: what is playing (only while the mini player exists).
#[tauri::command(async)]
pub fn player_broadcast(app: AppHandle, window: tauri::Window, state: Value) -> AppResult<()> {
    if window.label() != "main" {
        return Err(AppError::Forbidden);
    }
    if app.get_webview_window("mini").is_some() {
        app.emit_to("mini", "player:state", state)?;
    }
    Ok(())
}

/// Mini player → main window: a control press.
#[tauri::command(async)]
pub fn player_command(app: AppHandle, window: tauri::Window, action: String, value: Option<f64>) -> AppResult<()> {
    if window.label() != "mini" {
        return Err(AppError::Forbidden);
    }
    // "sync": the mini player just opened and asks for the current state.
    const ALLOWED: &[&str] = &["toggle", "play", "pause", "next", "previous", "seek", "like", "sync"];
    if !ALLOWED.contains(&action.as_str()) {
        return Err(AppError::InvalidInput);
    }
    app.emit_to("main", "controls:action", json!({ "action": action, "value": value }))?;
    Ok(())
}

#[tauri::command(async)]
pub fn notify_track(app: AppHandle, title: String, artist: Option<String>) {
    let state = app.state::<AppState>();
    if !state.settings.get().notifications {
        return;
    }
    let focused = app
        .get_webview_window("main")
        .map(|w| w.is_visible().unwrap_or(false) && w.is_focused().unwrap_or(false))
        .unwrap_or(false);
    if focused {
        return;
    }
    let title: String = title.chars().take(120).collect();
    let body: String = artist.unwrap_or_default().chars().take(120).collect();
    let _ = app.notification().builder().title(title).body(body).show();
}

/// Open a link in the system browser — https only, and only to places the app links to.
#[tauri::command(async)]
pub fn open_external(app: AppHandle, url: String) -> AppResult<()> {
    const HOSTS: &[&str] = &["beatra.app", "www.beatra.app", "github.com", "discord.com", "www.youtube.com", "music.youtube.com"];
    let parsed = url::Url::parse(&url).map_err(|_| AppError::InvalidInput)?;
    let host_ok = parsed.host_str().map(|h| HOSTS.contains(&h)).unwrap_or(false);
    if parsed.scheme() != "https" || !host_ok || !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(AppError::Forbidden);
    }
    app.opener().open_url(parsed.as_str(), None::<&str>).map_err(|_| AppError::Internal)
}

/// The tray menu's items, so their text can follow the app's language.
pub struct TrayItems(std::sync::Mutex<Vec<MenuItem<tauri::Wry>>>);

/// The tray menu in the app's language (the web view sends its own strings).
#[tauri::command(async)]
pub fn tray_labels(app: AppHandle, labels: std::collections::HashMap<String, String>) -> AppResult<()> {
    let Some(items) = app.try_state::<TrayItems>() else { return Ok(()) };
    let items = items.0.lock().map_err(|_| AppError::Internal)?;
    for item in items.iter() {
        let id = item.id().as_ref().to_string();
        if let Some(text) = labels.get(&id) {
            let clean: String = text.chars().filter(|c| !c.is_control()).take(60).collect();
            if !clean.trim().is_empty() {
                let _ = item.set_text(clean.trim());
            }
        }
    }
    Ok(())
}

/// The languages the operating system is set to, most preferred first. The web
/// view's own navigator.languages can't be relied on for this (WKWebView reports
/// the app bundle's languages, WebKitGTK the process locale).
#[tauri::command(async)]
pub fn system_locales() -> Vec<String> {
    sys_locale::get_locales().take(8).filter(|l| l.len() <= 35).collect()
}
