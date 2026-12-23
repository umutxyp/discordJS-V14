//! Linux AppImage: the system's WebKitGTK instead of the bundled one, when
//! the system's is newer and starts.
//!
//! The AppImage carries the WebKitGTK of the distribution it was built on
//! (Ubuntu 22.04: 2.50.4 for 0.3.19). Newer ones draw far better on some
//! systems: with NVIDIA's driver on Wayland, 2.54 keeps the GPU renderer
//! (main.rs) where the bundled one scrolls on the CPU. So, first thing in
//! main(), a start from the AppImage looks for the system's
//! libwebkit2gtk-4.1.so.0, asks a copy of itself started with the system's
//! libraries which version that is (the probe: it loads every library and
//! prints the version, nothing else), and when it is newer starts itself
//! again (exec, same process) with the system's libraries and the AppImage's
//! GTK, GIO and GStreamer settings taken back out. Anything unexpected keeps
//! the bundled libraries, exactly as before. BEATRA_BUNDLED_WEBKIT=1 always
//! keeps them.
//!
//! How the AppImage starts Beatra (AppImageKit's AppRun via linuxdeploy):
//! linuxdeploy-plugin-gtk's hook sets GTK_DATA_PREFIX, GTK_THEME (Adwaita),
//! XDG_DATA_DIRS, GSETTINGS_SCHEMA_DIR, GI_TYPELIB_PATH, GIO_MODULE_DIR,
//! GTK_EXE_PREFIX, GTK_PATH, GTK_IM_MODULE_FILE and GDK_PIXBUF_MODULE_FILE to
//! the copies inside the AppImage (not GDK_BACKEND: that line is commented
//! out); AppRun then prepends its folders to PATH, LD_LIBRARY_PATH,
//! XDG_DATA_DIRS, GSETTINGS_SCHEMA_DIR, GST_PLUGIN_SYSTEM_PATH(_1_0) and a few
//! Python, Perl and Qt variables, and changes into $APPDIR/usr. The program's
//! own library path is RUNPATH $ORIGIN/../lib, which LD_LIBRARY_PATH comes
//! before: the system's folder first in LD_LIBRARY_PATH gives the system's
//! libraries, and a library the system lacks still comes from the AppImage.
//! The system's WebKitGTK finds its helper processes at the absolute paths it
//! was built with (the bundled one is patched to look under the current folder).

// The pure parts are tested on every system; the rest runs on Linux only.
#![cfg_attr(not(target_os = "linux"), allow(dead_code))]

use std::collections::BTreeMap;

use crate::browser::{host_env, HostEnv};

/// Set for the start with the system's WebKitGTK: "<system> <bundled>"
/// versions. Its presence also keeps that start from probing again; it is
/// taken out of the environment straight away, so a restart (after an
/// update) decides afresh.
const MARKER: &str = "BEATRA_SYSTEM_WEBKIT";
/// The person's own LD_LIBRARY_PATH, put back once the libraries are loaded
/// (programs Beatra starts, WebKit's helper processes among them, get theirs).
const HOST_LIBRARY_PATH: &str = "BEATRA_HOST_LD_LIBRARY_PATH";
/// The probe: this argument with this variable set to 1.
const PROBE_ARG: &str = "--webkit-probe";
const PROBE_ENV: &str = "BEATRA_WEBKIT_PROBE";
/// 1: always the AppImage's own WebKitGTK.
const OPT_OUT: &str = "BEATRA_BUNDLED_WEBKIT";
const LIBRARY: &str = "libwebkit2gtk-4.1.so.0";
/// Never older than this, whatever the AppImage carries.
const MINIMUM: Version = Version(2, 50, 0);
/// Kept for the start with the system's WebKitGTK, though the browser
/// launchers lose them (browser.rs): the AppImage's own variables, which the
/// updater, autostart and the beatra:// handler use to find the AppImage file,
/// and GDK_BACKEND, which only the person sets (the hook does not).
const KEEP: &[&str] = &["APPDIR", "APPIMAGE", "ARGV0", "OWD", "GDK_BACKEND"];

/// A WebKitGTK version: major, minor, micro.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Version(pub u32, pub u32, pub u32);

impl std::fmt::Display for Version {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}.{}.{}", self.0, self.1, self.2)
    }
}

