//! beatra:// links: a song, a playlist or an artist opened from a web page,
//! a chat or another app. Only three shapes are taken, each with an id that
//! is checked here; anything else is logged and dropped. A link only ever
//! opens a page or plays a song (src/lib/deeplink.ts): it can't change a
//! setting, reach a path of its own or start a download by itself.
//!
//! How a link arrives: macOS hands it to the running app (the plugin's
//! Opened event); Windows and Linux start Beatra with the link as its only
//! argument, which is either this start (`get_current`) or a second start
//! that single-instance forwards here before it quits.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tauri_plugin_deep_link::DeepLinkExt;

/// The longest link looked at.
const MAX_LEN: usize = 200;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Link {
    /// "song", "playlist" or "artist".
    pub kind: &'static str,
    /// The catalogue id, lower case.
    pub id: String,
    /// Counts the links, so the page acts on each one once (it may hear of
    /// one both from the event and from `deep_link_take`).
    pub seq: u64,
}

/// `n` hex digits, `lo..=hi` of them.
fn hex_id(s: &str, lo: usize, hi: usize) -> Option<String> {
    (s.len() >= lo && s.len() <= hi && s.bytes().all(|b| b.is_ascii_hexdigit())).then(|| s.to_ascii_lowercase())
}

/// beatra://song/<hex 20-24>, beatra://playlist/<hex 24>, beatra://artist/<hex 24>
/// (a trailing slash, a query or a fragment are ignored). Nothing else.
pub fn parse(raw: &str) -> Option<(&'static str, String)> {
    if raw.len() > MAX_LEN {
        return None;
    }
    let url = url::Url::parse(raw.trim()).ok()?;
    if url.scheme() != "beatra" || !url.username().is_empty() || url.password().is_some() || url.port().is_some() {
        return None;
    }
    let host = url.host_str()?.to_ascii_lowercase();
    let path = url.path().strip_prefix('/')?;
    let path = path.strip_suffix('/').unwrap_or(path);
    match host.as_str() {
        "song" => hex_id(path, 20, 24).map(|id| ("song", id)),
        "playlist" => hex_id(path, 24, 24).map(|id| ("playlist", id)),
        "artist" => hex_id(path, 24, 24).map(|id| ("artist", id)),
        _ => None,
    }
}

static SEQ: AtomicU64 = AtomicU64::new(0);
/// The newest link, until the page took it (it may not be loaded yet when
/// Beatra was started by one).
static PENDING: Mutex<Option<Link>> = Mutex::new(None);

/// What a link looks like in the log: its kind only (an id can be a person's playlist).
fn describe(raw: &str) -> String {
    let scheme = raw.split(':').next().unwrap_or("").chars().take(16).collect::<String>();
    format!("a {scheme}: link of {} characters", raw.len())
}

fn open(app: &AppHandle, raw: &str) {
    let Some((kind, id)) = parse(raw) else {
        log::warn!("deep link ignored: {}", describe(raw));
        return;
    };
    let link = Link { kind, id, seq: SEQ.fetch_add(1, Ordering::Relaxed) + 1 };
    log::info!("deep link: opening a {kind}");
    if let Ok(mut pending) = PENDING.lock() {
        *pending = Some(link.clone());
    }
    let _ = app.emit_to("main", "deeplink:open", &link);
    crate::controls::show_main(app);
}

