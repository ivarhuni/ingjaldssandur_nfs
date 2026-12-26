import { brekkaLane } from '../../descent-drives'
import { performance } from '../../performance'
import { road624 } from '../../road-624'
import { RoamDrive, type Ground } from '../../roam-drive'
import type { Car, Drive, Tune } from '../../types'

// The way home. Two stretches of the true road, joined in the powder of a drift: the heath
// from Guðnabúð, and the valley floor with the home lane up to the house. The
// car follows them by itself, he only says that it shall go. All numbers of the
// evening stand here, so that they can be proved without a picture.

export type Part = 'heath' | 'valley'
export interface Spot { x: number, z: number, yaw: number }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const wrap = (r: number) => Math.atan2(Math.sin(r), Math.cos(r))
export const smooth = (v: number, a = 0, b = 1) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u) }

/** Stations on Road 624. */
export const heath = { from: 45, /** In the last drift. */ to: 368, tail: 640 } as const
export const valley = { from: 3930, to: 5901 } as const
/** Metres along the lane where things happen, as measured on the lane itself. */
export const lane = { left: 300, west: 302, slow: 418, kolla: 430 } as const
const arc = 12
/** The last of the way: out of the ruts between the churns and the barn, and round to the lamp in the yard with the nose to the door. */
const ruts = 503, curl = [[21.5, -5], [12.6, -6.6], [4.2, -12.9]] as const

/** A line with a point every metre. */
export class Way {
  readonly xs: Float64Array
  readonly zs: Float64Array
  readonly count: number
  constructor(corners: readonly (readonly [number, number])[], soft = 0) {
    const metres = [0]
    for (let i = 1; i < corners.length; i++) metres.push(metres[i - 1] + Math.hypot(corners[i][0] - corners[i - 1][0], corners[i][1] - corners[i - 1][1]))
    const total = metres.at(-1)!, count = this.count = Math.floor(total)
    let xs = new Float64Array(count + 1), zs = new Float64Array(count + 1)
    for (let i = 0, k = 1; i <= count; i++) {
      const d = i * total / count
      while (k < corners.length - 1 && d > metres[k]) k++
      const t = clamp((d - metres[k - 1]) / (metres[k] - metres[k - 1] || 1), 0, 1)
      xs[i] = corners[k - 1][0] + (corners[k][0] - corners[k - 1][0]) * t
      zs[i] = corners[k - 1][1] + (corners[k][1] - corners[k - 1][1]) * t
    }
    // The corners of the drawn line are rounded, its two ends stay where they are.
    for (let pass = 0; pass < soft; pass++) {
      const x = xs.slice(), z = zs.slice()
      for (let i = 1; i < count; i++) { x[i] = (xs[i - 1] + 2 * xs[i] + xs[i + 1]) / 4; z[i] = (zs[i - 1] + 2 * zs[i] + zs[i + 1]) / 4 }
      xs = x; zs = z
    }
    this.xs = xs; this.zs = zs
  }
  get length() { return this.count }
  at(s: number, out: Spot = { x: 0, z: 0, yaw: 0 }) {
    const f = clamp(s, 0, this.count), i = Math.min(this.count - 1, Math.floor(f)), t = f - i, { xs, zs } = this
    out.x = xs[i] + (xs[i + 1] - xs[i]) * t
    out.z = zs[i] + (zs[i + 1] - zs[i]) * t
    // The heading turns over a few metres and not at every point.
    const a = Math.max(0, i - 1), b = Math.min(this.count, i + 2)
    out.yaw = Math.atan2(xs[b] - xs[a], zs[a] - zs[b])
    return out
  }
}

function road(from: number, to: number) {
  const out: [number, number][] = [], frame = road624.at(0)
  for (let s = from; s < to; s += 2) { const { x, z } = road624.at(s, frame).position; out.push([x, z]) }
  const { x, z } = road624.at(to, frame).position
  out.push([x, z])
  return out
}

