//! A song's file as it downloads: read like a finished file, and a read past
//! the part already on disk waits for the download (in small steps, never
//! spinning) instead of reporting the end of the file.

use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

/// How far a song's download is.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Avail {
    /// Still downloading; this many bytes are on disk.
    Partial(u64),
    /// Every byte is on disk.
    Complete,
    /// The download failed or was stopped; this many bytes were on disk.
    Failed(u64),
}

/// The download behind a file (media.rs), or a stand-in in tests.
pub trait Progress: Send + Sync {
    fn avail(&self) -> Avail;
}

/// A finished file.
pub struct Complete;
impl Progress for Complete {
    fn avail(&self) -> Avail {
        Avail::Complete
    }
}

/// Where a song is and how far it is downloaded (from MediaManager::open_reader).
#[derive(Clone)]
pub struct Media {
    pub video_id: String,
    pub path: PathBuf,
    pub total: u64,
    pub mime: String,
    pub cached: bool,
    pub progress: Arc<dyn Progress>,
}

/// How long a read waits while the download does not move (as media.rs `serve`).
pub const STALL_TIMEOUT: Duration = Duration::from_secs(30);
/// One step of waiting.
const STEP: Duration = Duration::from_millis(25);

/// Why a read failed (inside the io::Error).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReadFailure {
    /// The deck asked it to stop waiting (a seek, a stop).
    Aborted,
    /// The download failed before reaching this byte.
    DownloadFailed,
    /// The download stood still for STALL_TIMEOUT.
    Stalled,
}

impl std::fmt::Display for ReadFailure {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            ReadFailure::Aborted => "aborted",
            ReadFailure::DownloadFailed => "download failed",
            ReadFailure::Stalled => "download stalled",
        })
    }
}
impl std::error::Error for ReadFailure {}

pub fn failure_of(err: &io::Error) -> Option<ReadFailure> {
    err.get_ref().and_then(|e| e.downcast_ref::<ReadFailure>()).copied()
}

pub struct ProgressiveReader {
    file: File,
    /// The file's own position, to skip needless seeks.
    file_pos: u64,
    pos: u64,
    total: u64,
    progress: Arc<dyn Progress>,
    abort: Arc<AtomicBool>,
    waiting: Arc<AtomicBool>,
    stall_timeout: Duration,
}

impl ProgressiveReader {
    /// `abort`: set to make a waiting read give up. `waiting`: set while a read waits for bytes.
    pub fn open(media: &Media, abort: Arc<AtomicBool>, waiting: Arc<AtomicBool>) -> io::Result<Self> {
        let file = File::open(&media.path)?;
        Ok(Self { file, file_pos: 0, pos: 0, total: media.total, progress: media.progress.clone(), abort, waiting, stall_timeout: STALL_TIMEOUT })
    }

    #[cfg(test)]
    pub fn with_stall_timeout(mut self, timeout: Duration) -> Self {
        self.stall_timeout = timeout;
        self
    }

    /// Bytes readable from the start of the file right now, or why there will be no more.
    fn readable(&self) -> Result<u64, (u64, ReadFailure)> {
        match self.progress.avail() {
            Avail::Complete => Ok(self.total),
            Avail::Partial(n) => Ok(n.min(self.total)),
            Avail::Failed(n) => Err((n.min(self.total), ReadFailure::DownloadFailed)),
        }
    }

    /// Waits until byte `self.pos` is on disk; how many bytes from there can be read.
    fn wait_for_bytes(&mut self) -> io::Result<u64> {
        let mut seen = None;
        let mut deadline = Instant::now() + self.stall_timeout;
        loop {
            let have = match self.readable() {
                Ok(n) => n,
                Err((n, why)) if n <= self.pos => return Err(io::Error::other(why)),
                Err((n, _)) => n,
            };
            if have > self.pos {
                return Ok(have - self.pos);
            }
            if self.abort.load(Ordering::Acquire) {
                return Err(io::Error::other(ReadFailure::Aborted));
            }
            if seen != Some(have) {
                seen = Some(have);
                deadline = Instant::now() + self.stall_timeout;
            }
            if Instant::now() >= deadline {
                return Err(io::Error::other(ReadFailure::Stalled));
            }
            self.waiting.store(true, Ordering::Release);
            std::thread::sleep(STEP);
        }
    }
}

impl Read for ProgressiveReader {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        if buf.is_empty() || self.pos >= self.total {
            return Ok(0);
        }
        let ready = self.wait_for_bytes();
        self.waiting.store(false, Ordering::Release);
        let ready = ready?;
        let want = (buf.len() as u64).min(ready) as usize;
        if self.file_pos != self.pos {
            self.file.seek(SeekFrom::Start(self.pos))?;
            self.file_pos = self.pos;
        }
        let n = self.file.read(&mut buf[..want])?;
        self.pos += n as u64;
        self.file_pos = self.pos;
        Ok(n)
    }
}

impl Seek for ProgressiveReader {
    fn seek(&mut self, to: SeekFrom) -> io::Result<u64> {
        let target = match to {
            SeekFrom::Start(n) => n as i128,
            SeekFrom::End(d) => self.total as i128 + d as i128,
            SeekFrom::Current(d) => self.pos as i128 + d as i128,
        };
        if target < 0 {
            return Err(io::Error::new(io::ErrorKind::InvalidInput, "seek before the start"));
        }
        self.pos = target.min(u64::MAX as i128) as u64;
        Ok(self.pos)
    }
}

