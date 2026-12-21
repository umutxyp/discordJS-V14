//! Reading a reply with a size limit that holds while it arrives: a server (or
//! anyone between) sending more than the limit is cut off at the limit, not
//! read whole into memory first and measured after.

use futures_util::StreamExt;

use crate::error::{AppError, AppResult};

/// The reply's body, at most `max` bytes; a longer one is refused.
pub async fn read_limited(res: reqwest::Response, max: usize) -> AppResult<Vec<u8>> {
    if res.content_length().is_some_and(|n| n > max as u64) {
        return Err(AppError::Unavailable);
    }
    let mut bytes = Vec::with_capacity(res.content_length().map_or(16 * 1024, |n| n as usize).min(max));
    let mut stream = res.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk?;
        if bytes.len() + chunk.len() > max {
            return Err(AppError::Unavailable);
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}
