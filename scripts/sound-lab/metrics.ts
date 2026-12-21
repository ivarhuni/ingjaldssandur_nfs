// What the lab can say about a sound without hearing it. Every function takes
// plain samples, so the same numbers come from a Node kernel, a render of the
// real graph or a WAV file.
import { integratedLoudness, kWeighting } from '../../src/loudness'
import { at, band, Biquad, ceilPower, db, fft, meanSquare, peakOf, psd, tau, type Stereo } from './signal'

// ---------------------------------------------------------------- loudness

export interface Loudness {
  integrated: number     // LUFS, gated
  momentary: number      // the loudest 400 ms, LUFS
  range: number          // LU between the quiet and the loud tenth of the short-term blocks
  truePeak: number       // dBTP, four times oversampled
  series: number[]       // momentary loudness every 100 ms, the window ending at (i + 4) / 10 s
}

export function momentarySeries(channels: readonly Float32Array[], rate: number, window = 4) {
  const step = Math.round(rate / 10), steps = Math.floor((channels[0]?.length ?? 0) / step)
  const power = new Float64Array(steps)
  const [s, h] = kWeighting(rate)
  for (const x of channels) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0
    for (let k = 0; k < steps; k++) {
      let sum = 0
      for (let i = k * step, end = i + step; i < end; i++) {
        const y = s[0] * x[i] + s[1] * x1 + s[2] * x2 - s[3] * y1 - s[4] * y2
        x2 = x1; x1 = x[i]
        const z = h[0] * y + h[1] * y1 + h[2] * y2 - h[3] * z1 - h[4] * z2
        y2 = y1; y1 = y; z2 = z1; z1 = z
        sum += z * z
      }
      power[k] += sum / step
    }
  }
  const out: number[] = []
  for (let k = 0; k + window <= steps; k++) {
    let sum = 0
    for (let i = 0; i < window; i++) sum += power[k + i]
    out.push(-.691 + db(sum / window))
  }
  return out
}

