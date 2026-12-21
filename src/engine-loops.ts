// Short loops baked from the engine itself, for hosts that cannot run it on the
// audio thread: an older WebView, or a page that is not a secure context.
import { EngineCore } from './engine-core-worklet.js'
import { engineSpecs, type EngineSpec, type EngineVoice } from './engine-specs'
import { clamp, type Studio } from './sound-studio'

const spec = (voice: EngineVoice): EngineSpec => engineSpecs[voice]
// revs: 0 at idle to 1 at the red line.
const crankAt = ({idle, red}: EngineSpec, revs: number) => idle + revs * (red - idle)

export function engineLoop(voice: EngineVoice, revs: number) {
  const rate = 24000, warmup = 6000, blend = 1200, engine = spec(voice)
  // Just off the limiter. Missed firings are scheduled at the actual crank
  // speed instead of repeating with the loop.
  const reference = Math.min(.98, revs), rpm = crankAt(engine, reference)
  // A whole number of cycles, so the end meets the beginning in step.
  const cycle = rate * (engine.twoStroke ? 60 : 120) / rpm
  const size = Math.round(Math.ceil(.55 * rate / cycle) * cycle)
  const left = new Float32Array(warmup + size + blend), right = left.slice()
  new EngineCore(rate, engine).render(left, right, 900 + 6300 * reference, revs > 0 ? .86 : 0, 0, 0)
  for (const data of [left, right]) for (let i = 0; i < blend; i++) {
    const k = i / blend, at = warmup + i
    data[at] = data[at + size] * (1 - k) + data[at] * k
  }
  return {rate, size, rpm, channels: [left.subarray(warmup, warmup + size), right.subarray(warmup, warmup + size)]}
}

type Clip = {buffer: AudioBuffer, rpm: number, level: number}
const clips = new WeakMap<BaseAudioContext, Map<string, Clip>>()
function clip(ctx: BaseAudioContext, voice: EngineVoice, revs: number) {
  let known = clips.get(ctx)
  if (!known) clips.set(ctx, known = new Map())
  const key = voice + revs
  let made = known.get(key)
  if (!made) {
    const {rate, size, rpm, channels} = engineLoop(voice, revs), buffer = ctx.createBuffer(2, size, rate)
    channels.forEach((data, c) => buffer.getChannelData(c).set(data))
    // One speed can sit on a resonance. Bring every loop to the same loudness.
    const level = .09 / Math.sqrt(channels[0].reduce((sum, v) => sum + v * v, 1e-9) / size)
    known.set(key, made = {buffer, rpm, level})
  }
  return made
}
const steps = [0, .25, .5, .75, 1], passing = .6

/** Bakes every loop a drive needs, while the race loads. */
export function prepareLoops(ctx: BaseAudioContext, own: EngineVoice, others: readonly EngineVoice[]) {
  for (const revs of steps) clip(ctx, own, revs)
  for (const voice of others) clip(ctx, voice, passing)
}

/** The player's engine as five loops that cross-fade with the revs. */
export class BackupMotor {
  private readonly layers: {loop: AudioBufferSourceNode, gain: AudioParam, rpm: number}[] = []
  private readonly throat: BiquadFilterNode
  private readonly limiter: AudioParam
  private nextMiss = 0
  private seed: number
  constructor(s: Pick<Studio, 'ctx' | 'bus'>, out: AudioNode, private readonly voice: EngineVoice) {
    this.seed = spec(voice).seed
    // Two layers sound at once between the steps, so each is a little quieter.
    const pipe = s.bus(out, 0.62)
    this.limiter = pipe.gain
    this.throat = new BiquadFilterNode(s.ctx, {type: 'peaking', frequency: 1150, Q: .73})
    this.throat.connect(pipe)
    for (const revs of steps) {
      const {buffer, rpm} = clip(s.ctx, voice, revs)
      const loop = new AudioBufferSourceNode(s.ctx, {buffer, loop: true}), gain = s.bus(this.throat, 0)
      loop.connect(gain)
      this.layers.push({loop, gain: gain.gain, rpm})
    }
    for (const layer of this.layers) layer.loop.start()
  }
  // revs and load from 0 to 1.
  update(t: number, revs: number, load: number, cut: number, boost = 0) {
    const engine = spec(this.voice), rpm = crankAt(engine, revs), opening = load * (1 - cut)
    // A closed throttle loses the bark. The bottle brings it forward.
    this.throat.gain.setTargetAtTime(3 * boost - 7 * (1 - opening) * Math.min(1, 2 * revs), t, .047)
    this.throat.frequency.setTargetAtTime(700 + 700 * revs + 350 * opening, t, .039)
    if (revs > .993 && opening > .85) {
      const tick = 120 / (rpm * engine.fire.length)
      this.nextMiss = Math.max(this.nextMiss, t)
      while (this.nextMiss < t + .04) {
        this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
        this.limiter.setTargetAtTime(0.39, this.nextMiss, .0008)
        this.limiter.setTargetAtTime(0.62, this.nextMiss + tick, .0015)
        this.nextMiss += tick * (11 + this.seed % 6)
      }
    }
    this.layers.forEach(({loop, gain, rpm: base}, i) => {
      const level = (i ? .36 + .72 * load : 1) * (1 - 0.9 * cut)
      gain.setTargetAtTime(level * Math.sqrt(Math.max(0, 1 - Math.abs(4 * revs - i))), t, .022)
      loop.playbackRate.setTargetAtTime(clamp(rpm / base / 2.5) * 2.5 || .35, t, .025)
    })
  }
  stop(at: number) { for (const {loop} of this.layers) loop.stop(at) }
}

