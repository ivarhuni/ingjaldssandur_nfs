import { Deal, drawLayer, layerNames, layerRate, layerTakes, partsOf, recipeNames, rng, type LayerName, type Part, type Random, type RecipeName } from './impact-layers'

// Big moments are built from layers, each owning one job and one band: a tick,
// the body of both materials, a weight under them, debris and a valley tail.
// src/impact-layers.ts draws six takes of every layer once, at unlock. A crash
// in play picks one take of each, apart from the others, so no two are alike
// and none costs more than a handful of buffer sources.

export type ImpactKind = 'boom' | 'crash' | 'landing'
export type SetPieceKind = 'loop' | 'jump'
// pan: -1 left to 1 right. distance: metres from the listener.
// material: what was hit, when it is not another car.
export type ImpactPosition = Readonly<{pan?:number, distance?:number, material?:ImpactMaterial}>
export type ImpactMaterial = 'car' | 'fence' | 'steel' | 'hay' | 'tyre' | 'snow' | 'water'
export type ImpactSurface = 'gravel' | 'runway' | 'snow' | 'grass' | 'water' | 'deck'
// A caller's limits on an impact's music duck. duck false: no duck at all.
// ceilingDb: the deepest duck after the music fader's lift. releaseMax: s.
// delay: seconds before it sounds.
export type ImpactMix = Readonly<{duck?:boolean, ceilingDb?:number, releaseMax?:number, delay?:number}>

const clamp01 = (x:number) => Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0
const clampPan = (x:number) => Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0

// ---------------------------------------------------------------------------
// Playback decisions (pure, so the mix can be tested without Web Audio)

export type ImpactVoice = Readonly<{
  bake:BakeName, gain:number, pan:number, cutoff?:number
  // 0 to 1. A harder hit brings more layers and a sharper tick.
  level:number
  duckDb:number, hold:number, release:number
}>

// The loudest class of sound. An item warning still outranks it: the warning
// ducks the whole impact bus (warningDuck in mix-bus.ts), so the voice
// itself never changes for one. No intensity (0 or not a number) means
// silence: zero gain, no duck.
export function impactVoice(kind:ImpactKind, intensity:number, position:ImpactPosition = {},
                            surface:ImpactSurface = 'gravel'):ImpactVoice {
  const level = clamp01(intensity)
  const distance = Math.max(0, position.distance ?? 0)
  const near = 1 / (1 + distance / 25)
  const pan = clampPan(position.pan ?? 0)
  // Distant hits lose their top end first, as through air.
  const cutoff = distance > 0 ? 1200 + 18000 * near : undefined
  const gain = level > 0 ? (.3 + .7 * level) * near : 0
  const {material = 'car'} = position
  const bake:BakeName = kind === 'boom' ? level < .5 ? 'boom-small' : 'boom-large'
    : kind === 'landing' ? material === 'water' ? 'landing-water' : `landing-${surface}`
    : material === 'car' ? level < .55 ? 'crash-light' : 'crash-heavy' : `crash-${material}`
  const voice = {bake, gain, pan, cutoff, level}
  if (!gain) return {...voice, duckDb:0, hold:0, release:0}
  if (kind === 'boom') return {...voice, duckDb:(4 + 4 * level) * near, hold:.2 + .2 * level, release:.8 + .6 * level}
  if (kind === 'crash') return {...voice, duckDb:5 * level * near, hold:.1, release:.5}
  return {...voice, duckDb:(2 + 3 * level) * near, hold:.1, release:.5}
}

// A set piece's roar follows the car through it. The buffer stretches a
// little with the time spent inside, never far enough to sound pitched.
export function setPieceVoice(kind:SetPieceKind, seconds:number, strength:number) {
  const level = clamp01(strength)
  const length = kind === 'loop' ? loopSeconds : jumpSeconds
  const rate = Math.max(.75, Math.min(1.3, length / Math.max(.1, seconds || length)))
  return {bake:(kind === 'loop' ? 'whoosh-loop' : 'whoosh-jump') as BakeName, rate,
    gain:(.35 + .65 * level), duckDb:(kind === 'loop' ? 3 : 2.5) * level,
    hold:kind === 'loop' ? .7 * length / rate : .3, release:.6}
}

// ---------------------------------------------------------------------------
// Synthesis

