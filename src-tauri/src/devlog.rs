//! The diagnostic log behind Settings → Developer mode.
//!
//! Every `log::` line of the app (Info and up) and of its dependencies (Warn
//! and up), plus what the web view reports through `dev_log`, goes into a
//! bounded list in memory, and into `beatra.log` next to the app's data, so a
//! session that ended in a crash, or an app that does not open at all, still
//! leaves its log behind. Nothing leaves the computer: the person copies the
//! text, or sends the file, themselves.
//!
//! Every line is cleaned before it is kept: URLs lose their query (stream URLs
//! carry signatures and the listener's IP), and anything that looks like a
//! token, a cookie, a key, a JWT or an email address is masked.

use std::collections::{HashMap, VecDeque};
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use log::{Level, LevelFilter, Log, Metadata, Record};

use crate::AppState;

/// Lines kept; the oldest go first.
const MAX_LINES: usize = 3000;
/// Longest message kept, in characters.
const MAX_MESSAGE: usize = 2000;
/// Lines the web view may send in one second; the rest are counted, not kept.
const WEB_LINES_PER_SEC: u32 = 50;

/// The same line again within this long is counted, not kept: offline, every
/// failed request says the same thing, and the log would hold nothing else.
const REPEAT_WINDOW: Duration = Duration::from_secs(60);
/// Different lines remembered for that.
const REPEAT_KEYS: usize = 64;

/// When a line was last kept, and how often it came again since.
struct Seen {
    at: Instant,
    again: u32,
}

/// What to do with a line, given when it was last kept: keep it (saying how
/// often it came in between), or only count it.
fn repeat_check(seen: &mut HashMap<String, Seen>, body: &str, now: Instant) -> Option<u32> {
    if let Some(s) = seen.get_mut(body) {
        if now.duration_since(s.at) < REPEAT_WINDOW {
            s.again = s.again.saturating_add(1);
            return None;
        }
        let again = s.again;
        *s = Seen { at: now, again: 0 };
        return Some(again);
    }
    if seen.len() >= REPEAT_KEYS {
        seen.retain(|_, s| now.duration_since(s.at) < REPEAT_WINDOW);
        if seen.len() >= REPEAT_KEYS {
            seen.clear();
        }
    }
    seen.insert(body.to_string(), Seen { at: now, again: 0 });
    Some(0)
}

struct Rate {
    second: u64,
    count: u32,
    dropped: u32,
}

/// The log file is started afresh above this size (the old one is kept once).
const MAX_FILE_BYTES: u64 = 2 * 1024 * 1024;
pub const LOG_FILE: &str = "beatra.log";

struct LogFile {
    file: std::fs::File,
    written: u64,
}

struct DevLog {
    lines: Mutex<VecDeque<String>>,
    file: Mutex<Option<LogFile>>,
    rate: Mutex<Rate>,
    seen: Mutex<HashMap<String, Seen>>,
    /// The person's home folder, shown as "~" (it usually holds their name).
    home: Option<String>,
}

fn store() -> &'static DevLog {
    static STORE: OnceLock<DevLog> = OnceLock::new();
    STORE.get_or_init(|| DevLog {
        lines: Mutex::new(VecDeque::with_capacity(256)),
        file: Mutex::new(open_file()),
        rate: Mutex::new(Rate { second: 0, count: 0, dropped: 0 }),
        seen: Mutex::new(HashMap::new()),
        home: std::env::var("HOME")
            .or_else(|_| std::env::var("USERPROFILE"))
            .ok()
            .filter(|h| h.len() > 3),
    })
}

