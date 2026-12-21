import { gustAt } from './gusts'
import { bridge, descentWidth, isDescent } from './descent'
import { GroundBackup } from './ground-backup'
import { groundSpec, surfaceIndex, type GroundSurface } from './ground-specs'
import { isTractor } from './cars'
import { fordDepth } from './race-ford-depth'
import { onGravel } from './road-kind'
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

// What is under the wheels of one side. All of it is display state that the
// game already has: nothing here reaches the simulation.
export class Underfoot {
  private readonly road:GroundSurface
  private readonly verge:GroundSurface
  private readonly half:number
  private readonly frame = makeTrackFrame()
  // Stretches of planks, in metres along the lap.
  private readonly decks:readonly (readonly [from:number, to:number])[]
  left:GroundSurface
  right:GroundSurface

  constructor(private readonly track:Track, car:Car, winter:boolean, private readonly onCourse = true, pieces = coursePieces(track)) {
    this.decks = [...pieces.filter(p => p.kind === 'ripple' && p.profile === 'deck')
      .flatMap(p => bridgeSpans(p).map(([a, b]) => [p.start + a, p.start + b] as const)),
      ...(isDescent(track) ? [[bridge - 4, bridge + 4] as const] : [])]
    this.road = this.left = this.right = winter ? 'packed-snow' : onGravel(track) ? 'gravel' : 'asphalt'
    this.verge = winter ? 'snow' : 'grass'
    this.half = car.id === 'motorbike' ? .1 : isTractor(car) ? 1.05 : .78
  }

  private at(distance:number, lateral:number, grassy:boolean, frozenBend?:number):GroundSurface {
    const {track} = this, station = ((distance % track.length) + track.length) % track.length
    // Planks before water: every deck stands over something wet.
    for (const [from, to] of this.decks) if (station >= from && station <= to) return 'deck'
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
  read({distance, lateral}:Pick<Racer, 'distance'|'lateral'>, grass:number, footing?:Footing, wet = false) {
    if (footing) this.left = this.right = fieldSurface[footing.surface]
    else if (!this.onCourse) this.left = this.right = this.road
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

// Gravel at 30 m/s lands at -27 LUFS with a new player's faders.
const loud = .72
const rubs = {steel:0, fence:1, car:2} as const
const inputs = ['speed', 'front', 'rear', 'load', 'left', 'right', 'wet', 'shelter', 'gust', 'lean', 'contact', 'steer', 'scrape', 'side', 'rub'] as const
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
    }
    const speed = Math.abs(p.speed), scrape = scraping(race, p)
    this.put('speed', speed, t)
    this.put('front', slip.front, t)
    this.put('rear', slip.rear, t)
    // The weight goes to the outside of the bend.
    this.put('load', .5 + .3 * clamp(p.steer * speed / 40, -1, 1), t)
    this.put('steer', p.steer, t)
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