/// "2.54.5" (as the probe prints it), surrounding white space allowed.
fn parse_version(text: &str) -> Option<Version> {
    let mut parts = text.trim().split('.').map(|p| p.parse::<u32>().ok());
    let version = Version(parts.next()??, parts.next()??, parts.next()??);
    parts.next().is_none().then_some(version)
}

/// The system's WebKitGTK is worth a restart: newer than the bundled one.
fn worth_switching(system: Version, bundled: Version) -> bool {
    system > bundled && system >= MINIMUM
}

/// Where distributions keep the 64-bit (or the only) libraries, most
/// specific first: Debian and Ubuntu's multiarch folder, then Fedora and
/// openSUSE's lib64, then Arch's lib.
fn library_dirs(arch: &str) -> Vec<String> {
    let mut dirs = Vec::new();
    if !arch.is_empty() {
        dirs.push(format!("/usr/lib/{arch}-linux-gnu"));
    }
    dirs.push("/usr/lib64".to_string());
    dirs.push("/usr/lib".to_string());
    dirs
}

/// The library path for a WebKitGTK found in `dir`: that folder, and its
/// twin under /lib, where a system without the merged /usr keeps GLib and
/// other base libraries. Folders that do not exist are left to the caller.
fn search_path(dir: &str) -> Vec<String> {
    let mut path = vec![dir.to_string()];
    if let Some(rest) = dir.strip_prefix("/usr") {
        path.push(rest.to_string());
    }
    path
}

/// The environment for the start with the system's libraries, from `vars`
/// (this process's): the AppImage's additions out (as for the browser
/// launchers, browser.rs host_env, but KEEP kept, and GTK_THEME too when the
/// person chose it through APPIMAGE_GTK_THEME), the "/usr/share" the GTK hook
/// put in XDG_DATA_DIRS out too, and LD_LIBRARY_PATH `search` first, then the
/// person's own entries, which HOST_LIBRARY_PATH keeps for later. The current
/// folder stays as it is.
fn system_env(vars: &BTreeMap<String, String>, search: &[String]) -> HostEnv {
    let mut env = host_env(vars, None);
    let theme_chosen = vars.contains_key("APPIMAGE_GTK_THEME");
    env.remove.retain(|key| !KEEP.contains(&key.as_str()) && !(theme_chosen && key == "GTK_THEME"));
    env.cwd = None;

    // The hook: XDG_DATA_DIRS="$APPDIR/usr/share:/usr/share:$XDG_DATA_DIRS".
    if let Some(i) = env.set.iter().position(|(key, _)| key == "XDG_DATA_DIRS") {
        let value = &env.set[i].1;
        if let Some(rest) = value.strip_prefix("/usr/share").filter(|r| r.is_empty() || r.starts_with(':')) {
            let rest = rest.trim_start_matches(':').to_string();
            if rest.is_empty() {
                env.set.remove(i);
                env.remove.push("XDG_DATA_DIRS".to_string());
            } else {
                env.set[i].1 = rest;
            }
        }
    }

    let host_library_path = if env.remove.iter().any(|key| key == "LD_LIBRARY_PATH") {
        None
    } else if let Some((_, value)) = env.set.iter().find(|(key, _)| key == "LD_LIBRARY_PATH") {
        Some(value.clone())
    } else {
        vars.get("LD_LIBRARY_PATH").filter(|v| !v.is_empty()).cloned()
    };
    env.remove.retain(|key| key != "LD_LIBRARY_PATH" && key != HOST_LIBRARY_PATH);
    env.set.retain(|(key, _)| key != "LD_LIBRARY_PATH" && key != HOST_LIBRARY_PATH);
    let mut entries: Vec<&str> = Vec::new();
    for entry in search.iter().map(String::as_str).chain(host_library_path.iter().flat_map(|v| v.split(':'))) {
        if !entry.is_empty() && !entries.contains(&entry) {
            entries.push(entry);
        }
    }
    env.set.push(("LD_LIBRARY_PATH".to_string(), entries.join(":")));
    match host_library_path {
        Some(value) => env.set.push((HOST_LIBRARY_PATH.to_string(), value)),
        None => env.remove.push(HOST_LIBRARY_PATH.to_string()),
    }
    env
}