// Four-phase windowed-sinc interpolation, 24 taps a phase.
const reach = 12
const phases = [1, 2, 3].map(p => Float64Array.from({length: 2 * reach}, (_, i) => {
  const x = i - reach + 1 - p / 4, w = .5 + .5 * Math.cos(Math.PI * x / (reach + .5))
  return (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * w
}))
export function truePeak(channels: readonly ArrayLike<number>[]) {
  let peak = 0
  for (const x of channels) peak = Math.max(peak, peakOf(x))
  // Only a neighbourhood near the sample peak can hold a higher crest.
  const near = peak * .5
  for (const x of channels) for (let i = 0; i + 1 < x.length; i++) {
    if (Math.abs(x[i]) < near && Math.abs(x[i + 1]) < near) continue
    for (const taps of phases) {
      let sum = 0
      for (let k = 0; k < taps.length; k++) {
        const j = i + k - reach + 1
        if (j >= 0 && j < x.length) sum += x[j] * taps[k]
      }
      peak = Math.max(peak, Math.abs(sum))
    }
  }
  return 20 * Math.log10(Math.max(1e-10, peak))
}

export function loudness(sound: Stereo): Loudness {
  const channels = [sound.left, sound.right]
  // Hear a short cue followed by silence, as in strip.momentary. Use the
  // original samples for peak and duration. Empty input stays unmeasured.
  const block = 4 * Math.round(sound.rate / 10)
  const measured = channels.map(x => {
    if (!x.length || x.length >= block) return x
    const padded = new Float32Array(block)
    padded.set(x)
    return padded
  })
  const series = momentarySeries(measured, sound.rate)
  const short = momentarySeries(channels, sound.rate, 30).filter(x => x > -70).sort((a, b) => a - b)
  const mean = short.length ? db(short.reduce((a, b) => a + 10 ** (b / 10), 0) / short.length) : -Infinity
  const kept = short.filter(x => x > mean - 20)
  const pick = (q: number) => kept[Math.round(q * (kept.length - 1))]
  return {
    integrated: integratedLoudness(measured, sound.rate),
    momentary: series.length ? Math.max(...series) : -Infinity,
    range: kept.length > 1 ? pick(.95) - pick(.1) : 0,
    truePeak: truePeak(channels), series,
  }
}

// ---------------------------------------------------------------- engines

export interface EngineNumbers {
  rms: number            // dBFS
  crest: number          // dB
  centroid: number       // Hz, power weighted
  hnr: number            // dB, energy on the engine's orders over energy between them, 20 Hz to 5 kHz
  cycle: number          // likeness of one 720 degree cycle to the next, best lag within 4 %
  air: number            // dB, 6 to 16 kHz against the whole
  // dB against the strongest, for multiples 1, 2, 3 ... of the 720 degree cycle.
  // Entry m - 1 is crank order m / 2: a four fires on entry 3, crank order 2.
  orders: number[]
  octaves: number[]      // dB of the whole, 63 Hz to 8 kHz
}

// cycleHz: crank rpm / 120 for a four-stroke. cylinders: firings in one cycle.
// The defaults and the windows are those behind the table in
// the v1.5.0 sound plan, so its numbers can be checked.
export function engineNumbers(x: Float32Array, rate: number, cycleHz: number, cylinders: number): EngineNumbers {
  const power = psd(x), bin = rate / (2 * power.length), ms = meanSquare(x)
  let weighted = 0, whole = 0
  for (let k = 1; k < power.length; k++) { weighted += power[k] * k * bin; whole += power[k] }
  let on = 0, between = 0
  const half = Math.min(cycleHz * .22, 2.2 * bin)
  for (let k = Math.ceil(20 / bin); k < Math.min(5000, rate / 2) / bin; k++) {
    const f = k * bin
    if (Math.abs(f - Math.round(f / cycleHz) * cycleHz) <= half) on += power[k]
    else between += power[k]
  }
  const orders = Array.from({length: cylinders * 4}, (_, i) => {
    const f = (i + 1) * cycleHz, width = Math.max(2 * bin, cycleHz * .2)
    return db(band(power, rate, f - width, f + width))
  })
  const top = Math.max(...orders)
  return {
    rms: db(ms), crest: 20 * Math.log10(peakOf(x) / Math.sqrt(ms)), centroid: weighted / whole,
    hnr: db(on / between), cycle: cycleLikeness(x, rate / cycleHz),
    air: db(band(power, rate, 6000, 16000)) - db(whole),
    orders: orders.map(o => o - top), octaves: octaves(power, rate),
  }
}

export function octaves(power: Float64Array, rate: number) {
  let whole = 0
  for (const p of power) whole += p
  return [63, 125, 250, 500, 1000, 2000, 4000, 8000].map(hz =>
    db(band(power, rate, hz / Math.SQRT2, hz * Math.SQRT2)) - db(whole))
}

// period: samples in one cycle, not necessarily whole.
export function cycleLikeness(x: Float32Array, period: number) {
  const points = 256, lag = Math.round(points * .04)
  let previous: Float64Array | undefined, sum = 0, count = 0
  for (let c = 0; (c + 1) * period < x.length - 2; c++) {
    const cycle = Float64Array.from({length: points}, (_, i) => at(x, (c + i / points) * period))
    if (previous) {
      let best = -1
      for (let shift = -lag; shift <= lag; shift++) {
        let dot = 0, a = 0, b = 0
        for (let i = 0; i < points; i++) {
          const v = cycle[(i + shift + points) % points]
          dot += v * previous[i]; a += v * v; b += previous[i] * previous[i]
        }
        best = Math.max(best, dot / Math.sqrt(a * b + 1e-20))
      }
      sum += best; count++
    }
    previous = cycle
  }
  return count ? sum / count : 0
}

// ---------------------------------------------------------------- pitch and envelopes

// Power on a logarithmic frequency grid, in dB, smoothed over width octaves.
const gridStep = 1 / 96
function logSpectrum(x: Float32Array, rate: number, width: number, gridLow: number, gridHigh: number) {
  const power = psd(x), n = Math.floor(Math.log2(gridHigh / gridLow) / gridStep)
  const out = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const f = gridLow * 2 ** (i * gridStep), half = Math.max(2 ** (width / 2), 1 + 1.5 * rate / (2 * power.length) / f)
    out[i] = db(band(power, rate, f / half, f * half) / (f * (half - 1 / half)))
  }
  // Remove the overall tilt, which says nothing about where the peaks are.
  let sx = 0, sy = 0, sxx = 0, sxy = 0
  for (let i = 0; i < n; i++) { sx += i; sy += out[i]; sxx += i * i; sxy += i * out[i] }
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx), base = (sy - slope * sx) / n
  return out.map((v, i) => v - base - slope * i)
}

function bestShift(a: Float64Array, b: Float64Array, reach: number) {
  const score = (s: number) => {
    let dot = 0, x = 0, y = 0
    for (let i = Math.max(0, -s); i < a.length && i + s < b.length; i++) { dot += a[i] * b[i + s]; x += a[i] ** 2; y += b[i + s] ** 2 }
    return dot / Math.sqrt(x * y + 1e-20)
  }
  let best = 0, top = score(0)
  for (let s = -reach; s <= reach; s++) { const v = score(s); if (v > top) { top = v; best = s } }
  // Parabola through the top three, for a fraction of a step.
  const l = score(best - 1), r = score(best + 1), bend = l - 2 * top + r
  const part = bend < 0 ? Math.max(-.5, Math.min(.5, .5 * (l - r) / bend)) : 0
  return {octaves: (best + part) * gridStep, match: top}
}

// How far the resonances moved between two recordings, as a percentage of
// frequency. Feed each one a sweep of 40 % of the rev range, so that the
// orders smear out and only what the pipes do is left. A sample played faster
// moves with the revs; a pipe stays where it is.
export function envelopeShift(a: Float32Array, b: Float32Array, rate: number) {
  const {octaves: o, match} = bestShift(logSpectrum(a, rate, 1 / 3, 400, 8000), logSpectrum(b, rate, 1 / 3, 400, 8000), 96)
  return {percent: 100 * (2 ** o - 1), match}
}

