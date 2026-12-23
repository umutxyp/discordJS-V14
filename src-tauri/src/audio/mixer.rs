//! The mixer: two decks (A/B, for crossfades), the gains, EQ, sound effect
//! and limiter of the web engine's graph, and the clock the interface shows. It renders
//! ahead into the output ring on its own thread; the output callback only
//! plays what is there.
//!
//!   deck A ─ gain ─┐
//!                  ├─ mix ─ EQ preamp ─ 10-band EQ ─ effect ─ limiter ─ ring ─ (callback: volume) ─ device
//!   deck B ─ gain ─┘
//!
//! Each deck's gain carries the crossfade and the loudness correction, as in
//! engine.ts. The analysis capture listens at "mix", before the EQ.

use std::sync::atomic::Ordering;
use std::sync::mpsc::SyncSender;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;

use super::deck::Deck;
use super::dsp::{db, fade_curve, Equalizer, Limiter, Param};
use super::fx::{self, Effects};
use super::output::{DeviceMsg, OutShared, OutputLink, HUSH_FADE_SEC, PAUSE_FADE_SEC, RING_FILL_SEC};
use super::source::{Avail, Progress};

/// Frames rendered at a time.
pub const BLOCK: usize = 512;
/// State reports while playing (8 a second),
const EMIT_EVERY: Duration = Duration::from_millis(125);
/// while Now Playing shows the cover's beat (25 a second; super::METER_WANTED),
const METER_EVERY: Duration = Duration::from_millis(40);
/// and while the main window cannot be seen (once a second; super::MAIN_HIDDEN),
const HIDDEN_EVERY: Duration = Duration::from_secs(1);
/// except this close to the song's end (the longest crossfade is 12 s), where
/// the page times the crossfade and the next song.
const NEAR_END_SEC: f64 = 20.0;
/// The low end's corner (Hz) for the cover's beat: the kick and the bass.
const BASS_HZ: f32 = 150.0;
/// A song that runs dry this long is reported as waiting (a seek refilling is not).
const WAITING_AFTER: Duration = Duration::from_millis(200);
/// Paused (or nothing loaded) this long: the output stream rests.
const IDLE_AFTER: Duration = Duration::from_secs(30);
/// No output device this long while playing: an error (the web view takes over).
const OUTPUT_LOST_AFTER: Duration = Duration::from_secs(6);
/// The output callback has not run for this long while playing: the stream is rebuilt.
const CALLBACK_STALL: Duration = Duration::from_secs(2);
/// The mixer thread's pace (see `Mixer::wait_hint`): playing,
const STEADY_PUMP: Duration = Duration::from_millis(20);
/// at a start, a dry spell or a song's end,
const BUSY_PUMP: Duration = Duration::from_millis(4);
/// and paused or with nothing loaded.
const IDLE_PUMP: Duration = Duration::from_millis(250);

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct StateEvent {
    /// The load this is about (see NativeEngine): stale reports are ignored.
    pub token: u64,
    pub position: f64,
    pub duration: f64,
    pub paused: bool,
    pub waiting: bool,
    pub fading: bool,
    pub has_source: bool,
    pub ended: bool,
    /// Peak of the mix just rendered (both decks, before EQ and volume); -1 when unknown.
    pub level: f64,
    /// The low end's strongest moment since the last report (0–1, before EQ and
    /// volume), for the cover's beat in Now Playing; -1 when unknown.
    pub bass: f64,
    pub buffered_ahead: f64,
    /// Where the song ends once its silent end is cut off (smart.rs), when it
    /// has one: the player starts the crossfade from here.
    pub effective_end: Option<f64>,
    pub error: Option<String>,
    /// What happened since the last report: playing, pause, waiting, loaded, ended, error.
    pub edges: Vec<&'static str>,
    pub underruns: u64,
    pub device: Option<String>,
}

pub trait EventSink: Send + Sync {
    fn state(&self, s: &StateEvent);
    fn capture_ready(&self, id: &str, rate: f64, frames: usize);
}

pub struct LoadInfo {
    pub token: u64,
    pub video_id: String,
    pub gain_db: f64,
    pub fade_sec: f64,
    pub start_at: f64,
    pub autoplay: bool,
    /// The song's real length from YouTube (durationSec).
    pub length: Option<f64>,
    pub progress: Option<Arc<dyn Progress>>,
    /// The file's size (for bufferedAhead).
    pub total_bytes: u64,
    /// The output rate the deck was started with.
    pub deck_rate: u32,
}

#[derive(Debug, Clone)]
pub struct Loaded {
    pub duration: f64,
    pub paused: bool,
}

#[derive(Debug, Clone, Default)]
pub struct Snapshot {
    pub token: u64,
    pub video_id: Option<String>,
    pub position: f64,
    pub length: Option<f64>,
    pub rate: u32,
}

pub struct CaptureResult {
    pub id: String,
    pub samples: Vec<f32>,
}

