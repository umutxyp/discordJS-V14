//! A small on-disk queue of things to send later, shared by the scrobblers
//! (listenbrainz.rs, lastfm.rs): a listen that cannot be sent now (offline,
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

    /// Adds an entry (once); past `MAX` the oldest go.
    pub fn push(&mut self, item: T) {
        if self.items.iter().any(|l| l.same(&item)) {
            return;
        }
        self.items.push_back(item);
        while self.items.len() > MAX {
            self.items.pop_front();
        }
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
    pub fn parse(bytes: &[u8]) -> Self {
        let mut queue: Self = serde_json::from_slice(bytes).unwrap_or_default();
        while queue.items.len() > MAX {
            queue.items.pop_front();
        }
        queue
    }

    /// Read from `dir/name`; missing or broken is empty.
    pub fn load(dir: Option<&Path>, name: &str) -> Self {
        dir.and_then(|d| std::fs::read(d.join(name)).ok()).map(|b| Self::parse(&b)).unwrap_or_default()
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
}
