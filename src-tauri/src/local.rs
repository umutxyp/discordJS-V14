//! The listener's own music files (Settings → Local files, the Local files page).
//!
//! The listener picks folders with the system's folder picker, opened from
//! here: the page never hands Rust a path. A thread walks the folders, reads
//! each song's tags, length and embedded cover (lofty), and keeps an index in
//! the app's data folder; a later scan reads again only the files whose size
//! or modification time changed. Covers become small JPEGs in the cache
//! folder, shown through the `localcover:` scheme by an id.
//!
//! The page only ever sees opaque ids (a hash of the file's path), never a
//! file's path. To play one, the native audio engine asks `open_media` for the
//! id, which looks the file up in the index and checks, on the file system as
//! it is now, that it still lies inside one of the chosen folders.

use std::collections::{HashMap, HashSet};
use std::io::Cursor;
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::http::{header, Request, Response, StatusCode};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::audio::source::{Complete, Media};
use crate::audio::decode::SourceError;
use crate::error::{AppError, AppResult};
use crate::AppState;

/// The most folders kept.
pub const MAX_FOLDERS: usize = 20;
/// How deep a scan goes below a chosen folder.
const MAX_DEPTH: usize = 12;
/// The most music files indexed, all folders together.
const MAX_FILES: usize = 50_000;
/// Covers are made this many pixels wide (and high) at most.
const COVER_SIZE: u32 = 320;
/// An embedded picture larger than this is left out.
const MAX_PICTURE_BYTES: usize = 16 * 1024 * 1024;
/// The index file's layout; another number starts a fresh index.
const INDEX_VERSION: u32 = 1;
/// The page hears how far a scan is at most this often.
const PROGRESS_EVERY: Duration = Duration::from_millis(250);
/// After the app starts, the folders are scanned again once it has settled.
const START_SCAN_DELAY: Duration = Duration::from_secs(8);
/// What the page's local songs carry instead of a YouTube id (see audio/mod.rs).
pub const KEY_PREFIX: &str = "local:";

/// The music files a scan looks at (by extension; the content decides the rest).
const AUDIO_EXTENSIONS: &[&str] = &["mp3", "m4a", "m4b", "aac", "alac", "flac", "ogg", "oga", "opus", "wav", "wave", "aif", "aiff", "aifc"];

// ── ids and paths ────────────────────────────────────────────────────────────

/// A song's id: 32 hex digits of a hash of its path. Stable while the file stays where it is.
fn id_for(path: &Path) -> String {
    let mut hash = Sha256::new();
    hash.update(b"beatra-local\0");
    hash.update(path.as_os_str().as_encoded_bytes());
    hex32(&hash.finalize())
}

fn hex32(bytes: &[u8]) -> String {
    bytes.iter().take(16).map(|b| format!("{b:02x}")).collect()
}

/// An id as the page may send one (also a cover's id).
pub fn valid_id(id: &str) -> bool {
    id.len() == 32 && id.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
}

/// The id in a song key from the page ("local:<id>"), if it is one.
pub fn key_id(key: &str) -> Option<&str> {
    key.strip_prefix(KEY_PREFIX).filter(|id| valid_id(id))
}

/// A folder as the settings file may keep it (settings.rs).
pub fn valid_folder_setting(folder: &str) -> bool {
    !folder.is_empty() && folder.len() <= 4096 && !folder.chars().any(char::is_control) && Path::new(folder).is_absolute()
}

/// Both canonical: `path` is `root` or lies below it. Component by component
/// (so /music2 is not inside /music); on macOS and Windows, whose disks
/// usually ignore case, letters may differ in case.
fn within(path: &Path, root: &Path) -> bool {
    if path.starts_with(root) {
        return true;
    }
    if !cfg!(any(target_os = "macos", windows)) {
        return false;
    }
    let mut p = path.components();
    for r in root.components() {
        let Some(c) = p.next() else { return false };
        let same = match (r, c) {
            (Component::Normal(a), Component::Normal(b)) => a.to_string_lossy().to_lowercase() == b.to_string_lossy().to_lowercase(),
            (Component::Prefix(a), Component::Prefix(b)) => a.as_os_str().to_string_lossy().to_lowercase() == b.as_os_str().to_string_lossy().to_lowercase(),
            (a, b) => a == b,
        };
        if !same {
            return false;
        }
    }
    true
}

/// A path as it is shown and kept: on Windows without the `\\?\` that
/// canonicalize adds (C:\Music, \\server\share\Music).
fn plain_path(path: &Path) -> PathBuf {
    #[cfg(windows)]
    {
        let text = path.to_string_lossy();
        if let Some(rest) = text.strip_prefix(r"\\?\UNC\") {
            return PathBuf::from(format!(r"\\{rest}"));
        }
        if let Some(rest) = text.strip_prefix(r"\\?\") {
            // Only a drive path (C:\...); other verbatim forms stay as they are.
            if rest.as_bytes().get(1) == Some(&b':') {
                return PathBuf::from(rest);
            }
        }
    }
    path.to_path_buf()
}

// ── the index ────────────────────────────────────────────────────────────────

/// One file as the index keeps it (on disk, in the app's data folder).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct Entry {
    id: String,
    path: PathBuf,
    size: u64,
    /// Modification time, ms since 1970 (0: unknown).
    mtime: u64,
    title: String,
    artist: Option<String>,
    album: Option<String>,
    album_artist: Option<String>,
    duration: f64,
    track_no: Option<u32>,
    disc_no: Option<u32>,
    year: Option<u32>,
    /// The cover's id (its file in the cover cache).
    cover: Option<String>,
    /// ReplayGain's track gain (dB), when the file has it.
    gain_db: Option<f64>,
    /// A format the native engine decodes (by the file's content).
    supported: bool,
}

#[derive(Serialize, Deserialize, Default)]
struct IndexFile {
    version: u32,
    entries: Vec<Entry>,
}

/// A song as the page gets it: no path.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalTrack {
    id: String,
    title: String,
    artist: Option<String>,
    album: Option<String>,
    album_artist: Option<String>,
    duration: f64,
    /// The cover's id: shown from localcover://<id> (src/lib/ipc.ts localCoverUrl).
    cover: Option<String>,
    track_no: Option<u32>,
    disc_no: Option<u32>,
    year: Option<u32>,
    /// Loudness relative to the app's common level (as YouTube's loudnessDb), from ReplayGain.
    loudness_db: Option<f64>,
}

