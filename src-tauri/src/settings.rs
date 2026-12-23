use std::path::PathBuf;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Manager};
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
    /// A notification for each song that starts (while the window is not in
    /// front); off by default since 0.3.16 (settings_version 5): a pop-up at
    /// every song is more than most listeners want.
    pub notifications: bool,
    /// A notification when artists the listener follows put out something new
    /// (src/lib/releases.ts); on by default.
    pub release_notifications: bool,
    pub launch_at_login: bool,
    /// 0 = off (gapless); 1..=12 seconds of crossfade.
    pub crossfade_sec: u8,
    /// Turn loud songs down to a common level, like YouTube does.
    pub normalize: bool,
    /// On by default since 0.3.16 (settings_version 4; an equalizer that is on
    /// but flat changes nothing: src/player/dsp.ts, eqPreampDb); the player bar's quick
    /// equalizer (src/ui/QuickEq.tsx) and Settings → Audio both set it.
    pub eq_enabled: bool,
    pub eq_preset: String,
    /// Gain in dB for 32, 64, 125, 250, 500, 1k, 2k, 4k, 8k, 16k Hz.
    pub eq_bands: [f32; 10],
    /// The sound effect after the equalizer (audio/fx.rs, src/player/dsp-fx.ts):
    /// one of FX_MODES, "off" by default. Played only when the plan includes
    /// effects (the page decides; the choice stays saved either way).
    pub fx_mode: String,
    /// How strong the effect is: a whole number 0..=100, 60 by default.
    pub fx_amount: f32,
    /// Perceived volume 0..1 (squared on the way out). Full by default: with
    /// loudness correction on, songs then play at the streaming reference level
    /// and the system volume does the rest; the limiter keeps peaks under -1 dBFS.
    pub volume: f32,
    /// Upper bound for the offline cache.
    pub cache_limit_mb: u64,
    pub mini_on_top: bool,
    /// Download and install new versions by themselves (on by default).
    pub auto_update: bool,
    /// Shows the diagnostic log in Settings (the log itself is always kept, in memory).
    pub developer_mode: bool,
    /// Shows the song on the listener's Discord profile (discord.rs); on by default.
    pub discord_presence: bool,
    /// Discord shows the title, artist and cover of the listener's own files
    /// too; off by default, when Discord says only that they are listening to
    /// their own music (controls.rs, `discord_song`).
    pub discord_own_files: bool,
    /// Settings → Audio → Output: the device's id as cpal writes it
    /// ("<host>:<device>"). None plays on the system's default and follows it
    /// as it changes. A chosen device that is unplugged is kept: the default
    /// plays meanwhile, and the music moves back when it returns (audio/output.rs).
    pub output_device: Option<String>,
    /// System-wide keys for play/pause, next, previous, like and show/hide
    /// (shortcuts.rs). Off by default: they work even while another app is in front.
    pub global_shortcuts: bool,
    /// Which one-time changes of defaults this file has had (0 = written by 0.1.0-0.1.2).
    #[serde(default)]
    pub settings_version: u32,
    // ── Appearance (src/lib/theme.ts; the window's side in windows.rs) ──
    /// "system" (follows the computer's appearance; the default for a new
    /// install), "dark" or "light". A settings file from before the choice
    /// existed keeps the dark look it always had (`theme_before_choice`).
    #[serde(default = "theme_before_choice")]
    pub theme: String,
    /// The accent: a preset's id (src/lib/theme-core.ts ACCENTS) or "artwork",
    /// the colour of the playing song's cover.
    pub accent: String,
    /// Shorter song rows.
    pub compact_lists: bool,
    /// How the big cover in Now Playing moves: "still", "pulse" (with the
    /// beat; the default), "glow" (a halo in its colours, with the beat) or
    /// "vinyl" (turns like a record while playing). src/ui/coverMotion.ts.
    pub cover_motion: String,

    // ── Integrations: ListenBrainz and the now playing file ──
    /// Send listens to ListenBrainz (listenbrainz.rs); off by default. The
    /// token is in the OS keychain, never in this file.
    pub listenbrainz_enabled: bool,
    /// Scrobble to Last.fm through Beatra's server (lastfm.rs) once the account
    /// is connected there; on by default, as connecting is asking for it.
    pub lastfm_enabled: bool,
    /// Write the song playing to files for streaming software (nowplaying_file.rs); off by default.
    pub now_playing_file_enabled: bool,
    /// The folder for those files, chosen with the system's folder picker
    /// (never set by the page: see settings_set).
    pub now_playing_dir: Option<String>,
    /// now-playing.txt's line: {title}, {artist} and {album} are filled in.
    pub now_playing_format: String,

    // ── Local files (local.rs) ──
    /// The music folders the listener picked (Settings → Local files), as
    /// canonical paths. Only the folder picker in Rust adds one: the page can
    /// read them but never set them (see settings_set).
    pub local_folders: Vec<String>,
}

