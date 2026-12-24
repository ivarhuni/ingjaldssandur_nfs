import type { DriverId } from './driver-roster'
import { RivalScenes } from './rival-scenes'
import type { Racer } from './types'

// Eleven people instead of eleven grid slots. A sheet says how somebody uses
// the road, what he does with a prize, what makes him cross and how he greets
// you. The accordion then folds the distances of the race around the people
// on the sofa: who is ahead of whom is earned, how far is not allowed to grow
// into a race with nobody in it.

export interface Sheet {
  readonly id: DriverId
  // His own pace on the straights and in the bends, as a share.
  readonly straight: number
  readonly bend: number
  // 0 to 1: closes the door, hangs the tail out, lives in the tow, saves
  // prizes for the last bend, waves.
  readonly cover: number
  readonly wild: number
  readonly tow: number
  readonly hoard: number
  readonly greet: number
  // Seconds he remembers who hit him.
  readonly temper: number
  // Mistakes a minute where somebody can see them.
  readonly slips: number
  // 0 to 1: how much he longs to be out in the heath.
  readonly love: number
  // Metres he swings to either side of his line on a straight, in the beat of his horn.
  readonly sway?: number
}

const sheet = (id: DriverId, straight: number, bend: number, cover: number, wild: number, tow: number, hoard: number,
  greet: number, temper: number, slips: number, love: number): Sheet => ({ id, straight, bend, cover, wild, tow, hoard, greet, temper, slips, love })

export const sheets: Readonly<Record<DriverId, Sheet>> = Object.fromEntries([
  //                straight bend cover wild tow hoard greet temper slips love
  sheet('joi',       0,     .012,  0,   0,  .4,  .5,  1,    0, .2, .5), // calm hands, always waves
  sheet('siggi',    -.012,  .024, .3,   0,  .3,  1,   .6,  10, .1, .3), // knows every bend, saves everything for the last one
  sheet('betty',     0,     0,    .1,  .2,  .2,  .2,  1,    0, .5, .9), // waves to people and to you
  sheet('gudni',     .01,  -.03,  1,    0,  0,   .3,  .4,  15, .2, .7), // the road is as wide as his tractor
  sheet('mundi',     .045, -.03,  .1,  .8,  .2,  0,   .5,  12, .8, .3), // a hot rod in a hurry
  sheet('gummi',     0,     .01,  .1,  1,   .2,  .1,  .5,  30, .7, 1), // sideways everywhere, never forgets
  sheet('aron',      0,     0,    0,   .5,  .5,  .1,  1,    0, .4, .7),
  sheet('brodir',    .02,   0,    .2,  .5,  .3,  0,   .5,  20, .4, .5), // fires the moment he has something
  sheet('halli',    -.015,  .015, .1,   0,  1,   .2,  .6,   8, .2, .4), // sits in your wake and slings out
  sheet('sigurvins', .01,   .01,  .1,  .7,  .2,  .3,  .9,   6, .5, .1), // drives in rhythm
  sheet('halla',     .012,  .02,  .4,  .2,  .3,  .4,  .5,  14, .2, .3), // the one to catch
  sheet('oskar',     .02,  -.015, .6,  .1,  .1,  .6,  .7,  10, .3, .9), // slow away, unstoppable late
  sheet('kristjan',  .03,  -.01,  0,   .3,  .8,  .1,  .4,   8, .5, .9), // finds the gap nobody saw
  sheet('eyrun',    -.005,  .028, .1,   0,  .2,  .4,  .8,   0, .05, .6), // the clean line: follow her
  sheet('logi',      .03,  -.012, .2,  .4,  .5,  0,   .6,  12, .9, .2), // brakes too late, laughs, tries again
].map(s => [s.id, s.id === 'sigurvins' ? { ...s, sway: 1.7 } : s])) as Record<DriverId, Sheet>
// One swing to the left and back again, in seconds.
const beat = 2.4

