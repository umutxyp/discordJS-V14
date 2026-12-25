//! Signing in to Beatra.
//!
//! The app is open source, so it holds no secret. It signs in like RFC 8252
//! asks native apps to: the system browser opens beatra.app/auth/desktop, the
//! person approves there (with their normal Beatra/Discord login), and the
//! browser is sent back to a one-shot listener on 127.0.0.1 with a one-time
//! code. The code is useless without the PKCE verifier that only this process
//! knows. The long-lived refresh token is kept in the OS keychain (Keychain,
//! Windows Credential Manager, Secret Service); the short-lived access token
//! only in memory. Neither ever reaches the web view.
//!
//! Offline: the account's profile from the last /me (id, name, picture,
//! plan; no token) is kept in the app's data folder, so Beatra opens signed in
//! without the network, and the sign-in check never holds the window for long
//! (`STATUS_WAIT`). A token refresh does not hold the account's lock while it
//! waits on the network, so nothing else queues behind a slow one.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{oneshot, Mutex};

use crate::error::{AppError, AppResult};
use crate::AppState;

pub const BASE_URL: &str = "https://beatra.app";
const KEYRING_SERVICE: &str = "app.beatra.desktop";
const KEYRING_ACCOUNT: &str = "refresh-token";
const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(3 * 60);
/// Refresh the access token this long before it expires.
const EXPIRY_SKEW: Duration = Duration::from_secs(60);
/// The longest the sign-in check waits for the server: past this the app
/// opens offline (cached music, saved pages) and looks again later. A dead
/// network fails at once; this is for one that swallows requests (a captive
/// portal, Wi-Fi with no way out).
const STATUS_WAIT: Duration = Duration::from_secs(4);
/// The longest a token refresh may take, of the client's 30 s.
const REFRESH_TIMEOUT: Duration = Duration::from_secs(15);
/// The account's profile, kept for an offline start (see the module comment).
const ACCOUNT_FILE: &str = "account.json";
/// The profile's fields that are kept; nothing else of /me goes to disk.
const ACCOUNT_FIELDS: &[&str] = &["id", "name", "avatar", "plan", "links"];

/// The Beatra server. Release builds always talk to beatra.app; a debug build
/// may point at another HTTPS deployment with BEATRA_BASE_URL.
pub fn base_url() -> String {
    if cfg!(debug_assertions) {
        if let Ok(custom) = std::env::var("BEATRA_BASE_URL") {
            if custom.starts_with("https://") && !custom.ends_with('/') {
                return custom;
            }
        }
    }
    BASE_URL.to_string()
}

#[derive(Default)]
struct Inner {
    loaded: bool,
    refresh: Option<String>,
    access: Option<String>,
    access_expires: Option<Instant>,
    user: Option<Value>,
}

#[derive(Default)]
pub struct AuthState {
    inner: Mutex<Inner>,
    cancel: std::sync::Mutex<Option<oneshot::Sender<()>>>,
    /// One token refresh at a time, held without `inner` (see access_token).
    refreshing: Mutex<()>,
    /// One keychain write at a time (see save_session).
    keychain: Mutex<()>,
    /// Where the profile is kept; None: nowhere (tests).
    dir: Option<PathBuf>,
    /// The last sign-in check could not reach the server.
    offline: AtomicBool,
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: String,
    refresh_token: String,
    expires_in: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthStatus {
    signed_in: bool,
    offline: bool,
    user: Option<Value>,
}

// ── keychain ─────────────────────────────────────────────────────────────────

async fn keyring_get() -> Option<String> {
    // Development self-test runs (BEATRA_SELFTEST) need no account: leave the
    // keychain alone, so a rebuilt binary doesn't ask for the Mac's password.
    #[cfg(debug_assertions)]
    if std::env::var_os("BEATRA_SELFTEST").is_some() {
        return None;
    }
    tokio::task::spawn_blocking(|| {
        keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT)
            .ok()?
            .get_password()
            .ok()
            .filter(|t| t.starts_with("bdr_") && t.len() < 100)
    })
    .await
    .ok()
    .flatten()
}

