//! Beatra Desktop.
//!
//! The Rust side owns everything that must not live in the web view: the
//! account (OS keychain), all network access to beatra.app, downloading and
//! caching audio, the media keys, the tray and the windows. The web view is
//! only the interface; it talks to this side through the commands below.

mod announcements;
mod api;
mod auth;
mod auth_page;
mod controls;
mod error;
mod extractor;
mod images;
mod media;
mod presence;
mod settings;
mod updater;
mod windows;

use std::sync::Arc;
use std::time::Duration;

use tauri::{Manager, RunEvent, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_window_state::StateFlags;

pub struct AppState {
    pub http: reqwest::Client,
    pub auth: auth::AuthState,
    pub settings: settings::SettingsStore,
    pub media: Arc<media::MediaManager>,
    pub images: Arc<images::ImageCache>,
    pub extractor: extractor::ExtractorBridge,
    pub updater: updater::UpdaterState,
}

/// A browser-like client for YouTube's media servers, which expect one.
const MEDIA_USER_AGENT: &str =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

pub fn run() {
    tauri::Builder::default()
        // First: a second launch only focuses the window that is already open.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| controls::show_main(app)))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_denylist(&["mini", "extractor"])
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .register_asynchronous_uri_scheme_protocol("img", |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn(async move {
                responder.respond(images::serve(app, request).await);
            });
        })
        .register_asynchronous_uri_scheme_protocol("media", |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn(async move {
                responder.respond(media::serve(app, request).await);
            });
        })
        .setup(|app| {
            let handle = app.handle().clone();
            let settings = settings::SettingsStore::load(&handle);
            let limit = settings.get().cache_limit_mb * 1024 * 1024;

            let http = reqwest::Client::builder()
                .user_agent(format!("BeatraDesktop/{} ({})", env!("CARGO_PKG_VERSION"), std::env::consts::OS))
                .https_only(true)
                .connect_timeout(Duration::from_secs(10))
                .build()?;
            // Audio is already compressed; asking for gzip would only blur byte counts and ranges.
            let media_http = reqwest::Client::builder()
                .no_gzip()
                .user_agent(MEDIA_USER_AGENT)
                .https_only(true)
                .connect_timeout(Duration::from_secs(10))
                .build()?;

            let media = Arc::new(media::MediaManager::new(&handle, media_http, limit));
            app.manage(AppState {
                http,
                auth: auth::AuthState::default(),
                settings,
                media,
                images: Arc::new(images::ImageCache::new(&handle)),
                extractor: extractor::ExtractorBridge::default(),
                updater: updater::UpdaterState::default(),
            });

            windows::create_main(&handle)?;
            windows::build_tray(&handle)?;
            controls::init(&handle);
            presence::start(&handle);
            updater::start(&handle);

            // Development aid: BEATRA_SELFTEST=<videoId> resolves and downloads
            // one song at start-up and prints each step. Not in release builds.
            #[cfg(debug_assertions)]
            if let Ok(video_id) = std::env::var("BEATRA_SELFTEST") {
                let handle = handle.clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_secs(3)).await;
                    let state = handle.state::<AppState>();
                    let media = state.media.clone();
                    let started = std::time::Instant::now();
                    match media.prepare(&handle, &state, &video_id, "opus").await {
                        Ok(p) => eprintln!("[selftest] prepared in {:?}: {p:?}", started.elapsed()),
                        Err(e) => eprintln!("[selftest] prepare failed after {:?}: {e:?}", started.elapsed()),
                    }
                });
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                match window.label() {
                    "main" => {
                        let app = window.app_handle();
                        if app.state::<AppState>().settings.get().close_to_tray {
                            api.prevent_close();
                            let _ = window.hide();
                        } else {
                            app.exit(0);
                        }
                    }
                    "mini" => {
                        api.prevent_close();
                        if let Some(mini) = window.app_handle().get_webview_window("mini") {
                            windows::remember_mini(window.app_handle(), &mini);
                        }
                        let _ = window.hide();
                        controls::show_main(window.app_handle());
                    }
                    _ => {}
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            auth::auth_status,
            auth::auth_sign_in,
            auth::auth_cancel_sign_in,
            auth::auth_sign_out,
            api::api_request,
            extractor::resolve_stream,
            extractor::set_quality_cap,
            extractor::extract_reply,
            media::media_prepare,
            media::media_status,
            media::cache_info,
            media::cache_clear,
            settings::settings_get,
            settings::settings_set,
            updater::update_status,
            updater::update_check,
            updater::update_restart,
            controls::controls_update,
            windows::notify_track,
            windows::open_external,
            windows::window_action,
            windows::mini_toggle,
            windows::player_broadcast,
            windows::player_command,
            windows::tray_labels,
            announcements::announcements_fetch,
            windows::system_locales,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Beatra")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                updater::install_on_exit(app);
            }
            // macOS: clicking the Dock icon brings the window back.
            #[cfg(target_os = "macos")]
            if let RunEvent::Reopen { .. } = event {
                controls::show_main(app);
            }
        });
}
