// No console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
// The executable is named "Beatra" (Cargo.toml), so is this crate.
#![allow(non_snake_case)]

fn main() {
    // Linux with NVIDIA's own driver: WebKitGTK's DMA-BUF renderer draws blank,
    // flickering or garbled windows there. Its other renderer draws them right.
    // Before anything else starts (no threads yet), and only when not set already.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none()
        && std::path::Path::new("/proc/driver/nvidia/version").exists()
    {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
    beatra_desktop_lib::run()
}