/// The app's data folder, as Tauri names it (the data folder plus the app's
/// identifier), known before Tauri starts.
pub fn data_dir() -> Option<PathBuf> {
    const ID: &str = "app.beatra.desktop";
    #[cfg(target_os = "windows")]
    let base = std::env::var_os("APPDATA").map(PathBuf::from);
    #[cfg(target_os = "macos")]
    let base = std::env::var_os("HOME").map(|h| PathBuf::from(h).join("Library/Application Support"));
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let base = std::env::var_os("XDG_DATA_HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".local/share")));
    base.filter(|p| p.is_absolute()).map(|b| b.join(ID))
}

fn open_file() -> Option<LogFile> {
    let dir = data_dir()?;
    std::fs::create_dir_all(&dir).ok()?;
    let path = dir.join(LOG_FILE);
    if std::fs::metadata(&path).map(|m| m.len() > MAX_FILE_BYTES / 2).unwrap_or(false) {
        let _ = std::fs::rename(&path, dir.join("beatra.old.log"));
    }
    let file = std::fs::OpenOptions::new().create(true).append(true).open(&path).ok()?;
    let written = file.metadata().map(|m| m.len()).unwrap_or(0);
    Some(LogFile { file, written })
}

/// Appends a line to the log file. Unbuffered, so the line is with the system
/// even if the app is gone a moment later.
fn write_file(log: &DevLog, line: &str) {
    let Ok(mut slot) = log.file.lock() else { return };
    if slot.as_ref().is_some_and(|f| f.written > MAX_FILE_BYTES) {
        *slot = None;
        if let Some(dir) = data_dir() {
            let _ = std::fs::rename(dir.join(LOG_FILE), dir.join("beatra.old.log"));
        }
        *slot = open_file();
    }
    if let Some(f) = slot.as_mut() {
        let mut bytes = Vec::with_capacity(line.len() + 1);
        bytes.extend_from_slice(line.as_bytes());
        bytes.push(b'\n');
        if f.file.write_all(&bytes).is_ok() {
            f.written += bytes.len() as u64;
        }
    }
}

fn now_millis() -> u128 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0)
}

/// UTC time of day, HH:MM:SS.mmm.
fn clock(millis: u128) -> String {
    let day = (millis % 86_400_000) as u64;
    let (h, m, s, ms) = (day / 3_600_000, day / 60_000 % 60, day / 1000 % 60, day % 1000);
    format!("{h:02}:{m:02}:{s:02}.{ms:03}")
}

/// This crate's own lines (by module path), as opposed to a dependency's.
fn is_ours(target: &str) -> bool {
    target.starts_with("beatra_desktop_lib") || target.starts_with("beatra_player") || target.starts_with("Beatra") || target == "web"
}

/// The module for our own lines ("media"), the crate for a dependency's ("reqwest").
fn short_target(target: &str) -> &str {
    if is_ours(target) {
        target.rsplit("::").next().unwrap_or(target)
    } else {
        target.split("::").next().unwrap_or(target)
    }
}

fn truncate(message: &str) -> String {
    if message.chars().count() <= MAX_MESSAGE {
        return message.to_string();
    }
    let mut cut: String = message.chars().take(MAX_MESSAGE).collect();
    cut.push('…');
    cut
}

fn push(level: Level, target: &str, message: &str) {
    let log = store();
    let mut clean = redact(&truncate(message).replace(['\r', '\n'], " ⏎ "));
    if let Some(home) = &log.home {
        clean = clean.replace(home.as_str(), "~");
    }
    let body = format!("{:<5} [{}] {}", level.as_str(), short_target(target), clean);
    let again = match log.seen.lock() {
        Ok(mut seen) => repeat_check(&mut seen, &body, Instant::now()),
        Err(_) => Some(0),
    };
    let Some(again) = again else { return };
    let line = match again {
        0 => format!("{} {body}", clock(now_millis())),
        n => format!("{} {body} (and {n}× more in the minute before)", clock(now_millis())),
    };
    write_file(log, &line);
    if let Ok(mut lines) = log.lines.lock() {
        while lines.len() >= MAX_LINES {
            lines.pop_front();
        }
        lines.push_back(line);
    }
}

struct Logger;

impl Log for Logger {
    fn enabled(&self, metadata: &Metadata) -> bool {
        let floor = if is_ours(metadata.target()) {
            Level::Info
        } else if metadata.target().starts_with("discord_rich_presence") {
            // It warns on every look for a Discord that is not running (discord.rs retries quietly).
            Level::Error
        } else {
            Level::Warn
        };
        metadata.level() <= floor
    }

    fn log(&self, record: &Record) {
        if self.enabled(record.metadata()) {
            push(record.level(), record.target(), &record.args().to_string());
        }
    }

    fn flush(&self) {}
}

/// Installs the logger. Called once, first thing at start-up.
pub fn init() {
    static LOGGER: Logger = Logger;
    if log::set_logger(&LOGGER).is_ok() {
        log::set_max_level(LevelFilter::Info);
    }
    write_file(store(), &format!("──── {} Beatra {} starting (process {})", clock(now_millis()), env!("CARGO_PKG_VERSION"), std::process::id()));
}

// ── Redaction ────────────────────────────────────────────────────────────────

const MASK: &str = "[redacted]";

