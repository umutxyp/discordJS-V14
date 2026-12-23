//! Discord Rich Presence: "Listening to <song> · <artist>" on the listener's
//! Discord profile, while Beatra plays (Settings → Show on Discord, on by
//! default).
//!
//! It talks only to the Discord app on this computer, through its local IPC
//! socket (named pipe on Windows); nothing goes over the network from here.
//! All of it runs on one thread of its own: a Discord that is closed, slow or
//! gone never holds up the interface or the player. What the player reports
//! (controls::controls_update) is handed over through a channel; the thread
//! sends Discord at most one change every 5 s, clears the status 30 s into a
//! pause and on quit, and connects again by itself when Discord starts later.

use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use discord_rich_presence::activity::{Activity, ActivityType, Assets, Button, StatusDisplayType, Timestamps};
use discord_rich_presence::{DiscordIpc, DiscordIpcClient};
use serde::Serialize;
use tauri::{AppHandle, Manager};

use crate::AppState;

/// The Beatra Discord application's id: the Beatra bot's (it is public, not a
/// secret: the bot's invite link and every Rich Presence carry it). Shown in
/// Discord as "Listening to Beatra". An empty id would turn the feature off
/// (no thread, no connection, and Settings would not offer it).
pub const DISCORD_APP_ID: &str = "774043716797071371";

/// The image shown when a song has no usable cover, and as the small badge:
/// Beatra's logo, by URL (Discord shows https images), so nothing has to be
/// uploaded to the application's Rich Presence assets. Discord keeps its own
/// copy of an outside image for a long time, per address, so a new logo gets a
/// new `v`: the old picture stays in Discord's cache under the old address.
const LOGO: &str = "https://beatra.app/logo.png?v=2";

/// At most one change sent to Discord per this long.
const MIN_INTERVAL: Duration = Duration::from_secs(5);
/// While paused the status says so (⏸ and the word in the listener's
/// language) and stays; a pause longer than this clears it, so a song left
/// paused overnight is not shown as if it were still on.
const PAUSE_CLEAR: Duration = Duration::from_secs(15 * 60);
/// While Discord is not reachable, how often to look for it again.
const RETRY: Duration = Duration::from_secs(20);
/// A seek (or a drifting clock) moves the shown start by more than this: resend.
const DRIFT_MS: i64 = 3000;
const SITE: &str = "https://beatra.app";
/// Where "Get Beatra" goes: the desktop download page.
const DOWNLOAD: &str = "https://beatra.app/desktop";

/// Whether an application id is set in this build.
pub fn available() -> bool {
    valid_app_id(DISCORD_APP_ID)
}

/// Discord ids are snowflakes: 17 to 20 digits.
fn valid_app_id(id: &str) -> bool {
    (17..=20).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_digit())
}

/// What the player says is playing (a copy of what the OS media controls get).
#[derive(Debug, Clone, PartialEq)]
pub struct Song {
    pub key: String,
    pub title: String,
    pub artist: Option<String>,
    pub artwork: Option<String>,
    pub duration: f64,
    pub position: f64,
    pub playing: bool,
    /// The song's Beatra catalogue id, when it has one: its link is then the song.
    pub track_id: Option<String>,
    /// The buttons' labels in the listener's language: "Play this song on Beatra", "Listen with Beatra too".
    pub listen_label: Option<String>,
    pub get_label: Option<String>,
    /// "Paused" in the listener's language, shown before the artist while paused.
    pub paused_label: Option<String>,
    /// One of the listener's own files (local.rs): shown without Beatra's
    /// links and buttons (it is not a song anyone else can open).
    pub local: bool,
}

/// Marks the links on a Discord profile, so the website can tell how many
/// visits come from there (a fixed tag: nothing about the listener).
const REF: &str = "?ref=discord-rpc";

/// Where the song's title, cover and "Listen" button go: beatra.app/go/song/<id>
/// opens the song's page when it has one and the download page otherwise
/// (the website decides, so the link never ends on a missing page).
fn song_link(track_id: Option<&str>) -> Option<String> {
    catalogue_id(track_id).map(|id| format!("{SITE}/go/song/{id}{REF}"))
}

/// Where the artist's name goes: beatra.app/go/artist/<song id> opens the
/// song's artist's page when that artist has one and the download page
/// otherwise. Keyed by the song: the app knows the song's catalogue id, not
/// the artist's.
fn artist_link(track_id: Option<&str>) -> Option<String> {
    catalogue_id(track_id).map(|id| format!("{SITE}/go/artist/{id}{REF}"))
}

