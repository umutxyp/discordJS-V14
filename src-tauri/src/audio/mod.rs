//! The native audio engine: songs are decoded here, mixed on a thread of
//! their own and played through the system's audio API from a real-time
//! callback that only copies samples. The web view only sends commands and
//! shows the state; it never touches the sound (src/player/native.ts).
//!
//! ```text
//!  media.rs download ─▶ ProgressiveReader ─▶ Symphonia (AAC/MP4) ─▶ resampler ─┐  deck threads
//!  local.rs file ──────┘   (MP3, FLAC, ALAC, Vorbis, WAV, AIFF too)            │
//!                                                                               ▼
//!  mixer thread: deck gains (crossfade, loudness) ─▶ EQ ─▶ effect ─▶ limiter ─▶ ring ─▶ cpal callback ─▶ device
//! ```
//!
//! Commands come in as `audio_*` (validated here), the state goes out as the
//! `audio:state` event (position, duration, paused, waiting, level, … and the
//! edges since the last one: playing, pause, waiting, loaded, ended, error).

pub mod deck;
pub mod decode;
pub mod dsp;
pub mod fx;
pub mod mixer;
pub mod output;
pub mod resample;
pub mod smart;
pub mod source;
#[cfg(test)]
mod tests;

use std::panic::AssertUnwindSafe;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, SyncSender};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::error::{AppError, AppResult};
use crate::extractor::is_video_id;
use crate::media::MediaManager;
use crate::AppState;
use decode::{PcmSource, Reopen, SourceError, SymphoniaSource};
use deck::Deck;
use mixer::{end_limit, CaptureResult, Cmd, EventSink, LoadInfo, Mixer, StateEvent};
use output::{DeviceMsg, DeviceStatus, StatusCell, ToMixer};
use source::ReadFailure;

/// How long `audio_status` waits for the first attempt to open the device.
const STATUS_WAIT: Duration = Duration::from_secs(3);

struct Running {
    tx: Sender<Cmd>,
    device_tx: SyncSender<DeviceMsg>,
    threads: Vec<JoinHandle<()>>,
}

pub struct AudioEngine {
    events: Arc<dyn EventSink>,
    run: Mutex<Option<Running>>,
    status: StatusCell,
    load_seq: AtomicU64,
    /// The song being opened (its load number and abort flag): a newer load
    /// cuts its wait short. Once opened, the flag is its deck's alone.
    opening: Mutex<Option<(u64, Arc<AtomicBool>)>>,
    capture: Arc<Mutex<Option<CaptureResult>>>,
    failed: Arc<AtomicBool>,
    /// The output device chosen in Settings → Audio (none: the system's
    /// default). Read when the device thread starts; changes go to it.
    preferred: Mutex<Option<String>>,
    /// BEATRA_AUDIO=web: the native engine stays off.
    disabled: bool,
}

struct TauriEvents(AppHandle);

impl EventSink for TauriEvents {
    fn state(&self, s: &StateEvent) {
        let _ = self.0.emit_to("main", "audio:state", s);
    }

    fn capture_ready(&self, id: &str, rate: f64, frames: usize) {
        let _ = self.0.emit_to("main", "audio:capture", serde_json::json!({ "id": id, "rate": rate, "frames": frames }));
    }
}

impl AudioEngine {
    pub fn new(app: &AppHandle) -> Self {
        let engine = Self::with_events(Arc::new(TauriEvents(app.clone())));
        if let Some(state) = app.try_state::<AppState>() {
            if let Ok(mut p) = engine.preferred.lock() {
                *p = state.settings.get().output_device;
            }
        }
        engine
    }

    pub fn with_events(events: Arc<dyn EventSink>) -> Self {
        let disabled = std::env::var("BEATRA_AUDIO").is_ok_and(|v| v.eq_ignore_ascii_case("web"));
        if disabled {
            log::info!("audio: native engine off (BEATRA_AUDIO=web)");
        }
        Self {
            events,
            run: Mutex::new(None),
            status: Arc::new((Mutex::new(DeviceStatus::default()), std::sync::Condvar::new())),
            load_seq: AtomicU64::new(0),
            opening: Mutex::new(None),
            capture: Arc::new(Mutex::new(None)),
            failed: Arc::new(AtomicBool::new(false)),
            preferred: Mutex::new(None),
            disabled,
        }
    }