// What the race asks of a seat: metres ahead of his human at 12, 45, 80 and
// 97 percent of the way, and how far and how fast he breathes around that.
interface Role { readonly name: 'hare' | 'duel' | 'chase' | 'train' | 'fader' | 'tail' | 'own', readonly at: readonly [number, number, number, number], readonly swing: number, readonly period: number, readonly band?: number }
export const roles: readonly Role[] = [
  { name: 'hare',   at: [85, 110, 72, 16], swing: 12, period: 47 },
  { name: 'duel',   at: [30, 38, 26, 6], swing: 32, period: 46 },
  { name: 'duel',   at: [10, -8, 16, -3], swing: 28, period: 39 },
  { name: 'chase',  at: [-22, 18, -16, -9], swing: 34, period: 55 },
  { name: 'train',  at: [-44, -64, -12, -18], swing: 42, period: 64, band: 1 },
  { name: 'train',  at: [-57, -78, -25, -31], swing: 42, period: 64, band: 1 },
  { name: 'train',  at: [-70, -92, -38, -44], swing: 42, period: 64, band: 1 },
  { name: 'fader',  at: [58, 14, -85, -70], swing: 16, period: 41 },
  { name: 'tail',   at: [-115, -150, -180, -140], swing: 22, period: 43 },
  { name: 'tail',   at: [-145, -195, -225, -185], swing: 22, period: 53 },
  { name: 'tail',   at: [-170, -240, -270, -225], swing: 22, period: 37 },
]
const marks = [.12, .45, .8, .97] as const
// A drift specialist of Pro: he drives for himself and nobody waits for him.
const own: Role = { name: 'own', at: [0, 0, 0, 0], swing: 0, period: 60 }

export interface Minded {
  readonly sheet: Sheet
  role: Role
  // Everything the pilot multiplies his plan with this tick.
  pace: number
  // The part of that nobody can see a reason for.
  hidden: number
  // Pushing: flames out of the pipes, the lamps flash. The visible half of a chase.
  pushing: boolean
  // How hard he pulls out of a bend, so that he drives what he plans.
  force: number
  // Metres he moves his line, and the angle his tail hangs out.
  wide: number
  yaw: number
  covering: number
  // The indicator on this side blinks: that is the half of the road he wants. -1, 0 or 1.
  turning: number
  // He lifts and shows it, the moment before he closes the door.
  flick: boolean
  // He has a part in a play (rival-scenes.ts) and stays on the road for it.
  staged: boolean
  // Cross with this racer, or -1.
  grudge: number
  target: number
  slip: number
  drafting: number
}

export interface Mind extends Minded {
  slot: number
  phase: number
  offset: number
  pull: number
  push: number
  own: number
  rest: number
  coverRest: number
  bendTime: number
  side: number
  slipRest: number
  // His own luck in this race, and the last throw of it.
  dices: number
  dice: number
  // Seconds until the door he has announced closes.
  warn: number
  // A step to the side and a share of his pace that a play asks of him.
  step: number
  slack: number
  // Whom he is towed by, and when he last let a person know that he is behind.
  towed: number
  came: number
  // When he last waved: two side by side do not wave at every metre.
  hello: number
  until: number
  told: boolean
}

export interface MindEvent { readonly id: number, readonly kind: 'greet' | 'cover' | 'slide' | 'slip' | 'grudge' | 'even' | 'train' | 'tow'
  // The plays of rival-scenes.ts.
  | 'quarrel' | 'bump' | 'quarrel-end' | 'wave', readonly racer: number, readonly on: number, readonly time: number }

export interface Field {
  readonly racers: readonly Racer[]
  readonly finish: number
  readonly track: { readonly length: number }
  readonly time: number
  readonly assisted: boolean
  readonly unfolded: boolean
  readonly specialists: number
  // What the last round of a Cup left behind: the seat of its leader, and of whoever is still cross.
  readonly before?: { readonly hare?: number, readonly grudge?: number }
  plan(distance: number): number
  bendAt(distance: number): number
  goal(slot: number, distance: number): number
  busy(index: number): boolean
}

// par: the share of the plan an average driver of a level manages. fold and
// mercy: metres of a lead, and of a bad day, that the accordion lets through.
// peace: seconds between two prizes aimed at the same person. gift: metres the
// pack hands over in the family race, and more to whoever drives unevenly or has played in the heath. Fitted by scripts/race-log.ts --fit.
export interface FieldLevel { readonly par: number, readonly fold: number, readonly mercy: number, readonly peace: number, readonly gift: number }
export const fieldLevels: Record<'family' | 'rookie' | 'club' | 'pro', FieldLevel> = {
  family: { par: .96, fold: 60, mercy: 4, peace: 11, gift: 12 },
  rookie: { par: 1.0275, fold: 80, mercy: 30, peace: 13, gift: 0 },
  club: { par: 1.039, fold: 120, mercy: 60, peace: 10, gift: 0 },
  pro: { par: .957, fold: 220, mercy: 120, peace: 7, gift: 0 },
}

