use serde::{Serialize, Serializer};

/// Every error a command can return. It reaches the UI as a short code string
/// (never a stack trace, never a token, never a raw upstream body).
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("not_signed_in")]
    NotSignedIn,
    #[error("sign_in_cancelled")]
    SignInCancelled,
    /// The person pressed Cancel on the consent page in the browser.
    #[error("sign_in_denied")]
    SignInDenied,
    /// The browser could not be opened.
    #[error("no_browser")]
    NoBrowser,
    #[error("sign_in_failed")]
    SignInFailed,
    #[error("network")]
    Network,
    #[error("forbidden")]
    Forbidden,
    #[error("invalid_input")]
    InvalidInput,
    #[error("unavailable")]
    Unavailable,
    #[error("timeout")]
    Timeout,
    /// The other side asks to wait (a rate limit, HTTP 429).
    #[error("busy")]
    Busy,
    /// A song the native audio engine cannot decode (the web engine plays it instead).
    #[error("unsupported")]
    Unsupported,
    /// The native audio engine has no working output (off, failed, or no device).
    #[error("audio_output")]
    AudioOutput,
    #[error("internal")]
    Internal,
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_str(&self.to_string())
    }
}

/// An error and its causes on one line: reqwest's own text ("error sending
/// request") hides the reason (DNS, refused, TLS certificate, proxy) in its sources.
pub fn error_chain(err: &dyn std::error::Error) -> String {
    let mut text = err.to_string();
    let mut source = err.source();
    let mut depth = 0;
    while let Some(cause) = source {
        let part = cause.to_string();
        if !text.contains(&part) {
            text.push_str(": ");
            text.push_str(&part);
        }
        source = cause.source();
        depth += 1;
        if depth >= 6 {
            break;
        }
    }
    text
}

impl From<reqwest::Error> for AppError {
    fn from(err: reqwest::Error) -> Self {
        if err.is_timeout() {
            AppError::Timeout
        } else {
            log::warn!("network error: {}", error_chain(&err.without_url()));
            AppError::Network
        }
    }
}

impl From<std::io::Error> for AppError {
    fn from(err: std::io::Error) -> Self {
        log::warn!("io error: {err}");
        AppError::Internal
    }
}

impl From<tauri::Error> for AppError {
    fn from(err: tauri::Error) -> Self {
        log::warn!("tauri error: {err}");
        AppError::Internal
    }
}

pub type AppResult<T> = Result<T, AppError>;