/// Removes what must never be in a log someone sends us. Applied to every line.
pub fn redact(text: &str) -> String {
    let text = redact_urls(text);
    let text = redact_bearer(&text);
    let text = redact_pairs(&text);
    redact_words(&text)
}

fn is_scheme_char(c: char) -> bool {
    c.is_ascii_alphanumeric() || matches!(c, '+' | '-' | '.')
}

fn ends_url(c: char) -> bool {
    c.is_whitespace() || matches!(c, '"' | '\'' | '<' | '>' | '`' | ')' | ']' | '}' | ',' | '|')
}

/// URLs keep their scheme, host and path, never their query or fragment.
/// YouTube's media hosts name the listener's local cache node, so for those
/// only the domain stays.
fn redact_urls(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(at) = rest.find("://") {
        let before = &rest[..at];
        let scheme_len = before.chars().rev().take_while(|c| is_scheme_char(*c)).map(char::len_utf8).sum::<usize>();
        if scheme_len == 0 {
            out.push_str(&rest[..at + 3]);
            rest = &rest[at + 3..];
            continue;
        }
        out.push_str(&before[..before.len() - scheme_len]);
        let start = at - scheme_len;
        let mut end = rest[at + 3..].find(ends_url).map(|i| at + 3 + i).unwrap_or(rest.len());
        // Punctuation that ends a sentence is not part of the URL.
        while end > at + 3 && matches!(rest.as_bytes()[end - 1], b'.' | b':' | b';' | b'!' | b',') {
            end -= 1;
        }
        let url = &rest[start..end];
        let (base, cut) = match url.find(['?', '#']) {
            Some(i) => (&url[..i], true),
            None => (url, false),
        };
        // user:password@ before the host.
        let base = match base.split_once("://") {
            Some((scheme, after)) => {
                let host_end = after.find('/').unwrap_or(after.len());
                match after[..host_end].rfind('@') {
                    Some(i) => format!("{scheme}://{MASK}@{}", &after[i + 1..]),
                    None => base.to_string(),
                }
            }
            None => base.to_string(),
        };
        let host = base.split_once("://").map(|(_, a)| a.split('/').next().unwrap_or("")).unwrap_or("");
        if host.ends_with(".googlevideo.com") {
            let scheme = base.split_once("://").map(|(s, _)| s).unwrap_or("https");
            out.push_str(&format!("{scheme}://*.googlevideo.com/…"));
        } else {
            out.push_str(&base);
            if cut {
                out.push_str("?…");
            }
        }
        rest = &rest[end..];
    }
    out.push_str(rest);
    out
}

/// "Bearer <token>" and "Basic <credentials>".
fn redact_bearer(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut words = text.split_inclusive(char::is_whitespace).peekable();
    while let Some(word) = words.next() {
        out.push_str(word);
        let bare = word.trim_end().trim_start_matches(['"', '\'']);
        if bare.eq_ignore_ascii_case("bearer") || bare.eq_ignore_ascii_case("basic") {
            if let Some(next) = words.next() {
                let trimmed = next.trim_end();
                out.push_str(MASK);
                out.push_str(&next[trimmed.len()..]);
            }
        }
    }
    out
}

/// Keys whose value is masked: (name, also after a colon, the whole rest of
/// the line). A key also matches at the end of a longer one joined with _ or -
/// (refresh_token, api-key, Set-Cookie).
const SECRET_KEYS: &[(&str, bool, bool)] = &[
    ("token", true, false),
    ("authorization", true, true),
    ("cookie", true, true),
    ("cookies", true, true),
    ("password", true, false),
    ("passwd", true, false),
    ("secret", true, false),
    ("key", true, false),
    ("sig", true, false),
    ("lsig", true, false),
    ("signature", true, false),
    ("pot", true, false),
    ("session", true, false),
    ("sessionid", true, false),
    ("sid", true, false),
    ("ip", false, false),
    ("verifier", true, false),
];

fn is_key_char(c: u8) -> bool {
    c.is_ascii_alphanumeric()
}

