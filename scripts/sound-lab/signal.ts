// Plain arithmetic on samples, shared by every measurement in the sound lab.
export const tau = 2 * Math.PI
export interface Stereo { left: Float32Array; right: Float32Array; rate: number }

export const db = (power: number) => 10 * Math.log10(Math.max(1e-20, power))
export const amp = (decibels: number) => 10 ** (decibels / 20)
export const round = (x: number, digits = 1) => Number(x.toFixed(digits))

export function mono({left, right}: Pick<Stereo, 'left' | 'right'>) {
  const out = new Float32Array(left.length)
  for (let i = 0; i < out.length; i++) out[i] = .5 * (left[i] + right[i])
  return out
}

export function peakOf(x: ArrayLike<number>) {
  let peak = 0
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]))
  return peak
}

export function meanSquare(x: ArrayLike<number>) {
  let sum = 0
  for (let i = 0; i < x.length; i++) sum += x[i] * x[i]
  return sum / Math.max(1, x.length)
}

const twiddles = new Map<number, {cos: Float64Array; sin: Float64Array}>()
function twiddle(n: number) {
  let t = twiddles.get(n)
  if (!t) {
    t = {cos: new Float64Array(n / 2), sin: new Float64Array(n / 2)}
    for (let i = 0; i < n / 2; i++) { t.cos[i] = Math.cos(tau * i / n); t.sin[i] = -Math.sin(tau * i / n) }
    twiddles.set(n, t)
  }
  return t
}

// In place, a power of two long.
export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  if (n & (n - 1)) throw new Error('fft needs a power of two, not ' + n)
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t
      t = im[i]; im[i] = im[j]; im[j] = t
    }
  }
  const {cos, sin} = twiddle(n)
  for (let length = 2; length <= n; length <<= 1) {
    const half = length >> 1, step = n / length
    for (let i = 0; i < n; i += length) for (let k = 0; k < half; k++) {
      const c = cos[k * step], s = sin[k * step], p = i + k, q = p + half
      const x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c
      re[q] = re[p] - x; im[q] = im[p] - y
      re[p] += x; im[p] += y
    }
  }
}

export function ceilPower(n: number) { let p = 1; while (p < n) p <<= 1; return p }

// Averaged one-sided Hann spectrum. The bins add up to the mean square.
export function psd(x: ArrayLike<number>, size = 16384, hop = size / 4) {
  if (x.length < size) size = Math.max(256, ceilPower(x.length + 1) >> 1)
  const power = new Float64Array(size / 2)
  const re = new Float64Array(size), im = new Float64Array(size)
  let frames = 0
  for (let start = 0; start + size <= x.length; start += Math.max(1, Math.min(hop, size / 4))) {
    for (let i = 0; i < size; i++) re[i] = x[start + i] * (.5 - .5 * Math.cos(tau * i / size))
    im.fill(0)
    fft(re, im)
    for (let k = 0; k < size / 2; k++) power[k] += re[k] * re[k] + im[k] * im[k]
    frames++
  }
  const scale = 1 / (Math.max(1, frames) * size * size * .375 / 2)
  for (let k = 0; k < power.length; k++) power[k] *= scale
  return power
}

// Energy of a psd between two frequencies. size is twice its length.
export function band(power: Float64Array, rate: number, low: number, high: number) {
  const bin = rate / (2 * power.length)
  let sum = 0
  for (let k = Math.max(0, Math.ceil(low / bin)); k < high / bin && k < power.length; k++) sum += power[k]
  return sum
}

export class Biquad {
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0
  private constructor(private b0: number, private b1: number, private b2: number, private a1: number, private a2: number) {}
  static of(type: 'lowpass' | 'highpass' | 'bandpass', rate: number, hz: number, q = Math.SQRT1_2) {
    const w = tau * Math.min(hz, rate * .49) / rate, c = Math.cos(w), alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha
    const [b0, b1, b2] = type === 'lowpass' ? [(1 - c) / 2, 1 - c, (1 - c) / 2]
      : type === 'highpass' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [alpha, 0, -alpha]
    return new Biquad(b0 / a0, b1 / a0, b2 / a0, -2 * c / a0, (1 - alpha) / a0)
  }
  tick(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y
    return y
  }
  run(x: ArrayLike<number>) {
    const out = new Float32Array(x.length)
    for (let i = 0; i < x.length; i++) out[i] = this.tick(x[i])
    return out
  }
}

// Read x at a fractional index, zero outside.
export function at(x: ArrayLike<number>, index: number) {
  const i = Math.floor(index), f = index - i
  return i < 0 || i + 1 >= x.length ? 0 : x[i] * (1 - f) + x[i + 1] * f
}

// Seeded white noise in [-1, 1), for tests and takes.
export function noise(seed: number) {
  let x = seed | 0 || 1
  return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x / 2147483648 }
}