/// A Beatra catalogue id (20 to 24 hex digits), safe to put in a link.
fn catalogue_id(track_id: Option<&str>) -> Option<&str> {
    track_id.filter(|id| matches!(id.len(), 20..=24) && id.bytes().all(|b| b.is_ascii_hexdigit()))
}

/// A button label: Discord allows 32 characters.
fn label(text: Option<&str>, fallback: &str) -> String {
    let text = field(text.unwrap_or(""), fallback);
    text.chars().take(32).collect::<String>().trim().to_string()
}

enum Msg {
    Enabled(bool),
    Now(Option<Song>),
    Quit(Sender<()>),
}

struct Shared {
    tx: Sender<Msg>,
    connected: Arc<Mutex<bool>>,
}

static WORKER: OnceLock<Shared> = OnceLock::new();
/// The player's latest report and when it came, kept while the option is off
/// too: turned on in the middle of a song, Discord shows it at once.
static LAST: Mutex<Option<(Song, Instant)>> = Mutex::new(None);

fn last_song() -> Option<Song> {
    let (mut song, at) = LAST.lock().ok()?.clone()?;
    if song.playing {
        song.position += at.elapsed().as_secs_f64();
    }
    Some(song)
}

fn worker() -> Option<&'static Shared> {
    if !available() {
        return None;
    }
    Some(WORKER.get_or_init(|| {
        let (tx, rx) = mpsc::channel();
        let connected = Arc::new(Mutex::new(false));
        let flag = connected.clone();
        let spawned = std::thread::Builder::new().name("discord-presence".into()).spawn(move || run(rx, flag));
        if let Err(e) = spawned {
            log::warn!("discord: could not start: {e}");
        }
        Shared { tx, connected }
    }))
}

/// Called once at start-up with the saved setting.
pub fn init(app: &AppHandle) {
    let on = app.state::<AppState>().settings.get().discord_presence;
    if on {
        set_enabled(true);
    }
}

/// The setting changed.
pub fn set_enabled(on: bool) {
    // Turned off before it ever started: nothing to stop.
    if !on && WORKER.get().is_none() {
        return;
    }
    if let Some(w) = worker() {
        let _ = w.tx.send(Msg::Enabled(on));
        if on {
            let _ = w.tx.send(Msg::Now(last_song()));
        }
    }
}

/// The player's report; cheap, called often.
pub fn now_playing(song: Option<Song>) {
    if let Ok(mut last) = LAST.lock() {
        *last = song.clone().map(|s| (s, Instant::now()));
    }
    if let Some(w) = WORKER.get() {
        let _ = w.tx.send(Msg::Now(song));
    }
}

