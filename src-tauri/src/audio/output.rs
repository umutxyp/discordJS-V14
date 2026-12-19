//! The way out to the speakers: the output device through cpal, fed from a
//! lock-free ring. The real-time callback only copies samples, ramps the
//! volume and the pause/resume fade, and counts the times it ran dry: no
//! locks, no allocation, no logging.
//!
//! A device thread owns the stream: it opens the device the listener chose in
//! Settings → Audio, or the system's default when they chose none (or theirs
//! is not plugged in), rebuilds the stream when it reports an error
//! (unplugged), when the default device changes (looked at every 2 s) and
//! when the chosen one comes back, and pauses the stream when nothing has
//! played for a while, so an idle Beatra does not keep the computer awake.

use std::panic::AssertUnwindSafe;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, SyncSender};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{DeviceId, FromSample, SampleFormat, SizedSample, StreamConfig};
use serde::Serialize;

/// Room in the ring (it is filled to RING_FILL_SEC, more for large device buffers).
pub const RING_CAPACITY_SEC: f64 = 1.0;
/// How far ahead the mixer keeps the ring filled.
pub const RING_FILL_SEC: f64 = 0.3;
/// The fade on pause and resume.
pub const PAUSE_FADE_SEC: f64 = 0.010;
/// The fade when another song was asked for (engine.ts `hush`).
pub const HUSH_FADE_SEC: f64 = 0.100;
/// The volume follows the slider with this time constant (engine.ts setTargetAtTime 0.02).
const VOLUME_TAU_SEC: f64 = 0.02;
/// The default device is looked at this often.
const DEVICE_POLL: Duration = Duration::from_secs(2);
/// A chosen device that is not plugged in is looked for this often, and one
/// in use is checked for this often (unplugged, it usually reports an error
/// first). Less often than the default: finding it lists the devices.
const CHOSEN_POLL: Duration = Duration::from_secs(6);
/// The fade-out before the stream moves to another device the listener chose.
const SWITCH_FADE: Duration = Duration::from_millis(25);

/// What the callback and the mixer share: atomics only.
pub struct OutShared {
    /// Sound should come out (else the callback fades out and holds).
    pub playing: AtomicBool,
    /// Length of the pause/resume fade, in frames.
    pub fade_frames: AtomicU32,
    /// Linear master volume (f32 bits).
    pub volume: AtomicU32,
    /// Samples before this count are stale (a seek, a load): skipped, not played.
    pub discard_until: AtomicU64,
    /// Samples taken from the ring so far, skipped ones included.
    pub popped: AtomicU64,
    /// The mixer is feeding the ring: running dry now is an underrun.
    pub expect: AtomicBool,
    pub underruns: AtomicU64,
    pub underrun_frames: AtomicU64,
    /// The largest request the device made (frames).
    pub max_request: AtomicU32,
    pub callbacks: AtomicU64,
    pub panicked: AtomicBool,
}

impl OutShared {
    pub fn new(rate: u32) -> Self {
        Self {
            playing: AtomicBool::new(false),
            fade_frames: AtomicU32::new(((rate as f64 * PAUSE_FADE_SEC) as u32).max(1)),
            volume: AtomicU32::new(1.0f32.to_bits()),
            discard_until: AtomicU64::new(0),
            popped: AtomicU64::new(0),
            expect: AtomicBool::new(false),
            underruns: AtomicU64::new(0),
            underrun_frames: AtomicU64::new(0),
            max_request: AtomicU32::new(0),
            callbacks: AtomicU64::new(0),
            panicked: AtomicBool::new(false),
        }
    }

    pub fn set_volume(&self, linear: f32) {
        self.volume.store(linear.clamp(0.0, 1.0).to_bits(), Ordering::Release);
    }
}

/// The mixer's end of an open stream.
pub struct OutputLink {
    pub producer: rtrb::Producer<f32>,
    pub shared: Arc<OutShared>,
    pub rate: u32,
    pub device: String,
}

/// The callback's own state (moved into the stream's closure).
pub struct CallbackState {
    consumer: rtrb::Consumer<f32>,
    run_gain: f32,
    vol: f32,
    vol_coef: f32,
    popped: u64,
}

impl CallbackState {
    pub fn new(consumer: rtrb::Consumer<f32>, rate: u32, volume: f32) -> Self {
        let vol_coef = (1.0 - (-1.0 / (VOLUME_TAU_SEC * rate as f64)).exp()) as f32;
        Self { consumer, run_gain: 0.0, vol: volume, vol_coef, popped: 0 }
    }
}

