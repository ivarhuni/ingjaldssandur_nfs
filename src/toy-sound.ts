import { roughPlan, type Toy, type ToyKind } from './rough-plan'
import type { RoughState, ToyHit } from './rough-run'
import { arrival, clamp, type Studio } from './sound-studio'
import type { Held } from './strip-bank'
import { nextPluck } from './ear'
import { spits } from './rough-stand'
import { step } from './scale'
import type { ToyClip } from './toy-strips'
import type { Racer, Track } from './types'

// The heath beside the road, heard: every hit of race.rough is played once, at the
// place of the thing that was hit, as loud as it was hit. What a driver does himself
// is close, on his own side of the car; what the others do comes over the grass,
// duller and later the further away it is.

export type ToyStudio = Pick<Studio, 'ctx'|'toys'|'drive'|'duckMusic'>
export type ToyRace = {readonly track:Track, readonly time:number, readonly rough?:RoughState, readonly player:Pick<Racer, 'distance'|'lateral'|'speed'> & {air?:number, climb?:number}}

const clips:Partial<Record<ToyKind, ToyClip>> = {
  gate:'gate', bale:'bale', pyramid:'bale', haystack:'haystack', trampoline:'boing', ball:'ball', mud:'mud', puddle:'puddle', washing:'washing',
  churn:'churn', drum:'drum', tub:'tub', fence:'fence', elfstone:'elf', drift:'drift', snowball:'snowball', pond:'pond', flowers:'flowers', goal:'fence', cone:'cone',
}
/** A stair that climbs for ever and never leaves the room: every shoe is one step
 *  up, struck in two octaves, and the upper one fades as it gets too high. */
export function stair(n:number):readonly (readonly [rate:number, level:number])[] {
  const u = (n % 7) / 7, low = step(n % 7)
  return [[low, Math.sin(Math.PI / 2 * (.35 + .65 * u))], [low * 2, Math.cos(Math.PI / 2 * u)]]
}

export interface Struck {clip:ToyClip, gain:number, rate:number, late:number, aside:number}
const dice = (seed:number) => { const h = Math.sin(seed * 127.1 + 11.7) * 43758.5453; return h - Math.floor(h) }

/** Everything one hit makes, in order. Pure: the same hit is the same sound. */
export function struck(toy:Pick<Toy, 'id'|'kind'|'size'>, hit:Pick<ToyHit, 'speed'|'weight'|'time'>):Struck[] {
  const clip = clips[toy.kind]
  if (!clip) return []
  const roll = (n:number) => dice(toy.id * 7.3 + n * 3.1 + Math.floor(hit.time * 10))
  // A tractor at a walk hits a bale as hard as a small car at forty.
  const force = Math.min(1.3, (.42 + .58 * clamp(hit.speed / 42)) * hit.weight ** .3), base = .93 + .14 * roll(0)
  const one = (gain = 1, rate = 1, late = 0, aside = 0, name = clip):Struck => ({clip:name, gain:gain * force, rate:base * rate, late, aside})
  switch (toy.kind) {
    // One in five was never wrapped.
    case 'bale': return [one(1, 1, 0, 0, toy.id % 5 === 0 ? 'hay' : 'bale')]
    // Slow bowling: the lowest row at once, the rest as they fall.
    case 'pyramid': return Array.from({length:Math.max(3, Math.round(toy.size * (.5 + .5 * clamp(hit.speed / 38))))}, (_, i) =>
      one(i ? .8 - .045 * i : 1.1, 1.12 - .035 * i + .1 * roll(i), i && .06 + .72 * (i - 1 + roll(i + 20)) / toy.size, i ? 1.4 * (roll(i + 40) - .5) : 0, 'bale'))
    case 'churn': case 'drum': case 'tub': return Array.from({length:Math.min(4, Math.round(toy.size))}, (_, i) =>
      one(i ? .72 - .13 * i : 1, .84 + .13 * i + .08 * roll(i), i * .055 + .05 * roll(i + 9), i ? 1.6 * (roll(i + 30) - .5) : 0))
    // The row goes over one after another.
    case 'cone': return [one(), one(.7, 1.12, .07 + .05 * roll(1), .7), one(.55, .9, .16 + .06 * roll(2), -.7)]
    case 'haystack': case 'drift': return [one(.8 + .16 * Math.min(2, toy.size), 1.12 - .08 * Math.min(2, toy.size))]
    // Powder in winter, stalks in summer.
    case 'flowers': return toy.size > 3.5 ? [one(.5, 1.1, 0, 0, 'drift')] : [one(1, .9 + .07 * toy.size)]
    case 'elfstone': return [{clip:'elf', gain:.9, rate:1, late:0, aside:0}]
    default: return [one()]
  }
}

