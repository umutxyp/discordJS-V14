/**
 * A few jobs at a time, with a short rest after each: the import searches
 * YouTube for hundreds of songs, and must not do it in one burst. No
 * imports, so it is tested on its own (tests/import-match.test.ts).
 */

export interface PoolOptions {
  /** Jobs running at once. */
  concurrency: number
  /** Rest after each job, per worker (ms); a little is added at random. */
  pauseMs?: number
  signal?: AbortSignal
  /** For the tests: time that does not pass for real. */
  sleep?: (ms: number) => Promise<void>
}

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Runs `job(i)` for i = 0…count-1, `concurrency` at a time, in order of i.
 * Stops starting new jobs once `signal` is aborted (running ones finish).
 * A job that throws does not stop the others; its error is passed on to
 * `onError` if there is one.
 */
export async function runPool(count: number, job: (i: number) => Promise<void>, opts: PoolOptions, onError?: (i: number, e: unknown) => void): Promise<void> {
  const rest = opts.sleep ?? sleep
  let next = 0
  const worker = async () => {
    while (next < count && !opts.signal?.aborted) {
      const i = next++
      try {
        await job(i)
      } catch (e) {
        onError?.(i, e)
      }
      if (opts.pauseMs && next < count && !opts.signal?.aborted) await rest(opts.pauseMs + Math.round(Math.random() * opts.pauseMs * 0.5))
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(opts.concurrency, count)) }, worker))
}