/// On quit: clears the status, waiting a moment at most.
pub fn shutdown() {
    if let Some(w) = WORKER.get() {
        let (done_tx, done_rx) = mpsc::channel();
        if w.tx.send(Msg::Quit(done_tx)).is_ok() {
            let _ = done_rx.recv_timeout(Duration::from_millis(500));
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordStatus {
    /// This build has an application id (else Settings hides the option).
    available: bool,
    /// Discord is open and has the connection.
    connected: bool,
}

#[tauri::command(async)]
pub fn discord_status() -> DiscordStatus {
    let connected = WORKER.get().and_then(|w| w.connected.lock().ok().map(|c| *c)).unwrap_or(false);
    DiscordStatus { available: available(), connected }
}

// ── What Discord is shown ────────────────────────────────────────────────────

/// What to show: computed from the song; compared to what was sent to decide
/// whether Discord needs to hear about it.
#[derive(Debug, Clone, PartialEq)]
struct Shown {
    key: String,
    details: String,
    state: String,
    image: String,
    /// The song's link (see `song_link`); the download page without one.
    link: String,
    /// The artist's link (see `artist_link`), when the song has an id and an artist.
    artist_link: Option<String>,
    has_song: bool,
    listen_label: String,
    get_label: String,
    playing: bool,
    /// Unix milliseconds when the song (as it plays now) started, and ends.
    start_ms: i64,
    end_ms: Option<i64>,
    /// The listener's own file: no links, no buttons.
    local: bool,
}

impl Shown {
    fn from_song(song: &Song, now_ms: i64) -> Self {
        let position_ms = (song.position.max(0.0) * 1000.0).min(1e12) as i64;
        let start_ms = now_ms - position_ms;
        let end_ms = (song.duration > 0.0 && song.duration < 1e9).then(|| start_ms + (song.duration * 1000.0) as i64);
        Self {
            key: song.key.clone(),
            details: field(&song.title, "Beatra"),
            state: state_line(song),
            image: song.artwork.as_deref().and_then(crate::images::cover_source).filter(|u| u.len() <= 256).unwrap_or_else(|| LOGO.into()),
            link: song_link(song.track_id.as_deref()).unwrap_or_else(|| DOWNLOAD.into()),
            has_song: song_link(song.track_id.as_deref()).is_some(),
            artist_link: song.artist.as_deref().filter(|a| a.trim().chars().count() >= 2).and(artist_link(song.track_id.as_deref())),
            listen_label: label(song.listen_label.as_deref(), "Play this song on Beatra"),
            get_label: label(song.get_label.as_deref(), "Listen with Beatra too"),
            playing: song.playing,
            start_ms,
            end_ms,
            local: song.local,
        }
    }

    /// Worth telling Discord: another song, play/pause, or a jump in time.
    fn differs(&self, sent: &Shown) -> bool {
        self.key != sent.key
            || self.details != sent.details
            || self.state != sent.state
            || self.image != sent.image
            || self.link != sent.link
            || self.artist_link != sent.artist_link
            || self.listen_label != sent.listen_label
            || self.get_label != sent.get_label
            || self.playing != sent.playing
            || self.local != sent.local
            || (self.playing && (self.start_ms - sent.start_ms).abs() > DRIFT_MS)
    }

    fn activity(&self) -> Activity<'_> {
        // The cover and the title open the song (or the download page); the
        // Beatra badge opens the download page.
        let mut assets = Assets::new().large_image(self.image.as_str()).large_text(self.details.as_str());
        if !self.local {
            assets = assets.large_url(self.link.as_str());
        }
        if self.image != LOGO {
            assets = assets.small_image(LOGO).small_text("Beatra").small_url(DOWNLOAD);
        }
        let mut buttons = Vec::with_capacity(2);
        if self.has_song {
            buttons.push(Button::new(self.listen_label.as_str(), self.link.as_str()));
        }
        buttons.push(Button::new(self.get_label.as_str(), DOWNLOAD));
        let mut activity = Activity::new()
            .activity_type(ActivityType::Listening)
            .status_display_type(StatusDisplayType::Details)
            .details(self.details.as_str())
            .state(self.state.as_str())
            .assets(assets);
        // The listener's own file: the song alone, no links or buttons.
        if self.local {
            return self.with_clock(activity);
        }
        activity = activity.details_url(self.link.as_str()).buttons(buttons);
        // The artist's name opens the artist (see `artist_link`).
        if let Some(link) = &self.artist_link {
            activity = activity.state_url(link.as_str());
        }
        self.with_clock(activity)
    }

    fn with_clock<'a>(&self, mut activity: Activity<'a>) -> Activity<'a> {
        // Paused: no running clock.
        if self.playing {
            let mut ts = Timestamps::new().start(self.start_ms);
            if let Some(end) = self.end_ms {
                ts = ts.end(end);
            }
            activity = activity.timestamps(ts);
        }
        activity
    }
}

/// Discord takes 2 to 128 characters per line.
/// The second line: the artist, and while paused "⏸ Paused · Artist".
fn state_line(song: &Song) -> String {
    let artist = song.artist.as_deref().map(str::trim).filter(|a| a.chars().count() >= 2);
    if song.playing {
        return field(artist.unwrap_or(""), "Beatra");
    }
    let paused = label(song.paused_label.as_deref(), "Paused");
    match artist {
        Some(artist) => field(&format!("⏸ {paused} · {artist}"), "Beatra"),
        None => field(&format!("⏸ {paused}"), "Beatra"),
    }
}

fn field(text: &str, fallback: &str) -> String {
    let clean: String = text.chars().filter(|c| !c.is_control()).collect();
    let clean = clean.trim();
    let clean = if clean.chars().count() < 2 { fallback } else { clean };
    if clean.chars().count() <= 128 {
        return clean.to_string();
    }
    let mut cut: String = clean.chars().take(127).collect();
    cut.push('…');
    cut
}

fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

// ── The thread ───────────────────────────────────────────────────────────────