async fn keyring_set(token: String) {
    let saved = tokio::task::spawn_blocking(move || {
        let entry = keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT)?;
        // macOS: the item is made anew rather than changed in place. Changed in
        // place it kept the access list of the build that first made it: the
        // builds before 0.3.3 were not signed by Apple, so macOS knew each of them
        // only by its exact code and asked for the Mac's password after every
        // update. Made by this build, the item belongs to Beatra's Apple team
        // signature, which every later version shares: no more asking. The token
        // rotates on each refresh, so this happens on the first start of a new
        // version (after the one question the old item still costs).
        #[cfg(target_os = "macos")]
        let _ = entry.delete_credential();
        entry.set_password(&token)
    })
    .await;
    if !matches!(saved, Ok(Ok(()))) {
        // No usable keychain (e.g. Linux without a Secret Service): the sign-in
        // lasts for this session only. Never fall back to a plain-text file.
        log::warn!("could not store the sign-in in the OS keychain; it will last for this session only");
    }
}

async fn keyring_delete() {
    let _ = tokio::task::spawn_blocking(|| {
        if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT) {
            let _ = entry.delete_credential();
        }
    })
    .await;
}

// ── tokens ───────────────────────────────────────────────────────────────────

fn random_b64(bytes: usize) -> String {
    let mut buf = vec![0u8; bytes];
    // The system's own random source; without it there is no safe sign-in.
    getrandom::fill(&mut buf).expect("the system random source failed");
    URL_SAFE_NO_PAD.encode(buf)
}

fn pkce_challenge(verifier: &str) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
}

enum RefreshOutcome {
    Ok(TokenResponse),
    /// The server no longer accepts this sign-in.
    Rejected,
    Network(AppError),
}

/// A token reply: small JSON, read with a limit (body.rs).
async fn token_reply(res: reqwest::Response) -> AppResult<TokenResponse> {
    let bytes = crate::body::read_limited(res, 64 * 1024).await?;
    serde_json::from_slice(&bytes).map_err(|_| AppError::Internal)
}

async fn post_refresh(http: &reqwest::Client, refresh: &str) -> RefreshOutcome {
    let res = http
        .post(format!("{}/api/desktop/v1/auth/token", base_url()))
        .timeout(REFRESH_TIMEOUT)
        .json(&json!({ "grant_type": "refresh_token", "refresh_token": refresh }))
        .send()
        .await;
    match res {
        Ok(r) if r.status().is_success() => match token_reply(r).await {
            Ok(t) if t.access_token.starts_with("bda_") && t.refresh_token.starts_with("bdr_") => RefreshOutcome::Ok(t),
            _ => {
                log::warn!("auth: sign-in refresh answered with an unexpected body");
                RefreshOutcome::Network(AppError::Internal)
            }
        },
        Ok(r) if r.status() == reqwest::StatusCode::BAD_REQUEST || r.status() == reqwest::StatusCode::UNAUTHORIZED => {
            log::warn!("auth: sign-in refresh refused (HTTP {}), signed out", r.status().as_u16());
            RefreshOutcome::Rejected
        }
        Ok(r) => {
            log::warn!("auth: sign-in refresh failed (HTTP {})", r.status().as_u16());
            RefreshOutcome::Network(AppError::Unavailable)
        }
        Err(e) => {
            let err = AppError::from(e);
            log::warn!("auth: sign-in refresh failed: {err}");
            RefreshOutcome::Network(err)
        }
    }
}

/// The profile as kept: only `ACCOUNT_FIELDS`, and only with an id.
fn account_profile(user: &Value) -> Option<Value> {
    let id = user.get("id").and_then(Value::as_str).filter(|id| !id.is_empty() && id.len() <= 64)?;
    let mut kept = serde_json::Map::new();
    for key in ACCOUNT_FIELDS {
        if let Some(v) = user.get(*key) {
            kept.insert((*key).to_string(), v.clone());
        }
    }
    kept.insert("id".into(), json!(id));
    Some(Value::Object(kept))
}

impl AuthState {
    pub fn new(dir: Option<PathBuf>) -> Self {
        Self { dir, ..Default::default() }
    }

