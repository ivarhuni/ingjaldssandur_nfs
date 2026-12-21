// Every sound of the item game, drawn as samples. A recipe writes into one
// mono strip with a seeded generator, so a build, a test and the sound lab
// all get the same sound. Each strip is rendered once and then costs one
// buffer source to play. Pure: no Web Audio until ItemBank makes the buffers.
//
// Weight comes from five parts: mechanism, silence, crack, body, tail. The
// crack and the body are separate strips. A hotter shot plays its crack
// higher and its body only louder: the thump's pitch never goes up.

import { reelTicks, revealTime } from './item-reveal'

export const bankRate = 32000

type Wave = 'sine' | 'tri' | 'saw'
interface Tone {
  f: number; to?: number; sweep?: number   // Hz, and an exponential glide over sweep seconds
  peak: number; attack?: number; hold?: number; decay: number   // decay: seconds to -60 dB
  wave?: Wave; drive?: number
  fm?: readonly [hz: number, share: number]; am?: readonly [hz: number, depth: number]
}
interface Noise {
  f: number; to?: number; sweep?: number; q?: number; pass?: 'low' | 'band' | 'high'
  peak: number; attack?: number; hold?: number; decay: number; am?: readonly [hz: number, depth: number]
}
interface Grains {count: number; span: number; lo: number; hi: number; peak: number; decay: number; q?: number; early?: number}

const tau = 2 * Math.PI

// A sawtooth with its step rounded off over two samples, so it does not alias.
function saw(phase: number, step: number) {
  const x = 2 * phase - 1
  if (phase < step) { const u = phase / step; return x - (u + u - u * u - 1) }
  if (phase > 1 - step) { const u = (phase - 1) / step; return x - (u * u + u + u + 1) }
  return x
}

export class Pen {
  readonly data: Float32Array<ArrayBuffer>
  private state: number

  // round: the strip is a ring, so whatever runs past the end comes in again
  // at the start and the loop has no seam.
  constructor(readonly seconds: number, seed: number, private readonly round = false, readonly rate = bankRate) {
    this.data = new Float32Array(Math.round(seconds * rate))
    this.state = seed | 0
  }

