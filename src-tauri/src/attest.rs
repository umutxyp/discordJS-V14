//! The proof-of-origin key, earned on a YouTube page.
//!
//! YouTube serves a full song only when the stream URL carries a token minted
//! for that video, and its attestation (BotGuard) hands out the key to mint
//! them only to code running on a youtube.com page. So the app keeps one more
//! hidden window, "attest", showing https://www.youtube.com/robots.txt (plain
//! text, no script of YouTube's own), and runs the attestation there with
//! attest_page.js — on this device, from this device's IP, like YouTube's own
//! web player. The Beatra server is never involved.
//!
//! That window is granted no command at all, may not navigate anywhere else,
//! and never sees anything of the app's. The app drives it from here:
//! evaluate `__beatraAttest.start(...)`, then read the answer back with
//! `__beatraAttest.poll(id)`. The resolver window asks for tokens through
//! `attest_call`; every value going either way is checked.

use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

use crate::error::{AppError, AppResult};
use crate::ytpage::{is_robots_txt, YtPage};
use crate::AppState;

const PAGE: YtPage = YtPage {
    label: "attest",
    url: "https://www.youtube.com/robots.txt?beatra-attest=1",
    script: include_str!("attest_page.js"),
    global: "__beatraAttest",
    allow: allowed,
};
/// The public request key YouTube's own web client uses; not a secret.
const REQUEST_KEY: &str = "O43z0dpjhgX20SCx4KAo";

#[derive(Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum AttestRequest {
    /// Run the attestation with the challenge the resolver fetched.
    #[serde(rename_all = "camelCase")]
    Attest {
        program: String,
        global_name: String,
        interpreter_url: Option<String>,
        interpreter_js: Option<String>,
    },
    /// Mint a token bound to a video ID.
    Mint { binding: String },
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AttestAnswer {
    #[serde(skip_serializing_if = "Option::is_none")]
    ttl: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    token: Option<String>,
}

#[derive(Default)]
pub struct Attester {
    next_job: AtomicU64,
    /// One job at a time: the page holds a single minting key.
    busy: tokio::sync::Mutex<()>,
}

/// The only page the window may show (and its realm frame).
fn allowed(url: &url::Url) -> bool {
    url.as_str() == "about:blank" || is_robots_txt(url)
}

fn is_global_name(s: &str) -> bool {
    let mut chars = s.chars();
    matches!(chars.next(), Some(c) if c.is_ascii_alphabetic() || c == '_' || c == '$')
        && s.len() <= 64
        && chars.all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '$')
}

fn is_binding(s: &str) -> bool {
    (1..=128).contains(&s.len()) && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

fn is_token(s: &str) -> bool {
    (16..=4096).contains(&s.len()) && s.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '='))
}

/// BotGuard's VM script lives on www.google.com/js/; nothing else is loaded.
fn interpreter_url(raw: &str) -> Option<String> {
    let full = if raw.starts_with("//") { format!("https:{raw}") } else { raw.to_string() };
    if full.len() > 1024 {
        return None;
    }
    let url = url::Url::parse(&full).ok()?;
    let ok = url.scheme() == "https"
        && url.host_str() == Some("www.google.com")
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
        && url.path().starts_with("/js/")
        && url.path().ends_with(".js");
    ok.then(|| url.to_string())
}

impl Attester {
    async fn run(&self, app: &AppHandle, kind: &str, args: serde_json::Value, timeout: Duration) -> AppResult<serde_json::Value> {
        let _one = self.busy.lock().await;
        let window = PAGE.ready(app).await?;
        let id = self.next_job.fetch_add(1, Ordering::Relaxed) + 1;
        let args = serde_json::to_string(&serde_json::to_string(&args).map_err(|_| AppError::Internal)?).map_err(|_| AppError::Internal)?;
        let kind_js = serde_json::to_string(kind).map_err(|_| AppError::Internal)?;
        let started = YtPage::eval(&window, format!("window.__beatraAttest.start({id}, {kind_js}, {args})")).await;
        if started.as_deref() != Some("ok") {
            return Err(AppError::Unavailable);
        }
        let deadline = Instant::now() + timeout;
        loop {
            tokio::time::sleep(Duration::from_millis(100)).await;
            let polled = YtPage::eval(&window, format!("window.__beatraAttest ? window.__beatraAttest.poll({id}) : 'gone'")).await;
            match polled.as_deref() {
                Some("") | None => {}
                Some("gone") => return Err(AppError::Unavailable),
                Some(text) => return serde_json::from_str(text).map_err(|_| AppError::Unavailable),
            }
            if Instant::now() > deadline {
                return Err(AppError::Timeout);
            }
        }
    }

