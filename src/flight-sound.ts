// Engine, rotor, fan and wind sound for the three flying craft. Built only
// from native Web Audio nodes: no worklets, samples or network access.
//
// Every craft shares two looping noise readers and one wind pair. Periodic
// texture (exhaust pulses, blade chop, rotor slap) comes from low-rate
// oscillators shaped into unipolar envelopes that drive gain parameters, so
// nothing is scheduled per pulse and the graph stays at a few dozen nodes.
//
// At 48 kHz the three craft measured about -29 to -32 dBFS RMS at idle,
// -23 to -24 in cruise and -21 on boost, before the master and effects
// faders. Long steady stretches ease the mechanical layers by about 2 dB.

export type FlightKind = 'plane' | 'heli' | 'haywing'

type Wave = 'flatfour' | 'thumper' | 'blade' | 'whirr'
type Voice = 'sine' | 'triangle' | Wave

// Speed in m/s that counts as a brisk cruise for each craft.
const cruise: Record<FlightKind, number> = {plane: 55, heli: 40, haywing: 46}
// Output trim, then wind amount and how quickly power reaches the motor.
const trim: Record<FlightKind, number> = {plane: 1.3, heli: 1.3, haywing: 1.25}
const windAmount: Record<FlightKind, number> = {plane: .085, heli: .09, haywing: .085}
const response: Record<FlightKind, number> = {plane: .3, heli: .7, haywing: .22}

export const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))
export const approach = (from: number, to: number, dt: number, lag: number) =>
  from + (to - from) * (1 - Math.exp(-dt / lag))
export const hash = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

export interface Frame {
  readonly t: number
  readonly dt: number
  readonly first: boolean
  /** Speed relative to the craft's cruise, 0 to 1.25. */
  readonly pace: number
  /** Raw throttle input, 0 to 1. */
  readonly power: number
  /** Throttle after the craft's own response lag. */
  readonly load: number
  /** Eased boost, 0 to 1. */
  readonly boost: number
  readonly rising: boolean
  /** 1 while the pilot changes something, easing to .78 on long steady runs. */
  readonly settle: number
  /** Slow irregular drift, -1 to 1. */
  readonly wander: number
  /** Slow gusts, 0 to 1. */
  readonly gust: number
}

export interface Craft {
  update(f: Frame): void
  /** A named event from the aircraft's rig, at audio time t. */
  cue?(name: string, t: number): void
}

// The first frame jumps straight to its values so a craft rebuilt after a
// pause does not sweep up from idle under the fade-in.
export const to = (param: AudioParam, value: number, f: Frame, lag: number) => {
  if (f.first) param.setValueAtTime(value, f.t)
  else param.setTargetAtTime(value, f.t, lag)
}

// A short knock on a persistent voice: no nodes are created per hit.
export const strike = (gain: AudioParam, pan: AudioParam, at: number, level: number,
                decay: number, side: number) => {
  pan.setValueAtTime(side, at)
  gain.setValueAtTime(0, at)
  gain.linearRampToValueAtTime(level, at + .0025)
  gain.setTargetAtTime(0, at + .0025, decay)
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>()
const waveTables = new WeakMap<BaseAudioContext, Map<Wave, PeriodicWave>>()

function noiseFor(ctx: BaseAudioContext) {
  let buffer = noiseBuffers.get(ctx)
  if (!buffer) {
    // Six seconds, read at two different rates, keeps flutter and wind
    // from settling into an audible loop.
    buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * 6.1), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    noiseBuffers.set(ctx, buffer)
  }
  return buffer
}

