import { gustAt } from './gusts'
import { bridge, descentWidth, isDescent } from './descent'
import { GroundBackup } from './ground-backup'
import { groundSpec, surfaceIndex, type GroundSurface } from './ground-specs'
import { isTractor } from './cars'
import { fordDepth } from './race-ford-depth'
import { onGravel } from './road-kind'
import { bankLayout } from './piece-bank'
import { orbitUnits } from './piece-orbit'
import { roughPlan, type Toy } from './rough-plan'
import { bridgeSpans } from './piece-ripple'
import { coursePieces } from './set-piece-director'
import { makeTrackFrame } from './tracks'
import type { Race } from './race'
import type { Studio } from './sound-studio'
import type { Surface } from './story-surface'
import type { Car, Racer, Track } from './types'

const clamp = (x:number, low = 0, high = 1) => Math.max(low, Math.min(high, x))

// Where a vehicle stands when it is not on a raced lap: the modes in the open
// valley read it from the terrain (src/story-surface.ts).
export interface Footing { surface:Surface, airborne?:boolean }
const fieldSurface:Record<Surface, GroundSurface> = {gravel:'gravel', grass:'grass', snow:'snow', packed:'packed-snow', sand:'sand', water:'ford'}

const pools:Partial<Record<Toy['kind'], GroundSurface>> = {mud:'mud', puddle:'ford', pond:'ice'}

interface Deck { from:number, to:number, steel?:boolean, side?:number, knee?:number }

// What is under the wheels of one side. All of it is display state that the
// game already has: nothing here reaches the simulation.
export class Underfoot {
  private readonly road:GroundSurface
  private readonly verge:GroundSurface
  private readonly half:number
  private readonly frame = makeTrackFrame()
  // Stretches of planks or steel plates, in metres along the lap. A wall ride
  // has boards only from its knee outwards.
  private readonly decks:readonly Deck[]
  // Mud, water and ice between the tussocks of the heath.
  private readonly pools:readonly Toy[]
  left:GroundSurface
  right:GroundSurface

  constructor(private readonly track:Track, car:Car, winter:boolean, private readonly onCourse = true, pieces = coursePieces(track)) {
    this.decks = [...pieces.flatMap((p):Deck[] => {
      if (p.kind === 'ripple' && p.profile === 'deck') return bridgeSpans(p).map(([a, b]) => ({from:p.start + a, to:p.start + b}))
      // The four plain rings are steel; the ones in costume are festival timber.
      if (p.kind === 'orbit') return p.profile !== 'loop' ? [] : orbitUnits(p, 0).map(({start, end}) => ({from:start + 3, to:end - 3, steel:!p.costume}))
      if (p.kind !== 'bank' || p.profile === 'berm') return []
      const {knee, side} = bankLayout(track, p)
      return [{from:p.start + 6, to:p.start + p.span - 6, ...(p.profile === 'wall' ? {side, knee} : {})}]
    }), ...(isDescent(track) ? [{from:bridge - 4, to:bridge + 4}] : [])]
    this.road = this.left = this.right = winter ? 'packed-snow' : onGravel(track) ? 'gravel' : 'asphalt'
    this.verge = winter ? 'snow' : 'grass'
    this.pools = onCourse ? roughPlan(track, winter).toys.filter(t => pools[t.kind]) : []
    this.half = car.id === 'motorbike' ? .1 : isTractor(car) ? 1.05 : .78
  }

  // Out in the heath, four wheels from the road: grass to the sills, or what lies in it.
  private wild(distance:number, lateral:number):GroundSurface {
    const {length} = this.track
    for (const t of this.pools) {
      const d = distance - t.s, ds = d - length * Math.round(d / length)
      if (Math.abs(ds) > t.length) continue
      const dx = lateral - t.x, c = Math.cos(t.yaw), n = Math.sin(t.yaw)
      if (Math.abs(ds * c + dx * n) < t.length / 2 && Math.abs(dx * c - ds * n) < t.width / 2) return pools[t.kind]!
    }
    return this.verge === 'snow' ? 'snow' : 'meadow'
  }

