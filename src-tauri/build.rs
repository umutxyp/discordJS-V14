fn main() {
    // macOS: Core Audio is linked weakly. cpal refers to
    // AudioHardwareDestroyProcessTap (macOS 14.2+, for recording what the
    // system plays, which Beatra never does) from code every output stream
    // carries. Linked normally, the missing function stopped Beatra from
    // starting at all on macOS before 14.2 ("Symbol not found"). Weakly linked,
    // it is simply absent there, and every function older systems have is
    // found as before.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rustc-link-arg=-Wl,-weak_framework,CoreAudio");
    }

    // Linux: the program's drmWaitVBlank (src/vblank.rs) in its dynamic symbol
    // table, so that WebKitGTK's calls reach it before libdrm's. Only that one
    // symbol; GNU ld 2.35+ and lld know the option.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("linux") {
        println!("cargo:rustc-link-arg-bin=Beatra=-Wl,--export-dynamic-symbol=drmWaitVBlank");
    }

    // Every app command is listed here so that capabilities/*.json can grant
    // each window exactly the commands it needs and nothing else.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            // account
            "auth_status",
            "auth_sign_in",
            "auth_cancel_sign_in",
            "auth_sign_out",
            // Beatra API (allow-listed paths only)
            "api_request",
            // streams and the on-disk cache
            "resolve_stream",
            "set_quality_cap",
            "media_prepare",
            "media_status",
            "media_on_disk",
            "media_keep",
            // SponsorBlock's "not music" parts of a song (sponsor.rs)
            "sponsor_segments",
            "cache_info",
            "cache_clear",
            // the native audio engine (src/audio)
            "audio_status",
            "audio_load",
            "audio_play",
            "audio_pause",
            "audio_hush",
            "audio_stop",
            "audio_seek",
            "audio_set_volume",
            "audio_set_track_gain",
            "audio_set_eq",
            "audio_set_fx",
            "audio_reload",
            "audio_capture",
            "audio_capture_stop",
            "audio_capture_take",
            // Settings → Audio → Output (audio/mod.rs)
            "audio_devices",
            "audio_meter",
            "extract_reply",
            "attest_call",
            "yt_fetch",
            "fallback_command",
            // settings, windows, OS integration
            "settings_get",
            "settings_set",
            // updates (checked, downloaded and verified in Rust)
            "update_status",
            "update_check",
            "update_restart",
            "controls_update",
            "notify_track",
            // one notification for new releases of followed artists
            "notify_releases",
            "open_external",
            "window_action",
            // the display kept awake while focus mode is open (awake.rs)
            "keep_awake",
            // focus mode's own background picture (focus_picture.rs)
            "focus_picture_pick",
            "focus_picture_get",
            "focus_picture_remove",
            "main_hidden",
            "device_info",
            "mini_toggle",
            "player_broadcast",
            "player_command",
            "tray_labels",
            // service announcements from beatra.app
            "announcements_fetch",
            "system_locales",
            // Settings → Show on Discord (discord.rs)
            "discord_status",
            // Search → a pasted YouTube link (links.rs)
            "link_info",
            // Import playlist → a Spotify, Deezer or Apple Music link (importlink.rs)
            "import_link",
            // the diagnostic log (Settings → Developer mode)
            "dev_log",
            "dev_logs",
            "dev_logs_clear",
            // Settings → Repair (instance.rs)
            "repair_restart",
            // a beatra:// link Beatra was opened with (deeplink.rs)
            "deep_link_take",
            // Settings → General → Global shortcuts (shortcuts.rs)
            "global_shortcuts_status",
            "global_shortcuts_set",
            // Settings → Integrations: ListenBrainz (listenbrainz.rs)
            "listenbrainz_status",
            "listenbrainz_connect",
            "listenbrainz_disconnect",
            "listenbrainz_playing_now",
            "listenbrainz_listen",
            "listenbrainz_open_settings",
            // Settings → Integrations: Last.fm, through Beatra's server (lastfm.rs)
            "lastfm_status",
            "lastfm_connect",
            "lastfm_disconnect",
            "lastfm_now_playing",
            "lastfm_scrobble",
            "lastfm_open_apps",
            // Settings → Premium subscription: PayPal's page for the payment method (premium.rs)
            "premium_update_payment",
            // plays reported to Beatra, queued on disk until sent (plays.rs)
            "plays_report",
            "plays_progress",
            "plays_wake",
            // the library pages as last seen, kept on disk for offline (saved_pages.rs)
            "pages_get",
            "pages_put",
            "pages_clear",
            // Settings → Integrations: now playing file (nowplaying_file.rs)
            "now_playing_file_update",
            "now_playing_file_clear",
            "now_playing_file_pick_folder",
            "now_playing_file_open_folder",
            "now_playing_file_status",
            // the listener's own music files (local.rs): folders are added
            // only through the folder picker Rust opens, songs go by id
            "local_folders_add",
            "local_folders_remove",
            "local_scan",
            "local_status",
            "local_library",
            "local_track",
        ]),
    ))
    .expect("failed to run tauri-build");
}
