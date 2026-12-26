import * as T from 'three'
import type { Catcher } from './earth-fall'
import type { EarthSite } from './earth-site'
import type { Rocks } from './rock-body'
import { bedRoom, Lorry } from './roadworks-lorry'
import type { Track } from './types'

// The lorry's work: it stands beside the digger and sinks on its springs under
// every bucket; when it is full it goes along the road to the heap, the bed
// rises, the earth slides out, and it comes back empty. One way there and back,
// so it never has to turn: it backs up to the heap, or drives there for good.

export type HaulState = 'waits' | 'goes' | 'tips' | 'comes' | 'rests'
export interface Spot { x: number, z: number, heading: number }
/** A place along the road: metres along it, metres to its right, and which way it runs there. */
export function roadSpot(track: Track, station: number, lateral: number): Spot {
  const { position, right, forward } = track.at(station)
  return { x: position.x + right.x * lateral, z: position.z + right.z * lateral, heading: Math.atan2(forward.x, -forward.z) }
}
/** Its way, metres along the road and to its right. */
export interface HaulWay {
  /** Where its middle stands at the digger, and where it stops at the heap for the first load. */
  from: number, to: number
  /** How far to the right it stands at the digger, drives, and how much further right its tail turns at the heap. */
  beside: number, lane: number, turn: number
  /** Every load stops so much earlier: the heap grows. */
  shorter?: number
  /** Metres a second on the way, when it is not the usual walk. */
  fast?: number
  /** After the first load so many good buckets are enough. */
  few?: number
  /** It drives there nose first, over on to the verge, and tips behind it. */
  ahead?: boolean
}
/** So far it pulls away from the heap before its bed comes down. */
const clear = 1.6
const fast = 3.3, ramp = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

export class Haul {
  readonly lorry = new Lorry()
  state: HaulState = 'waits'
  /** Loads tipped on the heap. */
  heaped = 0
  /** Buckets that lie in it. */
  buckets = 0
  /** At the heap it stays. */
  stay = false
  /** Called when something falls in, when it drives off, when it begins to tip and when the load is out. */
  filled?: (volume: number, speed: number) => void
  left?: () => void; tipping?: () => void; tipped?: () => void
  /** 0 to 1: earth runs out of it now. */
  pours = 0
  /** Metres from the digger along its way, and metres a second, away from the digger. */
  s = 0; private speed = 0
  private t = 0
  /** Metres it has pulled away from the heap. */
  private off = clear
  private tick = 0
  private readonly mid = new T.Vector3()
  private readonly local = new T.Vector3()
  private readonly backward = new T.Matrix4()
  private readonly sign: number

