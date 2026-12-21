//! What is left behind when the app fails.
//!
//! A panic, on any thread, is written to the log (and so to `beatra.log`) and
//! to `crash-report.txt` next to the app's data, with the recent log. If the
//! app cannot start at all, the reason goes to the same places and, on
//! Windows, into a message box: before, it closed without a word. The next
//! start puts the report into the troubleshooting log (see
//! `watchdog::report_previous`).

use std::path::PathBuf;

pub const REPORT: &str = "crash-report.txt";

fn report_path() -> Option<PathBuf> {
    crate::devlog::data_dir().map(|dir| dir.join(REPORT))
}

fn write_report(headline: &str) -> Option<PathBuf> {
    let path = report_path()?;
    // A panic's or an error's text may hold a URL or a token: masked, as the log is.
    let headline = crate::devlog::redact(headline);
    let mut text = format!(
        "Beatra {} on {} ({}): {headline}\nRecent log:\n",
        env!("CARGO_PKG_VERSION"),
        std::env::consts::OS,
        std::env::consts::ARCH,
    );
    for line in crate::devlog::recent(200) {
        text.push_str(&line);
        text.push('\n');
    }
    std::fs::write(&path, text).ok()?;
    Some(path)
}

/// A panic that was caught and survived (see `controls::on_main`): its report
/// is not a crash for the next start to tell about.
pub fn survived() {
    if let Some(path) = report_path() {
        let _ = std::fs::remove_file(path);
    }
}

/// Installed first thing at start-up.
pub fn install_panic_hook() {
    std::panic::set_hook(Box::new(|info| {
        let thread = std::thread::current();
        let name = thread.name().unwrap_or("unnamed").to_string();
        let message = if let Some(s) = info.payload().downcast_ref::<&str>() {
            s.to_string()
        } else if let Some(s) = info.payload().downcast_ref::<String>() {
            s.clone()
        } else {
            "no message".to_string()
        };
        let place = info.location().map(|l| format!("{}:{}", l.file(), l.line())).unwrap_or_default();
        let headline = format!("a panic on the thread \"{name}\" at {place}: {message}");
        log::error!("{headline}");
        eprintln!("Beatra: {}", crate::devlog::redact(&headline));
        write_report(&headline);
    }));
}

/// Tauri could not build the app, or its setup failed (lib.rs): say why,
/// everywhere it can be seen.
pub fn startup_failed(error: &dyn std::fmt::Display) -> ! {
    let headline = format!("could not start: {error}");
    log::error!("{headline}");
    eprintln!("Beatra {}", crate::devlog::redact(&headline));
    let path = write_report(&headline);
    let mut text = format!("Beatra could not start.\n\n{error}");
    if let Some(dir) = crate::devlog::data_dir() {
        text.push_str(&format!(
            "\n\nA report and the log were saved in:\n{}\n\nPlease send {} and {} to Beatra support.",
            dir.display(),
            path.as_ref().and_then(|p| p.file_name()).map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| REPORT.into()),
            crate::devlog::LOG_FILE,
        ));
    }
    message_box(&text);
    std::process::exit(1)
}

#[cfg(target_os = "windows")]
fn message_box(text: &str) {
    #[link(name = "user32")]
    extern "system" {
        fn MessageBoxW(hwnd: *mut core::ffi::c_void, text: *const u16, caption: *const u16, kind: u32) -> i32;
    }
    let wide = |s: &str| s.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
    let (text, caption) = (wide(text), wide("Beatra"));
    // MB_OK | MB_ICONERROR | MB_SETFOREGROUND
    unsafe {
        MessageBoxW(std::ptr::null_mut(), text.as_ptr(), caption.as_ptr(), 0x0 | 0x10 | 0x10000);
    }
}

#[cfg(not(target_os = "windows"))]
fn message_box(_text: &str) {}
