//! Windows: the main window (glass on macOS and Windows 11), the mini player,
//! the tray, and the small OS hooks the UI needs.

use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::Mutex;

use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_notification::NotificationExt;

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

/// Windows 11 rounds frameless windows and draws their shadow without the white
/// edge Windows 10 adds. (Mica is not used: it tints with the wallpaper, turns flat
/// grey when the window loses focus or transparency is off, and so looked patchy.)
#[cfg(target_os = "windows")]
fn windows_11() -> bool {
    windows_version::OsVersion::current().build >= 22000
}

// ── the theme (Settings → Appearance; the page's side is src/lib/theme.ts) ──

/// The window's theme for the setting: forced dark or light, or none to follow
/// the system. The glass (vibrancy, Mica), the title bar and the web view's
/// prefers-color-scheme all follow it.
fn window_theme(pref: &str) -> Option<tauri::Theme> {
    match pref {
        "light" => Some(tauri::Theme::Light),
        "system" => None,
        _ => Some(tauri::Theme::Dark),
    }
}

/// What a window shows behind the page where there is no glass (Windows,
/// Linux), in the theme it is drawn in: the page's own background colours.
#[cfg(not(target_os = "macos"))]
fn solid(theme: tauri::Theme) -> tauri::window::Color {
    match theme {
        tauri::Theme::Light => tauri::window::Color(246, 246, 248, 255),
        _ => tauri::window::Color(28, 28, 30, 255),
    }
}

/// Windows without glass paint their background themselves: in the theme the
/// window is drawn in now (with "system", the system's).
fn paint_solid(window: &WebviewWindow) {
    #[cfg(any(target_os = "linux", target_os = "windows"))]
    {
        if let Ok(theme) = window.theme() {
            let _ = window.set_background_color(Some(solid(theme)));
        }
    }
    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    let _ = window;
}

/// The appearance changed in Settings: the main window and the mini player follow.
pub fn apply_theme(app: &AppHandle, pref: &str) {
    for label in ["main", "mini"] {
        if let Some(window) = app.get_webview_window(label) {
            if let Err(e) = window.set_theme(window_theme(pref)) {
                log::warn!("window theme: {e}");
            }
            paint_solid(&window);
        }
    }
}

/// With "system", the system's own switch between light and dark repaints the
/// background of windows without glass (the glass and the page follow by themselves).
fn follow_system_theme(window: &WebviewWindow) {
    // By label, not a handle of its own: the mini player is made again each
    // time it opens, and a handle held here would keep the old one alive.
    let (app, label) = (window.app_handle().clone(), window.label().to_string());
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::ThemeChanged(_) = event {
            if let Some(w) = app.get_webview_window(&label) {
                paint_solid(&w);
            }
        }
    });
}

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
    let theme = window_theme(&app.state::<AppState>().settings.get().theme);
    let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("Beatra")
        // Files dropped on the window go to the page (Import playlist's drop
        // area); the app's own song dragging uses pointer events (src/ui/drag.ts).
        .disable_drag_drop_handler()
        .inner_size(width, height)
        .min_inner_size(720.0, 520.0)
        .center()
        // As chosen in Settings → Appearance (dark unless changed): a light system
        // theme must not turn the glass light under the dark design, nor the reverse.
        .theme(theme)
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

    // A solid window, the same on every PC; Windows 10 without the white edge
    // it draws around frameless windows that have a shadow.
    #[cfg(target_os = "windows")]
    let builder = builder
        .decorations(false)
        .background_color(solid(theme.unwrap_or(tauri::Theme::Dark)))
        .shadow(windows_11());

    #[cfg(target_os = "linux")]
    let builder = builder.decorations(false).background_color(solid(theme.unwrap_or(tauri::Theme::Dark)));

    let window = builder.build()?;
    // A mouse wheel glides on Linux too, as WebView2 does on Windows (and
    // src/lib/wheel.ts on macOS): WebKitGTK's own smooth scrolling, which some
    // versions and distributions leave off.
    #[cfg(target_os = "linux")]
    let _ = window.with_webview(|webview| {
        use webkit2gtk::{SettingsExt, WebViewExt};
        if let Some(settings) = webview.inner().settings() {
            settings.set_enable_smooth_scrolling(true);
            render_at_display_rate(&settings);
        }
    });
    // macOS: the same for WKWebView, which holds requestAnimationFrame (and
    // so src/lib/wheel.ts's scrolling) near 60 on a 120 Hz ProMotion display.
    #[cfg(target_os = "macos")]
    let _ = window.with_webview(|webview| render_at_display_rate_macos(webview.inner()));
    // "system": the colour the system is in now, and whenever it changes.
    paint_solid(&window);
    follow_system_theme(&window);
    Ok(window)
}

