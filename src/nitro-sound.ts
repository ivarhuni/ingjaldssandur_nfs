import type { DriveBank, Held } from './drive-bank'
import type { NitroBurn, NitroNews } from './nitro-burn'
import type { Car } from './types'

// What a nitro bottle sounds like: a bang that is felt in the stomach, a roar of
// gas that opens in three steps with a boom at each, and a run of pops as it
// goes out. The song is pushed
// down by the bang and swells back; its speed and its pitch are never touched.
// Where the drawn strips of drive-bank.ts are at hand they are the bang, the
// flame and the last cough, and this adds the steps and the throat.

/** What this needs of the studio. A test rig without a context hears the bangs only. */
export interface NitroStudio {
  ctx?:BaseAudioContext
  noise?:AudioBuffer
  drive?:Pick<DriveBank,'play' | 'hold'>
  glass:PeriodicWave, reed:PeriodicWave
  duckMusic:(time:number, depthDb:number, hold:number, release:number)=>void
  note:(out:AudioNode, t:number, voice:OscillatorType|PeriodicWave, pitch:number, length:number, gain:number, pan?:number, attack?:number, endPitch?:number, glide?:number)=>void
  burst:(out:AudioNode, t:number, pitch:number, q:number, length:number, gain:number, pan?:number, attack?:number)=>void
}
/** Pitch of the throat in hertz, weight of the low end, and how much it hisses. */
interface Throat { tone:number, body:number, hiss:number }
const usual:Throat = {tone:92, body:1, hiss:.8}
const throats:Partial<Record<Car['id'], Throat>> = {
  volvo:{tone:70, body:1.15, hiss:.55}, corolla:{tone:128, body:.75, hiss:1}, cx3:{tone:164, body:.65, hiss:1.1}, lancer:{tone:98, body:1, hiss:.9},
  rover:{tone:56, body:1.25, hiss:.45}, toggi:{tone:62, body:1.2, hiss:.5}, motorbike:{tone:138, body:.85, hiss:.95}, lundi:{tone:112, body:.9, hiss:.95},
  massey:{tone:48, body:1.35, hiss:.4}, 'massey-rally':{tone:54, body:1.3, hiss:.5}, 'massey-rod':{tone:58, body:1.35, hiss:.55}, 'massey-super':{tone:66, body:1.3, hiss:.65}, 'massey-max':{tone:84, body:1.2, hiss:.9},
}

interface Roar { gas:GainNode, band:BiquadFilterNode, low:GainNode, throat:OscillatorNode, sources:AudioScheduledSourceNode[] }

export class NitroSound {
  private roar?:Roar
  private flame?:Held
  private readonly how:Throat

  constructor(private readonly s:NitroStudio, private readonly out:AudioNode, id:Car['id'], private readonly random = Math.random) {
    this.how = throats[id] ?? usual
  }

  /** Called every frame with what the burn told this frame. push: 1 behind an open bottle at speed, less behind a pad or a slide that pays out. */
  update(t:number, news:NitroNews, burn:NitroBurn, push = 1) {
    const {s, out} = this
    if (news === 'lit') this.light(t)
    else if (news === 'step') this.climb(t, burn.step)
    else if (news === 'out') this.last(t, burn.out, burn.age)
    if (burn.flowing) this.flame ??= s.drive?.hold(out, 'roar')
    // As loud as the engine at an even cruise, not over it.
    this.flame?.level(burn.flowing ? push * (.48 + .12 * burn.heat) : 0, t, burn.flowing ? .06 : .045)
    if (!burn.on) return
    const {roar} = this
    if (roar) {
      const {heat, flowing} = burn, level = flowing ? 1 : .16
      roar.gas.gain.setTargetAtTime(level * (.07 + .17 * heat) * this.how.hiss * (s.drive ? .2 : 1), t, flowing ? .03 : .015)
      roar.low.gain.setTargetAtTime(level * (.05 + .13 * heat) * this.how.body, t, flowing ? .03 : .015)
      roar.band.frequency.setTargetAtTime(420 + 900 * heat, t, .07)
      roar.throat.frequency.setTargetAtTime(this.how.tone * (.86 + .62 * heat), t, .09)
    }
  }