/// The themes and accents the page knows (src/lib/theme-core.ts).
pub const THEMES: &[&str] = &["dark", "light", "system"];

/// The theme of a settings file written before Beatra had themes: it was dark.
fn theme_before_choice() -> String {
    "dark".into()
}
pub const ACCENTS: &[&str] = &["beatra", "purple", "pink", "red", "orange", "yellow", "green", "teal", "artwork"];
/// The ways the big cover in Now Playing can move (src/ui/coverMotion.ts).
pub const COVER_MOTIONS: &[&str] = &["still", "pulse", "glow", "vinyl"];
/// The sound effects (src/player/dsp-fx.ts FX_MODES).
pub const FX_MODES: &[&str] = &["off", "8d", "hall", "wide", "karaoke", "lofi", "nextroom"];
/// The effect amount of new installs (and of a file with a broken one).
const DEFAULT_FX_AMOUNT: f32 = 60.0;

/// The longest output device id kept (Windows' are about 60 characters).
pub const MAX_DEVICE_ID: usize = 512;

/// The current settings_version: 1 made 5 s of crossfade the default, 2
/// turned Show on Discord on, 3 made full volume the default, 4 turned the
/// equalizer on, 5 turned the song notifications off.
const SETTINGS_VERSION: u32 = 5;

/// The volume of new installs.
const DEFAULT_VOLUME: f32 = 1.0;
/// The volume every file had until 0.3.5, unless the listener moved the slider.
const OLD_DEFAULT_VOLUME: f32 = 0.8;

impl Default for Settings {
    fn default() -> Self {
        Self {
            language: "auto".into(),
            // Many Linux desktops (stock GNOME) show no tray icon: there, closing
            // to the tray would leave no way back to the window.
            close_to_tray: !cfg!(target_os = "linux"),
            notifications: false,
            release_notifications: true,
            launch_at_login: false,
            crossfade_sec: 5,
            normalize: true,
            eq_enabled: true,
            eq_preset: "flat".into(),
            eq_bands: [0.0; 10],
            fx_mode: "off".into(),
            fx_amount: DEFAULT_FX_AMOUNT,
            volume: DEFAULT_VOLUME,
            cache_limit_mb: 2048,
            mini_on_top: true,
            auto_update: true,
            developer_mode: false,
            discord_presence: true,
            discord_own_files: false,
            output_device: None,
            global_shortcuts: false,
            settings_version: SETTINGS_VERSION,
            theme: "system".into(),
            accent: "beatra".into(),
            compact_lists: false,
            cover_motion: "pulse".into(),
            listenbrainz_enabled: false,
            lastfm_enabled: true,
            now_playing_file_enabled: false,
            now_playing_dir: None,
            now_playing_format: crate::nowplaying_file::DEFAULT_FORMAT.into(),
            // Local files (local.rs)
            local_folders: Vec::new(),
        }
    }
}