/// WebKit's "PreferPageRenderingUpdatesNear60FPSEnabled" preference (on by
/// default) turned off for one WKWebView. WKPreferences has no setter of its
/// own for it: it is one of the features listed by the private
/// `+[WKPreferences _features]` (macOS 13.3+), set with
/// `-[WKPreferences _setEnabled:forFeature:]`, the calls Safari's Feature
/// Flags use. Each is asked for with respondsToSelector: first, so a system
/// without them (or without the feature) simply skips this.
#[cfg(target_os = "macos")]
fn render_at_display_rate_macos(webview: *mut std::ffi::c_void) {
    use objc2::rc::Retained;
    use objc2::runtime::{AnyClass, AnyObject};
    use objc2::{msg_send, sel};

    const KEY: &std::ffi::CStr = c"PreferPageRenderingUpdatesNear60FPSEnabled";
    if webview.is_null() {
        return;
    }
    let Some(class) = AnyClass::get(c"WKPreferences") else { return };
    // SAFETY: `webview` is the window's WKWebView (with_webview runs on the
    // main thread); every message is one WebKit declares, sent only after
    // respondsToSelector: confirms it, with the argument and return types of
    // its declaration (WKWebView.h, WKPreferencesPrivate.h, _WKFeature.h).
    unsafe {
        let view = &*(webview as *mut AnyObject);
        let class_answers: bool = msg_send![class, respondsToSelector: sel!(_features)];
        if !class_answers {
            return;
        }
        let Some(configuration): Option<Retained<AnyObject>> = msg_send![view, configuration] else { return };
        let Some(preferences): Option<Retained<AnyObject>> = msg_send![&*configuration, preferences] else { return };
        let answers: bool = msg_send![&*preferences, respondsToSelector: sel!(_setEnabled:forFeature:)];
        if !answers {
            return;
        }
        let Some(features): Option<Retained<AnyObject>> = msg_send![class, _features] else { return };
        let count: usize = msg_send![&*features, count];
        for i in 0..count {
            let feature: Option<Retained<AnyObject>> = msg_send![&*features, objectAtIndex: i];
            let Some(feature) = feature else { continue };
            let key: Option<Retained<AnyObject>> = msg_send![&*feature, key];
            let Some(key) = key else { continue };
            let text: *const std::ffi::c_char = msg_send![&*key, UTF8String];
            if !text.is_null() && std::ffi::CStr::from_ptr(text) == KEY {
                let _: () = msg_send![&*preferences, _setEnabled: false, forFeature: &*feature];
                log::info!("webkit: 60 FPS preference off");
                return;
            }
        }
    }
}

