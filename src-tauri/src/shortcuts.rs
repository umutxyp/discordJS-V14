//! Settings → General → Global shortcuts: a fixed set of system-wide keys
//! for the player, off by default (they work while another app is in front,
//! so they are the listener's to turn on). Registered here in Rust; the web
//! view can't register keys of its own (the plugin's commands are granted to
//! no window).
//!
//! Windows and Linux: Ctrl+Alt with Space and the arrow keys only. Ctrl+Alt
//! is AltGr there, which types letters on many keyboards (ł, @, €…): a
//! letter would take that character away from every other app.

use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutEvent, ShortcutState};

/// Like and Show/Hide: L and B on a Mac (⌃⌥ types nothing there), ↑ and ↓ elsewhere.
#[cfg(target_os = "macos")]
const LIKE: Code = Code::KeyL;
#[cfg(not(target_os = "macos"))]
const LIKE: Code = Code::ArrowUp;
#[cfg(target_os = "macos")]
const SHOW: Code = Code::KeyB;
#[cfg(not(target_os = "macos"))]
const SHOW: Code = Code::ArrowDown;

/// What each key does: a `controls:action` for the main window, or "show".
const ACTIONS: [(&str, Code); 5] = [("toggle", Code::Space), ("next", Code::ArrowRight), ("previous", Code::ArrowLeft), ("like", LIKE), ("show", SHOW)];

/// Control+Alt everywhere (⌃⌥ on a Mac: ⌘⌥Space is Finder's search, and ⌘
/// shortcuts belong to the app in front).
fn shortcut(code: Code) -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), code)
}