pub enum Cmd {
    Load(Deck, LoadInfo, Option<tokio::sync::oneshot::Sender<Loaded>>),
    /// The same song from a fresh reader (revive), if `token` is still the one playing.
    Replace { deck: Deck, token: u64, at: f64, rate: u32 },
    Query(tokio::sync::oneshot::Sender<Snapshot>),
    Play,
    Pause,
    Hush,
    Stop,
    Seek(f64),
    /// Perceived volume 0..1 (squared, as engine.ts).
    Volume(f64),
    TrackGain(f64),
    Eq(bool, Vec<f64>),
    /// The sound effect and its amount (0..100).
    Fx(fx::Mode, f64),
    Capture(String, f64),
    CaptureStop,
    Output(OutputLink),
    OutputLost(String),
    Shutdown,
}

struct Link {
    producer: rtrb::Producer<f32>,
    shared: Arc<OutShared>,
    rate: u32,
    device: String,
    /// Samples pushed into the ring so far.
    pushed: u64,
    last_callbacks: u64,
    callbacks_moved: Instant,
    underruns_logged: u64,
    underrun_frames_logged: u64,
}

impl Link {
    fn played(&self) -> u64 {
        self.shared.popped.load(Ordering::Acquire).max(self.shared.discard_until.load(Ordering::Acquire))
    }

    /// Samples waiting in the ring to be played.
    fn in_ring(&self) -> u64 {
        self.pushed.saturating_sub(self.played())
    }

    fn flush(&mut self) {
        self.shared.discard_until.store(self.pushed, Ordering::Release);
    }

    fn fill_target(&self) -> u64 {
        let base = (self.rate as f64 * RING_FILL_SEC) as u64;
        let device = 3 * self.shared.max_request.load(Ordering::Relaxed) as u64;
        let cap = (self.producer.buffer().capacity() / 2) as u64;
        base.max(device).min(cap.saturating_sub(BLOCK as u64 * 2)) * 2
    }
}

struct Slot {
    deck: Deck,
    gain: Param,
    video_id: String,
    length: Option<f64>,
    declared: Option<f64>,
    progress: Option<Arc<dyn Progress>>,
    total_bytes: u64,
    /// The song's time of the next frame to mix.
    pos: f64,
    /// Where it started or was last sought to: the clock never shows less.
    origin: f64,
    /// The last frame went into the ring when this many samples had been pushed.
    drained: Option<u64>,
    ended: bool,
    started: bool,
    failed: bool,
}

impl Slot {
    /// The song's length: the file's, unless it clearly claims more than the
    /// real one (macOS's twice-the-length AAC files; engine.ts `overlong`).
    fn duration(&self) -> f64 {
        match (self.length, self.declared) {
            (Some(l), Some(d)) if d > l * 1.02 + 0.5 => l,
            (_, Some(d)) => d,
            (Some(l), None) => l,
            (None, None) => 0.0,
        }
    }
}

/// Where a deck must stop (see Slot::duration): at the real length when the
/// file's own is unknown or overlong, else at the file's end.
pub fn end_limit(declared: Option<f64>, length: Option<f64>) -> Option<f64> {
    match (length, declared) {
        (Some(l), Some(d)) if d > l * 1.02 + 0.5 => Some(l),
        (Some(l), None) => Some(l),
        _ => None,
    }
}

struct Capture {
    id: String,
    ratio: usize,
    rate: f64,
    buf: Vec<f32>,
    pos: usize,
    acc: f32,
    n: usize,
}

fn retire(slot: Slot) {
    // A deck's thread is stopped and waited for: not on the mixer's time.
    let _ = std::thread::Builder::new().name("audio-retire".into()).spawn(move || drop(slot));
}

pub struct Mixer {
    events: Arc<dyn EventSink>,
    device: Option<SyncSender<DeviceMsg>>,
    link: Option<Link>,
    rate: u32,
    slots: [Option<Slot>; 2],
    active: usize,
    eq: Equalizer,
    fx: Effects,
    limiter: Limiter,
    volume: f64,
    track_gain: f32,
    paused: bool,
    fade_until: Option<u64>,
    /// Frames rendered (the gains' clock).
    frame: u64,
    mix: Vec<f32>,
    deck_buf: Vec<f32>,
    capture: Option<Capture>,
    capture_out: Arc<Mutex<Option<CaptureResult>>>,
    level: f32,
    /// The low-pass filter's state for `bass`, and the strongest block since the last report.
    bass_lp: f32,
    bass_max: f32,
    floor: f64,
    starving: bool,
    starving_since: Option<Instant>,
    waiting: bool,
    pending_playing: bool,
    edges: Vec<&'static str>,
    dirty: bool,
    last_emit: Instant,
    error: Option<String>,
    token: u64,
    idle_since: Option<Instant>,
    active_sent: Option<bool>,
    lost_since: Option<Instant>,
    lost_reported: bool,
    last_underrun_check: Instant,
    last_restart_ask: Option<Instant>,
}

