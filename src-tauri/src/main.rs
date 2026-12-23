// No console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
// The executable is named "Beatra" (Cargo.toml), so is this crate.
#![allow(non_snake_case)]

// libdrm's drmWaitVBlank, replaced for NVIDIA on Wayland (vblank.rs). In the
// executable, not the library: only there does it take libdrm's place.
#[cfg(any(target_os = "linux", test))]
mod vblank;

fn main() {
    // The AppImage: the system's WebKitGTK when it is newer and starts
    // (system_webkit.rs). First of all: it may start this program again in
    // its place, with the system's libraries.
    #[cfg(target_os = "linux")]
    beatra_desktop_lib::system_webkit::choose();

    // Linux with NVIDIA's own driver: WebKitGTK's DMA-BUF renderer draws blank,
    // flickering or garbled windows there. Its other renderer draws them right,
    // but on the CPU, which makes scrolling choppy. WebKitGTK 2.54 draws right
    // with it on Wayland (measured on 2.54.5: GPU compositing, about 18% CPU),
    // so there it stays on; on X11 the window was still blank on 2.54.5.
    // Versions between 2.50.4 and 2.54.5 are untested, so they keep it off.
    // Before anything else starts (no threads yet), and only when not set already.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none()
        && std::path::Path::new("/proc/driver/nvidia/version").exists()
        && !(wayland_session() && webkit_at_least(2, 54))
    {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
    // WebKitGTK's frame pacing at the monitor's rate there too (vblank.rs).
    #[cfg(target_os = "linux")]
    vblank::decide(
        std::path::Path::new("/proc/driver/nvidia/version").exists(),
        wayland_session(),
        webkit_at_least(2, 54),
    );
    beatra_desktop_lib::run()
}

/// The window opens on Wayland: GDK_BACKEND's first choice when it is set,
/// else a Wayland session (GTK's own default order puts Wayland first).
#[cfg(target_os = "linux")]
fn wayland_session() -> bool {
    if let Ok(backend) = std::env::var("GDK_BACKEND") {
        let first = backend.split(',').map(str::trim).find(|b| !b.is_empty()).unwrap_or("");
        if first != "*" && !first.is_empty() {
            return first.eq_ignore_ascii_case("wayland");
        }
    }
    std::env::var_os("WAYLAND_DISPLAY").is_some_and(|v| !v.is_empty())
        || std::env::var("XDG_SESSION_TYPE").is_ok_and(|v| v.eq_ignore_ascii_case("wayland"))
}

/// The WebKitGTK this process runs with (the system's, or the AppImage's
/// own) is at least `major.minor`. Its version functions read constants of
/// the loaded library: callable before GTK starts.
#[cfg(target_os = "linux")]
fn webkit_at_least(major: u32, minor: u32) -> bool {
    // SAFETY: plain getters without arguments, from the library this binary links.
    let (have_major, have_minor) = unsafe { (webkit2gtk::ffi::webkit_get_major_version(), webkit2gtk::ffi::webkit_get_minor_version()) };
    (have_major, have_minor) >= (major, minor)
}
