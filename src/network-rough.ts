import { roundForWire } from './network-powers'
import type { RoughRun } from './rough-run'
import type { Race } from './race'

// The heath over the network. The host plays it, everybody else is told what
// was hit and where the balls are. A guest who missed a packet catches up:
// each one carries the last hits again, with the number of the newest.

/** A car beside the road or in the air: height of its feet, air, tilt, climb, heave, how far off the road. */
export type WildSeat = [stand: number | null, air: number, tilt: number, climb: number, heave: number, heath: number]
/** leap, chain, seconds left of it, last leap home, its size, shoes, last string, last pay, last landing with its fall, flight and burst, and out of the road */
type WildLuck = [number, number, number, number, number, number, number, number, number, number, number, number, 0 | 1]
type WildHit = [toy: number, seat: number, time: number, speed: number, dx: number, away: number, weight: number]
type WildBall = [toy: number, s: number, x: number, y: number, vs: number, vx: number, vy: number, turn: number, scored: number, touched: number]
export interface RoughFrame { serial: number, hits: WildHit[], balls: WildBall[], luck: WildLuck[] }

const kept = 24
const near = (n: unknown, size: number) => Number.isFinite(n) && Math.abs(n as number) <= size

export function readWild(p: Race['player']): WildSeat | undefined {
  if (p.stand === undefined && !p.air && !p.heath) return
  return [p.stand === undefined ? null : roundForWire(p.stand), ...[p.air, p.tilt, p.climb, p.heave, p.heath].map(roundForWire)] as WildSeat
}
export function validWild(w: unknown) {
  return w === undefined || Array.isArray(w) && w.length === 6 && (w[0] === null || near(w[0], 2000)) &&
    near(w[1], 60) && w[1] >= 0 && near(w[2], 1) && near(w[3], 60) && near(w[4], 60) && near(w[5], 1) && w[5] >= 0
}

export function readRough(run: RoughRun): RoughFrame {
  return {
    serial: run.serial,
    hits: run.hits.slice(-kept).map(h => [h.toy, h.seat, ...[h.time, h.speed, h.dx, h.away, h.weight].map(roundForWire)] as WildHit),
    balls: run.balls.filter(b => run.touched[b.toy] >= 0)
      .map(b => [b.toy, ...[b.s, b.x, b.y, b.vs, b.vx, b.vy, b.turn, b.scored, run.touched[b.toy]].map(roundForWire)] as WildBall),
    luck: run.seats.map(s => [...[s.leap, s.chain, s.left, s.home, s.homeSize, s.shoes, s.string, s.paid, s.landed, s.slam, s.aloft, s.burst].map(roundForWire), s.out ? 1 : 0] as WildLuck),
  }
}
const list = (a: unknown, most: number, size: number): a is number[][] =>
  Array.isArray(a) && a.length <= most && a.every(q => Array.isArray(q) && q.length === size && q.every(n => near(n, 100000)))
export function validRough(f: unknown, seats: number): f is RoughFrame | undefined {
  if (f === undefined) return true
  const r = f as RoughFrame
  return !!r && Number.isInteger(r.serial) && r.serial >= 0 && list(r.hits, kept, 7) && list(r.balls, 64, 10) && list(r.luck, 12, 13) &&
    r.luck.length === seats && r.hits.every(h => Number.isInteger(h[0]) && h[0] >= 0 && Number.isInteger(h[1]) && h[1] >= 0 && h[1] < seats) &&
    r.balls.every(b => Number.isInteger(b[0]) && b[0] >= 0)
}

/** Shows a packet on this computer. seats[i] is the place of the host's seat i in the local race; time is the local clock. */
export function showRough(run: RoughRun, older: RoughFrame | undefined, newer: RoughFrame | undefined, mix: number, seats: readonly number[], time: number) {
  if (!newer) return
  const first = newer.serial - newer.hits.length
  for (let i = Math.max(0, run.serial - first); i < newer.hits.length; i++) {
    const [toy, seat, at, speed, dx, away, weight] = newer.hits[i]
    // A guest sees the race a moment late, and this too.
    if (at > time) break
    run.tell({ toy, seat: seats[seat], time: at, speed, dx, away, weight }, first + i + 1)
  }
  for (const b of run.balls) {
    const z = newer.balls.find(q => q[0] === b.toy), a = older?.balls.find(q => q[0] === b.toy) ?? z
    if (!z || !a) { run.rest(b); continue }
    const lap = run.track.length, step = z[1] - a[1] - Math.round((z[1] - a[1]) / lap) * lap, far = Math.abs(step) > 20
    const blend = (i: number) => far ? z[i] : a[i] + (z[i] - a[i]) * mix
    b.s = far ? z[1] : (a[1] + step * mix + lap) % lap
    b.x = blend(2); b.y = blend(3); b.turn = blend(7)
    b.vs = z[4]; b.vx = z[5]; b.vy = z[6]; b.scored = z[8]
    run.touched[b.toy] = z[9]
  }
  newer.luck.forEach((q, i) => {
    const [leap, chain, left, home, homeSize, shoes, string, paid, landed, slam, aloft, burst, out] = q
    Object.assign(run.seats[seats[i]], { leap, chain, left, home, homeSize, shoes, string, paid, landed, slam, aloft, burst, out: !!out })
  })
}