impl Mixer {
    pub fn new(events: Arc<dyn EventSink>, device: Option<SyncSender<DeviceMsg>>, capture_out: Arc<Mutex<Option<CaptureResult>>>) -> Self {
        let rate = 48000;
        Self {
            events,
            device,
            link: None,
            rate,
            slots: [None, None],
            active: 0,
            eq: Equalizer::new(rate),
            fx: Effects::new(rate),
            limiter: Limiter::new(rate),
            volume: 1.0,
            track_gain: 1.0,
            paused: true,
            fade_until: None,
            frame: 0,
            mix: vec![0.0; BLOCK * 2],
            deck_buf: vec![0.0; BLOCK * 2],
            capture: None,
            capture_out,
            level: -1.0,
            bass_lp: 0.0,
            bass_max: 0.0,
            floor: 0.0,
            starving: false,
            starving_since: None,
            waiting: false,
            pending_playing: false,
            edges: Vec::new(),
            dirty: false,
            last_emit: Instant::now(),
            error: None,
            token: 0,
            idle_since: Some(Instant::now()),
            active_sent: None,
            lost_since: None,
            lost_reported: false,
            last_underrun_check: Instant::now(),
            last_restart_ask: None,
        }
    }

    /// How long the thread may sleep before the next pump. A command wakes it
    /// at once whatever this says, so this only paces what happens by itself:
    /// the ring running down while playing (it holds RING_FILL_SEC, 300 ms or
    /// more, so a pump every 20 ms keeps it full with room to spare), and the
    /// moments that want a closer look (sound starting, a dry spell, a song's
    /// last samples going out, so the next one follows without a gap). Paused,
    /// or with nothing loaded, nothing moves but the idle timer: four looks a
    /// second, so an idle Beatra lets the processor rest.
    pub fn wait_hint(&self) -> Duration {
        let Some(slot) = self.active_slot().filter(|_| self.link.is_some() && !self.paused) else {
            return IDLE_PUMP;
        };
        if self.pending_playing || self.starving || self.waiting || slot.drained.is_some() {
            BUSY_PUMP
        } else {
            STEADY_PUMP
        }
    }

    fn active_slot(&self) -> Option<&Slot> {
        self.slots[self.active].as_ref()
    }

    fn set_playing_flag(&self, playing: bool, fade_sec: f64) {
        if let Some(link) = &self.link {
            link.shared.fade_frames.store(((self.rate as f64 * fade_sec) as u32).max(1), Ordering::Relaxed);
            link.shared.playing.store(playing, Ordering::Release);
        }
    }

    fn want_output(&mut self, on: bool) {
        if self.active_sent == Some(on) {
            return;
        }
        if let Some(tx) = &self.device {
            if tx.try_send(DeviceMsg::SetActive(on)).is_ok() {
                self.active_sent = Some(on);
            }
        } else {
            self.active_sent = Some(on);
        }
    }

    fn flush(&mut self) {
        if let Some(link) = self.link.as_mut() {
            link.flush();
        }
        self.limiter.reset();
        self.eq.reset_state();
        self.fx.reset_state();
        self.starving = false;
        self.starving_since = None;
    }

    /// Ends a crossfade at once: the song fading out goes, the new one stays at its level.
    fn cancel_fade(&mut self) {
        if self.fade_until.take().is_some() {
            if let Some(old) = self.slots[1 - self.active].take() {
                retire(old);
            }
            let tg = self.track_gain;
            if let Some(slot) = self.slots[self.active].as_mut() {
                slot.gain.set(tg);
            }
            self.dirty = true;
        }
    }

    /// Handles one command; false when the thread is to end.
    pub fn handle(&mut self, cmd: Cmd) -> bool {
        match cmd {
            Cmd::Load(deck, info, reply) => {
                let loaded = self.load(deck, info);
                if let Some(reply) = reply {
                    let _ = reply.send(loaded);
                }
            }
            Cmd::Replace { deck, token, at, rate } => self.replace(deck, token, at, rate),
            Cmd::Query(reply) => {
                let snap = Snapshot {
                    token: self.token,
                    video_id: self.active_slot().map(|s| s.video_id.clone()),
                    position: self.position(),
                    length: self.active_slot().and_then(|s| s.length),
                    rate: self.rate,
                };
                let _ = reply.send(snap);
            }
            Cmd::Play => self.play(),
            Cmd::Pause => self.pause(true),
            Cmd::Hush => self.hush(),
            Cmd::Stop => self.stop(),
            Cmd::Seek(sec) => self.seek(sec),
            Cmd::Volume(v) => {
                self.volume = v.clamp(0.0, 1.0);
                if let Some(link) = &self.link {
                    link.shared.set_volume((self.volume * self.volume) as f32);
                }
            }
            Cmd::TrackGain(g) => {
                self.track_gain = db(g) as f32;
                if self.fade_until.is_none() {
                    let (tg, rate) = (self.track_gain, self.rate);
                    if let Some(slot) = self.slots[self.active].as_mut() {
                        slot.gain.target(tg, 0.15, rate);
                    }
                }
            }
            Cmd::Eq(enabled, bands) => self.eq.set(enabled, &bands, self.rate),
            Cmd::Fx(mode, amount) => self.fx.set(mode, amount, self.rate),
            Cmd::Capture(id, seconds) => {
                let ratio = ((self.rate as f64 / 11025.0).round() as usize).max(1);
                let rate = self.rate as f64 / ratio as f64;
                let len = (rate * seconds).floor() as usize;
                self.capture = Some(Capture { id, ratio, rate, buf: vec![0.0; len.max(1)], pos: 0, acc: 0.0, n: 0 });
            }
            Cmd::CaptureStop => self.capture = None,
            Cmd::Output(link) => self.set_output(link),
            Cmd::OutputLost(why) => {
                log::warn!("audio: output lost: {why}");
                self.lost_since.get_or_insert_with(Instant::now);
            }
            Cmd::Shutdown => {
                for slot in self.slots.iter_mut() {
                    if let Some(s) = slot.take() {
                        drop(s);
                    }
                }
                return false;
            }
        }
        true
    }