impl From<&Entry> for LocalTrack {
    fn from(e: &Entry) -> Self {
        Self {
            id: e.id.clone(),
            title: e.title.clone(),
            artist: e.artist.clone(),
            album: e.album.clone(),
            album_artist: e.album_artist.clone(),
            duration: e.duration,
            cover: e.cover.clone(),
            track_no: e.track_no,
            disc_no: e.disc_no,
            year: e.year,
            loudness_db: e.gain_db.map(loudness_from_replaygain),
        }
    }
}

/// ReplayGain says how far a song is from -18 LUFS; the player's loudness is
/// relative to YouTube's -14 LUFS (see normalizeGainDb in src/player/dsp.ts).
fn loudness_from_replaygain(gain_db: f64) -> f64 {
    -(gain_db + 4.0)
}

/// A chosen folder as Settings shows it.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalFolder {
    /// The folder's own name (the whole path for a drive).
    name: String,
    path: String,
    /// Not there now (an unplugged drive, say): its songs stay out until it is back.
    missing: bool,
}

/// Where the library is: sent with `local_status` and the `local:status` event.
#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LocalStatus {
    scanning: bool,
    /// Music files looked at in the scan under way (or the last one).
    scanned: u32,
    /// Songs that play.
    tracks: u32,
    /// Files found that the engine cannot play (by their content).
    unsupported: u32,
    /// The scan stopped at MAX_FILES.
    limited: bool,
    /// When the last scan ended (ms since 1970).
    last_scan: Option<u64>,
    /// Counts changes to the songs: the page reloads them when it moves.
    revision: u64,
    folders: Vec<LocalFolder>,
}

#[derive(Default)]
struct Lib {
    loaded: bool,
    entries: HashMap<String, Entry>,
    status: LocalStatus,
}

impl Lib {
    fn count(&mut self) {
        self.status.tracks = self.entries.values().filter(|e| e.supported).count() as u32;
        self.status.unsupported = self.entries.values().filter(|e| !e.supported).count() as u32;
    }
}

#[derive(Default)]
struct ScanCtl {
    running: bool,
    again: bool,
}

pub struct LocalLibrary {
    index_path: Option<PathBuf>,
    covers_dir: Option<PathBuf>,
    /// The app's own folders, never scanned (its song cache holds music files).
    own_dirs: Vec<PathBuf>,
    /// Never scanned below the home folder: ~/Library and AppData are the system's.
    system_dirs: Vec<PathBuf>,
    lib: Mutex<Lib>,
    scan: Mutex<ScanCtl>,
}

impl LocalLibrary {
    pub fn new(app: &AppHandle) -> Self {
        let paths = app.path();
        let data = paths.app_data_dir().ok();
        let cache = paths.app_cache_dir().ok();
        let mut own_dirs: Vec<PathBuf> = [data.clone(), cache.clone(), paths.app_config_dir().ok(), paths.app_local_data_dir().ok()].into_iter().flatten().collect();
        own_dirs.retain(|d| d.is_absolute());
        let system_dirs = paths.home_dir().map(|h| vec![h.join("Library"), h.join("AppData")]).unwrap_or_default();
        Self {
            index_path: data.map(|d| d.join("local-library.json")),
            covers_dir: cache.map(|d| d.join("local-covers")),
            own_dirs,
            system_dirs,
            lib: Mutex::new(Lib::default()),
            scan: Mutex::new(ScanCtl::default()),
        }
    }

    /// Reads the index from disk the first time it is needed (not at start-up).
    fn ensure_loaded(&self, lib: &mut Lib) {
        if lib.loaded {
            return;
        }
        lib.loaded = true;
        let Some(path) = &self.index_path else { return };
        let Ok(bytes) = std::fs::read(path) else { return };
        match serde_json::from_slice::<IndexFile>(&bytes) {
            Ok(file) if file.version == INDEX_VERSION => {
                lib.entries = file.entries.into_iter().filter(|e| valid_id(&e.id)).map(|e| (e.id.clone(), e)).collect();
                lib.count();
                log::info!("local files: {} in the index", lib.entries.len());
            }
            Ok(_) => log::info!("local files: an index of another version, scanning afresh"),
            Err(e) => log::warn!("local files: the index could not be read ({e}), scanning afresh"),
        }
    }

    fn save(&self, entries: &HashMap<String, Entry>) {
        let Some(path) = &self.index_path else { return };
        // JSON holds text only: a file whose name is not (possible on Linux) is
        // left out and read again at the next start, instead of the whole index
        // failing to be written.
        let mut list: Vec<Entry> = entries.values().filter(|e| e.path.to_str().is_some()).cloned().collect();
        list.sort_by(|a, b| a.path.cmp(&b.path));
        let file = IndexFile { version: INDEX_VERSION, entries: list };
        let bytes = match serde_json::to_vec(&file) {
            Ok(bytes) => bytes,
            Err(e) => return log::warn!("local files: the index could not be saved ({e})"),
        };
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let tmp = path.with_extension("json.tmp");
        if std::fs::write(&tmp, bytes).and_then(|_| std::fs::rename(&tmp, path)).is_err() {
            log::warn!("local files: the index could not be saved");
        }
    }

    fn status(&self) -> LocalStatus {
        let mut lib = self.lib.lock().unwrap_or_else(|e| e.into_inner());
        self.ensure_loaded(&mut lib);
        lib.status.clone()
    }

    /// The file behind an id, checked: still in the index, still a file, and
    /// (resolved on the file system now) still inside one of `folders`.
    fn resolve(&self, folders: &[String], id: &str) -> Option<(PathBuf, bool)> {
        if !valid_id(id) {
            return None;
        }
        let (path, supported) = {
            let mut lib = self.lib.lock().unwrap_or_else(|e| e.into_inner());
            self.ensure_loaded(&mut lib);
            let e = lib.entries.get(id)?;
            (e.path.clone(), e.supported)
        };
        let real = std::fs::canonicalize(&path).ok()?;
        if !real.is_file() {
            return None;
        }
        let inside = folders.iter().filter_map(|f| std::fs::canonicalize(f).ok()).any(|root| within(&real, &root));
        inside.then_some((real, supported))
    }
}

// ── scanning ─────────────────────────────────────────────────────────────────

/// What a scan found.
struct Found {
    entries: HashMap<String, Entry>,
    limited: bool,
}

