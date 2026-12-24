import { foldPlan, heapPlaces, inFold } from '../../herd-fold'
import { Flock, heapOf, type Ground2 } from '../../herd-mind'

// Twelve sheep in one file, and a gate that stands to the left or to the right.
// The first one waits at it for as long as it stands wrong: nobody goes astray here,
// and nobody has to hurry.

/** Who comes when: 0 a white one, 1 a dark one. Six and six. */
export const file = [0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1, 0] as const
const coats = [['white', 'clean'], ['black', 'blackSocks', 'blackBlaze']] as const
/** Seconds the first one waits before a held pedal swings the gate for it. Never the same twice in a row. */
const patience = [1.5, .9, 1.3, .7, 1.1, 1.6, .8, 1.2, .9, 1.4, .7, 1.1] as const
/** Metres before the gate where the first one stands, and from one to the next. */
const halt = .8, gap = 1.5
/** Which way each heap lies, from north towards east: the white ones on the left of whoever looks in over the gate. */
const ways = [1, -1] as const
const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x

export class Gate {
  readonly flock: Flock
  /** 1 open to the white ones, -1 to the dark ones. It begins wrong. */
  side: 1 | -1 = -1
  /** Where the leaves really are on their way there. */
  swing = -1
  /** How many have gone through. */
  through = 0
  /** Seconds the first one has stood before a gate that is wrong. */
  waited = 0
  /** Said once for each: it goes through now. */
  went?: { id: number; x: number; z: number }
  /** Metres along the file: 0 at the mouth of the race. */
  private readonly s = file.map((_, i) => foldPlan.race - halt - gap * i)
  private readonly pace = file.map(() => 0)
  private readonly free: { x: number; z: number }[][]

  constructor(private readonly c: { x: number; z: number }, land: Ground2) {
    const seen = [0, 0]
    this.free = heapPlaces(c).map(list => [...list])
    this.flock = new Flock(land, { count: file.length, seed: 5, rams: 0, lambs: .25, coats: file.map(kind => { const row = coats[kind]; return row[seen[kind]++ % row.length] }) })
    this.flock.sheep.forEach(s => this.flock.keep(s.id, 8, c.x, c.z))
    this.stand(0)
  }
  /** Which way the first one wants to go, or 0 when all of them are through. */
  get wants(): 1 | -1 | 0 { return this.through < file.length ? ways[file[this.through]] : 0 }
  /** It stands there, and the gate stands wrong. */
  get waits() { return !!this.wants && this.side !== this.wants && this.s[this.through] > foldPlan.race - halt - .25 }
  /** The last one is in its pen. */
  get settled() { return this.through === file.length && this.flock.sheep.every(s => Math.hypot(s.x - s.keptX, s.z - s.keptZ) < 1.2) }

  /** hand: the way somebody swings it, or 0. pedal: it is held down. */
  update(dt: number, hand: 1 | -1 | 0, pedal: boolean) {
    const { flock, c } = this
    if (hand) this.side = hand
    this.waited = this.waits ? this.waited + dt : 0
    if (pedal && !hand && this.waited > patience[this.through]) this.side = this.wants || this.side
    this.swing += (this.side - this.swing) * (1 - Math.exp(-9 * dt))
    flock.update(dt)
    this.went = undefined
    if (this.wants && this.swing * this.wants > .82 && this.s[this.through] > foldPlan.race - halt - .1) {
      const s = flock.sheep[this.through], heap = heapOf(s.coat), to = this.free[heap].shift() ?? c, door = inFold(c, this.wants * .62, foldPlan.inner + 6.6)
      flock.keep(s.id, heap, to.x, to.z, door.x, door.z)
      s.haste = 1.1
      this.went = { id: s.id, x: s.x, z: s.z }
      this.through++
    }
    this.stand(dt)
  }
  /** The others move up. */
  private stand(dt: number) {
    const { flock, c, s, pace } = this
    for (let i = this.through; i < file.length; i++) {
      const one = flock.sheep[i], room = foldPlan.race - halt - gap * (i - this.through) - s[i], want = clamp(room * 2.4, 0, 2.6)
      pace[i] += clamp(want - pace[i], -9 * dt, 4.5 * dt)
      s[i] += pace[i] * dt
      // In the ring behind the race the file is no ruler.
      const back = Math.max(0, -s[i])
      one.x = c.x + Math.min(.7, back * .16) * Math.sin(i * 2.3)
      one.z = c.z - foldPlan.inner - s[i]
      one.yaw = Math.PI + .10 * Math.sin(i * 1.7) * Math.min(1, back)
      one.vx = 0
      one.vz = -(one.pace = pace[i])
      if (one.act !== 'stand') one.act = 'stand'
      one.until = flock.clock + 1
    }
  }
}
