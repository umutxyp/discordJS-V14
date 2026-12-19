//! Smart transitions: the silence many songs start or end with.
//!
//! A song that ends with seconds of silence makes a crossfade (or the next
//! song, without one) come late; one that starts with silence makes the next
//! song seem slow to start. The deck measures both on the decoded audio:
//!
//! - the end: over the last `TAIL_WINDOW_SEC` of the song (decoded ahead of the
//!   playhead, see deck.rs), the time of the last sample above `SILENT`. A
//!   sustained silence after it (at least `TAIL_MIN_SILENCE_SEC`) moves the
//!   song's end there, by at most `TAIL_MAX_TRIM_SEC`;
//! - the start (only when the song starts by itself, from 0): up to
//!   `LEAD_MAX_SEC` of silence is skipped, keeping a few milliseconds before
//!   the first sound.
//!
//! Real quiet music is never cut: anything above about -50 dBFS counts as
//! sound, and songs shorter than `MIN_SONG_SEC` are left as they are.

/// About -50 dBFS (peak of a frame, either channel).
pub const SILENT: f32 = 0.003_162_3;
/// Shorter songs are left alone (jingles, interludes, sketches).
pub const MIN_SONG_SEC: f64 = 60.0;
/// At most this much silence is skipped at the start.
pub const LEAD_MAX_SEC: f64 = 3.0;
/// Kept before the first sound (its onset stays whole).
pub const LEAD_PREROLL_SEC: f64 = 0.02;
/// How far from the end the deck decodes ahead to measure the end.
pub const TAIL_WINDOW_SEC: f64 = 30.0;
/// Silence at the end shorter than this is left (a song's natural ring-out).
pub const TAIL_MIN_SILENCE_SEC: f64 = 1.0;
/// At most this much is cut from the end.
pub const TAIL_MAX_TRIM_SEC: f64 = 10.0;
/// Kept after the last sound.
pub const TAIL_PAD_SEC: f64 = 0.15;

fn loud(frame: &[f32]) -> bool {
    frame.iter().any(|v| v.abs() > SILENT)
}

/// Skips the silence at the start of a song, block by block (interleaved stereo).
#[derive(Debug, Clone)]
pub struct LeadTrim {
    /// Frames that may still be skipped.
    left: usize,
    preroll: usize,
    done: bool,
    /// Frames skipped so far.
    pub skipped: usize,
}

impl LeadTrim {
    pub fn new(rate: u32) -> Self {
        Self {
            left: (LEAD_MAX_SEC * rate as f64) as usize,
            preroll: (LEAD_PREROLL_SEC * rate as f64) as usize,
            done: false,
            skipped: 0,
        }
    }

    pub fn done(&self) -> bool {
        self.done
    }

    /// The number of frames to drop from the front of this block.
    pub fn feed(&mut self, block: &[f32]) -> usize {
        if self.done {
            return 0;
        }
        let frames = block.len() / 2;
        let first = block.chunks_exact(2).position(loud);
        let drop = match first {
            Some(i) => {
                self.done = true;
                i.saturating_sub(self.preroll).min(self.left)
            }
            None => frames.min(self.left),
        };
        self.left -= drop;
        self.skipped += drop;
        if self.left == 0 {
            self.done = true;
        }
        drop
    }
}

/// Follows the last sound near the end of a song.
#[derive(Debug, Clone)]
pub struct TailScan {
    /// Frames before this time are not looked at.
    from: f64,
    /// The time just after the last frame above `SILENT`.
    last_loud: Option<f64>,
}

impl TailScan {
    pub fn new(song_end: f64) -> Self {
        Self { from: song_end - TAIL_WINDOW_SEC, last_loud: None }
    }

    /// A decoded block (interleaved stereo) that starts at song time `start`.
    pub fn feed(&mut self, start: f64, block: &[f32], rate: u32) {
        let rate = rate.max(1) as f64;
        let frames = block.len() / 2;
        if frames == 0 || start + frames as f64 / rate <= self.from {
            return;
        }
        let first = ((self.from - start) * rate).ceil().max(0.0) as usize;
        if first >= frames {
            return;
        }
        if let Some(j) = block[first * 2..].chunks_exact(2).rposition(loud) {
            self.last_loud = Some(start + (first + j + 1) as f64 / rate);
        }
    }