    async fn ensure_loaded(&self, inner: &mut Inner) {
        if !inner.loaded {
            inner.refresh = keyring_get().await;
            inner.loaded = true;
            // Signed in on this computer: the profile from last time, until /me answers.
            if inner.refresh.is_some() && inner.user.is_none() {
                inner.user = self.read_account();
            }
        }
    }

    fn read_account(&self) -> Option<Value> {
        let bytes = std::fs::read(self.dir.as_ref()?.join(ACCOUNT_FILE)).ok()?;
        account_profile(&serde_json::from_slice(&bytes).ok()?)
    }

    fn write_account(&self, user: &Value) {
        let (Some(dir), Some(kept)) = (&self.dir, account_profile(user)) else { return };
        let Ok(bytes) = serde_json::to_vec(&kept) else { return };
        if let Err(e) = crate::retry_queue::write_file(dir, ACCOUNT_FILE, &bytes) {
            log::warn!("auth: the profile was not kept for offline: {e}");
        }
    }

    fn forget_account(&self) {
        if let Some(dir) = &self.dir {
            let _ = std::fs::remove_file(dir.join(ACCOUNT_FILE));
        }
    }

    fn store(inner: &mut Inner, tokens: &TokenResponse) {
        inner.access = Some(tokens.access_token.clone());
        inner.access_expires = Some(Instant::now() + Duration::from_secs(tokens.expires_in.clamp(60, 24 * 3600)));
        inner.refresh = Some(tokens.refresh_token.clone());
    }

    /// The access token while it is still good for a while.
    fn valid_access(inner: &Inner) -> Option<String> {
        match (&inner.access, inner.access_expires) {
            (Some(token), Some(exp)) if Instant::now() + EXPIRY_SKEW < exp => Some(token.clone()),
            _ => None,
        }
    }

    /// A valid access token, refreshing it when needed. `force` discards the
    /// cached one (the server just answered 401 to it).
    ///
    /// The refresh waits on the network without holding `inner`, so the
    /// account's other questions (signed in? who?) are answered meanwhile;
    /// `refreshing` keeps it to one at a time, and a caller that waited for
    /// another's refresh takes its token instead of refreshing again.
    ///
    /// The refresh runs as a task of its own, which a caller that stops
    /// waiting (the sign-in check's time limit, a quit's) does not cut short:
    /// the server replaces the refresh token as it answers, and an answer
    /// dropped halfway would leave only the old token, which it then refuses,
    /// signing the listener out.
    pub async fn access_token(&self, app: &AppHandle, http: &reqwest::Client, force: bool) -> AppResult<String> {
        let refused = {
            let mut inner = self.inner.lock().await;
            self.ensure_loaded(&mut inner).await;
            if !force {
                if let Some(token) = Self::valid_access(&inner) {
                    return Ok(token);
                }
            }
            inner.access.clone()
        };
        let (app2, http) = (app.clone(), http.clone());
        tauri::async_runtime::spawn(async move { app2.state::<AppState>().auth.refresh(&app2, &http, force, refused).await })
            .await
            .unwrap_or(Err(AppError::Internal))
    }

    /// Puts the keychain in step with the sign-in held in memory: its token, or
    /// none. Every change of the sign-in calls this after it, never the keychain
    /// itself. One at a time, each writing what holds at that moment, so a slow
    /// write of an older sign-in cannot land over a newer one, or bring back a
    /// sign-in that was signed out meanwhile.
    async fn save_session(&self) {
        let _one = self.keychain.lock().await;
        let token = self.inner.lock().await.refresh.clone();
        match token {
            Some(token) => keyring_set(token).await,
            None => keyring_delete().await,
        }
    }

    /// An access token good for a while is at hand (no refresh would be needed).
    pub async fn has_valid_access(&self) -> bool {
        Self::valid_access(&*self.inner.lock().await).is_some()
    }

