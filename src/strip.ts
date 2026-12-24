import { kWeighting } from './loudness'
import { drain, type Steps } from './steps'

// A small sound workshop in plain arithmetic: no samples, no recordings and no
// AudioContext. A sound is worked out once into a strip of numbers, so a test
// and the sound lab read exactly what the game plays. The scene sounds, the
// stings and the race's own band are all built from the tools in this file.
export const stripRate = 32000
export const tau = 2 * Math.PI
export const midi = (note:number) => 440 * 2 ** ((note - 69) / 12)
export const amp = (decibels:number) => 10 ** (decibels / 20)
export const clamp = (v:number, low = 0, high = 1) => Math.max(low, Math.min(high, v))
/** 0 to 1 with no corner at either end. */
export const soft = (u:number) => .5 - .5 * Math.cos(Math.PI * clamp(u))

/** White noise in [-1, 1). The same seed gives the same sound every time. */
export function dice(seed:number) {
  let s = Math.imul(Math.round(seed * 64) + 1, 2654435761) >>> 0 || 1
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0
    return s / 2147483648 - 1
  }
}

export class Strip {
  readonly data:Float32Array
  constructor(readonly seconds:number, readonly rate = stripRate) {
    this.data = new Float32Array(Math.max(1, Math.ceil(seconds * rate)))
  }
  /** Adds fn(age in seconds, age as a share of length) over length seconds from t. */
  add(t:number, length:number, fn:(age:number, u:number) => number) {
    const {data, rate} = this, from = Math.round(t * rate), n = Math.round(length * rate)
    const end = Math.min(n, data.length - from)
    for (let i = Math.max(0, -from); i < end; i++) data[from + i] += fn(i / rate, i / n)
    return this
  }
  mix(other:ArrayLike<number>, t = 0, gain = 1) {
    const {data} = this, from = Math.round(t * this.rate), end = Math.min(other.length, data.length - from)
    for (let i = Math.max(0, -from); i < end; i++) data[from + i] += gain * other[i]
    return this
  }
  /** Changes every sample in place. */
  shape(fn:(x:number, t:number) => number) {
    const {data, rate} = this
    for (let i = 0; i < data.length; i++) data[i] = fn(data[i], i / rate)
    return this
  }
}

/** A state-variable filter that stays stable at any pitch. The band has unity
 *  gain at its middle whatever its width. */
export class Filter {
  low = 0; band = 0; high = 0
  private a = 0; private b = 0; private k = 1; private a1 = 1; private a2 = 0; private a3 = 0
  constructor(hz:number, q = Math.SQRT1_2, private readonly rate = stripRate) { this.tune(hz, q) }
  tune(hz:number, q = 1 / this.k) {
    const g = Math.tan(Math.PI * Math.min(hz, this.rate * .47) / this.rate)
    this.k = 1 / q
    this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2
  }
  tick(x:number) {
    const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b
    this.low = v2; this.band = this.k * v1; this.high = x - this.band - v2
    return this
  }
}

export interface Rush {
  from:number; to?:number; q?:number; gain:number; seed?:number
  /** The part of the filter that is heard. */
  part?:'low'|'band'|'high'
  env:(u:number, age:number) => number
}
/** Noise through one moving filter: wind, cloth, gravel, breath. */
export function rush(s:Strip, t:number, length:number, {from, to = from, q = 1, gain, seed = 3, part = 'band', env}:Rush) {
  const draw = dice(seed + t * 7.3), filter = new Filter(from, q, s.rate), bend = to / from
  let i = 0
  s.add(t, length, (age, u) => {
    if (bend !== 1 && !(i++ & 15)) filter.tune(from * bend ** u)
    return gain * env(u, age) * filter.tick(draw())[part]
  })
}