function waveFor(ctx: BaseAudioContext, kind: Wave) {
  let tables = waveTables.get(ctx)
  if (!tables) waveTables.set(ctx, tables = new Map())
  let wave = tables.get(kind)
  if (!wave) {
    const size = kind === 'flatfour' ? 49 : kind === 'thumper' ? 41 : 5
    const real = new Float32Array(size), imag = new Float32Array(size)
    for (let n = 1; n < size; n++) {
      if (kind === 'flatfour') {
        // The fundamental is the camshaft. Every fourth harmonic is a firing
        // pulse and stays in phase. Slightly uneven cylinders fill the orders
        // between with scattered phase: the loping note of an old flat-four.
        const roll = 1 / (1 + (n / 10) ** 1.6)
        if (n % 4 === 0) {
          real[n] = roll * (.85 + .3 * hash(n))
        } else {
          const a = roll * (n % 2 ? .19 : .4) * (.7 + .6 * hash(n + 97))
          const phase = 2 * Math.PI * hash(n + 31)
          real[n] = a * Math.cos(phase)
          imag[n] = a * Math.sin(phase)
        }
      } else if (kind === 'thumper') {
        // One sharp exhaust pulse per cycle from a small single cylinder.
        real[n] = (n === 1 ? .6 : 1) * (.85 + .3 * hash(n + 211)) / (1 + (n / 7) ** 1.45)
      } else if (kind === 'blade') {
        // A falling ramp. After the pulse shaper each blade passage rises
        // quickly and decays slowly, like a real pressure wave.
        imag[n] = [0, 1, .45, .22, .1][n]
      } else {
        imag[n] = [0, 1, .36, .17, .07][n]
      }
    }
    tables.set(kind, wave = ctx.createPeriodicWave(real, imag))
  }
  return wave
}

export class Rig {
  readonly nodes: AudioNode[] = []
  readonly sources: AudioScheduledSourceNode[] = []
  readonly out: GainNode
  readonly a: AudioBufferSourceNode
  readonly b: AudioBufferSourceNode
  private readonly buffer: AudioBuffer

  constructor(readonly ctx: AudioContext, destination: AudioNode) {
    this.out = this.keep(new GainNode(ctx, {gain: 0}))
    this.out.connect(destination)
    const buffer = this.buffer = noiseFor(ctx)
    this.a = this.source(new AudioBufferSourceNode(ctx, {buffer, loop: true, playbackRate: .93}))
    this.b = this.source(new AudioBufferSourceNode(ctx, {buffer, loop: true, playbackRate: 1.07}))
  }

  private keep<T extends AudioNode>(node: T) {
    this.nodes.push(node)
    return node
  }

  private source<T extends AudioScheduledSourceNode>(node: T) {
    this.sources.push(node)
    return this.keep(node)
  }

  gain(to: AudioNode, gain = 0) {
    const node = this.keep(new GainNode(this.ctx, {gain}))
    node.connect(to)
    return node
  }

  scale(from: AudioNode, gain: number) {
    const node = this.keep(new GainNode(this.ctx, {gain}))
    from.connect(node)
    return node
  }

  pan(to: AudioNode, pan: number) {
    const node = this.keep(new StereoPannerNode(this.ctx, {pan}))
    node.connect(to)
    return node
  }

  band(from: AudioNode, type: BiquadFilterType, frequency: number, Q: number) {
    const node = this.keep(new BiquadFilterNode(this.ctx, {type, frequency, Q}))
    from.connect(node)
    return node
  }

  osc(voice: Voice, frequency: number) {
    return this.source(voice === 'sine' || voice === 'triangle'
      ? new OscillatorNode(this.ctx, {type: voice, frequency})
      : new OscillatorNode(this.ctx, {periodicWave: waveFor(this.ctx, voice), frequency}))
  }

  // A unipolar 0..1 envelope that follows the oscillator. Higher sharpness
  // narrows each pulse.
  pulse(from: AudioNode, sharpness: number) {
    const curve = new Float32Array(257)
    for (let i = 0; i < curve.length; i++) curve[i] = (i / 256) ** sharpness
    const node = this.keep(new WaveShaperNode(this.ctx, {curve}))
    from.connect(node)
    return node
  }

  // Add a modulation signal, scaled by depth, onto a parameter's own value.
  drive(from: AudioNode, param: AudioParam, depth: number) {
    const node = this.keep(new GainNode(this.ctx, {gain: depth}))
    from.connect(node)
    node.connect(param)
    return node
  }

  hit(...inputs: AudioNode[]) {
    const pan = this.pan(this.out, 0)
    const gain = this.gain(pan, 0)
    for (const input of inputs) input.connect(gain)
    return {gain: gain.gain, pan: pan.pan}
  }