    /// Where the song should end, given that its last frame ends at `end`
    /// (`None`: leave it). Nothing is cut without sound seen in the window
    /// first (a seek into the silence plays it out), from songs shorter than
    /// `MIN_SONG_SEC`, or for a short silence.
    pub fn cut(&self, end: f64) -> Option<f64> {
        let last = self.last_loud?;
        if end < MIN_SONG_SEC || end - last < TAIL_MIN_SILENCE_SEC {
            return None;
        }
        let cut = (last + TAIL_PAD_SEC).max(end - TAIL_MAX_TRIM_SEC);
        (cut < end - 0.5).then_some(cut)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const R: u32 = 48000;

    fn block(frames: usize, level: f32) -> Vec<f32> {
        vec![level; frames * 2]
    }

    #[test]
    fn lead_skips_silence_up_to_the_first_sound() {
        let mut t = LeadTrim::new(R);
        // Half a second of digital silence, then near-silence (-60 dBFS), then music.
        assert_eq!(t.feed(&block(24000, 0.0)), 24000);
        assert_eq!(t.feed(&block(4800, 0.001)), 4800);
        let mut b = block(1000, 0.001);
        b.extend(block(1000, 0.2));
        // The 20 ms before the first sound stay.
        assert_eq!(t.feed(&b), 1000 - 960);
        assert!(t.done());
        assert_eq!(t.feed(&block(100, 0.0)), 0);
        assert_eq!(t.skipped, 24000 + 4800 + 40);
    }

    #[test]
    fn lead_skips_at_most_three_seconds() {
        let mut t = LeadTrim::new(R);
        let mut dropped = 0;
        for _ in 0..10 {
            dropped += t.feed(&block(48000, 0.0));
        }
        assert_eq!(dropped, 3 * 48000);
        assert!(t.done());
    }

    #[test]
    fn lead_keeps_a_quiet_intro() {
        // -40 dBFS is quiet music, not silence.
        let mut t = LeadTrim::new(R);
        assert_eq!(t.feed(&block(48000, 0.01)), 0);
        assert!(t.done());
    }

    #[test]
    fn tail_finds_the_sustained_silence() {
        let mut s = TailScan::new(200.0);
        // Music until 194 s, then 6 s of silence (fed in blocks of one second).
        for sec in 160..200 {
            let level = if sec < 194 { 0.3 } else { 0.0 };
            s.feed(sec as f64, &block(48000, level), R);
        }
        let cut = s.cut(200.0).unwrap();
        assert!((cut - 194.15).abs() < 1e-6, "{cut}");
    }

    #[test]
    fn tail_trims_at_most_ten_seconds() {
        let mut s = TailScan::new(200.0);
        for sec in 170..200 {
            let level = if sec < 175 { 0.3 } else { 0.0 };
            s.feed(sec as f64, &block(48000, level), R);
        }
        assert_eq!(s.cut(200.0), Some(190.0));
    }

    #[test]
    fn tail_leaves_quiet_music_short_songs_and_short_silences() {
        // A quiet outro (-40 dBFS) is music.
        let mut s = TailScan::new(200.0);
        for sec in 170..200 {
            s.feed(sec as f64, &block(48000, if sec < 190 { 0.3 } else { 0.01 }), R);
        }
        assert_eq!(s.cut(200.0), None);
        // Half a second of silence: a normal ending.
        let mut s = TailScan::new(200.0);
        s.feed(170.0, &block(48000 * 29 + 24000, 0.3), R);
        s.feed(199.5, &block(24000, 0.0), R);
        assert_eq!(s.cut(200.0), None);
        // A song under a minute.
        let mut s = TailScan::new(50.0);
        s.feed(20.0, &block(48000 * 20, 0.3), R);
        s.feed(40.0, &block(48000 * 10, 0.0), R);
        assert_eq!(s.cut(50.0), None);
        // Only silence seen (a seek into it): played out.
        let mut s = TailScan::new(200.0);
        s.feed(195.0, &block(48000 * 5, 0.0), R);
        assert_eq!(s.cut(200.0), None);
    }

    #[test]
    fn tail_ignores_sound_before_the_window() {
        let mut s = TailScan::new(200.0);
        // A block straddling the window's start: only its part inside counts.
        let mut b = block(48000, 0.3);
        b.extend(block(48000, 0.0));
        s.feed(169.0, &b, R);
        assert_eq!(s.last_loud, None);
        let mut b = block(72000, 0.3);
        b.extend(block(24000, 0.0));
        s.feed(169.0, &b, R);
        assert_eq!(s.last_loud, Some(170.5));
    }
}