    fn load(&mut self, deck: Deck, info: LoadInfo) -> Loaded {
        let fading = info.fade_sec > 0.0
            && info.autoplay
            && !self.paused
            && self.active_slot().is_some_and(|s| s.started && !s.ended && !s.failed && s.pos > 0.0);
        self.cancel_fade();
        self.track_gain = db(info.gain_db) as f32;
        let gain = self.track_gain;
        if deck_rate_differs(info.deck_rate, self.rate) {
            deck.seek(info.start_at, self.rate);
        }
        let declared = deck.declared;
        let mut slot = Slot {
            deck,
            gain: Param::new(gain),
            video_id: info.video_id,
            length: info.length,
            declared,
            progress: info.progress,
            total_bytes: info.total_bytes,
            pos: info.start_at,
            origin: info.start_at,
            drained: None,
            ended: false,
            started: false,
            failed: false,
        };
        let next = if fading { 1 - self.active } else { self.active };
        if fading {
            let len = (info.fade_sec * self.rate as f64) as u64;
            slot.gain.curve(fade_curve(true, 0.0, gain, 64), self.frame, len);
            if let Some(old) = self.slots[self.active].as_mut() {
                let from = old.gain.value();
                old.gain.curve(fade_curve(false, from, 0.0, 64), self.frame, len);
            }
            self.fade_until = Some(self.frame + len + self.rate as u64 / 10);
        } else {
            for s in self.slots.iter_mut() {
                if let Some(old) = s.take() {
                    retire(old);
                }
            }
            self.flush();
        }
        self.slots[next] = Some(slot);
        self.active = next;
        self.token = info.token;
        self.floor = info.start_at;
        self.error = None;
        self.waiting = false;
        self.edges.push("loaded");
        self.dirty = true;
        if info.autoplay {
            self.play();
        } else {
            self.paused = true;
            self.set_playing_flag(false, PAUSE_FADE_SEC);
        }
        let duration = self.active_slot().map(Slot::duration).unwrap_or(0.0);
        Loaded { duration, paused: self.paused }
    }

    fn replace(&mut self, deck: Deck, token: u64, at: f64, rate: u32) {
        if token != self.token {
            retire_deck(deck);
            return;
        }
        if deck_rate_differs(rate, self.rate) {
            deck.seek(at, self.rate);
        }
        let Some(slot) = self.slots[self.active].as_mut() else {
            retire_deck(deck);
            return;
        };
        let old = std::mem::replace(&mut slot.deck, deck);
        slot.pos = at;
        slot.origin = at;
        slot.drained = None;
        slot.ended = false;
        slot.failed = false;
        retire_deck(old);
        self.floor = at;
        self.error = None;
        self.flush();
        self.dirty = true;
    }

    fn play(&mut self) {
        let Some(slot) = self.slots[self.active].as_mut() else { return };
        if slot.failed {
            return;
        }
        // Play after the end: from the start.
        let restart = slot.ended;
        if restart {
            slot.ended = false;
        }
        if restart {
            self.seek(0.0);
        }
        self.paused = false;
        self.pending_playing = true;
        self.set_playing_flag(true, PAUSE_FADE_SEC);
        self.idle_since = None;
        self.want_output(true);
        self.dirty = true;
    }

    fn pause(&mut self, report: bool) {
        self.cancel_fade();
        let was_playing = !self.paused;
        self.paused = true;
        self.pending_playing = false;
        self.set_playing_flag(false, PAUSE_FADE_SEC);
        if was_playing && report && self.active_slot().is_some() {
            self.edges.push("pause");
        }
        self.dirty = true;
    }

    /// Another song was asked for: quiet at once, without a "pause" (engine.ts `hush`).
    fn hush(&mut self) {
        self.cancel_fade();
        if self.paused || self.active_slot().is_none() {
            return;
        }
        self.paused = true;
        self.pending_playing = false;
        self.set_playing_flag(false, HUSH_FADE_SEC);
        self.dirty = true;
    }

    fn stop(&mut self) {
        self.pause(true);
        for s in self.slots.iter_mut() {
            if let Some(old) = s.take() {
                retire(old);
            }
        }
        self.flush();
        self.capture = None;
        self.waiting = false;
        self.error = None;
        self.dirty = true;
    }

