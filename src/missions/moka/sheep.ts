import * as T from 'three'
import { coatRow, sheepCoats } from '../../creatures/coats'
import { Herd } from '../../creatures/herd'
import { packOf } from '../../creatures/pack'
import { Beast, Rig, sheepWay } from '../../creatures/rig'
import { plot, seen } from './growth'

// The eight sheep of the house. When the flowers are open its door opens, and they pour out one behind another, leap over
// the yard onto the grass, spread and graze close to the lens, their faces to it. The last one stops on the threshold, looks back at the shining boards,
// wipes its forefeet, and leaps after them.

export const many = 8
const coats = ['white', 'brown', 'clean', 'white', 'grey', 'black', 'pied', 'white'] as const
/** Metres and seconds of one leap, and how high. */
const leap = { long: 4.4, secs: .55, high: 1.05 } as const
/** Seconds between two of them. */
const apart = .45
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const soft = (u: number) => { const v = clamp(u); return v * v * (3 - 2 * v) }
type Ground = (x: number, z: number) => number
/** Where each grazes and how far it stands turned away from the lens: on the flowers, and at least ten metres from the machines. The last comes the shortest way. */
const spots = [[80.7, 6.2, .75], [85.4, 14.6, .5], [83.2, 10.4, 1.0], [73.2, 10.2, -.9], [75.6, 13.6, -.5], [80.8, 13.6, .4], [78.3, 8.9, -.35], [76.2, 6.0, -.6]] as const

