//! Main-thread watchdog.
//!
//! On Windows the web view's calls into the app are taken in on the main
//! thread, so a main thread that stops answering freezes the whole app: music
//! plays on, but no click is answered. A background thread asks the main thread
//! for a sign of life every five seconds. When it gets none for a while it notes
//! what the main thread was busy with (see `busy`), and after ten seconds writes
//! a report with the recent log next to the app's data. The next start puts that
//! report into the troubleshooting log, so it can be copied and sent.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};

static BUSY: Mutex<Option<(String, Instant)>> = Mutex::new(None);

const REPORT: &str = "freeze-report.txt";
pub const REPORT_FILE: &str = REPORT;
/// Each answer also reports a sign of life (instance.rs, which writes it to
/// disk only every 30 s): asked not more often than this, so an idle Beatra
/// neither wakes nor writes much.
const PROBE_EVERY: Duration = Duration::from_secs(5);
const ANSWER_WITHIN: Duration = Duration::from_secs(5);
const REPORT_AFTER: Duration = Duration::from_secs(10);

/// While alive, marks what the main thread is doing (for the report).
pub struct Busy;

impl Drop for Busy {
    fn drop(&mut self) {
        if let Ok(mut busy) = BUSY.lock() {
            *busy = None;
        }
    }
}

pub fn busy(what: &str) -> Busy {
    if let Ok(mut busy) = BUSY.lock() {
        *busy = Some((what.chars().take(80).collect(), Instant::now()));
    }
    Busy
}

fn report_path(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.path().app_data_dir().ok().map(|dir| dir.join(REPORT))
}

/// Called once from setup.
pub fn start(app: &AppHandle) {
    report_previous(app);
    let app = app.clone();
    let _ = std::thread::Builder::new().name("main-thread-watchdog".into()).spawn(move || {
        let mut stuck_since: Option<Instant> = None;
        let mut reported = false;
        loop {
            std::thread::sleep(PROBE_EVERY);
            let (tx, rx) = std::sync::mpsc::channel::<()>();
            let asked = Instant::now();
            if app.run_on_main_thread(move || {
                let _ = tx.send(());
            })
            .is_err()
            {
                return; // the app is closing
            }
            if rx.recv_timeout(ANSWER_WITHIN).is_ok() {
                crate::instance::alive();
                if let Some(since) = stuck_since.take() {
                    log::warn!("main thread answers again, after {} s", since.elapsed().as_secs());
                }
                reported = false;
                continue;
            }
            let first = stuck_since.is_none();
            let since = *stuck_since.get_or_insert(asked);
            let what = BUSY
                .lock()
                .ok()
                .and_then(|b| b.clone())
                .map(|(what, at)| format!("{what} (for {} s)", at.elapsed().as_secs()))
                .unwrap_or_else(|| "nothing the app marked (the system or the web view)".into());
            if first {
                log::error!("main thread not answering for {} s; busy with: {what}", since.elapsed().as_secs());
            }
            if !reported && since.elapsed() >= REPORT_AFTER {
                reported = true;
                log::error!("main thread still not answering after {} s; busy with: {what}", since.elapsed().as_secs());
                write_report(&app, &what, since.elapsed());
            }
        }
    });
}

fn write_report(app: &AppHandle, what: &str, stuck: Duration) {
    let Some(path) = report_path(app) else { return };
    let mut text = format!(
        "Beatra {} stopped responding: the main thread gave no answer for {} s.\nBusy with: {what}\n(On macOS an open menu also pauses the main thread.)\nRecent log:\n",
        env!("CARGO_PKG_VERSION"),
        stuck.as_secs(),
    );
    for line in crate::devlog::recent(200) {
        text.push_str(&line);
        text.push('\n');
    }
    let _ = std::fs::write(path, text);
}

/// A report left by the last session (it stopped responding, or it crashed)
/// goes into this session's log, once.
fn report_previous(app: &AppHandle) {
    let Ok(dir) = app.path().app_data_dir() else { return };
    for (file, what) in [(REPORT, "stopped responding"), (crate::crash::REPORT, "crashed")] {
        let path = dir.join(file);
        let Ok(bytes) = std::fs::read(&path) else { continue };
        let _ = std::fs::remove_file(&path);
        log::warn!("the last session {what}; its report follows");
        // Not the lines it carried over from the session before it: a crash at
        // every start would otherwise nest each report in the next.
        for line in String::from_utf8_lossy(&bytes).lines().filter(|l| !l.contains("previous session |")).take(240) {
            log::warn!("previous session | {line}");
        }
    }
}