/** Struck bodies: [Hz, level, seconds to fall 60 dB]. */
export type Modes = readonly (readonly [hz:number, level:number, ring:number])[]
export function ring(s:Strip, t:number, modes:Modes, gain:number, strike = 0) {
  for (const [hz, level, t60] of modes) {
    // A decaying rotation costs two products a sample and no sine.
    const w = tau * hz / s.rate, r = 10 ** (-3 / (t60 * s.rate)), c = 2 * r * Math.cos(w), d = -r * r
    let x = r * Math.sin(w), y = 0
    s.add(t, t60 * 1.1, age => {
      const v = y
      y = x
      x = c * x + d * v
      return gain * level * v * (strike ? Math.min(1, age / strike) : 1)
    })
  }
}

export function click(s:Strip, t:number, gain:number, hz = 2600) {
  ring(s, t, [[hz, 1, .022], [hz * .43, .7, .035], [hz * 1.87, .45, .012]], gain * .6)
  rush(s, t, .012, {from:hz * 1.4, q:.8, gain, seed:hz, env:u => (1 - u) ** 3})
}

// ---------------------------------------------------------------- the band

/** A plucked string: a delay line that loses its brightness first. */
export function pluck(s:Strip, t:number, hz:number, gain:number,
                      {ring: t60 = 1.8, bright = .6, seed = 1, pick = .17}:{ring?:number, bright?:number, seed?:number, pick?:number} = {}) {
  const dull = .5 * (1 - bright), period = s.rate / hz - dull
  const n = Math.max(2, Math.floor(period - .5)), part = period - n, c = (1 - part) / (1 + part)
  const loss = 10 ** (-3 / (hz * t60)), line = new Float64Array(n), draw = dice(seed + hz)
  // What the finger leaves on the string: soft noise, with a hole where it plucked.
  let last = 0, mean = 0, power = 0
  const touch = Float64Array.from({length:n}, () => last += (.25 + .7 * bright) * (draw() - last))
  for (let i = 0; i < n; i++) { line[i] = touch[i] - touch[(i + n - Math.round(pick * n)) % n]; mean += line[i] / n }
  for (let i = 0; i < n; i++) { line[i] -= mean; power += line[i] ** 2 / n }
  const level = gain * .34 / Math.sqrt(power + 1e-12), length = t60 * 1.05
  let p = 0, before = 0, apx = 0, apy = 0
  s.add(t, length, (age, u) => {
    const y = line[p], low = (1 - dull) * y + dull * before
    before = y
    apy = c * (low - apy) + apx
    apx = low
    line[p] = loss * apy
    p = p + 1 === n ? 0 : p + 1
    return level * y * Math.min(1, age * 1400) * Math.min(1, (1 - u) * 12)
  })
}