    /// The refresh itself (see access_token); `refused`: the access token the server just turned down.
    async fn refresh(&self, app: &AppHandle, http: &reqwest::Client, force: bool, refused: Option<String>) -> AppResult<String> {
        let _one = self.refreshing.lock().await;
        let refresh = {
            let inner = self.inner.lock().await;
            // Refreshed by another caller while this one waited.
            if let Some(token) = Self::valid_access(&inner).filter(|t| !force || Some(t) != refused.as_ref()) {
                return Ok(token);
            }
            inner.refresh.clone().ok_or(AppError::NotSignedIn)?
        };
        let outcome = post_refresh(http, &refresh).await;
        let mut inner = self.inner.lock().await;
        // Signed out, or in as someone else, while the refresh was out: its answer is not this sign-in's.
        if inner.refresh.as_deref() != Some(refresh.as_str()) {
            return Self::valid_access(&inner).ok_or(AppError::NotSignedIn);
        }
        match outcome {
            RefreshOutcome::Ok(tokens) => {
                Self::store(&mut inner, &tokens);
                drop(inner);
                self.save_session().await;
                Ok(tokens.access_token)
            }
            RefreshOutcome::Rejected => {
                *inner = Inner { loaded: true, ..Default::default() };
                drop(inner);
                self.save_session().await;
                self.forget_account();
                crate::saved_pages::clear(app);
                let _ = app.emit("auth:changed", json!({ "signedIn": false }));
                Err(AppError::NotSignedIn)
            }
            RefreshOutcome::Network(err) => Err(err),
        }
    }

    /// The profile /me just gave: kept in memory and, for an offline start, on disk.
    pub async fn set_user(&self, user: Value) {
        self.write_account(&user);
        self.inner.lock().await.user = Some(user);
    }

    /// The signed-in account's id: from /me, or as kept from last time (offline).
    pub async fn user_id(&self) -> Option<String> {
        let mut inner = self.inner.lock().await;
        self.ensure_loaded(&mut inner).await;
        inner.user.as_ref()?.get("id").and_then(Value::as_str).filter(|id| !id.is_empty()).map(str::to_string)
    }

    async fn cached_user(&self) -> Option<Value> {
        let mut inner = self.inner.lock().await;
        self.ensure_loaded(&mut inner).await;
        inner.user.clone()
    }

    /// Signed in on this computer (a refresh token is kept), whether or not the server was reached yet.
    pub(crate) async fn has_refresh(&self) -> bool {
        let mut inner = self.inner.lock().await;
        self.ensure_loaded(&mut inner).await;
        inner.refresh.is_some()
    }
}

async fn fetch_me(state: &AppState, app: &AppHandle) -> AppResult<Value> {
    let res = crate::api::request(app, state, reqwest::Method::GET, "/api/desktop/v1/me", None, None).await?;
    if res.status == 200 {
        state.auth.set_user(res.data.clone()).await;
        Ok(res.data)
    } else if res.status == 401 {
        Err(AppError::NotSignedIn)
    } else {
        Err(AppError::Unavailable)
    }
}

// ── loopback listener ────────────────────────────────────────────────────────

/// Beatra's mark (the seven bars of the app icon), for the page below.
const CALLBACK_MARK: &str = "<svg viewBox=\"0 0 252 130\" aria-hidden=\"true\"><rect x=\"0\" y=\"48\" width=\"28\" height=\"48\" rx=\"7\"/>\
<rect x=\"37\" y=\"34\" width=\"28\" height=\"83\" rx=\"7\"/><rect x=\"75\" y=\"14\" width=\"28\" height=\"116\" rx=\"7\"/>\
<rect x=\"112\" y=\"19\" width=\"28\" height=\"89\" rx=\"7\"/><rect x=\"149\" y=\"0\" width=\"28\" height=\"101\" rx=\"7\"/>\
<rect x=\"187\" y=\"24\" width=\"28\" height=\"82\" rx=\"7\"/><rect x=\"224\" y=\"48\" width=\"28\" height=\"48\" rx=\"7\"/></svg>";

