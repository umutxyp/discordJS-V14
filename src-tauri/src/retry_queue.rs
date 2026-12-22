//! A small on-disk queue of things to send later, shared by the scrobblers
//! (listenbrainz.rs, lastfm.rs) and Beatra's own plays (plays.rs): a listen that cannot be sent now (offline,
//! the service busy or rate limiting) waits here, oldest first, at most `MAX`
//! of them (past that the oldest go), and is sent later with growing pauses
//! between tries.

use std::collections::VecDeque;
use std::path::Path;
use std::time::Duration;

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

/// What a queue holds: something that knows when two entries are the same listen.
pub trait QueueItem: Clone {
    fn same(&self, other: &Self) -> bool;
}

/// Entries waiting to be sent, oldest first; at most `MAX`.
#[derive(Debug, Serialize, Deserialize)]
pub struct RetryQueue<T, const MAX: usize> {
    pub(crate) items: VecDeque<T>,
}

impl<T, const MAX: usize> Default for RetryQueue<T, MAX> {
    fn default() -> Self {
        Self { items: VecDeque::new() }
    }
}

impl<T: QueueItem + Serialize + DeserializeOwned, const MAX: usize> RetryQueue<T, MAX> {
    pub fn len(&self) -> usize {
        self.items.len()
    }

    /// Adds an entry (once); past `MAX` the oldest go. Says how many went.
    pub fn push(&mut self, item: T) -> usize {
        if self.items.iter().any(|l| l.same(&item)) {
            return 0;
        }
        self.items.push_back(item);
        let mut dropped = 0;
        while self.items.len() > MAX {
            self.items.pop_front();
            dropped += 1;
        }
        dropped
    }

    /// The oldest `n`, to send.
    pub fn batch(&self, n: usize) -> Vec<T> {
        self.items.iter().take(n).cloned().collect()
    }

    /// Removes the entries that were sent (whatever was added or dropped meanwhile).
    pub fn ack(&mut self, sent: &[T]) {
        self.items.retain(|l| !sent.iter().any(|s| s.same(l)));
    }

    pub fn clear(&mut self) {
        self.items.clear();
    }

    /// From the file; a broken file is an empty queue, and only the newest `MAX` are kept.
    #[cfg(test)]
    pub fn parse(bytes: &[u8]) -> Self {
        Self::read(bytes).map(|(q, _)| q).unwrap_or_default()
    }

    /// From the file: the queue and whether every entry was read. An entry
    /// this version cannot read (written by another one, or damaged) is left
    /// out rather than costing the others; None when the file is not a queue.
    fn read(bytes: &[u8]) -> Option<(Self, bool)> {
        let (mut queue, whole) = match serde_json::from_slice::<Self>(bytes) {
            Ok(q) => (q, true),
            Err(_) => {
                let value: serde_json::Value = serde_json::from_slice(bytes).ok()?;
                let raw = value.get("items")?.as_array()?;
                let items: VecDeque<T> = raw.iter().filter_map(|v| serde_json::from_value(v.clone()).ok()).collect();
                let whole = items.len() == raw.len();
                (Self { items }, whole)
            }
        };
        while queue.items.len() > MAX {
            queue.items.pop_front();
        }
        Some((queue, whole))
    }

    /// Read from `dir/name`; missing is empty. A file that cannot be read in
    /// full (cut short, damaged by hand) is kept as `name.bad` for a look
    /// later, and whatever entries could be read stay queued: never a crash,
    /// never a queue that silently forgets.
    pub fn load(dir: Option<&Path>, name: &str) -> Self {
        let Some(dir) = dir else { return Self::default() };
        let Ok(bytes) = std::fs::read(dir.join(name)) else { return Self::default() };
        let read = Self::read(&bytes);
        if !matches!(read, Some((_, true))) {
            log::warn!("{name}: could not be read in full; kept as {name}.bad");
            let _ = std::fs::write(dir.join(format!("{name}.bad")), &bytes);
        }
        read.map(|(q, _)| q).unwrap_or_default()
    }

