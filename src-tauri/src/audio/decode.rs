//! Decoding a song to stereo samples with Symphonia: AAC in MP4 (YouTube's
//! itag 140) and Opus in WebM (itag 251, decoded by opus-pure: see `Opus`)
//! from a file that may still be downloading, and the listener's own files
//! (local.rs): MP3, FLAC, ALAC, Ogg Vorbis, Ogg Opus, WAV and AIFF.

use std::sync::atomic::AtomicBool;
use std::sync::Arc;

use symphonia::core::codecs::audio::well_known::CODEC_ID_OPUS;
use symphonia::core::codecs::audio::{AudioDecoder, AudioDecoderOptions};
use symphonia::core::errors::{Error as SymError, SeekErrorKind};
use symphonia::core::formats::probe::Hint;
use symphonia::core::formats::{FormatOptions, FormatReader, SeekMode, SeekTo, TrackType};
use symphonia::core::io::{MediaSourceStream, MediaSourceStreamOptions};
use symphonia::core::meta::MetadataOptions;
use symphonia::core::packet::Packet;
use symphonia::core::units::{Time, TimeBase, Timestamp};

use super::source::{failure_of, Media, ProgressiveReader, ReadFailure};

/// Why a song cannot be (or stopped being) decoded.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SourceError {
    /// Not a format or codec the native engine decodes (HE-AAC, surround Opus, …).
    Unsupported(String),
    /// The file could not be read: the download failed or stood still.
    Io(String),
    /// The data is broken beyond skipping a packet.
    Decode(String),
    /// A waiting read was told to stop (a seek or a stop): not an error of the song.
    Aborted,
}

impl SourceError {
    /// The short code the web view sees (see NativeEngine).
    pub fn code(&self) -> &'static str {
        match self {
            SourceError::Unsupported(_) => "unsupported",
            SourceError::Io(_) => "io",
            SourceError::Decode(_) => "decode",
            SourceError::Aborted => "aborted",
        }
    }
}

impl std::fmt::Display for SourceError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SourceError::Unsupported(m) => write!(f, "unsupported: {m}"),
            SourceError::Io(m) => write!(f, "io: {m}"),
            SourceError::Decode(m) => write!(f, "decode: {m}"),
            SourceError::Aborted => f.write_str("aborted"),
        }
    }
}

/// Decoded audio, block by block, as interleaved stereo f32 at `rate()`.
pub trait PcmSource: Send {
    fn rate(&self) -> u32;
    /// The length the file declares, if any.
    fn duration(&self) -> Option<f64>;
    /// Moves to `sec`; the next block starts exactly there.
    fn seek(&mut self, sec: f64) -> Result<(), SourceError>;
    /// Appends the next block to `out` (cleared first); false at the end.
    fn next(&mut self, out: &mut Vec<f32>) -> Result<bool, SourceError>;
    /// A short description for the log.
    fn describe(&self) -> String;
}

/// Opens a fresh decoder for the same song (after a waiting read was cut off,
/// the demuxer's state is not trusted; or for `audio_reload`).
pub type Reopen = Box<dyn FnMut() -> Result<Box<dyn PcmSource>, SourceError> + Send>;

/// Opus (RFC 6716) through opus-pure, a pure-Rust port of libopus: Symphonia
/// has no Opus decoder. The stream's own header (OpusHead, RFC 7845) says how
/// many samples the encoder put before the song (the pre-skip, dropped here so
/// the song starts on its first sample) and its output gain. A seek starts
/// decoding 200 ms early: Opus needs at least 80 ms to settle (RFC 7845 §4.6),
/// and its level takes about 150 ms to come right after a reset.
///
/// Always decoded to stereo at 48 kHz, whatever the stream: a mono stream
/// comes out on both channels (opus-pure's own downmix of stereo to mono is
/// the part of it that does not match libopus; it is never used).
struct Opus {
    decoder: opus_pure::OpusDecoder,
    pre_skip: usize,
    /// Seconds a packet's timestamp is ahead of the song's time: Ogg counts
    /// the pre-skip in, WebM does not (its CodecDelay is taken off already).
    offset: f64,
    /// The stream's first packet: where the pre-skip is.
    first_pts: Option<Timestamp>,
    /// Pre-skip samples still to drop (a pre-skip may be longer than a packet).
    discard: usize,
}

/// Samples per channel in the longest Opus packet (120 ms at 48 kHz).
const OPUS_MAX_FRAMES: usize = 5760;
const OPUS_RATE: u32 = 48_000;
/// How far before a seek's target decoding starts (see `Opus`).
const OPUS_PREROLL_SEC: f64 = 0.2;

