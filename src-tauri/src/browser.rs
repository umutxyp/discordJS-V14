//! Opening links in the person's own web browser.
//!
//! On Windows and macOS the opener plugin does this well. On Linux it hands the
//! link to xdg-open and only learns that xdg-open was *started*, not that a
//! browser came up, so a failure there went unnoticed and the sign-in waited for
//! a browser that never opened. Inside the AppImage that failure is common: the
//! AppImage's start-up points the library path, GTK, GIO, GStreamer, Python and
//! Perl at the copies bundled inside it, xdg-open and the browser inherit all of
//! that, and the browser loads the wrong libraries and quits. So on Linux Beatra
//! starts the launchers itself, with the AppImage's additions taken back out of
//! their environment, and watches whether one of them actually worked.

use std::collections::BTreeMap;

use tauri::AppHandle;

/// Opens an http(s) link in the default browser. Whether a launcher took it;
/// false means the person needs another way there (the sign-in offers the link
/// to copy). Only http and https are ever handed on: callers check the link
/// further (open_external allows a few hosts only).
#[cfg_attr(target_os = "linux", allow(unused_variables))]
pub async fn open(app: &AppHandle, url: &url::Url) -> bool {
    if !matches!(url.scheme(), "http" | "https") {
        return false;
    }
    let url = url.as_str().to_owned();
    // Launchers can take a moment (on Linux, up to LAUNCH_GRACE each): never on the async runtime.
    #[cfg(target_os = "linux")]
    let opened = tauri::async_runtime::spawn_blocking(move || linux::open(&url)).await;
    #[cfg(not(target_os = "linux"))]
    let opened = {
        use tauri_plugin_opener::OpenerExt;
        let app = app.clone();
        tauri::async_runtime::spawn_blocking(move || app.opener().open_url(url, None::<&str>).is_ok()).await
    };
    opened.unwrap_or(false)
}

/// Set only for the AppImage, never by the host: the AppImage runtime's own
/// (APPDIR, APPIMAGE, ARGV0, OWD), AppImageKit's AppRun (PYTHONHOME,
/// PYTHONDONTWRITEBYTECODE; tauri-apps/binary-releases "apprun-old", built from
/// AppImageKit src/AppRun.c), linuxdeploy-plugin-gtk's hook (GTK_DATA_PREFIX,
/// GTK_THEME, GDK_BACKEND=x11 and its path variables) and
/// linuxdeploy-plugin-gstreamer's hook (GST_*). Each of these is overwritten
/// outright there, so no host value survives in them to keep. Variables holding
/// paths are listed too, though the path filtering below would empty them anyway.
// This and the helpers below are used on Linux only (and by the tests everywhere).
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
const APPIMAGE_ONLY: &[&str] = &[
    "APPDIR",
    "APPIMAGE",
    "ARGV0",
    "OWD",
    "PYTHONHOME",
    "PYTHONDONTWRITEBYTECODE",
    "GTK_DATA_PREFIX",
    "GTK_THEME",
    "GDK_BACKEND",
    "GTK_EXE_PREFIX",
    "GTK_PATH",
    "GTK_IM_MODULE_FILE",
    "GDK_PIXBUF_MODULE_FILE",
    "GIO_EXTRA_MODULES",
    "GI_TYPELIB_PATH",
    "GSETTINGS_SCHEMA_DIR",
    "GST_REGISTRY_REUSE_PLUGIN_SCANNER",
    "GST_PLUGIN_PATH_1_0",
    "GST_PLUGIN_SCANNER_1_0",
    "GST_PTP_HELPER_1_0",
];

/// The changes that give a host program (the browser launcher) the environment
/// it would have had without the AppImage.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
#[derive(Debug, Default, PartialEq)]
pub struct HostEnv {
    /// Variables to leave out of the child's environment.
    pub remove: Vec<String>,
    /// Variables to give a new value: path lists with the AppImage's entries taken out.
    pub set: Vec<(String, String)>,
    /// Where to start the child when Beatra itself runs inside the AppImage
    /// (AppRun changes into $APPDIR/usr): the folder the AppImage was started from.
    pub cwd: Option<String>,
}

