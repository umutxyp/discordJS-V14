//! Self-repair at start-up.
//!
//! Only one Beatra runs at a time: a second launch asks the first to show its
//! window, then quits. When the first one is stuck (its main thread no longer
//! answers), that request goes unanswered and every launch seemed to close at
//! once. So a running Beatra leaves a sign of life (`instance`: its process id
//! and the time its main thread last answered, see `watchdog`), and a launch
//! that finds the sign stale, or (on Windows) a copy that the system reports as
//! not responding, closes that copy and starts normally.
//!
//! Repair (the "Beatra Repair" shortcut runs `Beatra --repair`; Settings →
//! Repair asks for it on the next start): every other copy is closed, window
//! positions go back to the default and the web view's caches are emptied. The
//! account, settings, library and saved songs stay. Two starts in a row that
//! end within their first seconds get the same treatment, minus the closing.

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const SIGN: &str = "instance";
const REQUEST: &str = "repair-requested";
const STARTING: &str = "starting";
/// How often a running copy rewrites its sign of life (see `alive`): the main
/// thread is still asked every five seconds (watchdog.rs), but the file is
/// rewritten only this often, so an idle Beatra does not write every 5 s.
const ALIVE_EVERY: Duration = Duration::from_secs(30);
/// A sign of life older than this means the copy is stuck. A healthy copy's
/// sign is at most ALIVE_EVERY plus one round of the watchdog (5 s between
/// asks, 5 s for the answer) old; this leaves room above that.
const STALE: Duration = Duration::from_secs(60);
/// A start that lives this long went well.
const STARTED_OK: Duration = Duration::from_secs(20);

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn dir() -> Option<PathBuf> {
    crate::devlog::data_dir()
}

/// What this start should do, decided before Tauri starts.
pub struct Start {
    /// Reset window positions and web view caches.
    pub repair: bool,
}

/// Runs before anything else of Tauri, so before the second-launch check.
pub fn preflight() -> Start {
    let asked = std::env::args().skip(1).any(|a| a == "--repair");
    let requested = dir().map(|d| d.join(REQUEST)).is_some_and(|p| std::fs::remove_file(p).is_ok());
    if asked {
        log::warn!("repair: started with --repair");
    } else if requested {
        log::warn!("repair: asked for in Settings");
    }
    let me = std::process::id();
    let mut closed = 0;
    let sign = read_sign();
    if let Some((pid, beat)) = sign {
        let ours = pid != me && is_beatra(pid);
        let silent = Duration::from_millis(now_ms().saturating_sub(beat));
        log::info!("start-up check: process {pid} last answered {} s ago ({})", silent.as_secs(), if ours { "a copy of Beatra" } else { "not running" });
        if ours {
            // After the computer slept, a healthy copy's sign is old too: give
            // it a moment to answer (its watchdog asks every five seconds, and
            // the first answer after a gap longer than ALIVE_EVERY rewrites the
            // sign at once, see `alive`).
            if asked || (silent > STALE && !refreshes(pid, beat)) {
                if asked {
                    log::warn!("repair: closing the running copy of Beatra (process {pid})");
                } else {
                    log::warn!("a copy of Beatra (process {pid}) has given no sign of life for {} s: closing it", silent.as_secs());
                }
                if kill(pid) {
                    closed += 1;
                }
            }
        }
    }
    let others: Vec<u32> = others(asked).into_iter().filter(|p| *p != me).collect();
    if !others.is_empty() {
        log::info!("start-up check: other copies {others:?}");
    }
    for pid in others {
        log::warn!("closing a copy of Beatra (process {pid}) that {}", if asked { "was running" } else { "the system reports as not responding" });
        if kill(pid) {
            closed += 1;
        }
    }
    if closed > 0 {
        log::warn!("repair: closed {closed} stuck or extra cop{}", if closed == 1 { "y" } else { "ies" });
    }
    Start { repair: asked || requested }
}

/// Waits a few seconds for a copy's sign of life to move on (longer than
/// the watchdog's five seconds between checks).
fn refreshes(pid: u32, beat: u64) -> bool {
    for _ in 0..40 {
        std::thread::sleep(Duration::from_millis(200));
        if read_sign().is_some_and(|(p, b)| p == pid && b != beat) {
            return true;
        }
    }
    false
}