/// key=value, key: value and "key": "value" with a secret-looking key.
fn redact_pairs(text: &str) -> String {
    let bytes = text.as_bytes();
    let lower = text.to_ascii_lowercase();
    let lower = lower.as_bytes();
    let mut out = String::with_capacity(text.len());
    let mut copied = 0;
    let mut i = 0;
    while i < bytes.len() {
        // The start of a word (the key's own start, or right after _ / -).
        if i > 0 && is_key_char(bytes[i - 1]) {
            i += 1;
            continue;
        }
        let mut matched = None;
        for (key, colon, greedy) in SECRET_KEYS {
            let k = key.as_bytes();
            if lower[i..].starts_with(k) && !bytes.get(i + k.len()).copied().is_some_and(|c| is_key_char(c) || c == b'_' || c == b'-') {
                // Skip a closing quote and spaces before the separator.
                let mut j = i + k.len();
                if matches!(bytes.get(j), Some(b'"') | Some(b'\'')) {
                    j += 1;
                }
                while bytes.get(j) == Some(&b' ') {
                    j += 1;
                }
                match bytes.get(j) {
                    Some(b'=') => matched = Some((j + 1, *greedy)),
                    Some(b':') if *colon => matched = Some((j + 1, *greedy)),
                    _ => {}
                }
                if matched.is_some() {
                    break;
                }
            }
        }
        let Some((mut v, greedy)) = matched else {
            i += 1;
            continue;
        };
        while bytes.get(v) == Some(&b' ') {
            v += 1;
        }
        let quote = match bytes.get(v) {
            Some(q @ (b'"' | b'\'')) => {
                v += 1;
                Some(*q)
            }
            _ => None,
        };
        let mut end = v;
        while end < bytes.len() {
            let c = bytes[end];
            let stop = match quote {
                Some(q) => c == q,
                None if greedy => false,
                None => c.is_ascii_whitespace() || matches!(c, b'&' | b';' | b',' | b'"' | b'\'' | b')' | b']' | b'}' | b'>'),
            };
            if stop {
                break;
            }
            end += 1;
        }
        if end > v {
            out.push_str(&text[copied..v]);
            out.push_str(MASK);
            copied = end;
        }
        i = end.max(i + 1);
    }
    out.push_str(&text[copied..]);
    out
}

fn is_word_char(c: char) -> bool {
    c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '%' | '+' | '@' | '-')
}

fn is_b64url(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-')
}

fn looks_like_email(word: &str) -> bool {
    let Some((local, domain)) = word.split_once('@') else { return false };
    let Some((_, tld)) = domain.rsplit_once('.') else { return false };
    !local.is_empty()
        && local.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '%' | '+' | '-'))
        && domain.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-'))
        && tld.len() >= 2
        && tld.chars().all(|c| c.is_ascii_alphabetic())
}

fn looks_like_jwt(word: &str) -> bool {
    let parts: Vec<&str> = word.split('.').collect();
    parts.len() == 3
        && parts.iter().all(|p| is_b64url(p))
        && (parts[0].starts_with("eyJ") || parts.iter().all(|p| p.len() >= 10))
}

/// Long runs of digits (Discord account ids are 17–20 digits) become "[id]".
fn mask_ids(word: &str) -> String {
    let mut out = String::with_capacity(word.len());
    let mut run = String::new();
    let flush = |run: &mut String, out: &mut String| {
        if run.len() >= 15 {
            out.push_str("[id]");
        } else {
            out.push_str(run);
        }
        run.clear();
    };
    for c in word.chars() {
        if c.is_ascii_digit() {
            run.push(c);
        } else {
            flush(&mut run, &mut out);
            out.push(c);
        }
    }
    flush(&mut run, &mut out);
    out
}

fn clean_word(word: &str) -> String {
    let trimmed = word.trim_end_matches('.');
    let tail = &word[trimmed.len()..];
    if looks_like_email(trimmed) {
        return format!("[email]{tail}");
    }
    if looks_like_jwt(trimmed) {
        return format!("[jwt]{tail}");
    }
    // Beatra's own access and refresh tokens.
    if trimmed.starts_with("bda_") || trimmed.starts_with("bdr_") {
        return format!("[token]{tail}");
    }
    mask_ids(word)
}

/// Emails, JWTs, Beatra tokens and account ids, word by word.
fn redact_words(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut word = String::new();
    for c in text.chars() {
        if is_word_char(c) {
            word.push(c);
        } else {
            if !word.is_empty() {
                out.push_str(&clean_word(&word));
                word.clear();
            }
            out.push(c);
        }
    }
    if !word.is_empty() {
        out.push_str(&clean_word(&word));
    }
    out
}

// ── commands ─────────────────────────────────────────────────────────────────