/// What to change in `vars` (this process's environment) for a host program.
/// Outside an AppImage (no APPDIR or APPIMAGE) nothing: the environment is the
/// person's own. Inside, the AppImage-only variables go, and from every other
/// variable the colon-separated entries inside $APPDIR are dropped. That covers
/// AppRun's PATH, LD_LIBRARY_PATH, XDG_DATA_DIRS, PYTHONPATH, PERLLIB,
/// QT_PLUGIN_PATH and GST_PLUGIN_SYSTEM_PATH(_1_0), which it prepends to the
/// host's values (neither AppRun nor linuxdeploy keeps an *_ORIG copy, so what
/// remains after the filtering is the host's value). A list left empty is
/// removed rather than set empty (an empty entry in PATH or LD_LIBRARY_PATH would
/// mean the current folder). Values that are not valid UTF-8 are left alone.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn host_env(vars: &BTreeMap<String, String>, cwd: Option<&str>) -> HostEnv {
    let appdir = vars.get("APPDIR").map(|d| d.trim_end_matches('/')).filter(|d| !d.is_empty());
    if appdir.is_none() && !vars.contains_key("APPIMAGE") {
        return HostEnv::default();
    }
    let mut env = HostEnv::default();
    for key in vars.keys() {
        if APPIMAGE_ONLY.contains(&key.as_str()) {
            env.remove.push(key.clone());
        }
    }
    let Some(appdir) = appdir else { return env };
    for (key, value) in vars {
        if APPIMAGE_ONLY.contains(&key.as_str()) || !value.split(':').any(|entry| inside(entry, appdir)) {
            continue;
        }
        let kept: Vec<&str> = value.split(':').filter(|entry| !entry.is_empty() && !inside(entry, appdir)).collect();
        if kept.is_empty() {
            env.remove.push(key.clone());
        } else {
            env.set.push((key.clone(), kept.join(":")));
        }
    }
    if cwd.is_some_and(|dir| inside(dir, appdir)) {
        let home = vars.get("OWD").or_else(|| vars.get("HOME")).filter(|d| d.starts_with('/'));
        env.cwd = Some(home.cloned().unwrap_or_else(|| "/".to_string()));
    }
    env
}

/// Whether `path` is `dir` or lies under it (`dir` without a trailing slash).
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn inside(path: &str, dir: &str) -> bool {
    path.strip_prefix(dir).is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
}

/// A desktop program (xdg-mime, update-desktop-database, …) to run with the
/// AppImage's additions taken back out of its environment (see host_env):
/// with the AppImage's libraries it can fail to start at all (exit 127).
#[cfg(target_os = "linux")]
pub fn host_command(program: &str) -> std::process::Command {
    let vars: BTreeMap<String, String> = std::env::vars_os()
        .filter_map(|(k, v)| Some((k.into_string().ok()?, v.into_string().ok()?)))
        .collect();
    let cwd = std::env::current_dir().ok().and_then(|d| d.into_os_string().into_string().ok());
    let host = host_env(&vars, cwd.as_deref());
    let mut cmd = std::process::Command::new(program);
    for key in &host.remove {
        cmd.env_remove(key);
    }
    for (key, value) in &host.set {
        cmd.env(key, value);
    }
    if let Some(dir) = host.cwd.filter(|d| std::path::Path::new(d).is_dir()) {
        cmd.current_dir(dir);
    }
    cmd.stdin(std::process::Stdio::null()).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null());
    cmd
}

#[cfg(target_os = "linux")]
mod linux {
    use std::collections::BTreeMap;
    use std::os::unix::process::CommandExt;
    use std::process::{Child, ExitStatus, Stdio};
    use std::time::{Duration, Instant};

    /// How long to watch each launcher. xdg-open (and gio, kde-open) exits on its
    /// own once the browser has the link; one that fails (no handler, or a browser
    /// that crashed on start) exits nonzero within this time.
    const LAUNCH_GRACE: Duration = Duration::from_millis(3500);