// One turn of a held tone, dark and bright, read at any pitch.
const turns = new Map<string, Float32Array>()
const points = 2048
function turn(kind:string, level:(h:number) => number, count:number) {
  let table = turns.get(kind)
  if (!table) {
    table = new Float32Array(points + 1)
    for (let h = 1; h <= count; h++) {
      const a = level(h)
      // Spread phases keep the crest of a rich tone low.
      for (let i = 0; i <= points; i++) table[i] += a * Math.sin(tau * h * i / points + h * h * .37)
    }
    let power = 0
    for (const v of table) power += v * v / points
    const k = .5 / Math.sqrt(power)
    for (let i = 0; i <= points; i++) table[i] *= k
    turns.set(kind, table)
  }
  return table
}
export type Voice = 'brass'|'bow'|'reed'|'flute'
const voices:Record<Voice, () => readonly [dark:Float32Array, bright:Float32Array]> = {
  brass:() => [turn('brass0', h => h ** -2.4, 8), turn('brass1', h => h ** -.95 * Math.exp(-((h - 5) ** 2) / 160), 26)],
  bow:() => [turn('bow0', h => h ** -1.9, 10), turn('bow1', h => h ** -1.05 * (1 + .9 * Math.cos(h * 1.1)), 30)],
  reed:() => [turn('reed0', h => (h % 2 ? 1 : .2) * h ** -1.8, 9), turn('reed1', h => (h % 2 ? 1 : .35) * h ** -.9, 18)],
  flute:() => [turn('flute0', h => h === 1 ? 1 : h === 2 ? .06 : h === 3 ? .03 : 0, 3), turn('flute1', h => h ** -2.2, 6)],
}
export interface Tone {
  /** Hz, or Hz over the note's age. */
  hz:number|((age:number) => number)
  gain:number
  voice?:Voice
  /** 0 dark to 1 bright, over the share of the note. */
  open?:number|((u:number, age:number) => number)
  attack?:number; release?:number
  /** Cents, after a third of a second. */
  vibrato?:number
  /** Cents between two players. */
  pair?:number
  env?:(u:number, age:number) => number
}
/** A held note: brass, a bowed string, a reed or a whistle. */
export function tone(s:Strip, t:number, length:number, {hz, gain, voice = 'brass', open = .5, attack = .04, release = .09, vibrato = 0, pair = 5, env}:Tone) {
  const [dark, bright] = voices[voice](), step = 32
  for (const side of pair ? [-.5, .5] : [0]) {
    let phase = side * .31 + .5, rate = 0, shine = 0, level = 0, nextLevel = 0, i = 0
    const detune = 2 ** (side * pair / 1200)
    s.add(t, length, (age, u) => {
      if (!(i % step)) {
        const f = typeof hz === 'number' ? hz : hz(age)
        const sway = vibrato * clamp((age - .3) * 3) * Math.sin(tau * 5.1 * age + side)
        rate = f * detune * 2 ** (sway / 1200) / s.rate
        shine = clamp(typeof open === 'number' ? open : open(u, age))
        level = nextLevel
        const ahead = age + step / s.rate
        nextLevel = soft(ahead / attack) * soft((length - ahead) / release) * (env ? env(u, ahead) : 1)
      }
      phase += rate
      if (phase >= 1) phase -= 1
      const at = phase * points, k = at | 0, f = at - k
      const v = (1 - shine) * (dark[k] + (dark[k + 1] - dark[k]) * f) + shine * (bright[k] + (bright[k + 1] - bright[k]) * f)
      return gain * (pair ? .62 : 1) * v * (level + (nextLevel - level) * (i++ % step) / step)
    })
  }
}
/** Low brass: it starts a hair flat and dull, then opens with the breath. */
export const brass = (s:Strip, t:number, note:number, length:number, gain:number, bite = .7) =>
  tone(s, t, length, {hz:age => midi(note) * 2 ** (-.4 * Math.exp(-age * 45) / 12), gain, voice:'brass', attack:.035, release:.1, vibrato:9,
    open:(u, age) => bite * (.35 + .65 * Math.exp(-age * 3.2)) * Math.min(1, age * 22) * (1 - .4 * u)})

export function drum(s:Strip, t:number, gain:number, {from = 150, to = 58, length = .5, snap = .5}:{from?:number, to?:number, length?:number, snap?:number} = {}) {
  let phase = 0
  s.add(t, length, (age, u) => {
    phase += (to + (from - to) * Math.exp(-age * 34)) / s.rate
    return gain * (Math.sin(tau * phase) + .22 * Math.sin(tau * phase * 1.59) * Math.exp(-age * 26)) * Math.exp(-age * 3.6 / length) * (1 - u) * Math.min(1, age * 1500)
  })
  if (snap) {
    rush(s, t, .05, {from:900, q:.7, gain:gain * snap, seed:from, env:u => (1 - u) ** 4})
    rush(s, t, .012, {from:3400, q:.7, gain:gain * snap * .8, seed:to, env:u => (1 - u) ** 2})
  }
}
export function snare(s:Strip, t:number, gain:number, seed = 1) {
  ring(s, t, [[196, .5, .13], [331, .3, .09]], gain)
  rush(s, t, .19, {from:2300, q:.5, gain:gain * .9, seed, env:u => (1 - u) ** 3.2})
  rush(s, t, .06, {from:6200, q:.6, gain:gain * .6, seed:seed + 5, env:u => (1 - u) ** 2})
}
export const hat = (s:Strip, t:number, gain:number, length = .04, seed = 1) =>
  rush(s, t, length, {from:8600, q:.9, gain, seed, part:'high', env:u => (1 - u) ** 2.4})