type Color = 'white' | 'pink'
type Channels = Float32Array<ArrayBuffer>[]
type Sources = Readonly<{noise:Record<Color,Channels>, valley:Channels}>

// The two set pieces, a rush of air through a loop and one off a lip, are
// rendered whole by the browser. They share their noise and one valley response.
function sources(sampleRate:number, draw:Random):Sources {
  const length = Math.round(sampleRate * 2)
  const make = (fill:(d:Float32Array) => void) => [0, 1].map(() => {
    const d = new Float32Array(length)
    fill(d)
    return d
  })
  const white = make(d => { for (let i = 0; i < d.length; i++) d[i] = draw() * 2 - 1 })
  // Paul Kellet's refined pink filter.
  const pink = make(d => {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
    for (let i = 0; i < d.length; i++) {
      const w = draw() * 2 - 1
      b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852
      b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .11
      b6 = w * .115926
    }
  })
  return {noise:{white, pink}, valley:valleyResponse(sampleRate, 2.4, draw)}
}

// An outdoor valley: slap echoes off the slopes at 118, 262 and 431 ms, then a
// diffuse tail that darkens as the air absorbs its top end.
export function valleyResponse(sampleRate:number, seconds:number, draw:Random) {
  const n = Math.round(sampleRate * seconds)
  const taps = [[.118, .42, -.7], [.262, .3, .6], [.431, .17, -.35]]
  return [0, 1].map(c => {
    const d = new Float32Array(n)
    let lp = 0
    for (let i = 0; i < n; i++) {
      const t = i / sampleRate, k = .55 - .5 * Math.min(1, t / seconds)
      lp += k * ((draw() * 2 - 1) - lp)
      const fadeIn = Math.min(1, Math.max(0, (t - .018) / .04))
      d[i] = lp * Math.exp(-6.9 * t / seconds) * fadeIn * .32
    }
    for (const [at, g, side] of taps) {
      const start = Math.round(at * sampleRate * (1 + (c ? .013 : 0)))
      const gain = g * (c ? 1 + side : 1 - side) * .5, width = sampleRate * .006
      let l = 0
      for (let i = 0; i < width && start + i < n; i++) {
        l += .35 * ((draw() * 2 - 1) - l)
        d[start + i] += l * gain * (1 - i / width) * 2.2
      }
    }
    return d
  })
}