  private at(distance:number, lateral:number, grassy:boolean, frozenBend?:number):GroundSurface {
    const {track} = this, station = ((distance % track.length) + track.length) % track.length
    // Planks before water: every deck stands over something wet.
    for (const {from, to, steel, side, knee = 0} of this.decks)
      if (station >= from && station <= to && !(side && side * lateral < knee)) return steel ? 'steel' : 'deck'
    if (fordDepth(track, distance, lateral) > .22) return 'ford'
    if (grassy) return this.verge
    // Follow the glint of compressed ice in the winter wheel tracks. Use
    // the centre lines from road-surface.ts, ignoring the shader's small
    // texture offsets. The snow between the ruts stays packed and quiet.
    if (frozenBend !== undefined) {
      if (isDescent(track)) {
        const u = clamp((descentWidth(distance) / 2 - 1.7) / 1.9)
        const pair = u * u * (3 - 2 * u)
        const lane = Math.abs(lateral - pair * frozenBend * .23)
        if (Math.min(Math.abs(lane - .8), Math.abs(lane - .8 - 1.54 * pair)) < .2) return 'ice'
      } else {
        const lane = Math.abs(lateral - 1.3 * frozenBend)
        if (Math.abs(Math.abs(lane - 2.7) - .82) < .2) return 'ice'
      }
    }
    return this.road
  }

  // grass: how far the outer wheels are out on the verge, 0 to 1.
  // heath: how far the whole car is off the road, 0 to 1.
  read({distance, lateral, heath = 0}:Pick<Racer, 'distance'|'lateral'> & {heath?:number}, grass:number, footing?:Footing, wet = false) {
    if (footing) this.left = this.right = fieldSurface[footing.surface]
    else if (!this.onCourse) this.left = this.right = this.road
    else if (heath > .35) {
      this.left = this.wild(distance, lateral - this.half)
      this.right = this.wild(distance, lateral + this.half)
    }
    else {
      const bend = this.road === 'packed-snow' && !wet && onGravel(this.track)
        ? clamp(this.track.at(distance, this.frame).curvature * 65, -1, 1) : undefined
      this.left = this.at(distance, lateral - this.half, grass > .9 || grass > .22 && lateral < 0, bend)
      this.right = this.at(distance, lateral + this.half, grass > .9 || grass > .22 && lateral > 0, bend)
    }
    return this
  }
}

// How fast each axle slides over the ground, in m/s. The simulation steers on
// rails of grip, so some of this is read from what the driver asks for: lock the
// wheels or pull away hard and the tyres slide even where the car does not.
export function slips(race:Pick<Race, 'drifting'|'driftCharge'|'throttle'>, p:Pick<Racer, 'speed'|'steer'|'brake'> & {sideSpeed?:number}) {
  const speed = Math.abs(p.speed), side = Math.abs(p.sideSpeed ?? 0)
  let front = race.drifting ? .35 * side : Math.abs(p.steer) * speed * .12
  // Crossing the lane is not a slide until the car is thrown across it.
  let rear = race.drifting ? 2.2 + .8 * side + 2.4 * clamp(race.driftCharge || 0) : Math.max(0, side - 3) * .45
  if (p.brake) { front = Math.max(front, Math.min(3, speed * .11)); rear = Math.max(rear, Math.min(2.4, speed * .08)) }
  if (race.throttle > .85 && speed > .4 && speed < 9) rear = Math.max(rear, 2.8 * (1 - speed / 9))
  return {front, rear}
}

/** How deep the washboard is at a station, 0 to 1: a stretch here and there that
 *  is the same every lap, and always over the last 25 m before a hard bend, where
 *  everybody brakes. */
