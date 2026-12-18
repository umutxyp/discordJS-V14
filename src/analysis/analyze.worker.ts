import { analyze } from "./analyze"

/** Runs the analysis off the interface thread. */
self.onmessage = (e: MessageEvent<{ id: string; rate: number; samples: Float32Array }>) => {
  const { id, rate, samples } = e.data
  try {
    self.postMessage({ id, features: analyze(samples, rate) })
  } catch (err) {
    self.postMessage({ id, error: String(err) })
  }
}