  random() {
    let t = this.state = this.state + 0x6D2B79F5 | 0
    t = Math.imul(t ^ t >>> 15, 1 | t)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
  between(low: number, high: number) { return low + (high - low) * this.random() }

  // Writes length samples of make(i, seconds since at) under one envelope.
  private lay(at: number, o: {peak: number; attack?: number; hold?: number; decay: number}, make: (i: number) => number) {
    const {data, rate} = this, n = data.length, start = Math.round(at * rate)
    const attack = Math.max(1, (o.attack ?? .002) * rate), held = attack + (o.hold ?? 0) * rate
    const fall = Math.exp(-6.9 / (o.decay * rate)), end = Math.ceil(held + o.decay * 1.15 * rate)
    let level = o.peak
    for (let i = 0; i < end; i++) {
      const j = start + i
      if (j >= n && !this.round) break
      if (i > held) level *= fall
      // The last twentieth goes to zero, so no strip ends on a step.
      const tail = i > end * .95 ? (end - i) / (end * .05) : 1
      data[j % n] += make(i) * (i < attack ? o.peak * i / attack : level) * tail
    }
  }

  tone(at: number, o: Tone) {
    const {rate} = this, sweep = (o.sweep ?? o.decay * .65) * rate
    const bend = o.to ? Math.exp(Math.log(o.to / o.f) / sweep) : 1
    const wave = o.wave ?? 'sine', squash = o.drive ? 1 / Math.tanh(o.drive) : 1
    let hz = o.f, phase = 0
    this.lay(at, o, i => {
      const step = hz * (o.fm ? 1 + o.fm[1] * Math.sin(tau * o.fm[0] * i / rate) : 1) / rate
      phase += step
      if (phase >= 1) phase -= 1
      if (i < sweep) hz *= bend
      let x: number
      if (wave === 'sine') x = Math.sin(tau * phase)
      else if (wave === 'tri') x = phase < .25 ? 4 * phase : phase < .75 ? 2 - 4 * phase : 4 * phase - 4
      else x = saw(phase, step)
      if (o.drive) x = Math.tanh(o.drive * x) * squash
      return o.am ? x * (1 - o.am[1] * (.5 + .5 * Math.sin(tau * o.am[0] * i / rate))) : x
    })
  }

  // White noise through one state-variable filter whose corner can glide.
  noise(at: number, o: Noise) {
    const {rate} = this, sweep = (o.sweep ?? (o.attack ?? .002) + (o.hold ?? 0) + o.decay * .6) * rate
    const bend = o.to ? Math.log(o.to / o.f) / sweep : 0, k = 1 / (o.q ?? .8), pass = o.pass ?? 'band'
    let a = 0, b = 0, g = 0, c = 0
    this.lay(at, o, i => {
      if (!(i & 15) && (bend || !i)) {
        g = Math.tan(Math.PI * Math.min(.45, o.f * Math.exp(bend * Math.min(i, sweep)) / rate))
        c = 1 / (1 + g * (g + k))
      }
      const x = this.random() * 2 - 1, high = x - b, v = c * (a + g * high), low = b + g * v
      a = 2 * v - a
      b = 2 * low - b
      const y = pass === 'band' ? k * v : pass === 'low' ? low : x - k * v - low
      return o.am ? y * (1 - o.am[1] * (.5 + .5 * Math.sin(tau * o.am[0] * i / rate))) : y
    })
  }

  // A struck thing: partials that start together, the high ones gone first.
  ring(at: number, partials: readonly number[], peak: number, decay: number, loose = .01) {
    partials.forEach((f, i) => this.tone(at, {f: f * this.between(1 - loose, 1 + loose), peak: peak / (1 + i * .55),
      attack: .0008, decay: decay / (1 + i * .35)}))
  }

  // Small pieces landing, densest at first (early above 1).
  grains(at: number, o: Grains) {
    for (let i = 0; i < o.count; i++) {
      const u = this.random() ** (o.early ?? 1.6)
      this.noise(at + u * o.span, {f: this.between(o.lo, o.hi), q: o.q ?? 3, peak: o.peak * (1 - .65 * u) * this.between(.35, 1),
        attack: .0006, decay: o.decay * this.between(.5, 1.5)})
    }
  }

  // A steady band of noise for a loop. The noise itself is periodic and the
  // filter runs once to settle, so the second pass joins onto itself exactly.
  bed(o: {f: number; q?: number; pass?: 'low' | 'band' | 'high'; peak: number; shape?: (seconds: number) => number}) {
    const {data, rate} = this, n = data.length, raw = new Float32Array(n)
    for (let i = 0; i < n; i++) raw[i] = this.random() * 2 - 1
    const k = 1 / (o.q ?? .8), g = Math.tan(Math.PI * Math.min(.45, o.f / rate)), c = 1 / (1 + g * (g + k)), pass = o.pass ?? 'band'
    let a = 0, b = 0
    for (let i = 0; i < 2 * n; i++) {
      const x = raw[i % n], v = c * (a + g * (x - b)), low = b + g * v
      a = 2 * v - a
      b = 2 * low - b
      if (i >= n) data[i - n] += (pass === 'band' ? k * v : pass === 'low' ? low : x - k * v - low) * o.peak * (o.shape?.((i - n) / rate) ?? 1)
    }
  }

  // A steady tone for a loop: pitch and wobble round to whole turns.
  hum(f: number, peak: number, o: {wave?: Wave; partials?: readonly number[]; am?: readonly [hz: number, depth: number]; fm?: readonly [hz: number, share: number]} = {}) {
    const {data, rate, seconds} = this, turns = Math.round(f * seconds) / seconds
    const am = o.am ? Math.round(o.am[0] * seconds) / seconds : 0, fm = o.fm ? Math.round(o.fm[0] * seconds) / seconds : 0
    const partials = o.partials ?? [1], step = turns / rate
    for (let i = 0; i < data.length; i++) {
      const t = i / rate
      let x = 0
      if (o.wave === 'saw') x = saw(turns * t % 1, step)
      else {
        const at = tau * turns * t + (fm ? o.fm![1] * f / fm * Math.sin(tau * fm * t) : 0)
        for (let h = 0; h < partials.length; h++) x += partials[h] * Math.sin(at * (h + 1))
      }
      data[i] += x * peak * (am ? 1 - o.am![1] * (.5 + .5 * Math.sin(tau * am * t)) : 1)
    }
  }
}

// squash rounds the peaks off, so a short blow is thick rather than tall.
interface Recipe {seconds: number; loop?: true; squash?: number; draw(p: Pen): void}

// The rocket motor: noise at 900 Hz chopped 31 times a second over a 180 Hz saw.
const chop = (hz: number, depth: number) => (t: number) => 1 - depth * (.5 + .5 * Math.sin(tau * hz * t)) ** 2

const recipes = {
  // ---- Shared parts ---------------------------------------------------------
  // The mechanism before the hole.
  latch: {seconds: .1, squash: 1.5, draw(p) {
    p.noise(0, {f: 3400, q: 2.2, peak: .9, attack: .0005, decay: .012})
    p.ring(0, [3400, 5150, 1270], .42, .05)
    p.tone(0, {f: 210, to: 120, peak: .5, attack: .001, decay: .05})
  }},
  // A rocket lets go: 92 to 44 Hz in .32 s.
  punch: {seconds: .7, draw(p) {
    p.tone(0, {f: 92, to: 44, sweep: .32, peak: 1, attack: .002, hold: .05, decay: .5, drive: 1.5})
    p.tone(0, {f: 190, to: 70, sweep: .07, peak: .5, attack: .001, decay: .12})
    p.noise(0, {f: 260, to: 110, pass: 'low', peak: .5, attack: .003, decay: .24})
  }},
  shrapnel: {seconds: 1.5, squash: 1.8, draw(p) {
    p.noise(0, {f: 2600, to: 900, q: .7, peak: .8, attack: .0006, decay: .11})
    p.grains(.03, {count: 26, span: 1.05, lo: 1500, hi: 6200, peak: .34, decay: .035})
    for (let i = 0; i < 9; i++) {
      const f = p.between(900, 2900)
      p.ring(.05 + p.random() ** 1.5 * 1.05, [f, f * 2.71, f * 4.9], .2 * p.between(.4, 1), p.between(.08, .2))
    }
  }},
  // The confirmation that my shot landed, however far off.
  landed: {seconds: .55, draw(p) {
    p.ring(0, [784, 1574, 2360], .6, .34, 0)
    p.ring(.07, [1318.5, 2644, 3970], .6, .42, 0)
  }},
  refused: {seconds: .5, draw(p) {
    p.ring(0, [1030, 2070, 2800], .6, .3, 0)
    p.ring(.07, [622.3, 1250, 1870], .6, .36, 0)
  }},

  // ---- Rockets --------------------------------------------------------------
  bazookaReady: {seconds: .3, squash: 1.6, draw(p) {
    for (const [at, k] of [[0, 1], [.075, .72]]) {
      p.noise(at, {f: 3400 * k, q: 2, peak: .9, attack: .0005, decay: .02})
      p.ring(at, [3400 * k, 5200 * k, 1310 * k], .5, .07)
    }
    p.tone(.075, {f: 190, to: 110, peak: .8, attack: .001, decay: .12})
  }},
  bazookaCrack: {seconds: .75, squash: 2.4, draw(p) {
    p.noise(0, {f: 7800, to: 1100, sweep: .06, q: .5, peak: 1, attack: .0005, decay: .1})
    p.tone(0, {f: 1500, to: 170, sweep: .03, peak: .5, attack: .0005, decay: .06})
    // The motor lights behind the crack.
    p.noise(.012, {f: 2600, to: 1500, q: .6, peak: .42, attack: .03, hold: .08, decay: .55, am: [31, .6]})
  }},
  backblast: {seconds: .75, draw(p) {
    p.noise(0, {f: 1000, to: 260, pass: 'low', q: .7, peak: 1, attack: .022, hold: .04, decay: .55})
  }},
  rocketLoop: {seconds: 1, loop: true, draw(p) {
    p.bed({f: 900, q: .8, peak: 1, shape: chop(31, .8)})
    p.bed({f: 3400, q: .7, peak: .34, shape: chop(31, .55)})
    p.hum(180, .2, {wave: 'saw'})
    p.hum(60, .16)
  }},
  homingReady: {seconds: .34, draw(p) {
    p.ring(0, [1480, 2966, 4450], .6, .1, 0)
    p.ring(.1, [1865, 3738, 5600], .65, .16, 0)
  }},
  homingPop: {seconds: .3, squash: 1.8, draw(p) {
    p.tone(0, {f: 520, to: 170, sweep: .05, peak: .9, attack: .001, decay: .12})
    p.noise(0, {f: 1700, to: 700, q: .7, peak: .7, attack: .001, decay: .1})
  }},
  // After the hang: a breath in, then the motor catches.
  ignite: {seconds: .95, draw(p) {
    p.noise(0, {f: 420, to: 2800, sweep: .12, q: .7, peak: .9, attack: .09, hold: .06, decay: .6, am: [46, .55]})
    p.noise(.1, {f: 5200, q: .6, peak: .4, attack: .002, decay: .16})
    p.tone(.1, {f: 150, to: 270, sweep: .2, wave: 'saw', peak: .22, attack: .02, decay: .5})
  }},
  peep: {seconds: .09, draw(p) {p.ring(0, [1865, 3740], .9, .075, 0)}},

  // ---- Gatling --------------------------------------------------------------
  spinUp: {seconds: .5, draw(p) {
    p.tone(0, {f: 40, to: 220, sweep: .18, wave: 'saw', peak: .5, attack: .02, hold: .18, decay: .26})
    p.noise(0, {f: 700, to: 2300, sweep: .18, q: 1.1, peak: .7, attack: .03, hold: .14, decay: .24, am: [37, .7]})
    p.ring(0, [2700, 4100], .4, .04)
  }},
  tonk1: {seconds: .16, squash: 1.9, draw(p) {tonk(p, 1)}},
  tonk2: {seconds: .16, squash: 1.9, draw(p) {tonk(p, 1.02)}},
  tonk3: {seconds: .16, squash: 1.9, draw(p) {tonk(p, .985)}},
  whirr: {seconds: .5, loop: true, draw(p) {
    p.hum(220, .34, {wave: 'saw', am: [36, .35]})
    p.bed({f: 1900, q: 1.1, peak: .8, shape: chop(36, .75)})
  }},
  pok: {seconds: .16, squash: 1.7, draw(p) {
    p.tone(0, {f: 520, to: 380, sweep: .05, peak: .9, attack: .001, decay: .1})
    p.tone(0, {f: 1050, to: 700, sweep: .04, wave: 'tri', peak: .25, attack: .001, decay: .05})
    p.noise(0, {f: 1500, q: .9, peak: .5, attack: .0008, decay: .03})
  }},
  spinDown: {seconds: .6, draw(p) {
    p.tone(0, {f: 220, to: 40, sweep: .4, wave: 'saw', peak: .5, attack: .01, hold: .2, decay: .3})
    p.noise(0, {f: 2000, to: 500, sweep: .4, q: 1.1, peak: .7, attack: .01, hold: .1, decay: .4, am: [24, .8]})
    p.ring(.42, [1500, 2600], .3, .05)
  }},

  // ---- Mine -----------------------------------------------------------------
  mineReady: {seconds: .5, draw(p) {
    p.tone(0, {f: 330, to: 470, sweep: .3, peak: .6, attack: .003, decay: .4, fm: [27, .16]})
    p.ring(.02, [890, 2250, 3910, 5480], .55, .17)
    p.noise(.02, {f: 4200, q: 1.2, peak: .5, attack: .0006, decay: .03})
  }},
  boink: {seconds: .5, draw(p) {
    p.tone(0, {f: 280, to: 620, sweep: .15, peak: 1, attack: .002, hold: .03, decay: .36, fm: [23, .035]})
    p.tone(0, {f: 560, to: 1240, sweep: .15, wave: 'tri', peak: .25, attack: .002, decay: .22, fm: [23, .035]})
    p.ring(0, [1900, 3350], .3, .06)
  }},
  boinkLow: {seconds: .2, squash: 1.4, draw(p) {p.tone(0, {f: 130, to: 62, sweep: .08, peak: 1, attack: .002, decay: .16, drive: 1.3})}},
  armed: {seconds: .2, squash: 1.3, draw(p) {
    for (const at of [0, .095]) {
      p.ring(at, [2350, 3900], .7, .03)
      p.tone(at, {f: 1180, wave: 'tri', peak: .4, attack: .001, decay: .045})
    }
  }},
  minePulse: {seconds: .32, draw(p) {
    p.tone(0, {f: 620, peak: .8, attack: .012, decay: .26})
    p.tone(0, {f: 310, peak: .45, attack: .012, decay: .28})
  }},
  trigger: {seconds: .08, squash: 1.6, draw(p) {
    p.noise(0, {f: 2500, q: 1.5, peak: 1, attack: .0004, decay: .014})
    p.ring(0, [1750, 3100], .55, .045)
  }},

  // ---- Shockwave ------------------------------------------------------------
  inhale: {seconds: .29, draw(p) {
    p.noise(0, {f: 260, to: 2300, sweep: .25, q: .8, peak: 1, attack: .24, decay: .035})
    p.tone(0, {f: 60, to: 240, sweep: .25, peak: .7, attack: .23, decay: .035})
  }},
  shockLow: {seconds: .95, draw(p) {
    p.tone(0, {f: 92, to: 48, sweep: .06, peak: 1, attack: .003, hold: .22, decay: .62, drive: 1.7})
    p.noise(0, {f: 300, to: 90, pass: 'low', peak: .5, attack: .002, decay: .3})
  }},
  // Two takes: one travels left while the other travels right.
  shockRingA: {seconds: 1, draw(p) {p.noise(0, {f: 3000, to: 250, sweep: .7, q: 1, peak: 1, attack: .004, hold: .32, decay: .6})}},
  shockRingB: {seconds: 1, draw(p) {p.noise(0, {f: 3000, to: 250, sweep: .7, q: 1, peak: 1, attack: .004, hold: .32, decay: .6})}},
  // Loose panels, glass and a number plate. The car sets the speed.
  rattle: {seconds: .75, squash: 2.2, draw(p) {
    for (let i = 0; i < 13; i++) {
      const at = .5 * (i / 13) ** 1.25 + p.between(0, .012), level = (1 - i / 15) * p.between(.5, 1)
      p.ring(at, [p.between(300, 360), p.between(760, 860), p.between(1500, 1750)], .55 * level, .07)
      p.noise(at, {f: 2600, q: 1.2, peak: .4 * level, attack: .0006, decay: .022})
    }
  }},

  // ---- Shield ---------------------------------------------------------------
  shieldReady: {seconds: .6, draw(p) {
    p.ring(0, [783.99, 1571, 2357], .6, .3, 0)
    p.ring(.11, [1046.5, 2098, 3147], .65, .48, 0)
  }},
  dome: {seconds: .6, draw(p) {
    p.noise(0, {f: 420, to: 3600, sweep: .2, q: 1.2, peak: .75, attack: .17, decay: .06})
    p.tone(0, {f: 392, to: 784, sweep: .2, peak: .45, attack: .12, hold: .06, decay: .3})
    p.ring(.2, [1046.5, 2104, 3180], .5, .4)
    p.tone(.2, {f: 165, to: 110, sweep: .05, peak: .7, attack: .002, decay: .22})
  }},
  shieldHum: {seconds: 1, loop: true, draw(p) {
    p.hum(110, .5, {partials: [1, .22, .1]})
    p.hum(165, .42, {partials: [1, .16, .08]})
    p.hum(331, .1)
    p.bed({f: 1250, q: 2.4, peak: .12})
  }},
  guardBreak: {seconds: .7, squash: 1.5, draw(p) {
    p.ring(0, [1250, 2610, 4010], .55, .3)
    p.ring(.04, [844, 1760], .5, .34)
    p.ring(.085, [616, 1300], .5, .42)
    p.noise(0, {f: 3100, q: .9, peak: .6, attack: .001, decay: .16})
    p.grains(.04, {count: 9, span: .4, lo: 3200, hi: 7000, peak: .25, decay: .03})
  }},
  // The perfect block: struck iron, and it rings.
  anvil: {seconds: 1.6, draw(p) {
    p.noise(0, {f: 4200, q: .7, peak: .8, attack: .0004, decay: .02})
    p.tone(0, {f: 1318.5, peak: .75, attack: .0008, decay: 1.4})
    p.tone(0, {f: 1323.2, peak: .3, attack: .0008, decay: 1.25})
    p.tone(0, {f: 1975.5, peak: .5, attack: .0008, decay: 1.05})
    p.tone(0, {f: 3300, peak: .34, attack: .0008, decay: .62})
    p.tone(0, {f: 5480, peak: .16, attack: .0008, decay: .24})
  }},
  domeDown: {seconds: .5, draw(p) {
    p.tone(0, {f: 784, to: 330, sweep: .3, peak: .5, attack: .01, hold: .04, decay: .36})
    p.noise(0, {f: 2600, to: 500, sweep: .3, q: 1.1, peak: .5, attack: .012, decay: .34})
  }},

  // ---- Boosts ---------------------------------------------------------------
  turboReady: {seconds: .55, draw(p) {
    p.tone(0, {f: 900, to: 2600, sweep: .34, peak: .55, attack: .05, hold: .26, decay: .16})
    p.tone(0, {f: 1806, to: 5210, sweep: .34, peak: .14, attack: .06, hold: .24, decay: .14})
    p.noise(0, {f: 1500, to: 4200, sweep: .34, q: 1.6, peak: .5, attack: .08, hold: .2, decay: .16})
  }},
  dump: {seconds: .4, squash: 1.6, draw(p) {
    p.noise(0, {f: 5200, to: 1300, sweep: .2, q: .8, peak: 1, attack: .002, hold: .03, decay: .26, am: [29, .75]})
    p.tone(0, {f: 2500, to: 800, sweep: .14, peak: .3, attack: .002, decay: .16})
  }},
  kick: {seconds: .5, draw(p) {
    p.tone(0, {f: 104, to: 46, sweep: .16, peak: 1, attack: .003, hold: .03, decay: .36, drive: 1.6})
    p.noise(0, {f: 420, to: 160, pass: 'low', peak: .4, attack: .003, decay: .16})
  }},
  turboLoop: {seconds: 1, loop: true, draw(p) {
    p.bed({f: 520, q: .7, peak: .9})
    p.bed({f: 2400, q: .8, peak: .55, shape: chop(11, .25)})
    p.hum(2600, .05, {fm: [7, .004]})
    p.hum(98, .2, {wave: 'saw'})
  }},
  sigh: {seconds: .75, draw(p) {
    p.noise(0, {f: 2700, to: 480, sweep: .5, q: .9, peak: .9, attack: .05, decay: .58})
    p.tone(0, {f: 1500, to: 430, sweep: .45, peak: .16, attack: .04, decay: .5})
  }},
  // Sparks from 20 to 90 a second.
  fuse: {seconds: .84, draw(p) {
    let at = 0
    while (at < .78) {
      p.noise(at, {f: p.between(2600, 6800), q: 2, peak: p.between(.3, 1), attack: .0005, decay: p.between(.008, .022)})
      at += 1 / (20 + 70 * at / .8) * p.between(.6, 1.4)
    }
    p.noise(0, {f: 5200, to: 6800, sweep: .8, q: .8, peak: .24, attack: .5, hold: .24, decay: .05})
  }},
  roar: {seconds: 1.3, squash: 1.4, draw(p) {
    p.noise(0, {f: 6500, to: 900, sweep: .16, q: .5, peak: .8, attack: .001, decay: .24})
    p.noise(0, {f: 1500, to: 420, pass: 'low', q: .7, peak: .9, attack: .006, hold: .2, decay: .85, am: [55, .5]})
  }},
  roarLow: {seconds: 1, draw(p) {
    p.tone(0, {f: 110, to: 55, sweep: .14, peak: 1, attack: .003, hold: .22, decay: .62, drive: 2})
  }},
  rideLoop: {seconds: 1, loop: true, draw(p) {
    p.hum(55, .5, {wave: 'saw', partials: [1, .8, .55, .4, .28, .2, .14, .1]})
    p.bed({f: 700, pass: 'low', q: .8, peak: 1, shape: chop(55, .75)})
    p.bed({f: 2600, q: .7, peak: .3, shape: chop(55, .5)})
  }},
  coughs: {seconds: 1.4, squash: 1.8, draw(p) {
    for (const [at, k] of [[0, 1], [.2, .85], [.46, .66]]) {
      p.noise(at, {f: 900 * k, to: 240, sweep: .1, pass: 'low', q: .9, peak: k, attack: .004, decay: .17})
      p.tone(at, {f: 96 * k, to: 50, sweep: .08, peak: .7 * k, attack: .003, decay: .15, drive: 1.5})
    }
    for (const [at, f] of [[.78, 2640], [1, 2490], [1.17, 2710]]) p.ring(at, [f, f * 1.64], .16, .12)
  }},
  jetReady: {seconds: .62, draw(p) {
    p.tone(0, {f: 600, to: 3200, sweep: .35, peak: .45, attack: .05, hold: .3, decay: .22})
    p.tone(0, {f: 903, to: 4790, sweep: .35, peak: .18, attack: .06, hold: .28, decay: .2})
    p.noise(0, {f: 700, to: 2800, sweep: .35, q: 1, peak: .55, attack: .14, hold: .2, decay: .2})
  }},
  jetLight: {seconds: 1, squash: 1.4, draw(p) {
    p.noise(0, {f: 4200, to: 620, sweep: .2, q: .5, peak: .7, attack: .002, decay: .32})
    p.noise(0, {f: 320, to: 1100, sweep: .3, pass: 'low', q: .8, peak: .8, attack: .02, hold: .2, decay: .6})
  }},
  jetLoop: {seconds: 1.5, loop: true, draw(p) {
    p.bed({f: 240, q: .5, peak: 1})
    p.bed({f: 640, q: .7, peak: .7, shape: t => 1 + .18 * Math.sin(tau * 4 * t)})
    p.bed({f: 2900, q: .8, peak: .2})
    p.hum(90, .16, {wave: 'saw'})
    p.hum(3200, .025, {fm: [6, .003]})
  }},
  jetDown: {seconds: 1.9, draw(p) {
    p.tone(0, {f: 3200, to: 420, sweep: 1, peak: .4, attack: .01, hold: .1, decay: 1})
    p.noise(0, {f: 900, to: 180, sweep: .8, q: .7, peak: .8, attack: .01, decay: .85})
    for (const [at, f] of [[.78, 3100], [.98, 2900], [1.24, 3180], [1.58, 2960]]) p.ring(at, [f, f * 1.58], .2, .07)
  }},

  // ---- The New Year rocket ----------------------------------------------------
  match: {seconds: .6, draw(p) {
    p.noise(0, {f: 4600, q: 1, peak: .9, attack: .05, decay: .07, am: [88, .8]})
    p.noise(.11, {f: 1500, to: 900, pass: 'low', q: .7, peak: .9, attack: .03, hold: .06, decay: .3})
    p.noise(.11, {f: 6000, q: .8, peak: .35, attack: .004, decay: .2})
  }},
  rocketRise: {seconds: 1.4, draw(p) {
    // The last 20 ms close: what follows is silence, then the fall.
    p.tone(0, {f: 1100, to: 3400, sweep: 1.36, peak: .62, attack: .03, hold: 1.3, decay: .03, fm: [17, .012]})
    p.tone(0, {f: 2204, to: 6810, sweep: 1.36, peak: .16, attack: .05, hold: 1.28, decay: .03, fm: [17, .012]})
    p.noise(0, {f: 2300, to: 5200, sweep: 1.36, q: 1.2, peak: .5, attack: .01, hold: .5, decay: .75, am: [33, .6]})
  }},
  rocketFall: {seconds: 1.5, draw(p) {
    p.tone(0, {f: 2600, to: 700, sweep: 1.47, peak: .6, attack: .05, hold: 1.4, decay: .03, fm: [9, .006]})
    p.tone(0, {f: 5210, to: 1403, sweep: 1.47, peak: .12, attack: .05, hold: 1.4, decay: .03, fm: [9, .006]})
    p.noise(0, {f: 2600, to: 700, sweep: 1.47, q: 5, peak: .5, attack: .4, hold: 1.04, decay: .03})
  }},
  // Forty crackles over .9 s, in gold rain.
  crackles: {seconds: 1.25, squash: 2, draw(p) {
    for (let i = 0; i < 40; i++) {
      const at = .08 + .9 * (i + p.random()) / 40, level = p.between(.35, 1) * (1 - .35 * i / 40)
      p.noise(at, {f: p.between(2200, 7200), q: 1.1, peak: level, attack: .0004, decay: p.between(.008, .02)})
      p.tone(at, {f: p.between(240, 420), to: 120, sweep: .012, peak: .4 * level, attack: .0005, decay: .022})
    }
    p.noise(.05, {f: 6200, q: .7, peak: .14, attack: .1, hold: .4, decay: .6})
  }},

  // ---- Home specials ----------------------------------------------------------
  twine: {seconds: .55, draw(p) {
    // Stick and slip: the twine tightens, so the slips come faster and higher.
    let at = 0, gap = .03
    while (at < .42) {
      p.tone(at, {f: 300 + 620 * at, to: 190 + 380 * at, sweep: .012, wave: 'saw', peak: .7, attack: .001, decay: .03})
      p.noise(at, {f: 1500 + 1600 * at, q: 2.2, peak: .6, attack: .0008, decay: .02})
      at += gap * p.between(.85, 1.2)
      gap *= .955
    }
  }},
  grunt: {seconds: .55, squash: 1.4, draw(p) {
    p.noise(0, {f: 1400, to: 500, sweep: .2, q: .6, peak: .9, attack: .012, decay: .3})
    p.grains(.02, {count: 14, span: .3, lo: 2200, hi: 5400, peak: .5, decay: .03})
  }},
  gruntLow: {seconds: .42, draw(p) {
    p.tone(0, {f: 96, to: 70, sweep: .08, peak: 1, attack: .006, hold: .04, decay: .3, drive: 1.4})
  }},
  // Eight bumps a second, no two the same.
  rollLoop: {seconds: 1, loop: true, squash: 1.5, draw(p) {
    const weight = [1, .6, .82, .5, .94, .66, .78, .46]
    weight.forEach((w, i) => {
      const at = i / 8 + p.between(0, .012)
      p.tone(at, {f: 104, to: 58, sweep: .05, peak: w, attack: .004, decay: .13})
      p.noise(at, {f: 520, q: .7, peak: .8 * w, attack: .006, decay: .1})
      p.noise(at + .02, {f: 2700, q: .7, peak: .35 * w, attack: .012, decay: .09})
    })
    p.bed({f: 1800, q: .6, peak: .1})
  }},
  straw: {seconds: 1.4, draw(p) {
    p.noise(0, {f: 620, to: 260, pass: 'low', q: .7, peak: 1, attack: .008, decay: .34})
    p.noise(.01, {f: 3300, to: 2100, q: .6, peak: .32, attack: .05, hold: .1, decay: .9})
    p.grains(.03, {count: 46, span: 1.15, lo: 2200, hi: 6400, peak: .34, decay: .028, q: 2, early: 1.3})
  }},
  gull: {seconds: 1, draw(p) {
    for (const [at, k] of [[0, 1], [.36, .88]]) {
      p.tone(at, {f: 980 * k, to: 1480 * k, sweep: .08, wave: 'tri', peak: .5, attack: .03, hold: .05, decay: .03})
      p.tone(at + .1, {f: 1480 * k, to: 860 * k, sweep: .22, wave: 'tri', peak: .6, attack: .012, hold: .12, decay: .14, fm: [28, .02]})
      p.tone(at + .1, {f: 2960 * k, to: 1720 * k, sweep: .22, peak: .22, attack: .012, hold: .1, decay: .12, fm: [28, .02]})
    }
  }},
  heave: {seconds: 1, draw(p) {
    p.noise(0, {f: 120, to: 900, sweep: .5, q: .7, peak: 1, attack: .46, hold: .04, decay: .42})
    p.noise(.2, {f: 2400, q: .6, peak: .3, attack: .3, decay: .45})
    p.tone(0, {f: 58, to: 92, sweep: .5, peak: .5, attack: .4, decay: .4})
  }},
  // Surf with bubbles in it. A bubble of radius r metres rings at 3.26 / r Hz.
  surfLoop: {seconds: 2, loop: true, draw(p) {
    p.bed({f: 420, q: .5, peak: 1, shape: t => .8 + .2 * Math.sin(tau * t)})
    p.bed({f: 3600, q: .5, peak: .34, shape: t => .75 + .25 * Math.sin(tau * 1.5 * t + 1)})
    for (let i = 0; i < 60; i++) {
      const hz = 3.26 / p.between(.0016, .0082)
      p.tone(p.random() * 2, {f: hz, to: hz * 1.22, sweep: .03, peak: .2 * p.between(.3, 1), attack: .002, decay: 14 / hz + .012})
    }
  }},
  foam: {seconds: 2, draw(p) {
    p.noise(0, {f: 900, to: 210, sweep: .4, q: .6, peak: 1, attack: .02, decay: .6})
    p.tone(0, {f: 88, to: 52, sweep: .2, peak: .5, attack: .01, decay: .4})
    p.noise(.06, {f: 5200, to: 3200, sweep: 1.6, q: .6, peak: .42, attack: .12, hold: .1, decay: 1.6})
    for (let i = 0; i < 34; i++) {
      const hz = 3.26 / p.between(.0013, .0052)
      p.tone(.15 + p.random() ** 1.4 * 1.5, {f: hz, to: hz * 1.2, sweep: .02, peak: .11, attack: .001, decay: .03})
    }
  }},

  // ---- Warnings ---------------------------------------------------------------
  bell: {seconds: .5, squash: 1.5, draw(p) {
    p.ring(0, [987.77, 2021, 2766, 5400], .62, .4, 0)
    p.tone(0, {f: 491.9, peak: .42, attack: .003, decay: .3})
    p.noise(0, {f: 2500, q: 1.4, peak: .4, attack: .0006, decay: .02})
  }},
  past: {seconds: .55, draw(p) {
    p.noise(0, {f: 3000, to: 620, sweep: .34, q: 1.1, peak: 1, attack: .13, decay: .34})
    p.tone(0, {f: 420, to: 250, sweep: .3, wave: 'saw', peak: .18, attack: .12, decay: .28})
  }},

  // ---- The cog, the reel and the pockets ----------------------------------------
  smash: {seconds: .6, squash: 1.4, draw(p) {
    p.ring(0, [987.77, 1975.5, 3110], .5, .26, 0)
    p.ring(.06, [1318.5, 2637, 4100], .6, .42, 0)
    p.noise(0, {f: 3600, q: .9, peak: .5, attack: .0005, decay: .03})
    p.grains(.01, {count: 9, span: .22, lo: 3800, hi: 8200, peak: .28, decay: .025})
    p.tone(0, {f: 230, to: 130, sweep: .04, peak: .45, attack: .001, decay: .08})
  }},
  // The whole spin: a tooth for every icon that crosses the window, each a
  // step higher, over a soft riser. A slam fades what is left of it.
  reel: {seconds: revealTime, draw(p) {
    p.tone(.05, {f: 196, to: 587, sweep: .9, peak: .09, attack: .25, hold: .4, decay: .5})
    reelTicks().slice(0, -1).forEach((at, i, all) => {
      const late = i >= all.length - 3
      p.noise(at, {f: (late ? 1700 : 2060) + i * 90, q: 1.5, peak: late ? 1 : .8, attack: .0006, decay: .034})
      p.tone(at, {f: 370 + 38 * i, peak: .34, attack: .002, decay: .07})
    })
  }},
  stamp: {seconds: .65, squash: 1.4, draw(p) {
    p.tone(0, {f: 150, to: 44, sweep: .24, peak: 1, attack: .002, decay: .42, drive: 1.3})
    p.noise(0, {f: 2500, q: .7, peak: .6, attack: .0008, decay: .07})
    p.ring(0, [1400, 2650, 3900], .25, .06)
    for (const [at, k] of [[.15, 1], [.205, .76]]) {
      p.noise(at, {f: 2400 * k, q: 1.6, peak: .55, attack: .0006, decay: .022})
      p.ring(at, [760 * k, 1900 * k], .35, .06)
    }
  }},
  // C5. The other pockets and the chord play it faster.
  note: {seconds: .85, draw(p) {
    p.tone(0, {f: 523.25, wave: 'tri', peak: .75, attack: .004, decay: .8})
    p.tone(0, {f: 1046.5, peak: .28, attack: .003, decay: .5})
    p.tone(0, {f: 2093, peak: .1, attack: .002, decay: .24})
  }},
  chord: {seconds: .95, draw(p) {
    for (const [f, peak] of [[523.25, .5], [659.25, .46], [783.99, .46], [1046.5, .4]]) {
      p.tone(0, {f, wave: 'tri', peak, attack: .004, decay: .88})
      p.tone(0, {f: f * 2, peak: peak * .3, attack: .003, decay: .5})
    }
  }},
  sparkle: {seconds: .8, draw(p) {
    p.ring(0, [1568, 3136], .5, .55, 0)
    p.ring(.06, [2093, 4186], .45, .5, 0)
    p.noise(0, {f: 7000, q: .7, peak: .2, attack: .02, decay: .6})
  }},
  tok: {seconds: .3, squash: 1.6, draw(p) {
    for (const [at, k] of [[0, 1], [.11, .86]]) {
      p.ring(at, [410 * k, 1030 * k, 1710 * k], .8 * k, .06)
      p.noise(at, {f: 900, q: .9, peak: .5 * k, attack: .0006, decay: .02})
    }
  }},

  // ---- Heat -------------------------------------------------------------------
  // Flames on the front pocket: 392 Hz with a 12 Hz tremble.
  purr: {seconds: 1, loop: true, draw(p) {
    p.hum(392, .5, {partials: [1, .3, .16, .06], am: [12, .7]})
    p.bed({f: 620, q: .7, peak: .5, shape: chop(12, .7)})
  }},
  heat1: {seconds: .3, draw(p) {
    p.tone(0, {f: 900, to: 3200, sweep: .18, peak: .8, attack: .004, hold: .13, decay: .08})
    p.noise(0, {f: 1500, to: 5200, sweep: .18, q: 2, peak: .4, attack: .02, hold: .1, decay: .08})
  }},
  heat2: {seconds: .6, draw(p) {
    p.ring(0, [1318.5, 2644, 4210], .7, .36, 0)
    p.ring(.08, [1975.5, 3960, 6000], .7, .46, 0)
  }},
  heat3: {seconds: .75, draw(p) {
    ;[659.25, 830.61, 987.77, 1318.5].forEach((f, i) => {
      p.ring(i * .04, [f, f * 2.003, f * 3.01], .6, .4, 0)
      p.tone(i * .04, {f, wave: 'saw', peak: .12, attack: .004, decay: .2})
    })
  }},
  embers: {seconds: .9, draw(p) {p.noise(0, {f: 2400, to: 700, sweep: .6, q: .6, peak: 1, attack: .03, decay: .8, am: [24, .6]})}},
  airDive: {seconds: .32, draw(p) {
    p.tone(0, {f: 2400, to: 900, sweep: .25, peak: .8, attack: .01, hold: .2, decay: .06})
    p.noise(0, {f: 2400, to: 900, sweep: .25, q: 4, peak: .5, attack: .02, hold: .16, decay: .08})
  }},

  // ---- Draft, twins, tail, glove ------------------------------------------------
  // The hollow of another car's wake, at 180 Hz. The fill plays it up to 420.
  hollow: {seconds: 1, loop: true, draw(p) {
    p.bed({f: 180, q: 9, peak: 1})
    p.bed({f: 362, q: 11, peak: .6})
    p.bed({f: 900, q: .7, peak: .1})
  }},
  cork: {seconds: .65, squash: 1.6, draw(p) {
    p.tone(0, {f: 330, to: 980, sweep: .028, peak: 1, attack: .001, decay: .06})
    p.noise(.02, {f: 700, to: 3600, sweep: .22, q: .8, peak: .6, attack: .05, hold: .05, decay: .4})
  }},
  clink: {seconds: .4, squash: 1.4, draw(p) {
    p.ring(0, [783.99, 2160, 4230], .7, .26, 0)
    p.noise(0, {f: 4400, q: 1.4, peak: .35, attack: .0005, decay: .014})
  }},
  sting: {seconds: 1, draw(p) {
    ;[523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      p.ring(i * .055, [f, f * 2.002, f * 3.01], .5, .5, 0)
      p.tone(i * .055, {f, wave: 'tri', peak: .3, attack: .003, decay: .4})
    })
  }},
  ratchet: {seconds: .3, squash: 1.5, draw(p) {
    for (let i = 0; i < 5; i++) {
      p.noise(i * .045, {f: 2100 + 180 * i, q: 1.5, peak: .8, attack: .0005, decay: .016})
      p.ring(i * .045, [1240 + 90 * i, 2900 + 140 * i], .45, .035)
    }
    p.tone(.18, {f: 170, to: 95, sweep: .04, peak: .6, attack: .001, decay: .09})
  }},
  chain: {seconds: 1.2, loop: true, draw(p) {
    for (let i = 0; i < 26; i++) {
      const f = p.between(1700, 3900), w = p.between(.3, 1)
      p.ring(p.random() * 1.2, [f, f * 1.83], .35 * w, p.between(.02, .06))
      p.noise(p.random() * 1.2, {f: p.between(2400, 6200), q: 2.5, peak: .4 * w, attack: .0006, decay: .018})
    }
    p.bed({f: 2600, q: .8, peak: .03})
  }},
  snap: {seconds: .65, squash: 2, draw(p) {
    p.tone(0, {f: 420, to: 150, sweep: .05, peak: .9, attack: .001, decay: .13})
    p.noise(0, {f: 1900, to: 700, sweep: .06, q: .6, peak: .9, attack: .0005, decay: .1})
    for (const [at, f] of [[.05, 2300], [.085, 3100], [.14, 2700], [.23, 3500], [.34, 2900]]) p.ring(at, [f, f * 1.8], .42, .06)
  }},
  // Leather: a 120 Hz body under a 2 kHz slap.
  smack: {seconds: .16, squash: 2.6, draw(p) {
    p.tone(0, {f: 150, to: 112, sweep: .03, peak: 1, attack: .001, decay: .09, drive: 1.4})
    p.noise(0, {f: 2000, q: .8, peak: .95, attack: .0005, decay: .04})
    p.noise(.004, {f: 620, q: 1, peak: .5, attack: .002, decay: .06})
  }},
  // The caught motor gives in: down a fifth, then it purrs.
  tame: {seconds: .75, draw(p) {
    p.tone(0, {f: 270, to: 180, sweep: .2, wave: 'saw', peak: .4, attack: .004, hold: .34, decay: .24, am: [24, .6]})
    p.noise(0, {f: 1350, to: 800, sweep: .2, q: .9, peak: .75, attack: .004, hold: .3, decay: .26, am: [26, .8]})
  }},
  clunk: {seconds: .25, squash: 1.9, draw(p) {
    p.tone(0, {f: 190, to: 92, sweep: .05, peak: 1, attack: .001, decay: .13})
    p.ring(0, [610, 1480, 2300], .45, .08)
    p.noise(0, {f: 1800, q: 1, peak: .6, attack: .0006, decay: .022})
  }},
  droop: {seconds: .3, draw(p) {
    p.tone(0, {f: 900, to: 330, sweep: .2, peak: .85, attack: .012, hold: .15, decay: .07, fm: [13, .03]})
    p.noise(0, {f: 1600, q: 1.2, peak: .16, attack: .01, hold: .12, decay: .06})
  }},
  notch: {seconds: .12, draw(p) {
    p.noise(0, {f: 2500, q: 1.6, peak: .6, attack: .0005, decay: .014})
    p.tone(0, {f: 440, wave: 'tri', peak: .8, attack: .001, decay: .1})
    p.tone(0, {f: 1320, peak: .25, attack: .001, decay: .05})
  }},
} as const satisfies Record<string, Recipe>

