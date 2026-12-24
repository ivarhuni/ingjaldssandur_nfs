// Who touches whom, seen from outside. The rules of a touch are in contact.ts and
// only the race that is being driven knows them. Whoever draws or sounds it looks
// at where the cars are and how fast they were a moment ago, so a replay, a guest
// on the network and the second half of the picture see and hear the same knock.

export interface Watched {
  distance:number, lateral:number, speed:number, yaw:number, sideSpeed?:number, air?:number
  halfWidth:number, halfLength:number, finished:number | null
}
export interface Meeting {
  /** Places in the list. */
  a:number, b:number
  /** Nose to tail. Otherwise door to door. */
  nose:boolean
  /** On which side of the first the second is, right positive. */
  side:number
  /** Metres the second is ahead of the first. */
  gap:number
  /** How hard they met, 0 to 1. While doors rub it is how fast they slide along each other. */
  hard:number
}
const blank = ():Meeting => ({a:0, b:0, nose:false, side:1, gap:0, hard:0})
/** Metres of air that still count as touching: the cars are drawn after they have made way. */
const close = .15
/** Seconds between two knocks of the same pair. */
export const knockGap = .28

export class BumpWatch {
  /** What happened in this frame. Only the first hits and rubs of each list are of this frame. */
  readonly hit:Meeting[] = Array.from({length:6}, blank)
  readonly rub:Meeting[] = Array.from({length:8}, blank)
  hits = 0
  rubs = 0
  private readonly was:Float64Array
  private readonly rest:Float64Array
  private known = 0

  constructor(readonly room = 12) {
    this.was = new Float64Array(room * 2)
    this.rest = new Float64Array(room * room)
  }
  reset() { this.known = this.hits = this.rubs = 0; this.rest.fill(0) }

  /** One frame of a road so many metres round. Infinity is a road with two ends. */
  step(dt:number, cars:readonly (Watched | undefined)[], round:number) {
    this.hits = this.rubs = 0
    if (!(dt > 0)) return
    const n = Math.min(cars.length, this.room), {was, rest} = this, fresh = n !== this.known
    this.known = n
    for (let i = 0; !fresh && i < n; i++) {
      const a = cars[i]
      if (!a || a.finished !== null) continue
      for (let j = i + 1; j < n; j++) {
        const b = cars[j], pair = i * this.room + j
        rest[pair] = Math.max(0, rest[pair] - dt)
        if (!b || b.finished !== null || Math.abs((a.air ?? 0) - (b.air ?? 0)) > 1.2) continue
        const d = b.distance - a.distance, gap = Number.isFinite(round) ? d - Math.round(d / round) * round : d
        const offset = b.lateral - a.lateral, long = a.halfLength + b.halfLength - Math.abs(gap)
        const wide = a.halfWidth + b.halfWidth + Math.min(.45, Math.abs(a.yaw - b.yaw)) - Math.abs(offset)
        if (long < -close || wide < -close) continue
        const nose = long < wide, ahead = Math.sign(gap) || 1, side = Math.sign(offset) || 1
        // What they were doing before this frame. Speeds of a car that was hit from somewhere else count for nothing.
        const closing = nose ? ahead * (was[2 * i] - was[2 * j]) * .6 : side * (was[2 * i + 1] - was[2 * j + 1])
        if (closing > .9 && !rest[pair] && this.hits < this.hit.length) {
          rest[pair] = knockGap
          fill(this.hit[this.hits++], i, j, nose, side, gap, Math.min(1, closing / 7))
        }
        const pace = Math.min(a.speed, b.speed)
        if (pace > 5 && this.rubs < this.rub.length) fill(this.rub[this.rubs++], i, j, nose, side, gap, Math.min(1, pace / 45) * (nose ? .35 : .6 + .4 * Math.min(1, Math.abs(a.speed - b.speed) / 6)))
      }
    }
    for (let i = 0; i < n; i++) {
      was[2 * i] = cars[i]?.speed ?? 0
      was[2 * i + 1] = cars[i]?.sideSpeed ?? 0
    }
  }
}
function fill(m:Meeting, a:number, b:number, nose:boolean, side:number, gap:number, hard:number) {
  m.a = a; m.b = b; m.nose = nose; m.side = side; m.gap = gap; m.hard = hard
}
