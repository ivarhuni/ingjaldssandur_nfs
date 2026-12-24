import type { RoughPlan, Toy, ToyKind } from './rough-plan'
import type { BallState, RoughState, SeatRough, ToyHit } from './rough-run'
import type { Racer, Track } from './types'

// Who touched what, seen from the picture alone: for a race that keeps no
// record of the heath itself (rough-run.ts) the toys still burst. It changes
// nothing in the race. Rewound with it.

/** How far a car may be from a thing and still touch it, across and along, on top of the thing's own size. */
const reach: Partial<Record<ToyKind, number>> = { shoe: 1.5, washing: .7, trampoline: -.6 }
/** Seconds until a thing can be touched again. */
const again = 12
const none: ReadonlySet<ToyKind> = new Set(['ditch', 'hummocks', 'whoop', 'ramp', 'hollow', 'elfstone', 'plane', 'post', 'goal'])

export class ToyTouch implements RoughState {
  readonly hits: ToyHit[] = []
  serial = 0
  readonly touched: Float64Array
  readonly balls: BallState[] = []
  readonly seats: SeatRough[] = []
  private readonly sorted: readonly Toy[]
  private readonly last: number[] = []

  constructor(private readonly track: Track, readonly plan: RoughPlan) {
    const { toys } = plan
    this.sorted = toys.filter(t => !none.has(t.kind)).sort((a, b) => a.s - b.s)
    this.touched = new Float64Array(toys.reduce((n, t) => Math.max(n, t.id + 1), 0)).fill(-1)
  }
  standing(toy: number, time: number) { return this.touched[toy] < 0 || time - this.touched[toy] > again }
  reset() {
    this.hits.length = this.serial = this.last.length = 0
    this.touched.fill(-1)
  }

  watch(time: number, racers: readonly Racer[]) {
    const { length } = this.track
    for (let seat = 0; seat < racers.length; seat++) {
      const r = racers[seat], from = this.last[seat] ?? r.distance
      this.last[seat] = r.distance
      const gone = r.distance - from
      if (gone < 0 || gone > 30 || Math.abs(r.lateral) < this.track.width / 2 - 2) continue
      const s = ((r.distance % length) + length) % length, big = r.car.id.startsWith('massey'), half = big ? 1.1 : .95
      for (const t of this.sorted) {
        let along = s - t.s
        if (along > length / 2) along -= length
        else if (along < -length / 2) along += length
        if (along < -14 || along > 14 + gone) continue
        if (this.touched[t.id] >= 0 && !this.standing(t.id, time)) continue
        const c = Math.cos(t.yaw), n = Math.sin(t.yaw), dx = r.lateral - t.x, near = reach[t.kind] ?? 0
        const u = along * c + dx * n, v = -along * n + dx * c, nose = 2 + t.length / 2 + near * .4
        if (u < -nose || u > nose + gone + 1 || Math.abs(v) > half + t.width / 2 + near) continue
        if (t.kind === 'shoe' && t.size > 2.2 && (r as { air?: number }).air === 0) continue
        this.touched[t.id] = time
        const away = r.yaw
        this.hits.push({ toy: t.id, seat, time, speed: r.speed, dx: -v, away, weight: big ? 2.2 : r.car.id === 'motorbike' ? .4 : 1 })
        if (this.hits.length > 64) this.hits.shift()
        this.serial++
      }
    }
  }
}
