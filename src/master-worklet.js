// Linked stereo limiter. Four phases (the original samples and three fractional
// phases), measured ahead of playback. No allocation or messaging per block.
const radius = 12, taps = 2 * radius
const kernels = [1, 2, 3].map(p => Float64Array.from({length: taps}, (_, i) => {
  const x = i - radius + 1 - p / 4
  return Math.sin(Math.PI * x) / (Math.PI * x) * (.5 + .5 * Math.cos(Math.PI * x / (radius + .5)))
}))
// The meter and speakers can use different reconstruction filters.
const limit = 10 ** (-1.35 / 20)
// The sum of absolute tap weights bounds every interpolated sample. Until
// an input exceeds this level, no fractional peak can reach the ceiling.
const safe = limit / Math.max(...kernels.map(h => h.reduce((sum, x) => sum + Math.abs(x), 0)))

export class PeakLimiter {
  constructor(rate) {
    this.delay = Math.max(taps + 1, Math.round(.0015 * rate))
    let size = 1
    while (size <= this.delay + taps) size *= 2
    this.mask = size - 1
    this.left = new Float32Array(size)
    this.right = new Float32Array(size)
    this.gain = 1
    this.release = 1 - Math.exp(-1 / (.08 * rate))
    this.relax = 1 - Math.exp(-1 / (.4 * rate))
    this.attack = 1 - Math.exp(-11 / (this.delay - radius))
    this.slow = 1
    this.index = 0
    this.inspectUntil = 0
    // Peak magnitudes in descending order, with their sample numbers. Remove
    // from either end in constant amortised time, even on a sustained chord.
    this.maximum = new Float64Array(size)
    this.expire = new Float64Array(size)
    this.start = 0
    this.end = 0
    this.reduced = 0
  }

  process(a, b, l, r) {
    const {mask, left, right, maximum, expire, delay} = this
    let {gain, slow, index, start, end, inspectUntil} = this
    for (let i = 0; i < l.length; i++, index++) {
      left[index & mask] = a[i]
      right[index & mask] = b[i]
      // Keep the guard across render quanta. Each new sample contributes
      // to the current reconstruction window and the next 23 windows.
      if (Math.abs(a[i]) >= safe || Math.abs(b[i]) >= safe) inspectUntil = index + taps
      const centre = index - radius, mid = centre & mask
      let peak = Math.max(Math.abs(left[mid]), Math.abs(right[mid]))
      if (index < inspectUntil) {
        // All three fractional phases read the same stereo window. Preserve
        // the accumulation order within each phase while sharing those reads.
        const h1 = kernels[0], h2 = kernels[1], h3 = kernels[2]
        let x1 = 0, y1 = 0, x2 = 0, y2 = 0, x3 = 0, y3 = 0
        for (let n = 0; n < taps; n++) {
          const at = (centre - radius + 1 + n) & mask
          const x = left[at], y = right[at]
          x1 += h1[n] * x; y1 += h1[n] * y
          x2 += h2[n] * x; y2 += h2[n] * y
          x3 += h3[n] * x; y3 += h3[n] * y
        }
        peak = Math.max(peak, Math.abs(x1), Math.abs(y1), Math.abs(x2), Math.abs(y2), Math.abs(x3), Math.abs(y3))
      }
      while (start < end && expire[start & mask] < index) ++start
      while (start < end && maximum[(end - 1) & mask] <= peak) --end
      maximum[end & mask] = peak
      expire[end++ & mask] = centre + delay + radius
      const top = maximum[start & mask]
      const target = top > limit ? limit / top : 1
      // Short transients recover quickly. Repeated blows build a second, slower
      // envelope and the mix stops breathing between hits.
      slow += (target - slow) * (target < slow ? this.release : this.relax)
      gain += (Math.min(target, slow) - gain) * (target < gain ? this.attack : this.release)
      const j = (index - delay) & mask
      l[i] = left[j] * gain
      r[i] = right[j] * gain
      if (gain < .70794578) this.reduced++
    }
    this.gain = gain
    this.slow = slow
    this.index = index
    this.inspectUntil = inspectUntil
    this.start = start
    this.end = end
  }
}

if (typeof registerProcessor === 'function') {
  class Master extends AudioWorkletProcessor {
    constructor() {
      super()
      this.limiter = new PeakLimiter(sampleRate)
      this.silence = new Float32Array(128)
    }
    process(inputs, outputs) {
      const left = inputs[0][0] ?? this.silence
      this.limiter.process(left, inputs[0][1] ?? left, outputs[0][0], outputs[0][1])
      return true
    }
  }
  registerProcessor('sandur-master', Master)
}