/** The strips a course can need, so nothing has to be drawn while people drive. */
export function toysOf(track:Track, winter:boolean):ToyClip[] {
  const kinds = new Set(roughPlan(track, winter).toys.map(t => t.kind))
  if (!kinds.size) return []
  const names = new Set<ToyClip>(['link', 'home', 'growl', 'spit', 'turnip', ...(kinds.has('shoe') ? ['shoe' as const] : []), ...(kinds.has('bale') || kinds.has('pyramid') ? ['bale' as const] : []),
    ...(kinds.has('bale') ? ['hay' as const] : []), ...(kinds.has('ball') ? ['bounce' as const, 'goal' as const] : []), ...(winter && kinds.has('flowers') ? ['drift' as const] : []), ...(kinds.has('plane') ? ['prop' as const] : [])])
  for (const kind of kinds) { const clip = clips[kind]; if (clip && !(winter && kind === 'flowers')) names.add(clip) }
  return [...names]
}

// Further off than this is not worth a voice.
const reach = 140
/** How fast the aeroplane's blade wants to turn, 0 to 1: as src/toy-strip.ts draws it. */
export const wakes = (metres:number, touched:boolean) => touched ? 1 : metres < 42 ? .5 : metres < 90 ? .1 : 0

export class ToySound {
  private seen = NaN
  private string = NaN
  private home = NaN
  private chain = 0
  private readonly toys:readonly Toy[]
  private readonly falling:number[] = []
  private growl?:Held
  private spat = false
  private readonly planes:{readonly toy:Toy, held?:Held, pan?:StereoPannerNode, pace:number, at:number}[]

  // seat: whose hits are close, an index into the race's own list. shared: this
  // seat also plays what the others do, so in split screen it is heard once.
  constructor(private readonly s:ToyStudio, private readonly out:AudioNode, private readonly race:ToyRace, winter:boolean,
              private readonly seat = 0, private readonly shared = true) {
    this.toys = roughPlan(race.track, winter).toys
    this.planes = shared ? this.toys.filter(q => q.kind === 'plane').map(toy => ({toy, pace:0, at:NaN})) : []
  }

  private play(t:number, name:ToyClip, gain:number, pan = 0, rate = 1, cut?:number) {
    this.s.toys.play(this.out, t, name, gain, Math.max(-.9, Math.min(.9, pan)), rate, cut)
  }

  private hit(hit:ToyHit, t:number, rough:RoughState) {
    const toy = this.toys[hit.toy], mine = hit.seat === this.seat, {player:p, track} = this.race
    if (!toy || !mine && !this.shared) return
    const me = rough.seats[this.seat]
    if (toy.kind === 'shoe') {
      if (mine) for (const [rate, level] of stair(Math.max(0, me.shoes - 1))) this.play(t, 'shoe', level, .25 * Math.sign(-hit.dx || 0), rate)
      return
    }
    const ahead = toy.s - p.distance - track.length * Math.round((toy.s - p.distance) / track.length), aside = toy.x - p.lateral
    const far = mine ? 0 : Math.hypot(ahead, aside)
    if (far > reach) return
    const near = mine ? 1 : 1 / (1 + (far / 13) ** 1.15), cut = mine ? undefined : 15000 / (1 + far / 26)
    // The thing itself stands where the car went through it, dx metres off its middle.
    const pan = mine ? -.3 * Math.max(-1.6, Math.min(1.6, hit.dx)) : aside / Math.max(8, far)
    // A ball in the net is a goal; a car in it is only a net.
    const goal = toy.kind === 'goal' && rough.balls.some(b => b.scored === hit.time)
    for (const {clip, gain, rate, late, aside:to} of goal ? [{clip:'goal' as const, gain:1.1, rate:1, late:0, aside:0}] : struck(toy, hit)) {
      if (far > 45 && late) continue
      this.play(t + late + arrival(far), clip, gain * near, pan + to * .5, rate, cut)
    }
    if (mine && (goal || toy.kind === 'pyramid' || toy.kind === 'trampoline' || toy.kind === 'haystack')) this.s.duckMusic(t, 3, .18, .5)
  }