    pub async fn call(&self, app: &AppHandle, request: AttestRequest) -> Result<AttestAnswer, String> {
        let (kind, args, timeout) = match request {
            AttestRequest::Attest { program, global_name, interpreter_url: url, interpreter_js } => {
                if program.is_empty() || program.len() > 1024 * 1024 || !is_global_name(&global_name) {
                    return Err("bad challenge".into());
                }
                let url = match url.as_deref() {
                    Some(raw) if !raw.is_empty() => Some(interpreter_url(raw).ok_or("bad vm url")?),
                    _ => None,
                };
                let js = interpreter_js.filter(|js| !js.is_empty());
                if js.as_ref().is_some_and(|js| js.len() > 2 * 1024 * 1024) || (url.is_none() && js.is_none()) {
                    return Err("bad vm".into());
                }
                let args = serde_json::json!({
                    "program": program,
                    "globalName": global_name,
                    "interpreterUrl": url,
                    "interpreterJs": js,
                    "requestKey": REQUEST_KEY,
                });
                ("attest", args, Duration::from_secs(60))
            }
            AttestRequest::Mint { binding } => {
                if !is_binding(&binding) {
                    return Err("bad binding".into());
                }
                ("mint", serde_json::json!({ "binding": binding }), Duration::from_secs(12))
            }
        };

        let value = self.run(app, kind, args, timeout).await.map_err(|e| {
            log::warn!("attest {kind}: {e}");
            e.to_string()
        })?;
        if value.get("ok").and_then(|v| v.as_bool()) != Some(true) {
            let reason: String = value.get("error").and_then(|v| v.as_str()).unwrap_or("failed").chars().take(200).collect();
            #[cfg(debug_assertions)]
            eprintln!("[attest] {kind}: {reason}");
            log::warn!("attest {kind}: {reason}");
            return Err(reason);
        }
        let mut answer = AttestAnswer::default();
        if kind == "attest" {
            answer.ttl = Some(value.get("ttl").and_then(|v| v.as_u64()).unwrap_or(3600).clamp(60, 86_400));
            #[cfg(debug_assertions)]
            eprintln!("[attest] attested (key valid {} s)", answer.ttl.unwrap_or(0));
            log::info!("attest: attested (key valid {} s)", answer.ttl.unwrap_or(0));
        } else {
            let token = value.get("token").and_then(|v| v.as_str()).filter(|t| is_token(t)).ok_or("bad token")?;
            answer.token = Some(token.to_string());
        }
        Ok(answer)
    }
}

/// The resolver window's way to ask for a proof-of-origin token.
#[tauri::command]
pub async fn attest_call(window: tauri::Window, app: AppHandle, state: State<'_, AppState>, request: AttestRequest) -> Result<AttestAnswer, String> {
    if window.label() != "extractor" {
        return Err(AppError::Forbidden.to_string());
    }
    state.attester.call(&app, request).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_robots_txt_on_youtube() {
        let ok = |s: &str| allowed(&url::Url::parse(s).unwrap());
        assert!(ok("https://www.youtube.com/robots.txt?beatra-attest=1"));
        assert!(ok("https://www.youtube.com/robots.txt?beatra-realm=1"));
        assert!(ok("about:blank"));
        assert!(!ok("https://www.youtube.com/"));
        assert!(!ok("https://www.youtube.com/watch?v=abc"));
        assert!(!ok("http://www.youtube.com/robots.txt"));
        assert!(!ok("https://www.youtube.com:444/robots.txt"));
        assert!(!ok("https://evil.example/robots.txt"));
        assert!(!ok("https://user@www.youtube.com/robots.txt"));
        assert!(!ok("https://www.youtube.com.evil.example/robots.txt"));
    }

    #[test]
    fn vm_url_only_from_google_js() {
        assert!(interpreter_url("//www.google.com/js/th/abc.js").is_some());
        assert!(interpreter_url("https://www.google.com/js/th/abc.js").is_some());
        assert!(interpreter_url("https://www.google.com.evil.example/js/a.js").is_none());
        assert!(interpreter_url("https://www.google.com/other/a.js").is_none());
        assert!(interpreter_url("http://www.google.com/js/a.js").is_none());
        assert!(interpreter_url("javascript:alert(1)").is_none());
    }

    #[test]
    fn values_checked() {
        assert!(is_global_name("trayride"));
        assert!(is_global_name("_a$1"));
        assert!(!is_global_name("1abc"));
        assert!(!is_global_name("a.b"));
        assert!(!is_global_name(""));
        assert!(is_binding("QUHua9Z9K4k"));
        assert!(!is_binding("a b"));
        assert!(!is_binding(""));
        assert!(!is_binding("\"); alert(1); //"));
        assert!(is_token("MnQ1HEX8RmRZ_d-2cHxxRu0ziqAPLCUQhKyMNg=="));
        assert!(!is_token("short"));
        assert!(!is_token("has space in it, which no token has"));
    }
}
