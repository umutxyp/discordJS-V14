//! Beatra Desktop.
//!
//! The Rust side owns everything that must not live in the web view: the
//! account (OS keychain), all network access to beatra.app, downloading and
//! caching audio, the media keys, the tray and the windows. The web view is
//! only the interface; it talks to this side through the commands below.

mod announcements;
mod api;
mod attest;
mod audio;
mod awake;
mod auth;
mod auth_page;
mod browser;
mod controls;
mod crash;
mod deeplink;
mod device;
mod devlog;
mod discord;
mod error;
mod body;
mod extractor;
mod fallback;
mod focus_picture;
mod images;
mod importlink;
mod instance;
mod lastfm;
mod links;
mod listenbrainz;
mod local;
mod media;
mod nowplaying_file;
mod plays;
mod premium;
mod presence;
mod retry_queue;
mod saved_pages;
mod settings;
mod shortcuts;
mod sponsor;
// Called from main() (Linux AppImage), before run().
pub mod system_webkit;
mod updater;
mod watchdog;
mod windows;
mod ytfetch;
mod ytpage;

use std::sync::Arc;
use std::time::Duration;

use tauri::{Manager, RunEvent, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_window_state::StateFlags;

pub struct AppState {
    pub http: reqwest::Client,
    /// The extractor window's client for YouTube's API (see ytfetch).
    pub yt_http: reqwest::Client,
    pub auth: auth::AuthState,
    pub settings: settings::SettingsStore,
    pub media: Arc<media::MediaManager>,
    pub images: Arc<images::ImageCache>,
    pub extractor: extractor::ExtractorBridge,
    pub attester: attest::Attester,
    pub updater: updater::UpdaterState,
}

/// A browser-like client for YouTube's media servers, which expect one.
const MEDIA_USER_AGENT: &str =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

/// Whether a request comes from Beatra's own pages. The app's schemes (img:,
/// localcover:, media:) answer only them: the hidden windows that show a web
/// page (YouTube's, beatra.app's) could otherwise ask which songs are cached or
/// which covers the listener's own files have, and learn what they listen to.
fn own_page(label: &str) -> bool {
    matches!(label, "main" | "mini")
}

fn forbidden() -> tauri::http::Response<Vec<u8>> {
    tauri::http::Response::builder().status(tauri::http::StatusCode::FORBIDDEN).body(Vec::new()).unwrap_or_default()
}

pub fn run() {
    // First, so that whatever goes wrong from here on is in the diagnostic log.
    devlog::init();
    #[cfg(target_os = "linux")]
    system_webkit::log_choice();
    crash::install_panic_hook();
    let repair = instance::preflight().repair;
    let app = tauri::Builder::default()
        // First: a second launch only focuses the window that is already open.
        // A beatra:// link it was started with (Windows, Linux) reaches the
        // deep-link plugin first, then deeplink.rs.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            log::info!("Beatra was opened again: showing this window");
            controls::show_main(app)
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(shortcuts::plugin())
        .plugin(tauri_plugin_opener::init())
        // The folder picker of Settings → Integrations, used from Rust only
        // (nowplaying_file.rs): no window is granted its commands.
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_denylist(&["mini", "extractor", "attest", "fallback"])
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .register_asynchronous_uri_scheme_protocol("img", |ctx, request, responder| {
            if !own_page(ctx.webview_label()) {
                return responder.respond(forbidden());
            }
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn(async move {
                responder.respond(images::serve(app, request).await);
            });
        })
        // The covers of the listener's own files (local.rs), by id.
        .register_asynchronous_uri_scheme_protocol("localcover", |ctx, request, responder| {
            if !own_page(ctx.webview_label()) {
                return responder.respond(forbidden());
            }
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                responder.respond(local::serve_cover(&app, &request));
            });
        })
        .register_asynchronous_uri_scheme_protocol("media", |ctx, request, responder| {
            if !own_page(ctx.webview_label()) {
                return responder.respond(forbidden());
            }
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn(async move {
                responder.respond(media::serve(app, request).await);
            });
        })
        .setup(move |app| {
            // What stops the start goes to crash.rs, which tells the person (a
            // message box on Windows) and leaves a report. Handed back to Tauri
            // it became a panic of Tauri's own ("Failed to setup app") inside
            // the event loop, and Beatra closed without a word: a missing or
            // broken WebView2, say, showed nothing at all.
            if let Err(e) = setup(app, repair) {
                crash::startup_failed(&e);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Minimised, restored, shown: WebView2's memory follows (Windows only).
            if window.label() == "main" && matches!(event, WindowEvent::Resized(_) | WindowEvent::Focused(_)) {
                windows::memory_follow(window.app_handle());
            }
            // Minimised on macOS: no event says so (tao has none for it), and
            // as focus goes the window is not minimised yet. Looked at again
            // once the animation is over (windows.rs).
            if window.label() == "main" && matches!(event, WindowEvent::Focused(false)) {
                windows::memory_follow_later(window.app_handle());
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                match window.label() {
                    "main" => {
                        let app = window.app_handle();
                        if app.state::<AppState>().settings.get().close_to_tray && windows::can_hide() {
                            api.prevent_close();
                            let _ = window.hide();
                            windows::memory_follow(app);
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
                        windows::close_mini_later(window.app_handle());
                        controls::show_main(window.app_handle());
                    }
                    _ => {}
                }
            }
        })
        .invoke_handler({
            let handler: Box<dyn Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync> = Box::new(tauri::generate_handler![
            auth::auth_status,
            auth::auth_sign_in,
            auth::auth_cancel_sign_in,
            auth::auth_sign_out,
            api::api_request,
            extractor::resolve_stream,
            extractor::set_quality_cap,
            extractor::extract_reply,
            attest::attest_call,
            ytfetch::yt_fetch,
            fallback::fallback_command,
            media::media_prepare,
            media::media_status,
            media::media_on_disk,
            media::media_keep,
            sponsor::sponsor_segments,
            media::cache_info,
            media::cache_clear,
            audio::audio_status,
            audio::audio_load,
            audio::audio_play,
            audio::audio_pause,
            audio::audio_hush,
            audio::audio_stop,
            audio::audio_seek,
            audio::audio_set_volume,
            audio::audio_set_track_gain,
            audio::audio_set_eq,
            audio::audio_set_fx,
            audio::audio_reload,
            audio::audio_capture,
            audio::audio_capture_stop,
            audio::audio_capture_take,
            audio::audio_devices,
            audio::audio_meter,
            settings::settings_get,
            settings::settings_set,
            updater::update_status,
            updater::update_check,
            updater::update_restart,
            controls::controls_update,
            windows::notify_track,
            windows::notify_releases,
            windows::open_external,
            windows::window_action,
            awake::keep_awake,
            focus_picture::focus_picture_pick,
            focus_picture::focus_picture_get,
            focus_picture::focus_picture_remove,
            windows::main_hidden,
            device::device_info,
            windows::mini_toggle,
            windows::player_broadcast,
            windows::player_command,
            windows::tray_labels,
            announcements::announcements_fetch,
            windows::system_locales,
            discord::discord_status,
            links::link_info,
            importlink::import_link,
            devlog::dev_log,
            devlog::dev_logs,
            devlog::dev_logs_clear,
            repair_restart,
            deeplink::deep_link_take,
            shortcuts::global_shortcuts_status,
            shortcuts::global_shortcuts_set,
            listenbrainz::listenbrainz_status,
            listenbrainz::listenbrainz_connect,
            listenbrainz::listenbrainz_disconnect,
            listenbrainz::listenbrainz_playing_now,
            listenbrainz::listenbrainz_listen,
            listenbrainz::listenbrainz_open_settings,
            lastfm::lastfm_status,
            lastfm::lastfm_connect,
            lastfm::lastfm_disconnect,
            lastfm::lastfm_now_playing,
            lastfm::lastfm_scrobble,
            lastfm::lastfm_open_apps,
            premium::premium_update_payment,
            plays::plays_report,
            plays::plays_progress,
            plays::plays_wake,
            saved_pages::pages_get,
            saved_pages::pages_put,
            saved_pages::pages_clear,
            nowplaying_file::now_playing_file_update,
            nowplaying_file::now_playing_file_clear,
            nowplaying_file::now_playing_file_pick_folder,
            nowplaying_file::now_playing_file_open_folder,
            nowplaying_file::now_playing_file_status,
            local::local_folders_add,
            local::local_folders_remove,
            local::local_scan,
            local::local_status,
            local::local_library,
            local::local_track,
            ]);
            // Each call is taken in on the main thread: noted for the watchdog.
            move |invoke: tauri::ipc::Invoke<tauri::Wry>| {
                let _busy = watchdog::busy(&format!("taking in the call {}", invoke.message.command()));
                handler(invoke)
            }
        })
        .build(tauri::generate_context!());
    let app = match app {
        Ok(app) => app,
        Err(e) => crash::startup_failed(&e),
    };
    app.run(|app, event| {
            if let RunEvent::Exit = event {
                // Focus mode's hold on the display goes with the app.
                awake::release_now();
                before_exit(app);
                updater::install_on_exit(app);
            }
            // macOS: clicking the Dock icon brings the window back.
            #[cfg(target_os = "macos")]
            if let RunEvent::Reopen { .. } = event {
                controls::show_main(app);
            }
        });
}

/// What a normal quit does before the process ends: also run by the Windows
/// updater just before its installer ends the process (updater.rs). Safe to
/// run twice.
pub(crate) fn before_exit(app: &tauri::AppHandle) {
    // First: the song playing is kept as a play, and the waiting plays go out
    // while the rest stops (plays.rs, at most 1.5 s in all).
    let plays = plays::exit_begin(app);
    audio::shutdown(app);
    nowplaying_file::shutdown(app);
    discord::shutdown();
    plays.wait();
    // Changes to the song cache's index still waiting for their write (media.rs).
    if let Some(state) = app.try_state::<AppState>() {
        state.media.flush_index();
    }
    instance::end();
}

/// Everything the app sets up once the event loop runs (see `run`).
fn setup(app: &mut tauri::App, repair: bool) -> Result<(), Box<dyn std::error::Error>> {
    let handle = app.handle().clone();
    devlog::log_environment();
    if instance::begin(repair) {
        instance::repair(&handle);
    }
    let settings = settings::SettingsStore::load(&handle);
    let limit = settings.get().cache_limit_mb * 1024 * 1024;

    let http = reqwest::Client::builder()
        .user_agent(format!("BeatraDesktop/{} ({})", env!("CARGO_PKG_VERSION"), std::env::consts::OS))
        .https_only(true)
        .connect_timeout(Duration::from_secs(10))
        // A stalled server must not hold sign-in or the token lock forever.
        .timeout(Duration::from_secs(30))
        // Tokens travel in request bodies, which a 307/308 would resend:
        // follow a redirect only while it stays on beatra.app.
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 3 {
                attempt.error("too many redirects")
            } else if attempt.url().scheme() == "https" && attempt.url().host_str() == Some("beatra.app") {
                attempt.follow()
            } else {
                attempt.stop()
            }
        }))
        .build()?;
    // Audio is already compressed; asking for gzip would only blur byte counts and ranges.
    let media_http = reqwest::Client::builder()
        .no_gzip()
        .user_agent(MEDIA_USER_AGENT)
        .https_only(true)
        .connect_timeout(Duration::from_secs(10))
        // Songs come from YouTube's media servers only: a redirect may move
        // to another of them (a few times), never anywhere else.
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.previous().len() >= 3 {
                attempt.error("too many redirects")
            } else if extractor::valid_stream_url(attempt.url().as_str()).is_some() {
                attempt.follow()
            } else {
                attempt.stop()
            }
        }))
        .build()?;

    let media = Arc::new(media::MediaManager::new(&handle, media_http, limit));
    // The start-up check of the song cache runs on a thread of its own, not
    // here on the main thread before the window shows (see media.rs).
    media.start();
    {
        // Songs left unplayed past their keeping time also go while the app stays open.
        let media = media.clone();
        tauri::async_runtime::spawn(async move {
            loop {
                tokio::time::sleep(Duration::from_secs(6 * 60 * 60)).await;
                // File deletions: on a blocking thread, not an async worker.
                let media = media.clone();
                let _ = tauri::async_runtime::spawn_blocking(move || media.evict()).await;
            }
        });
    }
    app.manage(AppState {
        http,
        yt_http: ytfetch::client()?,
        auth: auth::AuthState::new(handle.path().app_data_dir().ok()),
        settings,
        media,
        images: Arc::new(images::ImageCache::new(&handle)),
        extractor: extractor::ExtractorBridge::default(),
        attester: attest::Attester::default(),
        updater: updater::UpdaterState::default(),
    });

    app.manage(audio::AudioEngine::new(&handle));
    app.manage(sponsor::Sponsor::default());
    app.manage(Arc::new(local::LocalLibrary::new(&handle)));

    windows::create_main(&handle)?;
    // Beatra works without its tray icon; a failure there is logged.
    windows::build_tray(&handle);
    controls::init(&handle);
    deeplink::init(&handle);
    shortcuts::init(&handle);
    presence::start(&handle);
    discord::init(&handle);
    listenbrainz::init(&handle);
    lastfm::init(&handle);
    plays::init(&handle);
    watchdog::start(&handle);
    local::start(&handle);
    updater::start(&handle);

    // The resolver mints its token while the app opens, not on the first play.
    {
        let handle = handle.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_secs(2)).await;
            handle.state::<AppState>().extractor.warm(&handle);
        });
    }

    // Development aid: BEATRA_SELFTEST=<videoId>[:aac],... resolves and
    // downloads those songs at start-up, one after another, and prints
    // each step. Not in release builds.
    #[cfg(debug_assertions)]
    if let Ok(list) = std::env::var("BEATRA_SELFTEST") {
        let handle = handle.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_secs(3)).await;
            let state = handle.state::<AppState>();
            let media = state.media.clone();
            for item in list.split(',').map(str::trim).filter(|s| !s.is_empty()) {
                if let Some(id) = item.strip_prefix("fallback:") {
                    fallback::selftest(&handle, id).await;
                    continue;
                }
                // ui:<id> plays the song through the app's player, muted.
                if let Some(id) = item.strip_prefix("ui:") {
                    tokio::time::sleep(Duration::from_secs(3)).await;
                    let _ = tauri::Emitter::emit_to(&handle, "main", "selftest:play", id);
                    continue;
                }
                let (video_id, prefer) = item.split_once(':').unwrap_or((item, "opus"));
                let started = std::time::Instant::now();
                match media.prepare(&handle, &state, video_id, prefer).await {
                    Ok(p) => eprintln!("[selftest] {video_id} prepared in {:?}: {p:?}", started.elapsed()),
                    Err(e) => eprintln!("[selftest] {video_id} prepare failed after {:?}: {e:?}", started.elapsed()),
                }
            }
        });
    }
    Ok(())
}

/// Settings → Repair: start again, repaired (see instance.rs).
#[tauri::command(async)]
fn repair_restart(app: tauri::AppHandle) -> error::AppResult<()> {
    instance::request().map_err(|e| {
        log::error!("repair: could not ask for it: {e}");
        error::AppError::Internal
    })?;
    log::warn!("repair: restarting");
    app.restart()
}
