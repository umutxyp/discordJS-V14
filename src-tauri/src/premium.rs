//! Settings → Premium subscription → payment method. The only step of managing
//! a subscription that leaves the app: PayPal changes the card or account on
//! its own page. Rust asks Beatra's server for that page and opens it only if
//! it is PayPal's (https, paypal.com), so the page never handles the link and
//! no other address can be opened this way. Everything else (pause, cancel,
//! resume, the renewal reminder) is a plain POST through `api_request`.

use reqwest::Method;
use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use crate::error::{AppError, AppResult};
use crate::AppState;

const MEMBERSHIP_PATH: &str = "/api/desktop/v1/membership";

/// What the page is told: done, or the server's error code (never the link).
#[derive(Debug, Serialize, PartialEq)]
pub struct PaymentOutcome {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

/// PayPal's own page: https, paypal.com or one of its subdomains, default port, no credentials.
pub fn paypal_page(data: &Value) -> Option<url::Url> {
    let raw = data.get("paymentUrl")?.as_str()?;
    if raw.len() > 2048 {
        return None;
    }
    let url = url::Url::parse(raw).ok()?;
    let host = url.host_str()?.to_ascii_lowercase();
    let ok = url.scheme() == "https"
        && (host == "paypal.com" || host.ends_with(".paypal.com"))
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none();
    ok.then_some(url)
}

/// The server's error code, if it is one (lower-case letters and _ only).
fn error_code(data: &Value) -> Option<String> {
    let code = data.get("error")?.as_str()?;
    (!code.is_empty() && code.len() <= 40 && code.bytes().all(|b| b.is_ascii_lowercase() || b == b'_')).then(|| code.to_string())
}

#[tauri::command]
pub async fn premium_update_payment(app: AppHandle) -> AppResult<PaymentOutcome> {
    let state = app.state::<AppState>();
    let res = crate::api::request(&app, &state, Method::POST, MEMBERSHIP_PATH, None, Some(&json!({ "action": "update_payment" }))).await?;
    if res.status == 401 {
        return Err(AppError::NotSignedIn);
    }
    if res.status == 429 {
        return Err(AppError::Busy);
    }
    if !(200..300).contains(&res.status) {
        return Ok(PaymentOutcome { ok: false, error: Some(error_code(&res.data).unwrap_or_else(|| "failed".into())) });
    }
    let url = paypal_page(&res.data).ok_or(AppError::Unavailable)?;
    if crate::browser::open(&app, &url).await {
        Ok(PaymentOutcome { ok: true, error: None })
    } else {
        Err(AppError::NoBrowser)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_paypal_pages() {
        let ok = json!({ "paymentUrl": "https://www.paypal.com/webapps/billing/subscriptions/update?ba_token=BA-1" });
        assert_eq!(paypal_page(&ok).map(|u| u.host_str().unwrap().to_string()).as_deref(), Some("www.paypal.com"));
        assert!(paypal_page(&json!({ "paymentUrl": "https://www.sandbox.paypal.com/x" })).is_some());
        for bad in [
            "http://www.paypal.com/x",
            "https://paypal.com.evil.example/x",
            "https://evilpaypal.com/x",
            "https://user:pw@www.paypal.com/x",
            "https://www.paypal.com:8443/x",
            "https://beatra.app/premium/manage",
            "javascript:alert(1)",
            "file:///etc/passwd",
            "",
        ] {
            assert!(paypal_page(&json!({ "paymentUrl": bad })).is_none(), "{bad}");
        }
        assert!(paypal_page(&json!({ "paymentUrl": 5 })).is_none());
        assert!(paypal_page(&json!({ "url": "https://www.paypal.com/x" })).is_none());
        let long = format!("https://www.paypal.com/{}", "a".repeat(3000));
        assert!(paypal_page(&json!({ "paymentUrl": long })).is_none());
    }

    #[test]
    fn error_codes() {
        assert_eq!(error_code(&json!({ "error": "not_manageable" })).as_deref(), Some("not_manageable"));
        assert_eq!(error_code(&json!({ "error": "<b>x</b>" })), None);
        assert_eq!(error_code(&json!({ "error": "" })), None);
        assert_eq!(error_code(&json!({})), None);
    }
}