#[cfg(target_os = "linux")]
pub use linux::{choose, log_choice};

#[cfg(target_os = "linux")]
mod linux {
    use std::ffi::OsString;
    use std::io::Read;
    use std::os::unix::process::CommandExt;
    use std::path::{Path, PathBuf};
    use std::process::{Command, Stdio};
    use std::sync::OnceLock;
    use std::time::{Duration, Instant};

    use super::*;

    /// The probe only loads libraries: well under a second even from a slow disk.
    const PROBE_TIMEOUT: Duration = Duration::from_secs(5);

    /// What was decided, for the diagnostic log (which starts later, in run()).
    static CHOICE: OnceLock<String> = OnceLock::new();

    fn note(text: String) {
        let _ = CHOICE.set(text);
    }

    /// Writes the decision to the log; nothing outside the AppImage.
    pub fn log_choice() {
        if let Some(text) = CHOICE.get() {
            log::info!("{text}");
        }
    }

    /// The WebKitGTK this process has loaded.
    fn loaded() -> Version {
        // SAFETY: plain getters without arguments, from the library this binary links.
        unsafe {
            Version(
                webkit2gtk::ffi::webkit_get_major_version(),
                webkit2gtk::ffi::webkit_get_minor_version(),
                webkit2gtk::ffi::webkit_get_micro_version(),
            )
        }
    }

    /// First thing in main(), while no other thread runs (the environment is
    /// changed). Returns to carry on in this process; in the probe it prints
    /// the version and exits, and for the system's WebKitGTK it does not
    /// return (the program is started again in its place).
    pub fn choose() {
        let args: Vec<OsString> = std::env::args_os().collect();
        if args.get(1).is_some_and(|a| a == PROBE_ARG) && std::env::var_os(PROBE_ENV).is_some_and(|v| v == "1") {
            println!("{}", loaded());
            std::process::exit(0);
        }

        // The start with the system's libraries: they are loaded now, so the
        // person's own library path goes back for the programs started later.
        if let Some(marker) = std::env::var_os(MARKER) {
            match std::env::var_os(HOST_LIBRARY_PATH) {
                Some(path) => std::env::set_var("LD_LIBRARY_PATH", path),
                None => std::env::remove_var("LD_LIBRARY_PATH"),
            }
            std::env::remove_var(HOST_LIBRARY_PATH);
            std::env::remove_var(MARKER);
            let marker = marker.to_string_lossy();
            let bundled = marker.split_whitespace().nth(1).unwrap_or("?");
            note(format!("webkit: the system's {} (bundled {bundled}): using the system's", loaded()));
            return;
        }

        // Only the AppImage: APPDIR set, and this program inside it (not a
        // .deb or .rpm install started by some other AppImage's program).
        let Some(appdir) = std::env::var("APPDIR").ok().filter(|d| !d.trim_end_matches('/').is_empty()) else {
            return;
        };
        let Ok(exe) = std::env::current_exe() else { return };
        if !exe.starts_with(appdir.trim_end_matches('/')) {
            return;
        }
        let bundled = loaded();
        if std::env::var_os(OPT_OUT).is_some_and(|v| v == "1") {
            note(format!("webkit: bundled {bundled} ({OPT_OUT}=1)"));
            return;
        }
        let Some(dir) = library_dirs(std::env::consts::ARCH).into_iter().find(|d| Path::new(d).join(LIBRARY).is_file()) else {
            note(format!("webkit: bundled {bundled} (none on the system)"));
            return;
        };
        // Existing folders only, each once (on a merged /usr, /lib is /usr/lib).
        let mut seen: Vec<PathBuf> = Vec::new();
        let search: Vec<String> = search_path(&dir)
            .into_iter()
            .filter(|d| match std::fs::canonicalize(d) {
                Ok(real) if !seen.contains(&real) => {
                    seen.push(real);
                    true
                }
                _ => false,
            })
            .collect();
        let vars: BTreeMap<String, String> = std::env::vars_os()
            .filter_map(|(k, v)| Some((k.into_string().ok()?, v.into_string().ok()?)))
            .collect();
        let env = system_env(&vars, &search);

        let system = match probe(&exe, &env) {
            Ok(version) => version,
            Err(why) => {
                note(format!("webkit: bundled {bundled}; the system's in {dir} did not start ({why})"));
                return;
            }
        };
        if !worth_switching(system, bundled) {
            note(format!("webkit: bundled {bundled} (the system's {system} is not newer)"));
            return;
        }

        let mut cmd = Command::new(&exe);
        cmd.args(args.iter().skip(1));
        if let Some(arg0) = args.first() {
            cmd.arg0(arg0);
        }
        apply(&mut cmd, &env);
        cmd.env(MARKER, format!("{system} {bundled}"));
        // Only returns when the start failed; this process is unchanged then.
        let e = cmd.exec();
        note(format!("webkit: bundled {bundled}; could not start with the system's {system}: {e}"));
    }