/// Called from setup, once this is the copy that runs. Returns true when the
/// start should repair, because the last two ended within their first seconds.
pub fn begin(asked: bool) -> bool {
    let Some(dir) = dir() else { return asked };
    let marker = dir.join(STARTING);
    let early_ends: u32 = std::fs::read_to_string(&marker).ok().and_then(|s| s.trim().parse().ok()).unwrap_or(0);
    let _ = std::fs::write(&marker, (early_ends + 1).to_string());
    let safe = early_ends >= 2;
    if safe {
        log::warn!("repair: the last {early_ends} starts ended within their first seconds");
    }
    std::thread::spawn(move || {
        std::thread::sleep(STARTED_OK);
        let _ = std::fs::remove_file(&marker);
    });
    asked || safe
}

/// Clears what a repair resets. Run before the first web view is made.
pub fn repair(app: &tauri::AppHandle) {
    use tauri::Manager;
    let mut cleared = Vec::new();
    let paths = app.path();
    if let Ok(data) = paths.app_data_dir() {
        for f in [".window-state.json", "mini-position.json", crate::watchdog::REPORT_FILE] {
            if std::fs::remove_file(data.join(f)).is_ok() {
                cleared.push(f.to_string());
            }
        }
    }
    for d in webview_caches(app) {
        if d.exists() && std::fs::remove_dir_all(&d).is_ok() {
            cleared.push(d.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default());
        }
    }
    log::warn!("repair: reset {}", if cleared.is_empty() { "nothing (all clean)".to_string() } else { cleared.join(", ") });
}

/// The web view's own caches (never its storage, which holds settings of the
/// interface): WebView2's under the local app data folder, WebKit's under the
/// cache folder. Beatra's song and cover caches are elsewhere and stay.
fn webview_caches(app: &tauri::AppHandle) -> Vec<PathBuf> {
    use tauri::Manager;
    let mut out = Vec::new();
    #[cfg(target_os = "windows")]
    if let Ok(local) = app.path().app_local_data_dir() {
        let wv = local.join("EBWebView");
        for d in ["GrShaderCache", "ShaderCache", "Crashpad"] {
            out.push(wv.join(d));
        }
        for d in ["Cache", "Code Cache", "GPUCache", "DawnGraphiteCache", "DawnWebGPUCache"] {
            out.push(wv.join("Default").join(d));
        }
    }
    #[cfg(not(target_os = "windows"))]
    if let Ok(cache) = app.path().app_cache_dir() {
        out.push(cache.join("WebKit"));
        out.push(cache.join("fsCachedData"));
    }
    out
}

/// Called by the watchdog each time the main thread answers; the sign is
/// rewritten when ALIVE_EVERY has passed since the last time. Measured on the
/// wall clock, as the sign is: after the computer slept the first answer
/// rewrites it at once, so a launch waiting in `refreshes` sees it move.
pub fn alive() {
    use std::sync::atomic::{AtomicU64, Ordering};
    static WRITTEN_AT: AtomicU64 = AtomicU64::new(0);
    let now = now_ms();
    let last = WRITTEN_AT.load(Ordering::Relaxed);
    // A clock set back also rewrites it (`now < last`).
    if now >= last && now - last < ALIVE_EVERY.as_millis() as u64 {
        return;
    }
    if let Some(dir) = dir() {
        let tmp = dir.join(format!("{SIGN}.tmp"));
        if std::fs::write(&tmp, format!("{} {now}", std::process::id())).is_ok() && std::fs::rename(&tmp, dir.join(SIGN)).is_ok() {
            WRITTEN_AT.store(now, Ordering::Relaxed);
        }
    }
}

/// On a normal exit: no sign is left behind.
pub fn end() {
    if let Some(dir) = dir() {
        if read_sign().is_some_and(|(pid, _)| pid == std::process::id()) {
            let _ = std::fs::remove_file(dir.join(SIGN));
        }
        let _ = std::fs::remove_file(dir.join(STARTING));
    }
}

/// Settings → Repair: the next start repairs.
pub fn request() -> std::io::Result<()> {
    let dir = dir().ok_or_else(|| std::io::Error::other("no data folder"))?;
    std::fs::write(dir.join(REQUEST), b"1")
}

fn read_sign() -> Option<(u32, u64)> {
    let text = std::fs::read_to_string(dir()?.join(SIGN)).ok()?;
    let mut parts = text.split_whitespace();
    Some((parts.next()?.parse().ok()?, parts.next()?.parse().ok()?))
}

