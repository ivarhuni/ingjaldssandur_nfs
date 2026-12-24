import { rng, type Rng } from './sound-kernel'
import { impacts } from './impact-events'

// The funny half of a crash. The blow itself is the impact kit's (impact-kit.ts);
// what the thing says about it is here: a spring, a pop, a string that twangs,
// tape that is pulled off, a whistle that falls out of the sky. Every sound is
// worked out once, behind the loading card, and played from a buffer with its
// own place, pitch and strength. No recordings.

type Make = (t: number, k: number, r: Rng) => number
interface Recipe { seconds: number, make(rate: number, r: Rng): Float32Array }
const tau = 2 * Math.PI
/** Fills a buffer from a function of time; the phase of a moving pitch is kept by the caller. */
const plain = (seconds: number, sound: () => Make): Recipe => ({ seconds, make(rate, r) {
  const out = new Float32Array(Math.ceil(seconds * rate)), f = sound()
  for (let i = 0; i < out.length; i++) out[i] = f(i / rate, i / out.length, r)
  // Never a click at the end.
  const tail = Math.min(out.length, Math.round(.012 * rate))
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail
  return out
} })
/** A voice whose pitch moves: hz(t) is followed without a jump. */
function voice(hz: (t: number) => number, partials: readonly (readonly [times: number, loud: number, dies: number])[]) {
  let phase = 0, last = 0
  return (t: number) => {
    phase += (t - last) * hz(t); last = t
    let s = 0
    for (const [n, a, d] of partials) s += a * Math.exp(-d * t) * Math.sin(tau * phase * n)
    return s
  }
}
/** Noise through one resonance whose pitch may move. */
function breath(hz: (t: number) => number, q: number) {
  let low = 0, band = 0, last = 0
  return (t: number, x: number) => {
    const dt = Math.max(1e-6, t - last); last = t
    const f = Math.min(.9, 2 * Math.sin(Math.PI * Math.min(.24, hz(t) * dt)))
    low += f * band
    band += f * (x - low - band / q)
    return band
  }
}
const recipes = {
  /** A steel spring let go. */
  boing: plain(.95, () => { const v = voice(t => 118 + 95 * Math.exp(-1.6 * t) * (1 + .55 * Math.sin(tau * (15 - 6 * t) * t)), [[1, .7, 3.2], [2, .42, 4.2], [3, .30, 5.5], [5.1, .16, 8]]); return t => v(t) * Math.min(1, t * 220) }),
  pop: plain(.16, () => { const v = voice(t => 260 + 7200 * t, [[1, .95, 26]]); return (t, _k, r) => v(t) * Math.min(1, t * 900) + (r() - .5) * .5 * Math.exp(-240 * t) }),
  /** A block of wood, or a stone set on a stone. */
  tok: plain(.22, () => { const v = voice(t => 540 + 60 * Math.exp(-60 * t), [[1, .7, 30], [2.41, .34, 48], [4.6, .16, 70]]); return (t, _k, r) => v(t) + (r() - .5) * .6 * Math.exp(-300 * t) }),
  /** A pipe that falls on a floor. */
  clonk: plain(1.1, () => { const v = voice(() => 372, [[1, .4, 5], [2.76, .36, 6], [5.4, .22, 9], [8.93, .13, 13]]); return (t, _k, r) => v(t) + (r() - .5) * .7 * Math.exp(-180 * t) }),
  /** A bucket. */
  tin: plain(.55, () => { const v = voice(t => 690 * (1 - .06 * t), [[1, .34, 11], [1.47, .30, 12], [2.09, .22, 15], [3.31, .18, 20]]); return (t, _k, r) => v(t) * (1 + .4 * Math.sin(tau * 31 * t)) + (r() - .5) * .7 * Math.exp(-90 * t) }),
  /** A fence wire, a pole that was bent and let go. */
  twang: plain(1.25, () => { const v = voice(t => 92 * (1 + .05 * Math.exp(-3 * t) * Math.sin(tau * 11 * t)), [[1, .5, 2.4], [2, .38, 2.9], [3, .30, 3.4], [4, .24, 4], [5, .2, 4.8], [7, .15, 6], [9, .12, 8]]); return t => v(t) * Math.min(1, t * 500) }),
  /** A small angry thing. */
  squeak: plain(.17, () => { const v = voice(t => 1150 + 900 * Math.sin(Math.PI * Math.min(1, t / .16)) + 70 * Math.sin(tau * 60 * t), [[1, .5, 3], [2, .22, 4], [3, .1, 5]]); return (t, k) => v(t) * Math.sin(Math.PI * k) ** .6 }),
  /** Dust that is let out. */
  poof: plain(.7, () => { const b = breath(t => 900 * Math.exp(-3.5 * t) + 160, 1.1); return (t, _k, r) => 2.1 * b(t, r() * 2 - 1) * Math.exp(-6 * t) * Math.min(1, t * 120) }),
  thud: plain(.6, () => { const v = voice(t => 46 + 72 * Math.exp(-22 * t), [[1, 1, 7.5]]), b = breath(() => 300, .8); return (t, _k, r) => v(t) + b(t, r() * 2 - 1) * Math.exp(-22 * t) }),
  /** Boards and laths. */
  crack: plain(.5, () => { const b = breath(t => 2100 - 1600 * Math.min(1, t * 6), 1.3), v = voice(() => 212, [[1, .4, 18], [2.3, .24, 26]]); return (t, _k, r) => v(t) + 1.9 * b(t, r() * 2 - 1) * (Math.exp(-38 * t) + .5 * Math.exp(-70 * Math.max(0, t - .07)) * +(t > .07) + .35 * Math.exp(-60 * Math.max(0, t - .15)) * +(t > .15)) }),
  /** Milk churns and skittles. */
  bell: plain(1.3, () => { const v = voice(() => 523.3, [[.5, .2, 3], [1, .4, 3.4], [2.4, .27, 5], [4.1, .16, 8], [6.2, .1, 11]]); return (t, _k, r) => v(t) + (r() - .5) * .25 * Math.exp(-250 * t) }),
  /** Somebody who has a great deal to say, through a trombone with a hat over it. */
  wah: plain(.3, () => { let low = 0, band = 0; const v = voice(t => 196 + 34 * Math.sin(Math.PI * Math.min(1, t / .3)), [[1, .5, .6], [2, .5, .6], [3, .42, .6], [4, .36, .7], [5, .3, .8], [6, .24, .9], [7, .2, 1], [8, .15, 1]]); return (t, k) => { const x = v(t), f = 2 * Math.sin(Math.PI * (380 + 1250 * Math.sin(Math.PI * k) ** 1.4) / 44100); low += f * band; band += f * (x - low - band / 3.2); return (.25 * x + band) * Math.sin(Math.PI * k) ** .5 } }),
  /** The bell of the church, from outside: one dull stroke. */
  toll: plain(1.5, () => { const v = voice(() => 208, [[.5, .3, 2.6], [1, .5, 3.2], [2.4, .12, 16], [4.1, .05, 26]]); return (t, _k, r) => v(t) * Math.min(1, t * 400) + (r() - .5) * .12 * Math.exp(-200 * t) }),
} as const satisfies Record<string, Recipe>
export type CrashNoise = keyof typeof recipes
export const crashNoises = Object.keys(recipes) as CrashNoise[]