fn is_audio(path: &Path) -> bool {
    path.extension().and_then(|e| e.to_str()).is_some_and(|e| AUDIO_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
}

/// Folders a scan never enters: hidden ones, the system's, and app bundles.
fn skipped_dir(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    name.starts_with('.')
        || name.starts_with('$')
        || matches!(lower.as_str(), "system volume information" | "node_modules" | "@eadir" | "#recycle")
        || [".app", ".bundle", ".framework", ".photoslibrary", ".plugin", ".kext"].iter().any(|s| lower.ends_with(s))
}

#[cfg(windows)]
fn hidden_on_windows(meta: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    const HIDDEN: u32 = 0x2;
    const SYSTEM: u32 = 0x4;
    meta.file_attributes() & (HIDDEN | SYSTEM) != 0
}

#[cfg(not(windows))]
fn hidden_on_windows(_meta: &std::fs::Metadata) -> bool {
    false
}

fn mtime_ms(meta: &std::fs::Metadata) -> u64 {
    meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// Walks `roots` (canonical) and indexes the music files in them. A file
/// whose size and modification time match `old` keeps its entry (and its
/// cover, if that is still in the cache) without being read again.
/// `progress` hears the count of files looked at.
fn scan_folders(roots: &[PathBuf], skip: &[PathBuf], old: &HashMap<PathBuf, Entry>, covers: Option<&Path>, progress: &mut dyn FnMut(usize)) -> Found {
    let mut entries: HashMap<String, Entry> = HashMap::new();
    let mut visited: HashSet<PathBuf> = HashSet::new();
    let mut seen = 0usize;
    let mut limited = false;
    'roots: for root in roots {
        let mut stack: Vec<(PathBuf, usize)> = vec![(root.clone(), 0)];
        while let Some((dir, depth)) = stack.pop() {
            // Directory links are not followed; this guards against loops all the same.
            if !visited.insert(dir.clone()) || skip.iter().any(|s| within(&dir, s)) {
                continue;
            }
            let Ok(list) = std::fs::read_dir(&dir) else { continue };
            for item in list.flatten() {
                let name = item.file_name();
                let name = name.to_string_lossy();
                let Ok(kind) = item.file_type() else { continue };
                let path = item.path();
                if kind.is_dir() {
                    if depth < MAX_DEPTH && !skipped_dir(&name) && !(cfg!(windows) && item.metadata().is_ok_and(|m| hidden_on_windows(&m))) {
                        stack.push((path, depth + 1));
                    }
                    continue;
                }
                if name.starts_with('.') || !is_audio(&path) {
                    continue;
                }
                // A linked file counts only when what it points to is inside a chosen folder.
                let path = if kind.is_symlink() {
                    match std::fs::canonicalize(&path) {
                        Ok(real) if real.is_file() && roots.iter().any(|r| within(&real, r)) => real,
                        _ => continue,
                    }
                } else if kind.is_file() {
                    path
                } else {
                    continue;
                };
                if seen >= MAX_FILES {
                    limited = true;
                    break 'roots;
                }
                seen += 1;
                progress(seen);
                let Ok(meta) = std::fs::metadata(&path) else { continue };
                let (size, mtime) = (meta.len(), mtime_ms(&meta));
                let id = id_for(&path);
                if entries.contains_key(&id) {
                    continue;
                }
                // A file the engine could not play is looked at again: it may
                // play now (Opus files, once not decoded).
                let kept = old.get(&path).filter(|e| {
                    e.supported && e.size == size && e.mtime == mtime && e.id == id && e.cover.as_ref().is_none_or(|c| covers.is_some_and(|d| d.join(format!("{c}.jpg")).is_file()))
                });
                let entry = match kept {
                    Some(e) => e.clone(),
                    None => read_entry(&path, id.clone(), size, mtime, covers),
                };
                entries.insert(id, entry);
            }
        }
    }
    Found { entries, limited }
}

/// Text from a tag, trimmed; empty is none.
fn text(value: Option<std::borrow::Cow<'_, str>>) -> Option<String> {
    value.map(|v| v.trim().chars().filter(|c| !c.is_control()).take(300).collect::<String>()).filter(|v| !v.is_empty())
}

/// "-6.52 dB" → -6.52
fn parse_gain(raw: &str) -> Option<f64> {
    let number = raw.trim().trim_end_matches(|c: char| c.is_alphabetic() || c.is_whitespace()).trim();
    number.parse::<f64>().ok().filter(|g| g.is_finite() && g.abs() <= 60.0)
}

/// Reads a file's tags, length and cover. A file whose tags cannot be read
/// is still listed, by its file name: the decoder may well play it.
fn read_entry(path: &Path, id: String, size: u64, mtime: u64, covers: Option<&Path>) -> Entry {
    use lofty::file::{AudioFile, FileType, TaggedFileExt};
    use lofty::prelude::{Accessor, ItemKey};
    let stem = path.file_stem().map(|s| s.to_string_lossy().trim().to_string()).filter(|s| !s.is_empty()).unwrap_or_else(|| "?".into());
    let mut entry = Entry {
        id,
        path: path.to_path_buf(),
        size,
        mtime,
        title: stem,
        artist: None,
        album: None,
        album_artist: None,
        duration: 0.0,
        track_no: None,
        disc_no: None,
        year: None,
        cover: None,
        gain_db: None,
        // By the extension until the content says otherwise.
        supported: true,
    };
    let probed = lofty::probe::Probe::open(path).and_then(|p| p.guess_file_type().map_err(Into::into)).and_then(|p| p.read());
    let file = match probed {
        Ok(f) => f,
        Err(e) => {
            log::debug!("local files: tags of a file not read: {e}");
            return entry;
        }
    };
    entry.supported = matches!(file.file_type(), FileType::Aac | FileType::Aiff | FileType::Flac | FileType::Mpeg | FileType::Mp4 | FileType::Opus | FileType::Vorbis | FileType::Wav);
    let length = file.properties().duration().as_secs_f64();
    if length.is_finite() && length > 0.0 && length < 24.0 * 3600.0 {
        entry.duration = length;
    }
    let Some(tag) = file.primary_tag().or_else(|| file.first_tag()) else { return entry };
    if let Some(title) = text(tag.title()) {
        entry.title = title;
    }
    entry.artist = text(tag.artist());
    entry.album = text(tag.album());
    entry.album_artist = text(tag.get_string(ItemKey::AlbumArtist).map(Into::into));
    entry.track_no = tag.track().filter(|n| (1..10_000).contains(n));
    entry.disc_no = tag.disk().filter(|n| (1..1000).contains(n));
    entry.year = tag
        .date()
        .map(|d| d.year as u32)
        .or_else(|| tag.get_string(ItemKey::Year).and_then(|y| y.trim().get(..4)?.parse().ok()))
        .filter(|y| (1000..=3000).contains(y));
    entry.gain_db = tag.get_string(ItemKey::ReplayGainTrackGain).and_then(parse_gain);
    if let Some(dir) = covers {
        let pictures = tag.pictures();
        let picture = pictures.iter().find(|p| p.pic_type() == lofty::picture::PictureType::CoverFront).or_else(|| pictures.first());
        if let Some(p) = picture {
            entry.cover = cover_file(dir, p.data());
        }
    }
    entry
}

/// The cover's id (a hash of the picture: an album's songs share one file),
/// made into a small JPEG in `dir` the first time it is seen.
fn cover_file(dir: &Path, data: &[u8]) -> Option<String> {
    if data.is_empty() || data.len() > MAX_PICTURE_BYTES {
        return None;
    }
    let id = hex32(&Sha256::digest(data));
    let path = dir.join(format!("{id}.jpg"));
    if path.is_file() {
        return Some(id);
    }
    let mut reader = image::ImageReader::new(Cursor::new(data)).with_guessed_format().ok()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(10_000);
    limits.max_image_height = Some(10_000);
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    let picture = reader.decode().ok()?;
    let small = picture.thumbnail(COVER_SIZE, COVER_SIZE).to_rgb8();
    let mut out = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, 85).encode_image(&small).ok()?;
    std::fs::create_dir_all(dir).ok()?;
    let tmp = dir.join(format!("{id}.tmp"));
    std::fs::write(&tmp, &out).and_then(|_| std::fs::rename(&tmp, &path)).ok()?;
    Some(id)
}

