import { asked, bubbles } from './ambience-beds'
import { gustAt } from './gusts'
import type { Race } from './race'
import { addAround, Band, rng } from './sound-kernel'
import type { Car, TrackFrame } from './types'

// Hundreds of different drops, scattered in stereo: with thirteen, the rain sang
// on the few notes they had. The roof has a short hollow ring. Water hitting
// glass makes a finer, brighter tick.
// The tail of any impact crossing the end wraps into the start of the loop.
export function patter(left: Float32Array, right: Float32Array, rate: number, glass: boolean) {
  let seed = glass ? 4517 : 624
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
  const drops = asked(() => {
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
    const hit = drops(Math.floor(random() * 160))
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

const spread = (left: Float32Array, right: Float32Array, at: number, hit: ArrayLike<number>, level: number, side: number) => {
  addAround(left, at, hit, level * Math.sqrt(1 - side))
  addAround(right, at, hit, level * Math.sqrt(side))
}

// Thin sheet over an old Land Rover: every drop rings the panel it lands on, at
// the panel's own notes, and the big ones boom. The higher the note the sooner
// it is gone, or the roof would sing.
export function tinRoof(left: Float32Array, right: Float32Array, rate: number) {
  const random = rng(911)
  const panels = asked(() => {
    const hz = 280 + 620 * random(), ring = Math.min(.026, 9 / hz), hit = new Float32Array(Math.round(rate * .05))
    let tick = 0
    for (let k = 0; k < hit.length; k++) {
      const t = k / rate
      tick += ((random() * 2 - 1) - tick) * .6
      hit[k] = Math.min(1, k / 8) * (.6 * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / ring) + .42 * Math.sin(2 * Math.PI * hz * 2.76 * t) * Math.exp(-t / .004) +
        .24 * Math.sin(2 * Math.PI * hz * 5.4 * t) * Math.exp(-t / .004) + .5 * tick * Math.exp(-t / .0016))
    }
    return hit
  })
  for (let i = 0; i < left.length; i += 1 + Math.floor(rate * .0105 * random()))
    spread(left, right, i, panels(Math.floor(random() * 96)), .05 + .42 * random() ** 3.4, .08 + .84 * random())
}

// A jacket hood on the bike and the open tractors: soft, dull and right at the
// ears, so each drop belongs to one of them.
export function hood(left: Float32Array, right: Float32Array, rate: number) {
  const random = rng(1723)
  const pats = asked(() => {
    const hit = new Float32Array(Math.round(rate * .016)), cloth = new Band(rate, 380 + 520 * random(), .9), felt = new Band(rate, 1300)
    for (let k = 0; k < hit.length; k++) { cloth.step(random() * 2 - 1); hit[k] = felt.step(cloth.band) * Math.exp(-k / rate / .0042) * Math.min(1, k / 20) * 2.1 }
    return hit
  })
  for (let i = 0; i < left.length; i += 1 + Math.floor(rate * .019 * random()))
    spread(left, right, i, pats(Math.floor(random() * 120)), .1 + .7 * random() ** 2.6, random() < .5 ? .04 + .2 * random() : .76 + .2 * random())
}

// Drops that land in standing water. Each one pulls down an air bubble, and the
// bubble rings at 3.26 over its radius.
export function puddles(left: Float32Array, right: Float32Array, rate: number) {
  const random = rng(3301), drops = bubbles(rate, random)
  for (let i = 0; i < left.length; i += 1 + Math.floor(rate * .03 * random()))
    spread(left, right, i, drops(.0009 * 2 ** (1.9 * random() ** 1.5)), .05 + .4 * random() ** 3, .04 + .92 * random())
}

// One sweep over and one back in 1.25 s, which is .8 a second: wet rubber that
// squeaks a little at the turn, and the arm settling at each end.
export const wiperSeconds = 1.25
export function wipers(left: Float32Array, right: Float32Array, rate: number) {
  const random = rng(5077), half = wiperSeconds / 2, rubber = new Band(rate, 900, 1.1), water = new Band(rate, 3400, .7)
  for (let i = 0; i < left.length; i++) {
    const t = i / rate, back = t >= half, u = (t - (back ? half : 0)) / (half * .82), x = random() * 2 - 1
    if (i % 32 === 0) rubber.tune(620 + 620 * Math.sin(Math.PI * Math.min(1, u)) + (back ? 130 : 0))
    rubber.step(x)
    water.step(x)
    if (u >= 1) continue
    const swing = Math.sin(Math.PI * u) ** .7, y = (rubber.band * .5 + water.band * .16) * swing * (back ? .8 : 1)
    const side = back ? .75 - .5 * u : .25 + .5 * u
    left[i] += y * Math.sqrt(1 - side)
    right[i] += y * Math.sqrt(side)
  }
  for (const [at, side] of [[half * .84, .72], [half * 1.84, .28]]) {
    const clunk = new Float32Array(Math.round(rate * .05))
    for (let k = 0; k < clunk.length; k++) clunk[k] = Math.sin(2 * Math.PI * 148 * k / rate) * Math.exp(-k / rate / .009) * Math.min(1, k / 30)
    spread(left, right, at * rate, clunk, .5, side)
  }
}

export type Roof = 'car' | 'tin' | 'hood'
const bare: readonly Car['id'][] = ['motorbike', 'massey', 'massey-rod', 'massey-super']
export const roofOf = (id: Car['id']): Roof => bare.includes(id) ? 'hood' : id === 'rover' ? 'tin' : 'car'
// The tractors and the bike have no wipers to speak of.
export const hasWipers = (id: Car['id']) => id !== 'motorbike' && !id.startsWith('massey')

export function rainBuffers(ctx: BaseAudioContext) {
  // Stagger the loop lengths and vary the windscreen rate independently.
  const layer = (seconds: number, fill: (left: Float32Array, right: Float32Array, rate: number) => void) => {
    const rate = 24000
    const b = ctx.createBuffer(2, rate * seconds, rate)
    fill(b.getChannelData(0), b.getChannelData(1), rate)
    return b
  }
  return {
    roof: layer(4.91, (l, r, rate) => patter(l, r, rate, false)), glass: layer(3.67, (l, r, rate) => patter(l, r, rate, true)),
    tin: layer(5.57, tinRoof), hood: layer(5.23, hood), puddles: layer(6.11, puddles), wipers: layer(wiperSeconds, wipers),
  }
}

const smooth = (param: AudioParam, level: number, time: number) =>
  param.setTargetAtTime(level, time, .14)

export class RainSound {
  private readonly roofs: Readonly<Record<Roof, GainNode>>
  private readonly pools: GainNode
  private readonly blades: GainNode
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
  private roof: Roof = 'car'
  private wiping = false
  // 0 to 1, from src/space-zones.ts: no rain falls in a tunnel.
  shelter = 0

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
    const loop = (buffer: AudioBuffer) => {
      const gain = layer()
      gain.connect(this.bus)
      source(buffer, gain)
      return gain
    }
    this.roofs = {car: loop(drops.roof), tin: loop(drops.tin), hood: loop(drops.hood)}
    this.pools = loop(drops.puddles)
    this.blades = loop(drops.wipers)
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
    if (this.outside) this.levels(t, 0, .83, 0)
  }

  update(race: Race) {
    const t = this.ctx.currentTime
    if (this.outside || t < this.next) return
    this.next = t + .096
    const p = race.player
    this.frame = race.track.at(p.distance, this.frame)
    const {forward, right} = this.frame
    // Mean horizontal fall velocity in rain.ts is (-5.55, -2.345) m/s.
    // A turn into the wind drives more water into the screen. It is the same
    // gust that bends the grass.
    const head = 5.55 * forward.x + 2.345 * forward.z
    const side = 5.55 * right.x + 2.345 * right.z
    const pace = Math.max(0, Math.min(1, (p.speed + head) / 76))
    this.roof = roofOf(p.car.id)
    this.wiping = hasWipers(p.car.id)
    this.away(p.speed, t)
    this.levels(t, pace, this.force(t, race.track.seed), side * .055)
  }

  // Parked, or standing at a farm gate while somebody talks.
  still(seed = 0) { this.fly(0, seed, false) }

  // Rain is loud on a car that stands. Behind the wheel it is the world outside,
  // well under the engine and the road.
  private away(speed: number, t: number) {
    this.bus.gain.setTargetAtTime(1 - .78 * Math.max(0, Math.min(1, (Math.abs(speed) - 1) / 5)), t, .5)
  }

  // Under a canopy, in the air: no puddles and no blades.
  fly(speed: number, seed = 0, aloft = true) {
    const t = this.ctx.currentTime
    if (this.outside || t < this.next) return
    this.next = t + .096
    this.roof = 'car'
    this.wiping = false
    this.away(speed, t)
    this.levels(t, Math.min(1, speed / 60), this.force(t, seed), 0, aloft)
  }

  // How hard it pours, 1 to 0, as the shower goes over (src/sky-show.ts).
  private falling = 1
  set pour(shower: number) {
    if (Math.abs(shower - this.falling) < .01 && (shower || !this.falling)) return
    this.falling = shower
    if (this.outside) this.levels(this.ctx.currentTime, 0, .83, 0)
  }

  private force(t: number, seed: number) { return .74 + .34 * gustAt(t, seed) }

  private levels(t: number, pace: number, intensity: number, side: number, aloft = false) {
    const dry = 1 - this.shelter, open = this.roof === 'hood' && !this.outside, {falling} = this
    // The last drops are few before they are soft, and the wipers stop on a dry screen.
    intensity *= dry * falling ** 1.4
    // On the open builds the exposed visor and mudguards catch fewer drops, and
    // the wet breeze is more apparent than the patter.
    const loud = {car: this.outside ? .125 : .31, tin: .56, hood: .78}
    // Through tin and through cloth one hears the roof before the glass.
    const screen = this.outside || this.roof === 'car' ? 1 : open ? .3 : .6
    for (const kind of ['car', 'tin', 'hood'] as const)
      smooth(this.roofs[kind].gain, kind === (this.outside ? 'car' : this.roof) ? intensity * loud[kind] : 0, t)
    smooth(this.pools.gain, aloft ? 0 : intensity * (this.outside ? .3 : .16 * (1 - .7 * pace)), t)
    smooth(this.blades.gain, this.wiping && !this.outside && falling > .12 ? .13 * (.35 + .65 * dry) : 0, t)
    smooth(this.glass.gain, intensity * (.14 + .38 * pace) * screen, t)
    smooth(this.screen.playbackRate, .74 + .12 * falling + .33 * pace + .09 * intensity, t)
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
