// The Merlin: a V12 voice for the Spitfire on the helpers flight-sound.ts
// already has. Twelve cylinders, four-stroke: firing at rpm / 10 Hz; four
// blades on a .42 reduction pass at rpm x .028 Hz. It is silent until the
// rig's start or run cue, and every mechanical sound is a cue from the rig.
import { approach, clamp, strike, to, type Craft, type Frame, type Rig } from './flight-sound'

export type MerlinState = 'off' | 'starting' | 'running' | 'stopping'
/** rpm from power and boost: idle 650, full power 2,650, boost 3,000. */
export const merlinRpm = (power: number, boost: number) => 650 + 2000 * clamp(power) ** .8 + 350 * clamp(boost)

export class Merlin implements Craft {
  state: MerlinState = 'off'
  rpm = 0
  private clock = 0
  private silentPower = 0
  private peak = 0
  private nextPop = 0
  private readonly queue: [string, number][] = []
  private readonly core: OscillatorNode
  private readonly half: OscillatorNode
  private readonly whine: OscillatorNode
  private readonly blade: OscillatorNode
  private readonly flutter: GainNode
  private readonly tone: BiquadFilterNode
  private readonly engine: GainNode
  private readonly sub: GainNode
  private readonly stacks: GainNode
  private readonly charger: GainNode
  private readonly prop: GainNode
  private readonly propBand: BiquadFilterNode
  private readonly pop: {gain: AudioParam, pan: AudioParam}
  private readonly clunk: {gain: AudioParam, pan: AudioParam}
  private readonly slide: {gain: AudioParam, pan: AudioParam}
  private readonly chirp: {gain: AudioParam, pan: AudioParam}

  constructor(private readonly r: Rig) {
    const {a, b, out} = r
    // Firing pulses from both banks, a little uneven, through the stacks' low pass.
    this.core = r.osc('thumper', 65)
    this.flutter = r.drive(r.band(a, 'bandpass', 13, .7), this.core.detune, 700)
    this.tone = r.band(this.core, 'lowpass', 220, .9)
    this.engine = r.gain(out)
    this.tone.connect(this.engine)
    this.half = r.osc('sine', 32)
    this.sub = r.gain(out)
    this.half.connect(this.sub)
    // Six stubs a side bark with the firing.
    this.stacks = r.gain(out)
    for (const [source, side, frequency] of [[a, -.4, 900], [b, .4, 1040]] as const) {
      const gate = r.gain(r.pan(this.stacks, side), .3)
      r.band(source, 'bandpass', frequency, .9).connect(gate)
      r.drive(this.core, gate.gain, .6)
    }
    // The supercharger whine, well under the engine.
    this.whine = r.osc('sine', 600)
    this.charger = r.gain(out)
    this.whine.connect(this.charger)
    // Four blades chop a band of air.
    this.blade = r.osc('blade', 18)
    this.prop = r.gain(out)
    const chop = r.gain(this.prop, .3)
    this.propBand = r.band(b, 'bandpass', 420, .85)
    this.propBand.connect(chop)
    r.drive(r.pulse(this.blade, 2.4), chop.gain, .7)
    this.pop = r.hit(r.band(a, 'bandpass', 300, 1.1), r.scale(r.band(b, 'bandpass', 1700, 1), .4))
    this.clunk = r.hit(r.band(a, 'lowpass', 160, .8), r.scale(r.band(b, 'bandpass', 700, 2), .3))
    this.slide = r.hit(r.band(b, 'bandpass', 1300, .6))
    this.chirp = r.hit(r.band(a, 'bandpass', 2600, 3))
  }

  cue(name: string, t: number) { this.queue.push([name, t]) }