impl symphonia::core::io::MediaSource for ProgressiveReader {
    fn is_seekable(&self) -> bool {
        true
    }

    fn byte_len(&self) -> Option<u64> {
        Some(self.total)
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use std::sync::atomic::AtomicU64;

    /// A download in a test: bytes are "on disk" as `downloaded` says.
    pub struct FakeDownload {
        pub downloaded: AtomicU64,
        pub failed: AtomicBool,
        pub total: u64,
    }

    impl Progress for FakeDownload {
        fn avail(&self) -> Avail {
            let n = self.downloaded.load(Ordering::Acquire);
            if self.failed.load(Ordering::Acquire) {
                Avail::Failed(n)
            } else if n >= self.total {
                Avail::Complete
            } else {
                Avail::Partial(n)
            }
        }
    }

    pub fn temp_file(name: &str, bytes: &[u8]) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("beatra-audio-test-{}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        let path = dir.join(name);
        std::fs::write(&path, bytes).unwrap();
        path
    }

    fn setup(total: u64, downloaded: u64) -> (Arc<FakeDownload>, ProgressiveReader, Arc<AtomicBool>, Arc<AtomicBool>) {
        let bytes: Vec<u8> = (0..total).map(|i| (i % 251) as u8).collect();
        let path = temp_file(&format!("prog-{total}-{downloaded}-{:?}.bin", std::thread::current().id()), &bytes);
        let dl = Arc::new(FakeDownload { downloaded: AtomicU64::new(downloaded), failed: AtomicBool::new(false), total });
        let media = Media { video_id: "test".into(), path, total, mime: "audio/mp4".into(), cached: false, progress: dl.clone() };
        let (abort, waiting) = (Arc::new(AtomicBool::new(false)), Arc::new(AtomicBool::new(false)));
        let reader = ProgressiveReader::open(&media, abort.clone(), waiting.clone()).unwrap();
        (dl, reader, abort, waiting)
    }

    #[test]
    fn reads_what_is_there_and_waits_for_the_rest() {
        let (dl, mut reader, _abort, waiting) = setup(1000, 300);
        let mut buf = vec![0u8; 500];
        // Only the downloaded part comes back, at once.
        assert_eq!(reader.read(&mut buf).unwrap(), 300);
        assert_eq!(buf[299], (299 % 251) as u8);
        // The next read waits until the download moves on.
        let mover = {
            let dl = dl.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(120));
                dl.downloaded.store(700, Ordering::Release);
            })
        };
        let start = Instant::now();
        let watcher = {
            let waiting = waiting.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(60));
                waiting.load(Ordering::Acquire)
            })
        };
        let n = reader.read(&mut buf).unwrap();
        assert!(start.elapsed() >= Duration::from_millis(100));
        assert_eq!(n, 400);
        assert_eq!(buf[0], (300 % 251) as u8);
        assert!(watcher.join().unwrap(), "waiting was reported while it waited");
        assert!(!waiting.load(Ordering::Acquire));
        mover.join().unwrap();
        // Seeking needs no bytes; the length is the whole file's.
        assert_eq!(reader.seek(SeekFrom::End(0)).unwrap(), 1000);
        assert_eq!(reader.read(&mut buf).unwrap(), 0);
        reader.seek(SeekFrom::Start(650)).unwrap();
        assert_eq!(reader.read(&mut buf).unwrap(), 50);
        dl.downloaded.store(1000, Ordering::Release);
        assert_eq!(reader.read(&mut buf).unwrap(), 300);
    }

    #[test]
    fn a_failed_download_ends_the_wait() {
        let (dl, mut reader, _abort, _waiting) = setup(1000, 100);
        let mut buf = vec![0u8; 50];
        reader.seek(SeekFrom::Start(40)).unwrap();
        assert_eq!(reader.read(&mut buf).unwrap(), 50);
        {
            let dl = dl.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(80));
                dl.failed.store(true, Ordering::Release);
            });
        }
        // What was downloaded is still readable; past it, the read fails.
        assert_eq!(reader.read(&mut buf).unwrap(), 10);
        let err = reader.read(&mut buf).unwrap_err();
        assert_eq!(failure_of(&err), Some(ReadFailure::DownloadFailed));
    }

    #[test]
    fn abort_and_stall_end_the_wait() {
        let (_dl, mut reader, abort, _waiting) = setup(1000, 10);
        let mut buf = vec![0u8; 50];
        reader.seek(SeekFrom::Start(500)).unwrap();
        {
            let abort = abort.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(60));
                abort.store(true, Ordering::Release);
            });
        }
        let start = Instant::now();
        let err = reader.read(&mut buf).unwrap_err();
        assert_eq!(failure_of(&err), Some(ReadFailure::Aborted));
        assert!(start.elapsed() < Duration::from_secs(2));
        abort.store(false, Ordering::Release);
        let mut reader = reader.with_stall_timeout(Duration::from_millis(100));
        let err = reader.read(&mut buf).unwrap_err();
        assert_eq!(failure_of(&err), Some(ReadFailure::Stalled));
    }
}