/// WebKitGTK 2.42 and newer can hold a page near 60 frames a second even on
/// a faster display ("PreferPageRenderingUpdatesNear60FPS", on by default in
/// some versions): scrolling then stops at 60 on a 144 or 240 Hz monitor.
/// Turned off on the main window. The feature calls are looked up at run
/// time, so an older WebKitGTK, which has none of them, simply skips this
/// (linking them would stop the app from starting there).
#[cfg(target_os = "linux")]
fn render_at_display_rate(settings: &webkit2gtk::Settings) {
    use std::ffi::{c_char, c_void, CStr};
    use webkit2gtk::glib::translate::ToGlibPtr;

    const FEATURE: &CStr = c"PreferPageRenderingUpdatesNear60FPS";
    type GetAll = unsafe extern "C" fn() -> *mut c_void;
    type Length = unsafe extern "C" fn(*mut c_void) -> usize;
    type Get = unsafe extern "C" fn(*mut c_void, usize) -> *mut c_void;
    type Unref = unsafe extern "C" fn(*mut c_void);
    type Identifier = unsafe extern "C" fn(*mut c_void) -> *const c_char;
    type SetEnabled = unsafe extern "C" fn(*mut webkit2gtk::ffi::WebKitSettings, *mut c_void, i32);

    fn symbol(name: &CStr) -> *mut c_void {
        // SAFETY: a lookup in the libraries already loaded; null when absent.
        unsafe { libc::dlsym(libc::RTLD_DEFAULT, name.as_ptr()) }
    }
    let found = [
        symbol(c"webkit_settings_get_all_features"),
        symbol(c"webkit_feature_list_get_length"),
        symbol(c"webkit_feature_list_get"),
        symbol(c"webkit_feature_list_unref"),
        symbol(c"webkit_feature_get_identifier"),
        symbol(c"webkit_settings_set_feature_enabled"),
    ];
    if found.iter().any(|p| p.is_null()) {
        return;
    }
    // SAFETY: each pointer is the named WebKitGTK function (2.42+), with the
    // signature its documentation gives; the list is released once, and the
    // features it holds are not used after that.
    unsafe {
        let get_all: GetAll = std::mem::transmute(found[0]);
        let length: Length = std::mem::transmute(found[1]);
        let get: Get = std::mem::transmute(found[2]);
        let unref: Unref = std::mem::transmute(found[3]);
        let identifier: Identifier = std::mem::transmute(found[4]);
        let set_enabled: SetEnabled = std::mem::transmute(found[5]);
        let list = get_all();
        if list.is_null() {
            return;
        }
        for i in 0..length(list) {
            let feature = get(list, i);
            let id = if feature.is_null() { std::ptr::null() } else { identifier(feature) };
            if !id.is_null() && CStr::from_ptr(id) == FEATURE {
                set_enabled(settings.to_glib_none().0, feature, 0);
                log::info!("webkit: {} off", FEATURE.to_string_lossy());
                break;
            }
        }
        unref(list);
    }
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

/// Whether the main window can be seen: not while minimised, closed to the
/// tray, or behind the mini player.
fn main_is_hidden(main: &WebviewWindow) -> bool {
    !main.is_visible().unwrap_or(true) || main.is_minimized().unwrap_or(false)
}

/// Follows whether the main window can be seen. Called as the window changes
/// (lib.rs) and wherever the app hides or shows it. When that changes:
/// - the page is told ("window:visibility"), so it stops drawing what nobody
///   sees (src/lib/visibility.ts): WebView2 does not tell it by itself;
/// - the native engine reports once a second instead of eight times
///   (audio::MAIN_HIDDEN);
/// - on Windows, WebView2 is asked to keep its memory low: it gives back what
///   it can, and takes it again as the window shows (elsewhere the system's
///   web view does this by itself).
pub fn memory_follow(app: &AppHandle) {
    use std::sync::atomic::{AtomicU8, Ordering};
    // 0: not told yet, 1: in view, 2: hidden.
    static TOLD: AtomicU8 = AtomicU8::new(0);
    let Some(main) = app.get_webview_window("main") else { return };
    let hidden = main_is_hidden(&main);
    let level = if hidden { 2 } else { 1 };
    if TOLD.swap(level, Ordering::AcqRel) == level {
        return;
    }
    crate::audio::MAIN_HIDDEN.store(hidden, Ordering::Relaxed);
    let _ = app.emit_to("main", "window:visibility", hidden);

    #[cfg(target_os = "windows")]
    let _ = main.with_webview(move |webview| {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
        };
        use windows_core::Interface;
        let target = if hidden { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
        // SAFETY: COM calls on the web view's own thread (with_webview runs
        // there); an older WebView2 without the interface is left as it is.
        unsafe {
            if let Ok(core) = webview.controller().CoreWebView2() {
                if let Ok(core) = core.cast::<ICoreWebView2_19>() {
                    let _ = core.SetMemoryUsageTargetLevel(target);
                }
            }
        }
    });
}

/// How long after the main window loses focus it is looked at again: longer
/// than the minimise animation (about half a second on macOS).
const FOLLOW_AGAIN_AFTER: std::time::Duration = std::time::Duration::from_millis(700);

/// The main window lost focus: `memory_follow` again a moment later. On macOS
/// minimising sends no event of its own (tao has none), and when focus goes
/// the window is not minimised yet, so without this a minimised Beatra went on
/// as if it were seen (the engine reporting eight times a second, the page
/// drawing). Elsewhere it changes nothing (the minimise was already seen).
/// Only the last of several focus changes in a row looks again, and the look
/// runs on the main thread, where the window's state is read directly.
pub fn memory_follow_later(app: &AppHandle) {
    use std::sync::atomic::{AtomicU64, Ordering};
    static SEQ: AtomicU64 = AtomicU64::new(0);
    let seq = SEQ.fetch_add(1, Ordering::AcqRel) + 1;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(FOLLOW_AGAIN_AFTER).await;
        if SEQ.load(Ordering::Acquire) != seq {
            return;
        }
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || memory_follow(&handle));
    });
}