// Seconds between the brake lamps of whoever closes the door and the door.
const notice = .6

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
// Close enough to a person for a prize to reach him.
const near = (gap: number) => gap > -30 && gap < 130

export class RivalMinds {
  readonly minds: Mind[] = []
  readonly events: MindEvent[] = []
  // One per person: his pace against the plan, and the metres he has earned.
  readonly pace: number[]
  readonly earned: number[]
  // Seconds each of them has played beside the road. In a family race nobody loses for having fun.
  readonly played: number[]
  // How unevenly each of them drives, 0 to about .3: a small child with a wheel in his hands, not one who is carried by the help.
  readonly wobble: number[]
  // A tailwind for whoever of two people on one sofa is behind.
  readonly wind: number[]
  // How each person took every twenty metres of road against the plan, his
  // last time round. Rivals are quick where he is quick: on the last stretch
  // they drive his own lap before this one against him.
  private readonly ways: Float32Array[]
  private readonly quiet: number[]
  private readonly before: number[]
  // Cars close in front of each person.
  private readonly crowd: number[]
  private readonly sides = new Map<number, number>()
  private serial = 0
  // Hit by somebody on the sofa and not even yet: the seat, or 0. A Cup remembers it.
  cross = 0
  private old = 0
  readonly scenes: RivalScenes

  constructor(private readonly field: Field, private readonly humans: readonly number[], private readonly level: FieldLevel, cast: readonly DriverId[]) {
    // A child finds his feet first: the field starts out slower than he may be.
    this.pace = humans.map(() => field.assisted ? .8 : level.par)
    this.earned = humans.map(() => 0)
    this.played = humans.map(() => 0)
    this.wobble = humans.map(() => 0)
    this.wind = humans.map(() => 0)
    this.ways = humans.map(() => new Float32Array(Math.ceil(field.track.length / 20)).fill(1))
    this.quiet = humans.map(() => 9)
    this.crowd = humans.map(() => 0)
    this.before = humans.map(i => field.racers[i].distance)
    cast.forEach((id, i) => this.minds.push({
      slot: i + 1, sheet: sheets[id], role: own, pace: 1, hidden: 0, pushing: false, force: 1, push: 0, own: .95, wide: 0, yaw: 0,
      covering: 0, turning: 0, flick: false, staged: false, target: 0, slip: 0, drafting: 0, warn: 0, step: 0, slack: 1, towed: -1, came: -40, hello: -9, phase: 0, offset: 0, pull: 0, rest: 0, coverRest: 0, bendTime: 0, side: 0,
      slipRest: 14, dice: 0, dices: 0, grudge: -1, until: 0, told: false,
    }))
    this.scenes = new RivalScenes(field, humans, this.minds, (kind, racer, on) => {
      this.say(kind, racer, on)
      if (kind === 'quarrel-end') this.trip(this.minds[racer - 1])
    })
    this.seed(0)
  }