  start(t: number) {
    const span = this.buffer.duration
    this.a.start(t, Math.random() * span)
    this.b.start(t, Math.random() * span)
    for (const node of this.sources) if (node !== this.a && node !== this.b) node.start(t)
  }

  stop(t: number) {
    for (const node of this.sources) {
      try { node.stop(t) } catch { /* already ended */ }
    }
  }

  release() {
    for (const node of this.nodes) node.disconnect()
  }
}

// A friendly vintage single-prop: a lazy flat-four at 850 to 2,950 rpm
// driving a two-blade propeller. The prop chop rides on its own band of air
// noise, exhaust stubs bark on both sides, and a throttle chop gives a few
// soft pops.
class Plane implements Craft {
  private static readonly idle = 850
  private rpm = Plane.idle
  private peak = 0
  private nextPop = 0
  private readonly cam: OscillatorNode
  private readonly blade: OscillatorNode
  private readonly flutter: GainNode
  private readonly pipe: BiquadFilterNode
  private readonly engine: GainNode
  private readonly bark: GainNode
  private readonly propBand: BiquadFilterNode
  private readonly chop: GainNode
  private readonly prop: GainNode
  private readonly pop: {gain: AudioParam, pan: AudioParam}

  constructor(r: Rig) {
    const {a, b, out} = r
    const idle = Plane.idle
    this.cam = r.osc('flatfour', idle / 120)
    // Combustion is never perfectly even, least of all at idle.
    this.flutter = r.drive(r.band(a, 'bandpass', 17, .7), this.cam.detune, 1900)
    this.pipe = r.band(this.cam, 'lowpass', 300, .8)
    this.engine = r.gain(out)
    this.pipe.connect(this.engine)

    // Exhaust stubs on each side of the cowling, gated by the firing pulses.
    this.bark = r.gain(out)
    for (const [source, side, frequency] of [[a, -.35, 1180], [b, .35, 1320]] as const) {
      const gate = r.gain(r.pan(this.bark, side), .3)
      r.band(source, 'bandpass', frequency, .8).connect(gate)
      r.drive(this.cam, gate.gain, .7)
    }

    // Two blades per crank revolution chop a band of moving air.
    this.blade = r.osc('blade', idle / 30)
    this.prop = r.gain(out)
    const chop = r.gain(this.prop, .35)
    this.propBand = r.band(b, 'bandpass', 500, .85)
    this.propBand.connect(chop)
    this.chop = r.drive(r.pulse(this.blade, 2.2), chop.gain, .65)

    this.pop = r.hit(r.band(a, 'bandpass', 360, 1.2), r.scale(r.band(b, 'bandpass', 1500, 1), .35))
  }

  update(f: Frame) {
    const {pace, load, boost} = f
    const idle = Plane.idle
    // At speed the airflow windmills the prop even with the throttle closed.
    const target = idle + 1750 * load ** .85 + 280 * pace * (1 - load) + 300 * boost
    this.rpm = f.first ? target : approach(this.rpm, target, f.dt, .45)
    const n = clamp((this.rpm - idle) / 2000)
    const drift = 1 + .006 * f.wander
    to(this.cam.frequency, this.rpm / 120 * drift, f, .03)
    to(this.blade.frequency, this.rpm / 30 * drift, f, .03)
    to(this.flutter.gain, 1900 - 1250 * n, f, .2)
    to(this.pipe.frequency, 250 + 780 * n + 260 * boost + 90 * pace, f, .05)
    to(this.engine.gain, (.075 + .07 * n + .02 * boost) * f.settle * (1 + .05 * f.wander), f, .06)
    to(this.bark.gain, (.05 + .1 * load) * f.settle, f, .06)
    to(this.propBand.frequency, 430 + 560 * n + 130 * pace, f, .06)
    // Faster air smears the individual blade passes.
    to(this.chop.gain, .65 - .2 * Math.min(pace, 1), f, .1)
    to(this.prop.gain, (.14 + .09 * n + .055 * boost) * f.settle, f, .06)

    // Pop only on a quick throttle chop from a busy engine, never on a
    // gradual descent.
    this.peak = f.first ? f.power : Math.max(f.power, this.peak * Math.exp(-f.dt / .5))
    if (this.peak - f.power > .4 && n > .3 && f.t > this.nextPop) {
      this.pops(f.t, n)
      this.peak = f.power
    }
  }

