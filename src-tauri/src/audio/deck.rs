//! One deck: a thread that decodes a song ahead (about two seconds) at the
//! device's rate, so reading and decoding never hold up the mixer. A read
//! that waits for the download only stops this deck.
//!
//! Near the end of a song it decodes the rest at once (up to the last 30 s),
//! to measure the silence the song ends with before the playhead gets there;
//! a song that starts by itself can skip the silence it starts with (smart.rs).

use std::collections::VecDeque;
use std::panic::AssertUnwindSafe;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use super::decode::{PcmSource, Reopen, SourceError};
use super::resample::Resampler;
use super::smart::{LeadTrim, TailScan, MIN_SONG_SEC, TAIL_WINDOW_SEC};

/// Decoded audio kept ahead of the mixer.
const AHEAD_SEC: f64 = 2.0;

struct Chunk {
    /// The song's time of the first frame.
    start: f64,
    data: Vec<f32>,
    /// Samples already taken.
    read: usize,
}

struct Request {
    pos: f64,
    rate: u32,
}

struct Buf {
    chunks: VecDeque<Chunk>,
    frames: usize,
    /// Counts seeks: a chunk decoded for an older one is dropped.
    gen: u64,
    request: Option<Request>,
    rate: u32,
    eof: bool,
    error: Option<SourceError>,
    stop: bool,
    /// Where the song now ends: its silent end is cut off (smart.rs).
    cut: Option<f64>,
}

impl Buf {
    /// The song ends at `cut`: what was decoded past it goes.
    fn cut_at(&mut self, cut: f64) {
        let rate = self.rate.max(1) as f64;
        let mut frames = 0;
        self.chunks.retain_mut(|c| {
            let keep = (((cut - c.start) * rate).round().max(0.0) as usize * 2).max(c.read).min(c.data.len());
            c.data.truncate(keep);
            frames += (c.data.len() - c.read) / 2;
            c.data.len() > c.read
        });
        self.frames = frames;
        self.cut = Some(cut);
    }
}

struct Shared {
    buf: Mutex<Buf>,
    cv: Condvar,
    /// Makes a read waiting for the download give up (a seek, a stop).
    abort: Arc<AtomicBool>,
}

/// What the mixer got from a deck.
#[derive(Debug, Default, Clone)]
pub struct Pulled {
    pub frames: usize,
    /// The song's time after the last frame taken (None: nothing taken).
    pub pos: Option<f64>,
    /// Nothing left, and the song is over.
    pub ended: bool,
    pub error: Option<SourceError>,
}

pub struct Deck {
    shared: Arc<Shared>,
    thread: Option<JoinHandle<()>>,
    /// The length the file declares.
    pub declared: Option<f64>,
    pub describe: String,
}

impl Deck {
    /// Starts decoding `source` from `start_at`, resampled to `rate`, ending
    /// at `limit` seconds if given. `abort` is the flag its reader gives up on.
    /// `trim_lead`: the song starts by itself, from 0, and may skip the
    /// silence it starts with (only on this first start, never after a seek).
    pub fn start(
        source: Box<dyn PcmSource>,
        reopen: Option<Reopen>,
        rate: u32,
        start_at: f64,
        limit: Option<f64>,
        abort: Arc<AtomicBool>,
        trim_lead: bool,
    ) -> Deck {
        let declared = source.duration();
        let describe = source.describe();
        let shared = Arc::new(Shared {
            buf: Mutex::new(Buf {
                chunks: VecDeque::new(),
                frames: 0,
                gen: 1,
                request: Some(Request { pos: start_at.max(0.0), rate }),
                rate,
                eof: false,
                error: None,
                stop: false,
                cut: None,
            }),
            cv: Condvar::new(),
            abort,
        });
        let thread = {
            let shared = shared.clone();
            std::thread::Builder::new()
                .name("audio-deck".into())
                .spawn(move || {
                    let run = std::panic::catch_unwind(AssertUnwindSafe(|| decode_loop(&shared, source, reopen, limit, trim_lead)));
                    if run.is_err() {
                        log::error!("audio: the decoding thread failed (see the panic above)");
                        if let Ok(mut b) = shared.buf.lock() {
                            b.error = Some(SourceError::Decode("decoder failed".into()));
                        }
                    }
                })
                .ok()
        };
        if thread.is_none() {
            log::error!("audio: could not start a decoding thread");
            if let Ok(mut b) = shared.buf.lock() {
                b.error = Some(SourceError::Decode("no thread".into()));
            }
        }
        Deck { shared, thread, declared, describe }
    }