  /** tip: the ground where it is emptied, when that is a place of its own. */
  constructor(private readonly site: EarthSite, private readonly track: Track, private readonly rocks: Rocks | undefined, readonly way: HaulWay, private readonly tip = site) {
    this.sign = Math.sign(way.to - way.from)
    this.listen()
    this.pose(0)
    rocks?.bed(this.lorry.bed, this.lorry.walls)
    rocks?.bed(this.lorry.gateRoot, this.lorry.tail.wall)
  }
  private readonly takes: Catcher = (x, y, z, vx, vy, vz, volume, mix, wet) => {
    // What is still in the air when it starts comes along.
    if (this.state !== 'waits' && !(this.state === 'goes' && this.s < 1)) return false
    if (!this.lorry.catch(x, y, z, vx, vy, vz, volume, mix, wet)) return false
    this.filled?.(volume, -vy)
    return true
  }
  /** What falls may fall into it. Once more after somebody has emptied the list. */
  listen() { const { catchers } = this.site.fall; if (!catchers.includes(this.takes)) catchers.push(this.takes) }
  get waits() { return this.state === 'waits' }
  /** How far its way is this time: the way there is also the way back. */
  get far() { return Math.abs(this.way.to - this.way.from) - (this.way.shorter ?? 0) * this.trip }
  private trip = 0
  /** 0 beside the digger, 1 at the heap. */
  get gone() { return this.s / this.far }
  /** For the digger: where the next bucket goes. They fill it from the headboard to the gate. */
  bed(into: T.Vector3) { return this.lorry.middle(into, [-.8, .45, -.35, .3][this.buckets & 3]) }
  /** How high the lorry stands over a place, for an arm that passes. */
  readonly over = (x: number, z: number) => {
    const { root } = this.lorry, dx = x - root.position.x, dz = z - root.position.z
    if (dx * dx + dz * dz > 34) return -1e9
    const p = this.local.set(x, root.position.y + 1, z).applyMatrix4(this.backward)
    if (Math.abs(p.x) > 1.85 || p.z > 3.6 || p.z < -4) return -1e9
    return root.position.y + (p.z < -.7 ? 3.5 : 2.55)
  }
  private lateral(s: number) {
    const { beside, lane, turn, ahead } = this.way, x = Math.max(0, s - (this.far - 11))
    return beside + (lane - beside) * ramp(s, .5, 11) + turn * (ahead ? ramp(s, this.far - 24, this.far - 7) : (x / 11) ** 2)
  }
  private place(s: number) { return roadSpot(this.track, this.way.from + this.sign * s, this.lateral(s)) }
  private pose(dt: number) {
    const { lorry } = this, a = this.place(this.s - .6), b = this.place(this.s + .6), p = this.place(this.s), { root } = lorry
    root.position.x = p.x; root.position.z = p.z
    // Its tail leads the way out, or its nose.
    const nose = this.way.ahead ? -1 : 1, heading = Math.atan2((a.x - b.x) * nose, (b.z - a.z) * nose), c = this.place(this.s + 2.4 * nose), d = this.place(this.s + 1.2 * nose), bend = Math.atan2(d.x - c.x, c.z - d.z) - heading
    lorry.heading = heading
    if (!dt) root.position.y = this.site.height(p.x, p.z)
    lorry.speed = -this.speed * nose
    lorry.steer = -Math.atan2(Math.sin(bend), Math.cos(bend)) * 1.6 * nose
    lorry.place(dt, this.site)
    this.backward.copy(root.matrixWorld).invert()
  }
  /** pace: 0 to 1, how much of its own time it has. */
  update(dt: number, pace = 1) {
    const { lorry, rocks, far } = this
    this.pours = 0
    if (this.state === 'waits') {
      this.speed = 0
      lorry.brake(true)
      if ((this.tick -= dt) <= 0) {
        this.tick = .15
        const was = lorry.rocks, now = lorry.rocks = rocks?.inside(lorry.bed, lorry.inside) ?? 0
        if (now > was + .02) { lorry.thump((now - was) * 2.6, 0, (Math.random() - .5)); this.filled?.(now - was, 3) }
      }
    } else if (this.state === 'goes' || this.state === 'comes') {
      const out = this.state === 'goes', left = out ? far - this.s : this.s, want = Math.min(out || lorry.tilt < .5 ? this.way.fast ?? fast : .8, Math.sqrt(2 * .9 * Math.max(0, left - .02))) * pace, v = Math.abs(this.speed), now = v + T.MathUtils.clamp(want - v, -3 * dt, 1.3 * dt)
      this.speed = out ? now : -now
      lorry.brake(want < v - .05)
      if (left < .06) {
        this.s = out ? far : 0; this.speed = 0
        if (out) { this.state = 'tips'; this.t = 0; this.tipping?.() } else { this.state = 'waits'; this.buckets = 0; this.trip = this.heaped; lorry.thump(-.25, 1.5) }
      }
    } else if (this.state === 'tips') {
      lorry.brake(true)
      this.t += dt * pace
      // The bed rises, and it creeps on a little, so that the load lies as a heap and not under its wheels.
      const { t } = this
      lorry.tilt = ramp(t, .5, 4)
      if (lorry.tilt > .22) { rocks?.gate(lorry.gateRoot, false); rocks?.release(lorry.bed) }
      this.pours = Math.min(1, lorry.box.stir * 8)
      this.speed = this.way.ahead && lorry.tilt > .6 && this.s < far + 1.1 ? .35 * pace : 0
      if (t > 4.6 && (lorry.load < .15 || t > 8)) {
        lorry.box.empty()
        lorry.rocks = 0
        this.heaped++
        this.state = this.stay ? 'rests' : 'comes'
        this.off = 0
        this.tipped?.()
      } else lorry.rocks = rocks?.inside(lorry.bed, lorry.inside) ?? 0
    } else {
      this.speed = !this.way.ahead && this.off < clear ? -.7 : 0
      lorry.brake(!this.speed)
    }
    if (this.state === 'comes' || this.state === 'rests') {
      // It pulls away from the heap with its bed up, and what still lies at the gate slides out behind it.
      this.off -= this.speed * dt
      if (this.way.ahead || this.off >= clear) lorry.tilt = Math.max(0, lorry.tilt - dt / 2.2)
      if (lorry.tilt < .1) rocks?.gate(lorry.gateRoot, true)
    }
    this.s = T.MathUtils.clamp(this.s + this.speed * dt, 0, far + (this.state === 'tips' || this.state === 'rests' ? 1.2 : 0))
    this.pose(dt)
    lorry.settle(dt, (x, y, z, vx, vy, vz, volume, mix, wet) => (this.state === 'waits' || this.s < this.far / 2 ? this.site : this.tip).fall.pour(x, y, z, vx, vy, vz, volume, mix, wet, .14))
    const roll = Math.abs(this.speed)
    if (roll > .6 && Math.random() < dt * roll * 3) for (const s of [-1, 1]) { const { x, z } = this.mid.set(s, .1, 2).applyMatrix4(lorry.root.matrixWorld); this.site.dust(x, z, .6, .025 + .005 * roll, .8) }
  }
  /** So full that it goes. */
  get full() { return this.lorry.load > bedRoom * .95 || this.buckets >= 4 && this.lorry.load > bedRoom * .6 || !!this.heaped && this.buckets >= (this.way.few ?? 9) && this.lorry.load > bedRoom * .45 || this.buckets >= 6 }
  /** Off it goes. */
  send() {
    if (this.state !== 'waits') return
    this.rocks?.lash(this.lorry.bed, this.lorry.inside)
    this.state = 'goes'
    this.left?.()
  }
  /** Beside the digger or at the heap, at once, so many loads into the work. off: so many metres of the way back it still has before it. */
  stand(at: 'digger' | 'heap', heaped: number, off = 0) {
    const { lorry } = this
    lorry.box.empty(); lorry.rocks = 0; lorry.tilt = 0
    this.heaped = this.trip = heaped; this.buckets = 0; this.speed = 0
    this.state = at === 'digger' ? off ? 'comes' : 'waits' : 'rests'
    this.s = at === 'digger' ? off : this.far
    this.off = clear
    this.pose(0)
  }
}
