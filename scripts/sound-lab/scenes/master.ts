// Cost of the stereo peak detector when it can use its bound and when it
// must reconstruct every fractional sample. No oscillators in the timer.
import { PeakLimiter } from '../../../src/master-worklet.js'
import type { Kernels } from '../scene'

function master(level: number) {
  return (rate: number) => {
    const limiter = new PeakLimiter(rate)
    const a = Float32Array.from({length:128}, (_, i) => level * Math.sin(i * Math.PI / 8))
    const b = Float32Array.from(a, (_, i) => level * Math.sin((i + 1) * Math.PI / 4))
    return (left: Float32Array, right: Float32Array) => limiter.process(a, b, left, right)
  }
}

export const kernels: Kernels = {'master-quiet': master(.2), 'master-loud': master(1.1)}