    fn seek(&mut self, sec: f64) {
        let rate = self.rate;
        let Some(slot) = self.slots[self.active].as_mut() else { return };
        let d = slot.duration();
        let to = if d > 0.0 { sec.min(d - 0.25) } else { sec }.max(0.0);
        if slot.ended {
            if to < d - 0.25 {
                slot.ended = false;
            } else {
                return;
            }
        }
        slot.deck.seek(to, rate);
        slot.pos = to;
        slot.origin = to;
        slot.drained = None;
        self.floor = to;
        self.flush();
        self.dirty = true;
    }

    fn set_output(&mut self, link: OutputLink) {
        // Where each song is for the listener, before the old ring goes.
        let audible: Vec<Option<f64>> = (0..2).map(|i| self.slots[i].as_ref().map(|s| self.audible(s))).collect();
        self.cancel_fade();
        let rate_changed = link.rate != self.rate;
        self.rate = link.rate;
        if rate_changed {
            self.eq = self.eq.with_rate(self.rate);
            self.fx = self.fx.with_rate(self.rate);
            self.limiter = Limiter::new(self.rate);
        }
        link.shared.set_volume((self.volume * self.volume) as f32);
        self.link = Some(Link {
            producer: link.producer,
            shared: link.shared,
            rate: link.rate,
            device: link.device,
            pushed: 0,
            last_callbacks: 0,
            callbacks_moved: Instant::now(),
            underruns_logged: 0,
            underrun_frames_logged: 0,
        });
        let rate = self.rate;
        let tg = self.track_gain;
        for (i, slot) in self.slots.iter_mut().enumerate() {
            let Some(slot) = slot.as_mut() else { continue };
            if slot.ended || slot.failed {
                continue;
            }
            let at = audible[i].unwrap_or(slot.pos);
            slot.deck.seek(at, rate);
            slot.pos = at;
            slot.origin = at;
            slot.drained = None;
            slot.gain.set(tg);
        }
        self.lost_since = None;
        self.lost_reported = false;
        let playing = !self.paused && self.active_slot().is_some();
        self.set_playing_flag(playing, PAUSE_FADE_SEC);
        self.dirty = true;
    }

    /// The song's time the listener hears now (what is still in the ring is ahead).
    fn audible(&self, slot: &Slot) -> f64 {
        if slot.ended {
            return slot.pos;
        }
        // In the ring, and in the limiter's look-ahead.
        let latency = self
            .link
            .as_ref()
            .map(|l| (l.in_ring() as f64 / 2.0 + self.limiter.latency() as f64) / l.rate.max(1) as f64)
            .unwrap_or(0.0);
        (slot.pos - latency).max(slot.origin)
    }

    pub fn position(&self) -> f64 {
        match self.active_slot() {
            Some(slot) => self.audible(slot).max(self.floor),
            None => 0.0,
        }
    }

    fn fail_active(&mut self, detail: String) {
        if let Some(slot) = self.slots[self.active].as_mut() {
            if slot.failed {
                return;
            }
            slot.failed = true;
        }
        log::warn!("audio: playback error: {detail}");
        self.error = Some(detail);
        self.edges.push("error");
        self.dirty = true;
    }