/// The page the browser shows once it is back at the app, in the app's own
/// colours (the sign-in page on beatra.app uses the same). With `close`, it
/// tries to close its tab after a moment: browsers allow that when the tab
/// holds this one page in its history (beatra.app replaces itself with this
/// address, so it does unless the person went through a Discord sign-in on
/// the way). When the browser refuses, the message ("you can close this tab")
/// stays, which is what it says anyway.
fn callback_page(lang: &str, title: &str, message: &str, close: bool) -> String {
    let dir = if crate::auth_page::is_rtl(lang) { "rtl" } else { "ltr" };
    let script = if close { "<script>setTimeout(function(){window.close()},1500)</script>" } else { "" };
    let mut page = String::with_capacity(2048);
    page.push_str("<!doctype html><html lang=\"");
    page.push_str(lang);
    page.push_str("\" dir=\"");
    page.push_str(dir);
    page.push_str("\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark\"><title>");
    page.push_str(title);
    page.push_str("</title><style>html,body{margin:0;height:100%;background:#1c1c1e;color:#fff;\
font:15px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;-webkit-font-smoothing:antialiased}\
main{min-height:100%;display:grid;place-items:center;padding:24px;box-sizing:border-box}div{text-align:center;max-width:360px}\
svg{width:56px;height:auto;fill:#3a85ff;display:block;margin:0 auto 22px}h1{font-size:22px;line-height:1.25;letter-spacing:-.01em;margin:0 0 8px}\
p{color:rgba(235,235,245,.6);margin:0}</style></head><body><main><div>");
    page.push_str(CALLBACK_MARK);
    page.push_str("<h1>");
    page.push_str(title);
    page.push_str("</h1><p>");
    page.push_str(message);
    page.push_str("</p></div></main>");
    page.push_str(script);
    page.push_str("</body></html>");
    page
}

async fn respond(stream: &mut TcpStream, status: &str, body: &str) {
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\n\
Cache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\n\
Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(response.as_bytes()).await;
    let _ = stream.shutdown().await;
}

/// Wait for the browser to come back to http://127.0.0.1:<port>/callback with
/// our `state`. Stray requests (favicon, wrong state) are answered and ignored.
/// Each connection is read on its own (a few at once): one that sends nothing
/// (a browser's spare connection, another program) cannot hold up the real one.
async fn wait_for_code(listener: TcpListener, expected_state: &str) -> AppResult<String> {
    let (tx, mut rx) = tokio::sync::mpsc::channel::<AppResult<String>>(4);
    let slots = Arc::new(tokio::sync::Semaphore::new(MAX_CALLBACK_CONNECTIONS));
    let expected = Arc::<str>::from(expected_state);
    loop {
        tokio::select! {
            accepted = listener.accept() => {
                let (stream, _) = accepted?;
                // Too many at once: this one is dropped, the ones being read go on.
                let Ok(slot) = slots.clone().try_acquire_owned() else { continue };
                let (tx, expected) = (tx.clone(), expected.clone());
                tauri::async_runtime::spawn(async move {
                    if let Some(result) = callback(stream, &expected).await {
                        let _ = tx.send(result).await;
                    }
                    drop(slot);
                });
            }
            Some(result) = rx.recv() => return result,
        }
    }
}

/// Connections read at the same time while signing in.
const MAX_CALLBACK_CONNECTIONS: usize = 8;