impl Opus {
    /// From the OpusHead (WebM's CodecPrivate, Ogg's first packet).
    fn new(head: &[u8], time_base: Option<TimeBase>, delay: Option<u32>) -> Result<Self, SourceError> {
        if head.len() < 19 || &head[..8] != b"OpusHead" || head[8] >> 4 != 0 {
            return Err(SourceError::Unsupported("opus: no valid OpusHead".into()));
        }
        let channels = head[9];
        // Family 0 is mono or stereo in one stream; the others are surround.
        if head[18] != 0 || !(1..=2).contains(&channels) {
            return Err(SourceError::Unsupported(format!("opus: {channels} channels, mapping family {}", head[18])));
        }
        let pre_skip = u16::from_le_bytes([head[10], head[11]]) as usize;
        let gain_q8 = i16::from_le_bytes([head[16], head[17]]);
        let mut decoder = opus_pure::OpusDecoder::new(OPUS_RATE as i32, 2).map_err(|e| SourceError::Unsupported(format!("opus: {e}")))?;
        decoder.gain_q8 = i32::from(gain_q8);
        let offset = match (time_base, delay) {
            (Some(tb), Some(d)) => tb.calc_time(Timestamp::from(i64::from(d))).map(|t| t.as_secs_f64()).unwrap_or(0.0),
            _ => 0.0,
        };
        Ok(Self { decoder, pre_skip, offset, first_pts: None, discard: 0 })
    }

    /// Decodes a packet into `out` (interleaved stereo), without the pre-skip
    /// and the padding after the end; the song's time of its first sample.
    fn decode(&mut self, packet: &Packet, time_base: Option<TimeBase>, out: &mut Vec<f32>) -> Result<Option<f64>, String> {
        out.clear();
        out.resize(OPUS_MAX_FRAMES * 2, 0.0);
        let frames = match self.decoder.decode(&packet.data, OPUS_MAX_FRAMES, out) {
            Ok(n) => n.min(OPUS_MAX_FRAMES),
            Err(e) => {
                out.clear();
                return Err(e.to_string());
            }
        };
        let secs = |ts: Timestamp| time_base.and_then(|tb| tb.calc_time(ts)).map(|t| t.as_secs_f64());
        let first = self.first_pts.is_some_and(|p| p == packet.pts);
        if first {
            self.discard = self.pre_skip;
        }
        // The first packet's time from the pre-skip, to the sample (a WebM
        // timestamp is rounded to the millisecond).
        let start = if first { Some(-(self.pre_skip as f64) / OPUS_RATE as f64) } else { secs(packet.pts).map(|t| t - self.offset) };
        let front = self.discard.min(frames);
        self.discard -= front;
        // Ogg marks the padding after the song's end on its last packet.
        let back = secs(Timestamp::from(packet.trim_end.get() as i64)).map_or(0, |t| (t * OPUS_RATE as f64).round() as usize).min(frames - front);
        out.truncate((frames - back) * 2);
        out.drain(..front * 2);
        Ok(start.map(|t| t + front as f64 / OPUS_RATE as f64))
    }
}

enum Codec {
    Symphonia(Box<dyn AudioDecoder>),
    Opus(Box<Opus>),
}

pub struct SymphoniaSource {
    format: Box<dyn FormatReader + 'static>,
    decoder: Codec,
    track_id: u32,
    time_base: Option<TimeBase>,
    rate: u32,
    duration: Option<f64>,
    abort: Arc<AtomicBool>,
    /// After a seek: frames before this time are dropped.
    skip_until: Option<f64>,
    /// The end was reached by a seek past it.
    at_end: bool,
    scratch: Vec<f32>,
    codec: String,
    bad_packets: u32,
    /// Read ahead at open (Opus: its timestamp marks the stream's start).
    pending: Option<Packet>,
    /// The demuxer has read to the end of the file.
    ended: bool,
    /// What it was opened from, to start afresh (see `seek`).
    media: Media,
    waiting: Arc<AtomicBool>,
}

fn io_error(err: &std::io::Error, abort: &AtomicBool) -> SourceError {
    match failure_of(err) {
        Some(ReadFailure::Aborted) => SourceError::Aborted,
        _ if abort.load(std::sync::atomic::Ordering::Acquire) => SourceError::Aborted,
        Some(why) => SourceError::Io(why.to_string()),
        None => SourceError::Io(err.to_string()),
    }
}

fn sym_error(err: SymError, abort: &AtomicBool) -> SourceError {
    match err {
        SymError::IoError(e) => io_error(&e, abort),
        SymError::Unsupported(m) => SourceError::Unsupported(m.to_string()),
        SymError::DecodeError(m) => SourceError::Decode(m.to_string()),
        SymError::LimitError(m) => SourceError::Decode(m.to_string()),
        SymError::SeekError(k) => SourceError::Decode(format!("seek: {k:?}")),
        SymError::ResetRequired => SourceError::Decode("reset required".into()),
        _ => SourceError::Decode("unknown".into()),
    }
}