    /// Renders one block into the ring; false when there was nothing to render.
    fn render_block(&mut self) -> bool {
        let Some(link) = self.link.as_ref() else { return false };
        let pushed = link.pushed;
        let a = self.active;
        let Some(slot) = self.slots[a].as_mut() else { return false };
        if slot.ended || slot.failed || slot.drained.is_some() {
            return false;
        }
        let pulled = slot.deck.pull(&mut self.deck_buf[..BLOCK * 2]);
        if pulled.frames == 0 {
            if let Some(e) = pulled.error {
                self.fail_active(format!("{}: {e}", e.code()));
                return false;
            }
            if !pulled.ended && self.slots[1 - a].is_some() {
                // A crossfade whose new song has nothing yet: the old one fades on alone.
                return self.render_fading_only();
            }
            if pulled.ended {
                self.push_tail();
                let pushed = self.link.as_ref().map(|l| l.pushed).unwrap_or(pushed);
                if let Some(slot) = self.slots[a].as_mut() {
                    slot.drained = Some(pushed);
                }
            } else {
                self.starving = true;
            }
            return false;
        }
        let m = pulled.frames;
        let f0 = self.frame;
        for i in 0..m {
            let g = slot.gain.next(f0 + i as u64);
            self.mix[i * 2] = self.deck_buf[i * 2] * g;
            self.mix[i * 2 + 1] = self.deck_buf[i * 2 + 1] * g;
        }
        if let Some(p) = pulled.pos {
            slot.pos = p;
        }
        slot.started = true;
        let ends_here = pulled.ended;
        // The song fading out (a crossfade), under the new one.
        if let Some(other) = self.slots[1 - a].as_mut() {
            let p2 = other.deck.pull(&mut self.deck_buf[..m * 2]);
            for i in 0..m {
                let g = other.gain.next(f0 + i as u64);
                if i < p2.frames {
                    self.mix[i * 2] += self.deck_buf[i * 2] * g;
                    self.mix[i * 2 + 1] += self.deck_buf[i * 2 + 1] * g;
                }
            }
            if let Some(p) = p2.pos {
                other.pos = p;
            }
        }
        self.frame += m as u64;
        self.starving = false;
        self.starving_since = None;

        let block = &mut self.mix[..m * 2];
        if let Some(cap) = self.capture.as_mut() {
            if feed_capture(cap, block) {
                if let Some(done) = self.capture.take() {
                    let frames = done.buf.len();
                    let (id, rate) = (done.id.clone(), done.rate);
                    if let Ok(mut out) = self.capture_out.lock() {
                        *out = Some(CaptureResult { id: done.id, samples: done.buf });
                    }
                    self.events.capture_ready(&id, rate, frames);
                }
            }
        }
        self.level = block.iter().fold(0f32, |m, v| m.max(v.abs()));
        self.bass_max = self.bass_max.max(low_end(block, &mut self.bass_lp, self.rate));
        self.eq.process(block);
        self.fx.process(block);
        let vol = (self.volume * self.volume) as f32;
        self.limiter.process(block, vol);
        let Some(link) = self.link.as_mut() else { return false };
        if link.producer.push_entire_slice(block).is_err() {
            // Cannot happen (room was checked); the block is dropped rather than blocking.
            log::warn!("audio: the output ring was full");
        } else {
            link.pushed += block.len() as u64;
        }
        if ends_here {
            self.push_tail();
            let pushed = self.link.as_ref().map(|l| l.pushed).unwrap_or(0);
            if let Some(slot) = self.slots[a].as_mut() {
                slot.drained = Some(pushed);
            }
        }
        if self.fade_until.is_some_and(|until| self.frame >= until) {
            self.fade_until = None;
            if let Some(old) = self.slots[1 - a].take() {
                retire(old);
            }
            self.dirty = true;
        }
        true
    }

    /// One block of the song fading out only (the new one is not ready yet);
    /// the new one's gain moves on as if it played.
    fn render_fading_only(&mut self) -> bool {
        let a = self.active;
        let f0 = self.frame;
        let Some(other) = self.slots[1 - a].as_mut() else { return false };
        let p = other.deck.pull(&mut self.deck_buf[..BLOCK * 2]);
        if p.frames == 0 {
            self.starving = true;
            return false;
        }
        let m = p.frames;
        for i in 0..m {
            let g = other.gain.next(f0 + i as u64);
            self.mix[i * 2] = self.deck_buf[i * 2] * g;
            self.mix[i * 2 + 1] = self.deck_buf[i * 2 + 1] * g;
        }
        if let Some(pos) = p.pos {
            other.pos = pos;
        }
        if let Some(slot) = self.slots[a].as_mut() {
            for i in 0..m {
                slot.gain.next(f0 + i as u64);
            }
        }
        self.frame += m as u64;
        self.starving = false;
        let block = &mut self.mix[..m * 2];
        self.level = block.iter().fold(0f32, |acc, v| acc.max(v.abs()));
        self.bass_max = self.bass_max.max(low_end(block, &mut self.bass_lp, self.rate));
        self.eq.process(block);
        self.fx.process(block);
        let vol = (self.volume * self.volume) as f32;
        self.limiter.process(block, vol);
        if let Some(link) = self.link.as_mut() {
            if link.producer.push_entire_slice(block).is_ok() {
                link.pushed += block.len() as u64;
            }
        }
        if self.fade_until.is_some_and(|until| self.frame >= until) {
            self.fade_until = None;
            if let Some(old) = self.slots[1 - a].take() {
                retire(old);
            }
            self.dirty = true;
        }
        true
    }

    /// The end of a song: what the EQ, the effect and the limiter still hold comes out
    /// (the limiter's look-ahead keeps the last few milliseconds).
    fn push_tail(&mut self) {
        let frames = self.limiter.latency().min(BLOCK);
        let block = &mut self.mix[..frames * 2];
        block.iter_mut().for_each(|v| *v = 0.0);
        self.eq.process(block);
        self.fx.process(block);
        let vol = (self.volume * self.volume) as f32;
        self.limiter.process(block, vol);
        if let Some(link) = self.link.as_mut() {
            if link.producer.slots() >= block.len() && link.producer.push_entire_slice(block).is_ok() {
                link.pushed += block.len() as u64;
            }
        }
    }

    /// Renders what the ring has room for, follows the song's end, waiting and
    /// the device, and reports. Called often by the thread (or by tests).
    pub fn pump(&mut self) {
        loop {
            let Some(link) = self.link.as_ref() else { break };
            if link.in_ring() >= link.fill_target() || link.producer.slots() < BLOCK * 2 {
                break;
            }
            if !self.render_block() {
                break;
            }
        }
        self.follow();
        self.emit(false);
    }

