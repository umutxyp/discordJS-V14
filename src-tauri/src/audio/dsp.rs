//! The arithmetic of the native mixer: the same curves, filters and limits as
//! the web engine (src/player/dsp.ts and engine.ts), so a song sounds the same
//! whichever engine plays it.

use std::f64::consts::{PI, SQRT_2};

/// dB → linear gain.
pub fn db(v: f64) -> f64 {
    10f64.powf(v / 20.0)
}

/// The EQ's band centres (Hz), lowest a low shelf, highest a high shelf.
pub const EQ_FREQUENCIES: [f64; 10] = [32.0, 64.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0];
/// One octave between bands: Q = √2 keeps neighbours from piling up.
pub const EQ_Q: f64 = SQRT_2;
/// A band's gain is kept within ±12 dB.
pub const EQ_MAX_DB: f64 = 12.0;

/// Equal-power crossfade curves (dsp.ts `fadeCurve`): the sum of both songs'
/// power stays constant.
pub fn fade_curve(fade_in: bool, from: f32, to: f32, points: usize) -> Vec<f32> {
    let points = points.max(2);
    (0..points)
        .map(|i| {
            let x = i as f64 / (points - 1) as f64;
            let (from, to) = (from as f64, to as f64);
            if fade_in {
                let shape = (x * PI / 2.0).sin();
                (from + (to - from) * shape) as f32
            } else {
                let shape = (x * PI / 2.0).cos();
                (to + (from - to) * shape) as f32
            }
        })
        .collect()
}

// ── automation ───────────────────────────────────────────────────────────────

/// How a gain moves, in rendered frames (the Web Audio AudioParam calls the web
/// engine uses for its gains: setValueAtTime, setTargetAtTime, setValueCurveAtTime).
#[derive(Debug, Clone)]
enum Ramp {
    None,
    /// Exponential approach: each frame moves `coef` of the way.
    Target { target: f32, coef: f32 },
    /// A value curve over `len` frames from `start`, linearly interpolated (Web Audio spec).
    Curve { points: Vec<f32>, start: u64, len: u64 },
}

#[derive(Debug, Clone)]
pub struct Param {
    value: f32,
    ramp: Ramp,
}

impl Param {
    pub fn new(value: f32) -> Self {
        Self { value, ramp: Ramp::None }
    }

    pub fn value(&self) -> f32 {
        self.value
    }

    /// The value it is heading for (the end of a ramp, or the value now).
    pub fn goal(&self) -> f32 {
        match &self.ramp {
            Ramp::None => self.value,
            Ramp::Target { target, .. } => *target,
            Ramp::Curve { points, .. } => points.last().copied().unwrap_or(self.value),
        }
    }

    pub fn moving(&self) -> bool {
        !matches!(self.ramp, Ramp::None)
    }

    pub fn set(&mut self, value: f32) {
        self.value = value;
        self.ramp = Ramp::None;
    }

    /// setTargetAtTime: approach `target` with time constant `tau_sec`.
    pub fn target(&mut self, target: f32, tau_sec: f64, rate: u32) {
        let frames = (tau_sec * rate as f64).max(1.0);
        let coef = (1.0 - (-1.0 / frames).exp()) as f32;
        self.ramp = Ramp::Target { target, coef };
    }

    pub fn curve(&mut self, points: Vec<f32>, start: u64, len: u64) {
        if let Some(first) = points.first() {
            self.value = *first;
        }
        self.ramp = Ramp::Curve { points, start, len: len.max(1) };
    }

    /// The value for rendered frame `frame` (call once per frame, in order).
    pub fn next(&mut self, frame: u64) -> f32 {
        match &mut self.ramp {
            Ramp::None => {}
            Ramp::Target { target, coef } => {
                let next = self.value + (*target - self.value) * *coef;
                // Arrived, or so close that a step no longer changes the f32
                // (a slow approach to 1.0 stalls some 1e-4 short, inaudible):
                // the value is the target and the ramp ends, rather than
                // running for ever.
                if (next - *target).abs() < 1e-6 || next == self.value {
                    self.value = *target;
                    self.ramp = Ramp::None;
                } else {
                    self.value = next;
                }
            }
            Ramp::Curve { points, start, len } => {
                let t = frame.saturating_sub(*start);
                if t >= *len || points.len() < 2 {
                    self.value = points.last().copied().unwrap_or(self.value);
                    self.ramp = Ramp::None;
                } else {
                    let n = points.len() - 1;
                    let x = (n as f64) * (t as f64) / (*len as f64);
                    let k = (x.floor() as usize).min(n - 1);
                    let frac = (x - k as f64) as f32;
                    self.value = points[k] + (points[k + 1] - points[k]) * frac;
                }
            }
        }
        self.value
    }
}

