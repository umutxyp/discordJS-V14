//! Linux, NVIDIA on Wayland: WebKitGTK's display link at the monitor's rate.
//!
//! Part of the executable (main.rs), not of the library: the function below
//! must be in the executable's own symbol table to take the place of
//! libdrm's (build.rs exports it).
//!
//! WebKitGTK paces rendering with a "VBlankMonitor" thread in the app's own
//! process (Source/WebKit/UIProcess/glib/DisplayVBlankMonitorDRM.cpp). It opens
//! the monitor's DRM device and blocks in drmWaitVBlank(RELATIVE, 1) once per
//! frame; when the first, non-blocking call (RELATIVE, 0) fails, it falls back
//! to DisplayVBlankMonitorTimer, a fixed 60 Hz sleep. NVIDIA's driver fails
//! that call, so on a 144 or 240 Hz monitor WebKit draws at most 60 frames a
//! second. drmWaitVBlank here takes libdrm's place: it calls libdrm's own
//! first, and only when that fails the way the driver fails (and only for a
//! blocking wait, on NVIDIA under Wayland with WebKitGTK 2.54 or newer) it
//! waits itself: until the next tick of a clock running at the rate of the
//! CRTC's current mode, read through libdrm. Everywhere else it is libdrm's
//! function and nothing more. BEATRA_NO_VBLANK_FIX=1 turns it off.

// The pure parts are tested on every system; the rest runs on Linux only.
#![cfg_attr(not(target_os = "linux"), allow(dead_code))]

use std::ffi::{c_char, c_int, c_long, c_uint, c_ulong};

// ── xf86drm.h and xf86drmMode.h (libdrm), as declared there ─────────────────
// Sizes are checked in the tests. Fields this file never reads are kept for
// the layout.

const DRM_VBLANK_RELATIVE: c_uint = 0x1;
const DRM_VBLANK_HIGH_CRTC_MASK: c_uint = 0x0000_003e;
const DRM_VBLANK_HIGH_CRTC_SHIFT: c_uint = 1;
const DRM_VBLANK_EVENT: c_uint = 0x0400_0000;
const DRM_VBLANK_FLIP: c_uint = 0x0800_0000;
const DRM_VBLANK_NEXTONMISS: c_uint = 0x1000_0000;
const DRM_VBLANK_SECONDARY: c_uint = 0x2000_0000;
const DRM_VBLANK_SIGNAL: c_uint = 0x4000_0000;
// drm_mode.h
const DRM_MODE_FLAG_INTERLACE: u32 = 1 << 4;
const DRM_MODE_FLAG_DBLSCAN: u32 = 1 << 5;

/// drmVBlankReq. `kind` is drmVBlankSeqType, a C enum (int-sized).
#[allow(dead_code)]
#[repr(C)]
#[derive(Clone, Copy)]
pub struct DrmVBlankReq {
    kind: c_uint,
    sequence: c_uint,
    signal: c_ulong,
}

/// drmVBlankReply.
#[allow(dead_code)]
#[repr(C)]
#[derive(Clone, Copy)]
pub struct DrmVBlankReply {
    kind: c_uint,
    sequence: c_uint,
    tval_sec: c_long,
    tval_usec: c_long,
}

/// drmVBlank.
#[allow(dead_code)]
#[repr(C)]
pub union DrmVBlank {
    request: DrmVBlankReq,
    reply: DrmVBlankReply,
}

/// drmModeRes.
#[allow(dead_code)]
#[repr(C)]
struct DrmModeRes {
    count_fbs: c_int,
    fbs: *mut u32,
    count_crtcs: c_int,
    crtcs: *mut u32,
    count_connectors: c_int,
    connectors: *mut u32,
    count_encoders: c_int,
    encoders: *mut u32,
    min_width: u32,
    max_width: u32,
    min_height: u32,
    max_height: u32,
}

/// drmModeModeInfo.
#[allow(dead_code)]
#[repr(C)]
#[derive(Clone, Copy)]
struct DrmModeModeInfo {
    clock: u32,
    hdisplay: u16,
    hsync_start: u16,
    hsync_end: u16,
    htotal: u16,
    hskew: u16,
    vdisplay: u16,
    vsync_start: u16,
    vsync_end: u16,
    vtotal: u16,
    vscan: u16,
    vrefresh: u32,
    flags: u32,
    kind: u32,
    name: [c_char; 32],
}