/// One connection to the sign-in listener: the code, a sign-in that ended
/// badly, or nothing (a stray request, answered and forgotten).
async fn callback(mut stream: TcpStream, expected_state: &str) -> Option<AppResult<String>> {
    let mut buf = vec![0u8; 8192];
    let mut len = 0;
    let read = tokio::time::timeout(Duration::from_secs(10), async {
        while len < buf.len() {
            let n = stream.read(&mut buf[len..]).await?;
            if n == 0 {
                break;
            }
            len += n;
            if buf[..len].windows(4).any(|w| w == b"\r\n\r\n") {
                break;
            }
        }
        Ok::<_, std::io::Error>(())
    })
    .await;
    if !matches!(read, Ok(Ok(()))) {
        return None;
    }
    let head = String::from_utf8_lossy(&buf[..len]);
    let accept = head
        .lines()
        .find_map(|l| l.split_once(':').filter(|(k, _)| k.trim().eq_ignore_ascii_case("accept-language")).map(|(_, v)| v.trim().to_string()))
        .unwrap_or_default();
    let (lang, text) = crate::auth_page::pick(&accept);
    let mut parts = head.lines().next().unwrap_or("").split_whitespace();
    let (method, target) = (parts.next().unwrap_or(""), parts.next().unwrap_or(""));
    if method != "GET" || !target.starts_with("/callback?") {
        respond(&mut stream, "404 Not Found", "").await;
        return None;
    }
    let Ok(url) = url::Url::parse(&format!("http://127.0.0.1{target}")) else {
        respond(&mut stream, "400 Bad Request", "").await;
        return None;
    };
    let get = |k: &str| url.query_pairs().find(|(key, _)| key == k).map(|(_, v)| v.into_owned());
    if get("state").as_deref() != Some(expected_state) {
        respond(&mut stream, "400 Bad Request", &callback_page(lang, "Beatra", text.other_window, false)).await;
        return None;
    }
    if let Some(error) = get("error") {
        if error == "access_denied" {
            respond(&mut stream, "200 OK", &callback_page(lang, text.cancelled_title, text.close_tab, true)).await;
            return Some(Err(AppError::SignInDenied));
        }
        respond(&mut stream, "200 OK", &callback_page(lang, "Beatra", text.failed, false)).await;
        return Some(Err(AppError::SignInFailed));
    }
    match get("code") {
        Some(code) if code.len() >= 20 && code.len() <= 100 => {
            respond(
                &mut stream,
                "200 OK",
                &callback_page(lang, text.done_title, text.done_text, true),
            )
            .await;
            return Some(Ok(code));
        }
        _ => {
            respond(&mut stream, "400 Bad Request", &callback_page(lang, "Beatra", text.failed, false)).await;
            return Some(Err(AppError::SignInFailed));
        }
    }
}

// ── commands ─────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn auth_status(app: AppHandle, state: State<'_, AppState>) -> AppResult<AuthStatus> {
    if !state.auth.has_refresh().await {
        return Ok(AuthStatus { signed_in: false, offline: false, user: None });
    }
    let me = match tokio::time::timeout(STATUS_WAIT, fetch_me(&state, &app)).await {
        Ok(me) => me,
        Err(_) => Err(AppError::Timeout),
    };
    match me {
        Ok(user) => {
            // Back from offline: what waited to be sent goes now.
            if state.auth.offline.swap(false, Ordering::SeqCst) {
                crate::plays::network_back(&app);
            }
            Ok(AuthStatus { signed_in: true, offline: false, user: Some(user) })
        }
        Err(AppError::NotSignedIn) => Ok(AuthStatus { signed_in: false, offline: false, user: None }),
        // Signed in, but the server cannot be reached right now: cached music
        // and saved pages, with the profile from last time.
        Err(_) => {
            state.auth.offline.store(true, Ordering::SeqCst);
            Ok(AuthStatus { signed_in: true, offline: true, user: state.auth.cached_user().await })
        }
    }
}