    fn apply(cmd: &mut Command, env: &HostEnv) {
        for key in &env.remove {
            cmd.env_remove(key);
        }
        for (key, value) in &env.set {
            cmd.env(key, value);
        }
    }

    /// This program started with `env` in probe mode: the version it loaded.
    /// LD_BIND_NOW makes a function missing from any library (a system
    /// library mixed with an older one from the AppImage) fail here, at load
    /// time, rather than later in the real start.
    fn probe(exe: &Path, env: &HostEnv) -> Result<Version, String> {
        let mut cmd = Command::new(exe);
        cmd.arg(PROBE_ARG);
        apply(&mut cmd, env);
        cmd.env(PROBE_ENV, "1").env("LD_BIND_NOW", "1");
        cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        let mut child = cmd.spawn().map_err(|e| e.to_string())?;
        let start = Instant::now();
        let status = loop {
            match child.try_wait() {
                Ok(Some(status)) => break status,
                Ok(None) if start.elapsed() < PROBE_TIMEOUT => std::thread::sleep(Duration::from_millis(5)),
                other => {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err(match other {
                        Err(e) => e.to_string(),
                        _ => format!("no answer within {} s", PROBE_TIMEOUT.as_secs()),
                    });
                }
            }
        };
        let out = read_all(child.stdout.take());
        if !status.success() {
            let err = read_all(child.stderr.take());
            let line: String = err.lines().map(str::trim).find(|l| !l.is_empty()).unwrap_or("").chars().take(240).collect();
            return Err(if line.is_empty() { status.to_string() } else { format!("{status}: {line}") });
        }
        parse_version(&out).ok_or_else(|| format!("unexpected answer {:?}", out.trim()))
    }