/// Covers no song points to any more go.
fn sweep_covers(dir: &Path, entries: &HashMap<String, Entry>) {
    let used: HashSet<&str> = entries.values().filter_map(|e| e.cover.as_deref()).collect();
    let Ok(list) = std::fs::read_dir(dir) else { return };
    for item in list.flatten() {
        let name = item.file_name();
        let name = name.to_string_lossy();
        let id = name.strip_suffix(".jpg").or_else(|| name.strip_suffix(".tmp")).unwrap_or("");
        if !used.contains(id) {
            let _ = std::fs::remove_file(item.path());
        }
    }
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn emit(app: &AppHandle, status: &LocalStatus) {
    let _ = app.emit_to("main", "local:status", status);
}

/// The chosen folders as Settings shows them, and the canonical paths of those that are there.
fn folders_now(app: &AppHandle) -> (Vec<LocalFolder>, Vec<PathBuf>) {
    let folders = app.state::<AppState>().settings.get().local_folders;
    let mut shown = Vec::new();
    let mut roots = Vec::new();
    for f in folders {
        let real = std::fs::canonicalize(&f).ok().filter(|p| p.is_dir());
        let path = Path::new(&f);
        let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| f.clone());
        shown.push(LocalFolder { name, path: f.clone(), missing: real.is_none() });
        if let Some(r) = real {
            roots.push(r);
        }
    }
    (shown, roots)
}

/// Scans the folders on a thread of its own; asked again while one runs, it
/// runs once more after it.
pub fn request_scan(app: &AppHandle) {
    let library = app.state::<Arc<LocalLibrary>>().inner().clone();
    {
        let mut ctl = library.scan.lock().unwrap_or_else(|e| e.into_inner());
        if ctl.running {
            ctl.again = true;
            return;
        }
        ctl.running = true;
    }
    let app = app.clone();
    let spawned = std::thread::Builder::new().name("local-scan".into()).spawn(move || loop {
        let run = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| run_scan(&app, &library)));
        if run.is_err() {
            log::error!("local files: the scan failed (see the panic above)");
        }
        let mut ctl = library.scan.lock().unwrap_or_else(|e| e.into_inner());
        if ctl.again {
            ctl.again = false;
            continue;
        }
        ctl.running = false;
        return;
    });
    if spawned.is_err() {
        log::error!("local files: no thread for the scan");
    }
}

fn run_scan(app: &AppHandle, library: &LocalLibrary) {
    let started = Instant::now();
    let (folders, roots) = folders_now(app);
    let old: HashMap<PathBuf, Entry> = {
        let mut lib = library.lib.lock().unwrap_or_else(|e| e.into_inner());
        library.ensure_loaded(&mut lib);
        lib.status.scanning = true;
        lib.status.scanned = 0;
        lib.status.folders = folders;
        emit(app, &lib.status);
        lib.entries.values().map(|e| (e.path.clone(), e.clone())).collect()
    };
    let mut skip: Vec<PathBuf> = library.own_dirs.iter().chain(library.system_dirs.iter()).filter_map(|d| std::fs::canonicalize(d).ok()).collect();
    // A chosen folder that is itself one of them (someone picked ~/Library/Music) is scanned all the same.
    skip.retain(|s| !roots.iter().any(|r| within(r, s)));
    let mut last = Instant::now();
    let mut report = |n: usize| {
        if last.elapsed() >= PROGRESS_EVERY {
            last = Instant::now();
            let mut lib = library.lib.lock().unwrap_or_else(|e| e.into_inner());
            lib.status.scanned = n as u32;
            emit(app, &lib.status);
        }
    };
    let found = scan_folders(&roots, &skip, &old, library.covers_dir.as_deref(), &mut report);
    // Songs of a folder that is not there now (an unplugged drive) stay out of the list until it is back.
    let changed = found.entries.len() != old.len() || found.entries.values().any(|e| old.get(&e.path) != Some(e));
    if changed {
        library.save(&found.entries);
    }
    if let Some(dir) = &library.covers_dir {
        if !found.limited {
            sweep_covers(dir, &found.entries);
        }
    }
    let mut lib = library.lib.lock().unwrap_or_else(|e| e.into_inner());
    let scanned = found.entries.len();
    lib.entries = found.entries;
    lib.count();
    lib.status.scanning = false;
    lib.status.scanned = scanned as u32;
    lib.status.limited = found.limited;
    lib.status.last_scan = Some(now_ms());
    if changed {
        lib.status.revision += 1;
    }
    log::info!(
        "local files: {} songs ({} not playable) in {} folders, scanned in {} ms{}",
        lib.status.tracks,
        lib.status.unsupported,
        roots.len(),
        started.elapsed().as_millis(),
        if found.limited { ", stopped at the limit" } else { "" }
    );
    emit(app, &lib.status);
}