impl Settings {
    /// Clamp everything into its valid range; a hand-edited file can never break the app.
    fn sanitized(mut self) -> Self {
        // Files from the first releases had crossfade off by default, and almost
        // nobody had changed it yet: they get the new default once. Setting it
        // back to 0 afterwards is kept.
        if self.settings_version < 1 {
            if self.crossfade_sec == 0 {
                self.crossfade_sec = 5;
            }
            self.settings_version = 1;
        }
        // Show on Discord came out off (0.3.0) and is on by default since: every
        // file gets it on once; turned off afterwards, it stays off.
        if self.settings_version < 2 {
            self.discord_presence = true;
            self.settings_version = 2;
        }
        // The volume was 80 % by default until 0.3.5 (about 4 dB under the
        // reference level). A file still at exactly that, the slider never
        // moved, gets the new default once; any other volume is the listener's.
        if self.settings_version < 3 {
            if self.volume == OLD_DEFAULT_VOLUME {
                self.volume = DEFAULT_VOLUME;
            }
            self.settings_version = 3;
        }
        // The equalizer was off by default until 0.3.15. Every file writes the
        // switch (serde writes every field), so a default "off" cannot be told
        // from a chosen one by the key alone; the bands can: a file still flat
        // (the bands never moved, or put back to flat) gets it on once, which
        // sounds exactly the same (every band at 0 dB and no preamp pass the
        // sound unchanged, as when it is off). A curve that was shaped and then switched off is the
        // listener's choice and stays off; so does "off" chosen afterwards.
        if self.settings_version < 4 {
            if !self.eq_enabled && self.eq_bands.iter().all(|b| *b == 0.0) {
                self.eq_enabled = true;
            }
            self.settings_version = 4;
        }
        // A notification at every song was on by default until 0.3.15, and
        // nearly everyone had it on only because of that: it goes off once.
        // Turned on again afterwards, it stays on.
        if self.settings_version < 5 {
            self.notifications = false;
            self.settings_version = 5;
        }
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
        if !FX_MODES.contains(&self.fx_mode.as_str()) {
            self.fx_mode = "off".into();
        }
        self.fx_amount = if self.fx_amount.is_finite() { self.fx_amount.clamp(0.0, 100.0).round() } else { DEFAULT_FX_AMOUNT };
        self.volume = if self.volume.is_finite() { self.volume.clamp(0.0, 1.0) } else { DEFAULT_VOLUME };
        self.cache_limit_mb = self.cache_limit_mb.clamp(256, 51_200);
        // An id as cpal writes it ("<host>:<device>"); anything else is the default.
        if self
            .output_device
            .as_ref()
            .is_some_and(|id| id.len() > MAX_DEVICE_ID || !id.contains(':') || id.trim() != id || id.chars().any(char::is_control))
        {
            self.output_device = None;
        }
        // Appearance: anything unknown is the default.
        if !THEMES.contains(&self.theme.as_str()) {
            self.theme = "system".into();
        }
        if !ACCENTS.contains(&self.accent.as_str()) {
            self.accent = "beatra".into();
        }
        if !COVER_MOTIONS.contains(&self.cover_motion.as_str()) {
            self.cover_motion = "pulse".into();
        }
        // Integrations: a template on one line, of at most 200 characters; an absolute folder.
        if !crate::nowplaying_file::format_ok(&self.now_playing_format) || self.now_playing_format.trim().is_empty() {
            self.now_playing_format = crate::nowplaying_file::DEFAULT_FORMAT.into();
        }
        if self.now_playing_dir.as_ref().is_some_and(|d| !crate::nowplaying_file::dir_ok(d)) {
            self.now_playing_dir = None;
        }
        // Local files (local.rs): absolute paths only, no duplicates, at most MAX_FOLDERS.
        let mut folders: Vec<String> = Vec::new();
        for folder in std::mem::take(&mut self.local_folders) {
            if crate::local::valid_folder_setting(&folder) && !folders.contains(&folder) && folders.len() < crate::local::MAX_FOLDERS {
                folders.push(folder);
            }
        }
        self.local_folders = folders;
        self
    }
}