    /// Settings → Audio → Output: a device's id, or none for the system's
    /// default. Playing music moves at once, from where it is.
    pub fn set_output_device(&self, id: Option<String>) {
        if let Ok(mut p) = self.preferred.lock() {
            *p = id.clone();
        }
        let device_tx = self.run.lock().ok().and_then(|r| r.as_ref().map(|r| r.device_tx.clone()));
        if let Some(tx) = device_tx {
            if tx.try_send(DeviceMsg::Prefer(id)).is_err() {
                log::warn!("audio: the device thread did not take the new output device");
            }
        }
    }

    /// Starts the device and mixer threads on first use (not at app start:
    /// a session that never plays natively never opens the device).
    fn sender(&self) -> AppResult<Sender<Cmd>> {
        if self.disabled || self.failed.load(Ordering::Acquire) {
            return Err(AppError::AudioOutput);
        }
        let mut run = self.run.lock().map_err(|_| AppError::Internal)?;
        if let Some(r) = run.as_ref() {
            return Ok(r.tx.clone());
        }
        let (tx, rx) = std::sync::mpsc::channel::<Cmd>();
        let (device_tx, device_rx) = std::sync::mpsc::sync_channel::<DeviceMsg>(16);
        let mixer = Mixer::new(self.events.clone(), Some(device_tx.clone()), self.capture.clone());
        let mut threads = Vec::new();
        {
            let events = self.events.clone();
            let failed = self.failed.clone();
            let t = std::thread::Builder::new()
                .name("audio-mixer".into())
                .spawn(move || mixer_thread(mixer, rx, events, failed))
                .map_err(|_| AppError::Internal)?;
            threads.push(t);
        }
        {
            let sink = Box::new(ToMixer { tx: tx.clone(), wrap_link: Cmd::Output, wrap_lost: Cmd::OutputLost });
            let status = self.status.clone();
            let dtx = device_tx.clone();
            let preferred = self.preferred.lock().ok().and_then(|p| p.clone());
            let t = std::thread::Builder::new()
                .name("audio-device".into())
                .spawn(move || {
                    let run = std::panic::catch_unwind(AssertUnwindSafe(|| output::device_thread(device_rx, dtx, sink, status.clone(), preferred)));
                    if run.is_err() {
                        log::error!("audio: the device thread failed (see the panic above)");
                        if let Ok(mut s) = status.0.lock() {
                            *s = DeviceStatus { tried: true, available: false, error: Some("device thread failed".into()), ..Default::default() };
                        }
                        status.1.notify_all();
                    }
                })
                .map_err(|_| AppError::Internal)?;
            threads.push(t);
        }
        log::info!("audio: native engine started");
        *run = Some(Running { tx: tx.clone(), device_tx, threads });
        Ok(tx)
    }

    fn send(&self, cmd: Cmd) -> AppResult<()> {
        self.sender()?.send(cmd).map_err(|_| AppError::AudioOutput)
    }

    fn device_status(&self, wait: Duration) -> DeviceStatus {
        let (lock, cv) = &*self.status;
        let Ok(guard) = lock.lock() else { return DeviceStatus::default() };
        match cv.wait_timeout_while(guard, wait, |s| !s.tried) {
            Ok((s, _)) => s.clone(),
            Err(_) => DeviceStatus::default(),
        }
    }

    /// A new load: its number, and the flag that cuts the previous one's wait short.
    fn begin_load(&self) -> (u64, Arc<AtomicBool>) {
        let seq = self.load_seq.fetch_add(1, Ordering::AcqRel) + 1;
        let abort = Arc::new(AtomicBool::new(false));
        if let Ok(mut opening) = self.opening.lock() {
            if let Some((_, prev)) = opening.replace((seq, abort.clone())) {
                prev.store(true, Ordering::Release);
            }
        }
        (seq, abort)
    }

    /// The load `seq` is opened (or failed): its flag is no longer the engine's to set.
    fn end_load(&self, seq: u64) {
        if let Ok(mut opening) = self.opening.lock() {
            if opening.as_ref().is_some_and(|(s, _)| *s == seq) {
                *opening = None;
            }
        }
    }

    /// The app is closing: threads and the stream end.
    pub fn shutdown(&self) {
        let Some(run) = self.run.lock().ok().and_then(|mut r| r.take()) else { return };
        let _ = run.tx.send(Cmd::Shutdown);
        let _ = run.device_tx.try_send(DeviceMsg::Shutdown);
        let until = Instant::now() + Duration::from_millis(1500);
        for t in run.threads {
            while !t.is_finished() && Instant::now() < until {
                std::thread::sleep(Duration::from_millis(5));
            }
            if t.is_finished() {
                let _ = t.join();
            }
        }
        log::info!("audio: native engine stopped");
    }
}

