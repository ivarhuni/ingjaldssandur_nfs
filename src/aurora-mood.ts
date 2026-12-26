import * as T from 'three'

// What the aurora is doing: a pale band that sleeps, curtains that wake and
// dance, the great outbreak, and the slow glow after it. Nobody waits long for
// the next act, no two nights are alike, and the game may call for more at any
// moment (surge, lift, beat). Only numbers here; aurora-veil.ts draws them.

export type Act = 'pale' | 'dance' | 'storm' | 'after'
type Look = { /** How bright. */ level: number, /** Fast electrons: pulses that run and the pink hem. */ quick: number, /** How far the cloth splits into rays. */ rays: number
  /** How far the rays reach up into violet and red. */ high: number, /** Threads round the point overhead. */ crown: number, /** How fast it folds. */ flow: number }
const looks: Readonly<Record<Act, Look>> = {
  pale: { level: .46, quick: .30, rays: .35, high: .45, crown: 0, flow: .80 },
  dance: { level: .86, quick: .50, rays: .85, high: .95, crown: .12, flow: 1.40 },
  storm: { level: 1.12, quick: 1.15, rays: 1, high: 1.45, crown: .85, flow: 2.2 },
  after: { level: .66, quick: .25, rays: .70, high: 1.1, crown: .25, flow: 1.0 },
}
const keys = ['level', 'quick', 'rays', 'high', 'crown', 'flow'] as const
/** Seconds an act lasts, shortest and longest, and how fast it comes in. */
const lasts: Readonly<Record<Act, readonly [number, number, number]>> = { pale: [6, 9, 3.2], dance: [14, 22, 2.2], storm: [10, 14, .9], after: [8, 12, 3.4] }

const lot = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
/** Seconds of quiet between two outbreaks, before it wakes again: one outbreak in 90 seconds at the most. */
const rest = [60, 72] as const
/** The programme of a night: it always opens pale, wakes, and breaks out within the first minute. */
export function actAt(seed: number, age: number): { act: Act, since: number, left: number } {
  let from = 0
  for (let i = 0; ; i++) {
    const round = i % 4, act: Act = round === 0 ? (i && lot(seed + i) < .6 ? 'dance' : 'pale') : round === 1 ? 'dance' : round === 2 ? 'storm' : 'after'
    const [short, long] = i && round === 0 ? rest : lasts[act], length = short + (long - short) * lot(seed * 1.7 + i * 3.1)
    if (age < from + length) return { act, since: age - from, left: from + length - age }
    from += length
  }
}

export const waveCount = 14, arcCount = 6
/** Where the arcs stand from north to south, and how bright each is. */
const stand = [[-6.3, .80], [-3.5, 1], [-1.45, .95], [.75, .72], [2.9, .85], [6.0, .75]] as const

export class AuroraMood {
  readonly now: Look = { ...looks.pale }
  /** A flash that dies away within seconds, and how far its ring of light has run down from overhead. */
  flash = 0
  ring = 99
  /** For the shaders: where to, phase, how fast. */
  readonly waves = Array.from({ length: waveCount }, () => new T.Vector4())
  readonly arcs = Array.from({ length: arcCount }, () => new T.Vector4())
  readonly pulse = Array.from({ length: arcCount }, () => new T.Vector4())
  readonly sway = new T.Vector4()
  boil = 0
  age = 0
  private lifted = 0
  private wish = 0
  private tapped = 0
  /** Seconds the programme has waited, and the brightness it waits at. */
  private slept = 0
  private held?: number
  constructor(public seed: number) { this.reset() }

  reset() {
    this.age = this.boil = this.flash = this.lifted = this.wish = this.tapped = this.slept = 0
    this.ring = 99
    Object.assign(this.now, looks[actAt(this.seed, 0).act])
    if (this.held !== undefined) this.rest(this.held)
    this.waves.forEach((w, i) => {
      // Two long bends, folds, and curls: each about 1.4 times as short as the one before.
      const k = .42 * 1.27 ** i, turn = -.34 + (i % 2 ? 1 : -1) * (.12 + 1.15 * lot(this.seed + i * 1.9)) + (i % 3 ? 0 : Math.PI)
      w.set(Math.cos(turn) * k, Math.sin(turn) * k, 6.2832 * lot(this.seed + i * 7.7), 0)
    })
    this.arcs.forEach((a, i) => a.set(stand[i][0], stand[i][1], i + 1 + Math.floor(lot(this.seed + 5) * 9), 40 * lot(this.seed + i)))
    this.pulse.forEach((p, i) => p.set(60 * lot(this.seed + i * 2.3), 60 * lot(this.seed + i * 4.1), .034 + .02 * lot(i + this.seed), .5 + .5 * lot(i * 3 + this.seed)))
    this.sway.set(0, 1, 2, 3)
    this.move(0)
  }