/// A ring and its two ends for a stream at `rate`.
pub fn ring(rate: u32) -> (rtrb::Producer<f32>, rtrb::Consumer<f32>) {
    rtrb::RingBuffer::new(((rate as f64 * RING_CAPACITY_SEC) as usize).max(4096) * 2)
}

/// The real-time part: fills `out` (`channels` interleaved) from the ring.
pub fn fill(st: &mut CallbackState, sh: &OutShared, out: &mut [f32], channels: usize) {
    let channels = channels.max(1);
    let frames = out.len() / channels;
    sh.callbacks.fetch_add(1, Ordering::Relaxed);
    if frames as u32 > sh.max_request.load(Ordering::Relaxed) {
        sh.max_request.store(frames as u32, Ordering::Relaxed);
    }
    // Stale samples (before a seek or a load) are skipped; the new ones fade in.
    let discard_until = sh.discard_until.load(Ordering::Acquire);
    if st.popped < discard_until {
        let n = ((discard_until - st.popped) as usize).min(st.consumer.slots());
        if n > 0 {
            if let Ok(chunk) = st.consumer.read_chunk(n) {
                chunk.commit_all();
            }
            st.popped += n as u64;
            st.run_gain = 0.0;
        }
    }
    let playing = sh.playing.load(Ordering::Acquire);
    let step = 1.0 / sh.fade_frames.load(Ordering::Relaxed).max(1) as f32;
    let target_vol = f32::from_bits(sh.volume.load(Ordering::Acquire));
    let expect = sh.expect.load(Ordering::Acquire);
    let mut short = 0u64;
    for frame in out.chunks_exact_mut(channels) {
        if !playing && st.run_gain <= 0.0 {
            frame.fill(0.0);
            continue;
        }
        let (l, r) = if st.consumer.slots() >= 2 {
            let l = st.consumer.pop().unwrap_or(0.0);
            let r = st.consumer.pop().unwrap_or(0.0);
            st.popped += 2;
            (l, r)
        } else {
            if playing {
                short += 1;
            }
            (0.0, 0.0)
        };
        st.run_gain = if playing {
            let g = st.run_gain + step;
            if g > 1.0 - step * 0.5 {
                1.0
            } else {
                g
            }
        } else {
            let g = st.run_gain - step;
            if g < step * 0.5 {
                0.0
            } else {
                g
            }
        };
        st.vol += (target_vol - st.vol) * st.vol_coef;
        let g = st.run_gain * st.vol;
        let (l, r) = (l * g, r * g);
        match channels {
            1 => frame[0] = (l + r) * 0.5,
            _ => {
                frame[0] = l;
                frame[1] = r;
                for extra in frame.iter_mut().skip(2) {
                    *extra = 0.0;
                }
            }
        }
    }
    if short > 0 && expect {
        sh.underruns.fetch_add(1, Ordering::Relaxed);
        sh.underrun_frames.fetch_add(short, Ordering::Relaxed);
    }
    sh.popped.store(st.popped, Ordering::Release);
}

// ── the device thread ────────────────────────────────────────────────────────

