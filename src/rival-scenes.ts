import type { DriverId } from './driver-roster'
import { quarrels } from './race-cast'
import type { Field, Mind, MindEvent } from './rival-minds'

// Small plays in front of the windscreen. Two who cannot leave each other alone
// fight it out for a lap, a stone's throw ahead of the person; Jói waves the
// person by once a race; whoever drives in
// Eyrún's wheel tracks is carried along by them. Each asks a mind for a place,
// a step to the side or a little pace. Nothing here is hidden: whoever pushes
// burns, whoever lifts has his brake lamps on.

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
/** Seconds one of the two stays in front. */
const turn = 9
/** Metres between two stations of Eyrún's tracks, and how many of them the road remembers. */
export const trackStep = 4
const remembered = 64

export interface Act { wide: number, pace: number, push: number }
type Say = (kind: MindEvent['kind'], racer: number, on: number) => void

export class RivalScenes {
  /** The two of this race, or nobody. */
  pair?: readonly [Mind, Mind]
  /** They are at it. */
  fighting = 0
  private ended = false
  private first = 0
  private swap = 0
  private swaps = 0
  private touched = false
  private readonly waved: boolean[]
  private waving = 0
  private waveSide = 1
  // Eyrún's line over the last 250 metres: where, and how far to the side.
  readonly line = new Float32Array(remembered)
  lineEnd = -1
  /** 0 to 1 for each person: how well he sits in her tracks. */
  readonly carried: number[]
  private readonly act: Act = { wide: 0, pace: 1, push: 0 }

  constructor(private readonly field: Field, private readonly humans: readonly number[], private readonly minds: readonly Mind[], private readonly say: Say) {
    this.waved = humans.map(() => false)
    this.carried = humans.map(() => 0)
  }

  seed(roll: () => number) {
    const at = (id: DriverId) => this.minds.find(m => m.sheet.id === id && !this.humans.includes(m.slot) && m.slot > this.field.specialists)
    const here = quarrels.map(([a, b]) => [at(a), at(b)] as const).filter((p): p is [Mind, Mind] => !!p[0] && !!p[1])
    this.pair = here[Math.floor(roll() * here.length)]
    this.first = roll() < .5 ? 0 : 1
  }

  private get lead() {
    const { humans, field: { racers } } = this
    return humans.length > 1 && racers[humans[1]].distance > racers[humans[0]].distance ? humans[1] : humans[0]
  }

  /** Whoever fires now fires at the other one, not at a person. */
  duel(slot: number) { return this.fighting > 0 && !!this.pair?.some(m => m.slot === slot) }

  /** Where a play wants him, in metres ahead of the person, or nothing. */
  wants(mind: Mind, person: number, done: number): number | undefined {
    const { time } = this.field, i = this.pair ? this.pair.indexOf(mind) : -1
    if (i >= 0 && !this.ended && done > .15 && done < .64 && person === this.lead) {
      // Together, a little way ahead: near enough to see, far enough to let them.
      return 47 + 9 * Math.sin(time * .19) + (i === this.first ? 5 : -5)
    }
    const { id } = mind.sheet
    if (id === 'joi' && !this.waved[this.humans.indexOf(person)] && done > .42 && done < .86) return 15
  }

  step(dt: number) {
    const { pair, humans } = this, { racers, finish, time } = this.field
    this.waving = Math.max(0, this.waving - dt)
    if (pair && !this.ended) {
      const person = racers[this.lead], [a, b] = pair, one = racers[a.slot], two = racers[b.slot], done = person.distance / finish
      const together = Math.abs(one.distance - two.distance) < 26 && one.finished === null && two.finished === null
      const seen = [one, two].every(d => { const g = d.distance - person.distance; return g > 2 && g < 100 })
      if (done > .30 && done < .62 && together && seen && !one.heath && !two.heath) {
        if (!this.fighting) { this.swap = time + turn * .6; this.say('quarrel', a.slot, b.slot) }
        this.fighting += dt
        if (time > this.swap) { this.first = 1 - this.first; this.swap = time + turn; this.swaps++; this.touched = false }
        // Doors against each other once in every pass, with sparks.
        if (!this.touched && Math.abs(one.distance - two.distance) < 1.6 && Math.abs(one.lateral - two.lateral) < 3.4) {
          this.touched = true
          this.say('bump', a.slot, b.slot)
        }
      } else if (this.fighting && done >= .62) {
        this.ended = true
        this.say('quarrel-end', racers[a.slot].distance > racers[b.slot].distance ? b.slot : a.slot, -1)
      }
    }
    this.eyrun(dt, humans)
  }