  private pops(t: number, n: number) {
    const count = 2 + Math.floor(Math.random() * 3)
    let at = t + .04 + Math.random() * .05
    for (let i = 0; i < count; i++) {
      const level = (.35 + .35 * n) * (1 - .18 * i) * (.7 + .3 * Math.random())
      strike(this.pop.gain, this.pop.pan, at, level, .022, (Math.random() - .5) * .7)
      at += .07 + Math.random() * .16
    }
    this.nextPop = at + 1.2
  }
}

// A gentle two-blade helicopter. The rotor stays near 9 to 13 blade passes a
// second: a soft low whup, an airy swish and a light slap that grows with
// collective and forward speed, plus a quiet tail rotor and gearbox. The
// rotor image turns slightly across the stereo field once per revolution.
class Heli implements Craft {
  private static readonly idle = 9.2
  private pass = Heli.idle
  private readonly blades: OscillatorNode
  private readonly turn: OscillatorNode
  private readonly tailRotor: OscillatorNode
  private readonly gear: OscillatorNode
  private readonly body: GainNode
  private readonly swish: GainNode
  private readonly swishBand: BiquadFilterNode
  private readonly slap: GainNode
  private readonly tail: GainNode
  private readonly whine: GainNode

  constructor(r: Rig) {
    const {a, b, out} = r
    const idle = Heli.idle
    const rotor = r.pan(out, 0)
    this.blades = r.osc('blade', idle)
    this.turn = r.osc('sine', idle / 2)
    r.drive(this.turn, rotor.pan, .14)
    const soft = r.pulse(this.blades, 1.8)
    const sharp = r.pulse(this.blades, 5)

    this.body = r.gain(rotor)
    const thump = r.gain(this.body, .1)
    r.band(a, 'bandpass', 190, .75).connect(thump)
    r.drive(soft, thump.gain, .9)

    this.swish = r.gain(rotor)
    const air = r.gain(this.swish, .3)
    this.swishBand = r.band(b, 'bandpass', 600, .8)
    this.swishBand.connect(air)
    r.drive(soft, air.gain, .6)

    const crack = r.gain(rotor, 0)
    r.band(a, 'bandpass', 1150, 1.3).connect(crack)
    this.slap = r.drive(sharp, crack.gain, 0)

    // The tail rotor turns about five times faster, behind and to one side.
    this.tailRotor = r.osc('sine', idle * 5.3)
    this.tail = r.gain(r.pan(out, .28))
    const buzz = r.gain(this.tail, .5)
    r.band(b, 'bandpass', 1900, 1.6).connect(buzz)
    r.drive(this.tailRotor, buzz.gain, .45)

    this.gear = r.osc('triangle', idle * 54)
    this.whine = r.gain(out)
    r.band(this.gear, 'lowpass', 1100, .7).connect(this.whine)
  }

  update(f: Frame) {
    const {pace, load, boost} = f
    const idle = Heli.idle
    // A heavy rotor follows the collective slowly.
    const target = idle + 2.3 * load + .5 * pace + .8 * boost
    this.pass = f.first ? target : approach(this.pass, target, f.dt, 1.3)
    const n = clamp((this.pass - idle) / 3.6)
    to(this.blades.frequency, this.pass, f, .05)
    to(this.turn.frequency, this.pass / 2, f, .05)
    to(this.tailRotor.frequency, this.pass * 5.3, f, .05)
    to(this.gear.frequency, this.pass * 54 * (1 + .004 * f.wander), f, .08)
    to(this.body.gain, (.75 + .35 * load) * f.settle, f, .08)
    to(this.swishBand.frequency, 540 + 260 * n + 150 * pace, f, .1)
    to(this.swish.gain, (.32 + .11 * load + .09 * Math.min(pace, 1)) * (1 + .04 * f.wander), f, .08)
    // The advancing blade loads up with speed and boost. Kept light.
    to(this.slap.gain, .2 * (.12 + .5 * load + .4 * boost + .25 * Math.min(pace, 1)), f, .08)
    to(this.tail.gain, (.05 + .03 * load) * f.settle, f, .08)
    to(this.whine.gain, (.009 + .006 * load) * f.settle, f, .1)
  }
}