// ── EQ ───────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Kind {
    LowShelf,
    HighShelf,
    Peaking,
    /// Second-order lowpass/highpass (the sound effects use them with
    /// q = 1/√2, Butterworth); `gain_db` plays no part.
    LowPass,
    HighPass,
}

pub fn band_kind(i: usize) -> Kind {
    if i == 0 {
        Kind::LowShelf
    } else if i == EQ_FREQUENCIES.len() - 1 {
        Kind::HighShelf
    } else {
        Kind::Peaking
    }
}

/// Normalized biquad coefficients (a0 = 1): b0, b1, b2, a1, a2.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Coefs {
    pub b0: f64,
    pub b1: f64,
    pub b2: f64,
    pub a1: f64,
    pub a2: f64,
}

impl Coefs {
    pub const IDENTITY: Coefs = Coefs { b0: 1.0, b1: 0.0, b2: 0.0, a1: 0.0, a2: 0.0 };
}

/// The coefficients Web Audio uses for BiquadFilterNode (the Audio EQ
/// Cookbook; shelves with S = 1), as in dsp.ts `coefficients`.
pub fn coefficients(kind: Kind, f0: f64, gain_db: f64, q: f64, rate: f64) -> Coefs {
    // Web Audio clamps the frequency to [0, Nyquist].
    let f0 = f0.clamp(0.0, rate / 2.0);
    let a = 10f64.powf(gain_db / 40.0);
    let w0 = 2.0 * PI * f0 / rate;
    let (sin, cos) = w0.sin_cos();
    let (b0, b1, b2, a0, a1, a2) = match kind {
        Kind::Peaking => {
            let alpha = sin / (2.0 * q);
            (1.0 + alpha * a, -2.0 * cos, 1.0 - alpha * a, 1.0 + alpha / a, -2.0 * cos, 1.0 - alpha / a)
        }
        Kind::LowPass | Kind::HighPass => {
            let alpha = sin / (2.0 * q);
            let (b0, b1) = if kind == Kind::LowPass { ((1.0 - cos) / 2.0, 1.0 - cos) } else { ((1.0 + cos) / 2.0, -(1.0 + cos)) };
            (b0, b1, b0, 1.0 + alpha, -2.0 * cos, 1.0 - alpha)
        }
        Kind::LowShelf | Kind::HighShelf => {
            let alpha = sin / 2.0 * SQRT_2;
            let s = 2.0 * a.sqrt() * alpha;
            if kind == Kind::LowShelf {
                (
                    a * (a + 1.0 - (a - 1.0) * cos + s),
                    2.0 * a * (a - 1.0 - (a + 1.0) * cos),
                    a * (a + 1.0 - (a - 1.0) * cos - s),
                    a + 1.0 + (a - 1.0) * cos + s,
                    -2.0 * (a - 1.0 + (a + 1.0) * cos),
                    a + 1.0 + (a - 1.0) * cos - s,
                )
            } else {
                (
                    a * (a + 1.0 + (a - 1.0) * cos + s),
                    -2.0 * a * (a - 1.0 + (a + 1.0) * cos),
                    a * (a + 1.0 + (a - 1.0) * cos - s),
                    a + 1.0 - (a - 1.0) * cos + s,
                    2.0 * (a - 1.0 - (a + 1.0) * cos),
                    a + 1.0 - (a - 1.0) * cos - s,
                )
            }
        }
    };
    if !a0.is_finite() || a0.abs() < 1e-12 {
        return Coefs::IDENTITY;
    }
    Coefs { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 }
}

/// The filter's gain at frequency f, as a ratio.
pub fn magnitude(c: &Coefs, f: f64, rate: f64) -> f64 {
    let w = 2.0 * PI * f / rate;
    let (re_b, im_b) = (c.b0 + c.b1 * (-w).cos() + c.b2 * (-2.0 * w).cos(), c.b1 * (-w).sin() + c.b2 * (-2.0 * w).sin());
    let (re_a, im_a) = (1.0 + c.a1 * (-w).cos() + c.a2 * (-2.0 * w).cos(), c.a1 * (-w).sin() + c.a2 * (-2.0 * w).sin());
    re_b.hypot(im_b) / re_a.hypot(im_a)
}