  private eyrun(dt: number, humans: readonly number[]) {
    const mind = this.minds.find(m => m.sheet.id === 'eyrun'), { racers } = this.field
    if (!mind || humans.includes(mind.slot)) return
    const her = racers[mind.slot], now = Math.floor(her.distance / trackStep)
    if (this.lineEnd < 0 && her.distance > 0) this.lineEnd = now - 1
    while (this.lineEnd >= 0 && this.lineEnd < now) { this.lineEnd++; this.line[this.lineEnd % remembered] = her.heath ? NaN : her.lateral }
    for (let h = 0; h < humans.length; h++) {
      const d = racers[humans[h]], at = this.lineAt(d.distance), on = at !== undefined && d.speed > 14 && Math.abs(d.lateral - at) < .85
      this.carried[h] = clamp(this.carried[h] + (on ? dt / .5 : -dt / .35), 0, 1)
    }
  }
  /** Metres to the side at which she drove here, if she did so a moment ago. */
  lineAt(distance: number) {
    const i = Math.floor(distance / trackStep)
    if (this.lineEnd < 0 || i >= this.lineEnd || i <= this.lineEnd - remembered + 1) return
    const a = this.line[i % remembered], b = this.line[(i + 1) % remembered], at = a + (b - a) * (distance / trackStep - i)
    return Number.isFinite(at) ? at : undefined
  }

  /** What a play makes of him this tick, on top of his own driving. */
  play(mind: Mind, ask?: number): Act {
    const { act, humans } = this, { racers, time, finish } = this.field, d = racers[mind.slot]
    act.wide = 0
    act.pace = 1
    // On the way to his place he drives for all he is worth, and one can see it.
    act.push = ask === undefined ? 0 : clamp(ask / 7 / Math.max(12, d.speed), -.05, .09)
    if (this.duel(mind.slot) && !this.ended) {
      const [a, b] = this.pair!, i = mind === a ? 0 : 1, other = racers[(i ? a : b).slot], gap = d.distance - other.distance
      const want = i === this.first ? 8 : -8
      act.push = clamp(act.push, -.04, .05) + clamp((want - gap) / 2.4 / Math.max(12, d.speed), -.07, .07)
      // Each on his own half, and doors together as they pass.
      const beside = Math.abs(gap) < 4.5, away = d.lateral >= other.lateral ? 1 : -1
      act.wide = beside ? (time % 3 < 1.1 ? -.9 * away : .5 * away) : (i ? 1 : -1) * 1.5
      return act
    }
    if (mind.sheet.id === 'joi') {
      for (let h = 0; h < humans.length; h++) {
        const p = racers[humans[h]], back = d.distance - p.distance
        if (this.waved[h] || this.waving || d.heath || p.heath || p.finished !== null || time < 16 || back < 5 || back > 24 || finish - d.distance < 420 || p.speed < 17) continue
        this.waved[h] = true
        this.waving = 3.4
        this.waveSide = d.lateral > p.lateral + .3 ? 1 : d.lateral < p.lateral - .3 ? -1 : d.lateral > 0 ? 1 : -1
        this.say('wave', mind.slot, humans[h])
      }
      if (this.waving) { act.wide = this.waveSide * 2.3; act.pace = .90 }
    }
    return act
  }
  /** The side he offers you, while he waves you by. */
  get offered() { return this.waving > 0 ? this.waveSide : 0 }
}