/** Valley, a round turn to the right, and the lane. */
function home() {
  const points = brekkaLane.points.map(p => [p[0], p[1]] as [number, number])
  const at = road624.at(valley.to, road624.at(0)), px = at.position.x, pz = at.position.z
  const inn = Math.atan2(at.forward.x, -at.forward.z), next = points.find(p => Math.hypot(p[0] - px, p[1] - pz) > 30)!
  const out = Math.atan2(next[0] - points[0][0], points[0][1] - next[1])
  const turn = wrap(out - inn), reach = arc * Math.tan(Math.abs(turn) / 2)
  const straight = road(valley.from, valley.to - reach), [sx, sz] = straight.at(-1)!
  const leave = straight.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - straight[i][0], p[1] - straight[i][1]), 0)
  const side = Math.sign(turn), cx = sx + Math.cos(inn) * arc * side, cz = sz + Math.sin(inn) * arc * side
  const bend: [number, number][] = []
  for (let i = 1; i <= 16; i++) { const a = inn + turn * i / 16; bend.push([cx - Math.cos(a) * arc * side, cz - Math.sin(a) * arc * side]) }
  // The lane from where the turn leaves off.
  const rest: [number, number][] = []
  let gone = 0, total = 0
  for (let i = 0; i < points.length; i++) {
    if (i) gone += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
    if (gone > ruts) break
    if (gone > reach + 14) rest.push(points[i])
    total = gone
  }
  const from = rest.at(-1)!
  for (let i = 1; i <= 36; i++) {
    const t = i / 36, u = 1 - t, [a, b, c] = curl, at = (k: 0 | 1) => u ** 3 * from[k] + 3 * u * u * t * a[k] + 3 * u * t * t * b[k] + t ** 3 * c[k], last = rest.at(-1)!
    rest.push([at(0), at(1)])
    total += Math.hypot(at(0) - last[0], at(1) - last[1])
  }
  const way = new Way([...straight, ...bend, ...rest], 5)
  return { way, leave, bend: Math.abs(turn) * arc, laneAt: way.length - total }
}
const built = home()
export const heathWay = new Way(road(heath.from, heath.tail))
export const valleyWay = built.way
/** Metres along the valley's way where the road is left, and where the lane's own metres begin to count. */
export const leaves = built.leave, laneFrom = built.laneAt
/** From a station on the road, or a metre of the lane, to metres along the way of its part. */
function onWay(way: Way, guess: number, station: number) {
  const { x, z } = road624.at(station, road624.at(0)).position
  let best = Infinity, at = 0
  for (let i = Math.max(0, Math.floor(guess) - 60); i <= Math.min(way.count, guess + 60); i++) { const d = (way.xs[i] - x) ** 2 + (way.zs[i] - z) ** 2; if (d < best) { best = d; at = i } }
  return at
}
export const onHeath = (station: number) => onWay(heathWay, station - heath.from, station)
export const onValley = (station: number) => onWay(valleyWay, station - valley.from, station)
export const onLane = (metre: number) => laneFrom + metre

/** Drifts across the road: station, and how big. Uneven on purpose. */
export type DriftSize = 'small' | 'big'
export const driftPlan: readonly { part: Part, station: number, size: DriftSize }[] = [
  { part: 'heath', station: 105, size: 'small' }, { part: 'heath', station: 180, size: 'big' },
  { part: 'heath', station: 290, size: 'small' }, { part: 'heath', station: 372, size: 'big' },
  { part: 'valley', station: 4070, size: 'small' }, { part: 'valley', station: 4290, size: 'small' },
]
/** What happens where, in metres along the way of the part. */
export const cues = {
  through: onHeath(78), heathEnd: onHeath(heath.to),
  open: onValley(4000), saebol: onValley(4130), there: onValley(4150), astun: onValley(4480), hraun: onValley(4860), hrauned: onValley(5050),
  up: onValley(5620), look: onValley(5640), back: onValley(5750), ease: onValley(5820), junction: leaves,
  west: onLane(lane.west), slow: onLane(lane.slow), kolla: onLane(lane.kolla), windows: built.way.length - 40, lit: built.way.length - 1, stop: built.way.length,
} as const

/** The pace, m/s, for every metre: what the road asks for, and no harder on the brake or the pedal than a careful driver. */
function paces(length: number, wish: (s: number) => number, stops: boolean) {
  const v = new Float64Array(length + 1)
  for (let i = 0; i <= length; i++) v[i] = wish(i)
  if (stops) v[length] = 0
  for (let i = length - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * (stops && i > length - 12 ? .9 : 1.75)))
  for (let i = 1; i <= length; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * 1.5) || v[i])
  return v
}
const line = (s: number, a: number, va: number, b: number, vb: number) => va + (vb - va) * clamp((s - a) / (b - a), 0, 1)
const wishes: Record<Part, (s: number) => number> = {
  heath: () => 14,
  valley: s => s < cues.open + 6 ? 14 : s < leaves - 2 ? 18 : s < leaves + built.bend + 3 ? 6 : s < onLane(286) ? 11 : s < onLane(306) ? 8.5 : s < cues.slow ? 10 : line(s, cues.slow, 10, cues.stop - 9, 4.6),
}
export const pace: Readonly<Record<Part, Float64Array>> = { heath: paces(heathWay.length, wishes.heath, false), valley: paces(valleyWay.length, wishes.valley, true) }
export const paceAt = (part: Part, s: number) => { const v = pace[part], f = clamp(s, 0, v.length - 1), i = Math.min(v.length - 2, Math.floor(f)); return v[i] + (v[i + 1] - v[i]) * (f - i) }

/** n places in the valley from a to b, that he passes after equal times. */
export function evenly(n: number, a: number, b: number) {
  const step = .25, at: number[] = [], times = [0]
  for (let s = a; s < b; s += step) times.push(times.at(-1)! + step / Math.max(.5, paceAt('valley', s)))
  const whole = times.at(-1)!
  for (let i = 0, k = 0; i < n; i++) { while (k < times.length - 1 && times[k] < whole * i / (n - 1)) k++; at.push(Math.min(b, a + k * step)) }
  return at
}