fn exe_name() -> Option<String> {
    std::env::current_exe().ok().and_then(|p| p.file_name().map(|n| n.to_string_lossy().into_owned()))
}

fn quiet(cmd: &mut std::process::Command) -> &mut std::process::Command {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd.stdin(std::process::Stdio::null()).stderr(std::process::Stdio::null())
}

fn output(cmd: &mut std::process::Command) -> String {
    quiet(cmd).output().map(|o| String::from_utf8_lossy(&o.stdout).into_owned()).unwrap_or_default()
}

/// The process exists and runs this same program.
fn is_beatra(pid: u32) -> bool {
    let Some(name) = exe_name() else { return false };
    #[cfg(target_os = "windows")]
    {
        let out = output(std::process::Command::new(system_tool("tasklist")).args(["/FI", &format!("PID eq {pid}"), "/FO", "CSV", "/NH"]));
        out.to_lowercase().contains(&format!("\"{}\"", name.to_lowercase()))
    }
    #[cfg(not(target_os = "windows"))]
    {
        let out = output(std::process::Command::new("ps").args(["-p", &pid.to_string(), "-o", "comm="]));
        let comm = out.trim();
        !comm.is_empty() && Path::new(comm).file_name().is_some_and(|n| n.to_string_lossy() == name)
    }
}

/// Other copies to close: on Windows those the system reports as not
/// responding, or with `all` every other copy. Elsewhere only with `all`.
fn others(all: bool) -> Vec<u32> {
    let Some(name) = exe_name() else { return Vec::new() };
    #[cfg(target_os = "windows")]
    {
        let mut args = vec!["/FI".to_string(), format!("IMAGENAME eq {name}")];
        if !all {
            args.extend(["/FI".to_string(), "STATUS eq NOT RESPONDING".to_string()]);
        }
        args.extend(["/FO".into(), "CSV".into(), "/NH".into()]);
        let out = output(std::process::Command::new(system_tool("tasklist")).args(&args));
        out.lines()
            .filter(|l| l.to_lowercase().starts_with(&format!("\"{}\"", name.to_lowercase())))
            .filter_map(|l| l.split("\",\"").nth(1).and_then(|p| p.trim_matches('"').parse().ok()))
            .collect()
    }
    #[cfg(not(target_os = "windows"))]
    {
        if !all {
            return Vec::new();
        }
        let out = output(std::process::Command::new("ps").args(["-axo", "pid=,comm="]));
        out.lines()
            .filter_map(|l| {
                let l = l.trim();
                let (pid, comm) = l.split_once(char::is_whitespace)?;
                let ours = Path::new(comm.trim()).file_name().is_some_and(|n| n.to_string_lossy() == name);
                if ours { pid.parse().ok() } else { None }
            })
            .collect()
    }
}

/// Ends a copy (with its web view processes) and waits briefly for it to go.
fn kill(pid: u32) -> bool {
    #[cfg(target_os = "windows")]
    let ok = quiet(std::process::Command::new(system_tool("taskkill")).args(["/PID", &pid.to_string(), "/T", "/F"])).status().is_ok_and(|s| s.success());
    #[cfg(not(target_os = "windows"))]
    let ok = quiet(std::process::Command::new("kill").args(["-9", &pid.to_string()])).status().is_ok_and(|s| s.success());
    for _ in 0..30 {
        if !is_beatra(pid) {
            return true;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    ok
}

/// A Windows tool by its full path in System32: looked up by name, Windows
/// tries the app's own folder (which the user can write to) before System32.
#[cfg(target_os = "windows")]
fn system_tool(name: &str) -> std::path::PathBuf {
    let root = std::env::var_os("SystemRoot").filter(|r| !r.is_empty()).unwrap_or_else(|| "C:\\Windows".into());
    std::path::PathBuf::from(root).join("System32").join(format!("{name}.exe"))
}

#[cfg(test)]
mod tests {
    #[test]
    fn tasklist_rows() {
        let row = "\"Beatra.exe\",\"4242\",\"Console\",\"1\",\"85,312 K\"";
        let pid: Option<u32> = row.split("\",\"").nth(1).and_then(|p| p.trim_matches('"').parse().ok());
        assert_eq!(pid, Some(4242));
    }
}