struct Conn {
    client: Option<DiscordIpcClient>,
    next_try: Instant,
    connected: Arc<Mutex<bool>>,
}

impl Conn {
    fn set_connected(&self, on: bool) {
        if let Ok(mut c) = self.connected.lock() {
            *c = on;
        }
    }

    /// A connection, opening one if it is time to try; None while Discord is not there.
    fn get(&mut self) -> Option<&mut DiscordIpcClient> {
        if self.client.is_none() {
            if Instant::now() < self.next_try {
                return None;
            }
            self.next_try = Instant::now() + RETRY;
            let mut client = DiscordIpcClient::new(DISCORD_APP_ID);
            // Discord not running is the usual case: not logged.
            if client.connect().is_err() {
                return None;
            }
            log::info!("discord: connected");
            self.set_connected(true);
            self.client = Some(client);
        }
        self.client.as_mut()
    }

    fn drop_conn(&mut self, why: &str) {
        if let Some(mut client) = self.client.take() {
            let _ = client.close();
            log::info!("discord: disconnected ({why})");
        }
        self.set_connected(false);
        self.next_try = Instant::now() + RETRY;
    }

    /// Sends and reads Discord's answer (so its replies never pile up unread).
    /// A failure drops the connection; it is opened again later.
    fn send(&mut self, shown: Option<&Shown>) -> bool {
        let Some(client) = self.get() else { return false };
        let sent = match shown {
            Some(s) => client.set_activity(s.activity()),
            None => client.clear_activity(),
        };
        let ok = sent.is_ok() && client.recv().is_ok();
        if !ok {
            self.drop_conn("Discord closed");
        }
        ok
    }
}