// A home-made hay wagon pushed by a big wooden fan. A small single-cylinder
// motor putters off to one side and drives the fan through a belt. The fan is
// never quite balanced, loose boards and fittings knock and tick, and loose
// straw hisses in the wind. Boost slips the belt with a short chirp.
class Haywing implements Craft {
  private static readonly idle = 1650
  private rpm = Haywing.idle
  private fan = Haywing.idle / 60 * .3
  private nextRattle: number
  private rattleFree = 0
  private readonly piston: OscillatorNode
  private readonly flutter: GainNode
  private readonly pipe: BiquadFilterNode
  private readonly engine: GainNode
  private readonly clatter: GainNode
  private readonly blades: OscillatorNode
  private readonly wobble: OscillatorNode
  private readonly whirr: OscillatorNode
  private readonly fanBand: BiquadFilterNode
  private readonly fanLevel: GainNode
  private readonly hum: GainNode
  private readonly hay: GainNode[]
  private readonly tink: {gain: AudioParam, pan: AudioParam}
  private readonly knock: {gain: AudioParam, pan: AudioParam}

  constructor(private readonly r: Rig) {
    const {a, b, out} = r
    const idle = Haywing.idle
    this.nextRattle = r.ctx.currentTime + .6 + Math.random()
    const motor = r.pan(out, -.22)
    this.piston = r.osc('thumper', idle / 120)
    // A lazy governor wobble plus faster cycle-to-cycle unevenness.
    this.flutter = r.drive(r.band(a, 'bandpass', 9, .6), this.piston.detune, 2600)
    r.drive(r.band(b, 'bandpass', 31, 1), this.piston.detune, 900)
    this.pipe = r.band(this.piston, 'lowpass', 300, 1.1)
    this.engine = r.gain(motor)
    this.pipe.connect(this.engine)
    this.clatter = r.gain(motor)
    const valves = r.gain(this.clatter, 0)
    r.band(b, 'bandpass', 820, .9).connect(valves)
    r.drive(this.piston, valves.gain, 1.6)

    const fan = r.gain(out, 1)
    this.wobble = r.osc('sine', this.fan)
    r.drive(this.wobble, fan.gain, .15)
    this.blades = r.osc('blade', this.fan * 4)
    this.fanLevel = r.gain(fan)
    const chop = r.gain(this.fanLevel, .45)
    this.fanBand = r.band(a, 'bandpass', 320, .7)
    this.fanBand.connect(chop)
    r.drive(r.pulse(this.blades, 1.5), chop.gain, .55)
    this.whirr = r.osc('whirr', this.fan * 4)
    this.hum = r.gain(fan)
    r.band(this.whirr, 'lowpass', 420, .7).connect(this.hum)

    this.hay = [a, b].map((source, i) => {
      const level = r.gain(r.pan(out, i ? .5 : -.5))
      r.band(source, 'bandpass', 3600, 1.2).connect(level)
      return level
    })
    this.tink = r.hit(r.band(b, 'bandpass', 2900, 4))
    this.knock = r.hit(r.band(a, 'bandpass', 520, 5))
  }

  update(f: Frame) {
    const {pace, load, boost} = f
    const idle = Haywing.idle
    const target = idle + 1550 * load + 120 * pace + 450 * boost
    this.rpm = f.first ? target : approach(this.rpm, target, f.dt, .3)
    // The heavy fan lags the motor through the belt.
    const spinTarget = this.rpm / 60 * .3
    this.fan = f.first ? spinTarget : approach(this.fan, spinTarget, f.dt, .9)
    const n = clamp((this.rpm - idle) / 2000)
    const spin = clamp((this.fan - 8) / 11)
    to(this.piston.frequency, this.rpm / 120, f, .03)
    to(this.flutter.gain, 2600 - 1100 * n, f, .2)
    to(this.pipe.frequency, 230 + 620 * n + 220 * boost, f, .05)
    to(this.engine.gain, (.22 + .1 * n) * f.settle, f, .05)
    to(this.clatter.gain, (.22 + .16 * load + .08 * boost) * f.settle, f, .05)
    to(this.blades.frequency, this.fan * 4, f, .05)
    to(this.wobble.frequency, this.fan, f, .05)
    to(this.whirr.frequency, this.fan * 4 * (1 + .003 * f.wander), f, .05)
    to(this.fanBand.frequency, 300 + 420 * spin, f, .08)
    to(this.fanLevel.gain, .13 + .2 * spin, f, .08)
    to(this.hum.gain, (.022 + .03 * spin) * f.settle, f, .08)
    const straw = .04 * Math.min(pace, 1.2) ** 1.3 * (.4 + .6 * f.gust)
    to(this.hay[0].gain, straw, f, .2)
    to(this.hay[1].gain, straw * (1.15 - .3 * f.gust), f, .2)
    if (f.rising) this.slip(f.t)
    if (f.t >= this.nextRattle) {
      this.rattle(f.t, .25 + .55 * Math.min(pace, 1) + .35 * load + .6 * boost)
    }
  }

