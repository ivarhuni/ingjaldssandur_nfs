// What washing sounds like, on the game's road bus: the jet in the air, the jet on a
// wall, a roof or a car, foam, and small things that happen once. Native Web Audio nodes
// only, made once for a visit (FieldContext.soundKit). Nothing here holds or bends a
// note: water, foam and dirt are noise, and a success is two soft struck notes.
import { call, creatureRate, takesEach, type Creature } from './creature-voices'

export interface WashState {
  /** 0 to 1: how hard water comes, how near the wall it hits, how much dirt breaks, how much foam. */
  jet: number, wall: number, dirt: number, foam: number
  /** A tin roof or a car rings, a stone wall does not. */
  tin: number
  /** How fast a wet rubber lip is pulled over glass. */
  squeak: number
  pump: number
}
export type WashHit = 'click' | 'whoosh' | 'slap' | 'ding' | 'pop' | 'shake' | 'gong' | 'quack' | 'sneeze' | 'puff'
const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x))

export class WashSound {
  private readonly out: GainNode
  private readonly noise: AudioBuffer
  private readonly sources: AudioScheduledSourceNode[] = []
  private readonly gain: Record<'air' | 'wall' | 'crack' | 'foam' | 'tin', GainNode>
  private readonly airBand: BiquadFilterNode
  private readonly wallBand: BiquadFilterNode
  /** When the two notes of a success were last struck. */
  private struck = -9
  constructor(private readonly ctx: BaseAudioContext, destination: AudioNode) {
    const out = this.out = ctx.createGain()
    out.gain.value = .5
    out.connect(destination)
    const n = ctx.sampleRate * 2, noise = this.noise = ctx.createBuffer(1, n, ctx.sampleRate), data = noise.getChannelData(0)
    let s = 90125
    for (let i = 0; i < n; i++) { s = Math.imul(s, 1664525) + 1013904223 >>> 0; data[i] = s / 2147483648 - 1 }
    const gain = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(out); return g }
    this.gain = { air: gain(), wall: gain(), crack: gain(), foam: gain(), tin: gain() }
    const band = (type: BiquadFilterType, hz: number, q: number, into: AudioNode, rate = 1) => {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter()
      src.buffer = noise; src.loop = true; src.playbackRate.value = rate
      f.type = type; f.frequency.value = hz; f.Q.value = q
      src.connect(f).connect(into)
      src.start()
      this.sources.push(src)
      return f
    }
    this.airBand = band('bandpass', 5200, .7, this.gain.air)
    this.wallBand = band('bandpass', 1500, .6, this.gain.wall, .8)
    band('lowpass', 1100, .4, this.gain.foam, .5)
    band('bandpass', 2700, 2, this.gain.tin, 1.1)
    // Dirt that breaks: noise let through in short grains.
    const grains = ctx.createWaveShaper(), curve = new Float32Array(1024)
    for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.abs(x) > .93 ? x : 0 }
    grains.curve = curve
    const src = ctx.createBufferSource()
    src.buffer = noise; src.loop = true; src.playbackRate.value = .06
    src.connect(grains)
    const crisp = ctx.createBiquadFilter()
    crisp.type = 'bandpass'; crisp.frequency.value = 1900; crisp.Q.value = .8
    grains.connect(crisp).connect(this.gain.crack)
    src.start()
    this.sources.push(src)
  }
  /** Only water, foam and dirt are heard, and only while they move: the pump and the rubber lip are silent. */
  update({ jet, wall, dirt, foam, tin }: WashState) {
    const t = this.ctx.currentTime, to = (p: AudioParam, v: number, lag = .05) => p.setTargetAtTime(v, t, lag), { gain } = this
    to(gain.air.gain, .20 * clamp(jet))
    to(gain.wall.gain, .46 * clamp(jet) * clamp(wall))
    to(gain.tin.gain, .55 * clamp(jet) * clamp(tin))
    to(gain.crack.gain, 1.5 * clamp(dirt), .03)
    to(gain.foam.gain, .5 * clamp(foam))
    to(this.airBand.frequency, 4200 + 2600 * clamp(wall), .08)
    to(this.wallBand.frequency, 900 + 1500 * clamp(wall), .08)
  }
  silence() { this.update({ jet: 0, wall: 0, dirt: 0, foam: 0, tin: 0, squeak: 0, pump: 0 }) }
  private readonly calls = new Map<string, AudioBuffer>()
  private take = 0
  /** Somebody says something: the dog or a sheep. */
  say(who: Creature, level = 1, pitch = 1) {
    const { ctx, out } = this, t = ctx.currentTime, v = clamp(level, 0, 1.4), g = ctx.createGain()
    const take = this.take++ % takesEach, key = who + take
    let buffer = this.calls.get(key)
    if (!buffer) { const s = call(who, take); buffer = ctx.createBuffer(1, s.length, creatureRate); buffer.getChannelData(0).set(s); this.calls.set(key, buffer) }
    const src = ctx.createBufferSource()
    src.buffer = buffer; src.playbackRate.value = pitch; g.gain.value = 2.2 * v
    src.connect(g).connect(out); src.start(t)
  }
  hit(kind: WashHit, level = 1, pitch = 1) {
    const { ctx, out } = this, t = ctx.currentTime, v = clamp(level, 0, 1.4)
    // One soft struck note that stays where it is.
    const strike = (hz: number, long: number, loud: number, at = 0) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.type = 'sine'; o.frequency.value = hz
      g.gain.setValueAtTime(0, t + at)
      g.gain.linearRampToValueAtTime(loud * v, t + at + .008)
      g.gain.exponentialRampToValueAtTime(.0001, t + at + long)
      o.connect(g).connect(out)
      o.start(t + at); o.stop(t + at + long + .02)
    }
    // A success: two notes a fourth apart, the same every time. Several at once sound as one.
    if (kind === 'ding') {
      if (t - this.struck < 1.5) return
      this.struck = t
      strike(523.25, .35, .34); strike(698.46, .35, .30, .22)
      return
    }
    // A wooden tick.
    if (kind === 'click') { strike(800, .06, .30); return }
    const tone = (type: OscillatorType, from: number, to: number, long: number, loud: number, at = 0) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.type = type
      o.frequency.setValueAtTime(from * pitch, t + at)
      o.frequency.exponentialRampToValueAtTime(to * pitch, t + at + long * .8)
      g.gain.setValueAtTime(0, t + at)
      g.gain.linearRampToValueAtTime(loud * v, t + at + .006)
      g.gain.exponentialRampToValueAtTime(.0001, t + at + long)
      o.connect(g).connect(out)
      o.start(t + at); o.stop(t + at + long + .02)
    }
    const hiss = (type: BiquadFilterType, from: number, to: number, long: number, loud: number, rise = .01) => {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
      src.buffer = this.noise
      f.type = type; f.Q.value = 1; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + long)
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud * v, t + rise); g.gain.exponentialRampToValueAtTime(.0001, t + long)
      src.connect(f).connect(g).connect(out)
      src.start(t, Math.random(), long + .05)
    }
    if (kind === 'whoosh') hiss('bandpass', 400, 2600, .5, .7, .18)
    else if (kind === 'slap') { hiss('lowpass', 1800, 300, .28, .9, .003); tone('sine', 140, 60, .2, .5) }
    else if (kind === 'pop') hiss('bandpass', 1300, 1300, .10, .55, .004)
    else if (kind === 'shake') hiss('bandpass', 1500, 1100, .45, .45, .10)
    // A bell of bronze: its notes do not fit each other, and the lowest stays longest.
    else if (kind === 'gong') { const f = 294; for (const [k, loud, long] of [[1, .34, 2.6], [2, .26, 2.0], [2.4, .2, 1.6], [3, .15, 1.2], [4.5, .1, .7], [5.33, .07, .5]] as const) tone('sine', f * k, f * k * .998, long, loud) ; hiss('bandpass', 2600, 1800, .06, .3, .002) }
    // Rubber that talks: twice, through the nose.
    else if (kind === 'quack') for (const at of [0, .17]) { tone('sawtooth', at ? 330 : 420, at ? 250 : 300, .13, .20, at); tone('square', at ? 990 : 1240, at ? 760 : 900, .11, .07, at) }
    else if (kind === 'sneeze') hiss('bandpass', 900, 2600, .42, .22, .36)
    else hiss('bandpass', 2000, 900, .30, .8, .004)
  }
  dispose() {
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, .05)
    for (const s of this.sources) try { s.stop(this.ctx.currentTime + .3) } catch { /* already still */ }
    setTimeout(() => this.out.disconnect(), 400)
  }
}