pub struct SettingsStore {
    path: PathBuf,
    current: Mutex<Settings>,
    /// Held by every change from before it reads the settings until the file
    /// is written: two changes at once (a setting and a folder picked, say)
    /// then neither lose each other's update nor land on disk out of order.
    /// Taken before `current`, never while holding it.
    writing: Mutex<()>,
}

impl SettingsStore {
    pub fn load(app: &AppHandle) -> Self {
        let dir = app
            .path()
            .app_config_dir()
            .unwrap_or_else(|_| std::env::temp_dir().join("beatra-desktop"));
        let _ = std::fs::create_dir_all(&dir);
        let path = dir.join("settings.json");
        let current = match std::fs::read(&path) {
            Ok(bytes) => match serde_json::from_slice::<Settings>(&bytes) {
                Ok(settings) => settings,
                Err(e) => {
                    // A file that cannot be read (damaged, cut short) is kept
                    // aside as settings.json.bad (the last one only) before the
                    // defaults take over, so the next save does not silently
                    // write over the listener's choices.
                    let bad = path.with_extension("json.bad");
                    log::warn!("settings: the file could not be read ({e}); kept as settings.json.bad, defaults used");
                    if let Err(e) = std::fs::rename(&path, &bad) {
                        log::warn!("settings: could not keep the unreadable file aside: {e}");
                    }
                    Settings::default()
                }
            },
            Err(_) => Settings::default(),
        }
        .sanitized();
        Self { path, current: Mutex::new(current), writing: Mutex::new(()) }
    }

    pub fn get(&self) -> Settings {
        self.current.lock().map(|s| s.clone()).unwrap_or_default()
    }

    /// Changes the settings from Rust (the local folders: local.rs), saved at once.
    pub fn update(&self, change: impl FnOnce(&mut Settings)) -> AppResult<Settings> {
        let (_, next) = self.modify(|before| {
            let mut next = before.clone();
            change(&mut next);
            Ok(next)
        })?;
        Ok(next)
    }

    /// Reads, changes, keeps and writes the settings as one step: `change`
    /// gets the settings as they are and returns the new ones (sanitized
    /// here). Says what they were before and what they are now.
    fn modify(&self, change: impl FnOnce(&Settings) -> AppResult<Settings>) -> AppResult<(Settings, Settings)> {
        let _one_at_a_time = self.writing.lock().unwrap_or_else(|e| e.into_inner());
        let (before, next) = {
            let mut current = self.current.lock().map_err(|_| AppError::Internal)?;
            let before = current.clone();
            let next = change(&before)?.sanitized();
            *current = next.clone();
            (before, next)
        };
        // Written outside `current`, so reading the settings never waits on
        // the disk; `writing` keeps the saves in the order of the changes.
        self.save(&next)?;
        Ok((before, next))
    }

    fn save(&self, settings: &Settings) -> AppResult<()> {
        let bytes = serde_json::to_vec_pretty(settings).map_err(|_| AppError::Internal)?;
        crate::retry_queue::write_atomic(&self.path, &bytes)?;
        Ok(())
    }
}

#[tauri::command(async)]
pub fn settings_get(app: AppHandle) -> Settings {
    let state = app.state::<AppState>();
    state.settings.get()
}

/// Merge a partial update (only known keys), validate, persist, apply. On a
/// blocking thread: the file is written (and flushed to the disk) here, and a
/// command marked async would otherwise run on the async runtime's workers,
/// which the media:// and img:// answers share.
#[tauri::command]
pub async fn settings_set(app: AppHandle, patch: Value) -> AppResult<Settings> {
    tauri::async_runtime::spawn_blocking(move || apply_patch(&app, patch)).await.map_err(|_| AppError::Internal)?
}