/// The page asks, as it starts, whether its window can be seen (it is told of
/// every change after that by "window:visibility").
#[tauri::command]
pub fn main_hidden(app: AppHandle) -> bool {
    app.get_webview_window("main").is_some_and(|main| main_is_hidden(&main))
}

/// A mini player put away is closed once it has stayed hidden this long: its
/// web view holds tens of megabytes, and making a new one takes a moment only.
const MINI_CLOSE_AFTER: std::time::Duration = std::time::Duration::from_secs(10);

/// The mini player was just hidden: its window goes after MINI_CLOSE_AFTER,
/// unless it was shown again meanwhile. Not at once: the call that hid it may
/// come from the mini player itself, and its answer must still reach it.
pub fn close_mini_later(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(MINI_CLOSE_AFTER).await;
        if let Some(mini) = app.get_webview_window("mini") {
            if !mini.is_visible().unwrap_or(true) {
                let _ = mini.destroy();
            }
        }
    });
}

/// Show the mini player in the corner and tuck the main window away, or the reverse.
pub fn toggle_mini(app: &AppHandle) -> AppResult<()> {
    if let Some(mini) = app.get_webview_window("mini") {
        if mini.is_visible().unwrap_or(false) {
            remember_mini(app, &mini);
            mini.hide()?;
            close_mini_later(app);
            show_main(app);
        } else {
            place_mini(app, &mini);
            mini.show()?;
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.hide();
            }
            memory_follow(app);
        }
        return Ok(());
    }

    let settings = app.state::<AppState>().settings.get();
    let (on_top, theme) = (settings.mini_on_top, window_theme(&settings.theme));
    let builder = WebviewWindowBuilder::new(app, "mini", WebviewUrl::App("mini.html".into()))
        .title(mini_title(&load_tray_labels(app)))
        .inner_size(380.0, 112.0)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .decorations(false)
        .always_on_top(on_top)
        .skip_taskbar(true)
        .visible(false)
        .theme(theme)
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
    let builder = builder.background_color(solid(theme.unwrap_or(tauri::Theme::Dark))).shadow(windows_11());
    #[cfg(target_os = "linux")]
    let builder = builder.background_color(solid(theme.unwrap_or(tauri::Theme::Dark)));

    let mini = builder.build()?;
    paint_solid(&mini);
    follow_system_theme(&mini);
    place_mini(app, &mini);
    mini.show()?;
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.hide();
    }
    memory_follow(app);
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
    // In the app's language from the first moment: the labels the page sent
    // last time (English the very first time, until the page sends them).
    let labels = load_tray_labels(app);
    let text = |id: &str| menu_text(&tray_text(&labels, id));
    let now = MenuItem::with_id(app, "now", text("idle"), false, None::<&str>)?;
    let toggle = MenuItem::with_id(app, "toggle", text("toggle"), true, None::<&str>)?;
    let next = MenuItem::with_id(app, "next", text("next"), true, None::<&str>)?;
    let previous = MenuItem::with_id(app, "previous", text("previous"), true, None::<&str>)?;
    let like = MenuItem::with_id(app, "like", text("like"), false, None::<&str>)?;
    let shuffle = CheckMenuItem::with_id(app, "shuffle", text("shuffle"), true, false, None::<&str>)?;
    let repeat = CheckMenuItem::with_id(app, "repeat", text("repeat"), true, false, None::<&str>)?;
    let show = MenuItem::with_id(app, "show", text("show"), true, None::<&str>)?;
    let mini = MenuItem::with_id(app, "mini", text("mini"), true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", text("quit"), true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &now,
            &PredefinedMenuItem::separator(app)?,
            &toggle,
            &next,
            &previous,
            &like,
            &shuffle,
            &repeat,
            &PredefinedMenuItem::separator(app)?,
            &show,
            &mini,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;
    app.manage(Tray {
        labels: Mutex::new(labels),
        song: Mutex::new(TraySong::default()),
        plain: vec![toggle, next, previous, show, mini, quit],
        now,
        like,
        shuffle,
        repeat,
    });
    let icon = tauri::image::Image::from_bytes(include_bytes!("../icons/tray.png"))?;
    let builder = TrayIconBuilder::with_id("beatra");
    // macOS draws the menu-bar icon as a template (it follows light/dark mode).
    #[cfg(target_os = "macos")]
    let builder = builder.icon_templated(icon);
    #[cfg(not(target_os = "macos"))]
    let builder = builder.icon(icon);
    // Flatpak: the tray host (outside the sandbox) reads the icon from a file.
    // The default place, $XDG_RUNTIME_DIR/tray-icon, exists only inside the
    // sandbox; $XDG_RUNTIME_DIR/app/<app id> is the one folder there that the
    // host sees at the same path.
    #[cfg(target_os = "linux")]
    let builder = match (std::env::var("FLATPAK_ID"), std::env::var_os("XDG_RUNTIME_DIR")) {
        (Ok(id), Some(run)) if !id.is_empty() && !id.contains('/') && id != ".." => {
            builder.temp_dir_path(std::path::Path::new(&run).join("app").join(id).join("tray-icon"))
        }
        _ => builder,
    };
    builder
        .tooltip("Beatra")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            // The player in the main window does these (player.ts, "controls:action").
            id @ ("toggle" | "next" | "previous" | "like" | "shuffle" | "repeat") => {
                // A check item ticks itself when clicked; the tick follows the
                // player's answer instead (see `tray_now_playing`).
                if matches!(id, "shuffle" | "repeat") {
                    if let Some(tray) = app.try_state::<Tray>() {
                        tray.refresh();
                    }
                }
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

// ── the tray menu's text ─────────────────────────────────────────────────────

/// The tray menu's labels and their English text (until the page sends its own).
const TRAY_LABELS: &[(&str, &str)] = &[
    ("idle", "Nothing playing"),
    ("toggle", "Play / Pause"),
    ("next", "Next"),
    ("previous", "Previous"),
    ("like", "Like"),
    ("unlike", "Remove from Liked"),
    ("shuffle", "Shuffle"),
    ("repeat", "Repeat"),
    ("repeatOne", "Repeat one"),
    ("show", "Show Beatra"),
    ("mini", "Mini Player"),
    ("quit", "Quit Beatra"),
];

fn tray_text(labels: &HashMap<String, String>, id: &str) -> String {
    labels
        .get(id)
        .cloned()
        .or_else(|| TRAY_LABELS.iter().find(|(k, _)| *k == id).map(|(_, v)| v.to_string()))
        .unwrap_or_default()
}

/// Only the known labels, each a short line of text.
fn clean_labels(labels: HashMap<String, String>) -> HashMap<String, String> {
    labels
        .into_iter()
        .filter(|(k, _)| TRAY_LABELS.iter().any(|(id, _)| id == k))
        .filter_map(|(k, v)| {
            let clean: String = v.chars().filter(|c| !c.is_control()).take(60).collect();
            let clean = clean.trim().to_string();
            (!clean.is_empty()).then_some((k, clean))
        })
        .collect()
}

/// Text from outside the app (a song's title) as menu text: `&` marks a
/// keyboard shortcut in menus, so it is doubled to show as itself.
fn menu_text(text: &str) -> String {
    text.replace('&', "&&")
}

/// "Title — Artist", kept to a line.
fn song_line(title: &str, artist: Option<&str>) -> String {
    const MAX: usize = 64;
    let title = title.trim();
    let line = match artist.map(str::trim).filter(|a| !a.is_empty()) {
        Some(artist) => format!("{title} — {artist}"),
        None => title.to_string(),
    };
    let line: String = line.chars().filter(|c| !c.is_control()).collect();
    if line.chars().count() > MAX {
        format!("{}…", line.chars().take(MAX - 1).collect::<String>().trim_end())
    } else {
        line
    }
}

/// The mini player window's title (the taskbar, Alt+Tab), in the app's language.
fn mini_title(labels: &HashMap<String, String>) -> String {
    format!("Beatra — {}", tray_text(labels, "mini"))
}

fn tray_labels_file(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("tray-labels.json"))
}

fn load_tray_labels(app: &AppHandle) -> HashMap<String, String> {
    tray_labels_file(app)
        .and_then(|p| std::fs::read(p).ok())
        .and_then(|b| serde_json::from_slice::<HashMap<String, String>>(&b).ok())
        .map(clean_labels)
        .unwrap_or_default()
}

/// What the tray shows about the song (from the player's report, controls.rs).
#[derive(Debug, Clone, Default, PartialEq)]
pub struct TraySong {
    /// "Title — Artist"; none when nothing is playing.
    pub line: Option<String>,
    pub liked: Option<bool>,
    pub shuffle: bool,
    /// "off", "all" or "one".
    pub repeat: String,
}

/// The tray menu, so its text can follow the app's language and the song.
pub struct Tray {
    labels: Mutex<HashMap<String, String>>,
    song: Mutex<TraySong>,
    /// Items whose text is just their label (their id is the label's).
    plain: Vec<MenuItem<tauri::Wry>>,
    now: MenuItem<tauri::Wry>,
    like: MenuItem<tauri::Wry>,
    shuffle: CheckMenuItem<tauri::Wry>,
    repeat: CheckMenuItem<tauri::Wry>,
}

impl Tray {
    fn refresh(&self) {
        let (Ok(labels), Ok(song)) = (self.labels.lock(), self.song.lock()) else { return };
        let text = |id: &str| menu_text(&tray_text(&labels, id));
        for item in &self.plain {
            let _ = item.set_text(text(item.id().as_ref()));
        }
        let _ = self.now.set_text(song.line.as_deref().map(menu_text).unwrap_or_else(|| text("idle")));
        // Nothing to like when nothing plays.
        let _ = self.like.set_text(text(if song.liked == Some(true) { "unlike" } else { "like" }));
        let _ = self.like.set_enabled(song.line.is_some());
        let _ = self.shuffle.set_checked(song.shuffle);
        let _ = self.repeat.set_text(text(if song.repeat == "one" { "repeatOne" } else { "repeat" }));
        let _ = self.repeat.set_checked(song.repeat == "all" || song.repeat == "one");
    }
}

/// The song and the player's modes, from the player's report (controls_update).
pub fn tray_now_playing(app: &AppHandle, title: &str, artist: Option<&str>, stopped: bool, liked: Option<bool>, shuffle: Option<bool>, repeat: Option<&str>) {
    let Some(tray) = app.try_state::<Tray>() else { return };
    let next = {
        let Ok(song) = tray.song.lock() else { return };
        TraySong {
            line: (!stopped && !title.trim().is_empty()).then(|| song_line(title, artist)),
            liked,
            // Pages that don't send the modes leave them as they were.
            shuffle: shuffle.unwrap_or(song.shuffle),
            repeat: match repeat {
                Some(r @ ("off" | "all" | "one")) => r.to_string(),
                _ if song.repeat.is_empty() => "off".into(),
                _ => song.repeat.clone(),
            },
        }
    };
    {
        let Ok(mut song) = tray.song.lock() else { return };
        if *song == next {
            return;
        }
        *song = next;
    }
    tray.refresh();
}

// ── commands ─────────────────────────────────────────────────────────────────

/// Focus mode put the main window in full screen (it was not already), so
/// leaving focus mode takes it out again.
static FOCUS_MADE_FULLSCREEN: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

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
                window.hide()?;
                memory_follow(&app);
            } else {
                app.exit(0)
            }
        }
        ("main", "quit") => app.exit(0),
        // Focus mode (src/ui/FocusMode.tsx): full screen while it is open. A
        // window that was full screen already stays so when it closes.
        ("main", "fullscreen_on") => {
            if !window.is_fullscreen()? {
                window.set_fullscreen(true)?;
                FOCUS_MADE_FULLSCREEN.store(true, std::sync::atomic::Ordering::Relaxed);
            }
        }
        ("main", "fullscreen_off") => {
            if FOCUS_MADE_FULLSCREEN.swap(false, std::sync::atomic::Ordering::Relaxed) && window.is_fullscreen()? {
                window.set_fullscreen(false)?;
            }
        }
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
    // "sync": the mini player just opened (or showed again) and asks for the current state;
    // "bye": it was hidden, and the main window stops sending it the state.
    const ALLOWED: &[&str] = &["toggle", "play", "pause", "next", "previous", "seek", "like", "sync", "bye"];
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