/// Response of the whole chain in dB at frequency f (dsp.ts `chainDb`).
pub fn chain_db(bands: &[f64], f: f64, rate: f64) -> f64 {
    let mut m = 1.0;
    for (i, f0) in EQ_FREQUENCIES.iter().enumerate() {
        let c = coefficients(band_kind(i), *f0, bands.get(i).copied().unwrap_or(0.0), EQ_Q, rate);
        m *= magnitude(&c, f, rate);
    }
    20.0 * m.log10()
}

/// The highest point of the chain's response over 20 Hz – 20 kHz (dsp.ts `eqPeakDb`, at 48 kHz).
pub fn eq_peak_db(bands: &[f64]) -> f64 {
    (0..=400).map(|i| chain_db(bands, 20.0 * 1000f64.powf(i as f64 / 400.0), 48000.0)).fold(f64::NEG_INFINITY, f64::max)
}

/// The preamp (dB) for a set of bands (dsp.ts `eqPreampDb`): minus the highest
/// point of the chain's response, so the EQ never adds level.
pub fn eq_preamp_db(enabled: bool, bands: &[f64]) -> f64 {
    if !enabled || !bands.iter().any(|b| *b > 0.0) {
        return 0.0;
    }
    let clamped: Vec<f64> = bands.iter().map(|b| if b.is_finite() { b.clamp(-EQ_MAX_DB, EQ_MAX_DB) } else { 0.0 }).collect();
    -eq_peak_db(&clamped).max(0.0)
}

/// One biquad, transposed direct form II, one channel.
#[derive(Debug, Clone, Copy, Default)]
pub(super) struct BiquadState {
    pub(super) z1: f64,
    pub(super) z2: f64,
}

impl BiquadState {
    #[inline]
    pub(super) fn process(&mut self, c: &Coefs, x: f64) -> f64 {
        let y = c.b0 * x + self.z1;
        self.z1 = c.b1 * x - c.a1 * y + self.z2;
        self.z2 = c.b2 * x - c.a2 * y;
        y
    }
}

/// The 10-band EQ for a stereo signal, with smoothed band gains and preamp
/// (setTargetAtTime with 30 ms, as in engine.ts `applyEq`).
pub struct Equalizer {
    rate: f64,
    gains: [Param; 10],
    preamp: Param,
    coefs: [Coefs; 10],
    applied: [f32; 10],
    state: [[BiquadState; 10]; 2],
    frame: u64,
}

/// Coefficients are recomputed this often (frames) while a gain moves.
const EQ_STEP: usize = 32;
const EQ_TAU: f64 = 0.03;

impl Equalizer {
    pub fn new(rate: u32) -> Self {
        let mut eq = Self {
            rate: rate as f64,
            gains: std::array::from_fn(|_| Param::new(0.0)),
            preamp: Param::new(1.0),
            coefs: [Coefs::IDENTITY; 10],
            applied: [f32::NAN; 10],
            state: [[BiquadState::default(); 10]; 2],
            frame: 0,
        };
        eq.update_coefs();
        eq
    }

    /// The same settings at another sample rate (the device changed).
    pub fn with_rate(&self, rate: u32) -> Self {
        let mut eq = Self::new(rate);
        for i in 0..10 {
            eq.gains[i].set(self.gains[i].goal());
        }
        eq.preamp.set(self.preamp.goal());
        eq.update_coefs();
        eq
    }

    pub fn set(&mut self, enabled: bool, bands: &[f64], rate: u32) {
        for i in 0..10 {
            let v = if enabled { bands.get(i).copied().filter(|b| b.is_finite()).unwrap_or(0.0).clamp(-EQ_MAX_DB, EQ_MAX_DB) } else { 0.0 };
            self.gains[i].target(v as f32, EQ_TAU, rate);
        }
        self.preamp.target(db(eq_preamp_db(enabled, bands)) as f32, EQ_TAU, rate);
    }

    fn update_coefs(&mut self) {
        for i in 0..10 {
            let g = self.gains[i].value();
            if g != self.applied[i] {
                self.coefs[i] = coefficients(band_kind(i), EQ_FREQUENCIES[i], g as f64, EQ_Q, self.rate);
                self.applied[i] = g;
            }
        }
    }