/// drmModeCrtc.
#[allow(dead_code)]
#[repr(C)]
struct DrmModeCrtc {
    crtc_id: u32,
    buffer_id: u32,
    x: u32,
    y: u32,
    width: u32,
    height: u32,
    mode_valid: c_int,
    mode: DrmModeModeInfo,
    gamma_size: c_int,
}

// ── The pure parts ───────────────────────────────────────────────────────────

/// The CRTC a request is for (its index in drmModeGetResources' list), read
/// from its type as the kernel reads it (drm_wait_vblank_ioctl).
fn crtc_index(kind: c_uint) -> usize {
    let high = (kind & DRM_VBLANK_HIGH_CRTC_MASK) >> DRM_VBLANK_HIGH_CRTC_SHIFT;
    if high != 0 {
        high as usize
    } else if kind & DRM_VBLANK_SECONDARY != 0 {
        1
    } else {
        0
    }
}

/// A blocking wait: WebKit's kind. Events, signals and flips are left to the driver.
fn blocking(kind: c_uint) -> bool {
    kind & (DRM_VBLANK_EVENT | DRM_VBLANK_SIGNAL | DRM_VBLANK_FLIP) == 0
}

/// How long one refresh of a mode lasts, in nanoseconds, from its timings
/// (pixel clock in kHz, total pixels per line and lines per frame), as the
/// kernel's drm_mode_vrefresh counts it but without rounding to whole hertz.
/// None for timings that are missing or outside 20–1000 Hz.
fn refresh_period_ns(clock_khz: u32, htotal: u16, vtotal: u16, vscan: u16, flags: u32) -> Option<u64> {
    if clock_khz == 0 || htotal == 0 || vtotal == 0 {
        return None;
    }
    // One frame: htotal × vtotal pixels at clock_khz × 1000 pixels a second.
    let mut num = u128::from(htotal) * u128::from(vtotal) * 1_000_000;
    let mut den = u128::from(clock_khz);
    if flags & DRM_MODE_FLAG_INTERLACE != 0 {
        den *= 2;
    }
    if flags & DRM_MODE_FLAG_DBLSCAN != 0 {
        num *= 2;
    }
    if vscan > 1 {
        num *= u128::from(vscan);
    }
    let period = (num + den / 2) / den;
    (1_000_000..=50_000_000).contains(&period).then_some(period as u64)
}

/// The emulated vblank counter: vblank number `base_seq` at `base_ns`
/// (CLOCK_MONOTONIC), one more every `period_ns`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Clock {
    base_ns: u64,
    base_seq: u64,
    period_ns: u64,
}

impl Clock {
    fn new(now_ns: u64, period_ns: u64) -> Self {
        Clock { base_ns: now_ns, base_seq: 0, period_ns: period_ns.max(1) }
    }

    /// The last vblank at or before `now_ns`.
    fn current(&self, now_ns: u64) -> u64 {
        self.base_seq + now_ns.saturating_sub(self.base_ns) / self.period_ns
    }

    /// When vblank `seq` (not before base_seq) happens.
    fn time_of(&self, seq: u64) -> u64 {
        self.base_ns + seq.saturating_sub(self.base_seq) * self.period_ns
    }

    /// A new refresh rate (the mode changed): the count goes on from the
    /// last vblank, never backwards.
    fn set_period(&mut self, now_ns: u64, period_ns: u64) {
        let period_ns = period_ns.max(1);
        if period_ns != self.period_ns {
            let seq = self.current(now_ns);
            self.base_ns = self.time_of(seq);
            self.base_seq = seq;
            self.period_ns = period_ns;
        }
    }