/// One notification for new releases of followed artists (src/lib/releases.ts),
/// in the app's language: the page sends the words. Shown even while the window
/// is in front: it says something the page does not, and comes at most every few hours.
#[tauri::command(async)]
pub fn notify_releases(app: AppHandle, title: String, body: String) -> AppResult<()> {
    let state = app.state::<AppState>();
    if !state.settings.get().release_notifications {
        return Ok(());
    }
    let clean = |s: &str, max: usize| -> String { s.chars().filter(|c| !c.is_control()).take(max).collect::<String>().trim().to_string() };
    let (title, body) = (clean(&title, 120), clean(&body, 300));
    if title.is_empty() {
        return Err(AppError::InvalidInput);
    }
    let _ = app.notification().builder().title(title).body(body).show();
    Ok(())
}

/// Open a link in the system browser — https only, and only to places the app links to.
#[tauri::command]
pub async fn open_external(app: AppHandle, url: String) -> AppResult<()> {
    // exportify.net and www.spotify.com: Import playlist's help on getting a Spotify export.
    const HOSTS: &[&str] = &["beatra.app", "www.beatra.app", "github.com", "discord.com", "www.youtube.com", "music.youtube.com", "exportify.net", "www.spotify.com"];
    let parsed = url::Url::parse(&url).map_err(|_| AppError::InvalidInput)?;
    let host_ok = parsed.host_str().map(|h| HOSTS.contains(&h)).unwrap_or(false);
    if parsed.scheme() != "https" || !host_ok || !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(AppError::Forbidden);
    }
    if crate::browser::open(&app, &parsed).await {
        Ok(())
    } else {
        Err(AppError::NoBrowser)
    }
}

