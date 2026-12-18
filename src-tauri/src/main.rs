// No console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
// The executable is named "Beatra" (Cargo.toml), so is this crate.
#![allow(non_snake_case)]

fn main() {
    beatra_desktop_lib::run()
}
