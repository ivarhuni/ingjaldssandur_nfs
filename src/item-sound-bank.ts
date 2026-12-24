// Every sound of the item game, drawn as samples. A recipe is drawn twice with
// two seeds, one for each ear: every noise, splinter and rattle then stands in
// its own place while the tones stay in the middle. The generator is seeded, so
// a build, a test and the sound lab all get the same sound. Each strip is
// rendered once and then costs one buffer source to play. Pure: no Web Audio until ItemBank makes the buffers.
//
// Weight comes from five parts: mechanism, silence, crack, body, tail. The
// crack and the body are separate strips. A hotter shot plays its crack
// higher and its body only louder: the thump's pitch never goes up.

import { whenIdle } from './idle-work'
import { reelTicks, revealTime } from './item-reveal'
import { advance, drain, type Steps } from './steps'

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
interface Bed {f: number; q?: number; pass?: 'low' | 'band' | 'high'; peak: number; shape?: (seconds: number) => number}
interface Hum {wave?: Wave; partials?: readonly number[]; am?: readonly [hz: number, depth: number]; fm?: readonly [hz: number, share: number]}
interface Grains {count: number; span: number; lo: number; hi: number; peak: number; decay: number; q?: number; early?: number}

const tau = 2 * Math.PI

// A sawtooth with its step rounded off over two samples, so it does not alias.
function saw(phase: number, step: number) {
  const x = 2 * phase - 1
  if (phase < step) { const u = phase / step; return x - (u + u - u * u - 1) }
  if (phase > 1 - step) { const u = (phase - 1) / step; return x - (u * u + u + u + 1) }
  return x
}

// The seeded generator: its state goes up by one stride for every number, so a
// noise that is drawn later can still take the numbers that were its own.
const stride = 0x6D2B79F5
function roll(state: number) {
  let t = Math.imul(state ^ state >>> 15, 1 | state)
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
  return ((t ^ t >>> 14) >>> 0) / 4294967296
}

// As many samples as go down between two looks at the clock.
const block = 4096

// A recipe only says what it wants: the strokes wait, and go down in their order
// when somebody runs ink() or reads the data. So the menu can draw a long strip
// in slices, and what it draws is the same to the last bit.
export class Pen {
  private readonly sheet: Float32Array<ArrayBuffer>
  private readonly strokes: Steps<void>[] = []
  private state: number

  // round: the strip is a ring, so whatever runs past the end comes in again
  // at the start and the loop has no seam.
  constructor(readonly seconds: number, seed: number, private readonly round = false, readonly rate = bankRate) {
    this.sheet = new Float32Array(Math.round(seconds * rate))
    this.state = seed | 0
  }

  /** Puts the waiting strokes down, a block at a time. */
  *ink(): Steps<void> {
    for (; this.strokes.length; this.strokes.shift()) yield* this.strokes[0]
  }
  get data() { drain(this.ink()); return this.sheet }

  random() { return roll(this.state = this.state + stride | 0) }
  between(low: number, high: number) { return low + (high - low) * this.random() }
  // Sets the next so many numbers aside; roll goes on from the state it returns.
  private aside(count: number) {
    const {state} = this
    this.state = state + Math.imul(count, stride) | 0
    return state
  }

  // How many samples a stroke puts down: a strip that is no ring ends it early.
  private span(at: number, o: {attack?: number; hold?: number; decay: number}) {
    const {rate} = this, start = Math.round(at * rate), attack = Math.max(1, (o.attack ?? .002) * rate)
    const held = attack + (o.hold ?? 0) * rate, end = Math.ceil(held + o.decay * 1.15 * rate)
    return {start, attack, held, end, count: this.round ? end : Math.max(0, Math.min(end, this.sheet.length - start))}
  }