fn mixer_thread(mut mixer: Mixer, rx: Receiver<Cmd>, events: Arc<dyn EventSink>, failed: Arc<AtomicBool>) {
    loop {
        let step = std::panic::catch_unwind(AssertUnwindSafe(|| -> bool {
            match rx.recv_timeout(mixer.wait_hint()) {
                Ok(cmd) => {
                    if !mixer.handle(cmd) {
                        return false;
                    }
                    while let Ok(cmd) = rx.try_recv() {
                        if !mixer.handle(cmd) {
                            return false;
                        }
                    }
                }
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return false,
            }
            mixer.pump();
            true
        }));
        match step {
            Ok(true) => {}
            Ok(false) => return,
            Err(_) => {
                // Not silently: the web view hears of it and its engine takes over.
                failed.store(true, Ordering::Release);
                log::error!("audio: the mixer failed (see the panic above); the web engine takes over");
                Mixer::report_failure(events.as_ref(), mixer.token(), "mixer failed");
                drop(mixer);
                loop {
                    match rx.recv() {
                        Ok(Cmd::Shutdown) | Err(_) => return,
                        _ => {}
                    }
                }
            }
        }
    }
}

fn load_error(e: &SourceError) -> AppError {
    match e {
        SourceError::Unsupported(_) | SourceError::Decode(_) => AppError::Unsupported,
        SourceError::Io(m) if m == &ReadFailure::Stalled.to_string() => AppError::Timeout,
        SourceError::Io(_) => AppError::Unavailable,
        SourceError::Aborted => AppError::Unavailable,
    }
}

/// Finds a song's file (again, for a reopen).
type Finder = Arc<dyn Fn() -> Result<source::Media, SourceError> + Send + Sync>;

/// The song a key names: a YouTube id (the download, media.rs) or
/// "local:<id>", one of the listener's own files (local.rs).
fn finder(app: &AppHandle, media: Arc<MediaManager>, key: &str) -> AppResult<Finder> {
    if is_video_id(key) {
        let id = key.to_string();
        return Ok(Arc::new(move || media.open_reader(&id).ok_or_else(|| SourceError::Io("not prepared".into()))));
    }
    let Some(id) = crate::local::key_id(key) else { return Err(AppError::InvalidInput) };
    let (app, id) = (app.clone(), id.to_string());
    Ok(Arc::new(move || crate::local::open_media(&app, &id)))
}

/// Opens a song as a deck (waits for the file's header if it is still downloading).
fn open_deck(
    find: Finder,
    start_at: f64,
    length: Option<f64>,
    rate: u32,
    abort: Arc<AtomicBool>,
    trim_lead: bool,
) -> Result<(Deck, source::Media), SourceError> {
    let found = find()?;
    let waiting = Arc::new(AtomicBool::new(false));
    let src = SymphoniaSource::open(&found, abort.clone(), waiting.clone())?;
    let limit = end_limit(src.duration(), length);
    let reopen: Reopen = {
        let (abort, waiting) = (abort.clone(), waiting.clone());
        Box::new(move || {
            let again = find().map_err(|_| SourceError::Io("file gone".into()))?;
            SymphoniaSource::open(&again, abort.clone(), waiting.clone()).map(|s| Box::new(s) as Box<dyn PcmSource>)
        })
    };
    Ok((Deck::start(Box::new(src), Some(reopen), rate, start_at, limit, abort, trim_lead), found))
}

/// A load's failure as the page gets it. One of the listener's own files is
/// never "unsupported": that would send it to the web engine, which cannot
/// read their files (the page says the file can't be played instead).
fn load_error_for(key: &str, e: &SourceError) -> AppError {
    if crate::local::key_id(key).is_some() {
        return AppError::Unavailable;
    }
    load_error(e)
}

// ── validation ───────────────────────────────────────────────────────────────

const MAX_SEC: f64 = 24.0 * 60.0 * 60.0;

fn finite_in(v: f64, lo: f64, hi: f64) -> AppResult<f64> {
    if v.is_finite() && v >= lo && v <= hi {
        Ok(v)
    } else {
        Err(AppError::InvalidInput)
    }
}

fn opt_in(v: Option<f64>, lo: f64, hi: f64) -> AppResult<Option<f64>> {
    v.map(|v| finite_in(v, lo, hi)).transpose()
}