    /// The vblank a request waits for, and when it happens: as the kernel
    /// does it, relative (that many vblanks after the last one; 0 answers at
    /// once) or absolute (that number in the 32-bit count; one already passed
    /// answers at once, or with NEXTONMISS waits for the next). Never more
    /// than about a second ahead.
    fn target(&self, kind: c_uint, sequence: c_uint, now_ns: u64) -> (u64, u64) {
        let current = self.current(now_ns);
        let wanted = if kind & DRM_VBLANK_RELATIVE != 0 {
            current + u64::from(sequence)
        } else {
            let current32 = current as u32;
            // The kernel's vblank_passed(): within 2^23 behind counts as passed.
            if current32.wrapping_sub(sequence) <= 1 << 23 {
                if kind & DRM_VBLANK_NEXTONMISS != 0 {
                    current + 1
                } else {
                    current
                }
            } else {
                current + u64::from(sequence.wrapping_sub(current32))
            }
        };
        let most = current + (1_000_000_000 / self.period_ns).max(1);
        let wanted = wanted.min(most);
        (wanted, self.time_of(wanted))
    }
}

/// The reply for vblank `seq` at `at_ns`, as libdrm leaves it (RELATIVE cleared).
fn reply(kind: c_uint, seq: u64, at_ns: u64) -> DrmVBlankReply {
    DrmVBlankReply {
        kind: kind & !DRM_VBLANK_RELATIVE,
        sequence: seq as c_uint,
        tval_sec: (at_ns / 1_000_000_000) as c_long,
        tval_usec: ((at_ns % 1_000_000_000) / 1000) as c_long,
    }
}

// ── Linux ────────────────────────────────────────────────────────────────────

#[cfg(target_os = "linux")]
pub use linux::decide;