export function washboard(track:Track, distance:number, frame = rippleFrame) {
  const station = ((distance % track.length) + track.length) % track.length
  const bend = clamp((Math.abs(track.at(station + 14, frame).curvature) - .007) * 260)
  const cell = Math.floor(station / 23), h = Math.sin((cell + 1) * 127.1 + track.seed * 3.7) * 43758.5453
  const here = clamp((h - Math.floor(h) - .42) * 1.5)
  // In and out over a few metres, so no stretch starts with a step.
  const u = station / 23 - cell
  return Math.max(bend, here * clamp(4 * u) * clamp(4 * (1 - u)))
}
const rippleFrame = makeTrackFrame()

// How hard the body is held against the wall it just touched. The simulation
// bounces the car off in small steps, so this fills the gaps between them.
export function scraping(race:Pick<Race, 'impact'|'impactKind'|'impactSide'>, p:Pick<Racer, 'lateral'|'speed'|'steer'> & {limit?:number}) {
  const {impact, impactKind:kind, impactSide:side} = race
  if (!(impact > .03) || Math.abs(p.speed) < 2) return 0
  if (kind === 'car') return impact > .12 ? .7 * clamp(impact) : 0
  const gap = (p.limit ?? Infinity) - Math.abs(p.lateral)
  return clamp(1.25 - gap / .3) * clamp(.25 + 1.1 * impact + .45 * Math.max(0, p.steer * side))
}

// The air behind a car ahead is slower. 0 to 1, where 1 is 12 dB less wind.
// lap: the length of a circuit, where a car a lap down is still a car ahead.
export function slipstream(racers:readonly Pick<Racer, 'distance'|'lateral'>[], me:Pick<Racer, 'distance'|'lateral'|'speed'>, lap = 0) {
  let best = 0
  for (const other of racers) {
    if (other === me) continue
    let gap = other.distance - me.distance
    if (lap) gap -= Math.round(gap / lap) * lap
    if (gap < 3 || gap > 22) continue
    best = Math.max(best, clamp(1.5 - Math.abs(other.lateral - me.lateral) / 1.3) * clamp((24 - gap) / 18))
  }
  return .75 * best * clamp((me.speed - 12) / 10)
}

// Gravel at 30 m/s lands at -25 LUFS with a new player's faders.
const loud = .88
const rubs = {steel:0, fence:1, car:2} as const
const inputs = ['speed', 'front', 'rear', 'load', 'left', 'right', 'wet', 'shelter', 'gust', 'lean', 'contact', 'steer', 'scrape', 'side', 'rub', 'ripple', 'angle'] as const
type Input = typeof inputs[number]

// The tyres, the wind and a body on a rail, in one worklet. Older hosts without
// one get the plain loops of src/ground-backup.ts.
export class GroundSound {
  private node?:AudioWorkletNode
  private readonly params = new Map<Input, {param:AudioParam, last:number}>()
  private on?:AudioParam
  private backup?:GroundBackup
  private readonly level:GainNode
  private readonly under:Underfoot
  private readonly lee:boolean
  private nextRead = 0
  private lean = 0
  private stopped = false
  private driving = false
  // Set by whoever knows of a roof over the road. 0 to 1, where 1 is 12 dB.
  shelter = 0

  constructor(private readonly s:Studio, out:AudioNode, private readonly race:Race,
              private readonly o:{onCourse:boolean, wet:boolean, winter:boolean}) {
    const {track, player} = race
    this.level = s.bus(out, loud)
    this.under = new Underfoot(track, player.car, o.winter, o.onCourse)
    // The two open shores and the mountain road have a wind from the sea.
    this.lee = track.id.startsWith('saebol') || isDescent(track)
    void s.ground.then(ready => { if (!this.stopped) this.start(ready) })
  }

  get surface() { return this.under }