/// At start-up: once the app has settled, the folders are scanned again (files added meanwhile).
pub fn start(app: &AppHandle) {
    let app = app.clone();
    let _ = std::thread::Builder::new().name("local-start".into()).spawn(move || {
        std::thread::sleep(START_SCAN_DELAY);
        if !app.state::<AppState>().settings.get().local_folders.is_empty() {
            request_scan(&app);
        }
    });
}

// ── playback ─────────────────────────────────────────────────────────────────

fn mime_for(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase()).as_deref() {
        Some("mp3") => "audio/mpeg",
        Some("flac") => "audio/flac",
        Some("ogg" | "oga" | "opus") => "audio/ogg",
        Some("wav" | "wave") => "audio/wav",
        Some("aif" | "aiff" | "aifc") => "audio/aiff",
        Some("aac") => "audio/aac",
        _ => "audio/mp4",
    }
}

/// The file behind a local song's id, for the native engine (audio/mod.rs).
/// Every failure is `Io`: the page shows "this file can't be played" (and the
/// web engine is not tried: it cannot read the listener's files).
pub fn open_media(app: &AppHandle, id: &str) -> Result<Media, SourceError> {
    let library = app.state::<Arc<LocalLibrary>>();
    let folders = app.state::<AppState>().settings.get().local_folders;
    let Some((path, supported)) = library.resolve(&folders, id) else {
        return Err(SourceError::Io("local file not found or outside the chosen folders".into()));
    };
    if !supported {
        return Err(SourceError::Io("local file in a format the engine does not decode".into()));
    }
    let total = std::fs::metadata(&path).map_err(|e| SourceError::Io(e.to_string()))?.len();
    let mime = mime_for(&path).to_string();
    Ok(Media { video_id: format!("{KEY_PREFIX}{id}"), path, total, mime, cached: true, progress: Arc::new(Complete) })
}

// ── covers ───────────────────────────────────────────────────────────────────

/// `localcover://<id>`: a cover from the cover cache, for the app's own pages only.
pub fn serve_cover(app: &AppHandle, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let plain = |status: StatusCode| Response::builder().status(status).body(Vec::new()).unwrap_or_default();
    if request.method() != tauri::http::Method::GET {
        return plain(StatusCode::METHOD_NOT_ALLOWED);
    }
    // Another page (the hidden YouTube windows) is not told which songs the listener has.
    if let Some(origin) = request.headers().get(header::ORIGIN) {
        let ok = matches!(origin.to_str().unwrap_or(""), "tauri://localhost" | "http://tauri.localhost" | "https://tauri.localhost")
            || (cfg!(debug_assertions) && origin.to_str().unwrap_or("").starts_with("http://127.0.0.1:"));
        if !ok {
            return plain(StatusCode::FORBIDDEN);
        }
    }
    let id = request.uri().path().trim_start_matches('/');
    let id = id.strip_suffix(".jpg").unwrap_or(id);
    let Some(dir) = valid_id(id).then(|| app.state::<Arc<LocalLibrary>>().covers_dir.clone()).flatten() else {
        return plain(StatusCode::NOT_FOUND);
    };
    match std::fs::read(dir.join(format!("{id}.jpg"))) {
        Ok(bytes) => Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, "image/jpeg")
            // The same id is always the same picture.
            .header(header::CACHE_CONTROL, "public, max-age=31536000, immutable")
            .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
            .body(bytes)
            .unwrap_or_else(|_| plain(StatusCode::INTERNAL_SERVER_ERROR)),
        Err(_) => plain(StatusCode::NOT_FOUND),
    }
}

// ── commands ─────────────────────────────────────────────────────────────────

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AddResult {
    /// "added", "cancelled", "duplicate" (already in a chosen folder), "limit" (MAX_FOLDERS) or "invalid".
    outcome: &'static str,
    status: LocalStatus,
}

/// Settings → Local files → Add a folder: the system's folder picker, opened
/// here. `title`: the picker's title in the listener's language.
#[tauri::command(async)]
pub async fn local_folders_add(app: AppHandle, library: State<'_, Arc<LocalLibrary>>, title: String) -> AppResult<AddResult> {
    let title: String = title.chars().filter(|c| !c.is_control()).take(120).collect();
    let current = app.state::<AppState>().settings.get().local_folders;
    if current.len() >= MAX_FOLDERS {
        return Ok(AddResult { outcome: "limit", status: library.status() });
    }
    let (tx, rx) = tokio::sync::oneshot::channel::<Option<PathBuf>>();
    let main = app.get_webview_window("main");
    let start_in = app.path().audio_dir().ok();
    app.run_on_main_thread(move || {
        let mut dialog = rfd::AsyncFileDialog::new();
        if !title.trim().is_empty() {
            dialog = dialog.set_title(title);
        }
        if let Some(dir) = start_in {
            dialog = dialog.set_directory(dir);
        }
        if let Some(window) = &main {
            dialog = dialog.set_parent(window);
        }
        let picking = dialog.pick_folder();
        std::thread::spawn(move || {
            let picked = tauri::async_runtime::block_on(picking).map(|h| h.path().to_path_buf());
            let _ = tx.send(picked);
        });
    })?;
    let Ok(Some(picked)) = rx.await else {
        return Ok(AddResult { outcome: "cancelled", status: library.status() });
    };
    let outcome = tauri::async_runtime::spawn_blocking(move || add_folder(&app, &picked)).await.map_err(|_| AppError::Internal)??;
    Ok(AddResult { outcome, status: library.status() })
}