fn run(rx: Receiver<Msg>, connected: Arc<Mutex<bool>>) {
    let mut conn = Conn { client: None, next_try: Instant::now(), connected };
    let mut enabled = false;
    let mut song: Option<Song> = None;
    // When the latest report arrived: its position is as of then.
    let mut song_at = Instant::now();
    let mut paused_since: Option<Instant> = None;
    // What Discord shows (None: nothing), and when it was last told.
    let mut sent: Option<Shown> = None;
    let mut last_sent: Option<Instant> = None;

    loop {
        // Turned off, nothing happens by itself: the thread sleeps until told
        // something (no wake-up every second for nothing).
        let wait = if enabled { Duration::from_secs(1) } else { Duration::from_secs(3600) };
        match rx.recv_timeout(wait) {
            Ok(Msg::Enabled(on)) => {
                enabled = on;
                if !on {
                    if sent.is_some() {
                        let _ = conn.send(None);
                    }
                    sent = None;
                    conn.drop_conn("turned off");
                }
            }
            Ok(Msg::Now(next)) => {
                let was_playing = song.as_ref().is_some_and(|s| s.playing);
                match &next {
                    Some(s) if !s.playing && (was_playing || paused_since.is_none()) => paused_since = Some(Instant::now()),
                    Some(s) if s.playing => paused_since = None,
                    _ => {}
                }
                song = next;
                song_at = Instant::now();
            }
            Ok(Msg::Quit(done)) => {
                if sent.is_some() {
                    let _ = conn.send(None);
                }
                conn.drop_conn("quit");
                let _ = done.send(());
                return;
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return,
        }
        if !enabled {
            continue;
        }

        // What should be shown now.
        let want = song.as_ref().and_then(|s| {
            // Paused: what is shown stays a while; a song that has not played
            // (the last session, restored paused) is not shown at all.
            if !s.playing && (sent.is_none() || paused_since.is_some_and(|p| p.elapsed() >= PAUSE_CLEAR)) {
                return None;
            }
            // The position as of now, not as of the report.
            let mut s = s.clone();
            if s.playing {
                s.position += song_at.elapsed().as_secs_f64();
            }
            Some(Shown::from_song(&s, now_ms()))
        });
        let needed = match (&want, &sent) {
            (None, None) => false,
            (Some(w), Some(s)) => w.differs(s),
            _ => true,
        };
        // A lost connection: show the current state again once Discord is back.
        let reconnect = want.is_some() && conn.client.is_none();
        if !needed && !reconnect {
            continue;
        }
        if last_sent.is_some_and(|t| t.elapsed() < MIN_INTERVAL) {
            continue;
        }
        if conn.client.is_none() && Instant::now() < conn.next_try {
            continue;
        }
        if conn.send(want.as_ref()) {
            sent = want;
            last_sent = Some(Instant::now());
        } else {
            sent = None;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn song(playing: bool, position: f64) -> Song {
        Song {
            key: "abcdefghijk".into(),
            title: "Song".into(),
            artist: Some("Artist".into()),
            artwork: Some("https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg".into()),
            duration: 200.0,
            position,
            playing,
            track_id: Some("d558f590f0fb6b4ac349acd7".into()),
            listen_label: Some("Dinle".into()),
            get_label: None,
            paused_label: Some("Duraklatıldı".into()),
            local: false,
        }
    }

    #[test]
    fn a_local_file_has_no_links() {
        let mut own = song(true, 10.0);
        (own.local, own.track_id, own.artwork) = (true, None, Some("localcover://localhost/0123456789abcdef0123456789abcdef".into()));
        let s = Shown::from_song(&own, 1_000_000);
        assert_eq!(s.image, LOGO);
        let activity = serde_json::to_value(s.activity()).unwrap();
        assert_eq!(activity["details"], "Song");
        assert!(activity.get("buttons").is_none_or(|b| b.is_null()), "{activity}");
        assert!(activity.get("details_url").is_none_or(|b| b.is_null()), "{activity}");
        assert!(activity["assets"].get("large_url").is_none_or(|b| b.is_null()), "{activity}");
        assert!(activity.get("timestamps").is_some());
    }

    #[test]
    fn app_id_shape() {
        assert!(!valid_app_id(""));
        assert!(!valid_app_id("12345"));
        assert!(!valid_app_id("12345678901234567x"));
        assert!(valid_app_id("123456789012345678"));
    }

    #[test]
    fn fields_fit_discord() {
        assert_eq!(field("a", "Beatra"), "Beatra");
        assert_eq!(field("  Hi\u{7}  ", "Beatra"), "Hi");
        let long = "x".repeat(300);
        assert_eq!(field(&long, "Beatra").chars().count(), 128);
    }

    #[test]
    fn cover_only_from_allowed_hosts() {
        let s = Shown::from_song(&song(true, 0.0), 1_000_000);
        assert!(s.image.starts_with("https://i.ytimg.com/"));
        let mut other = song(true, 0.0);
        other.artwork = Some("https://evil.example/x.jpg".into());
        assert_eq!(Shown::from_song(&other, 0).image, LOGO);
        other.artwork = Some("http://i.ytimg.com/x.jpg".into());
        assert_eq!(Shown::from_song(&other, 0).image, LOGO);
    }

    #[test]
    fn song_and_artist_links() {
        let s = Shown::from_song(&song(true, 0.0), 0);
        assert_eq!(s.link, "https://beatra.app/go/song/d558f590f0fb6b4ac349acd7?ref=discord-rpc");
        assert_eq!(s.artist_link.as_deref(), Some("https://beatra.app/go/artist/d558f590f0fb6b4ac349acd7?ref=discord-rpc"));
        // Not in the catalogue: the download page for the song, nothing on the artist.
        let mut other = song(true, 0.0);
        other.track_id = None;
        let s = Shown::from_song(&other, 0);
        assert_eq!((s.link.as_str(), s.has_song, s.artist_link), (DOWNLOAD, false, None));
        // An id that isn't one: no links built from it.
        other.track_id = Some("../../evil?x=1".into());
        assert_eq!(Shown::from_song(&other, 0).artist_link, None);
        // No artist name to click: no artist link.
        let mut nameless = song(true, 0.0);
        nameless.artist = None;
        assert_eq!(Shown::from_song(&nameless, 0).artist_link, None);
    }

    #[test]
    fn timestamps_and_changes() {
        let a = Shown::from_song(&song(true, 10.0), 100_000);
        assert_eq!(a.start_ms, 90_000);
        assert_eq!(a.end_ms, Some(290_000));
        // The same song a moment later: nothing to send.
        let b = Shown::from_song(&song(true, 15.0), 105_200);
        assert!(!b.differs(&a));
        // A seek: sent.
        let c = Shown::from_song(&song(true, 60.0), 105_200);
        assert!(c.differs(&a));
        // Paused: sent, and it says so.
        let d = Shown::from_song(&song(false, 15.0), 105_000);
        assert!(d.differs(&a));
        assert_eq!(d.state, "⏸ Duraklatıldı · Artist");
        assert_eq!(a.state, "Artist");
        // No artist (one's own music), no label from the page.
        let mut bare = song(false, 15.0);
        bare.artist = None;
        bare.paused_label = None;
        assert_eq!(Shown::from_song(&bare, 105_000).state, "⏸ Paused");
    }

    /// The whole exchange with a stand-in for Discord's local socket: the
    /// handshake, a "Listening" activity, clearing it, and a Discord that went away.
    #[cfg(unix)]
    #[test]
    fn talks_to_a_discord_socket() {
        use std::io::{Read, Write};
        use std::os::unix::net::UnixListener;

        let dir = std::env::temp_dir().join(format!("beatra-discord-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let listener = UnixListener::bind(dir.join("discord-ipc-0")).unwrap();
        // Looked at first by the client (macOS has no XDG_RUNTIME_DIR of its own).
        std::env::set_var("XDG_RUNTIME_DIR", &dir);

        let server = std::thread::spawn(move || {
            let (mut sock, _) = listener.accept().unwrap();
            let mut frames = Vec::new();
            let read = |sock: &mut std::os::unix::net::UnixStream| -> Option<(u32, serde_json::Value)> {
                let mut head = [0u8; 8];
                sock.read_exact(&mut head).ok()?;
                let op = u32::from_le_bytes(head[..4].try_into().unwrap());
                let len = u32::from_le_bytes(head[4..].try_into().unwrap()) as usize;
                let mut body = vec![0u8; len];
                sock.read_exact(&mut body).ok()?;
                Some((op, serde_json::from_slice(&body).unwrap()))
            };
            let reply = |sock: &mut std::os::unix::net::UnixStream, body: &str| {
                let mut out = 1u32.to_le_bytes().to_vec();
                out.extend((body.len() as u32).to_le_bytes());
                out.extend(body.as_bytes());
                sock.write_all(&out).unwrap();
            };
            // Handshake, then two commands, each answered.
            for _ in 0..3 {
                let Some(frame) = read(&mut sock) else { break };
                reply(&mut sock, r#"{"cmd":"DISPATCH","evt":"READY","data":{}}"#);
                frames.push(frame);
            }
            frames
        });

        let connected = Arc::new(Mutex::new(false));
        let mut conn = Conn { client: None, next_try: Instant::now(), connected: connected.clone() };
        let shown = Shown::from_song(&song(true, 10.0), 100_000);
        assert!(conn.send(Some(&shown)));
        assert!(*connected.lock().unwrap());
        assert!(conn.send(None));
        let frames = server.join().unwrap();
        let _ = std::fs::remove_dir_all(&dir);

        assert_eq!(frames.len(), 3);
        assert_eq!(frames[0].0, 0, "handshake");
        assert_eq!(frames[0].1["v"], 1);
        let activity = &frames[1].1["args"]["activity"];
        assert_eq!(frames[1].1["cmd"], "SET_ACTIVITY");
        assert_eq!(activity["type"], 2, "Listening");
        assert_eq!(activity["status_display_type"], 2);
        assert_eq!(activity["details"], "Song");
        assert_eq!(activity["state"], "Artist");
        assert_eq!(activity["timestamps"]["start"], 90_000);
        assert_eq!(activity["timestamps"]["end"], 290_000);
        assert_eq!(activity["assets"]["large_image"], "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg");
        assert_eq!(activity["assets"]["small_image"], LOGO);
        assert_eq!(activity["details_url"], "https://beatra.app/go/song/d558f590f0fb6b4ac349acd7?ref=discord-rpc");
        assert_eq!(activity["state_url"], "https://beatra.app/go/artist/d558f590f0fb6b4ac349acd7?ref=discord-rpc");
        assert_eq!(activity["assets"]["large_url"], "https://beatra.app/go/song/d558f590f0fb6b4ac349acd7?ref=discord-rpc");
        assert_eq!(activity["buttons"][0]["label"], "Dinle");
        assert_eq!(activity["buttons"][0]["url"], "https://beatra.app/go/song/d558f590f0fb6b4ac349acd7?ref=discord-rpc");
        assert_eq!(activity["buttons"][1]["label"], "Listen with Beatra too");
        assert_eq!(activity["buttons"][1]["url"], "https://beatra.app/desktop");
        assert!(frames[2].1["args"]["activity"].is_null(), "cleared");

        // Discord went away: the send fails quietly and the connection is dropped.
        assert!(!conn.send(None));
        assert!(!*connected.lock().unwrap());
        assert!(conn.client.is_none());
    }
}