  // A race deals the roles. Nobody who saves his strength is sent out in
  // front, and the front row does not always hold the same person.
  seed(seed: number) {
    let state = (Math.imul(seed + 77, 2654435761) ^ 0x51ed270b) >>> 0
    const roll = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296 }
    for (let i = 0; i < 4; i++) roll()
    const { specialists } = this.field
    const left = this.minds.map((_, i) => i).filter(i => !(this.humans.includes(i + 1) || i < specialists))
    this.cross = 0
    this.old = this.field.before?.grudge ?? 0
    const first = (this.field.before?.hare ?? 0) - 1
    for (const role of roles) {
      if (!left.length) break
      let best = role.name === 'hare' && left.includes(first) ? first : -1, score = -Infinity
      if (best < 0) for (const i of left) {
        const s = this.minds[i].sheet
        const fit = role.name === 'hare' ? 1.2 * s.cover + 14 * (s.straight + s.bend) - s.tow
          : role.name === 'duel' ? s.wild * .5 + s.greet * .6 + s.cover * .3
          : role.name === 'train' ? s.tow * 1.2
          : role.name === 'fader' ? s.straight * 14 - s.hoard : -s.straight * 6
        const mark = fit + roll() * 1.5
        if (mark > score) { score = mark; best = i }
      }
      left.splice(left.indexOf(best), 1)
      this.deal(this.minds[best], role, roll)
    }
    for (const mind of this.minds) if (mind.slot <= specialists) this.deal(mind, own, roll)
    this.scenes.seed(roll)
  }
  private deal(mind: Mind, role: Role, roll: () => number) {
    mind.role = role
    mind.phase = role.band ? .7 : roll() * 6.283
    mind.offset = (roll() - .5) * (role.name === 'hare' || role.name === 'duel' ? 22 : 10)
    mind.dice = mind.dices = Math.floor(roll() * 0xffffffff) >>> 0
    mind.slipRest = 12 + roll() * 20
  }

  of(slot: number): Minded | undefined { return this.minds[slot - 1] }

  private say(kind: MindEvent['kind'], racer: number, on: number) {
    if (this.events.length > 24) this.events.shift()
    this.events.push({ id: ++this.serial, kind, racer, on, time: this.field.time })
  }
  private roll(mind: Mind) {
    mind.dice = (Math.imul(mind.dice, 1664525) + 1013904223) >>> 0
    return mind.dice / 4294967296
  }

  // Somebody was hit. He remembers, and one person on the sofa never has
  // more than one of them after him.
  struck(victim: number, owner: number) {
    const mind = this.minds[victim - 1]
    if (owner === victim || owner < 0) return
    const paid = this.minds[owner - 1]
    if (paid && (paid.grudge === victim || this.cross === owner && this.humans.includes(victim))) { paid.grudge = -1; if (this.cross === owner) this.cross = 0; this.say('even', owner, victim) }
    if (!mind || !mind.sheet.temper || this.humans.includes(victim)) return
    if (this.humans.includes(owner) && this.minds.some(m => m.grudge === owner)) return
    if (this.humans.includes(owner)) this.cross = victim
    mind.grudge = owner
    mind.until = this.field.time + mind.sheet.temper
    this.say('grudge', victim, owner)
  }

  // May this rival fire now? One prize at a time goes out at a person, with
  // a breath between two, and hoarders wait for the last stretch.
  holds(index: number) {
    const mind = this.minds[index - 1], { racers, finish, time } = this.field
    if (!mind) return false
    const d = racers[index]
    if (this.scenes.duel(index)) return false
    if (mind.sheet.hoard > .8 && mind.grudge < 0 && finish - d.distance > 750) return true
    return this.humans.some((who, h) => near(racers[who].distance - d.distance) && time < this.quiet[h])
  }
  /** Which way he takes at a fork: 1 for the quick side, -1 for the other. Whoever is wild takes the quick one more often. */
  nerve(slot: number, fork: number, lap: number) {
    const mind = this.minds[slot - 1], draw = ((Math.imul(mind.dices ^ (fork * 7 + lap * 31 + 5), 2654435761) >>> 0) % 1000) / 1000
    return draw < .5 + .5 * (mind.sheet.wild - .31) ? 1 : -1
  }
  // A prize went off close to a person: the next one has to wait.
  fired(index: number) {
    const { racers, time } = this.field
    if (index < 1 || !this.minds[index - 1]) return
    this.humans.forEach((who, h) => {
      if (near(racers[who].distance - racers[index].distance)) this.quiet[h] = Math.max(this.quiet[h], time + this.level.peace)
    })
  }

  step(dt: number) {
    this.watch(dt)
    this.scenes.step(dt)
    // He has slept on it. Half a minute into the next round he comes for his due.
    if (this.old && this.field.time > 20) {
      const mind = this.minds[this.old - 1]
      this.old = 0
      if (mind && !this.humans.includes(mind.slot) && mind.sheet.temper) {
        mind.grudge = this.humans[0]
        mind.until = this.field.time + Math.max(20, mind.sheet.temper)
        this.say('grudge', mind.slot, this.humans[0])
      }
    }
    const { racers } = this.field, { humans } = this
    const lead = humans.length > 1 && racers[humans[1]].distance > racers[humans[0]].distance ? 1 : 0
    // On a sofa half the field keeps the one in front company, half the other.
    for (const mind of this.minds) if (!humans.includes(mind.slot)) this.think(mind, dt, humans.length < 2 ? 0 : mind.role.name === 'hare' || mind.slot % 2 || this.scenes.pair?.includes(mind) ? lead : 1 - lead)
  }

  // How the people drive: pace, metres earned, the way they take each stretch.
  private watch(dt: number) {
    const { field, humans, level } = this, { racers, time } = field
    for (let h = 0; h < humans.length; h++) {
      const car = racers[humans[h]], moved = car.distance - this.before[h]
      this.before[h] = car.distance
      // Never more than two cars close in front of him: the third holds back.
      this.crowd[h] = 0
      if (car.finished !== null) continue
      for (const { slot } of this.minds) {
        const d = racers[slot], gap = d.distance - car.distance
        if (d.finished === null && !d.heath && gap > 0 && gap < 15) this.crowd[h]++
      }
      if (car.heath) this.played[h] += dt
      if (time < 7) continue
      const ideal = field.plan(car.distance)
      const now = clamp(moved / dt / Math.max(8, ideal), .2, 1.3)
      // A spin or a wall is his own loss: the field does not wait on the spot.
      if (!field.busy(humans[h]) && now > this.pace[h] * .6) {
        // Only the road is learned: where he played in the heath nobody dawdles next time round.
        const ways = this.ways[h], i = Math.floor(car.distance / 20) % ways.length
        if (!car.heath) ways[i] += (clamp(now / this.pace[h], .7, 1.25) - ways[i]) * (1 - Math.exp(-dt / .12))
        this.wobble[h] += (Math.abs(now / this.pace[h] - ways[i]) - this.wobble[h]) * (1 - Math.exp(-dt / 30))
        // Quick to learn at first, calm later on.
        this.pace[h] += (now - this.pace[h]) * (1 - Math.exp(-dt / clamp(time * .25, 2.5, 11)))
      }
      this.earned[h] += moved - ideal * level.par * dt
    }
    // Who is behind on the sofa feels the wind turn.
    if (humans.length > 1) {
      const gap = racers[humans[0]].distance - racers[humans[1]].distance
      for (let h = 0; h < 2; h++) {
        const behind = h ? gap : -gap
        const want = racers[humans[h]].finished !== null || time < 5 ? 0 : clamp((behind - 12) / 48, 0, 1)
        this.wind[h] += clamp(want - this.wind[h], -dt * .35, dt * .22)
      }
    }
  }

  private think(mind: Mind, dt: number, h: number) {
    const { field, humans } = this, { racers, time } = field
    const d = racers[mind.slot], s = mind.sheet
    if (d.finished !== null) return
    if (racers[humans[h]].finished !== null && humans.length > 1) h = 1 - h
    const person = racers[humans[h]], gap = d.distance - person.distance, out = !!d.heath
    const done = clamp(person.distance / field.finish, 0, 1)
    const seen = humans.some(k => { const g = d.distance - racers[k].distance; return g > -7 && g < 150 })

    const want = this.story(mind, h, gap, done, seen, dt)

    // The road itself: strong on the straights or in the bends.
    const bend = field.bendAt(d.distance + d.speed * .3), load = Math.abs(bend) * d.speed ** 2
    let pace = 1 + s.straight + (s.bend - s.straight) * clamp(load / 9, 0, 1)

    // Who drives in front of him, and who comes up behind?
    let ahead = -1, reach = 26, behind = -1, close = 24
    for (let j = 0; j < racers.length; j++) {
      if (j === mind.slot || racers[j].finished !== null) continue
      const g = racers[j].distance - d.distance
      if (g > 3 && g < reach && Math.abs(racers[j].lateral - d.lateral) < 1.5) { reach = g; ahead = j }
      if (g < -3 && -g < close && racers[j].speed > d.speed - 1) { close = -g; behind = j }
    }
    // The tow. Close behind anybody the wind lets go; whoever loves it stays.
    mind.drafting = clamp(mind.drafting + (ahead >= 0 && d.speed > 22 ? dt / .9 : -dt / .5), 0, 1)
    if (ahead >= 0 && mind.drafting === 1 && mind.towed < 0) { mind.towed = ahead; if (humans.includes(ahead) && s.tow > .7 && time > mind.came + 25) { mind.came = time; this.say('tow', mind.slot, ahead) } }
    else if (mind.drafting === 0) mind.towed = -1
    pace += .034 * mind.drafting * (.5 + .5 * s.tow)

    // The door. He covers slowly, twice at most, and never the whole road. His
    // brake lamps flick and the indicator blinks before he moves: time to answer.
    mind.coverRest -= dt
    if (mind.warn > 0) {
      mind.warn -= dt
      if (behind < 0) { mind.warn = 0; mind.coverRest = 3 }
      else if (mind.warn <= 0) mind.covering = field.assisted && humans.includes(behind) ? 1.3 : 1.6 + s.cover
    } else if (mind.covering > 0) {
      mind.covering -= dt
      if (behind < 0) mind.covering = 0
      if (mind.covering <= 0) mind.coverRest = 5 + 3 * this.roll(mind)
    } else if (s.cover > .25 && !out && !this.scenes.duel(mind.slot) && behind >= 0 && mind.coverRest <= 0 && time > 10 && this.roll(mind) < s.cover * dt * 3) {
      mind.warn = notice
      mind.turning = racers[behind].lateral < d.lateral ? -1 : 1
      this.say('cover', mind.slot, behind)
    }
    mind.flick = mind.warn > 0 && mind.warn / notice * 3 % 1 > .45
    if (!(mind.warn > 0 || mind.covering > 0)) mind.turning = s.id === 'joi' ? this.scenes.offered : 0
    let wide = mind.step
    pace *= mind.slack
    if (mind.covering > 0 && behind >= 0) {
      wide = clamp(racers[behind].lateral - d.lateral, -1.7, 1.7)
      pace -= .012
    }

    // The tail. A long bend is an invitation. Most slides pay, some do not.
    if (load > 6.5 && d.speed > 24) { mind.bendTime += dt; mind.side = Math.sign(bend) } else {
      if (mind.bendTime > .9 && s.wild > .3) { mind.rest = .9 * s.wild; if (seen) this.say('slide', mind.slot, -1) }
      mind.bendTime = 0
    }
    const hang = mind.bendTime > .25 ? s.wild * clamp((mind.bendTime - .25) / .5, 0, 1) : 0
    mind.yaw += ((hang * .42 * mind.side) - mind.yaw) * (1 - Math.exp(-dt * 6))
    wide -= hang * 1.7 * mind.side
    if (mind.rest > 0) { mind.rest -= dt; pace += .05 }
    // The guitarist: left and right in the beat, all the way down the straight.
    if (s.sway && load < 4 && !out && !mind.covering && time > 9) wide += s.sway * Math.sin(time * 6.283 / beat)

    // Mistakes happen where they are seen: a place for whoever watches out.
    // Once a race the hare makes his in the last fifth, when he is still away.
    mind.slipRest -= dt
    if (mind.slip > 0) mind.slip -= dt
    else if (out) {}
    else if (seen && gap > 14 && time > 15 && mind.slipRest <= 0 && (load > 5 || s.greet > .85) && this.roll(mind) < s.slips * dt / 14) this.trip(mind)
    else if (mind.role.name === 'hare' && !mind.told && done > .74 && done < .9 && gap > 38 && load > 5) { mind.told = true; this.trip(mind) }
    if (mind.slip > 0) {
      const out = Math.sin(mind.slip * 6.2)
      pace *= .74
      wide += out * 1.5
      mind.yaw = out * .5
    }
    mind.wide += clamp(wide - mind.wide, -dt * 5, dt * 5)

    // A wave and a horn when he meets a person.
    for (const k of humans) {
      const g = Math.sign(d.distance - racers[k].distance), key = mind.slot * 16 + k, was = this.sides.get(key)
      if (was !== undefined && was !== g && time > 6 && time > mind.hello + 9 && s.greet > this.roll(mind)) { mind.hello = time; this.say('greet', mind.slot, k) }
      this.sides.set(key, g)
      // The train comes: a deep horn from behind.
      const back = racers[k].distance - d.distance
      if (mind.role.name === 'train' && back > 14 && back < 42 && mind.push > .02 && time > mind.came + 40) { mind.came = time; this.say('train', mind.slot, k) }
    }
    if (field.unfolded) { mind.pace = pace; return }

    const ways = this.ways[h], n = ways.length, b = Math.floor(Math.max(0, d.distance) / 20)
    const way = (ways[(b + n - 1) % n] + 2 * ways[b % n] + ways[(b + 1) % n]) / 4
    mind.pace = this.pace[h] * way * (1 + mind.pull + mind.push) * pace
    if (field.assisted && time < 11) {
      // The start of a family race: whoever will drive behind him later spins
      // his wheels, so that a child finds somebody to pass from the first metre.
      mind.force = want < gap - 4 ? .7 + .3 * clamp((time - 6) / 4, 0, 1) : 1
    } else if (time > 5 && !out && !field.busy(mind.slot) && mind.slip <= 0) {
      // Plans leave out the pull away from a bend. Whoever falls short of his
      // own plan gets a stronger engine, never a faster bend.
      const ratio = clamp(d.speed / Math.max(8, field.goal(mind.slot, d.distance) * mind.pace), .7, 1.05)
      mind.own += (ratio - mind.own) * (1 - Math.exp(-dt / 7))
      mind.force = clamp(mind.force + (.985 - mind.own) * dt * .8, 1, 2.6)
    }
  }

  // The accordion. Where the story of this race wants him, in metres ahead of
  // his person, folded by what that person has earned.
  private story(mind: Mind, h: number, gap: number, done: number, seen: boolean, dt: number) {
    const { field, humans, level } = this, { racers, time } = field
    const d = racers[mind.slot], person = racers[humans[h]], { at, swing, period } = mind.role
    if (field.unfolded || mind.role === own) return gap
    let i = 0
    while (i < 2 && done > marks[i + 1]) i++
    const t = clamp((done - marks[i]) / (marks[i + 1] - marks[i]), 0, 1)
    const still = 1 - clamp((done - .88) / .09, 0, 1), beat = 6.283 / period
    const breath = Math.sin(time * beat + mind.phase) * swing * still
    const earned = this.earned[h], room = earned > 0 ? level.fold : level.mercy
    const late = clamp((done - .5) / .45, 0, 1)
    const fold = Math.max(room * Math.tanh(earned / (3 * room)), (level.gift && level.gift + Math.min(60, 20000 * this.wobble[h] ** 2) + Math.min(110, 1.6 * this.played[h])) * late * late * (3 - 2 * late) || -Infinity)
    let want = at[i] + (at[i + 1] - at[i]) * t * t * (3 - 2 * t) + breath + mind.offset - fold
    const play = this.scenes.wants(mind, humans[h], done)
    if (play !== undefined) want = play
    // A grudge: he comes and sits a length or two behind the one who did it.
    if (mind.grudge >= 0) {
      const owner = racers[mind.grudge]
      if (time > mind.until || owner.finished !== null) mind.grudge = -1
      else if (Math.abs(owner.distance - d.distance) < 170) want = owner.distance - person.distance - 15
    }
    mind.target = want
    // Whoever lies on his roof still counts as on his way, or everybody would storm past him the moment he is hit.
    const v = Math.max(12, person.speed, .85 * this.pace[h] * field.plan(person.distance))
    // Out of sight the rope pulls harder, and lets go before anybody comes into the picture.
    const far = clamp((gap > 0 ? gap - 150 : -7 - gap) / 70, 0, 1)
    let ask = clamp((want - gap) / 12 / v, seen ? -.045 : gap > 0 ? -.045 - .155 * far : -.045 - .075 * far, seen ? .04 : .04 + .13 * far)
    // Two cars close in front of a person are a fight, three are a wall.
    // The hindmost waits with his lamps on, the foremost puts his foot down.
    let part = 0
    for (let k = 0; k < humans.length; k++) if (this.crowd[k] > 1) {
      const g = d.distance - racers[humans[k]].distance
      if (g > -14 && g <= 0) { ask = Math.max(-.047, Math.min(ask, 0) - .03); part = -.05 }
      else if (g > 8 && g < 26) { ask = Math.min(.047, Math.max(ask, 0) + .03); part = .05 }
    }
    // The last stretch is honest: nobody is helped and nobody waits.
    const honest = 1 - clamp((done - .93) / .03, 0, 1)
    mind.pull += clamp((time < 6 ? 0 : ask * honest) - mind.pull, -dt * .05, dt * .04)
    mind.hidden = mind.pull
    // His own ups and downs are no secret: he pushes with flames and flashes,
    // and he takes a breath with the brake lamps on.
    const act = this.scenes.play(mind, play === undefined || mind.grudge >= 0 ? undefined : play - gap)
    mind.staged = play !== undefined
    mind.step = act.wide
    mind.slack = act.pace
    const push = act.push ? act.push : mind.staged || time < 9 || mind.grudge >= 0 ? 0 : clamp(Math.cos(time * beat + mind.phase) * swing * beat * still / v, -.08, .08)
    mind.push += clamp(clamp(push + part * still, -.09, .09) - mind.push, -dt * .1, dt * .1)
    mind.pushing = mind.push > .04
    return want
  }

  private trip(mind: Mind) {
    mind.slip = 1.5
    mind.slipRest = 25 + 20 * this.roll(mind)
    this.say('slip', mind.slot, -1)
  }
}