  private start(ready:boolean) {
    const {s, race, o} = this
    try {
      if (!ready) throw new Error('no worklet')
      const {car} = race.player
      const node = this.node = new AudioWorkletNode(s.ctx, 'sandur-ground', {
        numberOfInputs:0, numberOfOutputs:1, outputChannelCount:[2],
        processorOptions:{...groundSpec, open:car.id === 'motorbike' || isTractor(car), seed:1 + Math.floor(Math.random() * 1e9)},
        parameterData:{on:Number(this.driving), wet:Number(o.wet)},
      })
      for (const name of inputs) this.params.set(name, {param:node.parameters.get(name)!, last:NaN})
      this.on = node.parameters.get('on')!
      node.connect(this.level)
      node.onprocessorerror = () => {
        if (this.stopped) return
        node.disconnect()
        this.node = undefined
        this.backup ??= new GroundBackup(s, this.level, race, o)
      }
    } catch {
      this.node = undefined
      this.backup = new GroundBackup(s, this.level, race, o)
    }
  }

  // Only what changed is written, at most once a frame. The kernel smooths it.
  private put(name:Input, value:number, t:number) {
    const p = this.params.get(name)
    if (!p || Math.abs(value - p.last) < .002) return
    p.last = value
    p.param.setValueAtTime(value, t)
  }

  mode(driving:boolean) {
    this.driving = driving
    const t = this.s.ctx.currentTime
    this.on?.cancelScheduledValues(t).setValueAtTime(driving ? 1 : 0, t + (driving ? 0 : .23))
  }

  // contact: 0 in the air. footing: where a free vehicle stands.
  // quiet: a warning bell is sounding and the tyres make room for it.
  update(t:number, dt:number, {contact, quiet, footing}:{contact:number, quiet:boolean, footing?:Footing}) {
    const {race, o} = this, p = race.player
    this.level.gain.setTargetAtTime(quiet ? .5 * loud : loud, t, quiet ? .014 : .048)
    const slip = slips(race, p)
    const read = t >= this.nextRead
    if (read) {
      this.nextRead = this.node || this.backup ? t + .05 : t
      this.under.read(p, race.grass || 0, footing, o.wet)
    }
    if (this.backup) return this.backup.update(t, dt, contact, slip)
    if (!this.node) return
    if (read) {
      if (this.lee) {
        const {right, position} = race.track.at(p.distance)
        this.lean = -Math.sign(right.z) * Math.min(1, Math.abs(right.z) * 1.4) * (isDescent(race.track) ? clamp((position.y - 66) / 200) : .8)
      }
      this.put('left', surfaceIndex[this.under.left], t)
      this.put('right', surfaceIndex[this.under.right], t)
      this.put('shelter', clamp(this.shelter + (o.onCourse ? slipstream(race.racers, p, isDescent(race.track) ? 0 : race.track.length) : 0)), t)
      this.put('lean', this.lean, t)
      this.put('gust', 2 * gustAt(t, race.track.seed) - 1, t)
      if (o.onCourse) this.put('ripple', washboard(race.track, p.distance), t)
    }
    const speed = Math.abs(p.speed), scrape = scraping(race, p)
    this.put('speed', speed, t)
    this.put('front', slip.front, t)
    this.put('rear', slip.rear, t)
    // The weight goes to the outside of the bend.
    this.put('load', .5 + .3 * clamp(p.steer * speed / 40, -1, 1), t)
    this.put('steer', p.steer, t)
    this.put('angle', race.drifting ? Math.abs((p.yaw || 0) + (p.attitude || 0)) : 0, t)
    this.put('contact', contact, t)
    this.put('wet', Number(o.wet), t)
    if (scrape) { this.put('rub', rubs[race.impactKind], t); this.put('side', .8 * race.impactSide, t) }
    this.put('scrape', scrape, t)
  }

  stop(t:number) {
    this.stopped = true
    this.backup?.stop(t + .25)
    if (this.node) {
      this.node.onprocessorerror = null
      this.on!.cancelScheduledValues(t).setValueAtTime(-1, t + .22)
    }
  }
}