pub(crate) fn apply_patch(app: &AppHandle, patch: Value) -> AppResult<Settings> {
    let state = app.state::<AppState>();
    let Value::Object(patch) = patch else { return Err(AppError::InvalidInput) };
    // Merged into the settings as they are at this moment, under the store's
    // locks: a change made meanwhile (a folder added, the now playing folder
    // picked, another settings_set) is never lost.
    let (before, next) = state.settings.modify(|before| {
        let mut merged = serde_json::to_value(before).map_err(|_| AppError::Internal)?;
        if let Value::Object(ref mut map) = merged {
            for (key, value) in patch {
                // The migration marker is the app's own, never the page's to set;
                // the now playing folder and the local music folders are set only by
                // Rust's folder pickers, so a page can never point Beatra's file
                // writes or reads somewhere else.
                if map.contains_key(&key) && key != "settingsVersion" && key != "nowPlayingDir" && key != "localFolders" {
                    map.insert(key, value);
                }
            }
        }
        serde_json::from_value::<Settings>(merged).map_err(|_| AppError::InvalidInput)
    })?;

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
    if next.discord_presence != before.discord_presence {
        crate::discord::set_enabled(next.discord_presence);
    }
    if next.output_device != before.output_device {
        if let Some(engine) = app.try_state::<crate::audio::AudioEngine>() {
            engine.set_output_device(next.output_device.clone());
        }
    }
    if next.global_shortcuts != before.global_shortcuts {
        let _ = crate::shortcuts::apply(app, next.global_shortcuts);
    }
    if next.theme != before.theme {
        crate::windows::apply_theme(app, &next.theme);
    }
    if next.listenbrainz_enabled != before.listenbrainz_enabled {
        crate::listenbrainz::enabled_changed(app, next.listenbrainz_enabled);
    }
    if next.lastfm_enabled != before.lastfm_enabled {
        crate::lastfm::enabled_changed(app, next.lastfm_enabled);
    }
    if next.mini_on_top != before.mini_on_top {
        if let Some(mini) = app.get_webview_window("mini") {
            let _ = mini.set_always_on_top(next.mini_on_top);
        }
    }
    Ok(next)
}

impl SettingsStore {
    /// The now playing folder, from the folder picker (nowplaying_file.rs).
    pub fn set_now_playing_dir(&self, dir: Option<String>) -> AppResult<Settings> {
        self.update(|next| next.now_playing_dir = dir)
    }
}

#[cfg(test)]
mod integrations {
    use super::Settings;

