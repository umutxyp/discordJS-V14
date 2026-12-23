//! Keeps the display awake while focus mode is open (src/ui/FocusMode.tsx):
//! the clock and the song stay on screen instead of the system dimming and
//! locking it, without anything else changing (the computer still sleeps
//! when the listener closes the lid or chooses Sleep).
//!
//! - macOS: an IOKit power assertion, PreventUserIdleDisplaySleep.
//! - Windows: SetThreadExecutionState with the display and system "required".
//! - Linux: org.freedesktop.ScreenSaver.Inhibit on the session bus (GNOME,
//!   KDE, Xfce and most others answer it). Without it, focus mode still works;
//!   the screen may only dim as usual.
//!
//! Everything runs on one thread of its own: Windows ties the request to the
//! thread that made it (so asking and letting go must happen on the same
//! one), and a slow session bus never holds up the main thread. The page asks
//! for it on and off as often as it likes; a second "on" changes nothing.

use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::OnceLock;
use std::time::Duration;

use crate::error::{AppError, AppResult};

enum Ask {
    Set(bool),
    /// Let go now and say when done (the app is quitting).
    Release(Sender<()>),
}

static WORKER: OnceLock<Sender<Ask>> = OnceLock::new();

fn send(ask: Ask) {
    let tx = WORKER.get_or_init(|| {
        let (tx, rx) = channel::<Ask>();
        if let Err(e) = std::thread::Builder::new().name("keep-awake".into()).spawn(move || run(rx)) {
            log::warn!("keep awake: no thread: {e}");
        }
        tx
    });
    let _ = tx.send(ask);
}

fn run(rx: Receiver<Ask>) {
    let mut held: Option<imp::Hold> = None;
    for ask in rx {
        let (on, done) = match ask {
            Ask::Set(on) => (on, None),
            Ask::Release(done) => (false, Some(done)),
        };
        if on && held.is_none() {
            // None when the system refused: the next "on" tries again.
            held = imp::Hold::take();
        } else if !on {
            // Dropping the hold lets go of it.
            held = None;
        }
        if let Some(done) = done {
            let _ = done.send(());
        }
    }
}

/// Focus mode opened (true) or closed, hidden or minimised (false).
#[tauri::command]
pub fn keep_awake(window: tauri::Window, on: bool) -> AppResult<()> {
    if window.label() != "main" {
        return Err(AppError::Forbidden);
    }
    send(Ask::Set(on));
    Ok(())
}

/// The app is quitting: let go before the process ends (the system would on
/// its own too, but not every screensaver notices at once).
pub fn release_now() {
    if WORKER.get().is_none() {
        return;
    }
    let (tx, rx) = channel();
    send(Ask::Release(tx));
    let _ = rx.recv_timeout(Duration::from_millis(500));
}

#[cfg(target_os = "macos")]
mod imp {
    use std::ffi::{c_char, c_void};

    type CFStringRef = *const c_void;
    const CF_STRING_ENCODING_UTF8: u32 = 0x0800_0100;
    const ASSERTION_LEVEL_ON: u32 = 255;
    const IO_RETURN_SUCCESS: i32 = 0;

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFStringCreateWithCString(alloc: *const c_void, text: *const c_char, encoding: u32) -> CFStringRef;
        fn CFRelease(cf: *const c_void);
    }

    #[link(name = "IOKit", kind = "framework")]
    extern "C" {
        fn IOPMAssertionCreateWithName(kind: CFStringRef, level: u32, name: CFStringRef, id: *mut u32) -> i32;
        fn IOPMAssertionRelease(id: u32) -> i32;
    }

    /// A CFString made from a constant C string (released by the caller).
    fn cf(text: &'static [u8]) -> CFStringRef {
        // SAFETY: `text` ends with a NUL byte; a null allocator means the default one.
        unsafe { CFStringCreateWithCString(std::ptr::null(), text.as_ptr().cast(), CF_STRING_ENCODING_UTF8) }
    }

    pub struct Hold(u32);

    impl Hold {
        pub fn take() -> Option<Hold> {
            // kIOPMAssertionTypePreventUserIdleDisplaySleep is this string.
            let kind = cf(b"PreventUserIdleDisplaySleep\0");
            let name = cf(b"Beatra focus mode\0");
            let mut id = 0u32;
            let result = if kind.is_null() || name.is_null() {
                -1
            } else {
                // SAFETY: valid CFStrings and a place for the id.
                unsafe { IOPMAssertionCreateWithName(kind, ASSERTION_LEVEL_ON, name, &mut id) }
            };
            // SAFETY: each made above and released once.
            unsafe {
                if !kind.is_null() {
                    CFRelease(kind);
                }
                if !name.is_null() {
                    CFRelease(name);
                }
            }
            if result != IO_RETURN_SUCCESS {
                log::warn!("keep awake: the power assertion was refused ({result:#x})");
                return None;
            }
            Some(Hold(id))
        }
    }

    impl Drop for Hold {
        fn drop(&mut self) {
            // SAFETY: an id IOPMAssertionCreateWithName gave, released once.
            unsafe { IOPMAssertionRelease(self.0) };
        }
    }
}