#[tauri::command]
pub async fn auth_sign_in(app: AppHandle, window: tauri::WebviewWindow, state: State<'_, AppState>) -> AppResult<AuthStatus> {
    let listener = TcpListener::bind(("127.0.0.1", 0)).await?;
    let port = listener.local_addr()?.port();
    let verifier = random_b64(48);
    let challenge = pkce_challenge(&verifier);
    let csrf_state = random_b64(24);
    let redirect_uri = format!("http://127.0.0.1:{port}/callback");

    let url = url::Url::parse_with_params(
        &format!("{}/auth/desktop", base_url()),
        &[
            ("code_challenge", challenge.as_str()),
            ("code_challenge_method", "S256"),
            ("redirect_uri", redirect_uri.as_str()),
            ("state", csrf_state.as_str()),
        ],
    )
    .map_err(|_| AppError::Internal)?;

    let (cancel_tx, cancel_rx) = oneshot::channel();
    if let Ok(mut slot) = state.auth.cancel.lock() {
        // A second click replaces (and thereby cancels) an earlier attempt.
        *slot = Some(cancel_tx);
    }
    // The page that asked gets the link itself, first while the browser is still
    // being opened (opened: null), then with the outcome. When no browser comes up
    // (none set, or one that won't start) the person copies the link into one by
    // hand, and the listener below waits just the same. The link holds only the
    // PKCE challenge and the state; the verifier never leaves this process.
    let caller = window.label().to_string();
    let _ = app.emit_to(caller.as_str(), "auth:sign-in-url", json!({ "url": url.as_str(), "opened": null }));
    {
        let (app, url) = (app.clone(), url.clone());
        tauri::async_runtime::spawn(async move {
            let opened = crate::browser::open(&app, &url).await;
            if !opened {
                log::warn!("auth: the browser could not be opened; the sign-in link is offered to copy");
            }
            let _ = app.emit_to(caller.as_str(), "auth:sign-in-url", json!({ "url": url.as_str(), "opened": opened }));
        });
    }

    let code = tokio::select! {
        result = wait_for_code(listener, &csrf_state) => result?,
        _ = cancel_rx => return Err(AppError::SignInCancelled),
        _ = tokio::time::sleep(SIGN_IN_TIMEOUT) => return Err(AppError::Timeout),
    };

    let device = gethostname::gethostname().to_string_lossy().chars().take(64).collect::<String>();
    let res = state
        .http
        .post(format!("{}/api/desktop/v1/auth/token", base_url()))
        .json(&json!({
            "grant_type": "authorization_code",
            "code": code,
            "code_verifier": verifier,
            "redirect_uri": redirect_uri,
            "device_name": device,
            "platform": std::env::consts::OS,
        }))
        .send()
        .await?;
    if !res.status().is_success() {
        return Err(AppError::SignInFailed);
    }
    let tokens: TokenResponse = token_reply(res).await.map_err(|_| AppError::SignInFailed)?;
    if !tokens.access_token.starts_with("bda_") || !tokens.refresh_token.starts_with("bdr_") {
        return Err(AppError::SignInFailed);
    }
    let previous = {
        let mut inner = state.auth.inner.lock().await;
        let previous = inner.refresh.take();
        inner.loaded = true;
        // Maybe another account: whose it is comes from /me just below.
        inner.user = None;
        AuthState::store(&mut inner, &tokens);
        previous
    };
    state.auth.save_session().await;
    // The profile kept for offline may be another account's: /me below writes this one's.
    state.auth.forget_account();
    if let Some(token) = previous {
        // Signing in again (e.g. to confirm an account deletion) replaces the
        // old sign-in: the server forgets it, best effort.
        let _ = state
            .http
            .post(format!("{}/api/desktop/v1/auth/revoke", base_url()))
            .json(&json!({ "token": token }))
            .send()
            .await;
    }

    let user = fetch_me(&state, &app).await.ok();
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.unminimize();
        let _ = main.show();
        let _ = main.set_focus();
    }
    crate::windows::memory_follow(&app);
    let _ = app.emit("auth:changed", json!({ "signedIn": true }));
    Ok(AuthStatus { signed_in: true, offline: false, user })
}

#[tauri::command(async)]
pub fn auth_cancel_sign_in(app: AppHandle) {
    let state = app.state::<AppState>();
    let tx = state.auth.cancel.lock().ok().and_then(|mut slot| slot.take());
    if let Some(tx) = tx {
        let _ = tx.send(());
    }
}

#[tauri::command]
pub async fn auth_sign_out(app: AppHandle, state: State<'_, AppState>) -> AppResult<()> {
    let refresh = {
        let mut inner = state.auth.inner.lock().await;
        let token = inner.refresh.take();
        *inner = Inner { loaded: true, ..Default::default() };
        token
    };
    state.auth.save_session().await;
    state.auth.forget_account();
    state.auth.offline.store(false, Ordering::SeqCst);
    crate::saved_pages::clear(&app);
    // The Last.fm connection and its waiting scrobbles belong to this account.
    crate::lastfm::signed_out(&app);
    // So are the plays waiting to be sent.
    crate::plays::signed_out(&app);
    let _ = app.emit("auth:changed", json!({ "signedIn": false }));
    if let Some(token) = refresh {
        // Best effort, after the page has moved on: the server forgets this
        // sign-in too. Offline (or a server that does not answer) it never
        // holds the sign-out up.
        let http = state.http.clone();
        tauri::async_runtime::spawn(async move {
            let _ = http
                .post(format!("{}/api/desktop/v1/auth/revoke", base_url()))
                .json(&json!({ "token": token }))
                .send()
                .await;
        });
    }
    Ok(())
}