    #[test]
    fn off_by_default_and_checked() {
        let old: Settings = serde_json::from_str(r#"{"volume":0.5,"settingsVersion":3}"#).unwrap();
        let old = old.sanitized();
        assert!(!old.listenbrainz_enabled && !old.now_playing_file_enabled);
        // Last.fm sends only once connected (on the server), so its switch starts on.
        assert!(old.lastfm_enabled);
        assert_eq!((old.now_playing_dir, old.now_playing_format.as_str()), (None, "{artist} - {title}"));
        let bad: Settings = serde_json::from_str(r#"{"nowPlayingFormat":"a\nb","nowPlayingDir":"relative"}"#).unwrap();
        let bad = bad.sanitized();
        assert_eq!((bad.now_playing_dir, bad.now_playing_format.as_str()), (None, "{artist} - {title}"));
        let long = Settings { now_playing_format: "x".repeat(201), ..Settings::default() };
        assert_eq!(long.sanitized().now_playing_format, "{artist} - {title}");
        let own = Settings { now_playing_format: "♪ {title}".into(), ..Settings::default() };
        assert_eq!(own.sanitized().now_playing_format, "♪ {title}");
    }
}

#[cfg(test)]
mod crossfade_default {
    use super::{Settings, MAX_DEVICE_ID, SETTINGS_VERSION};

    #[test]
    fn new_and_old_files_get_five_seconds_once() {
        assert_eq!(Settings::default().sanitized().crossfade_sec, 5);
        // A file of 0.1.0-0.1.2: crossfade 0, no version.
        let old: Settings = serde_json::from_str(r#"{"crossfadeSec":0,"volume":0.5}"#).unwrap();
        let old = old.sanitized();
        assert_eq!((old.crossfade_sec, old.settings_version), (5, SETTINGS_VERSION));
        // Turned off again afterwards: stays off.
        let off: Settings = serde_json::from_str(r#"{"crossfadeSec":0,"settingsVersion":1}"#).unwrap();
        assert_eq!(off.sanitized().crossfade_sec, 0);
        // An old file with its own choice keeps it.
        let own: Settings = serde_json::from_str(r#"{"crossfadeSec":8}"#).unwrap();
        assert_eq!(own.sanitized().crossfade_sec, 8);
    }

    #[test]
    fn own_files_stay_off_discord_unless_turned_on() {
        assert!(!Settings::default().discord_own_files);
        let old: Settings = serde_json::from_str(r#"{"discordPresence":true,"settingsVersion":3}"#).unwrap();
        assert!(!old.sanitized().discord_own_files);
        let on: Settings = serde_json::from_str(r#"{"discordOwnFiles":true}"#).unwrap();
        assert!(on.sanitized().discord_own_files);
    }

    #[test]
    fn discord_presence_is_on_unless_turned_off() {
        assert!(Settings::default().discord_presence);
        // A file from before the option: on.
        let old: Settings = serde_json::from_str(r#"{"volume":0.5,"settingsVersion":1}"#).unwrap();
        assert!(old.sanitized().discord_presence);
        // Off as 0.3.0 left it: on, once.
        let v030: Settings = serde_json::from_str(r#"{"discordPresence":false,"settingsVersion":1}"#).unwrap();
        let v030 = v030.sanitized();
        assert_eq!((v030.discord_presence, v030.settings_version), (true, SETTINGS_VERSION));
        // Turned off since: stays off.
        let off: Settings = serde_json::from_str(r#"{"discordPresence":false,"settingsVersion":2}"#).unwrap();
        assert!(!off.sanitized().discord_presence);
    }

    #[test]
    fn output_device_and_shortcuts() {
        // Files from before the options: the default device, no system-wide keys.
        let old: Settings = serde_json::from_str(r#"{"volume":0.5,"settingsVersion":3}"#).unwrap();
        let old = old.sanitized();
        assert_eq!((old.output_device, old.global_shortcuts), (None, false));
        let chosen: Settings = serde_json::from_str(r#"{"outputDevice":"wasapi:{0.0.0.00000000}.{abc}","globalShortcuts":true}"#).unwrap();
        let chosen = chosen.sanitized();
        assert_eq!(chosen.output_device.as_deref(), Some("wasapi:{0.0.0.00000000}.{abc}"));
        assert!(chosen.global_shortcuts);
        // Not an id: the default.
        for bad in ["", "no-host", " coreaudio:x", "alsa:a\nb"] {
            let s = Settings { output_device: Some(bad.into()), ..Settings::default() };
            assert_eq!(s.sanitized().output_device, None, "{bad:?}");
        }
        let long = Settings { output_device: Some(format!("alsa:{}", "x".repeat(MAX_DEVICE_ID))), ..Settings::default() };
        assert_eq!(long.sanitized().output_device, None);
    }

    #[test]
    fn release_notifications_are_on_unless_turned_off() {
        // Files from before the option: on.
        let old: Settings = serde_json::from_str(r#"{"volume":0.5,"settingsVersion":3}"#).unwrap();
        assert!(old.sanitized().release_notifications);
        let off: Settings = serde_json::from_str(r#"{"releaseNotifications":false,"settingsVersion":3}"#).unwrap();
        assert!(!off.sanitized().release_notifications);
    }

    #[test]
    fn appearance() {
        // Files from before the options: dark, the Beatra blue, roomy lists.
        let old: Settings = serde_json::from_str(r#"{"volume":0.5,"settingsVersion":3}"#).unwrap();
        let old = old.sanitized();
        assert_eq!((old.theme.as_str(), old.accent.as_str(), old.compact_lists), ("dark", "beatra", false));
        // A new install follows the computer.
        assert_eq!(Settings::default().theme, "system");
        let chosen: Settings = serde_json::from_str(r#"{"theme":"system","accent":"artwork","compactLists":true}"#).unwrap();
        let chosen = chosen.sanitized();
        assert_eq!((chosen.theme.as_str(), chosen.accent.as_str(), chosen.compact_lists), ("system", "artwork", true));
        for (theme, accent) in [("Light", "Blue"), ("", ""), ("dark ", "#ff0000"), ("auto", "url(x)")] {
            let s = Settings { theme: theme.into(), accent: accent.into(), ..Settings::default() }.sanitized();
            assert_eq!((s.theme.as_str(), s.accent.as_str()), ("system", "beatra"), "{theme:?} {accent:?}");
        }
    }

    #[test]
    fn cover_motion_is_one_of_the_known_ways() {
        // A file from before the option, and a new install: the beat.
        let old: Settings = serde_json::from_str(r#"{"volume":0.5,"settingsVersion":3}"#).unwrap();
        assert_eq!(old.sanitized().cover_motion, "pulse");
        assert_eq!(Settings::default().cover_motion, "pulse");
        for way in super::COVER_MOTIONS {
            let s: Settings = serde_json::from_str(&format!(r#"{{"coverMotion":"{way}"}}"#)).unwrap();
            assert_eq!(s.sanitized().cover_motion, *way);
        }
        for bad in ["", "Pulse", "spin", "pulse ", "url(x)"] {
            let s = Settings { cover_motion: bad.into(), ..Settings::default() }.sanitized();
            assert_eq!(s.cover_motion, "pulse", "{bad:?}");
        }
    }

    #[test]
    fn volume_is_full_unless_moved() {
        // New installs, and files that never had a volume.
        assert_eq!(Settings::default().sanitized().volume, 1.0);
        let none: Settings = serde_json::from_str(r#"{"settingsVersion":2}"#).unwrap();
        assert_eq!(none.sanitized().volume, 1.0);
        // The old default, the slider never moved (0.3.5 and before, and 0.1.x files): full, once.
        for file in [r#"{"volume":0.8,"settingsVersion":2}"#, r#"{"volume":0.8,"settingsVersion":1}"#, r#"{"volume":0.8}"#] {
            let old: Settings = serde_json::from_str(file).unwrap();
            let old = old.sanitized();
            assert_eq!((old.volume, old.settings_version), (1.0, SETTINGS_VERSION), "{file}");
        }
        // The file as 0.3.5 wrote it, round-tripped through JSON: same result.
        let written = serde_json::to_string(&Settings { volume: 0.8, settings_version: 2, ..Settings::default() }).unwrap();
        assert_eq!(serde_json::from_str::<Settings>(&written).unwrap().sanitized().volume, 1.0);
        // A volume the listener chose is kept.
        for v in [0.0, 0.35, 0.79, 0.81, 0.5] {
            let own: Settings = serde_json::from_str(&format!(r#"{{"volume":{v},"settingsVersion":2}}"#)).unwrap();
            assert_eq!(own.sanitized().volume, v);
        }
        // 80 % chosen after the update stays 80 %.
        let later: Settings = serde_json::from_str(r#"{"volume":0.8,"settingsVersion":3}"#).unwrap();
        assert_eq!(later.sanitized().volume, 0.8);
        // A broken value falls back to the default.
        let broken = Settings { volume: f32::NAN, ..Settings::default() };
        assert_eq!(broken.sanitized().volume, 1.0);
    }

    #[test]
    fn song_notifications_are_off_unless_turned_on_again() {
        assert!(!Settings::default().sanitized().notifications);
        let old: Settings = serde_json::from_str(r#"{"notifications":true,"settingsVersion":4}"#).unwrap();
        assert!(!old.sanitized().notifications);
        let chosen: Settings = serde_json::from_str(r#"{"notifications":true,"settingsVersion":5}"#).unwrap();
        assert!(chosen.sanitized().notifications);
    }

    #[test]
    fn equalizer_is_on_unless_a_curve_was_turned_off() {
        // New installs, and files from before the switch existed.
        assert!(Settings::default().sanitized().eq_enabled);
        let none: Settings = serde_json::from_str(r#"{"volume":0.5,"settingsVersion":3}"#).unwrap();
        assert!(none.sanitized().eq_enabled);
        // Off and flat, as every file until 0.3.15 had it: on, once (it sounds the same).
        for file in [
            r#"{"eqEnabled":false,"eqPreset":"flat","eqBands":[0,0,0,0,0,0,0,0,0,0],"settingsVersion":3}"#,
            r#"{"eqEnabled":false,"settingsVersion":1}"#,
            r#"{"eqEnabled":false}"#,
        ] {
            let old: Settings = serde_json::from_str(file).unwrap();
            let old = old.sanitized();
            assert_eq!((old.eq_enabled, old.settings_version), (true, SETTINGS_VERSION), "{file}");
        }
        // A curve shaped and then switched off: stays off, and the curve is kept.
        let shaped: Settings =
            serde_json::from_str(r#"{"eqEnabled":false,"eqPreset":"bass","eqBands":[6,5,4,2,0,0,0,0,0,0],"settingsVersion":3}"#).unwrap();
        let shaped = shaped.sanitized();
        assert_eq!((shaped.eq_enabled, shaped.eq_preset.as_str(), shaped.eq_bands[0]), (false, "bass", 6.0));
        // Turned off after the change: stays off, flat or not.
        let off: Settings = serde_json::from_str(r#"{"eqEnabled":false,"settingsVersion":4}"#).unwrap();
        assert!(!off.sanitized().eq_enabled);
        // The file as 0.3.15 wrote it, round-tripped through JSON: on.
        let written = serde_json::to_string(&Settings { eq_enabled: false, settings_version: 3, ..Settings::default() }).unwrap();
        assert!(serde_json::from_str::<Settings>(&written).unwrap().sanitized().eq_enabled);
    }

    #[test]
    fn sound_effect_is_off_and_checked() {
        // New installs, and files from before effects existed: off, at 60.
        let d = Settings::default().sanitized();
        assert_eq!((d.fx_mode.as_str(), d.fx_amount), ("off", 60.0));
        let old: Settings = serde_json::from_str(r#"{"volume":0.5,"settingsVersion":5}"#).unwrap();
        let old = old.sanitized();
        assert_eq!((old.fx_mode.as_str(), old.fx_amount), ("off", 60.0));
        for mode in super::FX_MODES {
            let s: Settings = serde_json::from_str(&format!(r#"{{"fxMode":"{mode}","fxAmount":35}}"#)).unwrap();
            let s = s.sanitized();
            assert_eq!((s.fx_mode.as_str(), s.fx_amount), (*mode, 35.0));
        }
        for bad in ["", "8D", "Hall", "reverb", "off ", "url(x)"] {
            let s = Settings { fx_mode: bad.into(), ..Settings::default() }.sanitized();
            assert_eq!(s.fx_mode, "off", "{bad:?}");
        }
        // The amount: within 0..=100, whole, and the default when it is not a number.
        for (given, kept) in [(-5.0, 0.0), (150.0, 100.0), (42.4, 42.0), (0.0, 0.0), (100.0, 100.0), (f32::NAN, 60.0), (f32::INFINITY, 60.0)] {
            let s = Settings { fx_amount: given, ..Settings::default() }.sanitized();
            assert_eq!(s.fx_amount, kept, "{given}");
        }
        // Round-tripped through JSON as the page reads it.
        let written = serde_json::to_string(&Settings { fx_mode: "hall".into(), fx_amount: 80.0, ..Settings::default() }).unwrap();
        let back = serde_json::from_str::<Settings>(&written).unwrap().sanitized();
        assert_eq!((back.fx_mode.as_str(), back.fx_amount), ("hall", 80.0));
    }
}