    /// Off (or every band at 0 dB), nothing moving and the filters at rest:
    /// the chain is a pass-through, and the twenty filters are not run at all
    /// (the usual case, most listeners leave the EQ off). What the filters
    /// still hold after the EQ was turned off dies away first, so the switch
    /// is seamless.
    fn passes_through(&mut self) -> bool {
        if self.preamp.moving() || self.preamp.value() != 1.0 || self.gains.iter().any(|g| g.moving() || g.value() != 0.0) {
            return false;
        }
        let at_rest = self.state.iter().flatten().all(|s| s.z1.abs() < 1e-9 && s.z2.abs() < 1e-9);
        if at_rest {
            self.state = [[BiquadState::default(); 10]; 2];
        }
        at_rest
    }

    /// A hard cut: the filters forget the music before it.
    pub fn reset_state(&mut self) {
        self.state = [[BiquadState::default(); 10]; 2];
    }

    /// Preamp and the ten bands, in place, on interleaved stereo.
    pub fn process(&mut self, buf: &mut [f32]) {
        for block in buf.chunks_mut(EQ_STEP * 2) {
            let frames = block.len() / 2;
            if self.passes_through() {
                // Nothing to do: the music goes through as it is.
                self.frame += frames as u64;
                continue;
            }
            if self.gains.iter().any(Param::moving) {
                // Advance the smoothed gains by this block, then use their values.
                for g in self.gains.iter_mut() {
                    for k in 0..frames as u64 {
                        g.next(self.frame + k);
                    }
                }
                self.update_coefs();
            }
            for frame in block.chunks_exact_mut(2) {
                let pre = self.preamp.next(self.frame) as f64;
                self.frame += 1;
                for (ch, sample) in frame.iter_mut().enumerate() {
                    let mut x = *sample as f64 * pre;
                    for (state, c) in self.state[ch].iter_mut().zip(self.coefs.iter()) {
                        x = state.process(c, x);
                    }
                    // Denormals and runaway values never reach the output.
                    *sample = if x.is_finite() { x as f32 } else { 0.0 };
                }
            }
            for ch in self.state.iter_mut() {
                for s in ch.iter_mut() {
                    if !s.z1.is_finite() || !s.z2.is_finite() {
                        *s = BiquadState::default();
                    }
                }
            }
        }
    }
}

// ── limiter ──────────────────────────────────────────────────────────────────

/// The safety limiter's threshold (dsp.ts LIMITER.thresholdDb).
pub const LIMITER_THRESHOLD_DB: f64 = -1.0;
const LIMITER_LOOKAHEAD_SEC: f64 = 0.005;
const LIMITER_ATTACK_SEC: f64 = 0.001;
/// dsp.ts LIMITER.releaseSec.
const LIMITER_RELEASE_SEC: f64 = 0.25;

/// A look-ahead peak limiter at the web engine's threshold. The web engine's
/// DynamicsCompressorNode (ratio 20, knee 0) adds a makeup gain that its trim
/// takes back; this one adds none, so it needs no trim and music below the
/// threshold passes unchanged, exactly as there.
///
/// The level is judged on the signal times the volume that will be applied
/// after it (the output callback applies the volume), so that, as in the web
/// graph (volume before the limiter), a turned-down song is not limited.
pub struct Limiter {
    ceiling: f32,
    delay: Vec<f32>,
    pos: usize,
    lookahead: usize,
    /// Required gains of the frames in the look-ahead window: a monotonic
    /// deque (index, gain) for the window minimum.
    mins: std::collections::VecDeque<(u64, f32)>,
    index: u64,
    gain: f32,
    attack: f32,
    release: f32,
    /// The gain applied just now (for diagnostics and tests).
    pub reduction: f32,
}

impl Limiter {
    pub fn new(rate: u32) -> Self {
        let lookahead = ((rate as f64 * LIMITER_LOOKAHEAD_SEC) as usize).max(1);
        let coef = |sec: f64| (1.0 - (-1.0 / (sec * rate as f64)).exp()) as f32;
        Self {
            ceiling: db(LIMITER_THRESHOLD_DB) as f32,
            delay: vec![0.0; lookahead * 2],
            pos: 0,
            lookahead,
            mins: std::collections::VecDeque::with_capacity(lookahead + 2),
            index: 0,
            gain: 1.0,
            attack: coef(LIMITER_ATTACK_SEC),
            release: coef(LIMITER_RELEASE_SEC),
            reduction: 1.0,
        }
    }