/// The tray menu in the app's language (the web view sends its own strings).
/// Kept on disk too, so the next start's menu is in that language at once.
#[tauri::command(async)]
pub fn tray_labels(app: AppHandle, labels: HashMap<String, String>) -> AppResult<()> {
    if labels.len() > 64 {
        return Err(AppError::InvalidInput);
    }
    let labels = clean_labels(labels);
    let Some(tray) = app.try_state::<Tray>() else { return Ok(()) };
    let changed = {
        let mut current = tray.labels.lock().map_err(|_| AppError::Internal)?;
        // Labels a page leaves out keep what they were.
        let mut merged = current.clone();
        merged.extend(labels);
        let changed = merged != *current;
        *current = merged;
        changed.then(|| current.clone())
    };
    let Some(saved) = changed else { return Ok(()) };
    tray.refresh();
    if let Some(mini) = app.get_webview_window("mini") {
        let _ = mini.set_title(&mini_title(&saved));
    }
    if let Some(path) = tray_labels_file(&app) {
        let bytes = serde_json::to_vec_pretty(&saved).map_err(|_| AppError::Internal)?;
        let tmp = path.with_extension("json.tmp");
        if let Err(e) = std::fs::write(&tmp, bytes).and_then(|()| std::fs::rename(&tmp, &path)) {
            log::warn!("tray labels not kept: {e}");
        }
    }
    Ok(())
}