    fn follow(&mut self) {
        let now = Instant::now();
        let has_active = self.active_slot().is_some();
        let (in_ring, played, rate) = match &self.link {
            Some(l) => (l.in_ring(), l.played(), l.rate),
            None => (0, 0, self.rate),
        };
        // The end: the song's last sample has been played.
        let mut ended_now = false;
        if let Some(slot) = self.slots[self.active].as_mut() {
            if let (Some(mark), true) = (slot.drained, self.link.is_some()) {
                if !slot.ended && played >= mark {
                    slot.ended = true;
                    slot.pos = slot.pos.max(slot.origin);
                    ended_now = true;
                }
            }
        }
        if ended_now {
            self.paused = true;
            self.pending_playing = false;
            self.set_playing_flag(false, PAUSE_FADE_SEC);
            self.edges.push("ended");
            self.level = 0.0;
            self.dirty = true;
        }
        // Underruns count only while it should be playing from a full ring.
        let feeding = !self.paused && has_active && !self.starving && self.active_slot().is_some_and(|s| s.drained.is_none() && !s.failed);
        if let Some(link) = &self.link {
            link.shared.expect.store(feeding, Ordering::Release);
        }
        // Playing again after a play or a dry spell.
        if self.pending_playing && in_ring > 0 {
            self.pending_playing = false;
            self.edges.push("playing");
            self.dirty = true;
        }
        let ring_low = in_ring < (rate as u64 / 20) * 2;
        if !self.paused && has_active && self.starving && ring_low {
            let since = *self.starving_since.get_or_insert(now);
            if !self.waiting && now.duration_since(since) >= WAITING_AFTER {
                self.waiting = true;
                self.edges.push("waiting");
                self.dirty = true;
            }
        } else if self.waiting && (!self.starving || self.paused) {
            self.waiting = false;
            if !self.paused {
                self.edges.push("playing");
            }
            self.dirty = true;
        }
        // The stream rests when nothing has played for a while.
        if self.paused || !has_active {
            let since = *self.idle_since.get_or_insert(now);
            if now.duration_since(since) >= IDLE_AFTER {
                self.want_output(false);
            }
        } else {
            self.idle_since = None;
            self.want_output(true);
        }
        // Output gone for good while playing: an error, so the web view can take over.
        if let Some(since) = self.lost_since {
            if !self.paused && has_active && !self.lost_reported && now.duration_since(since) >= OUTPUT_LOST_AFTER {
                self.lost_reported = true;
                self.error = Some("output: no audio output device".into());
                self.edges.push("error");
                self.dirty = true;
            }
        }
        // A stream whose callback stopped running while it should play is rebuilt.
        let mut restart = false;
        if let Some(link) = self.link.as_mut() {
            let calls = link.shared.callbacks.load(Ordering::Relaxed);
            if calls != link.last_callbacks || self.paused || self.active_sent != Some(true) {
                link.last_callbacks = calls;
                link.callbacks_moved = now;
            } else if now.duration_since(link.callbacks_moved) >= CALLBACK_STALL {
                link.callbacks_moved = now;
                restart = true;
            }
            if link.shared.panicked.swap(false, Ordering::AcqRel) {
                log::error!("audio: the output callback failed; it outputs silence for that buffer");
            }
        }
        if restart && self.last_restart_ask.is_none_or(|t| now.duration_since(t) > Duration::from_secs(5)) {
            self.last_restart_ask = Some(now);
            log::warn!("audio: the output stopped calling back while playing: rebuilding it");
            if let Some(tx) = &self.device {
                let _ = tx.try_send(DeviceMsg::StreamError("callback stalled".into(), false));
            }
        }
        // Underruns: a summary every few seconds, not one line per buffer.
        if now.duration_since(self.last_underrun_check) >= Duration::from_secs(5) {
            self.last_underrun_check = now;
            if let Some(link) = self.link.as_mut() {
                let n = link.shared.underruns.load(Ordering::Relaxed);
                let frames = link.shared.underrun_frames.load(Ordering::Relaxed);
                if n > link.underruns_logged {
                    log::warn!(
                        "audio: the output ran dry {} times ({} ms of silence) in the last 5 s on \"{}\"",
                        n - link.underruns_logged,
                        (frames - link.underrun_frames_logged) * 1000 / link.rate.max(1) as u64,
                        link.device
                    );
                    link.underruns_logged = n;
                    link.underrun_frames_logged = frames;
                }
            }
        }
    }

    /// Seconds of the song on disk ahead of the playhead (as the web engine's buffered ranges).
    fn buffered_ahead(&self, position: f64) -> f64 {
        let Some(slot) = self.active_slot() else { return 0.0 };
        let d = slot.duration();
        let frac = match slot.progress.as_ref().map(|p| p.avail()) {
            None | Some(Avail::Complete) => Some(1.0),
            Some(Avail::Partial(n)) | Some(Avail::Failed(n)) if slot.total_bytes > 0 => Some((n as f64 / slot.total_bytes as f64).min(1.0)),
            _ => None,
        };
        match frac {
            Some(f) if d > 0.0 => (f * d - position).max(0.0),
            _ => slot.deck.ahead(),
        }
    }

