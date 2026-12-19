//! A song's sample rate to the device's (44.1 kHz songs on 48 kHz outputs,
//! say), on interleaved stereo, with the resampler's start-up delay trimmed
//! so timestamps stay where they were, and an exact length at the end.

use rubato::audioadapter_buffers::direct::InterleavedSlice;
use rubato::{Async, FixedAsync, Indexing, PolynomialDegree, Resampler as _, SincInterpolationParameters, SincInterpolationType, WindowFunction};

const CHUNK: usize = 1024;

pub struct Resampler {
    inner: Option<Async<f32>>,
    ratio: f64,
    fifo: Vec<f32>,
    out_buf: Vec<f32>,
    /// Output frames still to drop (the resampler's delay).
    delay_left: usize,
    in_total: u64,
    out_total: u64,
}

/// How many frames `input` frames become at the new rate.
#[cfg(test)]
pub fn expected_frames(input: u64, in_rate: u32, out_rate: u32) -> u64 {
    if in_rate == out_rate || in_rate == 0 {
        return input;
    }
    ((input as u128 * out_rate as u128 + in_rate as u128 / 2) / in_rate as u128) as u64
}

impl Resampler {
    pub fn new(in_rate: u32, out_rate: u32) -> Self {
        let ratio = if in_rate == 0 { 1.0 } else { out_rate as f64 / in_rate as f64 };
        let inner = if in_rate == out_rate || in_rate == 0 || out_rate == 0 {
            None
        } else {
            let params = SincInterpolationParameters::new(128, WindowFunction::BlackmanHarris2)
                .oversampling_factor(256)
                .interpolation(SincInterpolationType::Linear);
            match Async::<f32>::new_sinc(ratio, 1.0, &params, CHUNK, 2, FixedAsync::Input) {
                Ok(r) => Some(r),
                Err(e) => {
                    log::warn!("audio: sinc resampler {in_rate} → {out_rate} Hz unavailable ({e}), using a polynomial one");
                    Async::<f32>::new_poly(ratio, 1.0, PolynomialDegree::Cubic, CHUNK, 2, FixedAsync::Input).ok()
                }
            }
        };
        let (delay_left, out_len) = match &inner {
            Some(r) => (r.output_delay(), r.output_frames_max() * 2),
            None => (0, 0),
        };
        Self { inner, ratio, fifo: Vec::with_capacity(CHUNK * 4), out_buf: vec![0.0; out_len], delay_left, in_total: 0, out_total: 0 }
    }

    fn emit(&mut self, frames: usize, out: &mut Vec<f32>, limit: Option<u64>) {
        let mut from = 0;
        if self.delay_left > 0 {
            from = self.delay_left.min(frames);
            self.delay_left -= from;
        }
        let mut n = frames - from;
        if let Some(limit) = limit {
            n = n.min(limit.saturating_sub(self.out_total) as usize);
        }
        out.extend_from_slice(&self.out_buf[from * 2..(from + n) * 2]);
        self.out_total += n as u64;
    }

    /// Resamples `input` (interleaved stereo), appending what is ready to `out`.
    pub fn push(&mut self, input: &[f32], out: &mut Vec<f32>) {
        let frames = input.len() / 2;
        self.in_total += frames as u64;
        if self.inner.is_none() {
            out.extend_from_slice(&input[..frames * 2]);
            self.out_total += frames as u64;
            return;
        }
        self.fifo.extend_from_slice(&input[..frames * 2]);
        loop {
            let Some(inner) = self.inner.as_mut() else { return };
            let need = inner.input_frames_next();
            if self.fifo.len() / 2 < need {
                break;
            }
            let produced = {
                let Ok(input) = InterleavedSlice::new(&self.fifo[..need * 2], 2, need) else { break };
                let cap = self.out_buf.len() / 2;
                let Ok(mut output) = InterleavedSlice::new_mut(&mut self.out_buf[..], 2, cap) else { break };
                match inner.process_into_buffer(&input, &mut output, None) {
                    Ok((_, n)) => n,
                    Err(e) => {
                        log::warn!("audio: resampling failed: {e}");
                        self.fifo.clear();
                        return;
                    }
                }
            };
            self.fifo.drain(..need * 2);
            self.emit(produced, out, None);
        }
    }