    /// Tries the desktop's launchers in the open crate's order (xdg-open first, so
    /// the desktop's own choice and portals are respected; gio, gnome-open and the
    /// KDE ones after it), each with the host environment. No shell: the link is
    /// one argument, and the open crate keeps it from being read as an option.
    pub fn open(url: &str) -> bool {
        let vars: BTreeMap<String, String> = std::env::vars_os()
            .filter_map(|(k, v)| Some((k.into_string().ok()?, v.into_string().ok()?)))
            .collect();
        let cwd = std::env::current_dir().ok().and_then(|d| d.into_os_string().into_string().ok());
        let host = super::host_env(&vars, cwd.as_deref());

        for mut cmd in open::commands(url) {
            // The program's name only: the arguments hold the link.
            let program = cmd.get_program().to_string_lossy().into_owned();
            for key in &host.remove {
                cmd.env_remove(key);
            }
            for (key, value) in &host.set {
                cmd.env(key, value);
            }
            if let Some(dir) = &host.cwd {
                cmd.current_dir(if std::path::Path::new(dir).is_dir() { dir.as_str() } else { "/" });
            }
            // Its own process group, so a Ctrl+C meant for Beatra (started from a
            // terminal) doesn't take the browser down with it.
            cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).process_group(0);
            let child = match cmd.spawn() {
                Ok(child) => child,
                Err(e) => {
                    if e.kind() != std::io::ErrorKind::NotFound {
                        log::warn!("browser: could not start {program}: {e}");
                    }
                    continue;
                }
            };
            match settle(child) {
                Some(status) if status.success() => return true,
                Some(status) => log::warn!("browser: {program} could not open the link ({status})"),
                // Still busy: it has the link (xdg-open can wait for the browser it started).
                None => return true,
            }
        }
        log::warn!("browser: no launcher could open the link");
        false
    }

    /// The launcher's exit status, or None if it is still running after
    /// LAUNCH_GRACE. A running launcher is never killed (it may be the browser
    /// itself by now); a thread waits for it so it doesn't linger as a zombie.
    fn settle(mut child: Child) -> Option<ExitStatus> {
        let start = Instant::now();
        loop {
            match child.try_wait() {
                Ok(Some(status)) => return Some(status),
                Ok(None) if start.elapsed() < LAUNCH_GRACE => std::thread::sleep(Duration::from_millis(50)),
                // Running, or it cannot be watched: either way it was started, and
                // trying the next launcher could open the page twice.
                _ => {
                    let _ = std::thread::Builder::new()
                        .name("browser-launcher".into())
                        .stack_size(64 * 1024)
                        .spawn(move || {
                            let _ = child.wait();
                        });
                    return None;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const APPDIR: &str = "/tmp/.mount_BeatraAbC123";

    fn env(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
        pairs.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect()
    }

    fn set(host: &HostEnv, key: &str) -> Option<String> {
        host.set.iter().find(|(k, _)| k == key).map(|(_, v)| v.clone())
    }

    /// A .deb/.rpm install, or a development build: nothing is touched.
    #[test]
    fn outside_an_appimage_nothing_changes() {
        let vars = env(&[
            ("PATH", "/usr/local/bin:/usr/bin"),
            ("LD_LIBRARY_PATH", "/opt/lib"),
            ("GDK_BACKEND", "wayland"),
            ("GTK_THEME", "Yaru:dark"),
        ]);
        assert_eq!(host_env(&vars, Some("/home/ana")), HostEnv::default());
    }

    /// The environment the AppImage really starts Beatra with: linuxdeploy's GTK
    /// hook first, then AppRun prepending its folders to what the hook left.
    #[test]
    fn appimage_additions_are_taken_back_out() {
        let a = APPDIR;
        let path = format!("{a}/usr/bin/:{a}/usr/sbin/:{a}/usr/games/:{a}/bin/:{a}/sbin/:/usr/local/bin:/usr/bin");
        let ld = format!("{a}/usr/lib/:{a}/usr/lib/x86_64-linux-gnu/:{a}/lib/:");
        let xdg = format!("{a}/usr/share/:{a}/usr/share:/usr/share:/usr/local/share:/usr/share");
        let schemas = format!("{a}/usr/share/glib-2.0/schemas/:{a}//usr/share/glib-2.0/schemas");
        let gtk_path = format!("{a}//usr/lib/gtk-3.0");
        let pixbuf = format!("{a}//usr/lib/gdk-pixbuf-2.0/2.10.0/loaders.cache");
        let gst = format!("{a}/usr/lib/gstreamer-1.0:{a}/usr/lib/gstreamer-1.0");
        let pythonpath = format!("{a}/usr/share/pyshared/:/home/ana/py");
        let vars = env(&[
            ("APPDIR", a),
            ("APPIMAGE", "/home/ana/Beatra.AppImage"),
            ("ARGV0", "./Beatra.AppImage"),
            ("OWD", "/home/ana/Downloads"),
            ("HOME", "/home/ana"),
            ("PATH", &path),
            ("LD_LIBRARY_PATH", &ld),
            ("XDG_DATA_DIRS", &xdg),
            ("GSETTINGS_SCHEMA_DIR", &schemas),
            ("GTK_PATH", &gtk_path),
            ("GDK_PIXBUF_MODULE_FILE", &pixbuf),
            ("GDK_BACKEND", "x11"),
            ("GTK_THEME", "Adwaita:dark"),
            ("PYTHONHOME", &format!("{a}/usr/")),
            ("PYTHONDONTWRITEBYTECODE", "1"),
            ("PYTHONPATH", &pythonpath),
            ("GST_PLUGIN_SYSTEM_PATH_1_0", &gst),
            ("DISPLAY", ":0"),
            ("WAYLAND_DISPLAY", "wayland-0"),
            ("BROWSER", "firefox"),
        ]);
        let host = host_env(&vars, Some(&format!("{a}/usr")));

        assert_eq!(set(&host, "PATH").as_deref(), Some("/usr/local/bin:/usr/bin"));
        assert_eq!(set(&host, "XDG_DATA_DIRS").as_deref(), Some("/usr/share:/usr/local/share:/usr/share"));
        assert_eq!(set(&host, "PYTHONPATH").as_deref(), Some("/home/ana/py"));
        for gone in [
            "APPDIR",
            "APPIMAGE",
            "ARGV0",
            "OWD",
            // Only AppImage entries plus an empty one (which would mean "here").
            "LD_LIBRARY_PATH",
            "GSETTINGS_SCHEMA_DIR",
            "GTK_PATH",
            "GDK_PIXBUF_MODULE_FILE",
            "GDK_BACKEND",
            "GTK_THEME",
            "PYTHONHOME",
            "PYTHONDONTWRITEBYTECODE",
            "GST_PLUGIN_SYSTEM_PATH_1_0",
        ] {
            assert!(host.remove.iter().any(|k| k == gone), "{gone} should be removed");
            assert!(set(&host, gone).is_none(), "{gone} is both removed and set");
        }
        // The person's own settings stay as they are.
        for kept in ["HOME", "DISPLAY", "WAYLAND_DISPLAY", "BROWSER"] {
            assert!(!host.remove.iter().any(|k| k == kept) && set(&host, kept).is_none(), "{kept} should be untouched");
        }
        // AppRun changed into $APPDIR/usr: the launcher starts where the AppImage was started.
        assert_eq!(host.cwd.as_deref(), Some("/home/ana/Downloads"));
    }

    /// A folder that merely starts with the same letters is not inside APPDIR,
    /// and a trailing slash on APPDIR changes nothing.
    #[test]
    fn only_entries_really_inside_appdir_go() {
        let vars = env(&[
            ("APPDIR", "/tmp/.mount_Beatra/"),
            ("PATH", "/tmp/.mount_Beatra/usr/bin:/tmp/.mount_Beatra2/bin:/usr/bin"),
            ("HOME", "/home/ana"),
        ]);
        let host = host_env(&vars, Some("/home/ana/music"));
        assert_eq!(set(&host, "PATH").as_deref(), Some("/tmp/.mount_Beatra2/bin:/usr/bin"));
        assert_eq!(host.remove, vec!["APPDIR".to_string()]);
        // Not started from inside the AppImage: the folder stays as it is.
        assert_eq!(host.cwd, None);
    }

    /// Without OWD the launcher starts in the home folder, and without that at the root.
    #[test]
    fn working_folder_falls_back() {
        let a = APPDIR;
        let vars = env(&[("APPDIR", a), ("HOME", "/home/ana")]);
        assert_eq!(host_env(&vars, Some(a)).cwd.as_deref(), Some("/home/ana"));
        let vars = env(&[("APPDIR", a)]);
        assert_eq!(host_env(&vars, Some(a)).cwd.as_deref(), Some("/"));
    }

    /// APPIMAGE without APPDIR (an odd start-up): the AppImage-only variables still go.
    #[test]
    fn appimage_without_appdir() {
        let vars = env(&[("APPIMAGE", "/home/ana/Beatra.AppImage"), ("GDK_BACKEND", "x11"), ("PATH", "/usr/bin")]);
        let host = host_env(&vars, Some("/home/ana"));
        assert_eq!(host.remove, vec!["APPIMAGE".to_string(), "GDK_BACKEND".to_string()]);
        assert!(host.set.is_empty());
        assert_eq!(host.cwd, None);
    }

    #[test]
    fn inside_matches_whole_folders() {
        assert!(inside("/a/b", "/a/b"));
        assert!(inside("/a/b/c", "/a/b"));
        assert!(inside("/a/b//usr", "/a/b"));
        assert!(!inside("/a/bc", "/a/b"));
        assert!(!inside("", "/a/b"));
    }
}
