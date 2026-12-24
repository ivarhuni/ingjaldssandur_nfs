import { Take, rng, type Random } from './impact-layers'
import type { GroundSurface } from './ground-specs'
import type { Studio } from './sound-studio'
import type { Car } from './types'

// A car is a box of parts on springs. The road shakes the wheels, and when one
// runs out of travel the body answers once, in its own voice.
export type Body = 'car' | 'estate' | 'jeep' | 'tractor' | 'bike'
export const bodyOf = (id:Car['id']):Body => id === 'volvo' ? 'estate' : id === 'rover' || id === 'toggi' ? 'jeep'
  : id === 'motorbike' ? 'bike' : id.startsWith('massey') ? 'tractor' : 'car'

// hz: the body's modes. t60: how long the first one rings. dull: Hz of the thud.
const bodies:Record<Body, {hz:readonly number[], t60:number, dull:number, extra?:'chain'|'hitch'|'slap'}> = {
  car: {hz:[95, 240, 520], t60:.13, dull:420},
  estate: {hz:[180, 420, 1100], t60:.16, dull:640},
  jeep: {hz:[310, 870, 2300], t60:.2, dull:1300, extra:'chain'},
  tractor: {hz:[160, 640, 1900], t60:.46, dull:700, extra:'hitch'},
  bike: {hz:[430, 1250], t60:.09, dull:900, extra:'slap'},
}
export const knockTakes = 5
export const knockRate = 24000

export function drawKnock(body:Body, take:number) {
  const {hz, t60, dull, extra} = bodies[body]
  const g = new Take(knockRate, .18 + t60 * 1.1, rng(0x2f61 + take * 7919 + Object.keys(bodies).indexOf(body) * 104729))
  hz.forEach((f, k) => g.ring(0, g.near(f, .05), t60 * g.range(.75, 1.1) / (1 + .35 * k), g.range(.6, 1) / (1 + .5 * k)))
  g.hiss(0, g.near(dull, .15), .7, .035, 1.1, {attack:.0012})
  // The second knock of a loose part settling again.
  const back = g.range(.035, .075)
  hz.forEach((f, k) => g.ring(back, g.near(f * 1.04, .05), t60 * .5, g.range(.12, .35) / (1 + .5 * k)))
  if (extra === 'chain') for (let i = 0; i < 7; i++) g.ring(.012 + .17 * g.random() ** 1.3, g.range(2600, 5200), g.range(.012, .03), g.range(.06, .22))
  if (extra === 'hitch') { const at = g.range(.02, .05); for (const f of [1900, 3150]) g.ring(at, g.near(f, .03), .3, .4) }
  if (extra === 'slap') for (const at of [.006, g.range(.03, .05)]) g.hiss(at, g.near(2800, .15), 1.4, .016, .6)
  return g.done()
}

// How rough each surface is to a wheel, gravel being 1.
const roughness:Record<GroundSurface, number> = {asphalt:.22, gravel:1, 'wet-gravel':.96, grass:1.16, sand:.72, 'packed-snow':.84, snow:.72, ice:.3, ford:1.05, deck:.88, steel:.6, meadow:1.35, mud:1.1}

export interface Knock { strength:number, side:-1|1 }

// Two wheels on a random road: a 12 Hz wheel under a 1.6 Hz body, stepped at
// 240 Hz whatever the display does. The limit is set so that a car on gravel at
// 20 m/s knocks about once in two and a half seconds.
const tick = 1 / 240, limit = 2.92
export class BodyKnocks {
  private readonly wheels = [0, 1].map(() => ({road:0, x:0, v:0, z:0, w:0, out:false}))
  private left = 0
  private rest = 0
  constructor(private readonly random:Random = Math.random) {}

