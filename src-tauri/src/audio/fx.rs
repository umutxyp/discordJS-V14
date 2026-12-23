//! The sound effects (8D, concert hall, wide stereo, vocals down, lo-fi radio,
//! party next door), after the EQ and before the limiter. The same formulas
//! as the web engine (src/player/dsp-fx.ts and engine.ts), so an effect
//! sounds the same whichever engine plays the song.
//!
//! The web engine plays the reverb through a ConvolverNode with Freeverb's
//! impulse response; here the same Freeverb runs live. "Off" leaves the
//! samples untouched (not even read), and a change of effect crossfades the
//! old one into the new one, so neither clicks.

use std::f64::consts::{FRAC_1_SQRT_2, PI};

use super::dsp::{coefficients, BiquadState, Coefs, Kind, Param};

/// The effects, as the settings and the web view name them.
pub const FX_MODES: [&str; 7] = ["off", "8d", "hall", "wide", "karaoke", "lofi", "nextroom"];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mode {
    Off,
    EightD,
    Hall,
    Wide,
    Karaoke,
    Lofi,
    NextRoom,
}

impl Mode {
    /// In the order of FX_MODES.
    const ALL: [Mode; 7] = [Mode::Off, Mode::EightD, Mode::Hall, Mode::Wide, Mode::Karaoke, Mode::Lofi, Mode::NextRoom];

    /// One of FX_MODES (exactly), else None.
    pub fn parse(s: &str) -> Option<Mode> {
        FX_MODES.iter().position(|m| *m == s).map(|i| Mode::ALL[i])
    }
}

/// The amount glides like a Web Audio setTargetAtTime with this time constant.
const FX_TAU: f64 = 0.05;
/// Filter coefficients follow the gliding amount this often (frames).
const FX_STEP: usize = 64;
/// A change of effect crossfades over this many frames (≈ 43 ms at 48 kHz).
const FADE_FRAMES: usize = 2048;
/// Effects still fading out at once; a further switch inside one fade drops the quietest.
const MAX_FADING: usize = 4;
/// Butterworth: q = 1/√2 (−3.0103 dB in Web Audio's lowpass/highpass Q).
const BUTTERWORTH_Q: f64 = FRAC_1_SQRT_2;
/// 8D: how fast the sound circles (Hz).
const PAN_HZ: f64 = 0.12;
/// Vocals down: the bass (on the middle) is kept below this (Hz).
const KARAOKE_LP_HZ: f64 = 200.0;
/// Values this small are flushed to zero, so a dying reverb never falls into
/// denormals (slow on some CPUs).
const TINY: f64 = 1e-30;

// ── Freeverb ─────────────────────────────────────────────────────────────────

/// A Freeverb setting: room size, damping and silence before the reverb (s).
#[derive(Debug, Clone, Copy)]
pub struct Preset {
    pub room: f64,
    pub damp: f64,
    pub pre_delay: f64,
}

pub const ROOM: Preset = Preset { room: 0.55, damp: 0.5, pre_delay: 0.0 };
pub const HALL: Preset = Preset { room: 0.88, damp: 0.35, pre_delay: 0.025 };
pub const SMALL: Preset = Preset { room: 0.5, damp: 0.7, pre_delay: 0.0 };

const COMBS: [usize; 8] = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const ALLPASSES: [usize; 4] = [556, 441, 341, 225];
/// The right side's delays are this much longer (at 44.1 kHz): the stereo spread.
const STEREO_SPREAD: usize = 23;

/// Freeverb's 44.1 kHz delays at another sample rate, rounded (as dsp-fx.ts `freeverbTunings`).
fn tuning(n: usize, rate: u32) -> usize {
    ((n as f64 * rate as f64 / 44100.0).round() as usize).max(1)
}

struct Comb {
    buf: Vec<f64>,
    pos: usize,
    store: f64,
}

impl Comb {
    fn new(len: usize) -> Self {
        Self { buf: vec![0.0; len], pos: 0, store: 0.0 }
    }

