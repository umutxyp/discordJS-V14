//! Focus mode's own background picture (src/ui/FocusMode.tsx → Customise →
//! "Your picture"). The system's file picker is opened here, so the page never
//! hands Rust a path and never sees one. The chosen picture is checked
//! (JPEG or PNG, at most 40 MB and 12 000 px a side), made at most 2560 px on
//! its long side, and kept as one JPEG in the app's data folder; the page
//! gets it back as a data: URL, and nothing else of the disk.

use std::io::Cursor;
use std::path::{Path, PathBuf};

use base64::Engine;
use tauri::{AppHandle, Manager};

use crate::error::{AppError, AppResult};

const FILE: &str = "focus-picture.jpg";
const MAX_BYTES: u64 = 40 * 1024 * 1024;
const MAX_SIDE: u32 = 12_000;
const LONG_SIDE: u32 = 2560;

fn file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join(FILE))
}

fn data_url(jpeg: &[u8]) -> String {
    format!("data:image/jpeg;base64,{}", base64::engine::general_purpose::STANDARD.encode(jpeg))
}

/// The picture's bytes made into the JPEG that is kept: None for anything
/// that is not a JPEG or PNG picture within the limits.
fn prepare(data: &[u8]) -> Option<Vec<u8>> {
    if data.is_empty() || data.len() as u64 > MAX_BYTES {
        return None;
    }
    let mut reader = image::ImageReader::new(Cursor::new(data)).with_guessed_format().ok()?;
    if !matches!(reader.format(), Some(image::ImageFormat::Jpeg | image::ImageFormat::Png)) {
        return None;
    }
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(MAX_SIDE);
    limits.max_image_height = Some(MAX_SIDE);
    limits.max_alloc = Some(512 * 1024 * 1024);
    reader.limits(limits);
    let mut decoder = reader.into_decoder().ok()?;
    // A phone photo is often stored sideways with an EXIF note saying how to
    // turn it: turned here, as the photo would show anywhere else.
    let orientation = image::ImageDecoder::orientation(&mut decoder).unwrap_or(image::metadata::Orientation::NoTransforms);
    let mut picture = image::DynamicImage::from_decoder(decoder).ok()?;
    picture.apply_orientation(orientation);
    if picture.width() < 16 || picture.height() < 16 {
        return None;
    }
    let picture = if picture.width().max(picture.height()) > LONG_SIDE {
        picture.resize(LONG_SIDE, LONG_SIDE, image::imageops::FilterType::Lanczos3)
    } else {
        picture
    };
    let mut out = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 88).encode_image(&picture.to_rgb8()).ok()?;
    Some(out)
}

/// Reads, prepares and keeps the picture at `path`, written to `dest` through a temporary file.
fn keep(path: &Path, dest: &Path) -> AppResult<Vec<u8>> {
    let size = std::fs::metadata(path).map_err(|_| AppError::InvalidInput)?.len();
    if size > MAX_BYTES {
        return Err(AppError::InvalidInput);
    }
    let data = std::fs::read(path).map_err(|_| AppError::InvalidInput)?;
    let jpeg = prepare(&data).ok_or(AppError::InvalidInput)?;
    if let Some(dir) = dest.parent() {
        std::fs::create_dir_all(dir).map_err(|_| AppError::Internal)?;
    }
    let tmp = dest.with_extension("tmp");
    std::fs::write(&tmp, &jpeg).and_then(|_| std::fs::rename(&tmp, dest)).map_err(|_| AppError::Internal)?;
    Ok(jpeg)
}