export function cymbal(s:Strip, t:number, gain:number, length = 1.5) {
  rush(s, t, length, {from:5200, q:.5, gain, seed:71, part:'high', env:(u, age) => Math.exp(-age * 5 / length) * (1 - u)})
  ring(s, t, [[3170, .12, length * .5], [4310, .1, length * .45], [5530, .1, length * .4], [7190, .08, length * .3]], gain)
}

/** Breath over the neck of a bottle. */
export function bottle(s:Strip, t:number, hz:number, length:number, gain:number) {
  const draw = dice(hz), body = new Filter(hz, 24, s.rate), air = new Filter(hz * 3.2, 1.2, s.rate)
  let phase = 0, wander = 0
  s.add(t, length, (age, u) => {
    const w = draw(), env = soft(age / .06) * (1 - u) ** .8 * Math.exp(-1.4 * u)
    wander += .002 * (w - wander)
    // It starts sharp and settles, as a blown bottle does.
    phase += hz * (1 + .012 * Math.exp(-age * 18) + .06 * wander) / s.rate
    return gain * env * (.8 * Math.sin(tau * phase) + .07 * Math.sin(2 * tau * phase) + 1.1 * body.tick(w).band + (.05 + .2 * Math.exp(-age * 26)) * air.tick(w).band)
  })
}

// ---------------------------------------------------------------- places

export interface Place {
  /** Seconds to fall 60 dB, low and high. */
  low:number; high:number
  /** Length of the delays against a living room's. */
  size:number
  /** First answers: seconds, level against the sound, side from -1 to 1. */
  early?:readonly (readonly [delay:number, gain:number, side:number])[]
  /** The room's energy against the sound's, in dB. */
  wet:number
  /** Nothing of the room above this. */
  dark:number
}
const primes = [.0297, .0371, .0411, .0437, .0313, .0479, .0533, .0389]
/** Seconds a place goes on after the sound in it. */
export const tailOf = ({low}:Pick<Place, 'low'>) => Math.min(2.6, low * .8)
/** The sound in a place: itself in the middle, and the place on both sides. */
export function place(dry:Strip, {low, high, size, early = [], wet, dark}:Place, tail = tailOf({low})):{left:Float32Array, right:Float32Array} {
  const {rate, data} = dry, n = data.length + Math.round(tail * rate)
  const left = new Float32Array(n), right = new Float32Array(n)
  const lines = primes.map(p => new Float64Array(Math.round(p * size * rate)))
  const keep = lines.map(l => 10 ** (-3 * l.length / rate / low)), top = lines.map(l => 10 ** (-3 * l.length / rate / high))
  // One pole per line: unity at the bottom, the short decay at 4 kHz.
  const damp = keep.map((k, i) => {
    const r = Math.min(.9999, (top[i] / k) ** 2), c = Math.cos(tau * 4000 / rate), b = (1 - r * c) / (1 - r + 1e-9)
    return clamp(b - Math.sqrt(Math.max(0, b * b - 1)), 0, .95)
  })
  const state = new Float64Array(8), at = new Int32Array(8), out = new Float64Array(8)
  let dull = 0, power = 0, room = 0
  const cut = 1 - Math.exp(-tau * dark / rate)
  for (let i = 0; i < n; i++) {
    const x = i < data.length ? data[i] : 0
    power += x * x
    dull += cut * (x - dull)
    let sum = 0
    for (let k = 0; k < 8; k++) {
      const y = lines[k][at[k]]
      state[k] = (1 - damp[k]) * y + damp[k] * state[k]
      out[k] = keep[k] * state[k]
      sum += out[k]
    }
    sum *= .25
    let a = 0, b = 0
    for (let k = 0; k < 8; k++) {
      lines[k][at[k]] = (k & 1 ? -dull : dull) + out[k] - sum
      at[k] = at[k] + 1 === lines[k].length ? 0 : at[k] + 1
      if (k & 2) a += out[k]; else b += out[k]
    }
    left[i] = a; right[i] = b
    room += a * a + b * b
  }
  for (const [delay, gain, side] of early) {
    const from = Math.round(delay * rate), l = gain * Math.sqrt(1 - Math.max(0, side)), r = gain * Math.sqrt(1 + Math.min(0, side))
    let y = 0
    const k = 1 - Math.exp(-tau * Math.min(dark, 2600) / rate), scale = Math.sqrt(room / (2 * power + 1e-12)) * amp(-wet)
    for (let i = from; i < n && i - from < data.length; i++) {
      y += k * (data[i - from] - y)
      left[i] += scale * l * y; right[i] += scale * r * y
    }
  }
  const level = amp(wet) * Math.sqrt(2 * power / (room + 1e-12))
  for (let i = 0; i < n; i++) {
    const x = i < data.length ? data[i] : 0
    left[i] = x + level * left[i]; right[i] = x + level * right[i]
  }
  return {left, right}
}