pub enum DeviceMsg {
    /// The stream reported an error (from its error callback).
    StreamError(String, bool),
    /// Sound is wanted (play) or not (paused for a while).
    SetActive(bool),
    /// The device chosen in Settings → Audio (cpal's id); none = the system's default.
    Prefer(Option<String>),
    Shutdown,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceStatus {
    /// The first attempt to open the device is over.
    pub tried: bool,
    pub available: bool,
    pub device: Option<String>,
    pub rate: u32,
    pub channels: u16,
    pub format: Option<String>,
    pub error: Option<String>,
}

pub type StatusCell = Arc<(Mutex<DeviceStatus>, Condvar)>;

/// Where the device thread sends new streams (the mixer).
pub trait LinkSink: Send {
    fn link(&self, link: OutputLink);
    fn lost(&self, why: String);
}

struct Open {
    stream: cpal::Stream,
    id: Option<cpal::DeviceId>,
    name: String,
    running: bool,
    /// The device chosen in Settings (else the default, followed as it changes).
    chosen: bool,
    /// For a quiet move to another device: the callback fades out first.
    shared: Arc<OutShared>,
}

fn build<T>(
    device: &cpal::Device,
    config: StreamConfig,
    mut st: CallbackState,
    shared: Arc<OutShared>,
    errors: SyncSender<DeviceMsg>,
) -> Result<cpal::Stream, cpal::Error>
where
    T: SizedSample + FromSample<f32>,
{
    let channels = config.channels.max(1) as usize;
    // Converting buffer, allocated here and not in the callback.
    let mut scratch = vec![0f32; 4096 * channels];
    let cb_shared = shared.clone();
    device.build_output_stream::<T, _, _>(
        config,
        move |data: &mut [T], _: &cpal::OutputCallbackInfo| {
            let ok = std::panic::catch_unwind(AssertUnwindSafe(|| {
                for chunk in data.chunks_mut(scratch.len()) {
                    let tmp = &mut scratch[..chunk.len()];
                    fill(&mut st, &cb_shared, tmp, channels);
                    for (d, v) in chunk.iter_mut().zip(tmp.iter()) {
                        *d = T::from_sample(*v);
                    }
                }
            }));
            if ok.is_err() {
                cb_shared.panicked.store(true, Ordering::Release);
                for d in data.iter_mut() {
                    *d = T::from_sample(0.0f32);
                }
            }
        },
        move |err: cpal::Error| {
            let benign = matches!(err.kind(), cpal::ErrorKind::Xrun | cpal::ErrorKind::RealtimeDenied);
            let _ = errors.try_send(DeviceMsg::StreamError(err.to_string(), benign));
        },
        None,
    )
}

fn device_name(device: &cpal::Device) -> String {
    device.description().map(|d| d.name().to_string()).unwrap_or_else(|_| "unknown device".into())
}

/// The chosen output device, when it is plugged in.
fn find_chosen(host: &cpal::Host, id: &str) -> Option<cpal::Device> {
    let id = id.parse::<DeviceId>().ok()?;
    host.device_by_id(&id).filter(|d| d.supports_output())
}

/// The device to play on: the chosen one when it is there, else the default
/// (`true` with a device that is the chosen one).
fn pick(preferred: Option<&str>) -> Result<(cpal::Device, bool), String> {
    let host = cpal::default_host();
    if let Some(device) = preferred.and_then(|id| find_chosen(&host, id)) {
        return Ok((device, true));
    }
    let device = host.default_output_device().ok_or_else(|| "no output device".to_string())?;
    Ok((device, false))
}

fn open_device(preferred: Option<&str>, errors: &SyncSender<DeviceMsg>, sink: &dyn LinkSink, status: &StatusCell) -> Result<Open, String> {
    let (device, chosen) = pick(preferred)?;
    let name = device_name(&device);
    let id = device.id().ok();
    let supported = device.default_output_config().map_err(|e| format!("{name}: {e}"))?;
    let rate = supported.sample_rate();
    let channels = supported.channels().max(1);
    // f32 at the device's own rate and channels when it offers that.
    let mut format = supported.sample_format();
    if format != SampleFormat::F32 {
        let f32_ok = device
            .supported_output_configs()
            .map(|mut it| {
                it.any(|c| c.sample_format() == SampleFormat::F32 && c.channels() == channels && c.min_sample_rate() <= rate && rate <= c.max_sample_rate())
            })
            .unwrap_or(false);
        if f32_ok {
            format = SampleFormat::F32;
        }
    }
    let config = StreamConfig { channels, sample_rate: rate, buffer_size: cpal::BufferSize::Default };
    let shared = Arc::new(OutShared::new(rate));
    let (producer, consumer) = ring(rate);
    let st = CallbackState::new(consumer, rate, 0.0);
    let e = errors.clone();
    let stream = match format {
        SampleFormat::F32 => build::<f32>(&device, config, st, shared.clone(), e),
        SampleFormat::F64 => build::<f64>(&device, config, st, shared.clone(), e),
        SampleFormat::I16 => build::<i16>(&device, config, st, shared.clone(), e),
        SampleFormat::I24 => build::<cpal::I24>(&device, config, st, shared.clone(), e),
        SampleFormat::I32 => build::<i32>(&device, config, st, shared.clone(), e),
        SampleFormat::U16 => build::<u16>(&device, config, st, shared.clone(), e),
        SampleFormat::U8 => build::<u8>(&device, config, st, shared.clone(), e),
        SampleFormat::I8 => build::<i8>(&device, config, st, shared.clone(), e),
        other => return Err(format!("{name}: sample format {other} not supported")),
    }
    .map_err(|e| format!("{name}: {e}"))?;
    let buffer = stream.buffer_size().map(|b| format!(", buffer {b} frames")).unwrap_or_default();
    let which = if chosen { "chosen" } else { "default" };
    log::info!("audio: {which} output device \"{name}\" opened: {rate} Hz, {channels} channels, {format}{buffer}");
    if let Ok(mut s) = status.0.lock() {
        *s = DeviceStatus { tried: true, available: true, device: Some(name.clone()), rate, channels, format: Some(format.to_string()), error: None };
    }
    status.1.notify_all();
    sink.link(OutputLink { producer, shared: shared.clone(), rate, device: name.clone() });
    Ok(Open { stream, id, name, running: false, chosen, shared })
}

fn default_id() -> Option<(Option<cpal::DeviceId>, String)> {
    let device = cpal::default_host().default_output_device()?;
    Some((device.id().ok(), device_name(&device)))
}

/// Lets the music fade out (the callback's pause fade) before the stream is
/// dropped for another device, so the move is not a click. The mixer starts
/// the new stream where the listener was (see Mixer::set_output).
fn close_quietly(open: Open) {
    if open.running && open.shared.playing.swap(false, Ordering::AcqRel) {
        std::thread::sleep(SWITCH_FADE);
    }
    let _ = open.stream.pause();
}

/// What the device thread should do about the device in use, looked at now and then.
#[derive(Debug, PartialEq, Eq)]
enum Check {
    Keep,
    /// Open again now (the default changed, or the chosen device is back).
    Reopen,
    /// The device is gone and there is no other: try again in a moment.
    Gone,
}

/// `chosen_open`: the device in use is the chosen one. `chosen_back`: a
/// chosen device that is not in use is plugged in (looked for only when one
/// was chosen). `default`: the default device's id now (None: no device).
fn check(chosen_open: bool, chosen_back: Option<bool>, open_id: Option<&DeviceId>, default: Option<Option<DeviceId>>) -> Check {
    if chosen_open {
        // The chosen device is used whatever the default is; when it goes,
        // its stream fails (or the presence check below notices).
        return match chosen_back {
            Some(false) => Check::Reopen,
            _ => Check::Keep,
        };
    }
    if chosen_back == Some(true) {
        return Check::Reopen;
    }
    match default {
        Some(id) if id.is_some() && id.as_ref() != open_id => Check::Reopen,
        None => Check::Gone,
        _ => Check::Keep,
    }
}

/// Runs until Shutdown. `tx` is the sender of `rx` (handed to the stream's
/// error callback); `preferred` is the device chosen in Settings, if any.
pub fn device_thread(rx: Receiver<DeviceMsg>, tx: SyncSender<DeviceMsg>, sink: Box<dyn LinkSink>, status: StatusCell, mut preferred: Option<String>) {
    let mut open: Option<Open> = None;
    let mut active = false;
    let mut retry_at = Some(Instant::now());
    let mut failures = 0u32;
    let mut next_poll = Instant::now() + DEVICE_POLL;
    let mut next_chosen_poll = Instant::now() + CHOSEN_POLL;
    // Said once per absence, not every few seconds.
    let mut told_missing = false;
    loop {
        if open.is_none() && retry_at.is_some_and(|t| Instant::now() >= t) {
            match open_device(preferred.as_deref(), &tx, sink.as_ref(), &status) {
                Ok(mut o) => {
                    failures = 0;
                    retry_at = None;
                    match (&preferred, o.chosen) {
                        (Some(id), false) if !told_missing => {
                            log::warn!("audio: the chosen output device ({id}) is not there; playing on the default until it is back");
                            told_missing = true;
                        }
                        (_, true) => told_missing = false,
                        _ => {}
                    }
                    if active {
                        o.running = o.stream.play().is_ok();
                    }
                    open = Some(o);
                }
                Err(e) => {
                    failures += 1;
                    if failures <= 3 || failures % 20 == 0 {
                        log::warn!("audio: no output ({e}), attempt {failures}");
                    }
                    if let Ok(mut s) = status.0.lock() {
                        let was = s.clone();
                        *s = DeviceStatus { tried: true, available: false, error: Some(e.clone()), ..Default::default() };
                        if was.available {
                            sink.lost(e.clone());
                        }
                    }
                    status.1.notify_all();
                    let wait = match failures {
                        1 => 500,
                        2 => 1000,
                        3 => 2000,
                        _ => 5000,
                    };
                    retry_at = Some(Instant::now() + Duration::from_millis(wait));
                }
            }
        }
        let now = Instant::now();
        let mut until = next_poll;
        if let Some(t) = retry_at {
            until = until.min(t);
        }
        match rx.recv_timeout(until.saturating_duration_since(now).max(Duration::from_millis(10))) {
            Ok(DeviceMsg::Shutdown) | Err(RecvTimeoutError::Disconnected) => {
                if let Some(o) = open.take() {
                    let _ = o.stream.pause();
                }
                return;
            }
            Ok(DeviceMsg::StreamError(e, benign)) => {
                if benign {
                    log::info!("audio: output reported: {e}");
                    continue;
                }
                log::warn!("audio: output stream error ({e}): opening the output again");
                open = None;
                retry_at = Some(Instant::now() + Duration::from_millis(200));
            }
            Ok(DeviceMsg::SetActive(a)) => {
                active = a;
                if let Some(o) = open.as_mut() {
                    if a && !o.running {
                        match o.stream.play() {
                            Ok(()) => o.running = true,
                            Err(e) => {
                                log::warn!("audio: starting the output failed ({e}): opening it again");
                                open = None;
                                retry_at = Some(Instant::now());
                            }
                        }
                    } else if !a && o.running {
                        // Idle: the stream rests (the computer may sleep).
                        o.running = o.stream.pause().is_err();
                        log::info!("audio: output idle, stream paused");
                    }
                }
            }
            Ok(DeviceMsg::Prefer(id)) => {
                if id == preferred {
                    continue;
                }
                log::info!("audio: output device set to {}", id.as_deref().unwrap_or("the system default"));
                preferred = id;
                told_missing = false;
                // Whatever plays moves now, from where it is (the mixer seeks
                // the new stream to the spot the listener heard last).
                if let Some(o) = open.take() {
                    close_quietly(o);
                }
                failures = 0;
                retry_at = Some(Instant::now());
            }
            Err(RecvTimeoutError::Timeout) => {
                let now = Instant::now();
                if now >= next_poll {
                    next_poll = now + DEVICE_POLL;
                    if let Some(o) = open.as_ref() {
                        // The chosen device is looked for less often (see CHOSEN_POLL).
                        let chosen_back = match &preferred {
                            Some(id) if now >= next_chosen_poll => {
                                next_chosen_poll = now + CHOSEN_POLL;
                                Some(find_chosen(&cpal::default_host(), id).is_some())
                            }
                            _ => None,
                        };
                        let default = if o.chosen { Some(None) } else { default_id().map(|(id, _)| id) };
                        match check(o.chosen, chosen_back, o.id.as_ref(), default) {
                            Check::Keep => {}
                            Check::Reopen => {
                                match (o.chosen, chosen_back) {
                                    (true, _) => log::warn!("audio: the chosen output device \"{}\" is gone: playing on the default", o.name),
                                    (false, Some(true)) => log::info!("audio: the chosen output device is back: moving to it from \"{}\"", o.name),
                                    _ => log::info!(
                                        "audio: default output changed from \"{}\" to \"{}\"",
                                        o.name,
                                        default_id().map(|(_, n)| n).unwrap_or_default()
                                    ),
                                }
                                if let Some(o) = open.take() {
                                    close_quietly(o);
                                }
                                retry_at = Some(Instant::now());
                            }
                            Check::Gone => {
                                log::warn!("audio: the output device \"{}\" is gone and there is no other", o.name);
                                open = None;
                                retry_at = Some(Instant::now() + Duration::from_millis(500));
                            }
                        }
                    }
                }
            }
        }
    }
}

/// Sends new streams to the mixer through its command channel.
pub struct ToMixer<C: Send + 'static> {
    pub tx: Sender<C>,
    pub wrap_link: fn(OutputLink) -> C,
    pub wrap_lost: fn(String) -> C,
}