/// Called once from setup, after the main window exists.
pub fn init(app: &AppHandle) {
    let handle = app.clone();
    app.deep_link().on_open_url(move |event| {
        for url in event.urls().iter().take(4) {
            open(&handle, url.as_str());
        }
    });
    // Started by a link (Windows, Linux).
    if let Ok(Some(urls)) = app.deep_link().get_current() {
        for url in urls.iter().take(4) {
            open(app, url.as_str());
        }
    }
    #[cfg(target_os = "linux")]
    fn register_with_host_tools(app: &tauri::AppHandle) -> bool {
        use tauri::Manager;
        let Ok(bin) = tauri::utils::platform::current_exe() else { return false };
        let Some(name) = bin.file_name() else { return false };
        // The plugin's own name for it (tauri-plugin-deep-link, Linux).
        let file_name = format!("{}-handler.desktop", name.to_string_lossy());
        let Ok(dir) = app.path().data_dir().map(|d| d.join("applications")) else { return false };
        if !dir.join(&file_name).is_file() {
            return false;
        }
        // Only a cache: its absence or failure changes nothing that matters.
        let _ = crate::browser::host_command("update-desktop-database").arg(&dir).status();
        crate::browser::host_command("xdg-mime")
            .args(["default", file_name.as_str(), "x-scheme-handler/beatra"])
            .status()
            .is_ok_and(|s| s.success())
    }
    // An AppImage is not installed, so nothing told the desktop about
    // beatra:// (the .deb and .rpm packages do, as do the Windows installers
    // and the macOS app's Info.plist). Off the main thread: it runs xdg-mime.
    #[cfg(target_os = "linux")]
    {
        use tauri::Manager;
        if app.env().appimage.is_some() {
            let handle = app.clone();
            let _ = std::thread::Builder::new().name("deep-link-register".into()).spawn(move || {
                if let Err(e) = handle.deep_link().register_all() {
                    // The plugin has written its desktop entry by the time the
                    // desktop's tools run, and those start with the AppImage's
                    // libraries, which can stop them (exit 127). Again with the
                    // desktop's own environment.
                    if register_with_host_tools(&handle) {
                        log::info!("deep links: beatra:// registered (with the desktop's own environment)");
                    } else {
                        log::warn!("deep links: registering beatra:// failed: {e}");
                    }
                }
            });
        }
    }
}

/// The link Beatra was opened with, once (the page asks when it has loaded).
#[tauri::command(async)]
pub fn deep_link_take() -> Option<Link> {
    PENDING.lock().ok().and_then(|mut p| p.take())
}

#[cfg(test)]
mod tests {
    use super::parse;

    const SONG: &str = "d558f590f0fb6b4ac349acd7";

    #[test]
    fn takes_the_three_shapes() {
        assert_eq!(parse(&format!("beatra://song/{SONG}")), Some(("song", SONG.into())));
        assert_eq!(parse("beatra://song/D558F590F0FB6B4AC349"), Some(("song", "d558f590f0fb6b4ac349".into())));
        assert_eq!(parse(&format!("beatra://playlist/{SONG}")), Some(("playlist", SONG.into())));
        assert_eq!(parse(&format!("beatra://artist/{SONG}/")), Some(("artist", SONG.into())));
        assert_eq!(parse(&format!("beatra://ARTIST/{SONG}")), Some(("artist", SONG.into())));
        // A query or a fragment is never used.
        assert_eq!(parse(&format!("beatra://song/{SONG}?ref=x#t")), Some(("song", SONG.into())));
    }

    #[test]
    fn drops_everything_else() {
        for bad in [
            "",
            "beatra://",
            "beatra://song",
            "beatra://song/",
            "beatra://song/d558f590f0fb6b4ac34",                 // 19 digits
            "beatra://song/d558f590f0fb6b4ac349acd7a",           // 25
            "beatra://playlist/d558f590f0fb6b4ac349",            // 20: playlists are 24
            "beatra://artist/d558f590f0fb6b4ac349acdz",          // not hex
            "beatra://song/d558f590f0fb6b4ac349acd7/extra",
            "beatra://song/../settings",
            "beatra://song/%64558f590f0fb6b4ac349acd7",
            "beatra://settings/d558f590f0fb6b4ac349acd7",
            "beatra://user/d558f590f0fb6b4ac349acd7",
            "beatra://x@song/d558f590f0fb6b4ac349acd7",
            "beatra://song:80/d558f590f0fb6b4ac349acd7",
            "beatra:song/d558f590f0fb6b4ac349acd7",
            "https://beatra.app/go/song/d558f590f0fb6b4ac349acd7",
            "http://song/d558f590f0fb6b4ac349acd7",
            "file:///etc/passwd",
            "javascript:alert(1)",
        ] {
            assert_eq!(parse(bad), None, "{bad}");
        }
        assert_eq!(parse(&format!("beatra://song/{SONG}?{}", "a".repeat(300))), None);
    }
}