#[cfg(test)]
mod tray_tests {
    use super::*;

    #[test]
    fn labels_and_song_lines() {
        let labels = clean_labels(HashMap::from([
            ("next".to_string(), "  Sonraki\n ".to_string()),
            ("evil".to_string(), "x".to_string()),
            ("quit".to_string(), " ".to_string()),
            ("like".to_string(), "B".repeat(100)),
        ]));
        assert_eq!(labels.get("next").map(String::as_str), Some("Sonraki"));
        assert!(!labels.contains_key("evil") && !labels.contains_key("quit"));
        assert_eq!(labels["like"].chars().count(), 60);
        // Missing ones are English.
        assert_eq!(tray_text(&labels, "quit"), "Quit Beatra");
        assert_eq!(song_line("Song", Some("Artist")), "Song — Artist");
        assert_eq!(song_line(" Song ", Some(" ")), "Song");
        assert_eq!(song_line("Song\u{7}", None), "Song");
        let long = song_line(&"a".repeat(100), Some("b"));
        assert!(long.ends_with('…') && long.chars().count() == 64);
        assert_eq!(menu_text("Simon & Garfunkel"), "Simon && Garfunkel");
    }
}

/// The languages the operating system is set to, most preferred first. The web
/// view's own navigator.languages can't be relied on for this (WKWebView reports
/// the app bundle's languages, WebKitGTK the process locale).
#[tauri::command(async)]
pub fn system_locales() -> Vec<String> {
    sys_locale::get_locales().take(8).filter(|l| l.len() <= 35).collect()
}