fn add_folder(app: &AppHandle, picked: &Path) -> AppResult<&'static str> {
    let Ok(real) = std::fs::canonicalize(picked) else { return Ok("invalid") };
    // The whole disk of a Mac or Linux system would be the system's files.
    if !real.is_dir() || (cfg!(unix) && real.parent().is_none()) {
        return Ok("invalid");
    }
    let shown = plain_path(&real).to_string_lossy().into_owned();
    if !valid_folder_setting(&shown) {
        return Ok("invalid");
    }
    let mut outcome = "added";
    app.state::<AppState>().settings.update(|s| {
        let existing: Vec<(String, Option<PathBuf>)> = s.local_folders.iter().map(|f| (f.clone(), std::fs::canonicalize(f).ok())).collect();
        if existing.iter().any(|(_, r)| r.as_ref().is_some_and(|r| within(&real, r))) {
            outcome = "duplicate";
            return;
        }
        // Folders inside the new one are part of it now.
        s.local_folders = existing.into_iter().filter(|(_, r)| !r.as_ref().is_some_and(|r| within(r, &real))).map(|(f, _)| f).collect();
        if s.local_folders.len() >= MAX_FOLDERS {
            outcome = "limit";
            return;
        }
        s.local_folders.push(shown);
    })?;
    if outcome == "added" {
        log::info!("local files: a folder was added");
        request_scan(app);
    }
    Ok(outcome)
}

/// Settings → Local files → Remove: the folder at `index` in the list
/// (its songs leave the library; the files stay where they are).
/// On a blocking thread: the settings file is written and every folder is
/// looked up on disk, and a command marked async would run on the async
/// runtime's workers instead (which the media:// answers share).
#[tauri::command]
pub async fn local_folders_remove(app: AppHandle, library: State<'_, Arc<LocalLibrary>>, index: usize) -> AppResult<LocalStatus> {
    let library = library.inner().clone();
    tauri::async_runtime::spawn_blocking(move || remove_folder(&app, &library, index)).await.map_err(|_| AppError::Internal)?
}

fn remove_folder(app: &AppHandle, library: &LocalLibrary, index: usize) -> AppResult<LocalStatus> {
    let mut found = false;
    app.state::<AppState>().settings.update(|s| {
        if index < s.local_folders.len() {
            s.local_folders.remove(index);
            found = true;
        }
    })?;
    if !found {
        return Err(AppError::InvalidInput);
    }
    let (folders, _) = folders_now(app);
    {
        let mut lib = library.lib.lock().map_err(|_| AppError::Internal)?;
        lib.status.folders = folders;
    }
    request_scan(app);
    Ok(library.status())
}

/// Scan the folders again now (files added, moved or changed).
#[tauri::command(async)]
pub fn local_scan(app: AppHandle) {
    request_scan(&app);
}

#[tauri::command(async)]
pub fn local_status(app: AppHandle, library: State<'_, Arc<LocalLibrary>>) -> LocalStatus {
    let mut status = library.status();
    if status.folders.is_empty() && !status.scanning {
        status.folders = folders_now(&app).0;
    }
    status
}

/// One song, as the player starts it: its loudness (for normalisation) and
/// length, and whether it is still in the library. Null: not (any more).
#[tauri::command(async)]
pub fn local_track(library: State<'_, Arc<LocalLibrary>>, id: String) -> Option<LocalTrack> {
    if !valid_id(&id) {
        return None;
    }
    let mut lib = library.lib.lock().unwrap_or_else(|e| e.into_inner());
    library.ensure_loaded(&mut lib);
    lib.entries.get(&id).filter(|e| e.supported).map(LocalTrack::from)
}