#[cfg(target_os = "windows")]
mod imp {
    const ES_SYSTEM_REQUIRED: u32 = 0x0000_0001;
    const ES_DISPLAY_REQUIRED: u32 = 0x0000_0002;
    const ES_CONTINUOUS: u32 = 0x8000_0000;

    #[link(name = "kernel32")]
    extern "system" {
        fn SetThreadExecutionState(flags: u32) -> u32;
    }

    /// Held on the keep-awake thread (the request belongs to the thread that made it).
    pub struct Hold;

    impl Hold {
        pub fn take() -> Option<Hold> {
            // SAFETY: a plain call with flags; it returns 0 when it fails.
            let previous = unsafe { SetThreadExecutionState(ES_CONTINUOUS | ES_DISPLAY_REQUIRED | ES_SYSTEM_REQUIRED) };
            if previous == 0 {
                log::warn!("keep awake: SetThreadExecutionState failed");
                return None;
            }
            Some(Hold)
        }
    }

    impl Drop for Hold {
        fn drop(&mut self) {
            // SAFETY: as above; ES_CONTINUOUS alone clears what this thread asked for.
            unsafe { SetThreadExecutionState(ES_CONTINUOUS) };
        }
    }
}

#[cfg(target_os = "linux")]
mod imp {
    use dbus::blocking::Connection;
    use std::time::Duration;

    const SERVICE: &str = "org.freedesktop.ScreenSaver";
    const PATH: &str = "/org/freedesktop/ScreenSaver";
    const TIMEOUT: Duration = Duration::from_secs(2);

    /// The cookie lives as long as the connection that asked for it: kept open while held.
    pub struct Hold {
        conn: Connection,
        cookie: u32,
    }

    impl Hold {
        pub fn take() -> Option<Hold> {
            let conn = match Connection::new_session() {
                Ok(conn) => conn,
                Err(e) => {
                    log::warn!("keep awake: no session bus: {e}");
                    return None;
                }
            };
            let answer: Result<(u32,), dbus::Error> = conn.with_proxy(SERVICE, PATH, TIMEOUT).method_call(SERVICE, "Inhibit", ("Beatra", "Focus mode"));
            match answer {
                Ok((cookie,)) => Some(Hold { conn, cookie }),
                Err(e) => {
                    log::warn!("keep awake: the screensaver did not answer: {e}");
                    None
                }
            }
        }
    }

    impl Drop for Hold {
        fn drop(&mut self) {
            let answer: Result<(), dbus::Error> = self.conn.with_proxy(SERVICE, PATH, TIMEOUT).method_call(SERVICE, "UnInhibit", (self.cookie,));
            if let Err(e) = answer {
                // Closing the connection (right after this) lets go as well.
                log::warn!("keep awake: UnInhibit failed: {e}");
            }
        }
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
mod imp {
    pub struct Hold;

    impl Hold {
        pub fn take() -> Option<Hold> {
            None
        }
    }
}