// The pitch step from a to b in semitones, for one whole sound, noise included.
export function pitchShift(a: Float32Array, b: Float32Array, rate: number) {
  const {octaves: o, match} = bestShift(logSpectrum(a, rate, 1 / 48, 120, 6000), logSpectrum(b, rate, 1 / 48, 120, 6000), 64)
  return {semitones: 12 * o, match}
}
// What a pass should do to the pitch, approach to retreat, in semitones.
export const dopplerSemitones = (speed: number, exaggeration = 1.3) =>
  12 * Math.log2((1 + exaggeration * speed / 343) / (1 - exaggeration * speed / 343))

// The strongest peak in a range, and how far it stands above its surroundings.
export function tonalPeak(x: Float32Array, rate: number, low: number, high: number) {
  const power = psd(x, 8192), bin = rate / (2 * power.length)
  let best = Math.ceil(low / bin)
  for (let k = best; k < high / bin; k++) if (power[k] > power[best]) best = k
  const around: number[] = []
  for (let k = Math.floor(best / 1.5); k < best * 1.5 && k < power.length; k++) if (Math.abs(k - best) > 4) around.push(power[k])
  around.sort((a, b) => a - b)
  return {hz: best * bin, prominence: db(power[best]) - db(around[around.length >> 1] ?? 0)}
}

// ---------------------------------------------------------------- rooms and takes

// Seconds to fall 60 dB in one octave band, from the slope between -5 and -25 dB.
export function decayTime(response: Float32Array, rate: number, hz: number) {
  let x = response
  for (let i = 0; i < 2; i++) x = Biquad.of('bandpass', rate, hz, Math.SQRT2).run(x)
  const left = new Float64Array(x.length + 1)
  for (let i = x.length - 1; i >= 0; i--) left[i] = left[i + 1] + x[i] * x[i]
  const total = db(left[0])
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0
  for (let i = 0; i < x.length; i += 16) {
    const level = db(left[i]) - total
    if (level > -5) continue
    if (level < -25) break
    const t = i / rate
    n++; sx += t; sy += level; sxx += t * t; sxy += t * level
  }
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx)
  return n > 8 && slope < 0 ? -60 / slope : 0
}

// How alike two takes are, 0 to 1. The same recording at another pitch within
// 5 % still counts as the same, so detuning alone does not buy variety.
export function takeLikeness(a: Float32Array, b: Float32Array, rate: number) {
  const step = Math.max(1, Math.round(rate / 8000)), small = rate / step
  const length = Math.round(small * .5), size = ceilPower(length * 2)
  const shrink = (x: Float32Array) => {
    const low = Biquad.of('lowpass', rate, 2400).run(x)
    let first = 0
    const gate = peakOf(low) * .02
    while (first < low.length && Math.abs(low[first]) < gate) first++
    return (stretch: number) => {
      const out = new Float64Array(size)
      for (let i = 0; i < length; i++) out[i] = at(low, first + i * step * stretch)
      return out
    }
  }
  const one = shrink(a)(1), two = shrink(b)
  const ar = one.slice(), ai = new Float64Array(size)
  fft(ar, ai)
  const energy = (x: Float64Array) => x.reduce((s, v) => s + v * v, 0)
  const ea = energy(one)
  let best = 0
  for (let k = -50; k <= 50; k++) {
    const br = two(1 + k / 1000), eb = energy(br), bi = new Float64Array(size)
    fft(br, bi)
    for (let i = 0; i < size; i++) {
      const re = ar[i] * br[i] + ai[i] * bi[i], im = ar[i] * bi[i] - ai[i] * br[i]
      br[i] = re; bi[i] = im
    }
    fft(br, bi)
    for (let i = 0; i < size; i++) best = Math.max(best, br[i] / size / Math.sqrt(ea * eb + 1e-30))
  }
  return best
}

// Share of time-varying level, for a tone that should breathe or tremble: the
// rate and depth of the strongest wobble between low and high Hz.
export function wobble(x: Float32Array, rate: number, low = 1, high = 40) {
  const hop = Math.round(rate / 200), n = Math.floor(x.length / hop), size = ceilPower(n)
  const re = new Float64Array(size), im = new Float64Array(size)
  let mean = 0
  for (let i = 0; i < n; i++) { re[i] = Math.sqrt(meanSquare(x.subarray(i * hop, (i + 1) * hop))); mean += re[i] / n }
  for (let i = 0; i < n; i++) re[i] = (re[i] / (mean + 1e-12) - 1) * (.5 - .5 * Math.cos(tau * i / n))
  fft(re, im)
  const bin = rate / hop / size
  let best = Math.ceil(low / bin)
  const size2 = (k: number) => Math.hypot(re[k], im[k])
  for (let k = best; k < high / bin && k < size / 2; k++) if (size2(k) > size2(best)) best = k
  return {hz: best * bin, depth: 4 * size2(best) / n}
}