#[cfg(test)]
mod tests {

    #[test]
    fn callback_page_closes_its_tab_only_when_done() {
        let done = super::callback_page("tr", "Giriş yapıldı", "Bu sekmeyi kapatıp Beatra'ya dönebilirsin.", true);
        assert!(done.contains("window.close()"));
        assert!(done.contains("<html lang=\"tr\" dir=\"ltr\">"));
        assert!(done.contains("<h1>Giriş yapıldı</h1>"));
        let failed = super::callback_page("ar", "Beatra", "x", false);
        assert!(!failed.contains("<script"));
        assert!(failed.contains("dir=\"rtl\""));
    }
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    /// A connection that sends nothing (a browser's spare one, another
    /// program) does not hold up the browser coming back with the code.
    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn an_idle_connection_does_not_hold_up_the_sign_in() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let waiting = tokio::spawn(async move { wait_for_code(listener, "the-state").await });
        let _idle = TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        let mut stray = TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        stray.write_all(b"GET /favicon.ico HTTP/1.1\r\nHost: x\r\n\r\n").await.unwrap();
        let mut browser = TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        let code = "c".repeat(32);
        browser
            .write_all(format!("GET /callback?state=the-state&code={code} HTTP/1.1\r\nHost: x\r\n\r\n").as_bytes())
            .await
            .unwrap();
        let got = tokio::time::timeout(Duration::from_secs(3), waiting).await.expect("answered at once").unwrap();
        assert_eq!(got.unwrap(), code);
        let mut page = String::new();
        let _ = browser.read_to_string(&mut page).await;
        assert!(page.starts_with("HTTP/1.1 200"), "{page}");
    }

    #[test]
    fn the_profile_kept_for_offline() {
        let me = json!({ "id": "u1", "name": "Ada", "avatar": null, "plan": { "tier": "free", "isPremium": false },
            "links": { "premium": "https://beatra.app/premium", "account": "https://beatra.app/account" }, "email": "a@b.c" });
        let kept = account_profile(&me).unwrap();
        // Only what the app shows; nothing else of /me goes to disk.
        assert!(kept.get("email").is_none());
        assert_eq!(kept["name"], "Ada");
        assert_eq!(kept["plan"]["tier"], "free");
        assert!(account_profile(&json!({ "name": "no id" })).is_none());
        assert!(account_profile(&json!({ "id": "" })).is_none());
        // On disk and back; gone after a sign-out.
        let dir = std::env::temp_dir().join(format!("beatra-auth-account-{}", std::process::id()));
        let auth = AuthState::new(Some(dir.clone()));
        auth.write_account(&me);
        assert_eq!(auth.read_account(), Some(kept));
        auth.forget_account();
        assert_eq!(auth.read_account(), None);
        // A damaged file is no profile, never a crash.
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join(ACCOUNT_FILE), b"{\"id\":").unwrap();
        assert_eq!(auth.read_account(), None);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn a_wrong_state_is_ignored() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let waiting = tokio::spawn(async move { wait_for_code(listener, "the-state").await });
        let mut other = TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        other.write_all(format!("GET /callback?state=other&code={} HTTP/1.1\r\n\r\n", "c".repeat(32)).as_bytes()).await.unwrap();
        let mut page = String::new();
        let _ = other.read_to_string(&mut page).await;
        assert!(page.starts_with("HTTP/1.1 400"), "{page}");
        assert!(tokio::time::timeout(Duration::from_millis(300), waiting).await.is_err(), "still waiting");
    }
}