export interface Pedals { throttle: number, brake: number, steer: number }
const limit = 20
/** The car on its way. The pedal says go, the way says how fast and where; steering moves it a little to the side. */
export class Homeward {
  readonly run: RoamDrive
  part: Part = 'heath'
  /** Metres along the way of this part, the furthest so far, and metres to the right of its middle. */
  s = 0
  far = 0
  lateral = 0
  /** It stands at the end of the lane. */
  arrived = false
  /** What is left of the pace: a drift takes some of it for a moment. */
  drag = 1
  private want = 0
  private side = 0
  private cursor = 0
  private close = 0
  private readonly aim: Spot = { x: 0, z: 0, yaw: 0 }
  private readonly controls: Drive = { steer: 0, throttle: 0, brake: 0, clutch: 0, boost: false, handbrake: false, shiftUp: false, shiftDown: false, reset: false }

  constructor(land: Ground, car: Car, tune: Tune) {
    const spec = performance(tune)
    this.run = new RoamDrive(land, { ...car, topSpeed: limit * 3.6 / spec.top, acceleration: 9 / spec.power, grip: 1 }, tune)
    this.place('heath', 0, 0)
  }
  get way() { return this.part === 'heath' ? heathWay : valleyWay }
  get speed() { return this.run.speed }
  /** Puts the car on the way, already rolling. */
  place(part: Part, s: number, speed: number) {
    const { run } = this
    this.part = part
    const { x, z, yaw } = this.way.at(s, this.aim)
    run.x = x; run.z = z; run.yaw = yaw
    run.speed = this.want = speed
    run.steer = 0
    this.s = this.far = s
    this.cursor = Math.round(s)
    this.lateral = this.side = this.close = 0
    this.arrived = false
  }
  private project() {
    const { run, way } = this, { xs, zs, count } = way, { x, z } = run
    let best = Infinity, at = this.cursor
    for (let i = Math.max(0, this.cursor - 12); i <= Math.min(count, this.cursor + 12); i++) { const d = (xs[i] - x) ** 2 + (zs[i] - z) ** 2; if (d < best) { best = d; at = i } }
    this.cursor = at
    const i = Math.min(at, count - 1), dx = xs[i + 1] - xs[i], dz = zs[i + 1] - zs[i], l = Math.hypot(dx, dz) || 1
    this.s = i + ((x - xs[i]) * dx + (z - zs[i]) * dz) / l
    this.lateral = ((x - xs[i]) * -dz + (z - zs[i]) * dx) / l
    this.far = Math.max(this.far, this.s)
  }
  update(dt: number, input: Pedals) {
    const steps = Math.max(1, Math.ceil(dt * 120 - 1e-9))
    for (let i = 0; i < steps; i++) this.tick(dt / steps, input)
  }
  private tick(dt: number, { throttle, brake, steer }: Pedals) {
    const { run, controls, way, part } = this
    // What the road allows here, and what he asks of it. A small hand that holds the pedal halfway gets home in time too.
    const cap = paceAt(part, this.s + run.speed * .12) * this.drag, going = throttle > .05 ? cap * Math.min(1, throttle / .6) : 0
    const rate = brake > .1 ? 6 : throttle > .05 ? this.want > going ? 9 : 3.1 : 1.7
    this.want = this.want < going ? Math.min(going, this.want + rate * dt) : Math.max(going, this.want - rate * dt)
    // Near the end the last metre is found by itself, and then it stands.
    if (part === 'valley' && this.s > way.length - .35) { this.arrived = true; this.want = 0; run.speed = 0 }
    else if (part === 'valley' && this.s > way.length - 6 && this.want > 0) this.want = Math.max(this.want, .5)
    const room = part === 'valley' && this.s > leaves - 6 ? .8 : 2.2, turning = part === 'valley' && this.s > leaves - 26 && this.s < leaves + 26 || part === 'valley' && Math.abs(this.s - cues.west) < 24 || part === 'valley' && this.s > way.length - 40
    const goal = turning ? 0 : clamp(steer, -1, 1) * room
    this.side += clamp(goal - this.side, -1, 1) * (1 - Math.exp(-dt * 1.7))
    // In a turn he looks less far, so that the car does not cut the corner.
    this.close += ((turning ? 1 : 0) - this.close) * (1 - Math.exp(-dt * 2.5))
    const ahead = way.at(this.s + 3.6 - .8 * this.close + Math.abs(run.speed) * (.5 - .1 * this.close), this.aim)
    const tx = ahead.x + Math.cos(ahead.yaw) * this.side, tz = ahead.z + Math.sin(ahead.yaw) * this.side
    const error = wrap(Math.atan2(tx - run.x, run.z - tz) - run.yaw)
    controls.steer = clamp(2.6 * error, -1, 1)
    controls.throttle = this.want / limit
    controls.brake = 0
    // The brake is his, but never backwards: the pace above already falls with it.
    run.speed = Math.min(run.speed, this.want + .4)
    run.update(dt, controls)
    this.project()
  }
}