/// The hidden windows (resolver, attestation, last-resort player): each page
/// load goes to the troubleshooting log, so a page that never starts shows
/// there. URLs keep their scheme, host and path only (devlog::redact).
pub fn hidden_page_log(window: &WebviewWindow, payload: &tauri::webview::PageLoadPayload<'_>) {
    let event = match payload.event() {
        tauri::webview::PageLoadEvent::Started => "loading",
        tauri::webview::PageLoadEvent::Finished => "loaded",
    };
    log::info!("{} window: {event} {}", window.label(), crate::devlog::redact(payload.url().as_str()));
}

/// Linux, for troubleshooting only: with BEATRA_WEBVIEW_CONSOLE=1 in the
/// environment, a hidden window's console (its errors included) is written
/// to the app's standard output, where a page that fails before it can
/// reach the app still shows.
pub fn hidden_console_to_stdout(window: &WebviewWindow) {
    #[cfg(target_os = "linux")]
    if std::env::var_os("BEATRA_WEBVIEW_CONSOLE").is_some_and(|v| v == "1") {
        let _ = window.with_webview(|webview| {
            use webkit2gtk::{SettingsExt, WebViewExt};
            if let Some(settings) = webview.inner().settings() {
                settings.set_enable_write_console_messages_to_stdout(true);
            }
        });
    }
    #[cfg(not(target_os = "linux"))]
    let _ = window;
}