/// A line from the web view (player events, uncaught errors, console warnings).
#[tauri::command(async)]
pub fn dev_log(level: String, message: String) {
    let level = match level.as_str() {
        "error" => Level::Error,
        "warn" => Level::Warn,
        "debug" => Level::Debug,
        _ => Level::Info,
    };
    let log = store();
    let second = (now_millis() / 1000) as u64;
    let dropped = {
        let Ok(mut rate) = log.rate.lock() else { return };
        let mut dropped = 0;
        if rate.second != second {
            dropped = rate.dropped;
            *rate = Rate { second, count: 0, dropped: 0 };
        }
        if rate.count >= WEB_LINES_PER_SEC {
            rate.dropped += 1;
            return;
        }
        rate.count += 1;
        dropped
    };
    if dropped > 0 {
        push(Level::Warn, "web", &format!("{dropped} lines dropped (too many at once)"));
    }
    push(level, "web", &message);
}

fn webview_version() -> String {
    tauri::webview_version().unwrap_or_else(|_| "unknown".into())
}

#[cfg(target_os = "windows")]
fn os_version() -> String {
    let v = windows_version::OsVersion::current();
    format!("{}.{}.{}", v.major, v.minor, v.build)
}

#[cfg(not(target_os = "windows"))]
fn os_version() -> String {
    String::new()
}

/// The last `n` lines of the log (for the watchdog's report).
pub fn recent(n: usize) -> Vec<String> {
    store().lines.lock().map(|l| l.iter().rev().take(n).rev().cloned().collect()).unwrap_or_default()
}

/// The one line about this computer written at start-up.
pub fn log_environment() {
    log::info!(
        "Beatra {} on {} {} ({}), webview {}",
        env!("CARGO_PKG_VERSION"),
        std::env::consts::OS,
        os_version(),
        std::env::consts::ARCH,
        webview_version()
    );
}

/// The whole log as text, with what matters for playback first. Put together
/// on a blocking thread (thousands of lines, and the web view's version asked
/// of the system): a command marked async would run on the async runtime's
/// workers, which the media:// answers share.
#[tauri::command]
pub async fn dev_logs(app: tauri::AppHandle) -> String {
    tauri::async_runtime::spawn_blocking(move || log_text(&app)).await.unwrap_or_default()
}

fn log_text(app: &tauri::AppHandle) -> String {
    let state = tauri::Manager::state::<AppState>(app);
    let s = state.settings.get();
    let cap = state.extractor.quality_cap();
    let lines = store().lines.lock().map(|l| l.iter().cloned().collect::<Vec<_>>()).unwrap_or_default();
    let mut text = format!(
        "Beatra {version} diagnostic log (times in UTC, written {now})\n\
         System: {os} {os_version} ({arch})\n\
         WebView: {webview}\n\
         Settings: developer mode {dev}, quality cap {cap}, normalize {normalize}, crossfade {crossfade} s, \
         equalizer {eq}, volume {volume:.2}, cache limit {cache} MB, language {language}\n\
         Lines: {count}\n\
         ────────────────────────────────────────\n",
        version = env!("CARGO_PKG_VERSION"),
        now = clock(now_millis()),
        os = std::env::consts::OS,
        os_version = os_version(),
        arch = std::env::consts::ARCH,
        webview = webview_version(),
        dev = if s.developer_mode { "on" } else { "off" },
        cap = if cap == 0 { "none".to_string() } else { format!("{cap} kbps") },
        normalize = if s.normalize { "on" } else { "off" },
        crossfade = s.crossfade_sec,
        eq = if s.eq_enabled { "on" } else { "off" },
        volume = s.volume,
        cache = s.cache_limit_mb,
        language = s.language,
        count = lines.len(),
    );
    for line in lines {
        text.push_str(&line);
        text.push('\n');
    }
    text
}

