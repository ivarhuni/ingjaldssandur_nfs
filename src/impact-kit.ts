import { db } from './mix-bus'

// Big moments are built from layers, each owning one job and one band: crack,
// body, sub, punch, debris and a valley tail. Every layer is synthesized. Each
// recipe is rendered a few times into buffers once, off the main thread, so a
// crash in play costs one buffer source and a pan, not a hundred live nodes.

export type ImpactKind = 'boom' | 'crash' | 'landing'
export type SetPieceKind = 'loop' | 'jump'
// pan: -1 left to 1 right. distance: metres from the listener.
export type ImpactPosition = Readonly<{pan?:number, distance?:number}>
export type ImpactSurface = 'gravel' | 'runway'
// A caller's limits on an impact's music duck. duck false: no duck at all.
// ceilingDb: the deepest duck after the music fader's lift. releaseMax: s.
export type ImpactMix = Readonly<{duck?:boolean, ceilingDb?:number, releaseMax?:number}>

const clamp01 = (x:number) => Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0
const clampPan = (x:number) => Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0

// ---------------------------------------------------------------------------
// Playback decisions (pure, so the mix can be tested without Web Audio)

export type ImpactVoice = Readonly<{
  bake:BakeName, gain:number, pan:number, cutoff?:number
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
  if (!gain) return {bake:kind === 'boom' ? 'boom-small' : kind === 'crash' ? 'crash-light' : 'landing-gravel',
    gain, pan, cutoff, duckDb:0, hold:0, release:0}
  if (kind === 'boom') return {bake:level < .5 ? 'boom-small' : 'boom-large', gain, pan, cutoff,
    duckDb:(4 + 4 * level) * near, hold:.2 + .2 * level, release:.8 + .6 * level}
  if (kind === 'crash') return {bake:level < .55 ? 'crash-light' : 'crash-heavy', gain, pan, cutoff,
    duckDb:5 * level * near, hold:.1, release:.5}
  return {bake:surface === 'runway' ? 'landing-runway' : 'landing-gravel', gain, pan, cutoff,
    duckDb:(2 + 3 * level) * near, hold:.1, release:.5}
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

type Rng = () => number
function rng(seed:number):Rng {
  let s = seed | 0
  return () => {
    s = s + 0x6D2B79F5 | 0
    let t = Math.imul(s ^ s >>> 15, 1 | s)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

type Color = 'white' | 'pink' | 'brown'
type Channels = Float32Array<ArrayBuffer>[]
type Sources = Readonly<{noise:Record<Color,Channels>, valley:Channels}>

// One set of noise colours and one valley response per session, shared by
// every bake. Two decorrelated channels give the body of a boom its width.
function sources(sampleRate:number, draw:Rng):Sources {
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
  const brown = make(d => {
    let l = 0
    for (let i = 0; i < d.length; i++) { l = (l + .02 * (draw() * 2 - 1)) / 1.02; d[i] = l * 3.5 }
  })
  return {noise:{white, pink, brown}, valley:valleyResponse(sampleRate, 2.4, draw)}
}

// An outdoor valley: slap echoes off the slopes at 118, 262 and 431 ms, then a
// diffuse tail that darkens as the air absorbs its top end.
export function valleyResponse(sampleRate:number, seconds:number, draw:Rng) {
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

const curves = new Map<number,Float32Array>()
function tanhCurve(drive:number) {
  let curve = curves.get(drive)
  if (!curve) {
    curve = new Float32Array(2048)
    const norm = Math.tanh(drive)
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(drive * (i / 2047 * 2 - 1)) / norm
    curves.set(drive, curve)
  }
  return curve
}

// The building blocks of every recipe, bound to one offline render.
class Layers {
  private readonly noise:Record<Color,AudioBuffer>
  // dry: straight to the output. send: through the valley response.
  readonly dry:GainNode
  readonly send:GainNode
  constructor(readonly ctx:OfflineAudioContext, readonly random:Rng, made:Sources) {
    const buffer = (channels:Channels) => {
      const b = ctx.createBuffer(2, channels[0].length, ctx.sampleRate)
      channels.forEach((d, i) => b.copyToChannel(d, i))
      return b
    }
    this.noise = {white:buffer(made.noise.white), pink:buffer(made.noise.pink), brown:buffer(made.noise.brown)}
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
  shaper(drive:number) { return new WaveShaperNode(this.ctx, {curve:tanhCurve(drive), oversample:'2x'}) }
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
  // A sine with a falling pitch, optionally saturated.
  thump(out:AudioNode, t:number, o:{f0:number, f1:number, drop:number, peak:number, decay:number, drive?:number, attack?:number}) {
    const attack = o.attack ?? .002
    const osc = this.osc('sine', o.f0, t, attack + o.decay + .1)
    this.glide(osc.frequency, t, o.f0, o.f1, o.drop)
    const v = this.gain()
    this.perc(v.gain, t, o.peak, attack, o.decay)
    if (o.drive) osc.connect(this.shaper(o.drive)).connect(v)
    else osc.connect(v)
    v.connect(out)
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
  // A struck object: a few resonant partials excited at once.
  modal(out:AudioNode, t:number, partials:number[], peak:number, decay:number, side = 0) {
    const bus = this.pan(side)
    bus.connect(out)
    partials.forEach((f, i) => {
      const o = this.osc('sine', f * this.range(.985, 1.015), t, decay + .05), v = this.gain()
      this.perc(v.gain, t, peak / (1 + i * .6), .001, decay * (1 - i * .12))
      o.connect(v).connect(bus)
    })
  }
  // Grains of material falling back, densest at first.
  debris(out:AudioNode, t:number, o:{count:number, span:number, lo:number, hi:number, peak:number, start:number, wood:number}) {
    for (let i = 0; i < o.count; i++) {
      const u = this.random() ** 1.8, at = t + o.start + u * o.span, f = this.range(o.lo, o.hi)
      const side = this.pan(this.range(-.85, .85))
      side.connect(out)
      const level = o.peak * (1 - .7 * u) * this.range(.4, 1)
      if (this.random() < o.wood) this.modal(side, at, [f * .25, f * .675], level * 1.2, this.range(.04, .09))
      else this.hiss(side, at, {f, Q:this.range(2, 6), peak:level, attack:.0006, decay:this.range(.012, .05)})
    }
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

// Explosion: crack, snap, saturated fireball, dry sub, punch, debris, valley roll.
function boom(g:Layers, size:number) {
  const t = .005, air = g.gain(db(2))
  air.connect(g.dry)
  const wet = g.gain(.35)
  air.connect(wet).connect(g.send)
  g.hiss(air, t, {type:'highpass', f:1800, peak:.9 * size, attack:.0004, decay:.035})
  g.thump(air, t, {f0:1400, f1:160, drop:.025, peak:.35, decay:.05})
  for (const color of ['brown', 'pink'] as const) {
    const s = g.source(color, t, 2.6, color === 'brown' ? .8 : 1)
    const lp = g.filter('lowpass', 5000 * size, .9), v = g.gain()
    g.glide(lp.frequency, t + .01, 5200 * size, 160, .55 + .6 * size)
    g.perc(v.gain, t, (color === 'brown' ? 1.1 : .55) * size, .006, .7 + 1.1 * size)
    s.connect(lp).connect(g.shaper(2.5)).connect(v).connect(air)
  }
  // The boom you feel: dry and centred.
  const sub = g.gain(db(2))
  sub.connect(g.dry)
  g.thump(sub, t + .004, {f0:110, f1:34, drop:.38, peak:1.05 * size, decay:.9 + .7 * size, drive:1.6})
  g.thump(air, t + .002, {f0:190, f1:60, drop:.09, peak:.7 * size, decay:.22})
  // Hay, plank and bolt grains landing back on the gravel.
  g.debris(air, t, {count:Math.round(26 * size), span:1.5, lo:900, hi:6500, peak:.16 * size, start:.25, wood:.35})
  g.hiss(wet, t + .08, {color:'brown', type:'lowpass', f:400, peak:.5 * size, attack:.15, decay:2.2})
}

// Car crash: crack, crumpled panel modes, crunch, punch, sub, loose parts, tail.
function crash(g:Layers, size:number) {
  const t = .005, body = g.gain(db(3.5))
  body.connect(g.dry)
  const wet = g.gain(.3)
  body.connect(wet).connect(g.send)
  g.hiss(body, t, {type:'highpass', f:2000, peak:.5 * size, attack:.0004, decay:.03})
  g.modal(body, t, [g.range(290, 330), g.range(700, 780), g.range(1120, 1240), g.range(1800, 1950)], .32 * size, .32)
  g.modal(body, t + .012, [g.range(2300, 2600), g.range(3700, 4100)], .12 * size, .14, g.range(-.3, .3))
  const crunch = g.shaper(3)
  crunch.connect(body)
  g.hiss(crunch, t, {color:'pink', f:g.range(800, 1000), Q:.9, peak:.55 * size, attack:.001, decay:.24})
  g.thump(body, t + .002, {f0:170, f1:55, drop:.08, peak:.8 * size, decay:.28, drive:1.5})
  const sub = g.gain(db(2))
  sub.connect(g.dry)
  g.thump(sub, t + .004, {f0:90, f1:38, drop:.22, peak:.75 * size, decay:.45 + .35 * size, drive:1.3})
  g.debris(body, t, {count:Math.round(18 * size), span:.9, lo:1800, hi:7000, peak:.12 * size, start:.08, wood:.2})
  g.hiss(wet, t + .05, {color:'brown', type:'lowpass', f:500, peak:.35 * size, attack:.05, decay:1.2})
}

// Landing: weight thump, suspension bottoming out, front then rear tyres,
// gravel scatter or a runway chirp, and panels rattling.
function landing(g:Layers, surface:ImpactSurface) {
  const t = .005, fx = g.gain(.9 * db(1.6))
  fx.connect(g.dry)
  const wet = g.gain(.3)
  fx.connect(wet).connect(g.send)
  const low = g.gain(db(1.6))
  low.connect(g.dry)
  g.thump(low, t, {f0:88, f1:36, drop:.14, peak:.95, decay:.7, drive:1.4})
  g.hiss(low, t, {color:'brown', type:'lowpass', f:320, peak:.8, decay:.16})
  g.hiss(fx, t + .012, {f:190, f1:95, sweep:.12, Q:7, peak:.7, attack:.001, decay:.18})
  g.modal(fx, t + .018, [340, 910, 1530], .2, .12)
  for (const [d, f, side] of [[0, 1700, -.2], [.07, 1300, .2]]) {
    const p = g.pan(side)
    p.connect(fx)
    g.hiss(p, t + d, {color:'pink', f, Q:1, peak:.45, decay:.11})
    g.thump(p, t + d, {f0:130, f1:60, drop:.05, peak:.35, decay:.12})
  }
  if (surface === 'gravel') g.debris(fx, t, {count:40, span:.5, lo:1600, hi:6000, peak:.14, start:.01, wood:0})
  else g.hiss(fx, t + .03, {f:2600, Q:6, peak:.18, attack:.003, decay:.25})
  for (let i = 0; i < 4; i++) g.modal(fx, t + g.range(.04, .22), [g.range(500, 800), g.range(1300, 2100)], .06, .05, g.range(-.5, .5))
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

const bakes = {
  'boom-large':     {seconds:4,   variants:2, recipe:(g:Layers) => boom(g, 1)},
  'boom-small':     {seconds:3.2, variants:2, recipe:(g:Layers) => boom(g, .55)},
  'crash-heavy':    {seconds:2.2, variants:3, recipe:(g:Layers) => crash(g, 1)},
  'crash-light':    {seconds:1.6, variants:3, recipe:(g:Layers) => crash(g, .5)},
  'landing-gravel': {seconds:1.8, variants:2, recipe:(g:Layers) => landing(g, 'gravel')},
  'landing-runway': {seconds:1.8, variants:2, recipe:(g:Layers) => landing(g, 'runway')},
  'whoosh-loop':    {seconds:loopSeconds + 2, variants:2, recipe:loopWhoosh},
  'whoosh-jump':    {seconds:jumpSeconds + 1.6, variants:2, recipe:jumpWhoosh},
} as const
export type BakeName = keyof typeof bakes
export const bakeNames = Object.keys(bakes) as BakeName[]

// ---------------------------------------------------------------------------
// The kit: baked variants and their playback

type Live = {source:AudioBufferSourceNode, level:GainNode, end:number}
type Baked = Map<BakeName,AudioBuffer[]>

// One fixed rate whatever the device runs at: about 19 MB of buffers, and a
// 96 kHz output costs no more. Buffer sources resample on playback.
const bakeRate = 48000
const yieldFrame = () => new Promise<void>(done => setTimeout(done, 0))

// Render every variant in turn, yielding between renders so graph building
// never holds the main thread for long. Each recipe draws from its own seeded
// stream, so variants differ but every session sounds the same. Shared by
// every kit in the page.
const bakedBySeed = new Map<number,Promise<Baked>>()
function bakeAll(seed:number) {
  let baking = bakedBySeed.get(seed)
  if (!baking) bakedBySeed.set(seed, baking = (async () => {
    const made = sources(bakeRate, rng(seed))
    const out:Baked = new Map()
    let n = 0
    for (const name of bakeNames) {
      const {seconds, variants, recipe} = bakes[name]
      const list:AudioBuffer[] = []
      for (let v = 0; v < variants; v++) {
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

export class ImpactKit {
  private readonly buffers:Baked = new Map()
  private readonly last = new Map<BakeName,number>()
  private live:Live[] = []
  readonly ready:Promise<boolean>

  constructor(private readonly ctx:BaseAudioContext, seed = 0x5a17d, private readonly voices = 8) {
    this.ready = typeof OfflineAudioContext === 'undefined' ? Promise.resolve(false)
      : bakeAll(seed).then(baked => {
        for (const [name, list] of baked) this.buffers.set(name, list)
        return true
      }, () => false)
  }

  has(name:BakeName) { return !!this.buffers.get(name)?.length }

  // Fade out and stop every sounding impact, e.g. on pause or exit.
  silence(t:number) {
    for (const v of this.live) if (v.end > t) {
      v.level.gain.cancelScheduledValues(t)
      v.level.gain.setTargetAtTime(0, t, .012)
      v.source.stop(t + .08)
    }
    this.live = []
  }

  // Never the same variant twice in a row. Returns false before the bake ends.
  play(out:AudioNode, t:number, name:BakeName, gain:number, pan = 0, cutoff?:number, rate = 1) {
    const list = this.buffers.get(name)
    if (!list?.length || !(gain > 0)) return false
    const previous = this.last.get(name) ?? -1
    let index = Math.floor(Math.random() * list.length)
    if (list.length > 1 && index === previous) index = (index + 1) % list.length
    this.last.set(name, index)
    const ctx = this.ctx, buffer = list[index]
    const source = new AudioBufferSourceNode(ctx, {buffer, playbackRate:rate * (.97 + .06 * Math.random())})
    const level = new GainNode(ctx, {gain})
    let tail:AudioNode = source
    if (cutoff) tail = tail.connect(new BiquadFilterNode(ctx, {type:'lowpass', frequency:cutoff}))
    tail = tail.connect(level)
    if (pan) tail = tail.connect(new StereoPannerNode(ctx, {pan:clampPan(pan)}))
    tail.connect(out)
    source.start(t)
    const end = t + buffer.duration / source.playbackRate.value
    this.live = this.live.filter(v => v.end > t)
    this.live.push({source, level, end})
    // A pile-up steals the voice closest to its end, so a fresh boom or a
    // long loop rush outlives an old tail. The stolen one fades in a few ms.
    while (this.live.length > this.voices) {
      let steal = 0
      for (let i = 1; i < this.live.length - 1; i++) if (this.live[i].end < this.live[steal].end) steal = i
      const [old] = this.live.splice(steal, 1)
      old.level.gain.setTargetAtTime(0, t, .012)
      old.source.stop(t + .08)
    }
    return true
  }
}