// A hollow pipe and a click on it.
function tonk(p: Pen, k: number) {
  p.tone(0, {f: 236 * k, to: 205 * k, sweep: .03, peak: .9, attack: .001, decay: .1})
  p.tone(0, {f: 425 * k, wave: 'tri', peak: .35, attack: .001, decay: .06})
  p.ring(0, [1900 * k, 3130 * k], .4, .03)
  p.noise(0, {f: 1900, q: 1, peak: .6, attack: .0005, decay: .018 * p.between(.8, 1.2)})
}

export type ClipName = keyof typeof recipes
export const clipNames = Object.keys(recipes) as ClipName[]
export const clipSeconds = (name: ClipName) => recipes[name].seconds
export const loops = (name: ClipName) => (recipes[name] as Recipe).loop === true
export const bankSeconds = clipNames.reduce((sum, name) => sum + recipes[name].seconds, 0)

// LUFS of each strip with its highest sample at full scale: the loudest 400 ms,
// or the whole turn of a loop. test/item-sounds.test.ts measures them again.
export const clipLoudness: Readonly<Record<ClipName, number>> = {
  latch: -22.3, punch: -12.9, shrapnel: -13.5, landed: -14.5, refused: -15.3,
  bazookaReady: -18.9, bazookaCrack: -14.4, backblast: -16.5, rocketLoop: -12.1, homingReady: -16.8,
  homingPop: -18.5, ignite: -13.7, peep: -20.6, spinUp: -12, tonk1: -19.3,
  tonk2: -19.3, tonk3: -19.8, whirr: -10.7, pok: -19.6, spinDown: -12,
  mineReady: -19.3, boink: -14.3, boinkLow: -16.6, armed: -19, minePulse: -17.7,
  trigger: -21, inhale: -13.8, shockLow: -8.6, shockRingA: -9.6, shockRingB: -9.5,
  rattle: -12.9, shieldReady: -14, dome: -17.2, shieldHum: -8.2, guardBreak: -12.3,
  anvil: -13.5, domeDown: -14.6, turboReady: -7.4, dump: -14.2, kick: -12.8,
  turboLoop: -11, sigh: -14.2, fuse: -11.5, roar: -12.7, roarLow: -6.5,
  rideLoop: -10.9, coughs: -15.6, jetReady: -7.9, jetLight: -12.2, jetLoop: -11.7,
  jetDown: -8.6, match: -15.2, rocketRise: -4.9, rocketFall: -3.4, crackles: -12.7,
  twine: -14, grunt: -13.3, gruntLow: -12.4, rollLoop: -14.4, straw: -10.4,
  gull: -6, heave: -11.8, surfLoop: -12.2, foam: -12.9, bell: -15.7,
  past: -14.6, smash: -12.6, reel: -17.2, stamp: -13.9, note: -12.7,
  chord: -17, sparkle: -12.2, tok: -20.4, purr: -9.8, heat1: -8.2,
  heat2: -13.4, heat3: -14, embers: -16.3, airDive: -5.8, hollow: -12.3,
  cork: -14.6, clink: -16.6, sting: -12, ratchet: -17.6, chain: -16.9,
  snap: -12.8, smack: -17.8, tame: -12.5, clunk: -18, droop: -8.3,
  notch: -20.6,
}