#[tauri::command(async)]
pub fn dev_logs_clear() {
    if let Ok(mut lines) = store().lines.lock() {
        lines.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn urls_lose_their_query() {
        assert_eq!(redact("GET https://beatra.app/api/x?token=abc&y=1 failed"), "GET https://beatra.app/api/x?… failed");
        assert_eq!(redact("see https://beatra.app/desktop."), "see https://beatra.app/desktop.");
        assert_eq!(redact("(https://example.com/a#frag)"), "(https://example.com/a?…)");
        assert_eq!(redact("https://user:pw@example.com/a"), "https://[redacted]@example.com/a");
        assert_eq!(redact("no url here: a://"), "no url here: a://");
    }

    #[test]
    fn stream_urls_keep_only_the_domain() {
        let url = "https://rr3---sn-4g5e6nzz.googlevideo.com/videoplayback?expire=1&ip=1.2.3.4&sig=AOq0QJ8&pot=Mn&range=0-1";
        assert_eq!(redact(&format!("chunk {url}: 403")), "chunk https://*.googlevideo.com/…: 403");
    }

    #[test]
    fn secrets_in_pairs() {
        assert_eq!(redact("token=abc123 next"), "token=[redacted] next");
        assert_eq!(redact("refresh_token=bdr_xyz&a=1"), "refresh_token=[redacted]&a=1");
        assert_eq!(redact("expire=1&ip=1.2.3.4&sig=XYZ&pot=Mn0&key=AIza1"), "expire=1&ip=[redacted]&sig=[redacted]&pot=[redacted]&key=[redacted]");
        assert_eq!(redact(r#"{"access_token": "abc.def", "ok": true}"#), r#"{"access_token": "[redacted]", "ok": true}"#);
        assert_eq!(redact("Cookie: SID=abcd; HSID=efgh"), "Cookie: [redacted]");
        assert_eq!(redact("Set-Cookie: a=b"), "Set-Cookie: [redacted]");
        assert_eq!(redact("api-key: 12345"), "api-key: [redacted]");
        // Not secrets: words that only end like one, and error codes.
        assert_eq!(redact("monkey=1 hotkey: x"), "monkey=1 hotkey: x");
        assert_eq!(redact("prepare failed: unavailable"), "prepare failed: unavailable");
    }

    #[test]
    fn authorization_and_bearer() {
        let out = redact("Authorization: Bearer abc.def.ghi");
        assert!(!out.contains("abc"), "{out}");
        assert_eq!(redact("sent bearer xyz123 to server"), "sent bearer [redacted] to server");
    }

    #[test]
    fn jwts_emails_tokens_ids() {
        let jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.dBjftJeZ4CVPmB92K27uhbUJU1p1r_wW1gFWFOEjXk";
        assert_eq!(redact(&format!("got {jwt}.")), "got [jwt].");
        assert_eq!(redact("mail someone.name+x@example.co.uk now"), "mail [email] now");
        assert_eq!(redact("token bda_0123456789abcdef in use"), "token [token] in use");
        assert_eq!(redact("/api/desktop/v1/user/123456789012345678"), "/api/desktop/v1/user/[id]");
        // Ordinary text stays as it is.
        assert_eq!(redact("prepare dQw4w9WgXcQ: audio/webm 3456789 bytes"), "prepare dQw4w9WgXcQ: audio/webm 3456789 bytes");
        assert_eq!(redact("media.localhost beatra_desktop_lib.media"), "media.localhost beatra_desktop_lib.media");
    }

    #[test]
    fn clock_and_targets() {
        assert_eq!(clock(0), "00:00:00.000");
        assert_eq!(clock(86_400_000 + 3_723_004), "01:02:03.004");
        assert_eq!(short_target("beatra_desktop_lib::media"), "media");
        assert_eq!(short_target("reqwest::connect"), "reqwest");
        assert_eq!(short_target("web"), "web");
    }

    #[test]
    fn long_messages_are_cut() {
        let long = "x".repeat(MAX_MESSAGE + 50);
        assert_eq!(truncate(&long).chars().count(), MAX_MESSAGE + 1);
    }

    #[test]
    fn the_same_line_again_is_counted() {
        let mut seen = HashMap::new();
        let t0 = Instant::now();
        assert_eq!(repeat_check(&mut seen, "WARN [error] network error", t0), Some(0));
        assert_eq!(repeat_check(&mut seen, "WARN [error] network error", t0 + Duration::from_secs(5)), None);
        assert_eq!(repeat_check(&mut seen, "WARN [auth] refresh failed", t0 + Duration::from_secs(6)), Some(0));
        assert_eq!(repeat_check(&mut seen, "WARN [error] network error", t0 + Duration::from_secs(30)), None);
        // A minute on, it is kept again, with the count of those left out.
        assert_eq!(repeat_check(&mut seen, "WARN [error] network error", t0 + REPEAT_WINDOW), Some(2));
        assert_eq!(repeat_check(&mut seen, "WARN [error] network error", t0 + REPEAT_WINDOW * 3), Some(0));
        // Never more than REPEAT_KEYS lines remembered.
        for i in 0..200 {
            repeat_check(&mut seen, &format!("line {i}"), t0);
        }
        assert!(seen.len() <= REPEAT_KEYS);
    }

}