// The building blocks of every recipe, bound to one offline render.
class Layers {
  private readonly noise:Record<Color,AudioBuffer>
  // dry: straight to the output. send: through the valley response.
  readonly dry:GainNode
  readonly send:GainNode
  constructor(readonly ctx:OfflineAudioContext, readonly random:Random, made:Sources) {
    const buffer = (channels:Channels) => {
      const b = ctx.createBuffer(2, channels[0].length, ctx.sampleRate)
      channels.forEach((d, i) => b.copyToChannel(d, i))
      return b
    }
    this.noise = {white:buffer(made.noise.white), pink:buffer(made.noise.pink)}
    this.dry = new GainNode(ctx)
    this.dry.connect(ctx.destination)
    this.send = new GainNode(ctx)
    const valley = new ConvolverNode(ctx, {buffer:buffer(made.valley)})
    // Sub energy stays dry and tight.
    this.send.connect(valley).connect(new BiquadFilterNode(ctx, {type:'highpass', frequency:160}))
      .connect(new GainNode(ctx, {gain:.55})).connect(ctx.destination)
  }
  range(a:number, b:number) { return a + (b - a) * this.random() }
  gain(value = 0) { return new GainNode(this.ctx, {gain:value}) }
  pan(value:number) { return new StereoPannerNode(this.ctx, {pan:clampPan(value)}) }
  filter(type:BiquadFilterType, frequency:number, Q = Math.SQRT1_2) {
    return new BiquadFilterNode(this.ctx, {type, frequency, Q})
  }
  source(color:Color, t:number, length:number, rate = 1) {
    const s = new AudioBufferSourceNode(this.ctx, {buffer:this.noise[color], playbackRate:rate, loop:true})
    s.start(t, this.range(0, 1.9))
    s.stop(t + length + .05)
    return s
  }
  osc(type:OscillatorType, frequency:number, t:number, length:number) {
    const o = new OscillatorNode(this.ctx, {type, frequency})
    o.start(t)
    o.stop(t + length + .05)
    return o
  }
  // Linear attack, then an exponential fall to -60 dB over decay.
  perc(param:AudioParam, t:number, peak:number, attack:number, decay:number, hold = 0) {
    param.setValueAtTime(0, t)
    param.linearRampToValueAtTime(peak, t + attack)
    if (hold) param.setValueAtTime(peak, t + attack + hold)
    param.setTargetAtTime(0, t + attack + hold, decay / 6.9)
  }
  glide(param:AudioParam, t:number, from:number, to:number, length:number) {
    param.setValueAtTime(from, t)
    param.exponentialRampToValueAtTime(Math.max(1e-4, to), t + length)
  }
  // A sine with a falling pitch.
  thump(out:AudioNode, t:number, o:{f0:number, f1:number, drop:number, peak:number, decay:number, attack?:number}) {
    const attack = o.attack ?? .002
    const osc = this.osc('sine', o.f0, t, attack + o.decay + .1)
    this.glide(osc.frequency, t, o.f0, o.f1, o.drop)
    const v = this.gain()
    this.perc(v.gain, t, o.peak, attack, o.decay)
    osc.connect(v).connect(out)
  }
  // Filtered noise with an envelope and an optional filter sweep.
  hiss(out:AudioNode, t:number, o:{color?:Color, type?:BiquadFilterType, f:number, Q?:number, peak:number,
       attack?:number, decay:number, hold?:number, rate?:number, f1?:number, sweep?:number}) {
    const attack = o.attack ?? .002, hold = o.hold ?? 0
    const s = this.source(o.color ?? 'white', t, attack + hold + o.decay + .1, o.rate ?? 1)
    const f = this.filter(o.type ?? 'bandpass', o.f, o.Q ?? .8), v = this.gain()
    if (o.f1) this.glide(f.frequency, t, o.f, o.f1, o.sweep ?? attack + hold + o.decay)
    this.perc(v.gain, t, o.peak, attack, o.decay, hold)
    s.connect(f).connect(v).connect(out)
  }
  // A source moving along [time, x, y, z] waypoints around the listener.
  mover(out:AudioNode, t:number, path:number[][]) {
    const [, x, y, z] = path[0]
    const p = new PannerNode(this.ctx, {panningModel:'equalpower', distanceModel:'inverse', refDistance:2,
      rolloffFactor:1.1, positionX:x, positionY:y, positionZ:z})
    for (const [at, px, py, pz] of path.slice(1)) {
      p.positionX.linearRampToValueAtTime(px, t + at)
      p.positionY.linearRampToValueAtTime(py, t + at)
      p.positionZ.linearRampToValueAtTime(pz, t + at)
    }
    p.connect(out)
    return p
  }
}

const loopSeconds = 3.6
const jumpSeconds = 1.1

// Air roaring round the car through the loop: left-front, overhead,
// right-behind. A body-wind whistle, G-force swells at entry and exit and a
// reversed cymbal into the crown. The track's own loop bells stay on top.
function loopWhoosh(g:Layers) {
  const t = .005, dur = loopSeconds, fx = g.gain(.9)
  fx.connect(g.dry)
  const roar = g.gain()
  roar.connect(g.mover(fx, t, [[0, -3, 0, -2], [dur * .5, 0, 4, 0], [dur, 3, 0, 2]]))
  const bp = g.filter('bandpass', 220, 1.3)
  bp.frequency.setValueAtTime(220, t)
  bp.frequency.exponentialRampToValueAtTime(1600, t + dur * .55)
  bp.frequency.exponentialRampToValueAtTime(320, t + dur)
  roar.gain.setValueAtTime(0, t)
  roar.gain.linearRampToValueAtTime(.95, t + dur * .55)
  roar.gain.linearRampToValueAtTime(0, t + dur + .2)
  g.source('pink', t, dur + .4).connect(bp).connect(roar)
  const air = g.gain()
  air.gain.setValueAtTime(0, t)
  air.gain.linearRampToValueAtTime(.25, t + dur * .55)
  air.gain.linearRampToValueAtTime(0, t + dur)
  g.source('white', t, dur + .4).connect(g.filter('highpass', 5000)).connect(air).connect(roar)
  const whistle = g.osc('triangle', 480, t, dur + .2), level = g.gain()
  whistle.frequency.setValueAtTime(480, t)
  whistle.frequency.exponentialRampToValueAtTime(900, t + dur * .5)
  whistle.frequency.exponentialRampToValueAtTime(400, t + dur)
  level.gain.setValueAtTime(0, t)
  level.gain.linearRampToValueAtTime(.045, t + dur * .5)
  level.gain.linearRampToValueAtTime(0, t + dur)
  whistle.connect(level).connect(roar)
  g.thump(g.dry, t, {f0:60, f1:42, drop:.4, peak:.55, decay:.7, attack:.12})
  g.thump(g.dry, t + dur * .92, {f0:70, f1:40, drop:.3, peak:.45, decay:.5, attack:.05})
  const crown = g.gain()
  crown.connect(fx)
  crown.connect(g.gain(.6)).connect(g.send)
  g.hiss(crown, t + dur * .5 - .45, {type:'highpass', f:6000, peak:.22, attack:.45, decay:.02})
}