    /// The end of the song: the rest, so that exactly `expected_frames` came out in all.
    pub fn finish(&mut self, out: &mut Vec<f32>) {
        if self.inner.is_none() {
            return;
        }
        let in_rate_frames = self.in_total;
        let target = (in_rate_frames as f64 * self.ratio).round() as u64;
        let mut rounds = 0;
        while self.out_total < target && rounds < 64 {
            rounds += 1;
            let Some(inner) = self.inner.as_mut() else { return };
            let need = inner.input_frames_next();
            let have = (self.fifo.len() / 2).min(need);
            let mut chunk = vec![0.0f32; need * 2];
            chunk[..have * 2].copy_from_slice(&self.fifo[..have * 2]);
            self.fifo.drain(..have * 2);
            let produced = {
                let Ok(input) = InterleavedSlice::new(&chunk[..], 2, need) else { return };
                let cap = self.out_buf.len() / 2;
                let Ok(mut output) = InterleavedSlice::new_mut(&mut self.out_buf[..], 2, cap) else { return };
                let indexing = Indexing::new().partial_len(have);
                match inner.process_into_buffer(&input, &mut output, Some(&indexing)) {
                    Ok((_, n)) => n,
                    Err(e) => {
                        log::warn!("audio: resampling the end failed: {e}");
                        return;
                    }
                }
            };
            self.emit(produced, out, Some(target));
        }
    }

    #[cfg(test)]
    pub fn totals(&self) -> (u64, u64) {
        (self.in_total, self.out_total)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn length_math() {
        assert_eq!(expected_frames(44100, 44100, 48000), 48000);
        assert_eq!(expected_frames(1, 44100, 48000), 1);
        assert_eq!(expected_frames(441, 44100, 48000), 480);
        assert_eq!(expected_frames(48000, 48000, 44100), 44100);
        assert_eq!(expected_frames(12345, 48000, 48000), 12345);
    }

    fn run(in_rate: u32, out_rate: u32, frames: usize, pieces: &[usize]) -> (Vec<f32>, Resampler) {
        let mut r = Resampler::new(in_rate, out_rate);
        let input: Vec<f32> = (0..frames)
            .flat_map(|i| {
                let v = (2.0 * std::f32::consts::PI * 440.0 * i as f32 / in_rate as f32).sin() * 0.5;
                [v, -v]
            })
            .collect();
        let mut out = Vec::new();
        let mut at = 0;
        let mut k = 0;
        while at < frames {
            let n = pieces[k % pieces.len()].min(frames - at);
            r.push(&input[at * 2..(at + n) * 2], &mut out);
            at += n;
            k += 1;
        }
        r.finish(&mut out);
        (out, r)
    }

    #[test]
    fn the_length_comes_out_exact() {
        for (a, b) in [(44100, 48000), (48000, 44100), (22050, 48000), (44100, 96000), (48000, 48000)] {
            for frames in [1, 1000, 44100, 100_003] {
                let (out, r) = run(a, b, frames, &[333, 1024, 7, 4096]);
                assert_eq!((out.len() / 2) as u64, expected_frames(frames as u64, a, b), "{a} → {b}, {frames} frames");
                assert_eq!(r.totals().1, expected_frames(frames as u64, a, b));
            }
        }
    }

    #[test]
    fn the_delay_is_trimmed_and_the_tone_kept() {
        // 440 Hz at 44.1 kHz → 48 kHz: the output starts at the tone's start
        // (no leading silence) and keeps its level and frequency.
        let (out, _) = run(44100, 48000, 44100, &[1000]);
        let left: Vec<f32> = out.iter().step_by(2).copied().collect();
        let peak = left[2000..46000].iter().fold(0f32, |m, v| m.max(v.abs()));
        assert!((peak - 0.5).abs() < 0.01, "peak {peak}");
        // Phase: the 100th ms has the same value the tone has there.
        for i in [4800usize, 24000, 40000] {
            let t = i as f32 / 48000.0;
            let want = (2.0 * std::f32::consts::PI * 440.0 * t).sin() * 0.5;
            assert!((left[i] - want).abs() < 0.02, "at {i}: {} vs {want}", left[i]);
        }
    }
}