    #[inline]
    fn tick(&mut self, x: f64, feedback: f64, damp1: f64, damp2: f64) -> f64 {
        let out = self.buf[self.pos];
        self.store = out * damp2 + self.store * damp1;
        if self.store.abs() < TINY {
            self.store = 0.0;
        }
        self.buf[self.pos] = x + self.store * feedback;
        self.pos += 1;
        if self.pos == self.buf.len() {
            self.pos = 0;
        }
        out
    }

    fn clear(&mut self) {
        self.buf.iter_mut().for_each(|v| *v = 0.0);
        self.store = 0.0;
    }
}

struct Allpass {
    buf: Vec<f64>,
    pos: usize,
}

impl Allpass {
    fn new(len: usize) -> Self {
        Self { buf: vec![0.0; len], pos: 0 }
    }

    #[inline]
    fn tick(&mut self, x: f64) -> f64 {
        let b = self.buf[self.pos];
        let v = x + b * 0.5;
        self.buf[self.pos] = if v.abs() < TINY { 0.0 } else { v };
        self.pos += 1;
        if self.pos == self.buf.len() {
            self.pos = 0;
        }
        -x + b
    }

    fn clear(&mut self) {
        self.buf.iter_mut().for_each(|v| *v = 0.0);
    }
}

/// Jezar's Freeverb (public domain): eight damped combs in parallel, then
/// four allpasses in series, per side, at full width. Its buffers are made
/// here, once; `tick` never allocates.
pub struct Freeverb {
    comb_l: [Comb; 8],
    comb_r: [Comb; 8],
    ap_l: [Allpass; 4],
    ap_r: [Allpass; 4],
    pre: Vec<f64>,
    pre_pos: usize,
    feedback: f64,
    damp1: f64,
    damp2: f64,
}

impl Freeverb {
    pub fn new(rate: u32, p: Preset) -> Self {
        let pre = (p.pre_delay * rate as f64).round().max(0.0) as usize;
        let damp1 = p.damp * 0.4;
        Self {
            comb_l: std::array::from_fn(|i| Comb::new(tuning(COMBS[i], rate))),
            comb_r: std::array::from_fn(|i| Comb::new(tuning(COMBS[i] + STEREO_SPREAD, rate))),
            ap_l: std::array::from_fn(|i| Allpass::new(tuning(ALLPASSES[i], rate))),
            ap_r: std::array::from_fn(|i| Allpass::new(tuning(ALLPASSES[i] + STEREO_SPREAD, rate))),
            pre: vec![0.0; pre],
            pre_pos: 0,
            feedback: p.room * 0.28 + 0.7,
            damp1,
            damp2: 1.0 - damp1,
        }
    }

    /// One frame: the reverb (left, right) of the mono input m = (L + R) / 2,
    /// with Freeverb's input gain (0.03) and wet scale (3).
    #[inline]
    pub fn tick(&mut self, m: f64) -> (f64, f64) {
        let m = if self.pre.is_empty() {
            m
        } else {
            let delayed = self.pre[self.pre_pos];
            self.pre[self.pre_pos] = m;
            self.pre_pos += 1;
            if self.pre_pos == self.pre.len() {
                self.pre_pos = 0;
            }
            delayed
        };
        let input = m * 0.03;
        let (fb, d1, d2) = (self.feedback, self.damp1, self.damp2);
        let (mut l, mut r) = (0.0, 0.0);
        for c in self.comb_l.iter_mut() {
            l += c.tick(input, fb, d1, d2);
        }
        for c in self.comb_r.iter_mut() {
            r += c.tick(input, fb, d1, d2);
        }
        for a in self.ap_l.iter_mut() {
            l = a.tick(l);
        }
        for a in self.ap_r.iter_mut() {
            r = a.tick(r);
        }
        (3.0 * l, 3.0 * r)
    }

