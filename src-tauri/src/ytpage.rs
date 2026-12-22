//! Hidden windows that show a plain web page with a script of the app's in it.
//!
//! BotGuard's attestation only works on a youtube.com page (see attest.rs),
//! and YouTube's embedded player only on a real web site (see fallback.rs).
//! For each, the app keeps a hidden window showing a plain static page —
//! https://www.youtube.com/robots.txt, and a static page of beatra.app — and
//! puts a small script of its own in it.
//!
//! These windows are granted no command at all (no capability names them), so
//! nothing in them can reach the app. The app drives them by evaluating
//! `window.<global>.method(...)` and reading back the string it returns.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tokio::sync::oneshot;

use crate::error::{AppError, AppResult};

const READY_TIMEOUT: Duration = Duration::from_secs(20);
const EVAL_TIMEOUT: Duration = Duration::from_secs(5);

pub struct YtPage {
    pub label: &'static str,
    pub url: &'static str,
    /// The page script; it defines `window[global]` and does nothing elsewhere.
    pub script: &'static str,
    pub global: &'static str,
    /// Where the window and its frames may navigate.
    pub allow: fn(&url::Url) -> bool,
}

/// https://www.youtube.com/robots.txt (any query), the page these windows show.
pub fn is_robots_txt(url: &url::Url) -> bool {
    url.scheme() == "https"
        && url.host_str() == Some("www.youtube.com")
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
        && url.path() == "/robots.txt"
}

/// Held while one of these windows is looked up and opened, or closed: two
/// callers at once after the window was closed (a song loading in the embed
/// twice, say) would otherwise both build it, and the second build fails
/// ("label already exists"). One lock for all of them: opening one is short.
/// A plain mutex: nothing under it awaits, and no caller runs on the main
/// thread (which `build` waits on).
static WINDOW_LOCK: Mutex<()> = Mutex::new(());

/// Closes the window `label` if it is open (not while it is being opened).
/// Says whether there was one.
pub fn close_window(app: &AppHandle, label: &str) -> bool {
    let _one_at_a_time = WINDOW_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    match app.get_webview_window(label) {
        Some(window) => {
            let _ = window.destroy();
            true
        }
        None => false,
    }
}

impl YtPage {
    fn window(&self, app: &AppHandle) -> AppResult<WebviewWindow> {
        let _one_at_a_time = WINDOW_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(w) = app.get_webview_window(self.label) {
            return Ok(w);
        }
        let page = url::Url::parse(self.url).map_err(|_| AppError::Internal)?;
        let allow = self.allow;
        let window = WebviewWindowBuilder::new(app, self.label, WebviewUrl::External(page))
            .title("Beatra")
            .visible(false)
            .focused(false)
            .skip_taskbar(true)
            .inner_size(480.0, 270.0)
            // Hidden views are throttled; the attestation times itself and the
            // player must keep going while nothing of it is on screen.
            .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
            .on_navigation(move |url| allow(url))
            .on_page_load(|w, p| crate::windows::hidden_page_log(&w, &p))
            .build()?;
        crate::windows::hidden_console_to_stdout(&window);
        Ok(window)
    }

    /// Evaluates the expression `js` and returns its value, which must be a
    /// string. `None` when the page could not answer (still loading, say).
    ///
    /// Whatever the page does (replace JSON, throw, return a Date), the value
    /// handed back to the web view is a plain string: on macOS a value that
    /// cannot be turned into JSON would bring the app down.
    pub async fn eval(window: &WebviewWindow, js: String) -> Option<String> {
        let js = format!(
            "(function(){{try{{var v=(function(){{return ({js}\n);}})();return typeof v==='string'?v:'';}}catch(e){{return '';}}}})()"
        );
        let (tx, rx) = oneshot::channel::<String>();
        let tx = Mutex::new(Some(tx));
        window
            .eval_with_callback(js, move |raw| {
                if let Some(tx) = tx.lock().ok().and_then(|mut t| t.take()) {
                    let _ = tx.send(raw);
                }
            })
            .ok()?;
        let raw = tokio::time::timeout(EVAL_TIMEOUT, rx).await.ok()?.ok()?;
        // The value comes back as JSON: a string is quoted.
        match serde_json::from_str::<serde_json::Value>(&raw).ok()? {
            serde_json::Value::String(s) => Some(s),
            _ => None,
        }
    }

    /// The window, with the page script in place.
    pub async fn ready(&self, app: &AppHandle) -> AppResult<WebviewWindow> {
        let window = self.window(app)?;
        let deadline = Instant::now() + READY_TIMEOUT;
        let probe = format!("typeof window.{} === 'object' ? 'ready' : ''", self.global);
        loop {
            match Self::eval(&window, probe.clone()).await.as_deref() {
                Some("ready") => return Ok(window),
                Some(_) => {
                    // Loaded: put the script in (it does nothing on any other page).
                    let _ = Self::eval(&window, format!("(function(){{\n{}\n}})(), ''", self.script)).await;
                    if Self::eval(&window, probe.clone()).await.as_deref() == Some("ready") {
                        return Ok(window);
                    }
                }
                None => {}
            }
            if Instant::now() > deadline {
                // A page that never came up (offline, blocked): start over next time.
                let _ = window.destroy();
                return Err(AppError::Timeout);
            }
            tokio::time::sleep(Duration::from_millis(250)).await;
        }
    }

    /// The window if it is open and its script answers; never opens one.
    pub async fn existing(&self, app: &AppHandle) -> Option<WebviewWindow> {
        let window = app.get_webview_window(self.label)?;
        let probe = format!("typeof window.{} === 'object' ? 'ready' : ''", self.global);
        (Self::eval(&window, probe).await.as_deref() == Some("ready")).then_some(window)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn robots_txt_only() {
        let ok = |s: &str| is_robots_txt(&url::Url::parse(s).unwrap());
        assert!(ok("https://www.youtube.com/robots.txt?beatra-attest=1"));
        assert!(ok("https://www.youtube.com/robots.txt"));
        assert!(!ok("https://www.youtube.com/"));
        assert!(!ok("http://www.youtube.com/robots.txt"));
        assert!(!ok("https://www.youtube.com:444/robots.txt"));
        assert!(!ok("https://evil.example/robots.txt"));
        assert!(!ok("https://user@www.youtube.com/robots.txt"));
        assert!(!ok("https://www.youtube.com.evil.example/robots.txt"));
    }
}