/// The keys as the system writes them, for Settings.
fn label(code: Code) -> String {
    let key = match code {
        Code::Space => "Space",
        Code::ArrowRight => "→",
        Code::ArrowLeft => "←",
        Code::ArrowUp => "↑",
        Code::ArrowDown => "↓",
        Code::KeyL => "L",
        Code::KeyB => "B",
        _ => "?",
    };
    if cfg!(target_os = "macos") {
        format!("⌃⌥{key}")
    } else {
        format!("Ctrl+Alt+{key}")
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyStatus {
    action: &'static str,
    keys: String,
    /// Registered and working. False while off, or when another app (or the
    /// system) already has these keys.
    registered: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutsStatus {
    /// This system can have them at all (not on a Wayland session).
    supported: bool,
    enabled: bool,
    keys: Vec<KeyStatus>,
}

/// What was registered last (also keeps two changes from running at once).
static STATUS: Mutex<Option<ShortcutsStatus>> = Mutex::new(None);

/// Wayland gives no app keys of the whole desktop; X11's (what the plugin
/// uses) then only work while one of the desktop's X11 windows is in front.
fn supported() -> bool {
    if !cfg!(target_os = "linux") {
        return true;
    }
    let wayland = std::env::var("XDG_SESSION_TYPE").is_ok_and(|v| v.eq_ignore_ascii_case("wayland")) || std::env::var_os("WAYLAND_DISPLAY").is_some();
    !wayland
}

fn off_status(enabled: bool) -> ShortcutsStatus {
    ShortcutsStatus {
        supported: supported(),
        enabled,
        keys: ACTIONS.iter().map(|(action, code)| KeyStatus { action, keys: label(*code), registered: false }).collect(),
    }
}

/// The plugin, with the one handler for all the keys.
pub fn plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri_plugin_global_shortcut::Builder::new().with_handler(on_key).build()
}

fn on_key(app: &AppHandle, pressed: &Shortcut, event: ShortcutEvent) {
    if event.state() != ShortcutState::Pressed {
        return;
    }
    let Some((action, _)) = ACTIONS.iter().find(|(_, code)| shortcut(*code) == *pressed) else { return };
    log::info!("global shortcut: {action}");
    match *action {
        "show" => toggle_main(app),
        action => {
            let _ = app.emit_to("main", "controls:action", serde_json::json!({ "action": action, "value": null }));
        }
    }
}

/// Show/Hide: brings Beatra to the front, or hides it when it already is.
fn toggle_main(app: &AppHandle) {
    let Some(main) = app.get_webview_window("main") else { return };
    let in_front = main.is_visible().unwrap_or(false) && !main.is_minimized().unwrap_or(false) && main.is_focused().unwrap_or(false);
    if in_front && crate::windows::can_hide() {
        let _ = main.hide();
        crate::windows::memory_follow(app);
    } else {
        crate::controls::show_main(app);
    }
}

/// Turns the keys on or off, and says which ones work. Blocks until the
/// system answered, so never on the main thread (registering runs there).
pub fn apply(app: &AppHandle, on: bool) -> ShortcutsStatus {
    let mut status = match STATUS.lock() {
        Ok(s) => s,
        Err(poisoned) => poisoned.into_inner(),
    };
    let manager = app.global_shortcut();
    // Start from nothing: what is registered is exactly what `on` says.
    if let Err(e) = manager.unregister_all() {
        log::warn!("global shortcuts: unregistering failed: {e}");
    }
    let mut next = off_status(on);
    if on && next.supported {
        for key in next.keys.iter_mut() {
            let Some((_, code)) = ACTIONS.iter().find(|(a, _)| *a == key.action) else { continue };
            match manager.register(shortcut(*code)) {
                Ok(()) => key.registered = true,
                Err(e) => log::warn!("global shortcut {} ({}) unavailable: {e}", key.keys, key.action),
            }
        }
        let n = next.keys.iter().filter(|k| k.registered).count();
        log::info!("global shortcuts on: {n} of {} registered", next.keys.len());
    } else if on {
        log::info!("global shortcuts: not available on this desktop (Wayland)");
    }
    *status = Some(next.clone());
    next
}

/// At start-up: the keys, when the listener turned them on (off the main thread).
pub fn init(app: &AppHandle) {
    if !app.state::<crate::AppState>().settings.get().global_shortcuts {
        return;
    }
    let app = app.clone();
    let _ = std::thread::Builder::new().name("global-shortcuts".into()).spawn(move || {
        apply(&app, true);
    });
}

/// Settings → General: turns the keys on or off (saved like any setting) and
/// says which of them work. Turning them on again tries the taken ones again.
/// On a blocking thread: the settings file is written (and flushed) here, and
/// a command marked async would run on the async runtime's workers instead.
#[tauri::command]
pub async fn global_shortcuts_set(app: AppHandle, on: bool) -> crate::error::AppResult<ShortcutsStatus> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<crate::AppState>();
        if state.settings.get().global_shortcuts == on {
            return Ok(apply(&app, on));
        }
        // settings_set registers or unregisters them (see `apply`).
        crate::settings::apply_patch(&app, serde_json::json!({ "globalShortcuts": on }))?;
        Ok(global_shortcuts_status(app.clone()))
    })
    .await
    .map_err(|_| crate::error::AppError::Internal)?
}

/// Settings → General: the keys and which of them work.
#[tauri::command(async)]
pub fn global_shortcuts_status(app: AppHandle) -> ShortcutsStatus {
    let enabled = app.state::<crate::AppState>().settings.get().global_shortcuts;
    match STATUS.lock().ok().and_then(|s| s.clone()) {
        Some(s) if s.enabled == enabled => s,
        _ => off_status(enabled),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn five_distinct_keys_with_control_and_alt() {
        let mut ids: Vec<u32> = ACTIONS.iter().map(|(_, c)| shortcut(*c).id()).collect();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), ACTIONS.len());
        for (action, code) in ACTIONS {
            let keys = label(code);
            assert!(!keys.contains('?'), "{action}: {keys}");
            // No letters with Ctrl+Alt outside macOS (AltGr types them).
            if !cfg!(target_os = "macos") {
                assert!(!matches!(code, Code::KeyL | Code::KeyB), "{action}");
            }
        }
        let actions: Vec<&str> = ACTIONS.iter().map(|(a, _)| *a).collect();
        assert_eq!(actions, ["toggle", "next", "previous", "like", "show"]);
    }
}