/// The file name extension Symphonia's probe tries first: YouTube's files are
/// MP4; the listener's own files (local.rs) are whatever they are.
fn extension_for(mime: &str) -> &'static str {
    match mime.split(';').next().unwrap_or("").trim() {
        "audio/mpeg" => "mp3",
        "audio/flac" => "flac",
        "audio/ogg" => "ogg",
        "audio/wav" => "wav",
        "audio/aiff" => "aiff",
        "audio/aac" => "aac",
        "audio/webm" => "webm",
        _ => "m4a",
    }
}

impl SymphoniaSource {
    /// Opens the song: reads the container's header (which waits for its
    /// bytes if the download has not got that far) and sets up the decoder.
    pub fn open(media: &Media, abort: Arc<AtomicBool>, waiting: Arc<AtomicBool>) -> Result<Self, SourceError> {
        let reader = ProgressiveReader::open(media, abort.clone(), waiting.clone()).map_err(|e| SourceError::Io(e.to_string()))?;
        let mss = MediaSourceStream::new(Box::new(reader), MediaSourceStreamOptions::default());
        let mut hint = Hint::new();
        hint.with_extension(extension_for(&media.mime));
        hint.mime_type(&media.mime);
        let format = symphonia::default::get_probe()
            .probe(&hint, mss, FormatOptions::default(), MetadataOptions::default())
            .map_err(|e| sym_error(e, &abort))?;
        Self::from_format(format, media, abort, waiting)
    }

    fn from_format(format: Box<dyn FormatReader + 'static>, media: &Media, abort: Arc<AtomicBool>, waiting: Arc<AtomicBool>) -> Result<Self, SourceError> {
        let track = format.default_track(TrackType::Audio).ok_or_else(|| SourceError::Unsupported("no audio track".into()))?;
        let params = track
            .codec_params
            .as_ref()
            .and_then(|p| p.audio())
            .ok_or_else(|| SourceError::Unsupported("no audio codec parameters".into()))?
            .clone();
        let time_base = track.time_base;
        let (decoder, rate, codec) = if params.codec == CODEC_ID_OPUS {
            let head = params.extra_data.as_deref().unwrap_or_default();
            let opus = Opus::new(head, time_base, track.delay)?;
            let channels = head[9];
            (Codec::Opus(Box::new(opus)), OPUS_RATE, format!("opus {OPUS_RATE} Hz {channels} ch"))
        } else {
            let decoder = symphonia::default::get_codecs()
                .make_audio_decoder(&params, &AudioDecoderOptions::default())
                .map_err(|e| sym_error(e, &abort))?;
            let rate = decoder.codec_params().sample_rate.or(params.sample_rate).filter(|r| (8000..=384_000).contains(r));
            let Some(rate) = rate else {
                return Err(SourceError::Unsupported("unknown sample rate".into()));
            };
            let codec = format!(
                "{} {} Hz {} ch",
                decoder.codec_info().short_name,
                rate,
                decoder.codec_params().channels.as_ref().map(|c| c.count()).unwrap_or(0)
            );
            (Codec::Symphonia(decoder), rate, codec)
        };
        let duration = match (time_base, track.duration) {
            (Some(tb), Some(d)) => tb.calc_duration(d).map(|t| t.as_secs_f64()),
            _ => None,
        }
        .or_else(|| {
            let info = format.media_info();
            match (info.time_base, info.duration) {
                (Some(tb), Some(d)) => tb.calc_duration(d).map(|t| t.as_secs_f64()),
                _ => None,
            }
        })
        .filter(|d| d.is_finite() && *d > 0.0);
        let mut src = Self {
            track_id: track.id,
            format,
            decoder,
            time_base,
            rate,
            duration,
            abort,
            skip_until: None,
            at_end: false,
            scratch: Vec::new(),
            codec,
            bad_packets: 0,
            pending: None,
            ended: false,
            media: media.clone(),
            waiting,
        };
        if matches!(src.decoder, Codec::Opus(_)) {
            // The first packet's timestamp is the stream's start, where the
            // pre-skip applies (also after a seek back to it).
            src.pending = src.next_packet()?;
            if let (Codec::Opus(opus), Some(p)) = (&mut src.decoder, &src.pending) {
                opus.first_pts = Some(p.pts);
            }
        }
        Ok(src)
    }

    /// The next packet of the song's track; None at the end.
    fn next_packet(&mut self) -> Result<Option<Packet>, SourceError> {
        if let Some(p) = self.pending.take() {
            return Ok(Some(p));
        }
        loop {
            match self.format.next_packet() {
                Ok(Some(p)) if p.track_id != self.track_id => {}
                Ok(Some(p)) => return Ok(Some(p)),
                Ok(None) | Err(SymError::ResetRequired) => break,
                Err(SymError::IoError(e)) if e.kind() == std::io::ErrorKind::UnexpectedEof && failure_of(&e).is_none() => break,
                Err(e) => return Err(sym_error(e, &self.abort)),
            }
        }
        self.ended = true;
        Ok(None)
    }