  // One to three quick knocks on a loose board or fitting.
  private rattle(t: number, activity: number) {
    const wood = Math.random() < .4
    const {gain, pan} = wood ? this.knock : this.tink
    const side = Math.random() * 1.2 - .6
    const hits = 1 + Math.floor(Math.random() * 3)
    let at = Math.max(t + .005, this.rattleFree)
    for (let i = 0; i < hits; i++) {
      const level = (wood ? .8 : .32) * (.5 + .5 * Math.min(activity, 1.5)) *
        (1 - .25 * i) * (.7 + .3 * Math.random())
      strike(gain, pan, at, level, wood ? .028 : .011, side)
      at += .016 + Math.random() * .02
    }
    this.rattleFree = at + .03
    this.nextRattle = t + (.22 + .7 * Math.random()) / activity
  }

  // The belt slips for a moment as boost grabs the fan, then everything
  // shakes. Rare, so these few nodes are built on demand.
  private slip(t: number) {
    const {ctx, out} = this.r
    const belt = new OscillatorNode(ctx, {type: 'triangle', frequency: 760})
    const level = new GainNode(ctx, {gain: 0})
    belt.connect(level).connect(out)
    belt.frequency.setValueAtTime(760, t)
    belt.frequency.exponentialRampToValueAtTime(1150, t + .14)
    level.gain.setValueAtTime(0, t)
    level.gain.linearRampToValueAtTime(.03, t + .025)
    level.gain.setTargetAtTime(0, t + .09, .045)
    belt.onended = () => {
      belt.disconnect()
      level.disconnect()
    }
    belt.start(t)
    belt.stop(t + .5)
    this.rattleFree = Math.max(this.rattleFree, t + .06)
    for (let i = 0; i < 3; i++) this.rattle(t + .03 + i * .07, 1.4)
  }
}

export class FlightSound {
  private readonly rig: Rig
  private readonly craft: Craft
  private readonly bandL: BiquadFilterNode
  private readonly bandR: BiquadFilterNode
  private readonly windL: GainNode
  private readonly windR: GainNode
  private readonly buffet: GainNode
  private readonly seed = Math.random() * 100
  private time = 0
  private load = 0
  private boost = 0
  private boosting = false
  private slowPower = 0
  private slowPace = 0
  private settle = 1
  private first = true
  private disposed = false
  private released = false
  private timer = 0

  constructor(ctx: AudioContext, destination: AudioNode, readonly kind: FlightKind, voice?: (r: Rig) => Craft) {
    const r = this.rig = new Rig(ctx, destination)
    // Rushing air, decorrelated left and right, with a low buffet at speed.
    this.bandL = r.band(r.a, 'bandpass', 500, .7)
    this.windL = r.gain(r.pan(r.out, -.62))
    this.bandL.connect(this.windL)
    this.bandR = r.band(r.b, 'bandpass', 530, .7)
    this.windR = r.gain(r.pan(r.out, .62))
    this.bandR.connect(this.windR)
    this.buffet = r.gain(r.out)
    r.band(r.a, 'lowpass', 170, .5).connect(this.buffet)

    this.craft = voice ? voice(r) : kind === 'plane' ? new Plane(r) : kind === 'heli' ? new Heli(r) : new Haywing(r)
    const t = ctx.currentTime
    r.start(t)
    r.out.gain.setValueAtTime(0, t)
    r.out.gain.setTargetAtTime(trim[kind], t, .16)
  }