    fn clear(&mut self) {
        self.comb_l.iter_mut().chain(self.comb_r.iter_mut()).for_each(Comb::clear);
        self.ap_l.iter_mut().chain(self.ap_r.iter_mut()).for_each(Allpass::clear);
        self.pre.iter_mut().for_each(|v| *v = 0.0);
    }
}

// ── the effects ──────────────────────────────────────────────────────────────

/// Web Audio's StereoPannerNode for a stereo input (the spec's equal-power
/// panning): one side is turned down and moved into the other.
#[inline]
pub fn pan_stereo(l: f64, r: f64, p: f64) -> (f64, f64) {
    let p = p.clamp(-1.0, 1.0);
    if p <= 0.0 {
        let x = (p + 1.0) * PI / 2.0;
        (l + r * x.cos(), r * x.sin())
    } else {
        let x = p * PI / 2.0;
        (l * x.cos(), r + l * x.sin())
    }
}

fn butterworth(kind: Kind, f0: f64, rate: f64) -> Coefs {
    coefficients(kind, f0, 0.0, BUTTERWORTH_Q, rate)
}

fn lofi_coefs(a: f64, rate: f64) -> (Coefs, Coefs) {
    (butterworth(Kind::HighPass, 120.0 + 280.0 * a, rate), butterworth(Kind::LowPass, 9000.0 - 6000.0 * a, rate))
}

fn nextroom_coefs(a: f64, rate: f64) -> Coefs {
    butterworth(Kind::LowPass, 1200.0 - 850.0 * a, rate)
}

/// A filter that ran away (it cannot, but a NaN must never stick) starts over.
fn sane(states: &mut [BiquadState]) {
    for s in states.iter_mut() {
        if !s.z1.is_finite() || !s.z2.is_finite() {
            *s = BiquadState::default();
        }
    }
}

/// One effect with its own state.
enum Proc {
    Off,
    EightD { phase: f64, verb: Box<Freeverb> },
    Hall { verb: Box<Freeverb> },
    Wide,
    Karaoke { lp: Coefs, state: [BiquadState; 1] },
    Lofi { applied: f32, hp: Coefs, lp: Coefs, state: [BiquadState; 4] },
    NextRoom { applied: f32, lp: Coefs, state: [BiquadState; 2], verb: Box<Freeverb> },
}

impl Proc {
    /// Allocates (the reverb's buffers): only from `set` and `with_rate`.
    fn new(mode: Mode, rate: u32, a: f32) -> Self {
        let r = rate as f64;
        let af = a as f64;
        match mode {
            Mode::Off => Proc::Off,
            Mode::EightD => Proc::EightD { phase: 0.0, verb: Box::new(Freeverb::new(rate, ROOM)) },
            Mode::Hall => Proc::Hall { verb: Box::new(Freeverb::new(rate, HALL)) },
            Mode::Wide => Proc::Wide,
            Mode::Karaoke => Proc::Karaoke { lp: butterworth(Kind::LowPass, KARAOKE_LP_HZ, r), state: Default::default() },
            Mode::Lofi => {
                let (hp, lp) = lofi_coefs(af, r);
                Proc::Lofi { applied: a, hp, lp, state: Default::default() }
            }
            Mode::NextRoom => Proc::NextRoom {
                applied: a,
                lp: nextroom_coefs(af, r),
                state: Default::default(),
                verb: Box::new(Freeverb::new(rate, SMALL)),
            },
        }
    }

    /// The filters follow the amount (every FX_STEP frames).
    fn update(&mut self, a: f32, rate: f64) {
        match self {
            Proc::Karaoke { state, .. } => sane(state),
            Proc::Lofi { applied, hp, lp, state } => {
                if *applied != a {
                    (*hp, *lp) = lofi_coefs(a as f64, rate);
                    *applied = a;
                }
                sane(state);
            }
            Proc::NextRoom { applied, lp, state, .. } => {
                if *applied != a {
                    *lp = nextroom_coefs(a as f64, rate);
                    *applied = a;
                }
                sane(state);
            }
            _ => {}
        }
    }