/// Opens the system's picker for a JPEG or PNG picture (`title` in the
/// listener's language). The picture as a data: URL; None when cancelled.
#[tauri::command(async)]
pub async fn focus_picture_pick(app: AppHandle, window: tauri::Window, title: String) -> AppResult<Option<String>> {
    if window.label() != "main" {
        return Err(AppError::Forbidden);
    }
    let title: String = title.chars().filter(|c| !c.is_control()).take(120).collect();
    let dest = file(&app).ok_or(AppError::Unavailable)?;
    let (tx, rx) = tokio::sync::oneshot::channel::<Option<PathBuf>>();
    let main = app.get_webview_window("main");
    let start_in = app.path().picture_dir().ok();
    app.run_on_main_thread(move || {
        let mut dialog = rfd::AsyncFileDialog::new().add_filter("JPEG / PNG", &["jpg", "jpeg", "png"]);
        if !title.trim().is_empty() {
            dialog = dialog.set_title(title);
        }
        if let Some(dir) = start_in {
            dialog = dialog.set_directory(dir);
        }
        if let Some(window) = &main {
            dialog = dialog.set_parent(window);
        }
        let picking = dialog.pick_file();
        std::thread::spawn(move || {
            let picked = tauri::async_runtime::block_on(picking).map(|h| h.path().to_path_buf());
            let _ = tx.send(picked);
        });
    })?;
    let Ok(Some(picked)) = rx.await else { return Ok(None) };
    let jpeg = tauri::async_runtime::spawn_blocking(move || keep(&picked, &dest)).await.map_err(|_| AppError::Internal)??;
    Ok(Some(data_url(&jpeg)))
}

/// The picture kept before, as a data: URL; None when there is none.
#[tauri::command(async)]
pub fn focus_picture_get(app: AppHandle) -> Option<String> {
    let path = file(&app)?;
    let data = std::fs::read(path).ok().filter(|d| !d.is_empty() && d.len() as u64 <= MAX_BYTES)?;
    Some(data_url(&data))
}

/// Forgets the picture (the file goes).
#[tauri::command(async)]
pub fn focus_picture_remove(app: AppHandle) -> AppResult<()> {
    if let Some(path) = file(&app) {
        match std::fs::remove_file(path) {
            Ok(()) => {}
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(_) => return Err(AppError::Internal),
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn png(width: u32, height: u32) -> Vec<u8> {
        let picture = image::RgbImage::from_fn(width, height, |x, y| image::Rgb([(x % 256) as u8, (y % 256) as u8, 120]));
        let mut out = Vec::new();
        image::DynamicImage::ImageRgb8(picture).write_to(&mut Cursor::new(&mut out), image::ImageFormat::Png).unwrap();
        out
    }

    #[test]
    fn a_large_picture_is_made_smaller_and_kept_as_jpeg() {
        let dir = std::env::temp_dir().join(format!("beatra-focus-picture-{}", std::process::id()));
        let source = dir.join("in.png");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(&source, png(3000, 1200)).unwrap();
        let dest = dir.join(FILE);
        let jpeg = keep(&source, &dest).unwrap();
        assert_eq!(std::fs::read(&dest).unwrap(), jpeg);
        let kept = image::load_from_memory(&jpeg).unwrap();
        assert_eq!(image::guess_format(&jpeg).unwrap(), image::ImageFormat::Jpeg);
        assert_eq!((kept.width(), kept.height()), (2560, 1024));
        assert!(data_url(&jpeg).starts_with("data:image/jpeg;base64,/9j/"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_small_picture_keeps_its_size() {
        let kept = image::load_from_memory(&prepare(&png(800, 600)).unwrap()).unwrap();
        assert_eq!((kept.width(), kept.height()), (800, 600));
    }

    #[test]
    fn anything_else_is_refused() {
        assert!(prepare(b"").is_none());
        assert!(prepare(b"not a picture at all, just words").is_none());
        assert!(prepare(&png(8, 8)).is_none());
        // A GIF (or anything else the image crate might know) is not taken.
        assert!(prepare(b"GIF89a\x01\x00\x01\x00\x00\x00\x00;").is_none());
        let missing = std::env::temp_dir().join("beatra-focus-picture-missing.png");
        assert!(keep(&missing, &missing.with_extension("jpg")).is_err());
    }
}