  // heave: what the road's own humps do to each side of the car, m/s² (src/ground-feel.ts).
  // With them half the knocks fall where the body is seen to hop, lap after lap.
  update(dt:number, speed:number, left:GroundSurface, right:GroundSurface, contact = 1, heave?:readonly [left:number, right:number]):Knock | undefined {
    this.rest -= dt
    this.left = Math.min(.1, this.left + dt)
    let knock:Knock | undefined
    for (; this.left >= tick; this.left -= tick) for (const [i, w] of this.wheels.entries()) {
      const rough = roughness[i ? right : left] * Math.min(1.1, (Math.abs(speed) / 20) ** .45) * contact * (heave ? .72 : 1)
      w.road += .16 * ((this.random() * 2 - 1) * 2.75 * rough - w.road)
      const wheel = (2 * Math.PI * 12) ** 2, body = (2 * Math.PI * 1.6) ** 2
      w.v += tick * (wheel * (w.road - w.x) - 2 * .2 * 2 * Math.PI * 12 * w.v)
      w.x += tick * w.v
      w.w += tick * (body * (w.x - w.z) - 2 * .35 * 2 * Math.PI * 1.6 * w.w + (heave ? 27 * contact * heave[i] : 0))
      w.z += tick * w.w
      const travel = Math.abs(w.x - w.z) / travelUnit, over = travel > limit
      if (over && !w.out && this.rest <= 0 && Math.abs(speed) > 2) {
        knock = {strength:Math.min(1, .15 + (travel - limit) * 2.4 + .35 * this.random()), side:i ? 1 : -1}
        // One answer at a time, so a bad stretch never turns into a rattle.
        this.rest = .28 + .3 * this.random()
      }
      w.out = over
    }
    return knock
  }
}
// The wheel's own spread on gravel at 20 m/s, so that limit counts in those.
const travelUnit = .62

// Between 2,100 and 2,300 rpm the old estate's dashboard joins in.
export const dashBuzz = (body:Body, rpm:number) => body === 'estate' ? Math.max(0, 1 - Math.abs(rpm - 2200) / 110) : 0
export function drawBuzz() {
  const seconds = .9, n = Math.round(seconds * knockRate), g = new Take(knockRate, seconds + .1, rng(0x77b))
  for (let i = 0; i < 33; i++) {
    const at = (i + .18 * g.random()) / 33 * seconds
    g.ring(at, g.near(1850, .04), .018, g.range(.5, 1))
    g.ring(at, g.near(3100, .05), .012, g.range(.3, .7))
  }
  // What rings past the end belongs to the beginning.
  const d = g.d
  for (let i = n; i < d.length; i++) d[i - n] += d[i]
  return d.slice(0, n)
}

const clips = new WeakMap<BaseAudioContext, Map<Body | 'buzz', AudioBuffer[]>>()
function clipOf(ctx:BaseAudioContext, name:Body | 'buzz') {
  let known = clips.get(ctx)
  if (!known) clips.set(ctx, known = new Map())
  let list = known.get(name)
  if (!list) known.set(name, list = (name === 'buzz' ? [drawBuzz()] : Array.from({length:knockTakes}, (_, i) => drawKnock(name, i))).map(data => {
    const buffer = ctx.createBuffer(1, data.length, knockRate)
    buffer.getChannelData(0).set(data)
    return buffer
  }))
  return list
}

// Plays the knocks of one car on its race bus.
export class BodySound {
  private readonly sim = new BodyKnocks()
  private readonly body:Body
  private last = -1
  private readonly buzz?:{source:AudioBufferSourceNode, gain:AudioParam}
  constructor(private readonly s:Pick<Studio, 'ctx'|'bus'>, private readonly out:AudioNode, car:Car) {
    this.body = bodyOf(car.id)
    clipOf(s.ctx, this.body)
    if (this.body === 'estate') {
      const source = new AudioBufferSourceNode(s.ctx, {buffer:clipOf(s.ctx, 'buzz')[0], loop:true}), level = s.bus(out, 0)
      source.connect(level)
      source.start()
      this.buzz = {source, gain:level.gain}
    }
  }

  update(t:number, dt:number, speed:number, rpm:number, under:{left:GroundSurface, right:GroundSurface}, contact:number, heave?:readonly [left:number, right:number]) {
    this.buzz?.gain.setTargetAtTime(.035 * dashBuzz(this.body, rpm), t, .06)
    const knock = this.sim.update(dt, speed, under.left, under.right, contact, heave)
    if (!knock) return
    const {ctx} = this.s, list = clipOf(ctx, this.body)
    let take = Math.floor(Math.random() * list.length)
    if (take === this.last) take = (take + 1) % list.length
    this.last = take
    const source = new AudioBufferSourceNode(ctx, {buffer:list[take], playbackRate:.96 + .08 * Math.random()})
    // -26 to -18 dBFS at the knock's peak, after the new player's faders.
    const gain = new GainNode(ctx, {gain:.084 * 10 ** (8 * knock.strength / 20)})
    source.connect(gain).connect(new StereoPannerNode(ctx, {pan:.3 * knock.side})).connect(this.out)
    source.start(t)
  }

  stop(at:number) { this.buzz?.source.stop(at) }
}