    fn reset_state(&mut self) {
        match self {
            Proc::EightD { verb, .. } | Proc::Hall { verb } => verb.clear(),
            Proc::Karaoke { state, .. } => *state = Default::default(),
            Proc::Lofi { state, .. } => *state = Default::default(),
            Proc::NextRoom { state, verb, .. } => {
                *state = Default::default();
                verb.clear();
            }
            Proc::Off | Proc::Wide => {}
        }
    }

    /// One frame (left, right) at amount `a` (0..1).
    #[inline]
    fn tick(&mut self, l: f64, r: f64, a: f64, rate: f64) -> (f64, f64) {
        match self {
            Proc::Off => (l, r),
            Proc::EightD { phase, verb } => {
                let depth = 0.35 + 0.55 * a;
                let wet = 0.10 + 0.15 * a;
                let (pl, pr) = pan_stereo(l, r, depth * (2.0 * PI * *phase).sin());
                *phase += PAN_HZ / rate;
                if *phase >= 1.0 {
                    *phase -= 1.0;
                }
                let (vl, vr) = verb.tick((l + r) * 0.5);
                (pl + wet * vl, pr + wet * vr)
            }
            Proc::Hall { verb } => {
                let (dry, wet) = (1.0 - 0.25 * a, 0.55 * a);
                let (vl, vr) = verb.tick((l + r) * 0.5);
                (l * dry + wet * vl, r * dry + wet * vr)
            }
            Proc::Wide => {
                let k = 1.0 + 1.2 * a;
                let c = 1.0 / (1.0 + 0.25 * (k - 1.0));
                let (m, s) = ((l + r) * 0.5, (l - r) * 0.5);
                (c * (m + k * s), c * (m - k * s))
            }
            Proc::Karaoke { lp, state } => {
                let (m, s) = ((l + r) * 0.5, (l - r) * 0.5);
                let low = state[0].process(lp, m);
                let wet = 1.4 * a;
                ((1.0 - a) * l + wet * (s + low), (1.0 - a) * r + wet * (low - s))
            }
            Proc::Lofi { hp, lp, state, .. } => {
                let d = 1.0 + 3.0 * a;
                let norm = d.tanh();
                let shape = |x: f64, st: &mut [BiquadState]| {
                    let high = st[0].process(hp, x);
                    let y = st[1].process(lp, high).clamp(-1.0, 1.0);
                    (d * y).tanh() / norm * 0.9
                };
                let (left, right) = state.split_at_mut(2);
                (shape(l, left), shape(r, right))
            }
            Proc::NextRoom { lp, state, verb, .. } => {
                let fl = state[0].process(lp, l);
                let fr = state[1].process(lp, r);
                let wet = 0.25 * a;
                let (vl, vr) = verb.tick((fl + fr) * 0.5);
                (fl + wet * vl, fr + wet * vr)
            }
        }
    }
}

/// The effect stage of the mixer, on interleaved stereo.
pub struct Effects {
    rate: u32,
    mode: Mode,
    /// a = amount / 100, smoothed.
    amount: Param,
    cur: Proc,
    /// Effects fading out, each with its weight when the fade began.
    fading: Vec<(Proc, f32)>,
    /// 0 → 1 over FADE_FRAMES after a change of effect: `cur` is weighted by
    /// it, the ones fading out by (1 − fade); equal gain, the weights always sum to 1.
    fade: f32,
}

impl Effects {
    pub fn new(rate: u32) -> Self {
        Self { rate: rate.max(1), mode: Mode::Off, amount: Param::new(0.6), cur: Proc::Off, fading: Vec::with_capacity(MAX_FADING + 1), fade: 1.0 }
    }

    /// The same effect at another sample rate (the device changed): a hard
    /// cut, so the reverb starts empty.
    pub fn with_rate(&self, rate: u32) -> Self {
        let mut fx = Self::new(rate);
        fx.mode = self.mode;
        fx.amount.set(self.amount.goal());
        fx.cur = Proc::new(self.mode, fx.rate, fx.amount.value());
        fx
    }