    /// `afresh`: may open the song again when the demuxer cannot seek any more.
    fn seek_to(&mut self, sec: f64, afresh: bool) -> Result<(), SourceError> {
        let sec = sec.max(0.0);
        // Opus starts decoding a little earlier, in its own timeline (see `Opus`).
        let from = match &self.decoder {
            Codec::Opus(opus) => (sec - OPUS_PREROLL_SEC).max(0.0) + opus.offset,
            Codec::Symphonia(_) => sec,
        };
        let time = Time::try_from_secs_f64(from).ok_or_else(|| SourceError::Decode("seek time".into()))?;
        self.at_end = false;
        self.pending = None;
        match self.format.seek(SeekMode::Accurate, SeekTo::Time { time, track_id: Some(self.track_id) }) {
            Ok(_) => {
                match &mut self.decoder {
                    Codec::Symphonia(d) => d.reset(),
                    Codec::Opus(opus) => {
                        let _ = opus.decoder.reset_state();
                        opus.discard = 0;
                    }
                }
                self.skip_until = Some(sec);
                Ok(())
            }
            Err(SymError::SeekError(SeekErrorKind::OutOfRange)) => {
                // Past the last packet: the song is over.
                self.at_end = true;
                Ok(())
            }
            Err(e) if afresh && self.ended && !self.abort.load(std::sync::atomic::Ordering::Acquire) => {
                // Symphonia's WebM reader cannot seek once it has read to the
                // end (the deck reads a song's last seconds ahead): start afresh.
                log::info!("audio: seek after the end failed ({e}), opening the song again");
                *self = Self::open(&self.media, self.abort.clone(), self.waiting.clone())?;
                self.seek_to(sec, false)
            }
            Err(e) => Err(sym_error(e, &self.abort)),
        }
    }
}

impl PcmSource for SymphoniaSource {
    fn rate(&self) -> u32 {
        self.rate
    }

    fn duration(&self) -> Option<f64> {
        self.duration
    }

    fn describe(&self) -> String {
        self.codec.clone()
    }

    fn seek(&mut self, sec: f64) -> Result<(), SourceError> {
        self.seek_to(sec, true)
    }