  // Writes the samples of make(i) under one envelope.
  private lay(at: number, o: {peak: number; attack?: number; hold?: number; decay: number}, make: (i: number) => number) {
    this.strokes.push(this.stroke(at, o, make))
  }
  private *stroke(at: number, o: {peak: number; attack?: number; hold?: number; decay: number}, make: (i: number) => number): Steps<void> {
    const {sheet, rate} = this, n = sheet.length, {start, attack, held, end, count} = this.span(at, o)
    const fall = Math.exp(-6.9 / (o.decay * rate))
    let level = o.peak
    for (let i = 0; i < count;) {
      for (const stop = Math.min(count, i + block); i < stop; i++) {
        if (i > held) level *= fall
        // The last twentieth goes to zero, so no strip ends on a step.
        const tail = i > end * .95 ? (end - i) / (end * .05) : 1
        sheet[(start + i) % n] += make(i) * (i < attack ? o.peak * i / attack : level) * tail
      }
      yield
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
    let a = 0, b = 0, g = 0, c = 0, state = this.aside(this.span(at, o).count)
    this.lay(at, o, i => {
      if (!(i & 15) && (bend || !i)) {
        g = Math.tan(Math.PI * Math.min(.45, o.f * Math.exp(bend * Math.min(i, sweep)) / rate))
        c = 1 / (1 + g * (g + k))
      }
      const x = roll(state = state + stride | 0) * 2 - 1, high = x - b, v = c * (a + g * high), low = b + g * v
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
  bed(o: Bed) { this.strokes.push(this.spread(o, this.aside(this.sheet.length))) }
  private *spread(o: Bed, state: number): Steps<void> {
    const {sheet, rate} = this, n = sheet.length, raw = new Float32Array(n)
    for (let i = 0; i < n; i++) raw[i] = roll(state = state + stride | 0) * 2 - 1
    yield
    const k = 1 / (o.q ?? .8), g = Math.tan(Math.PI * Math.min(.45, o.f / rate)), c = 1 / (1 + g * (g + k)), pass = o.pass ?? 'band'
    let a = 0, b = 0
    for (let i = 0; i < 2 * n; i++) {
      if (!(i % block)) yield
      const x = raw[i % n], v = c * (a + g * (x - b)), low = b + g * v
      a = 2 * v - a
      b = 2 * low - b
      if (i >= n) sheet[i - n] += (pass === 'band' ? k * v : pass === 'low' ? low : x - k * v - low) * o.peak * (o.shape?.((i - n) / rate) ?? 1)
    }
  }

  // A steady tone for a loop: pitch and wobble round to whole turns.
  hum(f: number, peak: number, o: Hum = {}) { this.strokes.push(this.drone(f, peak, o)) }
  private *drone(f: number, peak: number, o: Hum): Steps<void> {
    const {sheet, rate, seconds} = this, turns = Math.round(f * seconds) / seconds
    const am = o.am ? Math.round(o.am[0] * seconds) / seconds : 0, fm = o.fm ? Math.round(o.fm[0] * seconds) / seconds : 0
    const partials = o.partials ?? [1], step = turns / rate
    for (let i = 0; i < sheet.length; i++) {
      if (!(i % block)) yield
      const t = i / rate
      let x = 0
      if (o.wave === 'saw') x = saw(turns * t % 1, step)
      else {
        const at = tau * turns * t + (fm ? o.fm![1] * f / fm * Math.sin(tau * fm * t) : 0)
        for (let h = 0; h < partials.length; h++) x += partials[h] * Math.sin(at * (h + 1))
      }
      sheet[i] += x * peak * (am ? 1 - o.am![1] * (.5 + .5 * Math.sin(tau * am * t)) : 1)
    }
  }
}

// squash rounds the peaks off, so a short blow is thick rather than tall.
// wide: how far apart the two ears are, 0 to 1.
interface Recipe {seconds: number; loop?: true; squash?: number; wide?: number; draw(p: Pen): void}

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
  // What a launch leaves behind in the open: a roll that runs off over the
  // slopes, lower and lower. Every big weapon shares it.
  rollAway: {seconds: 2.6, wide: 1, draw(p) {
    let at = .02, size = 1
    for (let i = 0; i < 7; i++) {
      p.noise(at, {f: 620 * Math.exp(-.55 * i), to: 90, pass: 'low', q: .7, peak: size, attack: .02 + .02 * i, decay: .5 + .13 * i})
      p.noise(at + p.between(0, .03), {f: 150 - 11 * i, to: 60, q: 1.1, peak: size * 1.1, attack: .03 + .02 * i, decay: .6 + .1 * i})
      at += p.between(.12, .3) * (1 + .12 * i)
      size *= p.between(.66, .86)
    }
  }},
  // The confirmation that my shot landed, however far off.
  landed: {seconds: .55, draw(p) {
    // Two soft struck notes, a fourth apart: the one sound of something good.
    p.ring(0, [587.33, 1178], .6, .2, 0)
    p.ring(.09, [784, 1572], .6, .28, 0)
  }},
  refused: {seconds: .5, draw(p) {
    p.ring(0, [587.33, 1178], .6, .18, 0)
    p.ring(.09, [440, 884], .6, .24, 0)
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
  // The empty tube goes on ringing after the rocket has left it: a great hollow
  // pipe that only this weapon has.
  tube: {seconds: 1.1, squash: 1.4, wide: .5, draw(p) {
    for (const [f, peak, ring] of [[142, 1, .85], [286, .55, .6], [431, .42, .45], [719, .2, .3]]) p.tone(0, {f: f * 1.06, to: f, sweep: .04, peak, attack: .002, decay: ring, wave: 'tri'})
    p.noise(0, {f: 290, q: 5, peak: 1.2, attack: .004, hold: .05, decay: .5})
    p.ring(.01, [1610, 2740], .25, .16)
  }},
  backblast: {seconds: .75, draw(p) {
    p.noise(0, {f: 1000, to: 260, pass: 'low', q: .7, peak: 1, attack: .022, hold: .04, decay: .55})
  }},
  rocketLoop: {seconds: 1, loop: true, draw(p) {
    p.bed({f: 900, q: .8, peak: 1, shape: chop(31, .8)})
    p.bed({f: 3400, q: .7, peak: .34, shape: chop(31, .55)})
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
  // Under every ball: the barrel kicks back against the car.
  recoil: {seconds: .2, squash: 1.6, wide: .3, draw(p) {
    p.tone(0, {f: 158, to: 62, sweep: .05, peak: 1, attack: .001, decay: .15, drive: 1.5})
    p.noise(0, {f: 420, to: 190, pass: 'low', q: .8, peak: .5, attack: .001, decay: .07})
  }},
  whirr: {seconds: .5, loop: true, draw(p) {
    p.hum(110, .3, {am: [36, .35]})
    p.bed({f: 1900, q: 1.1, peak: .8, shape: chop(36, .75)})
  }},
  pok: {seconds: .16, squash: 1.7, draw(p) {
    // Ten of these a second: a dull knock. With a note in it they were an alarm.
    p.tone(0, {f: 190, to: 110, sweep: .04, peak: .9, attack: .0015, decay: .06})
    p.noise(0, {f: 700, q: .7, peak: .6, attack: .001, decay: .035})
  }},
  spinDown: {seconds: .6, draw(p) {
    p.tone(0, {f: 220, to: 40, sweep: .4, wave: 'saw', peak: .5, attack: .01, hold: .2, decay: .3})
    p.noise(0, {f: 2000, to: 500, sweep: .4, q: 1.1, peak: .7, attack: .01, hold: .1, decay: .4, am: [24, .8]})
    p.ring(.42, [1500, 2600], .3, .05)
  }},

  // ---- Mine -----------------------------------------------------------------
  mineReady: {seconds: .5, draw(p) {
    p.tone(0, {f: 330, peak: .6, attack: .003, decay: .24})
    p.ring(.02, [440, 905], .5, .1)
    p.noise(.02, {f: 1600, q: .9, peak: .5, attack: .001, decay: .03})
  }},
  boink: {seconds: .5, draw(p) {
    p.tone(0, {f: 208, to: 236, sweep: .15, peak: 1, attack: .002, hold: .03, decay: .3, fm: [23, .035]})
    p.tone(0, {f: 560, wave: 'tri', peak: .2, attack: .002, decay: .1})
    p.ring(0, [760, 1340], .3, .05)
  }},
  boinkLow: {seconds: .2, squash: 1.4, draw(p) {p.tone(0, {f: 130, to: 62, sweep: .08, peak: 1, attack: .002, decay: .16, drive: 1.3})}},
  armed: {seconds: .2, squash: 1.3, draw(p) {
    for (const at of [0, .095]) {
      p.ring(at, [700, 1210], .6, .03)
      p.tone(at, {f: 440, wave: 'tri', peak: .4, attack: .002, decay: .045})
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
    p.ring(0, [587.33, 1178], .6, .2, 0)
    p.ring(.11, [784, 1572], .6, .3, 0)
  }},
  dome: {seconds: .6, draw(p) {
    p.noise(0, {f: 420, to: 3600, sweep: .2, q: 1.2, peak: .75, attack: .17, decay: .06})
    p.ring(.2, [784, 1580], .4, .2)
    p.tone(.2, {f: 165, to: 110, sweep: .05, peak: .7, attack: .002, decay: .22})
  }},
  // The dome has mass: the air leans on the car as it closes.
  domeLow: {seconds: 1.1, wide: .8, draw(p) {
    p.tone(0, {f: 46, to: 88, sweep: .2, peak: .9, attack: .18, hold: .05, decay: .62})
    p.tone(.2, {f: 118, to: 52, sweep: .12, peak: .9, attack: .002, decay: .5})
    p.noise(0, {f: 160, to: 760, sweep: .22, q: .7, peak: .5, attack: .19, decay: .5})
  }},
  // Low and soft: what leans on the car, and no note over it.
  shieldHum: {seconds: 1, loop: true, draw(p) {
    p.hum(110, .5)
    p.hum(165, .36)
    p.bed({f: 700, q: .6, peak: .16})
  }},
  guardBreak: {seconds: .7, squash: 1.5, draw(p) {
    p.ring(0, [1250, 2610, 4010], .55, .3)
    p.ring(.04, [844, 1760], .5, .34)
    p.ring(.085, [616, 1300], .5, .42)
    p.noise(0, {f: 3100, q: .9, peak: .6, attack: .001, decay: .16})
    p.grains(.04, {count: 9, span: .4, lo: 3200, hi: 7000, peak: .25, decay: .03})
  }},
  // The perfect block: struck iron, and it rings.
  anvil: {seconds: .7, draw(p) {
    p.noise(0, {f: 4200, q: .7, peak: .8, attack: .0004, decay: .02})
    p.tone(0, {f: 659.25, peak: .75, attack: .0008, decay: .42})
    p.tone(0, {f: 1318.5, peak: .4, attack: .0008, decay: .3})
    p.tone(0, {f: 3300, peak: .2, attack: .0008, decay: .12})
  }},
  domeDown: {seconds: .5, draw(p) {
    p.noise(0, {f: 2600, to: 500, sweep: .3, q: 1.1, peak: .5, attack: .012, decay: .34})
  }},

  // ---- Boosts ---------------------------------------------------------------
  // The blow-off valve shows its teeth: pssh-tu-tu-tu, and the flap falls shut.
  turboReady: {seconds: .55, squash: 1.4, draw(p) {
    for (let i = 0; i < 6; i++) p.noise(.052 * i, {f: 1900 - 200 * i, to: 1300 - 140 * i, sweep: .03, q: .9, peak: 1 - .12 * i, attack: .002, decay: .045})
    p.noise(0, {f: 2400, q: .7, peak: .3, attack: .004, decay: .3})
    p.ring(.34, [590, 1120], .5, .06)
    p.tone(.34, {f: 210, to: 120, sweep: .03, peak: .5, attack: .001, decay: .07})
  }},
  // The item's turbine is a great breath of air: the intake opens and roars. It has no note.
  turbine: {seconds: 1.5, squash: 1.5, wide: .9, draw(p) {
    p.noise(0, {f: 380, to: 1500, sweep: .7, q: .7, peak: 1, attack: .16, hold: .4, decay: .8, am: [33, .3]})
    p.noise(.05, {f: 130, to: 330, sweep: .6, q: .8, peak: 1.1, attack: .12, hold: .35, decay: .7})
    p.grains(.1, {count: 14, span: .9, lo: 2600, hi: 6400, peak: .22, decay: .03, early: 1})
  }},
  dump: {seconds: .4, squash: 1.6, draw(p) {
    p.noise(0, {f: 5200, to: 1300, sweep: .2, q: .8, peak: 1, attack: .002, hold: .03, decay: .26, am: [29, .75]})
  }},
  kick: {seconds: .5, draw(p) {
    p.tone(0, {f: 104, to: 46, sweep: .16, peak: 1, attack: .003, hold: .03, decay: .36, drive: 1.6})
    p.noise(0, {f: 420, to: 160, pass: 'low', peak: .4, attack: .003, decay: .16})
  }},
  turboLoop: {seconds: 1, loop: true, draw(p) {
    p.bed({f: 520, q: .7, peak: .9})
    p.bed({f: 2400, q: .8, peak: .55, shape: chop(11, .25)})
    p.hum(98, .2)
  }},
  sigh: {seconds: .75, draw(p) {
    p.noise(0, {f: 2700, to: 480, sweep: .5, q: .9, peak: .9, attack: .05, decay: .58})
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
    p.tone(0, {f: 110, to: 55, sweep: .14, peak: 1, attack: .003, hold: .22, decay: .62, drive: 1.1})
  }},
  rideLoop: {seconds: 1, loop: true, draw(p) {
    p.hum(55, .5, {partials: [1, .8, .55, .4]})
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
    p.noise(0, {f: 700, to: 2800, sweep: .35, q: 1, peak: .55, attack: .14, hold: .2, decay: .2})
  }},
  jetLight: {seconds: 1, squash: 1.4, draw(p) {
    p.noise(0, {f: 4200, to: 620, sweep: .2, q: .5, peak: .7, attack: .002, decay: .32})
    p.noise(0, {f: 320, to: 1100, sweep: .3, pass: 'low', q: .8, peak: .8, attack: .02, hold: .2, decay: .6})
  }},
  // Hot air that tears past on both sides, and no compressor over it.
  jetScream: {seconds: 1.3, wide: .6, draw(p) {
    p.noise(0, {f: 900, to: 2600, sweep: .8, q: .7, peak: .8, attack: .2, hold: .6, decay: .45})
  }},
  jetLoop: {seconds: 1.5, loop: true, draw(p) {
    p.bed({f: 240, q: .5, peak: 1})
    p.bed({f: 640, q: .7, peak: .7, shape: t => 1 + .18 * Math.sin(tau * 4 * t)})
    p.bed({f: 2900, q: .8, peak: .2})
    p.hum(90, .16)
  }},
  // The afterburner: a slam in the chest, and then flames that flutter.
  jetLow: {seconds: 1.5, squash: 1.7, wide: .6, draw(p) {
    p.tone(0, {f: 128, to: 41, sweep: .13, peak: 1, attack: .002, hold: .04, decay: .6, drive: 1.6})
    p.noise(0, {f: 210, to: 84, pass: 'low', q: .8, peak: .9, attack: .01, hold: .25, decay: 1, am: [19, .5]})
    for (let i = 0; i < 6; i++) p.noise(.09 + .11 * i + p.between(0, .03), {f: p.between(500, 1500), q: .8, peak: .5 - .05 * i, attack: .001, decay: .05})
  }},
  jetDown: {seconds: 1.9, draw(p) {
    p.noise(0, {f: 900, to: 180, sweep: .8, q: .7, peak: .8, attack: .01, decay: .85})
    for (const [at, f] of [[.78, 3100], [.98, 2900], [1.24, 3180], [1.58, 2960]]) p.ring(at, [f, f * 1.58], .2, .07)
  }},

  // ---- The New Year rocket ----------------------------------------------------
  match: {seconds: .6, draw(p) {
    p.noise(0, {f: 2400, q: .8, peak: .9, attack: .05, decay: .07, am: [88, .6]})
    p.noise(.11, {f: 1500, to: 900, pass: 'low', q: .7, peak: .9, attack: .03, hold: .06, decay: .3})
    p.noise(.11, {f: 2600, q: .7, peak: .3, attack: .004, decay: .2})
  }},
  // A cardboard mortar on the bonnet: foomp, and sparks fizz out of it.
  mortar: {seconds: 1.2, squash: 1.5, draw(p) {
    p.tone(0, {f: 210, to: 74, sweep: .07, peak: 1, attack: .003, decay: .24, drive: 1.3})
    p.noise(0, {f: 330, q: 2.6, peak: 1.4, attack: .006, hold: .03, decay: .2})
    p.noise(.07, {f: 6800, to: 4800, sweep: .9, q: .7, peak: .4, attack: .05, hold: .3, decay: .7, am: [71, .7]})
    p.grains(.08, {count: 40, span: .95, lo: 3600, hi: 9000, peak: .5, decay: .012, q: 2, early: 1})
  }},
  rocketRise: {seconds: 1.4, draw(p) {
    // The last 20 ms close: what follows is silence, then the fall.
    p.noise(0, {f: 1900, to: 2600, sweep: 1.36, q: .8, peak: .7, attack: .01, hold: .6, decay: .72, am: [33, .6]})
  }},
  rocketFall: {seconds: 1.5, draw(p) {
    p.noise(0, {f: 1500, to: 700, sweep: 1.47, q: .8, peak: .7, attack: .5, hold: .94, decay: .03})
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
  heave: {seconds: 1, draw(p) {
    p.noise(0, {f: 120, to: 900, sweep: .5, q: .7, peak: 1, attack: .46, hold: .04, decay: .42})
    p.noise(.2, {f: 2400, q: .6, peak: .3, attack: .3, decay: .45})
    p.tone(0, {f: 58, to: 92, sweep: .5, peak: .5, attack: .4, decay: .4})
  }},
  // The sea stands up behind the car: a weight that gathers, breaks and runs on.
  surge: {seconds: 2.3, wide: .9, draw(p) {
    p.tone(0, {f: 38, to: 74, sweep: .5, peak: .9, attack: .42, hold: .06, decay: .5, drive: 1.3})
    p.tone(.5, {f: 96, to: 40, sweep: .2, peak: 1, attack: .004, decay: .8, drive: 1.5})
    p.noise(0, {f: 90, to: 420, sweep: .5, pass: 'low', q: .8, peak: 1, attack: .45, decay: .9})
    p.noise(.48, {f: 2600, to: 620, sweep: 1.1, q: .5, peak: .8, attack: .02, hold: .1, decay: 1.4, am: [5.5, .25]})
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

  // ---- The farm's ten -----------------------------------------------------------
  // Buck, buck, bu-gawk, and there it lies.
  cluck: {seconds: .72, squash: 1.3, draw(p) {
    for (const [at, k, l] of [[0, 1, .05], [.13, 1, .05], [.27, 1, .06]] as const) {
      p.tone(at, {f: 430 * k, wave: 'saw', peak: .6, attack: .006, hold: l * .5, decay: l})
      p.tone(at, {f: 1290 * k, peak: .3, attack: .006, hold: l * .4, decay: l * .8})
      p.noise(at, {f: 1900 * k, q: 2.6, peak: .25, attack: .004, decay: l})
    }
  }},
  plop: {seconds: .3, draw(p) {
    p.tone(0, {f: 190, to: 660, sweep: .09, peak: 1, attack: .004, decay: .16})
    p.noise(0, {f: 900, to: 1700, q: 1.6, peak: .3, attack: .003, decay: .05})
  }},
  shell: {seconds: .6, squash: 1.8, draw(p) {
    p.noise(0, {f: 2900, to: 1500, q: .9, peak: 1, attack: .0005, decay: .05})
    p.grains(0, {count: 22, span: .38, lo: 1700, hi: 5600, peak: .7, decay: .022, q: 3.5, early: 2})
    p.tone(0, {f: 240, to: 120, sweep: .05, peak: .6, attack: .001, decay: .12})
  }},
  // A very small tractor, and very proud of its horn.
  toot: {seconds: .62, draw(p) {
    for (const [at, l] of [[0, .09], [.17, .2]] as const) {
      p.tone(at, {f: 330, wave: 'tri', peak: .5, attack: .012, hold: l, decay: .07})
      p.tone(at, {f: 415, wave: 'tri', peak: .42, attack: .012, hold: l, decay: .07})
    }
  }},
  glug: {seconds: .6, draw(p) {
    for (let i = 0; i < 5; i++) p.tone(.09 * i, {f: 130 + 26 * i, to: 330 + 40 * i, sweep: .06, peak: .85, attack: .008, decay: .08})
    p.noise(0, {f: 420, q: .9, peak: .25, attack: .05, hold: .3, decay: .2})
  }},
  // The pump at full speed, and what comes out of it.
  spread: {seconds: 2.5, squash: 1.3, draw(p) {
    p.noise(0, {f: 700, to: 1500, sweep: .3, q: .6, peak: 1, attack: .12, hold: 1.7, decay: .55, am: [19, .5]})
    p.noise(.05, {f: 3400, q: .7, peak: .3, attack: .1, hold: 1.7, decay: .5, am: [37, .6]})
    p.tone(0, {f: 74, to: 96, sweep: .3, wave: 'saw', peak: .4, attack: .06, hold: 1.8, decay: .5})
    for (let i = 0; i < 26; i++) {
      const hz = p.between(180, 620)
      p.tone(.1 + i * .078, {f: hz, to: hz * 1.8, sweep: .04, peak: .3, attack: .003, decay: .05})
    }
  }},
  splat: {seconds: .5, squash: 1.8, draw(p) {
    p.noise(0, {f: 1500, to: 300, sweep: .1, q: .7, peak: 1, attack: .001, decay: .15})
    p.tone(0, {f: 150, to: 70, sweep: .06, peak: .7, attack: .001, decay: .12})
    for (let i = 0; i < 9; i++) p.tone(.05 + i * .035, {f: p.between(260, 700), to: p.between(500, 1200), sweep: .03, peak: .25, attack: .002, decay: .03})
  }},
  sizzle: {seconds: .9, draw(p) {
    p.noise(0, {f: 5200, to: 3600, q: .6, peak: .8, attack: .02, hold: .2, decay: .6, am: [63, .5]})
    p.grains(0, {count: 40, span: .7, lo: 2800, hi: 8200, peak: .5, decay: .012, q: 2.5, early: 1.2})
  }},
  // Two iron doors, the size of a shed's.
  clang: {seconds: 1.1, squash: 1.6, draw(p) {
    p.ring(0, [156, 371, 633, 1180, 2170], 1, .85, .004)
    p.tone(0, {f: 92, to: 48, sweep: .1, peak: 1, attack: .001, decay: .28, drive: 1.4})
    p.noise(0, {f: 2400, to: 900, q: .7, peak: .8, attack: .0005, decay: .06})
    p.ring(.09, [840, 1930, 3120], .3, .3)
  }},
  poing: {seconds: .6, draw(p) {
    p.tone(0, {f: 130, to: 236, sweep: .2, peak: 1, attack: .003, hold: .03, decay: .4, fm: [17, .05]})
  }},
  rotor: {seconds: 1.3, draw(p) {
    p.noise(0, {f: 620, to: 900, q: .7, peak: 1, attack: .18, hold: .5, decay: .5, am: [27, .8]})
    p.tone(0, {f: 92, peak: .5, attack: .15, hold: .5, decay: .5, am: [27, .5]})
  }},
  // The current comes on, and then something heavy hangs there.
  magnet: {seconds: 1, squash: 1.4, draw(p) {
    p.tone(0, {f: 100, peak: .7, attack: .02, hold: .5, decay: .35, am: [50, .35]})
    p.ring(.13, [420, 730], .8, .12)
    p.noise(.13, {f: 1700, q: .8, peak: .9, attack: .0005, decay: .05})
    p.tone(.13, {f: 130, to: 64, sweep: .06, peak: .9, attack: .001, decay: .16})
  }},
  // A bleat out of a tin throat.
  bleat: {seconds: .8, squash: 1.4, draw(p) {
    p.tone(0, {f: 372, to: 352, sweep: .3, wave: 'saw', peak: .6, attack: .03, hold: .22, decay: .14, am: [11, .75], fm: [11, .02]})
    p.noise(0, {f: 1250, q: 2, peak: .6, attack: .04, hold: .2, decay: .14, am: [11, .8]})
    p.tone(0, {f: 1116, to: 1056, sweep: .3, wave: 'saw', peak: .16, attack: .03, hold: .2, decay: .12, am: [11, .75]})
  }},
  gallop: {seconds: 1.1, squash: 1.5, draw(p) {
    for (let i = 0; i < 4; i++) for (const [d, k] of [[0, 1], [.07, 1.18], [.14, .92]] as const) {
      const at = i * .24 + d
      p.ring(at, [540 * k, 1290 * k, 2050 * k], .7, .045)
      p.tone(at, {f: 170 * k, to: 110 * k, sweep: .02, peak: .6, attack: .001, decay: .05})
    }
  }},
  // What the owner of this game asked for.
  boing: {seconds: 1.2, draw(p) {
    p.tone(0, {f: 98, to: 170, sweep: .7, peak: 1, attack: .002, hold: .05, decay: .8, fm: [13, .2]})
    p.noise(0, {f: 1100, q: 1, peak: .7, attack: .0006, decay: .035})
  }},
  needles: {seconds: .55, squash: 1.3, draw(p) {
    for (let i = 0; i < 7; i++) p.ring(i * .062 + (i % 2) * .012, [2350 + 210 * (i % 3), 4100 + 260 * (i % 2), 6300], .7, .035)
  }},
  // Something soft and very springy.
  woolly: {seconds: .55, draw(p) {
    p.tone(0, {f: 96, to: 190, sweep: .12, peak: 1, attack: .004, hold: .02, decay: .34, fm: [9, .1]})
    p.noise(0, {f: 520, to: 300, pass: 'low', q: .7, peak: .7, attack: .004, decay: .16})
  }},
  // An umbrella opens: a spring, a rush of cloth, a click.
  fwop: {seconds: .5, squash: 1.7, draw(p) {
    p.noise(0, {f: 500, to: 1500, sweep: .07, q: .7, peak: 1, attack: .03, decay: .13})
    p.tone(.05, {f: 130, to: 74, sweep: .06, peak: .9, attack: .003, decay: .15})
    p.ring(.1, [1900, 3300], .5, .07)
  }},
  // Rain and rockets on tight cloth.
  drum: {seconds: .45, squash: 1.4, draw(p) {
    p.tone(0, {f: 210, to: 320, sweep: .05, peak: 1, attack: .001, decay: .22})
    p.tone(0, {f: 470, to: 610, sweep: .05, peak: .4, attack: .001, decay: .12})
    p.noise(0, {f: 1300, q: .8, peak: .5, attack: .0008, decay: .05})
  }},
  // Four strokes of a pump and the squeak of rubber.
  inflate: {seconds: 1, draw(p) {
    for (let i = 0; i < 4; i++) {
      p.noise(i * .19, {f: 900 + 260 * i, to: 1900 + 320 * i, sweep: .1, q: .9, peak: .7, attack: .03, decay: .1})
      p.tone(i * .19 + .1, {f: 520, peak: .3, attack: .012, decay: .05})
    }
  }},
  bang: {seconds: .5, squash: 2.6, draw(p) {
    p.noise(0, {f: 2600, to: 700, sweep: .04, q: .5, peak: 1, attack: .0004, decay: .09})
    p.tone(0, {f: 260, to: 80, sweep: .04, peak: .9, attack: .0006, decay: .13})
    p.grains(.05, {count: 14, span: .34, lo: 3000, hi: 7000, peak: .16, decay: .02})
  }},
  // The paper thing that rolls out when you blow into it.
  party: {seconds: .75, draw(p) {
    p.noise(0, {f: 700, q: .8, peak: .5, attack: .02, hold: .3, decay: .16, am: [24, .5]})
  }},
  // Something opens that was a stone a moment ago.
  hidden: {seconds: 1.6, draw(p) {
    for (const [at, f] of [[0, 1318.5], [.09, 1568], [.18, 1975.5], [.27, 2637], [.4, 2349.3], [.52, 3136]] as const) p.ring(at, [f * .5, f, f * 1.51], .5, .28, .002)
    p.noise(0, {f: 3200, to: 7600, sweep: 1, q: 1.4, peak: .16, attack: .3, hold: .2, decay: .8})
  }},
  // Very small people who have just taken something.
  giggle: {seconds: .62, draw(p) {
    // Two knocks on wood. Six quick notes that climbed from 960 to 1440 Hz were a squeal.
    for (const [at, f] of [[0, 392], [.12, 466]]) p.tone(at, {f, wave: 'tri', peak: .8, attack: .004, hold: .01, decay: .09})
  }},
  bubbles: {seconds: .9, draw(p) {
    for (let i = 0; i < 20; i++) {
      const hz = p.between(150, 520) * (1 + i / 20)
      p.tone(p.random() ** .7 * .72, {f: hz, to: hz * 1.7, sweep: .05, peak: .5, attack: .004, decay: .07})
    }
    p.noise(0, {f: 380, pass: 'low', q: .7, peak: .4, attack: .2, hold: .3, decay: .3})
  }},
  gush: {seconds: 1.9, squash: 1.5, draw(p) {
    p.tone(0, {f: 60, to: 130, sweep: .2, peak: 1, attack: .005, hold: .1, decay: .5, drive: 1.5})
    p.noise(0, {f: 500, to: 2300, sweep: .16, q: .55, peak: 1, attack: .015, hold: .5, decay: 1.2, am: [15, .25]})
    p.noise(.1, {f: 6200, to: 3800, sweep: 1.2, q: .6, peak: .42, attack: .1, hold: .4, decay: 1.2})
  }},

  // ---- Warnings ---------------------------------------------------------------
  bell: {seconds: .5, squash: 1.5, draw(p) {
    p.ring(0, [987.77, 2021, 2766, 5400], .62, .4, 0)
    p.tone(0, {f: 491.9, peak: .42, attack: .003, decay: .3})
    p.noise(0, {f: 2500, q: 1.4, peak: .4, attack: .0006, decay: .02})
  }},
  past: {seconds: .55, draw(p) {
    p.noise(0, {f: 3000, to: 620, sweep: .34, q: 1.1, peak: 1, attack: .13, decay: .34})
  }},

  // ---- The cog, the reel and the pockets ----------------------------------------
  // A cast-iron cog knocked out of the air into an enamel bowl. The notes are the
  // iron's own: no beep anywhere.
  smash: {seconds: .95, squash: 1.7, wide: .8, draw(p) {
    p.tone(0, {f: 176, to: 88, sweep: .05, peak: .95, attack: .001, decay: .16, drive: 1.3})
    p.noise(0, {f: 2900, to: 1500, q: .7, peak: .9, attack: .0004, decay: .045})
    p.ring(0, [392, 1068, 2010, 3190, 4620], .62, .42, .006)
    p.ring(.052, [987.77, 2330, 3890, 5600], .5, .5, .003)
    p.ring(.13, [1318.5, 3110, 5190], .3, .42, .003)
    for (let i = 0; i < 9; i++) { const f = p.between(2100, 5200); p.ring(.05 + .5 * p.random() ** 1.3, [f, f * 1.71], .3 * p.between(.3, 1), p.between(.03, .09)) }
    p.grains(.01, {count: 16, span: .4, lo: 3400, hi: 8200, peak: .3, decay: .025})
  }},
  // The whole spin: a tooth for every icon that crosses the window, each a
  // step higher, over a soft riser. A slam fades what is left of it.
  reel: {seconds: revealTime, draw(p) {
    reelTicks().slice(0, -1).forEach((at, i, all) => {
      const late = i >= all.length - 3
      p.noise(at, {f: (late ? 1700 : 2060) + i * 90, q: 1.5, peak: late ? 1 : .8, attack: .0006, decay: .034})
      p.tone(at, {f: 370, peak: .34, attack: .002, decay: .05})
    })
  }},
  stamp: {seconds: .65, squash: 1.4, draw(p) {
    p.tone(0, {f: 150, to: 44, sweep: .24, peak: 1, attack: .002, decay: .42, drive: 1.3})
    p.noise(0, {f: 2500, q: .7, peak: .6, attack: .0008, decay: .07})
    p.ring(0, [620, 1180], .25, .05)
    for (const [at, k] of [[.15, 1], [.205, .76]]) {
      p.noise(at, {f: 1400 * k, q: 1, peak: .55, attack: .001, decay: .022})
      p.ring(at, [560 * k, 1050 * k], .35, .05)
    }
  }},
  // C5. The other pockets and the chord play it faster.
  note: {seconds: .85, draw(p) {
    p.tone(0, {f: 523.25, wave: 'tri', peak: .75, attack: .006, decay: .36})
    p.tone(0, {f: 1046.5, peak: .14, attack: .004, decay: .18})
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
  heat1: {seconds: .3, draw(p) {
    p.noise(0, {f: 1300, to: 700, sweep: .18, q: .8, peak: .8, attack: .02, hold: .1, decay: .08})
  }},
  heat2: {seconds: .6, draw(p) {
    // Hotter is heavier, not higher.
    p.tone(0, {f: 96, to: 48, sweep: .14, peak: .9, attack: .002, decay: .3})
    p.noise(0, {f: 900, to: 420, sweep: .3, q: .7, peak: .6, attack: .01, decay: .34})
  }},
  heat3: {seconds: .75, draw(p) {
    p.tone(0, {f: 84, to: 38, sweep: .2, peak: 1, attack: .002, decay: .45})
    p.noise(0, {f: 760, to: 300, sweep: .4, q: .7, peak: .7, attack: .01, hold: .05, decay: .45})
  }},
  embers: {seconds: .9, draw(p) {p.noise(0, {f: 2400, to: 700, sweep: .6, q: .6, peak: 1, attack: .03, decay: .8, am: [24, .6]})}},
  airDive: {seconds: .32, draw(p) {
    p.noise(0, {f: 2400, to: 900, sweep: .25, q: .9, peak: .8, attack: .02, hold: .16, decay: .08})
  }},

  // ---- Draft, twins, tail, glove ------------------------------------------------
  cork: {seconds: .65, squash: 1.6, draw(p) {
    p.tone(0, {f: 240, to: 390, sweep: .028, peak: 1, attack: .002, decay: .06})
    p.noise(.02, {f: 700, to: 1700, sweep: .22, q: .7, peak: .6, attack: .05, hold: .05, decay: .4})
  }},
  clink: {seconds: .4, squash: 1.4, draw(p) {
    p.ring(0, [783.99, 2160, 4230], .7, .26, 0)
    p.noise(0, {f: 4400, q: 1.4, peak: .35, attack: .0005, decay: .014})
  }},
  sting: {seconds: 1, draw(p) {
    // A prize is two notes, never a run of five up to 1300 Hz.
    ;[587.33, 784].forEach((f, i) => {
      p.ring(i * .1, [f, f * 2.002], .5, .3, 0)
      p.tone(i * .1, {f, wave: 'tri', peak: .3, attack: .004, decay: .3})
    })
  }},
  ratchet: {seconds: .3, squash: 1.5, draw(p) {
    for (let i = 0; i < 5; i++) {
      p.noise(i * .045, {f: 2100 + 180 * i, q: 1.5, peak: .8, attack: .0005, decay: .016})
      p.ring(i * .045, [1240, 2900], .45, .035)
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
    for (const [at, f] of [[.05, 2300], [.085, 3100], [.14, 2700], [.23, 3500], [.34, 2900]]) p.ring(at, [f * .32, f * .57], .42, .05)
  }},
  // Leather: a 120 Hz body under a 2 kHz slap.
  smack: {seconds: .16, squash: 2.6, draw(p) {
    p.tone(0, {f: 150, to: 112, sweep: .03, peak: 1, attack: .001, decay: .09, drive: 1.4})
    p.noise(0, {f: 2000, q: .8, peak: .95, attack: .0005, decay: .04})
    p.noise(.004, {f: 620, q: 1, peak: .5, attack: .002, decay: .06})
  }},
  // The caught motor gives in: down a fifth, then it purrs.
  tame: {seconds: .75, draw(p) {
    p.tone(0, {f: 118, to: 80, sweep: .2, peak: .5, attack: .004, hold: .34, decay: .24, am: [24, .6]})
    p.noise(0, {f: 1350, to: 800, sweep: .2, q: .9, peak: .75, attack: .004, hold: .3, decay: .26, am: [26, .8]})
  }},
  clunk: {seconds: .25, squash: 1.9, draw(p) {
    p.tone(0, {f: 190, to: 92, sweep: .05, peak: 1, attack: .001, decay: .13})
    p.ring(0, [610, 1480, 2300], .45, .08)
    p.noise(0, {f: 1800, q: 1, peak: .6, attack: .0006, decay: .022})
  }},
  droop: {seconds: .3, draw(p) {
    p.tone(0, {f: 190, to: 120, sweep: .2, peak: .85, attack: .012, hold: .1, decay: .07})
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

// LUFS of each strip, both ears together, with its highest sample at full scale:
// the loudest 400 ms, or the whole turn of a loop. test/item-sounds.test.ts measures them again.
export const clipLoudness: Readonly<Record<ClipName, number>> = {
  latch: -20.3, punch: -10, shrapnel: -10.1, rollAway: -13.4, landed: -12.4,
  refused: -13.4, bazookaReady: -14.9, bazookaCrack: -11.1, tube: -9.9, backblast: -14.7,
  rocketLoop: -8.6, homingReady: -13.8, homingPop: -14.9, ignite: -12.8, peep: -17.5,
  spinUp: -8.8, tonk1: -16.9, tonk2: -17.1, tonk3: -16.6, recoil: -13.1,
  whirr: -8.1, pok: -17.6, spinDown: -9.3, mineReady: -16, boink: -12.1,
  boinkLow: -13.6, armed: -17.2, minePulse: -14.7, trigger: -18.5, inhale: -11.8,
  shockLow: -5.4, shockRingA: -7.1, shockRingB: -6.3, rattle: -9.8, shieldReady: -12.2,
  dome: -16.1, domeLow: -12.6, shieldHum: -4.7, guardBreak: -9.6, anvil: -14.9,
  domeDown: -14.1, turboReady: -15.4, turbine: -5, dump: -13.2, kick: -9.9,
  turboLoop: -8.4, sigh: -11.9, fuse: -10.4, roar: -10.5, roarLow: -4.3,
  rideLoop: -8, coughs: -12.1, jetReady: -8.1, jetLight: -9.5, jetScream: -5.2,
  jetLoop: -8.3, jetLow: -6.7, jetDown: -12.4, match: -11.7, mortar: -9,
  rocketRise: -7.9, rocketFall: -6.6, crackles: -8.5, twine: -12.3, grunt: -11.9,
  gruntLow: -9.4, rollLoop: -12.4, straw: -7.8, heave: -9.4, surge: -10.8,
  surfLoop: -9.4, foam: -9.3, cluck: -6.6, plop: -15.7, shell: -15.9,
  toot: -6.4, glug: -10.6, spread: -4.6, splat: -15, sizzle: -8,
  clang: -11.2, poing: -9.5, rotor: -8.9, magnet: -10.1, bleat: -7.3,
  gallop: -12, boing: -8.6, needles: -11.3, woolly: -11.5, fwop: -10.9,
  drum: -14, inflate: -11.3, bang: -13.7, party: -10.3, hidden: -9.2,
  giggle: -12.9, bubbles: -13, gush: -3.6, bell: -12.9, past: -10.4,
  smash: -11.9, reel: -17.3, stamp: -11.6, note: -13.5, chord: -14,
  sparkle: -9.2, tok: -17.5, heat1: -12.2, heat2: -15.2, heat3: -13.7,
  embers: -14.3, airDive: -9.3, cork: -12.8, clink: -13.8, sting: -11.1,
  ratchet: -15.7, chain: -18.2, snap: -11.9, smack: -14.7, tame: -8.8,
  clunk: -14.6, droop: -7.5, notch: -17.3,
}

// What little blows keep to the middle: they are close to the hand.
const close = new Set<ClipName>(['latch', 'trigger', 'punch', 'kick', 'boinkLow', 'gruntLow', 'peep', 'notch', 'smack', 'clunk', 'bell', 'tonk1', 'tonk2', 'tonk3'])
const widthOf = (name: ClipName) => (recipes[name] as Recipe).wide ?? (close.has(name) ? .35 : .75)

// One strip for two ears with its highest sample at full scale. Levels live in
// item-sounds.ts.
type Pair = readonly [left: Float32Array<ArrayBuffer>, right: Float32Array<ArrayBuffer>]
export const drawClip = (name: ClipName) => drain(clipSteps(name))
function* clipSteps(name: ClipName): Steps<Pair> {
  const recipe: Recipe = recipes[name], index = clipNames.indexOf(name), wide = widthOf(name)
  const pens = [1 + index * 7919, 500009 + index * 7919].map(seed => new Pen(recipe.seconds, seed, recipe.loop))
  for (const pen of pens) { recipe.draw(pen); yield* pen.ink() }
  const [left, right] = pens.map(pen => pen.data)
  // Under 200 Hz both ears hear the same, or the weight falls out of the middle.
  const n = left.length, k = 1 - Math.exp(-tau * 220 / bankRate)
  let low = 0, peak = 0
  for (let pass = recipe.loop ? 0 : 1; pass < 2; pass++) for (let i = 0; i < n; i++) {
    if (!(i % block)) yield
    const a = left[i], b = right[i], apart = (a - b) / 2
    low += k * (apart - low)
    if (!pass) continue
    const mid = (a + b) / 2, side = (apart - low) * wide * 1.1
    left[i] = mid + side
    right[i] = mid - side
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
  }
  const drive = recipe.squash
  for (const data of [left, right]) for (let i = 0; i < n; i++) {
    if (!(i % block)) yield
    const x = data[i] / (peak || 1)
    data[i] = drive ? Math.tanh(drive * x) / Math.tanh(drive) : x
  }
  // A side that never went back to nothing must not end on a step.
  if (!recipe.loop) for (let i = 0, fade = Math.min(n, Math.round(.006 * bankRate)); i < fade; i++) { left[n - 1 - i] *= i / fade; right[n - 1 - i] *= i / fade }
  return [left, right]
}

// The strips as audio buffers, one set per audio context. warm() fills it a
// little at a time while the menu is open; finish() draws what is left, at
// once, behind the loading screen. Nothing is drawn during a race.
export class ItemBank {
  private readonly made = new Map<ClipName, AudioBuffer>()
  private drawing?: Steps<Pair>
  private busy = false
  constructor(private readonly ctx: BaseAudioContext) {}

  get ready() { return this.made.size === clipNames.length }
  get(name: ClipName) { return this.made.get(name) }

  // Draws for about so long; false when every strip is there.
  private draw(budgetMs: number) {
    for (const end = performance.now() + budgetMs; ;) {
      const name = clipNames[this.made.size]
      if (!name) return false
      const step = advance(this.drawing ??= clipSteps(name), end - performance.now())
      if (!step.done) return true
      this.drawing = undefined
      const [left, right] = step.value, buffer = this.ctx.createBuffer(2, left.length, bankRate)
      buffer.copyToChannel(left, 0)
      buffer.copyToChannel(right, 1)
      this.made.set(name, buffer)
      if (performance.now() >= end) return !this.ready
    }
  }

  warm() {
    if (this.busy || this.ready) return
    this.busy = true
    whenIdle(budgetMs => this.draw(budgetMs))
  }

  finish() { this.draw(Infinity) }
}