    /// `amount` is 0..100. A new effect fades in while the old one fades out;
    /// a new amount glides there. The reverb's buffers are made here.
    pub fn set(&mut self, mode: Mode, amount: f64, rate: u32) {
        let a = if amount.is_finite() { (amount.clamp(0.0, 100.0) / 100.0) as f32 } else { 0.6 };
        let rate = rate.max(1);
        if mode == self.mode {
            self.amount.target(a, FX_TAU, rate);
            return;
        }
        if self.passes_through() {
            // Nothing playing depends on the amount yet: the new effect starts at it.
            self.amount.set(a);
        } else {
            self.amount.target(a, FX_TAU, rate);
        }
        // What sounds now keeps its share and fades out from there.
        let t = self.fade;
        self.fading.retain_mut(|(_, w)| {
            *w *= 1.0 - t;
            *w > 1e-4
        });
        let old = std::mem::replace(&mut self.cur, Proc::new(mode, self.rate, self.amount.value()));
        if t > 1e-4 {
            self.fading.push((old, t));
        }
        while self.fading.len() > MAX_FADING {
            // Switched again and again within one fade: the quietest goes.
            if let Some(i) = self.fading.iter().enumerate().min_by(|x, y| x.1 .1.total_cmp(&y.1 .1)).map(|(i, _)| i) {
                self.fading.remove(i);
            }
        }
        self.fade = 0.0;
        self.mode = mode;
    }

    /// Off and no fade under way: the music goes through untouched, and is
    /// not even read.
    pub fn passes_through(&self) -> bool {
        self.mode == Mode::Off && self.fade >= 1.0
    }

    /// A hard cut (a seek, another song): no reverb of before rings on after.
    pub fn reset_state(&mut self) {
        self.cur.reset_state();
        for (p, _) in self.fading.iter_mut() {
            p.reset_state();
        }
    }

