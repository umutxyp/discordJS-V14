fn main() {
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
            "media_keep",
            "cache_info",
            "cache_clear",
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
            "open_external",
            "window_action",
            "mini_toggle",
            "player_broadcast",
            "player_command",
            "tray_labels",
            // service announcements from beatra.app
            "announcements_fetch",
            "system_locales",
            // the diagnostic log (Settings → Developer mode)
            "dev_log",
            "dev_logs",
            "dev_logs_clear",
            // Settings → Repair (instance.rs)
            "repair_restart",
        ]),
    ))
    .expect("failed to run tauri-build");
}