export class Flock {
  readonly root = new T.Group()
  readonly beasts: Beast[] = []
  private readonly herd?: Herd
  private readonly plain?: T.InstancedMesh
  private readonly m = new T.Matrix4()
  private readonly ways: { x: number, z: number, at: number }[][] = []
  private readonly was: { x: number, z: number }[] = []
  private clock = 0
  /** Seconds since the door opened, or -1: nobody sees them. */
  t = -1
  constructor(private readonly ground: Ground) {
    this.root.name = 'Moka · eight sheep'
    const pack = packOf('sheep')
    for (let i = 0; i < many; i++) {
      const b = new Beast(0, 0, 0, .98 + .10 * (i * .37 % 1), .13 + i * .117)
      b.coat = [...coatRow(sheepCoats[coats[i]]), i % 3 === 1 ? 1 : 0]
      b.broad = .96 + .12 * (i * .61 % 1); b.big = .98 + .06 * (i * .43 % 1)
      this.beasts.push(b); this.was.push({ x: 0, z: 0 })
    }
    if (pack) { this.herd = new Herd(pack, new Rig(pack, sheepWay), many, 'sheep on the field', pack.measure.tall); this.herd.beasts.push(...this.beasts); this.root.add(this.herd.root) } else {
      this.plain = new T.InstancedMesh(new T.CapsuleGeometry(.27, .5, 3, 8).rotateX(Math.PI / 2).translate(0, .55, 0), new T.MeshLambertMaterial(), many)
      this.plain.frustumCulled = false; this.root.add(this.plain)
    }
    this.root.visible = false
  }
  /** Once, behind the loading card: their ways out of this door, which looks along dx, dz. */
  prepare(door: T.Vector3, dx: number, dz: number) {
    this.ways.length = 0
    for (let i = 0; i < many; i++) {
      const [sx, sz] = spots[i], way: [number, number][] = [[door.x - dx * 2.6, door.z - dz * 2.6], [door.x + dx * 1.2, door.z + dz * 1.2], [door.x + dx * 6, door.z + dz * 6 + (i % 3 - 1) * .8]]
      // Down from the yard to the corner of the field, and there each its own way.
      way.push([plot.x0 - 3.5 + (i % 4) * 1.3, plot.z0 - 13 + (i % 3) * 1.6], [plot.x0 + 3 + (i % 4) * 1.6, plot.z0 - 1 + (i % 2) * 2], [sx, sz])
      const curve = new T.CatmullRomCurve3(way.map(([x, z]) => new T.Vector3(x, 0, z)), false, 'centripetal'), long = curve.getLength(), list: { x: number, z: number, at: number }[] = []
      for (let k = 0; k <= 60; k++) { const p = curve.getPointAt(k / 60); list.push({ x: p.x, z: p.z, at: long * k / 60 }) }
      this.ways.push(list)
      this.there[i] = this.starts(i) + (long - (i === many - 1 ? 2.75 : 0)) / (leap.long / leap.secs) + 1.5
    }
  }
  /** They stand behind the door, unseen. */
  behind() {
    this.t = -1; this.stare = false; this.told.fill(0); this.hops.fill(-9); this.next = [0, 0]
    this.place(0)
    this.beasts.forEach((b, i) => { b.fresh = true; this.was[i].x = b.x; this.was[i].z = b.z })
  }
  /** A press of one of the two: one of his sheep leaps straight up out of the flowers. False while none of his is there. */
  hop(who: 0 | 1) {
    for (let k = 0; k < many / 2; k++) { const i = (this.next[who] + k) % (many / 2) * 2 + who; if (this.t > this.there[i] && this.t - this.hops[i] > .8) { this.hops[i] = this.t; this.next[who] = (i >> 1) + 1; return true } }
    return false
  }
  /** The picture has jumped: the last one comes leaping in, so many metres before its place, and the others are there. */
  arrive(left: number) {
    const i = many - 1, way = this.ways[i], long = way[way.length - 1].at - 2.75
    let own = this.t - this.starts(i)
    while (own < 30 && this.gone(i, own, long) < long - left) own += 1 / 60
    this.t = Math.max(this.t, this.starts(i) + own)
    this.place(0); this.beasts.forEach(b => { b.fresh = true })
  }
  private readonly told = new Float64Array(many)
  /** Where grass has been eaten, and how much of it. */
  eaten(tell: (x: number, z: number, amount: number) => void) { for (let i = 0; i < many; i++) { const u = Math.min(1, (this.t - this.there[i] + 1) / 1.6); if (this.t >= 0 && u > 0 && this.told[i] < 1) { this.told[i] = u; const b = this.beasts[i]; tell(b.x + .5 * Math.sin(b.yaw), b.z + .5 * Math.cos(b.yaw), u) } } }
  private next = [0, 0]
  private readonly hops = new Float64Array(many).fill(-9)
  /** Second at which each has come to its place. */
  private readonly there = new Float64Array(many)
  /** A place so many metres ahead of the last one on its way. */
  ahead(metres: number, out: T.Vector3) { const i = many - 1, way = this.ways[i], s = 2.75 + this.gone(i, this.t - this.starts(i), way[way.length - 1].at - 2.75); this.read(way, Math.min(s + metres, way[way.length - 1].at), this.spot); return out.set(this.spot.x, 0, this.spot.z) }
  /** All of them stop eating at once and look at whoever looks at them. */
  stare = false
  go() { this.t = 0; this.root.visible = true }
  hide() { this.t = -1; this.root.visible = false }
  /** Second at which this one sets off. The last one has something to do first. */
  starts(i: number) { return i === many - 1 ? this.last + 2.7 : i * apart }
  /** When the last one comes to the threshold. */
  readonly last = many * apart
  /** Metres it has gone after so many seconds on the way: a run up, then leap after leap. */
  private gone(i: number, t: number, long: number) { const v = leap.long / leap.secs, slow = long - 9, s = Math.max(0, t) * v - .6 * (1 - Math.exp(-Math.max(0, t) * 2)); return s < slow ? s : long - 9 * Math.exp(-(s - slow) / 5) }
  /** Everybody stands on the grass and eats. */
  get grazing() { let last = 0; for (const s of this.there) last = Math.max(last, s); return this.t > last + 1.2 }
  private read(way: { x: number, z: number, at: number }[], s: number, out: { x: number, z: number, yaw: number }) {
    let k = 1
    while (k < way.length - 1 && way[k].at < s) k++
    const a = way[k - 1], b = way[k], u = clamp((s - a.at) / Math.max(1e-3, b.at - a.at))
    out.x = a.x + (b.x - a.x) * u; out.z = a.z + (b.z - a.z) * u; out.yaw = Math.atan2(b.x - a.x, b.z - a.z)
  }
  private readonly spot = { x: 0, z: 0, yaw: 0 }
  private place(dt: number) {
    const { ways, spot, t } = this
    if (!ways.length) return
    for (let i = 0; i < many; i++) {
      const b = this.beasts[i], way = ways[i], long = way[way.length - 1].at, own = t - this.starts(i), wipes = i === many - 1
      let s = this.gone(i, own, long), air = 0, tuck = 0
      b.paw = 0; b.look = 0
      if (wipes && own < 0) {
        // It walks up to the threshold and stands there: a look back, then left and right on the mat.
        const u = t - this.last, up = 2.75
        s = up * soft((u + .4) / .8)
        if (u > .3 && u < 1.0) { b.look = 1; const e = way[0]; b.lookX = e.x; b.lookZ = e.z; b.lookY = this.ground(e.x, e.z) + .2 }
        b.paw = u > .9 && u < 2.6 ? 2.1 : 0
      } else if (wipes) s = 2.75 + this.gone(i, own, long - 2.75)
      this.read(way, clamp(s, 0, long), spot)
      if (own > .25 && s < long - 5) {
        const u = (own + i * .13) / leap.secs % 1, big = .75 + .25 * Math.sin(i * 2.1 + Math.floor((own + i * .13) / leap.secs) * 1.7)
        air = leap.high * big * 4 * u * (1 - u); tuck = Math.sin(Math.PI * clamp(u * 1.15 - .05))
      }
      const eaten = t - this.there[i], step = Math.max(dt, 1e-3), w = this.was[i]
      b.x = spot.x; b.z = spot.z; b.vx = dt ? (b.x - w.x) / step : 0; b.vz = dt ? (b.z - w.z) / step : 0
      w.x = b.x; w.z = b.z
      // On the last metres it turns its face to whoever looks on.
      const want = Math.atan2(seen.x - b.x, seen.z - b.z) + spots[i][2], off = Math.atan2(Math.sin(want - spot.yaw), Math.cos(want - spot.yaw))
      b.yaw = spot.yaw + off * soft((s - long + 5) / 4.6)
      const jump = (t - this.hops[i]) / .62
      if (jump > 0 && jump < 1) { air = 1.25 * 4 * jump * (1 - jump); tuck = Math.sin(Math.PI * jump) }
      b.air = air; b.tuck = tuck
      // Now and then one lifts its head and chews at the lens.
      const up = this.stare || jump > 0 && jump < 2.2 || eaten > 2.4 && Math.sin(this.clock * .8 + i * 2.2) > .8
      if (up) { b.look = 1; b.lookX = this.eye.x; b.lookY = this.eye.y; b.lookZ = this.eye.z }
      b.graze = eaten > 0 && !up ? 1 : 0; b.chew = eaten > .6 && !(this.stare && i % 3) ? 1 : .2
      const e = (this.clock + b.seed * 11) % (2.6 + 3 * b.seed); b.blink = e < .16 ? Math.sin(Math.PI * e / .16) : 0
    }
  }
  private readonly eye = new T.Vector3()
  update(dt: number, eye: T.Vector3) {
    if (this.t < 0) return
    this.eye.copy(eye)
    this.t += dt; this.clock += dt
    this.place(dt)
    if (this.herd) this.herd.update(dt, [eye], this.ground, true)
    else for (let i = 0; i < many; i++) { const b = this.beasts[i]; this.plain!.setMatrixAt(i, this.m.makeRotationY(b.yaw).setPosition(b.x, this.ground(b.x, b.z) + b.air, b.z)); this.plain!.instanceMatrix.needsUpdate = true }
  }
  dispose() { this.herd?.dispose(); if (this.plain) { this.plain.geometry.dispose(); (this.plain.material as T.Material).dispose(); this.plain.dispose() } this.root.removeFromParent() }
}