// One strip with its highest sample at full scale. Levels live in item-sounds.ts.
export function drawClip(name: ClipName): Float32Array<ArrayBuffer> {
  const recipe: Recipe = recipes[name]
  const pen = new Pen(recipe.seconds, 1 + clipNames.indexOf(name) * 7919, recipe.loop)
  recipe.draw(pen)
  const {data} = pen
  let peak = 0
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]))
  const drive = recipe.squash
  for (let i = 0; i < data.length; i++) {
    const x = data[i] / (peak || 1)
    data[i] = drive ? Math.tanh(drive * x) / Math.tanh(drive) : x
  }
  return data
}

// Four milliseconds of a menu frame at most.
const slice = 4
const pause = (next: () => void) => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(next, {timeout: 120})
  else setTimeout(next, 0)
}

// The strips as audio buffers, one set per audio context. warm() fills it a
// little at a time while the menu is open; finish() draws what is left, at
// once, behind the loading screen. Nothing is drawn during a race.
export class ItemBank {
  private readonly made = new Map<ClipName, AudioBuffer>()
  private busy = false
  constructor(private readonly ctx: BaseAudioContext) {}

  get ready() { return this.made.size === clipNames.length }
  get(name: ClipName) { return this.made.get(name) }

  private next() {
    const name = clipNames[this.made.size]
    if (!name) return false
    const data = drawClip(name), buffer = this.ctx.createBuffer(1, data.length, bankRate)
    buffer.copyToChannel(data, 0)
    this.made.set(name, buffer)
    return true
  }

  warm() {
    if (this.busy || this.ready) return
    this.busy = true
    const step = () => {
      const end = performance.now() + slice
      while (performance.now() < end) if (!this.next()) return
      pause(step)
    }
    pause(step)
  }

  finish() { while (this.next()); }
}