  /** speed in m/s, power 0..1. Call once per rendered frame. */
  update(dt: number, speed: number, power: number, boost: boolean) {
    if (this.disposed) return
    const step = Number.isFinite(dt) ? clamp(dt, 0, .1) : 0
    const pace = clamp((Number.isFinite(speed) ? Math.abs(speed) : 0) / cruise[this.kind], 0, 1.25)
    const throttle = Number.isFinite(power) ? clamp(power) : 0
    const first = this.first
    if (first) {
      this.load = this.slowPower = throttle
      this.slowPace = pace
      this.boost = boost ? 1 : 0
      this.boosting = boost
    }
    this.first = false
    this.time += step
    this.load = approach(this.load, throttle, step, response[this.kind])
    this.boost = approach(this.boost, boost ? 1 : 0, step, boost ? .18 : .5)
    const rising = boost && !this.boosting
    this.boosting = boost

    // Ears tire of a steady engine note. On long unchanged stretches the
    // mechanical layers ease down about 2 dB and return at once on any input.
    const change = Math.abs(throttle - this.slowPower) + .6 * Math.abs(pace - this.slowPace) +
      (boost ? .2 : 0)
    this.slowPower = approach(this.slowPower, throttle, step, 3)
    this.slowPace = approach(this.slowPace, pace, step, 3)
    const settled = change > .06 ? 1 : .78
    this.settle = approach(this.settle, settled, step, settled > this.settle ? .4 : 8)

    const phase = this.time + this.seed
    const frame: Frame = {
      t: this.rig.ctx.currentTime, dt: step, first, pace, power: throttle,
      load: this.load, boost: this.boost, rising, settle: this.settle,
      wander: .6 * Math.sin(.37 * phase) + .4 * Math.sin(.89 * phase + 1.7),
      gust: .5 + .3 * Math.sin(.53 * phase + .4) + .2 * Math.sin(1.37 * phase + 2.3),
    }
    this.air(frame, phase)
    this.craft.update(frame)
  }

  private air(f: Frame, phase: number) {
    const pace = Math.min(f.pace, 1.2)
    const center = 360 + 880 * pace + 160 * f.boost
    // Keep the rotor, prop and wooden fan distinct at cruise. Reserve the
    // stronger wind for boost and compensate for the wider filter at speed.
    const level = (windAmount[this.kind] + .07 * f.boost) * pace ** 1.5 * Math.sqrt(700 / center) * (.8 + .4 * f.gust)
    const sway = .16 * Math.sin(.71 * phase)
    to(this.bandL.frequency, center * (1 + .05 * f.gust), f, .2)
    to(this.bandR.frequency, center * 1.07, f, .2)
    to(this.windL.gain, level * (1 + sway), f, .2)
    to(this.windR.gain, level * (1 - sway), f, .2)
    to(this.buffet.gain, .22 * pace ** 2 * (.3 + .7 * f.gust), f, .25)
  }

  /** Forwards a rig cue (start, run, stop, gear...) to the craft's voice. */
  cue(name: string) {
    if (!this.disposed) this.craft.cue?.(name, this.rig.ctx.currentTime)
  }

  /** Fades out over about half a second, then detaches the graph. Safe to call twice. */
  dispose() {
    if (this.disposed) return
    this.disposed = true
    const {ctx, out} = this.rig
    const t = ctx.currentTime, gain = out.gain
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(t)
    else {
      gain.cancelScheduledValues(t)
      gain.setValueAtTime(gain.value, t)
    }
    gain.setTargetAtTime(0, t, .1)
    // About 65 dB down when the sources stop.
    this.rig.stop(t + .75)
    this.rig.a.onended = () => this.release()
    // A suspended context freezes its clock and never fires onended. Nothing
    // renders while suspended, so this fallback cannot click.
    this.timer = window.setTimeout(() => this.release(), 1500)
  }

  private release() {
    if (this.released) return
    this.released = true
    window.clearTimeout(this.timer)
    this.rig.a.onended = null
    this.rig.release()
  }
}