    /// What the probe wrote to one of its pipes (it has exited: no waiting).
    fn read_all(pipe: Option<impl Read>) -> String {
        let mut bytes = Vec::new();
        if let Some(pipe) = pipe {
            let _ = pipe.take(4096).read_to_end(&mut bytes);
        }
        String::from_utf8_lossy(&bytes).into_owned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const A: &str = "/tmp/.mount_BeatraAbC123";

    fn env(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
        pairs.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect()
    }

    fn get(env: &HostEnv, key: &str) -> Option<String> {
        env.set.iter().find(|(k, _)| k == key).map(|(_, v)| v.clone())
    }

    #[test]
    fn versions_are_read_strictly() {
        assert_eq!(parse_version("2.54.5\n"), Some(Version(2, 54, 5)));
        assert_eq!(parse_version("  2.50.4 "), Some(Version(2, 50, 4)));
        assert_eq!(parse_version("2.54"), None);
        assert_eq!(parse_version("2.54.5.1"), None);
        assert_eq!(parse_version("2.54.x"), None);
        assert_eq!(parse_version(""), None);
        assert_eq!(parse_version("Beatra: error while loading shared libraries"), None);
        assert_eq!(Version(2, 54, 5).to_string(), "2.54.5");
    }

    #[test]
    fn only_a_newer_system_webkit_is_used() {
        let bundled = Version(2, 50, 4);
        assert!(worth_switching(Version(2, 54, 5), bundled));
        assert!(worth_switching(Version(2, 50, 5), bundled));
        assert!(worth_switching(Version(3, 0, 0), bundled));
        assert!(!worth_switching(Version(2, 50, 4), bundled));
        assert!(!worth_switching(Version(2, 48, 9), bundled));
        assert!(!worth_switching(Version(2, 44, 0), bundled));
        // Never below the floor, even if the AppImage someday carries an older one.
        assert!(!worth_switching(Version(2, 46, 0), Version(2, 44, 0)));
        // Versions compare as numbers, not text.
        assert!(Version(2, 100, 0) > Version(2, 54, 5));
        assert!(Version(2, 54, 10) > Version(2, 54, 9));
    }

    #[test]
    fn library_folders() {
        assert_eq!(library_dirs("x86_64"), vec!["/usr/lib/x86_64-linux-gnu", "/usr/lib64", "/usr/lib"]);
        assert_eq!(library_dirs("aarch64"), vec!["/usr/lib/aarch64-linux-gnu", "/usr/lib64", "/usr/lib"]);
        assert_eq!(search_path("/usr/lib/x86_64-linux-gnu"), vec!["/usr/lib/x86_64-linux-gnu", "/lib/x86_64-linux-gnu"]);
        assert_eq!(search_path("/usr/lib"), vec!["/usr/lib", "/lib"]);
        assert_eq!(search_path("/opt/lib"), vec!["/opt/lib"]);
    }

    /// The environment the AppImage (0.3.19, as released) starts Beatra with:
    /// the GTK hook, then AppRun prepending its folders.
    fn appimage_vars(extra: &[(&str, &str)]) -> BTreeMap<String, String> {
        let a = A;
        let path = format!("{a}/usr/bin/:{a}/usr/sbin/:{a}/usr/games/:{a}/bin/:{a}/sbin/:/usr/local/bin:/usr/bin");
        let ld = format!("{a}/usr/lib/:{a}/usr/lib/i386-linux-gnu/:{a}/usr/lib/x86_64-linux-gnu/:{a}/usr/lib32/:{a}/usr/lib64/:{a}/lib/:{a}/lib/i386-linux-gnu/:{a}/lib/x86_64-linux-gnu/:{a}/lib32/:{a}/lib64/:");
        let xdg = format!("{a}/usr/share/:{a}/usr/share:/usr/share:");
        let schemas = format!("{a}/usr/share/glib-2.0/schemas/:{a}//usr/share/glib-2.0/schemas");
        let gst = format!("{a}/usr/lib/gstreamer-1.0:");
        let mut vars = env(&[
            ("APPDIR", a),
            ("APPIMAGE", "/home/ana/Beatra.AppImage"),
            ("ARGV0", "./Beatra.AppImage"),
            ("OWD", "/home/ana/Downloads"),
            ("HOME", "/home/ana"),
            ("PATH", &path),
            ("LD_LIBRARY_PATH", &ld),
            ("XDG_DATA_DIRS", &xdg),
            ("GSETTINGS_SCHEMA_DIR", &schemas),
            ("GTK_DATA_PREFIX", a),
            ("GTK_THEME", "Adwaita:dark"),
            ("GTK_EXE_PREFIX", &format!("{a}//usr")),
            ("GTK_PATH", &format!("{a}//usr/lib/gtk-3.0")),
            ("GTK_IM_MODULE_FILE", &format!("{a}//usr/lib/gtk-3.0/3.0.0/immodules.cache")),
            ("GDK_PIXBUF_MODULE_FILE", &format!("{a}//usr/lib/gdk-pixbuf-2.0/2.10.0/loaders.cache")),
            ("GIO_MODULE_DIR", &format!("{a}//usr/lib/gio/modules")),
            ("GI_TYPELIB_PATH", &format!("{a}//usr/lib/girepository-1.0")),
            ("GST_PLUGIN_SYSTEM_PATH", &gst),
            ("GST_PLUGIN_SYSTEM_PATH_1_0", &format!("{a}/usr/lib/gstreamer-1.0:")),
            ("PYTHONHOME", &format!("{a}/usr/")),
            ("PYTHONDONTWRITEBYTECODE", "1"),
            ("WAYLAND_DISPLAY", "wayland-0"),
        ]);
        for (k, v) in extra {
            vars.insert(k.to_string(), v.to_string());
        }
        vars
    }

    #[test]
    fn the_appimage_settings_go_and_its_identity_stays() {
        let search = vec!["/usr/lib".to_string()];
        let env = system_env(&appimage_vars(&[]), &search);
        for key in [
            "GTK_DATA_PREFIX",
            "GTK_THEME",
            "GTK_EXE_PREFIX",
            "GTK_PATH",
            "GTK_IM_MODULE_FILE",
            "GDK_PIXBUF_MODULE_FILE",
            "GIO_MODULE_DIR",
            "GI_TYPELIB_PATH",
            "GSETTINGS_SCHEMA_DIR",
            "GST_PLUGIN_SYSTEM_PATH",
            "GST_PLUGIN_SYSTEM_PATH_1_0",
            "PYTHONHOME",
            "XDG_DATA_DIRS",
            HOST_LIBRARY_PATH,
        ] {
            assert!(env.remove.iter().any(|k| k == key), "{key} should go");
        }
        for key in KEEP {
            assert!(!env.remove.iter().any(|k| k == key), "{key} should stay");
        }
        assert!(!env.remove.iter().any(|k| k == "LD_LIBRARY_PATH" || k == "WAYLAND_DISPLAY" || k == "HOME"));
        assert_eq!(get(&env, "PATH").as_deref(), Some("/usr/local/bin:/usr/bin"));
        assert_eq!(get(&env, "LD_LIBRARY_PATH").as_deref(), Some("/usr/lib"));
        assert_eq!(env.cwd, None);
        // Every value set is free of the AppImage's folder.
        assert!(env.set.iter().all(|(_, v)| !v.contains(A)), "{:?}", env.set);
    }

    #[test]
    fn the_persons_own_values_survive() {
        let a = A;
        let vars = appimage_vars(&[
            ("LD_LIBRARY_PATH", &format!("{a}/usr/lib/:{a}/lib/:/opt/cuda/lib64:/usr/lib")),
            ("XDG_DATA_DIRS", &format!("{a}/usr/share/:{a}/usr/share:/usr/share:/usr/local/share:/usr/share:/var/lib/flatpak/exports/share")),
            ("GDK_BACKEND", "wayland"),
        ]);
        let search = vec!["/usr/lib/x86_64-linux-gnu".to_string(), "/lib/x86_64-linux-gnu".to_string()];
        let env = system_env(&vars, &search);
        assert_eq!(
            get(&env, "LD_LIBRARY_PATH").as_deref(),
            Some("/usr/lib/x86_64-linux-gnu:/lib/x86_64-linux-gnu:/opt/cuda/lib64:/usr/lib")
        );
        assert_eq!(get(&env, HOST_LIBRARY_PATH).as_deref(), Some("/opt/cuda/lib64:/usr/lib"));
        assert_eq!(get(&env, "XDG_DATA_DIRS").as_deref(), Some("/usr/local/share:/usr/share:/var/lib/flatpak/exports/share"));
        assert!(!env.remove.iter().any(|k| k == "GDK_BACKEND"));
        // No entry twice.
        let vars = appimage_vars(&[("LD_LIBRARY_PATH", &format!("{a}/usr/lib/:/usr/lib:/usr/lib"))]);
        let env = system_env(&vars, &["/usr/lib".to_string()]);
        assert_eq!(get(&env, "LD_LIBRARY_PATH").as_deref(), Some("/usr/lib"));
    }

    #[test]
    fn a_theme_chosen_for_the_appimage_stays() {
        let env = system_env(&appimage_vars(&[("APPIMAGE_GTK_THEME", "Adwaita-dark")]), &["/usr/lib".to_string()]);
        assert!(!env.remove.iter().any(|k| k == "GTK_THEME"));
    }

    /// No APPIMAGE (an extracted AppImage started by hand: APPDIR comes from
    /// the hook) and no LD_LIBRARY_PATH at all: only the system's folders.
    #[test]
    fn without_a_library_path() {
        let mut vars = appimage_vars(&[]);
        vars.remove("APPIMAGE");
        vars.remove("LD_LIBRARY_PATH");
        let env = system_env(&vars, &["/usr/lib64".to_string()]);
        assert_eq!(get(&env, "LD_LIBRARY_PATH").as_deref(), Some("/usr/lib64"));
        assert!(env.remove.iter().any(|k| k == HOST_LIBRARY_PATH));
        assert_eq!(get(&env, HOST_LIBRARY_PATH), None);
    }
}
