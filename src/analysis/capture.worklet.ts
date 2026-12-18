/**
 * Audio thread: copies the song being played into a mono buffer at ~11 kHz
 * for tempo and key analysis. Digital silence (paused, between songs) is
 * skipped, so only music is collected. Posts the buffer once it is full.
 */

declare const sampleRate: number
declare function registerProcessor(name: string, ctor: unknown): void
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}

type Start = { type: "start"; id: string; seconds: number }
type Stop = { type: "stop" }

class Capture extends AudioWorkletProcessor {
  private buf: Float32Array | null = null
  private pos = 0
  private ratio = 4
  private acc = 0
  private n = 0
  private id = ""

  constructor() {
    super()
    this.port.onmessage = (e: MessageEvent<Start | Stop>) => {
      if (e.data.type === "start") {
        this.ratio = Math.max(1, Math.round(sampleRate / 11025))
        this.buf = new Float32Array(Math.floor((sampleRate / this.ratio) * e.data.seconds))
        this.pos = 0
        this.acc = 0
        this.n = 0
        this.id = e.data.id
      } else {
        this.buf = null
      }
    }
  }

  process(inputs: Float32Array[][]) {
    const buf = this.buf
    const input = inputs[0]
    if (!buf || !input || !input.length) return true
    const left = input[0]
    const right = input[1] ?? left
    let silent = true
    for (let i = 0; i < left.length; i++) if (left[i] !== 0 || right[i] !== 0) silent = false
    if (silent) return true
    for (let i = 0; i < left.length; i++) {
      this.acc += (left[i] + right[i]) * 0.5
      if (++this.n === this.ratio) {
        buf[this.pos++] = this.acc / this.ratio
        this.acc = 0
        this.n = 0
        if (this.pos >= buf.length) {
          this.port.postMessage({ id: this.id, rate: sampleRate / this.ratio, samples: buf }, [buf.buffer])
          this.buf = null
          break
        }
      }
    }
    return true
  }
}

registerProcessor("beatra-capture", Capture)