impl<C: Send + 'static> LinkSink for ToMixer<C> {
    fn link(&self, link: OutputLink) {
        let _ = self.tx.send((self.wrap_link)(link));
    }
    fn lost(&self, why: String) {
        let _ = self.tx.send((self.wrap_lost)(why));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn link(rate: u32) -> (rtrb::Producer<f32>, CallbackState, Arc<OutShared>) {
        let (p, c) = ring(rate);
        let sh = Arc::new(OutShared::new(rate));
        sh.set_volume(1.0);
        (p, CallbackState::new(c, rate, 1.0), sh)
    }

    #[test]
    fn plays_holds_and_skips_stale_samples() {
        let (mut p, mut st, sh) = link(1000);
        let block: Vec<f32> = (0..200).map(|i| (i / 2) as f32 * 0.001).collect();
        p.push_entire_slice(&block).unwrap();
        let mut out = vec![0f32; 40];
        // Paused: silence, nothing taken.
        fill(&mut st, &sh, &mut out, 2);
        assert!(out.iter().all(|v| *v == 0.0));
        assert_eq!(sh.popped.load(Ordering::Acquire), 0);
        // Playing: the samples come out after a 10 ms (here 10 frames) fade-in.
        sh.playing.store(true, Ordering::Release);
        fill(&mut st, &sh, &mut out, 2);
        assert_eq!(sh.popped.load(Ordering::Acquire), 40);
        assert!(out[0] < out[18] * 0.2 + 1e-6);
        fill(&mut st, &sh, &mut out, 2);
        assert!((out[0] - 0.020).abs() < 1e-6, "{}", out[0]);
        // A flush: what is still in the ring is skipped, the next samples play.
        sh.discard_until.store(200, Ordering::Release);
        p.push_entire_slice(&[0.5; 20]).unwrap();
        fill(&mut st, &sh, &mut out, 2);
        assert_eq!(sh.popped.load(Ordering::Acquire), 200 + 20);
        assert!(out[18] > 0.4);
        // Run dry while playing and expected: counted.
        sh.expect.store(true, Ordering::Release);
        fill(&mut st, &sh, &mut out, 2);
        assert_eq!(sh.underruns.load(Ordering::Relaxed), 1);
        // Mono and surround devices.
        p.push_entire_slice(&[0.2, 0.4, 0.2, 0.4, 0.2, 0.4]).unwrap();
        let mut mono = vec![0f32; 3];
        fill(&mut st, &sh, &mut mono, 1);
        assert!((mono[2] - 0.3).abs() < 1e-6);
        p.push_entire_slice(&[0.2, 0.4]).unwrap();
        let mut six = vec![9f32; 6];
        fill(&mut st, &sh, &mut six, 6);
        assert_eq!(&six[..], &[0.2, 0.4, 0.0, 0.0, 0.0, 0.0]);
    }

    #[test]
    fn follows_the_chosen_device_or_the_default() {
        // Ids of this system's own audio host: another system's ("coreaudio:" on
        // Windows or Linux) would not parse, and every id would be None.
        let host = cpal::default_host().id().name().to_string();
        let id = |s: &str| format!("{host}:{s}").parse::<DeviceId>().ok();
        let (a, b) = (id("A"), id("B"));
        assert!(a.is_some() && a != b);
        // Nothing chosen: the default is followed as it changes; gone with no other: try again.
        assert_eq!(check(false, None, a.as_ref(), Some(a.clone())), Check::Keep);
        assert_eq!(check(false, None, a.as_ref(), Some(b.clone())), Check::Reopen);
        assert_eq!(check(false, None, a.as_ref(), Some(None)), Check::Keep);
        assert_eq!(check(false, None, a.as_ref(), None), Check::Gone);
        // The chosen device plays whatever the default does, until it is gone.
        assert_eq!(check(true, None, a.as_ref(), Some(b.clone())), Check::Keep);
        assert_eq!(check(true, Some(true), a.as_ref(), Some(b.clone())), Check::Keep);
        assert_eq!(check(true, Some(false), a.as_ref(), Some(a.clone())), Check::Reopen);
        // Chosen but missing: the default plays, and the chosen one is moved to when it is back.
        assert_eq!(check(false, Some(false), a.as_ref(), Some(a.clone())), Check::Keep);
        assert_eq!(check(false, Some(true), a.as_ref(), Some(a.clone())), Check::Reopen);
    }

    #[test]
    fn pausing_fades_out_then_holds_the_rest() {
        let (mut p, mut st, sh) = link(1000);
        p.push_entire_slice(&[0.5; 400]).unwrap();
        sh.playing.store(true, Ordering::Release);
        let mut out = vec![0f32; 100];
        fill(&mut st, &sh, &mut out, 2);
        sh.playing.store(false, Ordering::Release);
        fill(&mut st, &sh, &mut out, 2);
        // 10 frames of fade, then silence; the rest stays in the ring for resume.
        assert!(out[0] > 0.4 && out[16] < 0.1 && out[30] == 0.0);
        let popped = sh.popped.load(Ordering::Acquire);
        assert_eq!(popped, 100 + 20);
        fill(&mut st, &sh, &mut out, 2);
        assert_eq!(sh.popped.load(Ordering::Acquire), popped);
    }
}