// ── commands ─────────────────────────────────────────────────────────────────

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioStatus {
    /// A working output device: the web view may use the native engine.
    available: bool,
    disabled: bool,
    device: Option<String>,
    rate: u32,
    channels: u16,
    format: Option<String>,
    error: Option<String>,
    /// Opus (WebM, YouTube's best stream) decodes here (decode.rs): Premium fetches it.
    opus: bool,
}

#[tauri::command(async)]
pub async fn audio_status(engine: State<'_, AudioEngine>) -> AppResult<AudioStatus> {
    if engine.disabled {
        return Ok(AudioStatus { available: false, disabled: true, device: None, rate: 0, channels: 0, format: None, error: Some("disabled".into()), opus: false });
    }
    engine.sender()?;
    let status = engine.status.clone();
    let s = tauri::async_runtime::spawn_blocking(move || {
        let (lock, cv) = &*status;
        let guard = lock.lock().map_err(|_| AppError::Internal)?;
        let (s, _) = cv.wait_timeout_while(guard, STATUS_WAIT, |s| !s.tried).map_err(|_| AppError::Internal)?;
        Ok::<DeviceStatus, AppError>(s.clone())
    })
    .await
    .map_err(|_| AppError::Internal)??;
    Ok(AudioStatus {
        available: s.available && !engine.failed.load(Ordering::Acquire),
        disabled: false,
        device: s.device,
        rate: s.rate,
        channels: s.channels,
        format: s.format,
        error: if s.tried { s.error } else { Some("no answer from the audio device".into()) },
        opus: true,
    })
}

/// An output device as Settings → Audio lists it.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDevice {
    /// cpal's id ("<host>:<device>"), stable across restarts: what the setting keeps.
    id: String,
    name: String,
    /// The system's default output now.
    default: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDevices {
    devices: Vec<AudioDevice>,
    /// The device chosen in Settings (none: the system's default).
    selected: Option<String>,
    /// The device the music comes out of now, when the engine has one open.
    current: Option<String>,
    /// The chosen device is not plugged in: the default plays until it is back.
    missing: bool,
}

/// The most devices listed (Linux's ALSA can name many virtual ones).
const MAX_DEVICES: usize = 64;

fn list_output_devices() -> Vec<AudioDevice> {
    use cpal::traits::{DeviceTrait, HostTrait};
    let host = cpal::default_host();
    let default = host.default_output_device().and_then(|d| d.id().ok());
    let Ok(devices) = host.output_devices() else { return Vec::new() };
    let mut out: Vec<AudioDevice> = Vec::new();
    for device in devices {
        let Ok(id) = device.id() else { continue };
        let name = device.description().map(|d| d.name().trim().to_string()).unwrap_or_default();
        let id_text = id.to_string();
        if name.is_empty() || id_text.len() > crate::settings::MAX_DEVICE_ID || out.iter().any(|d| d.id == id_text) {
            continue;
        }
        out.push(AudioDevice { id: id_text, name: name.chars().take(120).collect(), default: default.as_ref() == Some(&id) });
        if out.len() >= MAX_DEVICES {
            break;
        }
    }
    out
}