/// The songs, ordered by artist, album, disc, number and title. Files the
/// engine cannot play are left out: Settings says how many there are.
#[tauri::command(async)]
pub fn local_library(library: State<'_, Arc<LocalLibrary>>) -> Vec<LocalTrack> {
    let mut lib = library.lib.lock().unwrap_or_else(|e| e.into_inner());
    library.ensure_loaded(&mut lib);
    let mut list: Vec<&Entry> = lib.entries.values().filter(|e| e.supported).collect();
    let key = |e: &Entry| {
        (
            e.album_artist.as_deref().or(e.artist.as_deref()).unwrap_or("").to_lowercase(),
            e.album.as_deref().unwrap_or("").to_lowercase(),
            e.disc_no.unwrap_or(0),
            e.track_no.unwrap_or(0),
            e.title.to_lowercase(),
        )
    };
    list.sort_by_cached_key(|e| key(e));
    list.into_iter().map(LocalTrack::from).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("beatra-local-test-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::canonicalize(dir).unwrap()
    }

    /// A short 16-bit mono WAV with a RIFF INFO tag (title, artist, album, track).
    fn wav_with_tags(title: &str, artist: &str) -> Vec<u8> {
        let rate = 8000u32;
        let n = rate / 2;
        let mut data = Vec::new();
        for i in 0..n {
            let v = ((i as f64 * 0.05).sin() * 8000.0) as i16;
            data.extend_from_slice(&v.to_le_bytes());
        }
        let field = |id: &[u8; 4], value: &str| {
            let mut v = value.as_bytes().to_vec();
            v.push(0);
            if v.len() % 2 == 1 {
                v.push(0);
            }
            let mut out = id.to_vec();
            out.extend_from_slice(&(v.len() as u32).to_le_bytes());
            out.extend_from_slice(&v);
            out
        };
        let mut info = b"INFO".to_vec();
        info.extend(field(b"INAM", title));
        info.extend(field(b"IART", artist));
        info.extend(field(b"IPRD", "Fixtures"));
        info.extend(field(b"IPRT", "7"));
        let mut body = b"WAVEfmt ".to_vec();
        body.extend_from_slice(&16u32.to_le_bytes());
        body.extend_from_slice(&1u16.to_le_bytes());
        body.extend_from_slice(&1u16.to_le_bytes());
        body.extend_from_slice(&rate.to_le_bytes());
        body.extend_from_slice(&(rate * 2).to_le_bytes());
        body.extend_from_slice(&2u16.to_le_bytes());
        body.extend_from_slice(&16u16.to_le_bytes());
        body.extend_from_slice(b"data");
        body.extend_from_slice(&(data.len() as u32).to_le_bytes());
        body.extend_from_slice(&data);
        body.extend_from_slice(b"LIST");
        body.extend_from_slice(&(info.len() as u32).to_le_bytes());
        body.extend_from_slice(&info);
        let mut out = b"RIFF".to_vec();
        out.extend_from_slice(&(body.len() as u32).to_le_bytes());
        out.extend_from_slice(&body);
        out
    }

    #[test]
    fn ids_and_keys() {
        let id = id_for(Path::new("/music/a.mp3"));
        assert!(valid_id(&id));
        assert_ne!(id, id_for(Path::new("/music/b.mp3")));
        assert_eq!(id, id_for(Path::new("/music/a.mp3")));
        assert_eq!(key_id(&format!("local:{id}")), Some(id.as_str()));
        for bad in ["local:", "local:../../etc/passwd", "dQw4w9WgXcQ", &format!("local:{}", id.to_uppercase()), &format!("local:{id}0")] {
            assert_eq!(key_id(bad), None, "{bad}");
        }
        assert!(!valid_id("../0123456789abcdef0123456789abc"));
    }

    #[test]
    fn folder_settings() {
        let abs = if cfg!(windows) { r"C:\Music" } else { "/home/me/Music" };
        assert!(valid_folder_setting(abs));
        for bad in ["", "Music", "./Music", "/home/me/a\nb"] {
            assert!(!valid_folder_setting(bad), "{bad:?}");
        }
        assert!(!valid_folder_setting(&format!("/{}", "x".repeat(5000))));
    }

    #[test]
    fn containment_is_by_whole_components() {
        let root = if cfg!(windows) { PathBuf::from(r"C:\Music") } else { PathBuf::from("/music") };
        let inside = root.join("Artist").join("song.mp3");
        assert!(within(&inside, &root));
        assert!(within(&root, &root));
        let sibling = if cfg!(windows) { PathBuf::from(r"C:\Music2\song.mp3") } else { PathBuf::from("/music2/song.mp3") };
        assert!(!within(&sibling, &root));
        let parent = root.parent().unwrap().join("song.mp3");
        assert!(!within(&parent, &root));
        // Case: the same folder on the disks of macOS and Windows; another one on Linux.
        let upper = PathBuf::from(root.to_string_lossy().to_uppercase()).join("x.mp3");
        assert_eq!(within(&upper, &root), cfg!(any(target_os = "macos", windows)));
    }

    #[cfg(windows)]
    #[test]
    fn windows_paths_are_shown_plain() {
        assert_eq!(plain_path(Path::new(r"\\?\C:\Music")), PathBuf::from(r"C:\Music"));
        assert_eq!(plain_path(Path::new(r"\\?\UNC\nas\share\Music")), PathBuf::from(r"\\nas\share\Music"));
    }

    #[test]
    fn a_file_outside_the_folders_does_not_play() {
        let dir = temp_dir("resolve");
        let music = dir.join("music");
        let other = dir.join("other");
        std::fs::create_dir_all(&music).unwrap();
        std::fs::create_dir_all(&other).unwrap();
        let inside = music.join("in.wav");
        let outside = other.join("out.wav");
        std::fs::write(&inside, wav_with_tags("In", "A")).unwrap();
        std::fs::write(&outside, wav_with_tags("Out", "B")).unwrap();
        let library = LocalLibrary {
            index_path: None,
            covers_dir: None,
            own_dirs: Vec::new(),
            system_dirs: Vec::new(),
            lib: Mutex::new(Lib { loaded: true, ..Lib::default() }),
            scan: Mutex::new(ScanCtl::default()),
        };
        let a = read_entry(&inside, id_for(&inside), 1, 1, None);
        let b = read_entry(&outside, id_for(&outside), 1, 1, None);
        let (ida, idb) = (a.id.clone(), b.id.clone());
        {
            let mut lib = library.lib.lock().unwrap();
            lib.entries.insert(ida.clone(), a);
            lib.entries.insert(idb.clone(), b);
        }
        let folders = vec![music.to_string_lossy().into_owned()];
        assert_eq!(library.resolve(&folders, &ida).map(|r| r.0), Some(std::fs::canonicalize(&inside).unwrap()));
        // In the index, but not in a chosen folder (the folder was removed, say).
        assert!(library.resolve(&folders, &idb).is_none());
        // Not an id, or not in the index.
        assert!(library.resolve(&folders, "../in.wav").is_none());
        assert!(library.resolve(&folders, &"0".repeat(32)).is_none());
        // The file is gone.
        std::fs::remove_file(&inside).unwrap();
        assert!(library.resolve(&folders, &ida).is_none());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn reads_tags_of_a_generated_file() {
        let dir = temp_dir("tags");
        let path = dir.join("01 untitled.wav");
        std::fs::write(&path, wav_with_tags("Gece Yarısı", "Sezen")).unwrap();
        let e = read_entry(&path, id_for(&path), 1, 1, None);
        assert_eq!(e.title, "Gece Yarısı");
        assert_eq!(e.artist.as_deref(), Some("Sezen"));
        assert_eq!(e.album.as_deref(), Some("Fixtures"));
        assert_eq!(e.track_no, Some(7));
        assert!(e.supported);
        assert!((e.duration - 0.5).abs() < 0.05, "{}", e.duration);
        // Not readable as audio: listed by its file name.
        let junk = dir.join("Broken Song.mp3");
        std::fs::write(&junk, b"not really an mp3").unwrap();
        let j = read_entry(&junk, id_for(&junk), 1, 1, None);
        assert_eq!(j.title, "Broken Song");
        assert_eq!(j.artist, None);
        // An Ogg Opus file plays (the native engine decodes Opus: decode.rs).
        let opus = dir.join("tone.opus");
        std::fs::write(&opus, include_bytes!("audio/testdata/tone.opus")).unwrap();
        let o = read_entry(&opus, id_for(&opus), 1, 1, None);
        assert!(o.supported);
        assert!((o.duration - 1.5).abs() < 0.05, "{}", o.duration);
        assert_eq!(mime_for(&opus), "audio/ogg");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn scans_folders_and_reuses_what_did_not_change() {
        let dir = temp_dir("scan");
        std::fs::create_dir_all(dir.join("Album/CD1")).unwrap();
        std::fs::create_dir_all(dir.join(".hidden")).unwrap();
        std::fs::create_dir_all(dir.join("Some.app/Contents")).unwrap();
        std::fs::write(dir.join("Album/CD1/a.wav"), wav_with_tags("A", "X")).unwrap();
        std::fs::write(dir.join("Album/b.WAV"), wav_with_tags("B", "X")).unwrap();
        std::fs::write(dir.join("Album/cover.jpg"), b"jpeg").unwrap();
        std::fs::write(dir.join(".hidden/c.wav"), wav_with_tags("C", "X")).unwrap();
        std::fs::write(dir.join("Some.app/Contents/d.wav"), wav_with_tags("D", "X")).unwrap();
        std::fs::write(dir.join("._a.wav"), b"AppleDouble").unwrap();
        // Too deep.
        let mut deep = dir.clone();
        for i in 0..=MAX_DEPTH {
            deep = deep.join(format!("d{i}"));
        }
        std::fs::create_dir_all(&deep).unwrap();
        std::fs::write(deep.join("deep.wav"), wav_with_tags("Deep", "X")).unwrap();
        // A link back up the tree is not followed.
        #[cfg(unix)]
        let _ = std::os::unix::fs::symlink(&dir, dir.join("Album/loop"));

        let roots = vec![dir.clone()];
        let mut ticks = 0;
        let found = scan_folders(&roots, &[], &HashMap::new(), None, &mut |_| ticks += 1);
        let mut titles: Vec<&str> = found.entries.values().map(|e| e.title.as_str()).collect();
        titles.sort();
        assert_eq!(titles, ["A", "B"]);
        assert_eq!(ticks, 2);
        assert!(!found.limited);

        // Again, nothing changed: entries are kept as they were (a changed title in the old index shows it was not re-read).
        let mut old: HashMap<PathBuf, Entry> = found.entries.values().map(|e| (e.path.clone(), e.clone())).collect();
        for e in old.values_mut() {
            e.title = format!("{} (kept)", e.title);
        }
        let again = scan_folders(&roots, &[], &old, None, &mut |_| {});
        assert!(again.entries.values().all(|e| e.title.ends_with("(kept)")));
        // A file that changed is read again.
        std::fs::write(dir.join("Album/b.WAV"), wav_with_tags("B2", "X")).unwrap();
        let mut old2 = old.clone();
        for e in old2.values_mut() {
            if e.path.ends_with("b.WAV") {
                e.size += 1;
            }
        }
        let third = scan_folders(&roots, &[], &old2, None, &mut |_| {});
        assert!(third.entries.values().any(|e| e.title == "B2"));
        // A skipped folder (the app's own cache, say) is not looked into.
        let skipped = scan_folders(&roots, &[dir.join("Album/CD1")], &HashMap::new(), None, &mut |_| {});
        assert_eq!(skipped.entries.len(), 1);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn covers_become_small_jpegs_shared_by_content() {
        let dir = temp_dir("covers");
        let mut png = Vec::new();
        let picture = image::RgbImage::from_fn(900, 600, |x, y| image::Rgb([(x % 256) as u8, (y % 256) as u8, 90]));
        image::DynamicImage::ImageRgb8(picture).write_to(&mut Cursor::new(&mut png), image::ImageFormat::Png).unwrap();
        let id = cover_file(&dir, &png).unwrap();
        assert!(valid_id(&id));
        assert_eq!(cover_file(&dir, &png), Some(id.clone()));
        let bytes = std::fs::read(dir.join(format!("{id}.jpg"))).unwrap();
        assert!(bytes.starts_with(&[0xFF, 0xD8, 0xFF]));
        let small = image::load_from_memory(&bytes).unwrap();
        assert_eq!((small.width(), small.height()), (COVER_SIZE, 213));
        assert_eq!(cover_file(&dir, b"not a picture"), None);
        // Covers no song uses go.
        sweep_covers(&dir, &HashMap::new());
        assert!(!dir.join(format!("{id}.jpg")).exists());
        let _ = std::fs::remove_dir_all(dir);
    }

    /// An MP3 with ID3 tags, ReplayGain and an embedded cover, where ffmpeg (with LAME) is on the PATH.
    #[test]
    fn reads_mp3_tags_and_cover() {
        let dir = temp_dir("mp3");
        let wav = dir.join("in.wav");
        std::fs::write(&wav, wav_with_tags("x", "y")).unwrap();
        let cover = dir.join("cover.png");
        image::DynamicImage::ImageRgb8(image::RgbImage::from_pixel(500, 500, image::Rgb([200, 30, 30]))).save(&cover).unwrap();
        let mp3 = dir.join("song.mp3");
        let made = std::process::Command::new("ffmpeg")
            .args(["-hide_banner", "-loglevel", "error", "-y", "-i"])
            .arg(&wav)
            .arg("-i")
            .arg(&cover)
            .args(["-map", "0:a", "-map", "1:v", "-c:a", "libmp3lame", "-c:v", "png", "-id3v2_version", "3"])
            .args(["-metadata", "title=Şarkı", "-metadata", "artist=Sanatçı", "-metadata", "album=Albüm", "-metadata", "track=3/12", "-metadata", "date=1999"])
            .args(["-metadata", "REPLAYGAIN_TRACK_GAIN=-7.25 dB", "-metadata:s:v", "comment=Cover (front)"])
            .arg(&mp3)
            .output();
        if !made.is_ok_and(|m| m.status.success()) {
            eprintln!("ffmpeg (with LAME) missing: MP3 tag test skipped");
            let _ = std::fs::remove_dir_all(dir);
            return;
        }
        let covers = dir.join("covers");
        let e = read_entry(&mp3, id_for(&mp3), 1, 1, Some(&covers));
        assert_eq!((e.title.as_str(), e.artist.as_deref(), e.album.as_deref()), ("Şarkı", Some("Sanatçı"), Some("Albüm")));
        assert_eq!((e.track_no, e.year), (Some(3), Some(1999)));
        assert_eq!(e.gain_db, Some(-7.25));
        assert!(e.supported);
        // Lofty reckons an MP3's length from its frames: the encoder's padding counts.
        assert!((e.duration - 0.5).abs() < 0.2, "{}", e.duration);
        let id = e.cover.expect("the embedded cover");
        let jpeg = image::load_from_memory(&std::fs::read(covers.join(format!("{id}.jpg"))).unwrap()).unwrap();
        assert_eq!((jpeg.width(), jpeg.height()), (COVER_SIZE, COVER_SIZE));
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn replaygain() {
        assert_eq!(parse_gain("-6.52 dB"), Some(-6.52));
        assert_eq!(parse_gain("+1.5 dB"), Some(1.5));
        assert_eq!(parse_gain("2"), Some(2.0));
        assert_eq!(parse_gain("loud"), None);
        // A song 6 dB over -18 LUFS (gain -6) is 2 dB over the -14 LUFS the player aims at.
        assert_eq!(loudness_from_replaygain(-6.0), 2.0);
    }
}