  private event(name: string, t: number, f: Frame) {
    if (name === 'start' && this.state !== 'running') {
      this.state = 'starting'; this.clock = 0
      // The cartridge, then two coughs before the catch.
      strike(this.pop.gain, this.pop.pan, t + .02, .9, .05, -.2)
      strike(this.pop.gain, this.pop.pan, t + .45, .7, .04, .3)
      strike(this.pop.gain, this.pop.pan, t + .95, .8, .04, -.3)
    } else if (name === 'run') {
      this.state = 'running'; this.rpm = merlinRpm(f.load, f.boost)
    } else if (name === 'stop' && this.state !== 'off') {
      this.state = 'stopping'; this.clock = 0
    } else if (name === 'gear' || name === 'flaps') {
      strike(this.clunk.gain, this.clunk.pan, t + .05, name === 'gear' ? .5 : .3, .09, 0)
      strike(this.clunk.gain, this.clunk.pan, t + (name === 'gear' ? 2.3 : 1.2), .45, .07, 0)
    } else if (name === 'canopy') {
      strike(this.slide.gain, this.slide.pan, t, .35, .35, .1)
    } else if (name === 'touchdown') {
      strike(this.chirp.gain, this.chirp.pan, t, .55, .05, -.4)
      strike(this.chirp.gain, this.chirp.pan, t + .06, .45, .05, .4)
    }
  }

  update(f: Frame) {
    for (const [name, t] of this.queue.splice(0)) this.event(name, Math.max(t, f.t), f)
    this.clock += f.dt
    // A missed cue never leaves a working engine silent for long.
    this.silentPower = this.state === 'off' && f.power > .2 ? this.silentPower + f.dt : 0
    if (this.silentPower > 2) this.state = 'running'
    if (this.state === 'starting' && (this.clock >= 1.6 || f.power > .5)) this.state = 'running'
    if (this.state === 'stopping' && this.clock >= 1.8) this.state = 'off'
    const target = this.state === 'running' ? merlinRpm(f.load, f.boost)
      : this.state === 'starting' ? (this.clock > 1 ? 650 : 0)
      : this.state === 'stopping' ? 650 * (1 - clamp(this.clock / 1.5)) : 0
    this.rpm = f.first && this.state === 'running' ? target : approach(this.rpm, target, f.dt, this.state === 'running' ? .4 : .25)
    const rpm = Math.max(this.rpm, 1), n = clamp((rpm - 650) / 2350)
    const on = clamp(this.rpm / 400)
    const drift = 1 + .005 * f.wander
    to(this.core.frequency, rpm / 10 * drift, f, .03)
    to(this.half.frequency, rpm / 20 * drift, f, .03)
    to(this.blade.frequency, rpm * .028 * drift, f, .03)
    to(this.whine.frequency, rpm / 10 * 3.2, f, .05)
    to(this.flutter.gain, 700 - 500 * n, f, .2)
    to(this.tone.frequency, 200 + 900 * n + 300 * f.boost, f, .05)
    to(this.engine.gain, on * (.06 + .075 * n + .025 * f.boost) * f.settle, f, .06)
    to(this.sub.gain, on * (.05 + .03 * n) * f.settle, f, .08)
    to(this.stacks.gain, on * (.04 + .08 * f.load) * f.settle, f, .06)
    to(this.charger.gain, on * .012 * clamp((f.load - .6) / .4), f, .2)
    to(this.propBand.frequency, 380 + 520 * n + 120 * f.pace, f, .06)
    to(this.prop.gain, on * (.1 + .08 * n + .04 * f.boost) * f.settle, f, .06)
    // Overrun crackle: three to six pops when power falls quickly above 1,800 rpm.
    this.peak = f.first ? f.power : Math.max(f.power, this.peak * Math.exp(-f.dt / .5))
    if (this.state === 'running' && this.peak - f.power > .35 && rpm > 1800 && f.t > this.nextPop) {
      let at = f.t + .03
      for (let i = 0, count = 3 + Math.floor(Math.random() * 4); i < count; i++) {
        strike(this.pop.gain, this.pop.pan, at, (.3 + .3 * n) * (1 - .12 * i), .02, (Math.random() - .5) * .8)
        at += .5 / count * (.6 + .8 * Math.random())
      }
      this.nextPop = at + 1
      this.peak = f.power
    }
  }
}

export const merlin = (r: Rig): Craft => new Merlin(r)

/** Whether the engine runs, kept across voice rebuilds (a pause disposes the voice). */
export class EngineMemory {
  running = false
  reset() { this.running = false }
  note(name: string) {
    if (name === 'start' || name === 'run') this.running = true
    if (name === 'stop') this.running = false
  }
}