#[cfg(target_os = "linux")]
mod linux {
    use std::ffi::{c_int, c_void, CStr};
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Mutex, Once, OnceLock, PoisonError};

    use super::*;

    type WaitVBlank = unsafe extern "C" fn(c_int, *mut DrmVBlank) -> c_int;
    type GetResources = unsafe extern "C" fn(c_int) -> *mut DrmModeRes;
    type FreeResources = unsafe extern "C" fn(*mut DrmModeRes);
    type GetCrtc = unsafe extern "C" fn(c_int, u32) -> *mut DrmModeCrtc;
    type FreeCrtc = unsafe extern "C" fn(*mut DrmModeCrtc);

    /// libdrm's functions.
    struct Drm {
        wait: WaitVBlank,
        mode: Option<(GetResources, FreeResources, GetCrtc, FreeCrtc)>,
    }

    /// The mode is read again this often, to follow a change of refresh rate.
    const RECHECK_NS: u64 = 2_000_000_000;

    /// main() decided the conditions hold (NVIDIA, Wayland, WebKitGTK 2.54+, not turned off).
    static ENABLED: AtomicBool = AtomicBool::new(false);
    static OFF_REASON: OnceLock<&'static str> = OnceLock::new();
    /// The driver failed once: waits are emulated from then on.
    static EMULATING: AtomicBool = AtomicBool::new(false);
    static LOGGED: Once = Once::new();
    /// One clock per (device, CRTC index); the time its mode was last read.
    static CLOCKS: Mutex<Vec<(c_int, usize, Clock, u64)>> = Mutex::new(Vec::new());

    /// Called from main() before any thread starts, with what it found.
    pub fn decide(nvidia: bool, wayland: bool, webkit_2_54: bool) {
        let opted_out = std::env::var_os("BEATRA_NO_VBLANK_FIX").is_some_and(|v| !v.is_empty() && v != "0");
        let reason = if opted_out {
            "BEATRA_NO_VBLANK_FIX"
        } else if !nvidia {
            "not NVIDIA"
        } else if !wayland {
            "not Wayland"
        } else if !webkit_2_54 {
            "WebKitGTK older than 2.54"
        } else {
            ENABLED.store(true, Ordering::Relaxed);
            return;
        };
        let _ = OFF_REASON.set(reason);
    }

    fn log_once(text: impl FnOnce() -> String) {
        LOGGED.call_once(|| log::info!("{}", text()));
    }

    fn drm() -> Option<&'static Drm> {
        static DRM: OnceLock<Option<Drm>> = OnceLock::new();
        DRM.get_or_init(|| {
            fn symbol(handle: *mut c_void, name: &CStr) -> *mut c_void {
                // SAFETY: a lookup in the libraries already loaded; null when absent.
                unsafe { libc::dlsym(handle, name.as_ptr()) }
            }
            let wait = symbol(libc::RTLD_NEXT, c"drmWaitVBlank");
            if wait.is_null() || wait as usize == drmWaitVBlank as WaitVBlank as usize {
                return None;
            }
            let mode = [
                symbol(libc::RTLD_DEFAULT, c"drmModeGetResources"),
                symbol(libc::RTLD_DEFAULT, c"drmModeFreeResources"),
                symbol(libc::RTLD_DEFAULT, c"drmModeGetCrtc"),
                symbol(libc::RTLD_DEFAULT, c"drmModeFreeCrtc"),
            ];
            // SAFETY: each pointer is the libdrm function of that name, whose
            // C signature the types above copy from xf86drm.h / xf86drmMode.h.
            unsafe {
                Some(Drm {
                    wait: std::mem::transmute::<*mut c_void, WaitVBlank>(wait),
                    mode: (!mode.iter().any(|p| p.is_null())).then(|| {
                        (
                            std::mem::transmute::<*mut c_void, GetResources>(mode[0]),
                            std::mem::transmute::<*mut c_void, FreeResources>(mode[1]),
                            std::mem::transmute::<*mut c_void, GetCrtc>(mode[2]),
                            std::mem::transmute::<*mut c_void, FreeCrtc>(mode[3]),
                        )
                    }),
                })
            }
        })
        .as_ref()
    }

    fn errno() -> c_int {
        std::io::Error::last_os_error().raw_os_error().unwrap_or(0)
    }

    fn set_errno(value: c_int) {
        // SAFETY: glibc's thread-local errno.
        unsafe { *libc::__errno_location() = value };
    }

    fn monotonic_ns() -> Option<u64> {
        // SAFETY: clock_gettime writes the timespec it is given.
        let mut ts: libc::timespec = unsafe { std::mem::zeroed() };
        if unsafe { libc::clock_gettime(libc::CLOCK_MONOTONIC, &mut ts) } != 0 {
            return None;
        }
        Some(u64::try_from(ts.tv_sec).ok()? * 1_000_000_000 + u64::try_from(ts.tv_nsec).ok()?)
    }

    fn sleep_until(at_ns: u64) {
        // SAFETY: a zeroed timespec with its two fields set, slept on until then.
        let mut ts: libc::timespec = unsafe { std::mem::zeroed() };
        ts.tv_sec = (at_ns / 1_000_000_000) as libc::time_t;
        ts.tv_nsec = (at_ns % 1_000_000_000) as libc::c_long;
        loop {
            let r = unsafe { libc::clock_nanosleep(libc::CLOCK_MONOTONIC, libc::TIMER_ABSTIME, &ts, std::ptr::null_mut()) };
            if r != libc::EINTR {
                break;
            }
        }
    }

    /// The refresh period of CRTC number `index` on `fd`, from its current mode.
    fn read_period(drm: &Drm, fd: c_int, index: usize) -> Option<u64> {
        let (get_resources, free_resources, get_crtc, free_crtc) = drm.mode?;
        // SAFETY: libdrm's functions; each object is read only while held and
        // freed once with its own free function.
        unsafe {
            let res = get_resources(fd);
            if res.is_null() {
                return None;
            }
            let count = usize::try_from((*res).count_crtcs).unwrap_or(0);
            let id = if index < count && !(*res).crtcs.is_null() { Some(*(*res).crtcs.add(index)) } else { None };
            free_resources(res);
            let crtc = get_crtc(fd, id?);
            if crtc.is_null() {
                return None;
            }
            let (valid, mode) = ((*crtc).mode_valid != 0, (*crtc).mode);
            free_crtc(crtc);
            if !valid {
                return None;
            }
            refresh_period_ns(mode.clock, mode.htotal, mode.vtotal, mode.vscan, mode.flags)
        }
    }

    /// Waits as the request asks on the emulated clock and fills the reply.
    /// None when the refresh rate cannot be read (nothing is written then).
    ///
    /// SAFETY: `vbl` points to a drmVBlank the caller owns.
    unsafe fn emulate(drm: &Drm, fd: c_int, vbl: *mut DrmVBlank, request: DrmVBlankReq) -> Option<u64> {
        let index = crtc_index(request.kind);
        let now = monotonic_ns()?;
        let (seq, at, period) = {
            let mut clocks = CLOCKS.lock().unwrap_or_else(PoisonError::into_inner);
            let slot = clocks.iter().position(|(f, i, _, _)| *f == fd && *i == index);
            match slot {
                Some(i) => {
                    if now.saturating_sub(clocks[i].3) >= RECHECK_NS {
                        if let Some(period) = read_period(drm, fd, index) {
                            clocks[i].2.set_period(now, period);
                        }
                        clocks[i].3 = now;
                    }
                }
                None => {
                    let period = read_period(drm, fd, index)?;
                    clocks.push((fd, index, Clock::new(now, period), now));
                }
            }
            let i = slot.unwrap_or(clocks.len() - 1);
            let clock = clocks[i].2;
            let (seq, at) = clock.target(request.kind, request.sequence, now);
            (seq, at, clock.period_ns)
        };
        if at > now {
            sleep_until(at);
        }
        (*vbl).reply = reply(request.kind, seq, at);
        Some(period)
    }

    /// libdrm's drmWaitVBlank, in its place for the whole process (exported
    /// from the executable: build.rs). See the module's description.
    ///
    /// # Safety
    ///
    /// As libdrm's: `vbl` points to a valid drmVBlank.
    #[no_mangle]
    pub unsafe extern "C" fn drmWaitVBlank(fd: c_int, vbl: *mut DrmVBlank) -> c_int {
        let Some(drm) = drm() else {
            set_errno(libc::ENOSYS);
            return -1;
        };
        if vbl.is_null() || !ENABLED.load(Ordering::Relaxed) {
            if let Some(reason) = OFF_REASON.get() {
                log_once(|| format!("vblank: off ({reason})"));
            }
            return (drm.wait)(fd, vbl);
        }
        let request = (*vbl).request;
        let blocking = blocking(request.kind);
        if blocking && EMULATING.load(Ordering::Relaxed) && emulate(drm, fd, vbl, request).is_some() {
            return 0;
        }
        let ret = (drm.wait)(fd, vbl);
        if ret == 0 {
            log_once(|| "vblank: driver ok".to_string());
            return 0;
        }
        let error = errno();
        // How a driver without vblank support answers (EOPNOTSUPP from the
        // kernel's DRM core, EINVAL from a driver that refuses the CRTC);
        // EPERM (screen off), EBUSY and the rest stay WebKit's to handle.
        if blocking && matches!(error, libc::EOPNOTSUPP | libc::EINVAL | libc::ENOTTY | libc::ENOSYS) {
            // libdrm has changed the request (and the failed ioctl may have).
            (*vbl).request = request;
            if let Some(period) = emulate(drm, fd, vbl, request) {
                EMULATING.store(true, Ordering::Relaxed);
                log_once(|| format!("vblank: emulated at {:.2} Hz (the driver's failed: errno {error})", 1e9 / period as f64));
                return 0;
            }
            (*vbl).request = request;
            log_once(|| format!("vblank: off (the driver's failed, errno {error}, and the refresh rate could not be read)"));
        }
        set_errno(error);
        ret
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The structures match libdrm's on the 64-bit Linux systems Beatra ships
    /// for (only there: Windows' C long has 32 bits, and libdrm is Linux's).
    #[test]
    #[cfg(all(target_os = "linux", target_pointer_width = "64"))]
    fn structures_match_libdrm() {
        use std::mem::{align_of, size_of};
        assert_eq!(size_of::<DrmVBlankReq>(), 16);
        assert_eq!(size_of::<DrmVBlankReply>(), 24);
        assert_eq!(size_of::<DrmVBlank>(), 24);
        assert_eq!(align_of::<DrmVBlank>(), 8);
        assert_eq!(size_of::<DrmModeModeInfo>(), 68);
        assert_eq!(size_of::<DrmModeCrtc>(), 100);
        assert_eq!(std::mem::offset_of!(DrmModeCrtc, mode), 28);
        assert_eq!(std::mem::offset_of!(DrmModeModeInfo, htotal), 10);
        assert_eq!(std::mem::offset_of!(DrmModeModeInfo, vtotal), 20);
        assert_eq!(std::mem::offset_of!(DrmModeModeInfo, vscan), 22);
        assert_eq!(std::mem::offset_of!(DrmModeModeInfo, flags), 28);
        assert_eq!(size_of::<DrmModeRes>(), 80);
        assert_eq!(std::mem::offset_of!(DrmModeRes, count_crtcs), 16);
        assert_eq!(std::mem::offset_of!(DrmModeRes, crtcs), 24);
        assert_eq!(std::mem::offset_of!(DrmVBlankReply, tval_sec), 8);
    }

    #[test]
    fn the_crtc_comes_from_the_type_bits() {
        assert_eq!(crtc_index(DRM_VBLANK_RELATIVE), 0);
        assert_eq!(crtc_index(DRM_VBLANK_RELATIVE | DRM_VBLANK_SECONDARY), 1);
        // WebKit's crtcBitmaskForIndex for index 2 and 5.
        assert_eq!(crtc_index(DRM_VBLANK_RELATIVE | ((2 << DRM_VBLANK_HIGH_CRTC_SHIFT) & DRM_VBLANK_HIGH_CRTC_MASK)), 2);
        assert_eq!(crtc_index((5 << DRM_VBLANK_HIGH_CRTC_SHIFT) & DRM_VBLANK_HIGH_CRTC_MASK), 5);
        assert!(blocking(DRM_VBLANK_RELATIVE | DRM_VBLANK_SECONDARY));
        assert!(!blocking(DRM_VBLANK_RELATIVE | DRM_VBLANK_EVENT));
        assert!(!blocking(DRM_VBLANK_SIGNAL));
    }

    #[test]
    fn refresh_rates_from_mode_timings() {
        // CEA 1080p60: 148.5 MHz, 2200 × 1125.
        assert_eq!(refresh_period_ns(148_500, 2200, 1125, 0, 0), Some(16_666_667));
        // 1080p at 59.94: 148.352 MHz.
        let p = refresh_period_ns(148_352, 2200, 1125, 0, 0).unwrap();
        assert!((1e9 / p as f64 - 59.94).abs() < 0.01);
        // 2560×1440 at 239.96 Hz with reduced blanking (CVT-RB v2 style timings).
        let p = refresh_period_ns(938_510, 2640, 1481, 0, 0).unwrap();
        assert!((1e9 / p as f64 - 240.0).abs() < 0.1, "{}", 1e9 / p as f64);
        // 1080p at 144 Hz.
        let p = refresh_period_ns(325_080, 2080, 1085, 0, 0).unwrap();
        assert!((1e9 / p as f64 - 144.0).abs() < 0.1);
        // Interlaced: twice the fields; double scan and vscan: fewer.
        assert_eq!(refresh_period_ns(74_250, 2200, 1125, 0, DRM_MODE_FLAG_INTERLACE), Some(16_666_667));
        assert_eq!(refresh_period_ns(148_500, 1100, 1125, 0, DRM_MODE_FLAG_DBLSCAN), Some(16_666_667));
        assert_eq!(refresh_period_ns(148_500, 1100, 1125, 2, 0), Some(16_666_667));
        assert_eq!(refresh_period_ns(148_500, 1100, 1125, 1, 0), Some(8_333_333));
        // Missing or absurd timings.
        assert_eq!(refresh_period_ns(0, 2200, 1125, 0, 0), None);
        assert_eq!(refresh_period_ns(148_500, 0, 1125, 0, 0), None);
        assert_eq!(refresh_period_ns(148_500, 2200, 0, 0, 0), None);
        assert_eq!(refresh_period_ns(1, 2200, 1125, 0, 0), None);
        assert_eq!(refresh_period_ns(u32::MAX, 10, 10, 0, 0), None);
    }

    const P: u64 = 4_166_667; // 240 Hz

    #[test]
    fn relative_waits_land_on_the_next_ticks() {
        let start = 1_000_000_000_000;
        let clock = Clock::new(start, P);
        // At the very start: vblank 0 has just happened.
        assert_eq!(clock.target(DRM_VBLANK_RELATIVE, 0, start), (0, start));
        assert_eq!(clock.target(DRM_VBLANK_RELATIVE, 1, start), (1, start + P));
        // Part-way through a refresh: the next one, not a full period later.
        let now = start + 10 * P + P / 3;
        assert_eq!(clock.target(DRM_VBLANK_RELATIVE, 0, now), (10, start + 10 * P));
        assert_eq!(clock.target(DRM_VBLANK_RELATIVE, 1, now), (11, start + 11 * P));
        assert_eq!(clock.target(DRM_VBLANK_RELATIVE, 3, now), (13, start + 13 * P));
        // Exactly on a tick: that tick is the current one.
        assert_eq!(clock.target(DRM_VBLANK_RELATIVE, 1, start + 5 * P), (6, start + 6 * P));
        // A time before the clock started (cannot happen) counts as its start.
        assert_eq!(clock.target(DRM_VBLANK_RELATIVE, 1, start - 5), (1, start + P));
        // Never more than about a second ahead.
        let (seq, at) = clock.target(DRM_VBLANK_RELATIVE, 100_000, start);
        assert_eq!(seq, 1_000_000_000 / P);
        assert!(at - start <= 1_000_000_000);
    }

    #[test]
    fn absolute_waits_follow_the_kernel() {
        let start = 7_000_000_000;
        let clock = Clock::new(start, P);
        let now = start + 100 * P + 1;
        // Ahead: wait for it.
        assert_eq!(clock.target(0, 103, now), (103, start + 103 * P));
        // Already passed: at once with the current count, or the next with NEXTONMISS.
        assert_eq!(clock.target(0, 90, now), (100, start + 100 * P));
        assert_eq!(clock.target(0, 100, now), (100, start + 100 * P));
        assert_eq!(clock.target(DRM_VBLANK_NEXTONMISS, 90, now), (101, start + 101 * P));
        assert_eq!(clock.target(DRM_VBLANK_NEXTONMISS, 100, now), (101, start + 101 * P));
    }

    #[test]
    fn the_32_bit_count_wraps() {
        let start = 0;
        let clock = Clock { base_ns: start, base_seq: u64::from(u32::MAX) - 1, period_ns: P };
        // Current is 2^32 - 1 (shown as u32::MAX); 1 in the 32-bit count is two ahead.
        let now = start + P;
        assert_eq!(clock.current(now) as u32, u32::MAX);
        let (seq, at) = clock.target(0, 1, now);
        assert_eq!(seq as u32, 1);
        assert_eq!(at, start + 3 * P);
        let r = reply(DRM_VBLANK_RELATIVE | DRM_VBLANK_SECONDARY, seq, at);
        assert_eq!(r.sequence, 1);
        assert_eq!(r.kind, DRM_VBLANK_SECONDARY);
    }

    #[test]
    fn a_new_rate_keeps_the_count_going() {
        let start = 1_000_000_000;
        let mut clock = Clock::new(start, 16_666_667);
        let now = start + 30 * 16_666_667 + 5;
        let before = clock.current(now);
        clock.set_period(now, P);
        assert_eq!(clock.current(now), before);
        assert_eq!(clock.time_of(before), start + 30 * 16_666_667);
        assert_eq!(clock.target(DRM_VBLANK_RELATIVE, 1, now), (before + 1, start + 30 * 16_666_667 + P));
        // The same rate again changes nothing.
        let same = clock;
        clock.set_period(now + 3 * P, P);
        assert_eq!(clock, same);
        // Sequences only ever grow.
        let mut last = 0;
        for step in 0..1000u64 {
            let t = now + step * 997_331;
            if step == 500 {
                clock.set_period(t, 6_944_444);
            }
            let (seq, _) = clock.target(DRM_VBLANK_RELATIVE, 0, t);
            assert!(seq >= last);
            last = seq;
        }
    }

    #[test]
    fn replies_carry_monotonic_seconds_and_microseconds() {
        let r = reply(DRM_VBLANK_RELATIVE, 42, 12_345_678_901_234);
        assert_eq!((r.kind, r.sequence, r.tval_sec, r.tval_usec), (0, 42, 12_345, 678_901));
    }
}