    /// The file's contents (taken under the lock; written with `write_file` after it).
    pub fn to_bytes(&self) -> Vec<u8> {
        serde_json::to_vec(self).unwrap_or_default()
    }
}

/// Writes a queue's bytes to `dir/name` through a temporary file, so a crash never leaves half a file.
pub fn write_file(dir: &Path, name: &str, bytes: &[u8]) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    let tmp = dir.join(format!("{name}.tmp"));
    std::fs::write(&tmp, bytes).and_then(|()| std::fs::rename(&tmp, dir.join(name)))
}

/// The pause after `failures` failed tries in a row: 30 s, doubling, at most 30 minutes.
pub fn backoff_delay(failures: u32) -> Duration {
    let secs = 30u64.saturating_mul(1u64 << failures.saturating_sub(1).min(10));
    Duration::from_secs(secs.min(30 * 60))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
    struct Item(i64);
    impl QueueItem for Item {
        fn same(&self, other: &Self) -> bool {
            self.0 == other.0
        }
    }

    #[test]
    fn small_queue_round_trip_on_disk() {
        let dir = std::env::temp_dir().join(format!("beatra-retry-queue-{}", std::process::id()));
        let mut q: RetryQueue<Item, 3> = RetryQueue::default();
        for i in 0..5 {
            q.push(Item(i));
        }
        q.push(Item(4));
        assert_eq!(q.batch(10), vec![Item(2), Item(3), Item(4)]);
        write_file(&dir, "q.json", &q.to_bytes()).unwrap();
        let back: RetryQueue<Item, 3> = RetryQueue::load(Some(&dir), "q.json");
        assert_eq!(back.batch(10), q.batch(10));
        // A smaller limit keeps only the newest.
        let fewer: RetryQueue<Item, 2> = RetryQueue::load(Some(&dir), "q.json");
        assert_eq!(fewer.batch(10), vec![Item(3), Item(4)]);
        assert_eq!(RetryQueue::<Item, 3>::load(Some(&dir), "missing.json").len(), 0);
        assert_eq!(RetryQueue::<Item, 3>::load(None, "q.json").len(), 0);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn push_says_how_many_went() {
        let mut q: RetryQueue<Item, 2> = RetryQueue::default();
        assert_eq!(q.push(Item(1)), 0);
        assert_eq!(q.push(Item(2)), 0);
        assert_eq!(q.push(Item(2)), 0);
        assert_eq!(q.push(Item(3)), 1);
        assert_eq!(q.batch(10), vec![Item(2), Item(3)]);
    }

    #[test]
    fn a_damaged_file_never_costs_the_queue() {
        let dir = std::env::temp_dir().join(format!("beatra-retry-queue-bad-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        // Cut short mid-write: empty, and the file is kept aside.
        std::fs::write(dir.join("q.json"), br#"{"items":[1,2"#).unwrap();
        assert_eq!(RetryQueue::<Item, 3>::load(Some(&dir), "q.json").len(), 0);
        assert_eq!(std::fs::read(dir.join("q.json.bad")).unwrap(), br#"{"items":[1,2"#);
        // One entry this version cannot read: the others stay.
        std::fs::write(dir.join("q.json"), br#"{"items":[1,"x",3]}"#).unwrap();
        assert_eq!(RetryQueue::<Item, 3>::load(Some(&dir), "q.json").batch(10), vec![Item(1), Item(3)]);
        assert_eq!(std::fs::read(dir.join("q.json.bad")).unwrap(), br#"{"items":[1,"x",3]}"#);
        // Not a queue at all, or nothing: empty.
        assert_eq!(RetryQueue::<Item, 3>::parse(b"null").len(), 0);
        assert_eq!(RetryQueue::<Item, 3>::parse(b"").len(), 0);
        assert_eq!(RetryQueue::<Item, 3>::parse(br#"{"items":{}}"#).len(), 0);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