// Takeoff: the pressure front rising past the windscreen, air opening under
// the wheel arches and a soft lift in the low end.
function jumpWhoosh(g:Layers) {
  const t = .005, fx = g.gain(.9)
  fx.connect(g.dry)
  fx.connect(g.gain(.35)).connect(g.send)
  g.hiss(fx, t, {color:'pink', f:300, f1:2200, sweep:.45, Q:1.2, peak:.75, attack:.06, decay:.7, hold:.1})
  g.hiss(fx, t + .05, {type:'highpass', f:4200, peak:.18, attack:.25, decay:.5})
  const whistle = g.osc('triangle', 420, t, jumpSeconds), level = g.gain()
  whistle.frequency.setValueAtTime(420, t)
  whistle.frequency.exponentialRampToValueAtTime(820, t + .5)
  level.gain.setValueAtTime(0, t)
  level.gain.linearRampToValueAtTime(.05, t + .3)
  level.gain.linearRampToValueAtTime(0, t + jumpSeconds - .1)
  whistle.connect(level).connect(g.pan(.15)).connect(fx)
  g.thump(g.dry, t, {f0:72, f1:46, drop:.3, peak:.4, decay:.5, attack:.06})
}

const whooshes = {
  'whoosh-loop': {seconds:loopSeconds + 2, recipe:loopWhoosh},
  'whoosh-jump': {seconds:jumpSeconds + 1.6, recipe:jumpWhoosh},
} as const
type WhooshName = keyof typeof whooshes
export type BakeName = RecipeName | WhooshName
const whooshNames = Object.keys(whooshes) as WhooshName[]
export const bakeNames:readonly BakeName[] = [...recipeNames, ...whooshNames]

// ---------------------------------------------------------------------------
// The kit: baked layers and their playback

type Live = {sources:AudioBufferSourceNode[], level:GainNode, end:number}
type Clip = LayerName | WhooshName

// One fixed rate whatever the device runs at, and a third of it for the layers
// that have no top. Buffer sources resample on playback.
const bakeRate = 48000
const yieldFrame = () => new Promise<void>(done => setTimeout(done, 0))

// One take at a time with a breath between them, so the menu keeps its frames.
// Each take draws from its own seeded stream: takes differ, sessions do not.
// Shared by every kit in the page.
const bakedBySeed = new Map<number,Promise<Map<Clip,AudioBuffer[]>>>()
function bakeAll(seed:number) {
  let baking = bakedBySeed.get(seed)
  if (!baking) bakedBySeed.set(seed, baking = (async () => {
    const out = new Map<Clip,AudioBuffer[]>()
    for (const name of layerNames) {
      const list:AudioBuffer[] = [], sampleRate = layerRate(name)
      for (let take = 0; take < layerTakes; take++) {
        await yieldFrame()
        const data = drawLayer(name, take, seed)
        const buffer = new AudioBuffer({length:data.length, numberOfChannels:1, sampleRate})
        buffer.copyToChannel(data, 0)
        list.push(buffer)
      }
      out.set(name, list)
    }
    const made = sources(bakeRate, rng(seed))
    let n = 0
    for (const name of whooshNames) {
      const {seconds, recipe} = whooshes[name], list:AudioBuffer[] = []
      for (let take = 0; take < 2; take++) {
        await yieldFrame()
        const ctx = new OfflineAudioContext(2, Math.round(seconds * bakeRate), bakeRate)
        recipe(new Layers(ctx, rng(seed + ++n * 7919), made))
        list.push(await ctx.startRendering())
      }
      out.set(name, list)
    }
    return out
  })())
  return baking
}