  update(t:number) {
    const {race, seat} = this, {rough} = race
    if (!rough) return
    const me = rough.seats[seat], p = race.player
    if (!me) return
    // The first look only learns what has been: a race that is joined late, or
    // unmuted, does not play it all at once.
    if (!(this.seen <= rough.serial)) { this.seen = rough.serial; this.string = me.string; this.home = me.home; this.chain = me.chain }
    const fresh = Math.min(rough.serial - this.seen, rough.hits.length)
    this.seen = rough.serial
    let shoe = false
    for (let i = rough.hits.length - fresh; i < rough.hits.length; i++) {
      const hit = rough.hits[i]
      if (race.time - hit.time > .3) continue
      if (hit.seat === seat && this.toys[hit.toy]?.kind === 'shoe') shoe = true
      this.hit(hit, t, rough)
    }
    // One thing after another without a pause: the cup rings a step higher each time.
    if (me.chain > this.chain && me.chain > 1 && !shoe)
      for (const [rate, level] of stair(me.chain - 2)) this.play(t + .05, 'link', .85 * level, 0, rate)
    this.chain = me.chain
    if (me.string !== this.string) {
      this.string = me.string
      if (me.string >= 0) {
        for (let i = 0; i < 8; i++) this.play(t + .12 + .052 * i, 'shoe', .62 + .05 * i, i % 2 ? .45 : -.45, step(i))
        this.s.duckMusic(t, 3, .4, .5)
      }
    }
    if (me.home !== this.home) {
      this.home = me.home
      if (me.home >= 0) {
        const size = me.homeSize, tier = size > .66 ? 'launch3' : size > .3 ? 'launch2' : 'launch1'
        this.s.drive.play(this.out, t, tier, .75 + .35 * size)
        if (size > .2) this.play(t + .02, 'home', .5 + .6 * size)
        this.s.duckMusic(t, 2 + 3 * size, .2, .6)
      }
    }
    // What the leap home is worth growls in the pipe while it grows.
    const growl = me.out && me.leap > .06 ? .14 + .56 * me.leap ** 1.4 : 0
    if (growl && !this.growl) this.growl = this.s.toys.hold(this.out, 'growl')
    this.growl?.level(growl, t, growl ? .12 : .05)
    if (growl) this.growl?.pitch(.72 + .62 * me.leap, t, .12)
    // The same moments in which one sees fire at the pipe (src/stage.ts).
    const spit = me.out && spits(me.leap, race.time)
    if (spit && !this.spat) this.play(t, 'spit', .4 + .5 * me.leap, 0, 1.1 - .25 * me.leap)
    this.spat = spit
    if (!this.shared) return
    // Somebody has pulled up the golden turnip. Everybody on the sofa hears it.
    if (nextPluck()) { this.play(t, 'turnip', 1); this.s.duckMusic(t, 4, .5, .6) }
    this.propel(t, rough)
    rough.balls.forEach((ball, i) => {
      const fell = this.falling[i] ?? 0
      this.falling[i] = ball.vy
      if (!(fell < -1.2 && ball.vy > fell + 1)) return
      const ahead = ball.s - p.distance - race.track.length * Math.round((ball.s - p.distance) / race.track.length), aside = ball.x - p.lateral
      const far = Math.hypot(ahead, aside)
      if (far < 90) this.play(t + arrival(far), 'bounce', clamp(-fell / 9) / (1 + far / 12), aside / Math.max(8, far), 1, 15000 / (1 + far / 26))
    })
  }
  // Its engine coughs awake when somebody comes near, roars when he drives round
  // it, and is a voice only while it can be heard.
  private propel(t:number, rough:RoughState) {
    const {race:{player:p, track, time}} = this
    for (const one of this.planes) {
      const {toy} = one, ahead = toy.s - p.distance - track.length * Math.round((toy.s - p.distance) / track.length), aside = toy.x - p.lateral
      const far = Math.hypot(ahead, aside), dt = t > one.at ? Math.min(.1, t - one.at) : 0, since = time - rough.touched[toy.id]
      const want = far > 170 ? 0 : wakes(far, rough.touched[toy.id] >= 0 && since >= 0 && since < 9)
      one.at = t
      one.pace += (want - one.pace) * (1 - Math.exp(-(want > one.pace ? 1.6 : .5) * dt))
      const level = one.pace < .04 || far > 170 ? 0 : (.3 + .7 * one.pace) * clamp(one.pace * 5) / (1 + (far / 16) ** 1.2)
      if (!one.held) {
        if (!level) continue
        one.pan = new StereoPannerNode(this.s.ctx)
        one.pan.connect(this.out)
        one.held = this.s.toys.hold(one.pan, 'prop')
      }
      one.held.level(level, t, .08)
      if (!level) { if (far > 190) { one.held.stop(t + .4); one.held = undefined }; continue }
      one.held.pitch(.42 + .95 * one.pace, t, .08)
      one.pan!.pan.setTargetAtTime(Math.max(-.85, Math.min(.85, aside / Math.max(8, far))), t, .06)
    }
  }

  quiet(t:number) { this.growl?.level(0, t); for (const {held} of this.planes) held?.level(0, t) }
  stop(t:number) { this.growl?.stop(t + .25); for (const {held} of this.planes) held?.stop(t + .25) }
}
