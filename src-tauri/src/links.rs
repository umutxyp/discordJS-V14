//! A YouTube link pasted into Search: the song's title and channel, so "Play
//! this" can show (and play) it under its name. Asked from YouTube's public
//! oEmbed endpoint (no account, no key), with the video id checked here: the
//! page can never make this reach anything else.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::State;

use crate::error::{AppError, AppResult};
use crate::AppState;

/// Far more than an oEmbed answer ever is.
const MAX_BODY: usize = 64 * 1024;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LinkInfo {
    title: String,
    /// The channel, without YouTube Music's " - Topic".
    artist: Option<String>,
}

#[derive(Deserialize)]
struct OEmbed {
    title: Option<String>,
    author_name: Option<String>,
}

/// YouTube video ids: exactly 11 of A-Z a-z 0-9 _ -.
pub fn valid_video_id(id: &str) -> bool {
    id.len() == 11 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

fn clean(text: Option<String>, max: usize) -> Option<String> {
    let text: String = text?.chars().filter(|c| !c.is_control()).collect();
    let text = text.trim();
    (!text.is_empty()).then(|| text.chars().take(max).collect())
}

fn parse(body: &[u8]) -> Option<LinkInfo> {
    let o: OEmbed = serde_json::from_slice(body).ok()?;
    let title = clean(o.title, 300)?;
    let artist = clean(o.author_name, 200).map(|a| a.strip_suffix(" - Topic").map(str::to_string).unwrap_or(a));
    Some(LinkInfo { title, artist })
}

#[tauri::command(async)]
pub async fn link_info(state: State<'_, AppState>, video_id: String) -> AppResult<LinkInfo> {
    fetch(&state.yt_http, &video_id).await
}

async fn fetch(client: &reqwest::Client, video_id: &str) -> AppResult<LinkInfo> {
    if !valid_video_id(video_id) {
        return Err(AppError::InvalidInput);
    }
    let watch = format!("https://www.youtube.com/watch?v={video_id}");
    let response = client
        .get("https://www.youtube.com/oembed")
        .query(&[("format", "json"), ("url", watch.as_str())])
        .timeout(Duration::from_secs(8))
        .send()
        .await?;
    // 401/403: embedding is off for it; 404: no such video (or private).
    if !response.status().is_success() {
        return Err(AppError::Unavailable);
    }
    if response.content_length().is_some_and(|n| n as usize > MAX_BODY) {
        return Err(AppError::Unavailable);
    }
    let body = response.bytes().await?;
    if body.len() > MAX_BODY {
        return Err(AppError::Unavailable);
    }
    parse(&body).ok_or(AppError::Unavailable)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids() {
        assert!(valid_video_id("dQw4w9WgXcQ"));
        assert!(valid_video_id("a_b-c_d-e_f"));
        assert!(!valid_video_id("dQw4w9WgXc"));
        assert!(!valid_video_id("dQw4w9WgXcQQ"));
        assert!(!valid_video_id("dQw4w9WgX/Q"));
        assert!(!valid_video_id("dQw4w9WgX Q"));
    }

    #[test]
    fn answer() {
        let a = parse(br#"{"title":"Song\n","author_name":"Artist - Topic","thumbnail_url":"x"}"#).unwrap();
        assert_eq!(a, LinkInfo { title: "Song".into(), artist: Some("Artist".into()) });
        assert!(parse(br#"{"author_name":"x"}"#).is_none());
        assert!(parse(b"<html>").is_none());
    }

    /// Asks YouTube for real: `cargo test -- --ignored link_info_live`.
    #[tokio::test]
    #[ignore]
    async fn link_info_live() {
        let client = crate::ytfetch::client().unwrap();
        let info = fetch(&client, "dQw4w9WgXcQ").await.unwrap();
        assert!(info.title.contains("Never Gonna Give You Up"), "{info:?}");
        assert!(matches!(fetch(&client, "AAAAAAAAAAA").await, Err(AppError::Unavailable)));
        assert!(matches!(fetch(&client, "../x").await, Err(AppError::InvalidInput)));
    }
}