import { fadeVoice, priority, type VoicePool } from './voice-pool'

export class ImpactKit {
  private readonly buffers = new Map<Clip,AudioBuffer[]>()
  private readonly deal = new Deal()
  private live:Live[] = []
  readonly ready:Promise<boolean>
  // A live room for every impact. With one set, the valley tail that is drawn
  // into the hits stays out of them.
  room?:AudioNode

  constructor(private readonly ctx:BaseAudioContext, seed = 0x5a17d, private readonly voices = 8, private readonly pool?: VoicePool) {
    this.ready = typeof OfflineAudioContext === 'undefined' ? Promise.resolve(false)
      : bakeAll(seed).then(baked => {
        for (const [name, list] of baked) this.buffers.set(name, list)
        return true
      }, () => false)
  }

  private parts(name:BakeName, level:number):readonly (Omit<Part,'layer'> & {layer:Clip})[] {
    return name in whooshes ? [{layer:name as WhooshName, db:0}] : partsOf(name as RecipeName, level, !!this.room)
  }

  has(name:BakeName) { return this.parts(name, 1).every(p => !!this.buffers.get(p.layer)?.length) }

  private fade(v:Live, t:number) {
    v.level.gain.setTargetAtTime(0, t, .012)
    for (const source of v.sources) source.stop(t + .08)
  }

  // Fade out and stop every sounding impact, e.g. on pause or exit.
  silence(t:number) {
    for (const v of this.live) if (v.end > t) {
      v.level.gain.cancelScheduledValues(t)
      this.fade(v, t)
    }
    this.live = []
  }

  // Returns false before the bake ends. level picks the layers of the hit, gain
  // its loudness: a hard hit far away is still a hard hit.
  play(out:AudioNode, t:number, name:BakeName, gain:number, pan = 0, cutoff?:number, rate = 1, level = 1) {
    if (!(gain > 0) || !this.has(name)) return false
    const {ctx, deal} = this, main = new GainNode(ctx, {gain}), sources:AudioBufferSourceNode[] = []
    const front = cutoff ? new BiquadFilterNode(ctx, {type:'lowpass', frequency:cutoff}) : main
    let end = t
    for (const part of this.parts(name, level)) {
      const list = this.buffers.get(part.layer)!, buffer = list[deal.take(part.layer, list.length)], own = deal.play(part, level)
      const whole = part.layer in whooshes
      const source = new AudioBufferSourceNode(ctx, {buffer, playbackRate:rate * own.rate})
      let node:AudioNode = source
      if (!whole) node = node.connect(new GainNode(ctx, {gain:own.gain}))
      if (part.pan) node = node.connect(new StereoPannerNode(ctx, {pan:part.pan}))
      node.connect(front)
      source.start(t + own.at)
      sources.push(source)
      end = Math.max(end, t + own.at + buffer.duration / source.playbackRate.value)
    }
    if (this.pool && !this.pool.take(ctx.currentTime, end, level > .5 ? priority.own : priority.other, gain,
        at => fadeVoice(main.gain, at, sources))) {
      for (const source of sources) source.stop(ctx.currentTime)
      return false
    }
    let tail:AudioNode = front === main ? main : front.connect(main)
    if (pan) tail = tail.connect(new StereoPannerNode(ctx, {pan:clampPan(pan)}))
    tail.connect(out)
    if (this.room) tail.connect(this.room)
    this.live = this.live.filter(v => v.end > t)
    this.live.push({sources, level:main, end})
    // A pile-up steals the voice closest to its end, so a fresh boom or a
    // long loop rush outlives an old tail. The stolen one fades in a few ms.
    while (this.live.length > this.voices) {
      let steal = 0
      for (let i = 1; i < this.live.length - 1; i++) if (this.live[i].end < this.live[steal].end) steal = i
      const [old] = this.live.splice(steal, 1)
      this.fade(old, t)
    }
    return true
  }
}