/** Loudest 400 ms after ITU-R BS.1770, in LUFS. A sound shorter than that is
 *  measured with silence after it, as a listener gets it. */
export const momentary = (channels:readonly Float32Array[], rate = stripRate) => drain(momentarySteps(channels, rate))
function* momentarySteps(channels:readonly Float32Array[], rate:number):Steps<number> {
  const step = Math.round(rate / 10), length = channels[0].length, steps = Math.max(4, Math.ceil(length / step))
  const power = new Float64Array(steps), [s, h] = kWeighting(rate)
  for (const x of channels) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0
    for (let i = 0; i < length; i++) {
      if (!(i % 8192)) yield
      const v = x[i], y = s[0] * v + s[1] * x1 + s[2] * x2 - s[3] * y1 - s[4] * y2
      x2 = x1; x1 = v
      const z = h[0] * y + h[1] * y1 + h[2] * y2 - h[3] * z1 - h[4] * z2
      y2 = y1; y1 = y; z2 = z1; z1 = z
      power[(i / step) | 0] += z * z / step
    }
  }
  let top = 0
  for (let k = 0; k + 4 <= steps; k++) top = Math.max(top, (power[k] + power[k + 1] + power[k + 2] + power[k + 3]) / 4)
  return -.691 + 10 * Math.log10(Math.max(1e-20, top))
}

/** Sets the loudness of a finished sound. Its highest peak stays under the cap. */
export const loud = (channels:readonly Float32Array[], lufs:number, cap = .9, rate = stripRate) => drain(loudSteps(channels, lufs, cap, rate))
export function* loudSteps(channels:readonly Float32Array[], lufs:number, cap = .9, rate = stripRate):Steps<number> {
  let peak = 0
  for (const x of channels) { for (const v of x) peak = Math.max(peak, Math.abs(v)); yield }
  if (!peak) return 0
  const gain = Math.min(amp(lufs - (yield* momentarySteps(channels, rate))), cap / peak)
  for (const x of channels) { for (let i = 0; i < x.length; i++) x[i] *= gain; yield }
  return gain
}

/** One turn of a loop: what rings past its end is folded onto its beginning. */
export function fold(x:Float32Array, seconds:number, rate = stripRate) {
  const n = Math.round(seconds * rate), out = x.slice(0, n)
  for (let i = n; i < x.length; i++) out[i % n] += x[i]
  return out
}