    /// Jumps to `pos` (at output rate `rate`): what was decoded ahead is dropped.
    pub fn seek(&self, pos: f64, rate: u32) {
        if let Ok(mut b) = self.shared.buf.lock() {
            b.gen += 1;
            b.chunks.clear();
            b.frames = 0;
            b.eof = false;
            b.error = None;
            b.cut = None;
            b.rate = rate;
            b.request = Some(Request { pos: pos.max(0.0), rate });
            self.shared.abort.store(true, Ordering::Release);
        }
        self.shared.cv.notify_all();
    }

    /// Takes up to `out.len() / 2` frames of interleaved stereo.
    pub fn pull(&self, out: &mut [f32]) -> Pulled {
        let mut got = Pulled::default();
        let Ok(mut b) = self.shared.buf.lock() else {
            got.error = Some(SourceError::Decode("deck lock".into()));
            return got;
        };
        let rate = b.rate.max(1) as f64;
        let want = out.len() / 2;
        while got.frames < want {
            let Some(chunk) = b.chunks.front_mut() else { break };
            let avail = (chunk.data.len() - chunk.read) / 2;
            let n = avail.min(want - got.frames);
            out[got.frames * 2..(got.frames + n) * 2].copy_from_slice(&chunk.data[chunk.read..chunk.read + n * 2]);
            chunk.read += n * 2;
            got.frames += n;
            got.pos = Some(chunk.start + (chunk.read / 2) as f64 / rate);
            if chunk.read >= chunk.data.len() {
                b.chunks.pop_front();
            }
        }
        b.frames = b.frames.saturating_sub(got.frames);
        if b.chunks.is_empty() {
            got.ended = b.eof && b.request.is_none();
            got.error = b.error.clone();
        }
        let low = (b.frames as f64) < AHEAD_SEC * rate * 0.75;
        drop(b);
        if low && got.frames > 0 {
            self.shared.cv.notify_all();
        }
        got
    }

    /// Seconds decoded ahead.
    pub fn ahead(&self) -> f64 {
        self.shared.buf.lock().map(|b| b.frames as f64 / b.rate.max(1) as f64).unwrap_or(0.0)
    }

    /// Where the song ends once its silent end is cut off, when it has one
    /// (known some 30 s ahead, once the deck has decoded to the end).
    pub fn effective_end(&self) -> Option<f64> {
        self.shared.buf.lock().ok().and_then(|b| b.cut)
    }
}

impl Drop for Deck {
    fn drop(&mut self) {
        if let Ok(mut b) = self.shared.buf.lock() {
            b.stop = true;
        }
        self.shared.abort.store(true, Ordering::Release);
        self.shared.cv.notify_all();
        // A waiting read gives up within a step; a decoder busy with a packet
        // finishes it. The thread is not waited for longer than that.
        if let Some(thread) = self.thread.take() {
            let until = Instant::now() + Duration::from_millis(300);
            while !thread.is_finished() && Instant::now() < until {
                std::thread::sleep(Duration::from_millis(2));
            }
            if thread.is_finished() {
                let _ = thread.join();
            }
        }
    }
}

