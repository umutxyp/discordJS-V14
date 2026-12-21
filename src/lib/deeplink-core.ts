/**
 * What a beatra://song link does (src/lib/deeplink.ts), as a rule of its own
 * so it can be tested. A link never cuts into music that is playing: when
 * nothing plays (stopped or paused) the song starts; while something plays,
 * a toast offers it (Play now, and Add to queue when it is not queued yet).
 */

export type SongLinkPlan =
  /** It is the song that is playing already: nothing to do. */
  | { kind: "none" }
  /** Nothing plays: start it (jump to it when it is in the queue). */
  | { kind: "start" }
  /** Something else plays: offer it; `canQueue` when it isn't in the queue. */
  | { kind: "offer"; canQueue: boolean }

export function songLinkPlan(state: { playing: boolean; currentIndex: number; queueIndex: number }): SongLinkPlan {
  if (state.queueIndex >= 0 && state.queueIndex === state.currentIndex && state.playing) return { kind: "none" }
  if (!state.playing) return { kind: "start" }
  return { kind: "offer", canQueue: state.queueIndex < 0 }
}
