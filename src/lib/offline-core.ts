/**
 * Which song plays next while offline (src/player/player.ts): only one that
 * is on this computer (the listener's own file, or a song whole in the
 * cache). The queue is looked at from the song after `from` to its end, and
 * round again from the start with repeat all, at most `max` songs ahead, so
 * a long queue costs one quick look rather than one per song.
 */
export function offlineCandidates(from: number, length: number, repeatAll: boolean, max: number): number[] {
  const order: number[] = []
  for (let i = from + 1; i < length && order.length < max; i++) order.push(i)
  if (repeatAll) for (let i = 0; i < Math.min(from, length) && order.length < max; i++) order.push(i)
  return order
}

/** The first of `order` that `playable` accepts, or null when none does. */
export function firstPlayable(order: number[], playable: (index: number) => boolean): number | null {
  return order.find(playable) ?? null
}