  /** Light breaks out all over the sky, now. 1 is a win, .4 a jump. */
  surge(power = 1) {
    this.flash = Math.min(1.6, Math.max(this.flash, power))
    if (power > .3) this.ring = -.2
  }
  /** As long as somebody asks (nitro, a chase), it stands higher and runs faster: 0 to 1. */
  lift(much: number) { this.wish = T.MathUtils.clamp(much, 0, 1) }
  /** The programme waits at this brightness, 0 dark to .86 dancing, until nothing is asked for: an evening that opens its sky itself. */
  hold(level?: number) { this.held = level; if (level !== undefined) this.rest(level) }
  private rest(level: number) {
    const { pale, dance } = looks, k = T.MathUtils.clamp((level - .1) / (dance.level - .1), 0, 1)
    for (const key of keys) this.now[key] = pale[key] + (dance[key] - pale[key]) * k
    this.now.level = level
  }
  /** A stroke of the drum. */
  beat(much: number) { this.tapped = Math.max(this.tapped, T.MathUtils.clamp(much, 0, 1)) }

  /** The brightness of all of it, about 1 when it dances. The land breathes with it. */
  get bright() {
    const breath = 1 + .10 * Math.sin(this.age * .83) + .07 * Math.sin(this.age * 1.9 + 1.3)
    return this.now.level * breath * (1 + .30 * this.lifted + .16 * this.tapped) + 1.15 * this.flash
  }
  get quick() { return this.now.quick + .9 * this.flash + .6 * this.lifted }
  get rays() { return Math.min(1, this.now.rays + .3 * this.flash + .2 * this.lifted) }
  get high() { return this.now.high + .7 * this.flash + .5 * this.lifted }
  get crown() { return this.now.crown + 1.1 * this.flash }
  get flow() { return this.now.flow + 1.1 * this.flash + .6 * this.lifted }

  step(dt: number) {
    this.age += dt
    if (this.held !== undefined) { this.slept += dt; this.rest(this.held) }
    else {
      const { act } = actAt(this.seed, this.age - this.slept), to = looks[act], near = 1 - Math.exp(-dt / lasts[act][2])
      for (const key of keys) this.now[key] += (to[key] - this.now[key]) * near
    }
    this.flash *= Math.exp(-dt / 1.7)
    if (this.flash < .004) this.flash = 0
    this.ring = Math.min(99, this.ring + dt * 2.1)
    this.lifted += (this.wish - this.lifted) * (1 - Math.exp(-dt / (this.wish > this.lifted ? .28 : 1.1)))
    this.tapped *= Math.exp(-dt / .22)
    this.move(dt)
  }

  private move(dt: number) {
    const { flow, age } = this
    this.boil += dt * (.45 + .80 * flow)
    this.waves.forEach((w, i) => {
      // Long ones are slow. All of them run along the arcs, some this way and some that.
      w.z = (w.z + dt * (i % 2 ? 1 : -1) * (.10 + .055 * i) * (.6 + .5 * flow)) % (2 * Math.PI)
      w.w = flow * (i < 4 ? .20 : i < 9 ? .30 : .17) * (.72 + .28 * Math.sin(age * (.11 + .03 * i) + i))
    })
    this.arcs.forEach((a, i) => {
      a.x = stand[i][0] + (.42 + .2 * i % .3) * Math.sin(age * (.043 + .011 * i) + i * 2.1 + this.seed)
      a.w += dt * (i % 2 ? 1 : -1) * (.10 + .18 * flow)
    })
    this.pulse.forEach((p, i) => {
      p.x += dt * (i % 2 ? .045 : -.038) * (.5 + flow)
      p.y += dt * (i % 2 ? 1 : -1) * (.60 + 1.05 * flow)
    })
    // The chance they are read from repeats after 256.
    const { sway } = this, run = dt * (.35 + .55 * flow)
    sway.set((sway.x + run) % 256, (sway.y + run * .37) % 256, (sway.z + run * 1.9) % 256, (sway.w - run * .8 + 256) % 256)
  }
}