    fn next(&mut self, out: &mut Vec<f32>) -> Result<bool, SourceError> {
        out.clear();
        if self.at_end {
            return Ok(false);
        }
        loop {
            let Some(packet) = self.next_packet()? else { return Ok(false) };
            let decoded = match &mut self.decoder {
                Codec::Symphonia(decoder) => match decoder.decode(&packet) {
                    Ok(buf) => {
                        let channels = buf.spec().channels().count().max(1);
                        let frames = buf.frames();
                        if frames > 0 {
                            buf.copy_to_vec_interleaved::<f32>(&mut self.scratch);
                        }
                        Ok((self.time_base.and_then(|tb| tb.calc_time(packet.pts)).map(|t| t.as_secs_f64()), channels, frames))
                    }
                    Err(SymError::DecodeError(m)) => Err(m.to_string()),
                    Err(e) => return Err(sym_error(e, &self.abort)),
                },
                Codec::Opus(opus) => opus.decode(&packet, self.time_base, &mut self.scratch).map(|t| (t, 2, self.scratch.len() / 2)),
            };
            let (pts, channels, frames) = match decoded {
                Ok(d) => d,
                Err(m) => {
                    self.bad_packets += 1;
                    if self.bad_packets % 50 == 1 {
                        log::warn!("audio: skipped a broken packet ({m}), {} so far", self.bad_packets);
                    }
                    if self.bad_packets > 500 {
                        return Err(SourceError::Decode(m));
                    }
                    continue;
                }
            };
            if frames == 0 {
                continue;
            }
            // Frames before a seek's target are dropped (the packet starts earlier).
            let mut skip = 0usize;
            if let Some(target) = self.skip_until {
                match pts {
                    Some(t) if t + frames as f64 / self.rate as f64 <= target => continue,
                    Some(t) if t < target => skip = (((target - t) * self.rate as f64).round() as usize).min(frames),
                    _ => {}
                }
                self.skip_until = None;
            }
            out.reserve((frames - skip) * 2);
            for f in skip..frames {
                let base = f * channels;
                let (l, r) = match channels {
                    1 => (self.scratch[base], self.scratch[base]),
                    _ => (self.scratch[base], self.scratch[base + 1]),
                };
                out.push(if l.is_finite() { l } else { 0.0 });
                out.push(if r.is_finite() { r } else { 0.0 });
            }
            if out.is_empty() {
                continue;
            }
            return Ok(true);
        }
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    /// A song made up in a test: a constant level per channel, or a clock
    /// whose left sample says where in the song it is (time / 1000).
    pub struct Synth {
        pub rate: u32,
        pub frames: u64,
        pub pos: u64,
        pub level: f32,
        pub clock: bool,
        pub block: usize,
    }

    impl Synth {
        pub fn new(rate: u32, seconds: f64, level: f32, clock: bool) -> Self {
            Self { rate, frames: (seconds * rate as f64) as u64, pos: 0, level, clock, block: 1024 }
        }
    }

    impl PcmSource for Synth {
        fn rate(&self) -> u32 {
            self.rate
        }
        fn duration(&self) -> Option<f64> {
            Some(self.frames as f64 / self.rate as f64)
        }
        fn describe(&self) -> String {
            "synth".into()
        }
        fn seek(&mut self, sec: f64) -> Result<(), SourceError> {
            self.pos = ((sec * self.rate as f64).round() as u64).min(self.frames);
            Ok(())
        }
        fn next(&mut self, out: &mut Vec<f32>) -> Result<bool, SourceError> {
            out.clear();
            let n = (self.block as u64).min(self.frames - self.pos);
            if n == 0 {
                return Ok(false);
            }
            for i in 0..n {
                let t = (self.pos + i) as f64 / self.rate as f64;
                if self.clock {
                    out.push((t / 1000.0) as f32);
                    out.push(self.level);
                } else {
                    out.push(self.level);
                    out.push(self.level);
                }
            }
            self.pos += n;
            Ok(true)
        }
    }

    /// A 16-bit mono sine WAV.
    fn wav(rate: u32, seconds: f64, freq: f64) -> Vec<u8> {
        let n = (rate as f64 * seconds) as u32;
        let mut b = Vec::with_capacity(44 + n as usize * 2);
        b.extend_from_slice(b"RIFF");
        b.extend_from_slice(&(36 + n * 2).to_le_bytes());
        b.extend_from_slice(b"WAVEfmt ");
        b.extend_from_slice(&16u32.to_le_bytes());
        b.extend_from_slice(&1u16.to_le_bytes());
        b.extend_from_slice(&1u16.to_le_bytes());
        b.extend_from_slice(&rate.to_le_bytes());
        b.extend_from_slice(&(rate * 2).to_le_bytes());
        b.extend_from_slice(&2u16.to_le_bytes());
        b.extend_from_slice(&16u16.to_le_bytes());
        b.extend_from_slice(b"data");
        b.extend_from_slice(&(n * 2).to_le_bytes());
        for i in 0..n {
            let v = ((2.0 * std::f64::consts::PI * freq * i as f64 / rate as f64).sin() * 0.5 * 32767.0) as i16;
            b.extend_from_slice(&v.to_le_bytes());
        }
        b
    }

    /// An AAC-LC file in MP4 made with macOS's afconvert; None where it is missing.
    /// `fragmented`: remuxed by ffmpeg (when it is on the PATH) into the layout
    /// of YouTube's files: ftyp, moov, sidx, then moof/mdat fragments.
    pub fn make_aac(name: &str, seconds: f64, fragmented: bool) -> Option<std::path::PathBuf> {
        let afconvert = std::path::Path::new("/usr/bin/afconvert");
        if !afconvert.exists() {
            return None;
        }
        let input = super::super::source::tests::temp_file(&format!("{name}.wav"), &wav(44100, seconds, 440.0));
        let plain = input.with_extension("m4a");
        let _ = std::fs::remove_file(&plain);
        let made = std::process::Command::new(afconvert)
            .args(["-f", "m4af", "-d", "aac", "-b", "128000"])
            .arg(&input)
            .arg(&plain)
            .output()
            .ok()?;
        if !made.status.success() {
            eprintln!("afconvert failed: {}", String::from_utf8_lossy(&made.stderr));
            return None;
        }
        if !fragmented {
            return Some(plain);
        }
        let frag = input.with_extension("frag.m4a");
        let _ = std::fs::remove_file(&frag);
        let remux = std::process::Command::new("ffmpeg")
            .args(["-hide_banner", "-loglevel", "error", "-y", "-i"])
            .arg(&plain)
            .args(["-c", "copy", "-movflags", "+dash+global_sidx", "-frag_duration", "1000000"])
            .arg(&frag)
            .output()
            .ok()?;
        remux.status.success().then_some(frag)
    }

    fn media(path: &std::path::Path, progress: Arc<dyn super::super::source::Progress>) -> Media {
        let total = std::fs::metadata(path).unwrap().len();
        Media { video_id: "test".into(), path: path.to_path_buf(), total, mime: "audio/mp4".into(), cached: true, progress }
    }

    fn decode_all(src: &mut SymphoniaSource) -> Vec<f32> {
        let mut all = Vec::new();
        let mut block = Vec::new();
        while src.next(&mut block).unwrap() {
            all.extend_from_slice(&block);
        }
        all
    }

    #[test]
    fn decodes_aac_in_mp4() {
        for fragmented in [false, true] {
            let Some(path) = make_aac(&format!("decode-{fragmented}"), 3.0, fragmented) else {
                eprintln!("afconvert (or ffmpeg for the fragmented file) missing: AAC decode test skipped (fragmented: {fragmented})");
                continue;
            };
            let flags = || (Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(false)));
            let (abort, waiting) = flags();
            let mut src = SymphoniaSource::open(&media(&path, Arc::new(super::super::source::Complete)), abort, waiting).unwrap();
            assert_eq!(src.rate(), 44100);
            let all = decode_all(&mut src);
            let frames = all.len() / 2;
            // About three seconds (AAC adds a little priming and padding).
            assert!((frames as f64 / 44100.0 - 3.0).abs() < 0.1, "{frames} frames (fragmented: {fragmented})");
            let peak = all.iter().fold(0f32, |m, v| m.max(v.abs()));
            assert!((peak - 0.5).abs() < 0.05, "peak {peak}");
            if let Some(d) = src.duration() {
                assert!((d - 3.0).abs() < 0.1, "duration {d}");
            }
            // A seek lands where asked: two seconds in, one second is left
            // (plus the encoder's priming and padding, about 50 ms each, which
            // MP4 timestamps include: no edit lists).
            let (abort, waiting) = flags();
            let mut src = SymphoniaSource::open(&media(&path, Arc::new(super::super::source::Complete)), abort, waiting).unwrap();
            src.seek(2.0).unwrap();
            let rest = decode_all(&mut src).len() / 2;
            assert!((rest as f64 / 44100.0 - 1.0).abs() < 0.12, "{rest} frames after the seek (fragmented: {fragmented})");
            // A seek past the end is the end.
            src.seek(60.0).unwrap();
            assert!(!src.next(&mut Vec::new()).unwrap());
        }
    }