  private light(t:number) {
    // With the drawn strips at hand the flame brings its own bang. No tone in
    // either: one that fell from 394 to 131 Hz went with every press.
    if (!this.s.drive) this.bang(t)
    this.start(t)
  }

  private bang(t:number) {
    const {s, out, how} = this
    s.burst(out, t, 210, .5, .34, .95 * how.body, 0, .003)
    s.burst(out, t, 1500, .6, .20, .55, -.12, .001)
    s.note(out, t, 'sine', 132, .2, .62 * how.body, 0, .003, 31)
    s.burst(out, t + .05, 1600, .7, .5, .3 * how.hiss, .22, .05)
    s.duckMusic(t, 9, .10, .55)
  }

  private climb(t:number, step:number) {
    const {s, out, how} = this, more = step === 3 ? 1 : .68
    s.burst(out, t, 260, .5, .30, .46 * how.body * more, 0, .006)
    s.note(out, t, 'sine', 118, .2, .30 * how.body * more, 0, .006, 36)
    s.burst(out, t + .02, 900, .7, .4, .14 * more * how.hiss, -.2, .05)
    s.duckMusic(t, 6 * more, .07, .40)
  }

  private last(t:number, size:number, burned:number) {
    const {s, out, how} = this, strip = !!s.drive && burned > .35
    this.stop(t)
    if (strip) s.drive!.play(out, t, 'flameout', .55 + .45 * size, 0, how.tone < 70 ? .86 : 1)
    // It coughs, three to six pops that get farther apart, and falls silent.
    let at = t + (strip ? .16 : .02)
    for (let i = 0, n = 2 + Math.round(4 * size); i < n; i++) {
      const fade = (1 - .55 * i / n) * (strip ? .45 : 1)
      s.burst(out, at, 340 + 380 * this.random(), .7, .13, .62 * size * fade, .5 * (this.random() - .5), .001)
      s.note(out, at, 'sine', Math.min(230, how.tone * 1.9), .16, .36 * size * fade * how.body, 0, .002, how.tone * .5)
      at += .055 + .05 * i + .03 * this.random()
    }
    if (size > .5) s.duckMusic(t, 4, .05, .35)
  }

  private start(t:number) {
    const {s:{ctx, noise}, out, how} = this
    if (!ctx || !noise || typeof GainNode === 'undefined') return
    this.stop(t)
    const gas = new GainNode(ctx, {gain:0}), low = new GainNode(ctx, {gain:0}), band = new BiquadFilterNode(ctx, {type:'bandpass', frequency:520, Q:.55}), floor = new BiquadFilterNode(ctx, {type:'lowpass', frequency:170, Q:.8})
    const hiss = new AudioBufferSourceNode(ctx, {buffer:noise, loop:true, playbackRate:.92}), rumble = new AudioBufferSourceNode(ctx, {buffer:noise, loop:true, playbackRate:.31})
    const throat = new OscillatorNode(ctx, {frequency:how.tone * .9})
    throat.setPeriodicWave(this.s.reed)
    const voice = new GainNode(ctx, {gain:.42})
    hiss.connect(band).connect(gas).connect(out)
    rumble.connect(floor).connect(low).connect(out)
    // Felt more than heard: its harmonics up to 1200 Hz were a buzzer.
    throat.connect(voice).connect(new BiquadFilterNode(ctx, {type:'lowpass', frequency:190, Q:.6})).connect(low)
    hiss.start(t, this.random())
    rumble.start(t, this.random())
    throat.start(t)
    this.roar = {gas, band, low, throat, sources:[hiss, rumble, throat]}
  }

  /** Nobody listens any more. */
  end(t:number) {
    this.stop(t)
    this.flame?.stop(t + .25)
    this.flame = undefined
  }

  /** The roar falls silent. */
  stop(t:number) {
    const {roar} = this
    if (!roar) return
    roar.gas.gain.setTargetAtTime(0, t, .05)
    roar.low.gain.setTargetAtTime(0, t, .06)
    for (const source of roar.sources) source.stop(t + .5)
    this.roar = undefined
  }
}