fn decode_loop(shared: &Shared, mut source: Box<dyn PcmSource>, mut reopen: Option<Reopen>, limit: Option<f64>, trim_lead: bool) {
    // Smart transitions only for songs of a known length, a minute or longer.
    let song_end = limit.or(source.duration()).filter(|e| e.is_finite() && *e >= MIN_SONG_SEC);
    let mut lead: Option<LeadTrim> = None;
    let mut tail: Option<TailScan> = None;
    let mut gen = 0u64;
    let mut rate = 48000u32;
    let mut resampler = Resampler::new(source.rate(), rate);
    let mut origin = 0.0f64;
    let mut emitted: u64 = 0;
    let mut finished = true;
    let mut poisoned = false;
    let mut block = Vec::new();
    let mut out = Vec::new();
    loop {
        // Wait for something to do: a seek, or room ahead.
        let request = {
            let Ok(mut b) = shared.buf.lock() else { return };
            loop {
                if b.stop {
                    return;
                }
                if b.request.is_some() {
                    break;
                }
                // Near the end: the rest at once, to measure the silence it ends with.
                let at = origin + emitted as f64 / rate.max(1) as f64;
                let ahead = match song_end {
                    Some(end) if at >= end - TAIL_WINDOW_SEC => TAIL_WINDOW_SEC + AHEAD_SEC,
                    _ => AHEAD_SEC,
                };
                let room = (b.frames as f64) < ahead * b.rate.max(1) as f64;
                if !finished && b.error.is_none() && room {
                    break;
                }
                // Woken by what gives it work (a pull that leaves little
                // ahead, a seek, the end); the timeout is only a safety net,
                // so a paused or fully decoded deck rests.
                b = match shared.cv.wait_timeout(b, Duration::from_secs(1)) {
                    Ok((b, _)) => b,
                    Err(_) => return,
                };
            }
            let request = b.request.take();
            if request.is_some() {
                gen = b.gen;
                shared.abort.store(false, Ordering::Release);
            }
            request
        };

        if let Some(req) = request {
            let started = Instant::now();
            if poisoned {
                // A read was cut off mid-way: start from a fresh demuxer.
                if let Some(reopen) = reopen.as_mut() {
                    match reopen() {
                        Ok(fresh) => source = fresh,
                        Err(e) => {
                            fail(shared, gen, e);
                            finished = true;
                            continue;
                        }
                    }
                }
                poisoned = false;
            }
            rate = req.rate;
            resampler = Resampler::new(source.rate(), rate);
            origin = req.pos;
            emitted = 0;
            finished = false;
            let at_start = req.pos <= 0.0 && gen == 1;
            lead = (trim_lead && at_start && song_end.is_some()).then(|| LeadTrim::new(rate));
            tail = song_end.map(TailScan::new);
            if !at_start {
                if let Err(e) = source.seek(req.pos) {
                    if e == SourceError::Aborted || shared.abort.load(Ordering::Acquire) {
                        resume_after_abort(shared, &mut poisoned, req.pos, req.rate);
                        continue;
                    }
                    fail(shared, gen, e);
                    finished = true;
                    continue;
                }
                let took = started.elapsed();
                if took > Duration::from_millis(250) {
                    log::info!("audio: seek to {:.1} s took {} ms", req.pos, took.as_millis());
                }
            }
        }

        // One block.
        out.clear();
        let mut ended = false;
        match source.next(&mut block) {
            Ok(true) => resampler.push(&block, &mut out),
            Ok(false) => {
                resampler.finish(&mut out);
                ended = true;
            }
            Err(SourceError::Aborted) => {
                resume_after_abort(shared, &mut poisoned, origin + emitted as f64 / rate as f64, rate);
                continue;
            }
            Err(e) => {
                if shared.abort.load(Ordering::Acquire) {
                    resume_after_abort(shared, &mut poisoned, origin + emitted as f64 / rate as f64, rate);
                    continue;
                }
                log::warn!("audio: decoding stopped at {:.1} s: {e}", origin + emitted as f64 / rate as f64);
                fail(shared, gen, e);
                finished = true;
                continue;
            }
        }
        // The song's real length: nothing past it.
        if let Some(limit) = limit {
            let left = ((limit - origin) * rate as f64).round() as i64 - emitted as i64;
            if left <= 0 {
                out.clear();
                ended = true;
            } else if (out.len() / 2) as i64 >= left {
                out.truncate(left as usize * 2);
                ended = true;
            }
        }
        // The silence it starts with (a song that starts by itself).
        if let Some(trim) = lead.as_mut() {
            let drop = trim.feed(&out);
            if drop > 0 {
                out.drain(..drop * 2);
                emitted += drop as u64;
            }
            if trim.done() || ended {
                if trim.skipped > 0 {
                    log::info!("audio: skipped {:.2} s of silence at the start", trim.skipped as f64 / rate as f64);
                }
                lead = None;
            }
        }
        let start = origin + emitted as f64 / rate as f64;
        emitted += (out.len() / 2) as u64;
        if let Some(scan) = tail.as_mut() {
            scan.feed(start, &out, rate);
        }
        if ended {
            finished = true;
        }
        let Ok(mut b) = shared.buf.lock() else { return };
        if b.gen != gen {
            continue;
        }
        if !out.is_empty() {
            b.frames += out.len() / 2;
            b.chunks.push_back(Chunk { start, data: std::mem::take(&mut out), read: 0 });
        }
        if ended {
            b.eof = true;
            // The silence it ends with: the song ends where the sound does.
            let end = origin + emitted as f64 / rate as f64;
            if let Some(cut) = tail.as_ref().and_then(|t| t.cut(end)) {
                log::info!("audio: {:.1} s of silence at the end: the song ends at {:.1} s of {:.1} s", end - cut, cut, end);
                b.cut_at(cut);
            }
        }
    }
}