/** One sound as numbers, loudest at .9. */
export function crashSamples(name: CrashNoise, rate = 44100) {
  const out = recipes[name].make(rate, rng(1 + crashNoises.indexOf(name) * 977))
  let top = 0
  for (const v of out) top = Math.max(top, Math.abs(v))
  if (top > 0) for (let i = 0; i < out.length; i++) out[i] *= .9 / top
  return out
}

export interface CrashBus { ctx: BaseAudioContext, out: AudioNode }
const most = 26
export class CrashSound {
  private readonly buffers = new Map<CrashNoise, AudioBuffer>()
  private playing = 0
  private readonly spot = { pan: 0, distance: 0 }
  /** Where the lens is, set once a frame. */
  readonly ear = { x: 0, z: 0, rx: 1, rz: 0 }
  /** Nothing more is heard: the field closes. */ quiet = false
  /** When the church may answer again, on the clock of the sound. */
  private tolls = 0
  constructor(private readonly bus: () => CrashBus | undefined) {}
  /** Works one more sound out. True when all are ready. */
  prepare() {
    const bus = this.bus()
    if (!bus) return false
    for (const name of crashNoises) if (!this.buffers.has(name)) {
      const samples = crashSamples(name, bus.ctx.sampleRate), buffer = bus.ctx.createBuffer(1, samples.length, bus.ctx.sampleRate)
      buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0)
      this.buffers.set(name, buffer)
      return false
    }
    return true
  }
  /** Whoever bumps the church hears its bell once, and then not for twenty seconds. */
  toll(x: number, z: number) {
    const now = this.bus()?.ctx.currentTime
    if (now === undefined || now < this.tolls) return
    this.tolls = now + 20
    this.play('toll', x, z, 1, 1, .25)
  }
  play(name: CrashNoise, x: number, z: number, loud = 1, rate = 1, delay = 0) {
    const bus = this.bus(), buffer = this.buffers.get(name)
    if (this.quiet || !bus || !buffer || this.playing >= most) return
    const dx = x - this.ear.x, dz = z - this.ear.z, distance = Math.hypot(dx, dz)
    this.spot.distance = distance
    this.spot.pan = distance > .5 ? Math.max(-.9, Math.min(.9, (dx * this.ear.rx + dz * this.ear.rz) / distance)) : 0
    const { ctx, out } = bus, source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner(), t = ctx.currentTime + delay
    source.buffer = buffer
    source.playbackRate.value = rate
    gain.gain.value = .5 * loud / (1 + distance / 30)
    pan.pan.value = this.spot.pan
    source.connect(gain).connect(pan).connect(out)
    source.start(t)
    this.playing++
    source.onended = () => { this.playing--; source.disconnect(); gain.disconnect(); pan.disconnect() }
  }
}

export type Stuff = 'wood' | 'steel' | 'tin' | 'stone' | 'hay' | 'cloth' | 'rubber' | 'paper' | 'glass'
const blow: Record<Stuff, [cause: 'fence' | 'steel' | 'bale' | 'tyre' | 'solid' | 'break', noise: CrashNoise, loud: number]> = {
  wood: ['fence', 'crack', .8], steel: ['steel', 'clonk', .7], tin: ['steel', 'tin', .8], stone: ['solid', 'tok', .9], hay: ['bale', 'poof', .8], cloth: ['bale', 'poof', .5], rubber: ['tyre', 'boing', .5], paper: ['break', 'poof', .4], glass: ['break', 'crack', .5],
}
/** The blow and what the material adds to it. */
export function strike(sound: CrashSound, stuff: Stuff, hard: number, x: number, y: number, z: number, seat = -1) {
  const [cause, noise, loud] = blow[stuff]
  impacts.emit({ kind: 'crash', intensity: .25 + .6 * hard, cause, x, y, z, seat, shake: seat < 0 ? 0 : .12 + .45 * hard })
  sound.play(noise, x, z, loud * (.6 + .6 * hard), .9 + .25 * Math.random())
}