/// Settings → Audio → Output: the devices the music can come out of.
#[tauri::command(async)]
pub async fn audio_devices(engine: State<'_, AudioEngine>, app_state: State<'_, AppState>) -> AppResult<AudioDevices> {
    let devices = tauri::async_runtime::spawn_blocking(list_output_devices).await.map_err(|_| AppError::Internal)?;
    let selected = app_state.settings.get().output_device;
    let status = engine.device_status(Duration::ZERO);
    let missing = selected.as_ref().is_some_and(|id| !devices.iter().any(|d| &d.id == id));
    Ok(AudioDevices { devices, selected, current: status.available.then_some(status.device).flatten(), missing })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadResult {
    token: u64,
    /// A newer load came in while this one opened: nothing changed.
    superseded: bool,
    duration: f64,
    paused: bool,
}

#[tauri::command(async)]
#[allow(clippy::too_many_arguments)]
pub async fn audio_load(
    app: AppHandle,
    engine: State<'_, AudioEngine>,
    app_state: State<'_, AppState>,
    video_id: String,
    gain_db: f64,
    fade_sec: f64,
    start_at: Option<f64>,
    autoplay: bool,
    duration_sec: Option<f64>,
    trim_lead: Option<bool>,
) -> AppResult<LoadResult> {
    let find = finder(&app, app_state.media.clone(), &video_id)?;
    let gain_db = finite_in(gain_db, -60.0, 24.0)?;
    let fade_sec = finite_in(fade_sec, 0.0, 30.0)?;
    let start_at = opt_in(start_at, 0.0, MAX_SEC)?.unwrap_or(0.0);
    let length = opt_in(duration_sec, 0.0, MAX_SEC)?.filter(|d| *d > 0.0);
    // Only a song that starts by itself, from the start (see smart.rs).
    let trim_lead = trim_lead.unwrap_or(false) && start_at <= 0.0;
    let tx = engine.sender()?;
    let (seq, abort) = engine.begin_load();
    let rate = engine.device_status(Duration::ZERO).rate.max(8000);
    let started = Instant::now();
    let opened = tauri::async_runtime::spawn_blocking(move || open_deck(find, start_at, length, rate, abort, trim_lead))
        .await
        .map_err(|_| AppError::Internal)?;
    engine.end_load(seq);
    if engine.load_seq.load(Ordering::Acquire) != seq {
        return Ok(LoadResult { token: seq, superseded: true, duration: 0.0, paused: true });
    }
    let (deck, media) = match opened {
        Ok(v) => v,
        Err(e) => {
            log::warn!("audio load {video_id}: {e} after {} ms", started.elapsed().as_millis());
            return Err(load_error_for(&video_id, &e));
        }
    };
    log::info!(
        "audio load {video_id}: {} ({}, {} bytes, {:.1} s declared{}) opened in {} ms",
        deck.describe,
        if media.cached { "cached" } else { "downloading" },
        media.total,
        deck.declared.unwrap_or(0.0),
        length.map(|l| format!(", real length {l:.1} s")).unwrap_or_default(),
        started.elapsed().as_millis()
    );
    let info = LoadInfo {
        token: seq,
        video_id,
        gain_db,
        fade_sec,
        start_at,
        autoplay,
        length,
        progress: Some(media.progress.clone()),
        total_bytes: media.total,
        deck_rate: rate,
    };
    let (reply_tx, reply_rx) = tokio::sync::oneshot::channel();
    tx.send(Cmd::Load(deck, info, Some(reply_tx))).map_err(|_| AppError::AudioOutput)?;
    let loaded = tokio::time::timeout(Duration::from_secs(5), reply_rx)
        .await
        .map_err(|_| AppError::Timeout)?
        .map_err(|_| AppError::AudioOutput)?;
    Ok(LoadResult { token: seq, superseded: false, duration: loaded.duration, paused: loaded.paused })
}

/// The main window cannot be seen (minimised, closed to the tray, behind the
/// mini player; windows.rs memory_follow): the mixer reports once a second,
/// except near a song's end, where the crossfade and the next song are timed.
pub static MAIN_HIDDEN: AtomicBool = AtomicBool::new(false);
/// Now Playing shows the cover's beat (src/ui/coverMotion.ts): the mixer
/// reports 25 times a second, with the low end of what it played.
pub static METER_WANTED: AtomicBool = AtomicBool::new(false);

/// The page wants the quick reports for the cover's beat, or no longer does.
#[tauri::command]
pub fn audio_meter(on: bool) -> AppResult<()> {
    METER_WANTED.store(on, Ordering::Relaxed);
    Ok(())
}

#[tauri::command(async)]
pub fn audio_play(engine: State<'_, AudioEngine>) -> AppResult<()> {
    engine.send(Cmd::Play)
}

#[tauri::command(async)]
pub fn audio_pause(engine: State<'_, AudioEngine>) -> AppResult<()> {
    engine.send(Cmd::Pause)
}

#[tauri::command(async)]
pub fn audio_hush(engine: State<'_, AudioEngine>) -> AppResult<()> {
    engine.send(Cmd::Hush)
}

#[tauri::command(async)]
pub fn audio_stop(engine: State<'_, AudioEngine>) -> AppResult<()> {
    if let Ok(mut opening) = engine.opening.lock() {
        if let Some((_, prev)) = opening.take() {
            prev.store(true, Ordering::Release);
        }
    }
    engine.load_seq.fetch_add(1, Ordering::AcqRel);
    engine.send(Cmd::Stop)
}

#[tauri::command(async)]
pub fn audio_seek(engine: State<'_, AudioEngine>, sec: f64) -> AppResult<()> {
    if !sec.is_finite() {
        return Err(AppError::InvalidInput);
    }
    engine.send(Cmd::Seek(sec.clamp(0.0, MAX_SEC)))
}

#[tauri::command(async)]
pub fn audio_set_volume(engine: State<'_, AudioEngine>, volume: f64) -> AppResult<()> {
    engine.send(Cmd::Volume(finite_in(volume, 0.0, 1.0)?))
}

#[tauri::command(async)]
pub fn audio_set_track_gain(engine: State<'_, AudioEngine>, gain_db: f64) -> AppResult<()> {
    engine.send(Cmd::TrackGain(finite_in(gain_db, -60.0, 24.0)?))
}

#[tauri::command(async)]
pub fn audio_set_eq(engine: State<'_, AudioEngine>, enabled: bool, bands: Vec<f64>) -> AppResult<()> {
    if bands.len() > 16 || !bands.iter().all(|b| b.is_finite() && b.abs() <= 48.0) {
        return Err(AppError::InvalidInput);
    }
    engine.send(Cmd::Eq(enabled, bands))
}

/// The sound effect (one of fx::FX_MODES, "off" for none) and its amount 0..100.
#[tauri::command(async)]
pub fn audio_set_fx(engine: State<'_, AudioEngine>, mode: String, amount: f64) -> AppResult<()> {
    let mode = fx::Mode::parse(&mode).ok_or(AppError::InvalidInput)?;
    engine.send(Cmd::Fx(mode, finite_in(amount, 0.0, 100.0)?))
}

/// Revive: the same song from a fresh reader, from the same spot.
#[tauri::command(async)]
pub async fn audio_reload(app: AppHandle, engine: State<'_, AudioEngine>, app_state: State<'_, AppState>) -> AppResult<()> {
    let tx = engine.sender()?;
    let (q_tx, q_rx) = tokio::sync::oneshot::channel();
    tx.send(Cmd::Query(q_tx)).map_err(|_| AppError::AudioOutput)?;
    let snap = tokio::time::timeout(Duration::from_secs(2), q_rx).await.map_err(|_| AppError::Timeout)?.map_err(|_| AppError::AudioOutput)?;
    let Some(video_id) = snap.video_id else { return Ok(()) };
    let find = finder(&app, app_state.media.clone(), &video_id)?;
    let abort = Arc::new(AtomicBool::new(false));
    let (at, length, rate) = (snap.position, snap.length, snap.rate);
    let started = Instant::now();
    let opened = tauri::async_runtime::spawn_blocking(move || open_deck(find, at, length, rate, abort, false))
        .await
        .map_err(|_| AppError::Internal)?;
    match opened {
        Ok((deck, _)) => {
            log::info!("audio reload {video_id} at {at:.1} s: reopened in {} ms", started.elapsed().as_millis());
            tx.send(Cmd::Replace { deck, token: snap.token, at, rate }).map_err(|_| AppError::AudioOutput)
        }
        Err(e) => {
            log::warn!("audio reload {video_id}: {e}");
            Err(load_error_for(&video_id, &e))
        }
    }
}

/// Collect `seconds` of the music for tempo/key analysis, labelled `id`.
#[tauri::command(async)]
pub fn audio_capture(engine: State<'_, AudioEngine>, id: String, seconds: f64) -> AppResult<()> {
    if !is_video_id(&id) {
        return Err(AppError::InvalidInput);
    }
    let seconds = finite_in(seconds, 1.0, 120.0)?;
    if let Ok(mut out) = engine.capture.lock() {
        *out = None;
    }
    engine.send(Cmd::Capture(id, seconds))
}

#[tauri::command(async)]
pub fn audio_capture_stop(engine: State<'_, AudioEngine>) -> AppResult<()> {
    engine.send(Cmd::CaptureStop)
}

/// The finished capture (after `audio:capture`): little-endian f32 samples.
#[tauri::command(async)]
pub fn audio_capture_take(engine: State<'_, AudioEngine>, id: String) -> AppResult<tauri::ipc::Response> {
    if !is_video_id(&id) {
        return Err(AppError::InvalidInput);
    }
    let mut out = engine.capture.lock().map_err(|_| AppError::Internal)?;
    match out.take() {
        Some(c) if c.id == id => {
            let mut bytes = Vec::with_capacity(c.samples.len() * 4);
            for s in &c.samples {
                bytes.extend_from_slice(&s.to_le_bytes());
            }
            Ok(tauri::ipc::Response::new(bytes))
        }
        other => {
            *out = other;
            Err(AppError::Unavailable)
        }
    }
}

/// Called when the app exits.
pub fn shutdown(app: &AppHandle) {
    if let Some(engine) = app.try_state::<AudioEngine>() {
        engine.shutdown();
    }
}