    /// The listener's own files (local.rs): WAV always; FLAC, ALAC and AIFF
    /// where macOS's afconvert can make them, MP3 and Vorbis where ffmpeg can. Each opens by its mime type,
    /// decodes to its length and seeks.
    #[test]
    fn decodes_local_formats() {
        let wav_path = super::super::source::tests::temp_file("local.wav", &wav(44100, 2.0, 440.0));
        let mut files = vec![(wav_path.clone(), "audio/wav")];
        let afconvert = std::path::Path::new("/usr/bin/afconvert");
        if afconvert.exists() {
            for (ext, args, mime) in [
                ("flac", ["-f", "flac", "-d", "flac"], "audio/flac"),
                ("alac.m4a", ["-f", "m4af", "-d", "alac"], "audio/mp4"),
                ("aiff", ["-f", "AIFF", "-d", "BEI16"], "audio/aiff"),
            ] {
                let out = wav_path.with_extension(ext);
                let _ = std::fs::remove_file(&out);
                let made = std::process::Command::new(afconvert).args(args).arg(&wav_path).arg(&out).output();
                if made.is_ok_and(|m| m.status.success()) {
                    files.push((out, mime));
                } else {
                    eprintln!("afconvert could not make {ext}: skipped");
                }
            }
        }
        // MP3 and Ogg Vorbis where ffmpeg (with those encoders) is on the PATH.
        let mut lossy = Vec::new();
        for (ext, codec, mime) in [("mp3", "libmp3lame", "audio/mpeg"), ("ogg", "libvorbis", "audio/ogg")] {
            let out = wav_path.with_extension(ext);
            let _ = std::fs::remove_file(&out);
            let made = std::process::Command::new("ffmpeg").args(["-hide_banner", "-loglevel", "error", "-y", "-i"]).arg(&wav_path).args(["-c:a", codec, "-q:a", "2"]).arg(&out).output();
            if made.is_ok_and(|m| m.status.success()) {
                lossy.push(out.clone());
                files.push((out, mime));
            } else {
                eprintln!("ffmpeg could not make {ext}: skipped");
            }
        }
        for (path, mime) in files {
            // Lossy codecs add a little priming and padding, and round the peak.
            let slack: f64 = if lossy.contains(&path) { 0.08 } else { 0.02 };
            let total = std::fs::metadata(&path).unwrap().len();
            let m = Media { video_id: "local:test".into(), path: path.clone(), total, mime: mime.into(), cached: true, progress: Arc::new(super::super::source::Complete) };
            let open = || SymphoniaSource::open(&m, Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(false))).unwrap_or_else(|e| panic!("{path:?}: {e}"));
            let mut src = open();
            assert_eq!(src.rate(), 44100, "{path:?}");
            let all = decode_all(&mut src);
            assert!((all.len() as f64 / 2.0 / 44100.0 - 2.0).abs() < slack, "{path:?}: {} frames", all.len() / 2);
            let peak = all.iter().fold(0f32, |m, v| m.max(v.abs()));
            assert!(((peak - 0.5).abs() as f64) < slack, "{path:?}: peak {peak}");
            let mut src = open();
            src.seek(1.5).unwrap();
            let rest = decode_all(&mut src).len() / 2;
            assert!((rest as f64 / 44100.0 - 0.5).abs() < slack, "{path:?}: {rest} frames after the seek");
        }
    }

    /// Opus, as YouTube sends it (WebM, Cues before the music) and as an Ogg
    /// .opus file: made with ffmpeg 6.0 and libopus at 48 kbps, 1.5 s of
    /// stereo, silent until 0.75 s, then a 1 kHz tone at 0.5 left and 0.25
    /// right (a 312-sample pre-skip). Remade with:
    /// `ffmpeg -f lavfi -i "aevalsrc=if(gte(t\,0.75)\,0.5*sin(2*PI*1000*t)\,0)|if(gte(t\,0.75)\,0.25*sin(2*PI*1000*t)\,0):s=48000:d=1.5"
    ///  -c:a libopus -b:a 48k -application audio -map_metadata -1 -fflags +bitexact`
    /// then `-cues_to_front 1 -f webm tone.webm` or `-f ogg tone.opus`.
    const OPUS_WEBM: &[u8] = include_bytes!("testdata/tone.webm");
    const OPUS_OGG: &[u8] = include_bytes!("testdata/tone.opus");

    fn opus_media(name: &str, bytes: &[u8], mime: &str, progress: Arc<dyn super::super::source::Progress>) -> Media {
        let path = super::super::source::tests::temp_file(name, bytes);
        Media { video_id: "test".into(), path, total: bytes.len() as u64, mime: mime.into(), cached: true, progress }
    }

    /// Where the tone starts: the first frame whose left sample is over 0.25.
    fn onset(pcm: &[f32]) -> Option<f64> {
        pcm.chunks(2).position(|f| f[0].abs() > 0.25).map(|i| i as f64 / 48000.0)
    }

    #[test]
    fn decodes_opus_in_webm_and_ogg() {
        let flags = || (Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(false)));
        // Ogg marks the padding after the end, so its length is exact; WebM
        // does not here (Symphonia leaves DiscardPadding out): up to one
        // packet (20 ms) more.
        for (name, bytes, mime, padding) in [("tone.webm", OPUS_WEBM, "audio/webm", 960), ("tone.opus", OPUS_OGG, "audio/ogg", 0)] {
            let m = opus_media(name, bytes, mime, Arc::new(super::super::source::Complete));
            let open = || {
                let (abort, waiting) = flags();
                SymphoniaSource::open(&m, abort, waiting).unwrap_or_else(|e| panic!("{name}: {e}"))
            };
            let mut src = open();
            assert_eq!(src.rate(), 48000, "{name}");
            assert!(src.describe().starts_with("opus 48000 Hz 2 ch"), "{name}: {}", src.describe());
            let d = src.duration().unwrap_or_else(|| panic!("{name}: no duration"));
            assert!((d - 1.5).abs() < 0.03, "{name}: duration {d}");
            let all = decode_all(&mut src);
            let frames = all.len() / 2;
            assert!((72000..=72000 + padding).contains(&frames), "{name}: {frames} frames");
            // The pre-skip is gone: the tone starts on time, to the sample
            // (it would be 6.5 ms late with the pre-skip left in).
            let at = onset(&all).unwrap();
            assert!((at - 0.75).abs() < 0.001, "{name}: tone at {at}");
            // Left is left, and the levels are the tone's.
            let peak = |c: usize| all.chunks(2).fold(0f32, |m, f| m.max(f[c].abs()));
            assert!((peak(0) - 0.5).abs() < 0.05 && (peak(1) - 0.25).abs() < 0.04, "{name}: peaks {} {}", peak(0), peak(1));
            assert!(all.chunks(2).take(30000).all(|f| f[0].abs() < 0.01), "{name}: the silence before the tone is silent");

            // A seek lands where asked (decoded from a little before it): the
            // tone, 0.75 s in, comes 0.15 s after a seek to 0.6.
            let mut src = open();
            src.seek(0.6).unwrap();
            let rest = decode_all(&mut src);
            let at = onset(&rest).unwrap();
            assert!((at - 0.15).abs() < 0.002, "{name}: tone {at} s after the seek");
            assert!(((rest.len() / 2) as f64 - 0.9 * 48000.0).abs() <= padding as f64 + 48.0, "{name}: {} frames after the seek", rest.len() / 2);
            // Into the tone: it plays from the first sample on.
            src.seek(1.2).unwrap();
            let rest = decode_all(&mut src);
            assert!(rest.chunks(2).take(480).all(|f| f[0].abs() < 0.6), "{name}: no burst after a seek");
            let level = rest.chunks(2).skip(24).take(48).fold(0f32, |m, f| m.max(f[0].abs()));
            assert!((level - 0.5).abs() < 0.04, "{name}: the tone at {level} after a seek into it");
            // Past the end is the end.
            src.seek(60.0).unwrap();
            assert!(!src.next(&mut Vec::new()).unwrap(), "{name}");
        }
    }

    #[test]
    fn opens_opus_webm_while_its_download_is_at_its_start() {
        use super::super::source::tests::FakeDownload;
        use std::sync::atomic::AtomicU64;
        // YouTube's WebM has its Cues before the music: it opens and plays
        // without waiting for the end of the file.
        let total = OPUS_WEBM.len() as u64;
        let dl = Arc::new(FakeDownload { downloaded: AtomicU64::new(total / 3), failed: AtomicBool::new(false), total });
        let m = opus_media("tone-progressive.webm", OPUS_WEBM, "audio/webm", dl.clone());
        let started = std::time::Instant::now();
        let mut src = SymphoniaSource::open(&m, Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(false))).unwrap();
        let mut block = Vec::new();
        assert!(src.next(&mut block).unwrap());
        assert!(started.elapsed() < std::time::Duration::from_secs(2), "{:?}", started.elapsed());
    }

    /// Damaged Opus packets are skipped, never a panic or a sample that is not a number.
    #[test]
    fn broken_opus_packets_are_skipped() {
        let m = opus_media("tone-broken.webm", OPUS_WEBM, "audio/webm", Arc::new(super::super::source::Complete));
        let mut src = SymphoniaSource::open(&m, Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(false))).unwrap();
        let Codec::Opus(opus) = &mut src.decoder else { panic!("not opus") };
        let mut out = Vec::new();
        let mut seed = 0x2545_f491_4f6c_dd1du64;
        for i in 0..2000u32 {
            seed ^= seed << 13;
            seed ^= seed >> 7;
            seed ^= seed << 17;
            let len = (seed % 300) as usize;
            let data: Vec<u8> = (0..len).map(|j| (seed >> (j % 56)) as u8 ^ (j as u8).wrapping_mul(31)).collect();
            let packet = Packet::new(1, Timestamp::from(i64::from(i) * 20), symphonia::core::units::Duration::from(0u64), data);
            if opus.decode(&packet, src.time_base, &mut out).is_ok() {
                assert!(out.iter().all(|v| v.is_finite()) && out.len() <= OPUS_MAX_FRAMES * 2);
            }
        }
    }

    #[test]
    fn opens_while_the_download_is_at_its_start() {
        use super::super::source::tests::FakeDownload;
        use std::sync::atomic::{AtomicU64, Ordering};
        // YouTube's layout (fragmented) when ffmpeg is there, else a plain MP4
        // (afconvert writes the header first, so it opens early too).
        let Some(path) = make_aac("progressive", 4.0, true).or_else(|| make_aac("progressive-plain", 4.0, false)) else {
            eprintln!("afconvert missing: progressive decode test skipped");
            return;
        };
        let total = std::fs::metadata(&path).unwrap().len();
        // The header and the first part only: it opens and starts decoding
        // without waiting for the end of the file.
        let dl = Arc::new(FakeDownload { downloaded: AtomicU64::new(total / 3), failed: AtomicBool::new(false), total });
        let (abort, waiting) = (Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(false)));
        let started = std::time::Instant::now();
        let mut src = SymphoniaSource::open(&media(&path, dl.clone()), abort.clone(), waiting.clone()).unwrap();
        let mut block = Vec::new();
        assert!(src.next(&mut block).unwrap());
        assert!(started.elapsed() < std::time::Duration::from_secs(2));
        // Decoding on reaches the end of the download and waits there; the rest arrives.
        let feeder = {
            let dl = dl.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(300));
                dl.downloaded.store(total, Ordering::Release);
            })
        };
        let mut frames = block.len() / 2;
        let rest = std::time::Instant::now();
        while src.next(&mut block).unwrap() {
            frames += block.len() / 2;
        }
        feeder.join().unwrap();
        assert!((frames as f64 / 44100.0 - 4.0).abs() < 0.1, "{frames}");
        // It got to the end only after the rest arrived: it waited, it did not stop early.
        assert!(rest.elapsed() >= std::time::Duration::from_millis(250), "{:?}", rest.elapsed());
        // A failed download makes a read past it fail.
        let dl = Arc::new(FakeDownload { downloaded: AtomicU64::new(total / 3), failed: AtomicBool::new(true), total });
        let mut src = SymphoniaSource::open(&media(&path, dl), abort, waiting).unwrap();
        let mut result = Ok(true);
        while matches!(result, Ok(true)) {
            result = src.next(&mut block);
        }
        assert!(matches!(result, Err(SourceError::Io(_))), "{result:?}");
    }
}