    pub fn snapshot_event(&mut self) -> StateEvent {
        let position = self.position();
        if position > self.floor {
            self.floor = position;
        }
        let slot = self.active_slot();
        StateEvent {
            token: self.token,
            position,
            duration: slot.map(Slot::duration).unwrap_or(0.0),
            paused: self.paused,
            waiting: self.waiting,
            fading: self.fade_until.is_some(),
            has_source: slot.is_some(),
            ended: slot.is_some_and(|s| s.ended),
            level: if self.level < 0.0 { -1.0 } else { self.level as f64 },
            bass: if self.level < 0.0 { -1.0 } else { self.bass_max as f64 },
            buffered_ahead: self.buffered_ahead(position),
            effective_end: slot.and_then(|s| s.deck.effective_end()),
            error: self.error.clone(),
            edges: std::mem::take(&mut self.edges),
            underruns: self.link.as_ref().map(|l| l.shared.underruns.load(Ordering::Relaxed)).unwrap_or(0),
            device: self.link.as_ref().map(|l| l.device.clone()),
        }
    }

    fn emit(&mut self, force: bool) {
        let now = Instant::now();
        let periodic = !self.paused && self.active_slot().is_some() && now.duration_since(self.last_emit) >= self.emit_every();
        if !(force || self.dirty || !self.edges.is_empty() || periodic) {
            return;
        }
        self.dirty = false;
        self.last_emit = now;
        let event = self.snapshot_event();
        self.bass_max = 0.0;
        self.events.state(&event);
    }

    /// How often the state goes out while playing: quicker for the cover's
    /// beat, once a second while nobody sees the window (but at the usual
    /// pace near the song's end, and the edges always at once).
    fn emit_every(&self) -> Duration {
        if super::MAIN_HIDDEN.load(Ordering::Relaxed) {
            return if self.near_end() { EMIT_EVERY } else { HIDDEN_EVERY };
        }
        if super::METER_WANTED.load(Ordering::Relaxed) {
            METER_EVERY
        } else {
            EMIT_EVERY
        }
    }

    /// The playhead is within NEAR_END_SEC of where the song ends (or its length is unknown).
    fn near_end(&self) -> bool {
        let Some(slot) = self.active_slot() else { return true };
        let end = slot.deck.effective_end().unwrap_or_else(|| slot.duration());
        end <= 0.0 || end - self.position() < NEAR_END_SEC
    }

    /// Reports a failure of the mixer itself (its thread ends after this).
    pub fn report_failure(events: &dyn EventSink, token: u64, detail: &str) {
        events.state(&StateEvent {
            token,
            paused: true,
            level: -1.0,
            error: Some(format!("output: {detail}")),
            edges: vec!["error"],
            ..Default::default()
        });
    }

    pub fn token(&self) -> u64 {
        self.token
    }

    /// Samples in the ring, and whether the song on the active deck has no more to give.
    #[cfg(test)]
    pub fn test_ring(&self) -> (u64, bool) {
        let in_ring = self.link.as_ref().map(|l| l.in_ring()).unwrap_or(0);
        let done = self.active_slot().is_none_or(|s| s.drained.is_some() || s.ended || s.failed);
        (in_ring, done || self.paused && in_ring > 0)
    }
}

fn deck_rate_differs(deck_rate: u32, rate: u32) -> bool {
    deck_rate != rate
}

fn retire_deck(deck: Deck) {
    let _ = std::thread::Builder::new().name("audio-retire".into()).spawn(move || drop(deck));
}

/// Mono at about 11 kHz, skipping digital silence; true when full.
fn feed_capture(cap: &mut Capture, block: &[f32]) -> bool {
    if block.iter().all(|v| *v == 0.0) {
        return false;
    }
    for frame in block.chunks_exact(2) {
        cap.acc += (frame[0] + frame[1]) * 0.5;
        cap.n += 1;
        if cap.n == cap.ratio {
            if let Some(slot) = cap.buf.get_mut(cap.pos) {
                *slot = cap.acc / cap.ratio as f32;
            }
            cap.pos += 1;
            cap.acc = 0.0;
            cap.n = 0;
            if cap.pos >= cap.buf.len() {
                return true;
            }
        }
    }
    false
}

/// The low end of a block (stereo, interleaved): a one-pole low-pass at
/// BASS_HZ on the mono mix, its RMS, scaled to about 0–1. `lp` carries the
/// filter from block to block.
pub(super) fn low_end(block: &[f32], lp: &mut f32, rate: u32) -> f32 {
    let frames = block.len() / 2;
    if frames == 0 || rate == 0 {
        return 0.0;
    }
    let a = 1.0 - (-2.0 * std::f32::consts::PI * BASS_HZ / rate as f32).exp();
    let mut y = *lp;
    let mut sum = 0.0f32;
    for pair in block.chunks_exact(2) {
        y += a * ((pair[0] + pair[1]) * 0.5 - y);
        sum += y * y;
    }
    *lp = if y.is_finite() { y } else { 0.0 };
    ((sum / frames as f32).sqrt() * 3.0).min(1.0)
}