/// A waiting read was cut off. For a seek or a stop that is what was asked;
/// otherwise the deck carries on from where it was (from a fresh demuxer),
/// rather than retrying a read that would be cut off again.
fn resume_after_abort(shared: &Shared, poisoned: &mut bool, at: f64, rate: u32) {
    *poisoned = true;
    if let Ok(mut b) = shared.buf.lock() {
        if b.request.is_none() && !b.stop {
            b.request = Some(Request { pos: at, rate });
        }
    }
}

fn fail(shared: &Shared, gen: u64, e: SourceError) {
    if let Ok(mut b) = shared.buf.lock() {
        if b.gen == gen {
            b.error = Some(e);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::decode::tests::Synth;
    use super::*;

    fn abort_flag() -> Arc<AtomicBool> {
        Arc::new(AtomicBool::new(false))
    }

    fn pull_all(deck: &Deck, until_pos: f64) -> (Vec<f32>, Pulled) {
        let mut all = Vec::new();
        let mut buf = vec![0f32; 1024];
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            let p = deck.pull(&mut buf);
            all.extend_from_slice(&buf[..p.frames * 2]);
            if p.ended || p.error.is_some() || p.pos.is_some_and(|x| x >= until_pos) {
                return (all, p);
            }
            if p.frames == 0 {
                std::thread::sleep(Duration::from_millis(2));
            }
            assert!(Instant::now() < deadline, "deck stuck");
        }
    }

    #[test]
    fn decodes_seeks_and_ends_at_the_limit() {
        let abort = abort_flag();
        let deck = Deck::start(Box::new(Synth::new(48000, 10.0, 0.25, true)), None, 48000, 1.0, Some(4.0), abort, false);
        let (all, last) = pull_all(&deck, f64::MAX);
        assert!(last.ended);
        // From 1 s to the 4 s limit, exactly.
        assert_eq!(all.len() / 2, 3 * 48000);
        assert!((all[0] as f64 - 0.001).abs() < 1e-7);
        assert!((last.pos.unwrap_or(0.0) - 4.0).abs() < 1e-9 || last.pos.is_none());
        // A seek drops what was ahead and starts there.
        deck.seek(2.5, 48000);
        let (all, _) = pull_all(&deck, 2.6);
        assert!((all[0] as f64 - 0.0025).abs() < 1e-7, "{}", all[0]);
    }

    #[test]
    fn resamples_to_the_device_rate() {
        let abort = abort_flag();
        let deck = Deck::start(Box::new(Synth::new(44100, 2.0, 0.25, false)), None, 48000, 0.0, None, abort, false);
        let (all, last) = pull_all(&deck, f64::MAX);
        assert!(last.ended);
        assert_eq!(all.len() / 2, 96000);
        assert!(all[2000..190000].iter().all(|v| (v - 0.25).abs() < 0.01));
    }
}
