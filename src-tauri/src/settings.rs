use std::path::PathBuf;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_autostart::ManagerExt;

use crate::error::{AppError, AppResult};
use crate::AppState;

/// User preferences, stored as JSON in the app's config directory. Nothing
/// secret lives here (the sign-in is in the OS keychain).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// "auto" follows the system language.
    pub language: String,
    pub close_to_tray: bool,
    pub notifications: bool,
    pub launch_at_login: bool,
    /// 0 = off (gapless); 1..=12 seconds of crossfade.
    pub crossfade_sec: u8,
    /// Turn loud songs down to a common level, like YouTube does.
    pub normalize: bool,
    pub eq_enabled: bool,
    pub eq_preset: String,
    /// Gain in dB for 32, 64, 125, 250, 500, 1k, 2k, 4k, 8k, 16k Hz.
    pub eq_bands: [f32; 10],
    pub volume: f32,
    /// Upper bound for the offline cache.
    pub cache_limit_mb: u64,
    pub mini_on_top: bool,
    /// Download and install new versions by themselves (on by default).
    pub auto_update: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            language: "auto".into(),
            // Many Linux desktops (stock GNOME) show no tray icon: there, closing
            // to the tray would leave no way back to the window.
            close_to_tray: !cfg!(target_os = "linux"),
            notifications: true,
            launch_at_login: false,
            crossfade_sec: 0,
            normalize: true,
            eq_enabled: false,
            eq_preset: "flat".into(),
            eq_bands: [0.0; 10],
            volume: 0.8,
            cache_limit_mb: 2048,
            mini_on_top: true,
            auto_update: true,
        }
    }
}

impl Settings {
    /// Clamp everything into its valid range; a hand-edited file can never break the app.
    fn sanitized(mut self) -> Self {
        // The 30 languages of the Beatra website and bot (src/lib/i18n.ts).
        let languages = [
            "auto", "en", "tr", "de", "fr", "es", "it", "pt", "ru", "uk", "pl", "nl", "sv", "no", "da", "fi", "ro", "ja", "ko", "zh-CN",
            "zh-TW", "id", "ms", "fil", "vi", "th", "hi", "bn", "ur", "ar", "fa",
        ];
        if !languages.contains(&self.language.as_str()) {
            self.language = "auto".into();
        }
        self.crossfade_sec = self.crossfade_sec.min(12);
        for band in self.eq_bands.iter_mut() {
            *band = if band.is_finite() { band.clamp(-12.0, 12.0) } else { 0.0 };
        }
        if self.eq_preset.len() > 32 || !self.eq_preset.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
            self.eq_preset = "custom".into();
        }
        self.volume = if self.volume.is_finite() { self.volume.clamp(0.0, 1.0) } else { 0.8 };
        self.cache_limit_mb = self.cache_limit_mb.clamp(256, 51_200);
        self
    }
}

pub struct SettingsStore {
    path: PathBuf,
    current: Mutex<Settings>,
}

impl SettingsStore {
    pub fn load(app: &AppHandle) -> Self {
        let dir = app
            .path()
            .app_config_dir()
            .unwrap_or_else(|_| std::env::temp_dir().join("beatra-desktop"));
        let _ = std::fs::create_dir_all(&dir);
        let path = dir.join("settings.json");
        let current = std::fs::read(&path)
            .ok()
            .and_then(|bytes| serde_json::from_slice::<Settings>(&bytes).ok())
            .unwrap_or_default()
            .sanitized();
        Self { path, current: Mutex::new(current) }
    }

    pub fn get(&self) -> Settings {
        self.current.lock().map(|s| s.clone()).unwrap_or_default()
    }

    fn save(&self, settings: &Settings) -> AppResult<()> {
        let bytes = serde_json::to_vec_pretty(settings).map_err(|_| AppError::Internal)?;
        let tmp = self.path.with_extension("json.tmp");
        std::fs::write(&tmp, bytes)?;
        std::fs::rename(&tmp, &self.path)?;
        Ok(())
    }
}

#[tauri::command]
pub fn settings_get(state: State<'_, AppState>) -> Settings {
    state.settings.get()
}

/// Merge a partial update (only known keys), validate, persist, apply.
#[tauri::command]
pub fn settings_set(app: AppHandle, state: State<'_, AppState>, patch: Value) -> AppResult<Settings> {
    let Value::Object(patch) = patch else { return Err(AppError::InvalidInput) };
    let before = state.settings.get();
    let mut merged = serde_json::to_value(&before).map_err(|_| AppError::Internal)?;
    if let Value::Object(ref mut map) = merged {
        for (key, value) in patch {
            if map.contains_key(&key) {
                map.insert(key, value);
            }
        }
    }
    let next: Settings = serde_json::from_value::<Settings>(merged).map_err(|_| AppError::InvalidInput)?.sanitized();

    {
        let mut current = state.settings.current.lock().map_err(|_| AppError::Internal)?;
        *current = next.clone();
    }
    state.settings.save(&next)?;

    if next.launch_at_login != before.launch_at_login {
        let autostart = app.autolaunch();
        let result = if next.launch_at_login { autostart.enable() } else { autostart.disable() };
        if let Err(err) = result {
            log::warn!("autostart change failed: {err}");
        }
    }
    if next.cache_limit_mb != before.cache_limit_mb {
        state.media.set_limit(next.cache_limit_mb * 1024 * 1024);
    }
    if next.mini_on_top != before.mini_on_top {
        if let Some(mini) = app.get_webview_window("mini") {
            let _ = mini.set_always_on_top(next.mini_on_top);
        }
    }
    Ok(next)
}
