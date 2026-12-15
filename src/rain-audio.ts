import type { Race } from './race'
import type { TrackFrame } from './types'

// Generate the resonances once, then scatter them in stereo. The roof has
// a short hollow ring. Water hitting glass makes a finer, brighter tick.
// The tail of any impact crossing the end wraps into the start of the loop.
export function patter(left: Float32Array, right: Float32Array, rate: number, glass: boolean) {
  let seed = glass ? 4517 : 624
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
  const drops = Array.from({length: 13}, () => {
    const hz = glass ? 1220 + 1650 * random() : 340 + 780 * random()
    const duration = (glass ? .005 : .009) * (1 + random())
    const hit = new Float32Array(Math.round(duration * rate))
    let splash = 0
    for (let i = 0; i < hit.length; i++) {
      const a = 1 - i / hit.length
      const phase = i * hz * 2 * Math.PI / rate
      splash += (random() * 2 - 1 - splash) * (glass ? .76 : .48)
      hit[i] = a * a * a * (.63 * Math.sin(phase) + .26 * Math.sin(phase * 1.54) + splash * a)
    }
    return hit
  })
  const interval = rate * (glass ? .0065 : .0105)
  for (let i = 0; i < left.length; i += 1 + Math.floor(interval * random())) {
    const hit = drops[Math.floor(random() * drops.length)]
    const level = .065 + .48 * random() ** 3
    const side = .03 + .94 * random()
    const l = level * Math.sqrt(1 - side), r = level * Math.sqrt(side)
    for (let j = 0; j < hit.length; j++) {
      const k = (i + j) % left.length
      left[k] += l * hit[j]
      right[k] += r * hit[j]
    }
  }
}

export function rainBuffers(ctx: BaseAudioContext) {
  // Stagger the loop lengths and vary the windscreen rate independently.
  const layer = (glass: boolean) => {
    const rate = 24000
    const b = ctx.createBuffer(2, rate * (glass ? 3.67 : 4.91), rate)
    patter(b.getChannelData(0), b.getChannelData(1), rate, glass)
    return b
  }
  return { roof: layer(false), glass: layer(true) }
}

const smooth = (param: AudioParam, level: number, time: number) =>
  param.setTargetAtTime(level, time, .14)

export class RainSound {
  private readonly roof: GainNode
  private readonly glass: GainNode
  private readonly wind: GainNode
  private readonly side: StereoPannerNode
  private readonly air: BiquadFilterNode
  private readonly screen: AudioBufferSourceNode
  private readonly bus: GainNode
  private readonly sources: AudioBufferSourceNode[] = []
  private frame?: TrackFrame
  private next = 0
  private outside = false

  constructor(private readonly ctx: AudioContext, out: GainNode, noise: AudioBuffer,
              drops: ReturnType<typeof rainBuffers>) {
    this.bus = new GainNode(ctx, {gain: 0})
    this.bus.connect(out)
    const layer = () => new GainNode(ctx, {gain: 0})
    const source = (buffer: AudioBuffer, target: AudioNode) => {
      const src = new AudioBufferSourceNode(ctx, {buffer, loop: true})
      src.connect(target)
      src.start(ctx.currentTime)
      this.sources.push(src)
      return src
    }
    this.roof = layer()
    this.roof.connect(this.bus)
    source(drops.roof, this.roof)
    this.glass = layer()
    this.glass.connect(this.bus)
    this.screen = source(drops.glass, this.glass)
    this.wind = layer()
    this.air = new BiquadFilterNode(ctx, {type: 'bandpass', frequency: 900, Q: .53})
    this.side = new StereoPannerNode(ctx)
    this.air.connect(this.side).connect(this.wind).connect(this.bus)
    source(noise, this.air).playbackRate.value = .83
  }

  mode(scene: 'race' | 'photo' | 'finish') {
    this.outside = scene !== 'race'
    this.next = 0
    const t = this.ctx.currentTime
    smooth(this.bus.gain, scene === 'finish' ? .46 : 1, t)
    // The replay has no driving updates. Leave diffuse outdoor rain under
    // the results score, without freezing the last high-speed rush in place.
    if (this.outside) this.levels(t, 0, .83, 0, false)
  }

  update(race: Race) {
    const t = this.ctx.currentTime
    if (this.outside || t < this.next) return
    this.next = t + .096
    const p = race.player
    this.frame = race.track.at(p.distance, this.frame)
    const {forward, right} = this.frame
    // Mean horizontal fall velocity in rain.ts is (-5.55, -2.345) m/s.
    // A turn into the wind drives more water into the screen. Match the
    // gust timing in Landscape without needing another terrain query.
    const head = 5.55 * forward.x + 2.345 * forward.z
    const side = 5.55 * right.x + 2.345 * right.z
    const phase = t + race.track.seed
    const intensity = .86 + .11 * Math.sin(.73 * phase) + .09 * Math.sin(1.19 * phase)
    const pace = Math.max(0, Math.min(1, (p.speed + head) / 76))
    const id = p.car.id
    const open = id === 'motorbike' || id === 'massey' || id === 'massey-rod' || id === 'massey-super'
    this.levels(t, pace, intensity, side * .055, open)
  }

  private levels(t: number, pace: number, intensity: number, side: number, open: boolean) {
    // On the three open builds the exposed visor and mudguards catch
    // fewer drops, and the wet breeze is more apparent than the patter.
    smooth(this.roof.gain, intensity * (this.outside ? .125 : open ? .08 : .31), t)
    smooth(this.glass.gain, intensity * (.14 + .38 * pace) * (open ? .53 : 1), t)
    smooth(this.screen.playbackRate, .86 + .33 * pace + .09 * intensity, t)
    smooth(this.air.frequency, 790 + 1190 * pace, t)
    smooth(this.wind.gain, intensity * (.069 + .10 * pace) * (open ? 1.25 : 1), t)
    smooth(this.side.pan, side, t)
  }

  stop() {
    const t = this.ctx.currentTime
    this.bus.gain.setTargetAtTime(0, t, .035)
    for (const src of this.sources) src.stop(t + .25)
  }
}