// How loud a car is at a distance in metres: 10 dB less at 30 m than at 8 m.
// The pack processor uses the same rule.
export const nearness = (away: number) => (6 / Math.max(4, away)) ** .87

/** One other car as a loop behind the delay of its distance. */
export class LoopVoice {
  private source?: AudioBufferSourceNode
  private voice?: EngineVoice
  private base = 1
  private level = 1
  private freshUntil = 0
  private readonly gain: GainNode
  private readonly tone: BiquadFilterNode
  private readonly way: DelayNode
  private readonly pan: StereoPannerNode
  constructor(private readonly ctx: BaseAudioContext, out: AudioNode) {
    this.tone = new BiquadFilterNode(ctx, {type: 'lowpass', frequency: 1500})
    this.way = new DelayNode(ctx, {maxDelayTime: .7})
    this.gain = new GainNode(ctx, {gain: 0})
    this.pan = new StereoPannerNode(ctx)
    this.tone.connect(this.way).connect(this.gain).connect(this.pan).connect(out)
  }
  play(voice: EngineVoice, t: number) {
    this.source?.stop(t + .03)
    const {buffer, rpm, level} = clip(this.ctx, voice, passing)
    this.voice = voice
    this.base = rpm
    this.level = level
    this.source = new AudioBufferSourceNode(this.ctx, {buffer, loop: true})
    this.source.connect(this.tone)
    // The delay jumps to the new car in the 30 ms of silence between the two.
    this.gain.gain.setTargetAtTime(0, t, .006)
    this.source.start(t + .03)
    this.freshUntil = t + .03
  }
  // rpm is the simulation's. gap is metres ahead, side metres to the right.
  move(t: number, rpm: number, load: number, gap: number, side: number, hidden: number) {
    if (!this.voice || !this.source) return
    const away = Math.hypot(gap, side), at = Math.max(t, this.freshUntil), delay = Math.min(.69, 1.3 * away / 343)
    if (t < this.freshUntil) this.way.delayTime.setValueAtTime(delay, at)
    else this.way.delayTime.setTargetAtTime(delay, at, .04)
    this.source.playbackRate.setTargetAtTime(clamp(crankAt(spec(this.voice), (rpm - 900) / 6300) / this.base / 2.5) * 2.5, at, .03)
    this.tone.frequency.setTargetAtTime((700 + 5200 * load) * (1 - .75 * hidden) / (1 + away / 70), at, .05)
    this.pan.pan.setTargetAtTime(clamp(.5 + side / (away * .73 + 1) / 2) * 1.8 - .9, at, .03)
    this.gain.gain.setTargetAtTime(rpm < 300 ? 0 : 0.56 * this.level * nearness(away) * (.25 + .75 * load) * (1 - .55 * hidden), at, .04)
  }
  rest(t: number) {
    this.gain.gain.setTargetAtTime(0, t, .03)
    this.source?.stop(t + .25)
    this.source = this.voice = undefined
  }
  stop(at: number) {
    this.source?.stop(at)
    this.source = undefined
  }
}