    #[cfg(test)]
    pub fn ceiling(&self) -> f32 {
        self.ceiling
    }

    /// Frames between a sample going in and coming out.
    pub fn latency(&self) -> usize {
        self.lookahead
    }

    /// A hard cut (a seek, another song): nothing of before comes out after.
    pub fn reset(&mut self) {
        self.delay.iter_mut().for_each(|v| *v = 0.0);
        self.mins.clear();
        self.gain = 1.0;
        self.pos = 0;
    }

    /// In place, on interleaved stereo. `detect_scale` is the volume the output will get.
    pub fn process(&mut self, buf: &mut [f32], detect_scale: f32) {
        let scale = if detect_scale.is_finite() { detect_scale.clamp(0.0, 1.0) } else { 1.0 };
        for frame in buf.chunks_exact_mut(2) {
            let (l, r) = (frame[0], frame[1]);
            let peak = l.abs().max(r.abs()) * scale;
            let need = if peak > self.ceiling { self.ceiling / peak } else { 1.0 };
            // Window minimum over the frames still in the delay line.
            while self.mins.back().is_some_and(|(_, g)| *g >= need) {
                self.mins.pop_back();
            }
            self.mins.push_back((self.index, need));
            while self.mins.front().is_some_and(|(i, _)| *i + (self.lookahead as u64) < self.index) {
                self.mins.pop_front();
            }
            let target = self.mins.front().map(|(_, g)| *g).unwrap_or(1.0);
            let coef = if target < self.gain { self.attack } else { self.release };
            self.gain += (target - self.gain) * coef;
            self.index += 1;

            // Out comes the frame from `lookahead` frames ago.
            let at = self.pos * 2;
            let (dl, dr) = (self.delay[at], self.delay[at + 1]);
            self.delay[at] = l;
            self.delay[at + 1] = r;
            self.pos = (self.pos + 1) % self.lookahead;
            self.reduction = self.gain;
            // The last word: a peak the smoothing has not caught is clipped at the ceiling.
            let limit = if scale > 0.0 { self.ceiling / scale } else { f32::MAX };
            frame[0] = (dl * self.gain).clamp(-limit, limit);
            frame[1] = (dr * self.gain).clamp(-limit, limit);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn close(a: f64, b: f64, eps: f64) -> bool {
        (a - b).abs() <= eps
    }

    #[test]
    fn biquads_follow_the_web_audio_formulas() {
        // A peaking filter has exactly its gain at its centre; shelves reach theirs at the ends.
        for rate in [44100.0, 48000.0] {
            for g in [-12.0, -3.0, 4.5, 12.0] {
                let c = coefficients(Kind::Peaking, 1000.0, g, EQ_Q, rate);
                assert!(close(20.0 * magnitude(&c, 1000.0, rate).log10(), g, 1e-9));
                let low = coefficients(Kind::LowShelf, 32.0, g, EQ_Q, rate);
                assert!(close(20.0 * magnitude(&low, 0.001, rate).log10(), g, 1e-6));
                let high = coefficients(Kind::HighShelf, 16000.0, g, EQ_Q, rate);
                assert!(close(20.0 * magnitude(&high, rate / 2.0, rate).log10(), g, 1e-6));
                // Half the gain at the shelf frequency (S = 1).
                assert!(close(20.0 * magnitude(&low, 32.0, rate).log10(), g / 2.0, 1e-6));
            }
            // 0 dB is a pass-through for every kind.
            for kind in [Kind::LowShelf, Kind::HighShelf, Kind::Peaking] {
                let c = coefficients(kind, 500.0, 0.0, EQ_Q, rate);
                assert!(close(c.b0, 1.0, 1e-12) && close(c.b1, c.a1, 1e-12) && close(c.b2, c.a2, 1e-12));
            }
        }
        // Known values (RBJ cookbook / Web Audio): peaking, 1 kHz, +6 dB, Q √2, 48 kHz.
        let c = coefficients(Kind::Peaking, 1000.0, 6.0, EQ_Q, 48000.0);
        assert!(close(c.b0, 1.0314868027, 1e-9), "{c:?}");
        assert!(close(c.b1, -1.9201576605, 1e-9), "{c:?}");
        assert!(close(c.b2, 0.9052398226, 1e-9), "{c:?}");
        assert!(close(c.a1, -1.9201576605, 1e-9), "{c:?}");
        assert!(close(c.a2, 0.9367266253, 1e-9), "{c:?}");
    }

    #[test]
    fn butterworth_lowpass_and_highpass() {
        let q = std::f64::consts::FRAC_1_SQRT_2;
        for rate in [44100.0, 48000.0] {
            let lp = coefficients(Kind::LowPass, 1000.0, 0.0, q, rate);
            let hp = coefficients(Kind::HighPass, 1000.0, 0.0, q, rate);
            // −3 dB at the corner, unity in the passband, nothing at the far end.
            assert!(close(20.0 * magnitude(&lp, 1000.0, rate).log10(), -3.0103, 1e-3));
            assert!(close(20.0 * magnitude(&hp, 1000.0, rate).log10(), -3.0103, 1e-3));
            assert!(close(magnitude(&lp, 0.0, rate), 1.0, 1e-12));
            assert!(close(magnitude(&hp, rate / 2.0, rate), 1.0, 1e-9));
            assert!(magnitude(&lp, rate / 2.0, rate) < 1e-9);
            assert!(magnitude(&hp, 0.0, rate) < 1e-12);
        }
    }

    #[test]
    fn the_chain_matches_dsp_ts() {
        // Reference values from src/player/dsp.ts chainDb (node), bands below.
        let bands = [6.0, -3.0, 4.0, 0.0, 2.0, -6.0, 3.0, 12.0, -12.0, 5.0];
        let at48 = [
            (20.0, 5.048856),
            (32.0, 2.599811),
            (100.0, 1.805740),
            (440.0, 1.259046),
            (1000.0, -4.657748),
            (3000.0, 6.592646),
            (8000.0, -9.780170),
            (16000.0, 1.707091),
            (20000.0, 4.612292),
        ];
        for (f, want) in at48 {
            assert!(close(chain_db(&bands, f, 48000.0), want, 1e-5), "{f} Hz");
        }
        assert!(close(chain_db(&bands, 16000.0, 44100.0), 1.891353, 1e-5));
        assert!(close(eq_preamp_db(true, &bands), -10.284299, 1e-5));
    }

    #[test]
    fn the_preamp_matches_dsp_ts() {
        let presets: [(&[f64], f64); 5] = [
            (&[6.0, 5.0, 4.0, 2.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0], -6.244430),
            (&[0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 2.0, 4.0, 5.0, 6.0], -5.792729),
            (&[-2.0, -2.0, -1.0, 1.0, 3.0, 4.0, 3.0, 1.0, 0.0, -1.0], -5.147311),
            (&[5.0, 4.0, 1.0, 0.0, -2.0, 1.0, 0.0, 1.0, 4.0, 5.0], -4.821578),
            (&[4.0, 3.0, 2.0, 1.0, 1.0, 1.0, 2.0, 3.0, 3.0, 2.0], -3.845478),
        ];
        for (bands, want) in presets {
            assert!(close(eq_preamp_db(true, bands), want, 1e-5), "{bands:?}");
        }
        assert_eq!(eq_preamp_db(false, presets[0].0), 0.0);
        assert_eq!(eq_preamp_db(true, &[-3.0; 10]), 0.0);
    }

    #[test]
    fn fade_curves_match_dsp_ts() {
        let out = fade_curve(false, 0.8, 0.0, 5);
        let want_out = [0.8, 0.7391036, 0.5656855, 0.3061467, 0.0];
        let inn = fade_curve(true, 0.0, 1.2, 5);
        let want_in = [0.0, 0.4592201, 0.8485281, 1.1086555, 1.2];
        for i in 0..5 {
            assert!(close(out[i] as f64, want_out[i], 1e-6));
            assert!(close(inn[i] as f64, want_in[i], 1e-6));
        }
        // Equal power: in² + out² stays constant through the whole fade.
        let (a, b) = (fade_curve(true, 0.0, 1.0, 64), fade_curve(false, 1.0, 0.0, 64));
        for i in 0..64 {
            assert!(close((a[i] * a[i] + b[i] * b[i]) as f64, 1.0, 1e-5));
        }
    }

    #[test]
    fn a_curve_param_interpolates_like_web_audio() {
        let mut p = Param::new(0.0);
        p.curve(vec![0.0, 1.0, 0.0], 100, 100);
        assert_eq!(p.next(100), 0.0);
        assert!(close(p.next(125) as f64, 0.5, 1e-6));
        assert!(close(p.next(150) as f64, 1.0, 1e-6));
        assert!(close(p.next(175) as f64, 0.5, 1e-6));
        assert_eq!(p.next(200), 0.0);
        assert!(!p.moving());
        let mut t = Param::new(0.0);
        t.target(1.0, 0.01, 1000);
        let mut v = 0.0;
        for f in 0..10 {
            v = t.next(f);
        }
        // One time constant: 63 % of the way.
        assert!(close(v as f64, 1.0 - (-1f64).exp(), 0.01));
        // A slow approach ends exactly on its target (an f32 step near 1.0
        // stops moving short of it), so the ramp does not run for ever.
        for (from, to) in [(0.3f32, 1.0f32), (0.0, 6.0), (12.0, 0.0), (1.0, 0.25)] {
            let mut p = Param::new(from);
            p.target(to, 0.03, 48000);
            let mut f = 0;
            while p.moving() && f < 48000 * 5 {
                p.next(f);
                f += 1;
            }
            assert!(!p.moving(), "{from} → {to} still moving at {}", p.value());
            assert_eq!(p.value(), to);
        }
    }

    #[test]
    fn a_flat_eq_passes_the_music_through_untouched() {
        let rate = 48000;
        let tone = |n: usize| -> Vec<f32> { (0..n).flat_map(|i| [0.5 * ((i as f32) * 0.031).sin(), 0.4 * ((i as f32) * 0.017).cos()]).collect() };
        // Off from the start: the very same samples.
        let mut eq = Equalizer::new(rate);
        let mut buf = tone(4800);
        let original = buf.clone();
        eq.process(&mut buf);
        assert_eq!(buf, original);
        // On: the music changes.
        let bands = [6.0, -3.0, 4.0, 0.0, 2.0, -6.0, 3.0, 12.0, -12.0, 5.0];
        eq.set(true, &bands, rate);
        let mut on = tone(48000);
        let before = on.clone();
        eq.process(&mut on);
        assert!(on.iter().zip(&before).any(|(a, b)| (a - b).abs() > 0.01));
        // Off again: once the gains have glided back and the filters died
        // away, the samples go through untouched again.
        eq.set(false, &bands, rate);
        let mut settle = tone(48000 * 3);
        eq.process(&mut settle);
        let mut buf = tone(4800);
        let original = buf.clone();
        eq.process(&mut buf);
        assert_eq!(buf, original);
    }

    #[test]
    fn the_limiter_never_exceeds_its_ceiling() {
        let rate = 48000;
        let mut lim = Limiter::new(rate);
        let ceiling = lim.ceiling();
        // Quiet music passes unchanged (only delayed).
        let mut quiet: Vec<f32> = (0..4800).flat_map(|i| {
            let v = 0.5 * ((i as f32) * 0.05).sin();
            [v, -v]
        }).collect();
        let original = quiet.clone();
        lim.process(&mut quiet, 1.0);
        let la = lim.lookahead;
        for i in la..4800 {
            assert!((quiet[i * 2] - original[(i - la) * 2]).abs() < 1e-6);
        }
        // A loud burst (+12 dB) and single spikes never get through above the ceiling.
        let mut loud: Vec<f32> = (0..48000).flat_map(|i| {
            let v = if i % 7919 == 0 { 8.0 } else if (10000..30000).contains(&i) { 4.0 * ((i as f32) * 0.02).sin() } else { 0.3 };
            [v, v * 0.5]
        }).collect();
        lim.process(&mut loud, 1.0);
        let max = loud.iter().fold(0f32, |m, v| m.max(v.abs()));
        assert!(max <= ceiling + 1e-6, "{max} > {ceiling}");
        // A turned-down song is judged at its output level: not limited.
        let mut lim = Limiter::new(rate);
        let mut boosted = vec![1.2f32; 9600];
        lim.process(&mut boosted, 0.5);
        assert!((boosted[9598] - 1.2).abs() < 1e-6);
        assert!(boosted.iter().all(|v| v * 0.5 <= ceiling + 1e-6));
    }
}