    /// In place, on interleaved stereo. Never allocates.
    pub fn process(&mut self, buf: &mut [f32]) {
        if self.passes_through() {
            return;
        }
        let rate = self.rate as f64;
        let step = 1.0 / FADE_FRAMES as f32;
        for block in buf.chunks_mut(FX_STEP * 2) {
            let now = self.amount.value();
            self.cur.update(now, rate);
            if self.fade < 1.0 {
                for (p, _) in self.fading.iter_mut() {
                    p.update(now, rate);
                }
            }
            for frame in block.chunks_exact_mut(2) {
                let a = self.amount.next(0) as f64;
                let (l, r) = (frame[0] as f64, frame[1] as f64);
                let (mut ol, mut or) = self.cur.tick(l, r, a, rate);
                if self.fade < 1.0 {
                    let t = self.fade as f64;
                    ol *= t;
                    or *= t;
                    for (p, w) in self.fading.iter_mut() {
                        let g = *w as f64 * (1.0 - t);
                        let (pl, pr) = p.tick(l, r, a, rate);
                        ol += g * pl;
                        or += g * pr;
                    }
                    self.fade = (self.fade + step).min(1.0);
                }
                // Runaway values never reach the output.
                frame[0] = if ol.is_finite() { ol as f32 } else { 0.0 };
                frame[1] = if or.is_finite() { or as f32 } else { 0.0 };
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const RATE: u32 = 48000;
    const MODES: [Mode; 7] = Mode::ALL;

    /// A cheap, repeatable noise in [−1, 1].
    fn noise(n: usize, seed: u32) -> Vec<f32> {
        let mut s = seed.wrapping_mul(2654435761).max(1);
        (0..n * 2)
            .map(|_| {
                s ^= s << 13;
                s ^= s >> 17;
                s ^= s << 5;
                (s as f64 / u32::MAX as f64 * 2.0 - 1.0) as f32
            })
            .collect()
    }

    fn sine(n: usize, hz: f64, amp: f64, right: f64) -> Vec<f32> {
        (0..n)
            .flat_map(|i| {
                let v = amp * (2.0 * PI * hz * i as f64 / RATE as f64).sin();
                [v as f32, (v * right) as f32]
            })
            .collect()
    }

    fn run(fx: &mut Effects, buf: &mut [f32]) {
        for block in buf.chunks_mut(512 * 2) {
            fx.process(block);
        }
    }

    #[test]
    fn the_names_are_the_settings_names() {
        let names = ["off", "8d", "hall", "wide", "karaoke", "lofi", "nextroom"];
        assert_eq!(FX_MODES, names);
        for (name, mode) in names.iter().zip([Mode::Off, Mode::EightD, Mode::Hall, Mode::Wide, Mode::Karaoke, Mode::Lofi, Mode::NextRoom]) {
            assert_eq!(Mode::parse(name), Some(mode));
        }
        assert_eq!(Mode::parse("8D"), None);
        assert_eq!(Mode::parse(""), None);
    }

    #[test]
    fn off_is_bit_exact() {
        let mut fx = Effects::new(RATE);
        assert!(fx.passes_through());
        let mut buf = noise(4800, 1);
        let original = buf.clone();
        run(&mut fx, &mut buf);
        assert_eq!(buf, original);
        // On, then off again: once the fade is over, untouched again.
        fx.set(Mode::Hall, 80.0, RATE);
        let mut on = noise(9600, 2);
        let before = on.clone();
        run(&mut fx, &mut on);
        assert!(on.iter().zip(&before).any(|(a, b)| (a - b).abs() > 0.01));
        fx.set(Mode::Off, 80.0, RATE);
        assert!(!fx.passes_through());
        let mut fade = noise(FADE_FRAMES, 3);
        run(&mut fx, &mut fade);
        assert!(fx.passes_through());
        let mut buf = noise(4800, 4);
        let original = buf.clone();
        run(&mut fx, &mut buf);
        assert_eq!(buf, original);
        // A change of amount alone while off changes nothing either.
        fx.set(Mode::Off, 10.0, RATE);
        assert!(fx.passes_through());
    }

    #[test]
    fn every_effect_stays_finite_and_bounded_on_loud_input() {
        for mode in MODES {
            for amount in [0.0, 60.0, 100.0] {
                let mut fx = Effects::new(RATE);
                fx.set(mode, amount, RATE);
                let mut loud = noise(RATE as usize, 7);
                loud.extend(sine(RATE as usize, 60.0, 1.0, -1.0));
                loud.extend(sine(RATE as usize / 2, 1000.0, 1.0, 1.0));
                run(&mut fx, &mut loud);
                let max = loud.iter().fold(0f32, |m, v| m.max(v.abs()));
                assert!(loud.iter().all(|v| v.is_finite()), "{mode:?} {amount}");
                assert!(max < 8.0, "{mode:?} {amount}: {max}");
                if amount < 100.0 {
                    continue;
                }
                // And it dies away to silence (no denormal hum, no runaway).
                let mut quiet = vec![0f32; RATE as usize * 8 * 2];
                run(&mut fx, &mut quiet);
                let tail = quiet[quiet.len() - 2048..].iter().fold(0f32, |m, v| m.max(v.abs()));
                assert!(tail < 1e-4, "{mode:?} {amount}: tail {tail}");
            }
        }
    }

    #[test]
    fn switching_effects_does_not_click() {
        // A low sine moves at most ~0.007 a sample; a switch must not add a step.
        let mut fx = Effects::new(RATE);
        let mut buf = sine(RATE as usize * 8, 110.0, 0.5, 0.8);
        let mut out = Vec::with_capacity(buf.len());
        let order = [Mode::EightD, Mode::Hall, Mode::Wide, Mode::Karaoke, Mode::Lofi, Mode::NextRoom, Mode::Off, Mode::Lofi, Mode::Hall, Mode::Off];
        for (i, block) in buf.chunks_mut(512 * 2).enumerate() {
            // Every 2 blocks (inside one fade, so fades pile up) and every 40.
            if i % 40 == 0 || (100..120).contains(&i) && i % 2 == 0 {
                fx.set(order[(i / 2) % order.len()], ((i * 37) % 101) as f64, RATE);
            }
            fx.process(block);
            out.extend_from_slice(block);
        }
        let mut worst = 0f32;
        for ch in 0..2 {
            for i in 1..out.len() / 2 {
                worst = worst.max((out[i * 2 + ch] - out[(i - 1) * 2 + ch]).abs());
            }
        }
        assert!(worst < 0.03, "a step of {worst}");
    }

    #[test]
    fn wide_at_zero_is_the_music_itself() {
        let mut fx = Effects::new(RATE);
        fx.set(Mode::Wide, 0.0, RATE);
        let mut buf = noise(9600, 5);
        let original = buf.clone();
        run(&mut fx, &mut buf);
        for (a, b) in buf.iter().zip(&original) {
            assert!((a - b).abs() < 1e-6);
        }
        // Wider: the side grows, the middle stays (scaled by c).
        let mut fx = Effects::new(RATE);
        fx.set(Mode::Wide, 100.0, RATE);
        let mut buf = [0.6f32, 0.2].repeat(4096);
        run(&mut fx, &mut buf);
        let (k, c) = (2.2f64, 1.0 / 1.3f64);
        let (l, r) = (buf[8190] as f64, buf[8191] as f64);
        assert!((l - c * (0.4 + k * 0.2)).abs() < 1e-5 && (r - c * (0.4 - k * 0.2)).abs() < 1e-5);
    }

    #[test]
    fn karaoke_removes_what_is_in_the_middle() {
        let mut fx = Effects::new(RATE);
        fx.set(Mode::Karaoke, 100.0, RATE);
        let mut buf = sine(RATE as usize, 1000.0, 0.5, 1.0);
        run(&mut fx, &mut buf);
        let rms = |s: &[f32]| (s.iter().map(|v| (*v as f64).powi(2)).sum::<f64>() / s.len() as f64).sqrt();
        let cut = |buf: &[f32]| 20.0 * (rms(&buf[RATE as usize..]) / (0.5 / 2f64.sqrt())).log10();
        // At 1 kHz what is left is the bass path (LP200 of the middle, ·1.4):
        // 1.4 / √(1 + (1000/200)⁴), −25 dB, as the formula has it.
        let want = 20.0 * (1.4 / (1.0 + 5f64.powi(4)).sqrt()).log10();
        assert!((cut(&buf) - want).abs() < 0.5, "{:.2} dB, want {want:.2}", cut(&buf));
        // From 2 kHz up, the middle is gone by more than 30 dB.
        let mut fx = Effects::new(RATE);
        fx.set(Mode::Karaoke, 100.0, RATE);
        let mut buf = sine(RATE as usize * 2, 2000.0, 0.5, 1.0);
        run(&mut fx, &mut buf);
        assert!(cut(&buf) < -30.0, "only {:.1} dB", cut(&buf));
        // A side-only (L = −R) tone stays.
        let mut fx = Effects::new(RATE);
        fx.set(Mode::Karaoke, 100.0, RATE);
        let mut side = sine(RATE as usize, 1000.0, 0.5, -1.0);
        run(&mut fx, &mut side);
        assert!(rms(&side[RATE as usize..]) > 0.3);
    }

    #[test]
    fn eight_d_pans_along_the_formula() {
        let mut fx = Effects::new(RATE);
        fx.set(Mode::EightD, 60.0, RATE);
        // L = −R: the mono input of the reverb is 0, so only the panner is heard.
        let n = RATE as usize * 9;
        let mut buf = [0.5f32, -0.5].repeat(n);
        run(&mut fx, &mut buf);
        let depth = 0.35 + 0.55 * 0.6f32 as f64;
        for i in (FADE_FRAMES..n).step_by(997) {
            let p = depth * (2.0 * PI * 0.12 * i as f64 / RATE as f64).sin();
            let (x, left) = if p <= 0.0 { (p + 1.0, true) } else { (p, false) };
            let (gl, gr) = ((x * PI / 2.0).cos(), (x * PI / 2.0).sin());
            let (l, r) = if left { (0.5 - 0.5 * gl, -0.5 * gr) } else { (0.5 * gl, -0.5 + 0.5 * gr) };
            assert!((buf[i * 2] as f64 - l).abs() < 1e-5, "frame {i}: {} vs {l}", buf[i * 2]);
            assert!((buf[i * 2 + 1] as f64 - r).abs() < 1e-5, "frame {i}: {} vs {r}", buf[i * 2 + 1]);
        }
        // Centre, hard left and hard right of the panner itself.
        assert_eq!(pan_stereo(0.3, 0.7, 0.0), (0.3 + 0.7 * (PI / 2.0).cos(), 0.7));
        let (l, r) = pan_stereo(0.3, 0.7, -1.0);
        assert!((l - 1.0).abs() < 1e-12 && r.abs() < 1e-12);
        let (l, r) = pan_stereo(0.3, 0.7, 1.0);
        assert!(l.abs() < 1e-12 && (r - 1.0).abs() < 1e-12);
    }

    /// The first nonzero samples of the ROOM reverb's impulse response at
    /// 48 kHz (unit impulse on m; the 0.03 and ·3 included), for checking
    /// against dsp-fx.ts `freeverbImpulse`.
    const ROOM_48K: [(usize, f64, f64); 8] = [
        (1215, 0.09, 0.0),
        (1240, 0.0, 0.09),
        (1293, 0.09, 0.0),
        (1318, 0.0, 0.09),
        (1390, 0.09, 0.0),
        (1415, 0.0, 0.09),
        (1460, -0.09, 0.0),
        (1476, 0.09, 0.0),
    ];

    #[test]
    fn the_reverb_matches_freeverb() {
        assert_eq!(tuning(1116, 48000), 1215);
        assert_eq!(tuning(1116 + 23, 48000), 1240);
        assert_eq!(tuning(225, 44100), 225);
        let mut verb = Freeverb::new(48000, ROOM);
        let mut found = Vec::new();
        let mut energy = 0.0;
        for n in 0..48000 {
            let (l, r) = verb.tick(if n == 0 { 1.0 } else { 0.0 });
            energy += l * l + r * r;
            for (at, wl, wr) in ROOM_48K_LATER {
                if n == at {
                    assert!((l - wl).abs() < 1e-12 && (r - wr).abs() < 1e-12, "{n}: {l}, {r}");
                }
            }
            if (l != 0.0 || r != 0.0) && found.len() < 8 {
                found.push((n, l, r));
            }
        }
        for ((n, l, r), (wn, wl, wr)) in found.iter().zip(ROOM_48K) {
            assert_eq!(*n, wn);
            assert!((l - wl).abs() < 1e-12 && (r - wr).abs() < 1e-12, "{n}: {l}, {r}");
        }
        assert_eq!(found.len(), 8);
        // The tail as a whole (both sides, first second).
        assert!((energy - ROOM_48K_ENERGY).abs() < 1e-9, "{energy}");
        // HALL's pre-delay: nothing for 25 ms + the shortest comb.
        let mut hall = Freeverb::new(48000, HALL);
        let first = (0..4000).find(|n| hall.tick(if *n == 0 { 1.0 } else { 0.0 }) != (0.0, 0.0));
        assert_eq!(first, Some(1200 + 1215));
    }

    /// Σ (L² + R²) of the first 48000 samples of the ROOM impulse response at 48 kHz.
    const ROOM_48K_ENERGY: f64 = 8.181592920828155;
    /// Two points further into the tail (index, L, R), where feedback and damping show.
    const ROOM_48K_LATER: [(usize, f64, f64); 2] = [(4800, -0.01170566563119622, -0.008285937089890482), (24000, -0.0005004022526008777, -0.002737944291856814)];
}
