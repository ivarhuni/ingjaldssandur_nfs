import * as T from 'three'
import type { FieldContext } from '../../field'
import type { V3 } from '../../story-acting'
import { makeHeroes } from '../../story-acting-rig'
import { Shovel } from './gear'
import type { House } from './house'
import { clamp, floor, lump as corner, mix, room, soft } from './layout'
import { Parts } from '../../story-machinery-parts'
import { Man, type Grip } from './man'
import { Heap, Lump, mousse, Splats, Stain, Steam, Threads } from './mousse'
import { LittleLoader } from './rigs'
import type { MokaSound } from './sound'
import { colours, type View, type Who } from './stage'
import { carried, gearPaint } from './indoors'

// What the three beats in the sheep house share: the two men, shovels, loaders, and all that flies and sticks.
// Everything hangs in the house and is made once, behind the loading card.

export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const hex = (who: Who) => new T.Color(colours[who]).getHex()

interface Pat { live: boolean, x: number, z: number, wide: number, age: number, lot: number, ax: number, az: number, stay: number }
/** What lies on the pale boards where something splashed: at most eight flat stars with arms and straw. They stay so many seconds, or until the gust takes them along. */
export class Pats {
  readonly mesh: T.InstancedMesh
  private readonly list: Pat[] = Array.from({ length: 8 }, () => ({ live: false, x: 0, z: 0, wide: 0, age: 0, lot: 0, ax: 0, az: 0, stay: 0 }))
  private next = 0
  private readonly m = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly p = V()
  private readonly s = V()
  constructor(splats: Splats, paint: T.Material) {
    // The star that hangs on the wall in beat 1, lying down: its shape and its paint are the same.
    this.mesh = new T.InstancedMesh(splats.stars.geometry, paint, 8)
    this.mesh.name = 'Moka · stars on the floor'; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.count = 0
  }
  get lying() { return this.list.filter(d => d.live) as readonly Readonly<Pat>[] }
  /** from: who is hit; it slides away from there. */
  lay(x: number, z: number, wide: number, from: { x: number, z: number }, stay = 0) {
    const d = this.list[this.next]; this.next = (this.next + 1) % 8
    const far = Math.hypot(x - from.x, z - from.z) || 1
    d.live = true; d.x = x; d.z = z; d.wide = wide; d.age = 0; d.stay = stay; d.lot = this.next * 2.4; d.ax = (x - from.x) / far; d.az = (z - from.z) / far
  }
  /** swept: how far the gust is, 0 to 1. */
  update(dt: number, swept: number) {
    const { m, q, p, s, mesh } = this
    let n = 0
    for (const [k, d] of this.list.entries()) {
      if (!d.live) continue
      d.age += dt
      const u = d.stay && !swept ? soft((d.age - d.stay) / .5) : soft((swept - .05 * k) / .6)
      if (u >= 1) { d.live = false; continue }
      const hit = d.age < .06 ? mix(.35, 1.2, d.age / .06) : 1 + .20 * Math.cos((d.age - .06) * 13) * Math.exp(-(d.age - .06) * 5), w = d.wide * hit * (1 - u)
      mesh.setMatrixAt(n++, m.compose(p.set(d.x + d.ax * .7 * u, floor + .003, d.z + d.az * .7 * u), q.setFromAxisAngle(up, d.lot + u), s.set(w, .038 / hit * (1 - u), w)))
    }
    mesh.count = n; if (n) mesh.instanceMatrix.needsUpdate = true
  }
  clear() { for (const d of this.list) d.live = false; this.mesh.count = 0 }
  dispose() { this.mesh.dispose() }
}

export class Work {
  readonly men: readonly [Man, Man]
  readonly shovels: readonly [Shovel, Shovel]
  readonly loaders: readonly [LittleLoader, LittleLoader]
  readonly paint = mousse()
  /** Of the shovels and the long straw. They leave the house before it gives back what hangs in it. */
  private readonly gear: T.Material
  readonly lumps: readonly Lump[]
  /** What swallows a loader, one for each; and the last lump in its corner. */
  readonly big: readonly [Heap, Heap]
  readonly last: Lump
  /** One long straw stands on top of it, as if stuck there; how tall the lump is drawn just now. */
  readonly straw = new T.Group()
  tall: number = corner.rest
  /** Which of the lumps somebody has: also one that is not seen for a moment, as while it hangs on a wall as a star. */
  private readonly taken = new Set<Lump>()
  readonly splats: Splats
  /** What splashes out in the beds: no wall of the room stops it. */
  readonly yard: Splats
  /** The stars on the boards; how far the gust has swept them, 0 to 1. */
  readonly pats: Pats
  swept = 0
  readonly threads: Threads
  readonly steam = new Steam()
  readonly stains: readonly [Stain, Stain]
  /** Where the lens is, in the house: the two look into it. */
  readonly eye = V(-2.45, 2.15, 4.9)
  constructor(readonly house: House, readonly ctx: FieldContext, rich: 0 | 1 | 2) {
    const { root, light } = house, pair = makeHeroes('bale'), gear = this.gear = light.wear(gearPaint())
    // Fat and soft, not varnished: only half of what boards give back of the door.
    light.wear(this.paint, '.28', carried)
    this.men = [new Man(pair.aron), new Man(pair.joi)]
    this.shovels = [new Shovel(1.0, .66, hex(0), gear, .20), new Shovel(1.25, .76, hex(1), gear, .30)]
    this.loaders = [new LittleLoader(0), new LittleLoader(1)]
    this.lumps = Array.from({ length: 8 }, (_, i) => new Lump(this.paint, 3 + i * 1.7))
    this.big = [new Heap(this.paint, { wide: 1.46, high: 1.0, long: 1.96 }, 2.2), new Heap(this.paint, { wide: 1.60, high: 1.24, long: 2.06 }, 5.9)]; this.last = new Lump(this.paint, 9.3, { big: true })
    this.splats = new Splats(this.paint, rich ? 120 : 60); this.yard = new Splats(this.paint, rich ? 60 : 30); this.threads = new Threads(this.paint, 12); this.pats = new Pats(this.splats, this.paint)
    const glass = new T.CircleGeometry(.094, 28).rotateY(Math.PI).translate(0, .115, -.0535)
    for (const l of this.loaders) for (const e of l.eyes) { const m = new T.Mesh(glass, this.lit); m.name = 'Moka · lit lamp'; m.visible = false; e.add(m); this.glasses.push(m) }
    // What will stick to them is measured while they stand upright with their arms down.
    for (const f of this.men) { root.add(f.root); f.place(0, floor, 7, 0); f.pose(0, {}) }
    this.stains = [new Stain(this.men[0].root, this.paint), new Stain(this.men[1].root, this.paint)]
    for (const o of [...this.men, ...this.shovels, ...this.loaders]) { root.add(o.root); light.dress(o.root) }
    for (const h of this.big) { h.grow(0, true); h.update(0); root.add(h.root) }
    for (const l of this.all) { l.mesh.visible = false; root.add(l.mesh) }
    const stalk = new Parts(), bend = (u: number) => [.10 * Math.sin(u * 2.4), .50 * u - .06, .05 * u * u] as const
    for (let k = 0; k < 6; k++) stalk.bar(0xe6c66c, .0085 - .0008 * k, [...bend(k / 6)], [...bend((k + 1) / 6)], 7)
    stalk.bar(0xcfa84e, .016, [...bend(1)], [bend(1)[0] - .02, bend(1)[1] + .09, bend(1)[2]], 7, .007)
    stalk.finish(this.straw, 'Moka · the long straw', gear).castShadow = true; root.add(this.straw); this.straw.visible = false
    root.add(this.splats.root, this.yard.root, this.threads.root, this.steam.root, this.pats.mesh)
    light.dress(this.splats.root); light.dress(this.yard.root); light.dress(this.threads.root)
    this.splats.walls = { x0: room.left + .06, x1: room.right - .46, z0: room.back + .04, z1: room.front - .02, top: 1.98 }
    this.steam.light.value.setRGB(.62, .52, .42)
    // In here the sun throws no shadow: soft balls of shade do it (indoors.ts). What never leaves the house is not drawn into its map.
    for (const o of [this.splats.root, this.threads.root, this.pats.mesh, this.straw, ...this.shovels.map(s => s.root), ...this.big.map(h => h.root), ...this.lumps.map(l => l.mesh), this.last.mesh, ...this.men.map(m => m.root), ...this.loaders.map(l => l.root)]) o.traverse(m => { m.castShadow = false })
    this.away()
  }
  /** The glass of the four lamps, lit: only while they look out of something. */
  readonly lit = new T.MeshBasicMaterial({ color: new T.Color(1.9, 1.8, 1.45), fog: false })
  private readonly glasses: T.Mesh[] = []
  private get all() { return [...this.lumps, this.last] }
  /** The last lump sits in its corner from the first shovelful on. By beat 3 it has risen, like dough. */
  corner(there: boolean, size: number = corner.size) {
    const { last } = this, { mesh } = last
    mesh.visible = there; mesh.scale.setScalar(size); this.tall = corner.rest; last.shape(up, corner.rest, 1); mesh.position.set(corner.x, floor + .31 * size * corner.rest, corner.z); mesh.quaternion.setFromAxisAngle(up, .5)
  }
  /** Nobody and nothing of it stands there. */
  away() { this.taken.clear(); this.straw.visible = false; this.pats.clear(); this.swept = 0; this.splats.clear(); this.yard.clear(); this.threads.clear()
    for (const o of [...this.men, ...this.shovels, ...this.loaders]) o.root.visible = false; for (const l of this.all) l.mesh.visible = false; for (const h of this.big) { h.grow(0, true); h.update(0) } }
  /** Winter boots: brown to the ankles, and otherwise clean. */
  boots() { for (const s of this.stains) s.cover(.12) }
  /** Yours until you give it back with free, seen or not. */
  lump() { const l = this.lumps.find(l => !this.taken.has(l)); if (!l) throw Error('Moka: no lump is free'); this.taken.add(l); l.mesh.visible = true; l.mesh.quaternion.identity(); l.shape(up, 1, 1); (l as { still?(): void }).still?.(); return l }
  /** His two lamps are on. */
  lamps(who: Who, on: boolean) { this.glasses[2 * who].visible = this.glasses[2 * who + 1].visible = on }
  free(l: Lump) { l.mesh.visible = false; this.taken.delete(l) }
  /** The straw stands where the top of the last lump is, and nods after it. */
  private stalk(dt: number) {
    const { straw, last: { mesh }, tall } = this, was = straw.position.y
    straw.visible = mesh.visible
    if (!straw.visible) return
    const s = mesh.scale.x, flies = mesh.position.y > floor + .36 * s * tall + .05
    straw.position.set(mesh.position.x, mesh.position.y + s * (flies ? .36 : .41 + .49 * (tall - 1)), mesh.position.z)
    const rush = clamp((straw.position.y - was) / Math.max(dt, 1e-3) * .22, -1, 1)
    this.nod += (-rush * 1.1 - this.nod) * (1 - Math.exp(-dt * 9))
    straw.rotation.set(flies ? -1.1 : .10 * Math.sin(this.time * 1.7) + this.nod * .6, 0, -.12 + .06 * Math.sin(this.time * 1.3))
  }
  private nod = 0
  /** Drops all round that are gone where they come down: on clean boards nothing round may lie. */
  spray(x: number, y: number, z: number, count: number, speed: number, wide: number, high = 1) {
    for (let k = 0; k < count; k++) { const a = 2.4 * k, far = wallFrom(x, z, Math.cos(a), Math.sin(a), c, b), s = Math.min(speed * (.6 + .4 * Math.sin(k * 1.7) ** 2), Math.max(.2, (far - .3) * 1.05)); this.splats.toss(b.set(x + Math.cos(a) * .15, y, z + Math.sin(a) * .15), Math.cos(a) * s, (1.2 + 1.7 * Math.abs(Math.sin(k * 2.3))) * high, Math.sin(a) * s, wide * (.7 + .6 * Math.abs(Math.sin(k * 3.1))), () => floor, 0, () => {}) }
  }
  /** One that flies from so high over a place to another, and lies there as a star. stay: seconds, 0 until the gust comes. */
  fling(x: number, y: number, z: number, dx: number, dz: number, up_: number, wide: number, stay = 0) {
    const { splats } = this, fall = (up_ + Math.sqrt(up_ * up_ + 2 * splats.gravity * y)) / splats.gravity
    splats.toss(b.set(x, floor + y, z), dx / fall, up_, dz / fall, .15, () => floor, 0, (px, _y, pz) => this.pats.lay(px, pz, wide, { x, z }, stay))
  }
  update(dt: number) { this.time += dt; this.stalk(dt); for (const l of this.lumps) if (l.mesh.visible) l.update(dt); if (this.last.mesh.visible) this.last.update(dt); this.splats.update(dt); this.pats.update(dt, this.swept); this.yard.update(dt); this.threads.update(dt); this.steam.update(dt) }
  /** What patters down and what snaps is heard, never more than twelve times a second. */
  heard(sound: MokaSound) {
    let last = -9
    this.splats.onland = (x, _y, _z, wide) => { if (this.time - last < .08) return; last = this.time; sound.pat(clamp((-1.8 - x) / 4, -1, 1), clamp(wide * 3, .2, .6)) }
    this.threads.onsnap = at => sound.snap(clamp((-1.8 - at.x) / 4, -1, 1))
  }
  private time = 0
  /** Soft shadows under them. */
  shade() {
    const { light } = this.house
    let n = 0
    for (const f of this.men) if (f.root.visible) { const r = f.child ? .24 : .27, { x, y, z } = f.root.position; n = light.ball(n, x, y + r * 1.1, z, r); n = light.ball(n, x, y + (f.child ? .78 : 1.02), z, r * 1.05); if (!f.child) n = light.ball(n, x, y + 1.5, z, .19) }
    for (const l of this.loaders) if (l.root.visible) { const { x, y, z } = l.root.position; n = light.ball(n, x, y + .5, z, .52) }
    if (this.last.mesh.visible) n = light.ball(n, corner.x, floor + .55, corner.z, .60)
    for (const l of this.lumps) if (l.mesh.visible) { const { x, y, z } = l.mesh.position; if (z < 12) n = light.ball(n, x, y, z, l.mesh.scale.x * .46) }
    light.count(n)
  }
  dispose() {
    for (const o of [...this.shovels, ...this.loaders]) { o.root.removeFromParent(); o.dispose() }
    for (const o of [...this.all.map(l => l.mesh), this.splats.root, this.yard.root, this.threads.root, this.steam.root, this.straw, this.pats.mesh, ...this.big.map(h => h.root)]) o.removeFromParent()
    this.straw.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose() })
    for (const l of [...this.all, ...this.big]) l.dispose()
    this.splats.dispose(); this.pats.dispose(); this.yard.dispose(); this.threads.dispose(); this.steam.dispose()
    for (const s of this.stains) s.dispose()
    this.paint.dispose(); this.gear.dispose(); this.lit.dispose(); this.glasses[0].geometry.dispose()
  }
}
export const up = V(0, 1, 0)

const e = new T.Euler(), q = new T.Quaternion(), a = V(), b = V(), c = V(), m = new T.Matrix4()
const hands: [Grip, Grip] = [{ at: V(), palm: [1, 0, 0], fingers: [0, -1, 0] }, { at: V(), palm: [-1, 0, 0], fingers: [0, -1, 0] }]
const cross = (p: V3, r: V3): V3 => [p[1] * r[2] - p[2] * r[1], p[2] * r[0] - p[0] * r[2], p[0] * r[1] - p[1] * r[0]]
/** Where the end of the shaft is before him, in metres over the boards and ahead, and how steeply it goes down from there. */
export interface Hold { y: number, z: number, dip: number, twist: number }
/** Puts the shovel where his hands have it, and gives back the hands. */
export function wield(man: Man, shovel: Shovel, { y, z, dip, twist }: Hold) {
  const yaw = man.yaw + twist, co = Math.cos(yaw), s = Math.sin(yaw), mesh = shovel.root
  q.setFromEuler(e.set(dip - shovel.rise, yaw, 0, 'YXZ'))
  a.set(man.at.x - co * .04 + s * z, floor + y, man.at.z + s * .04 + co * z).sub(b.copy(shovel.high).applyQuaternion(q))
  mesh.position.copy(a); mesh.quaternion.copy(q)
  mesh.updateMatrixWorld(true)
  man.root.position.copy(man.at); man.root.rotation.set(0, man.yaw, 0); man.root.updateMatrixWorld(true)
  hands[0].at.copy(shovel.high).applyMatrix4(mesh.matrixWorld); hands[1].at.copy(shovel.low).applyMatrix4(mesh.matrixWorld)
  // His fists close round the shaft, thumbs towards the blade.
  c.copy(shovel.low).sub(shovel.high).transformDirection(mesh.matrixWorld); c.transformDirection(m.copy(man.root.matrixWorld).invert())
  const way: V3 = [c.x, c.y, c.z]
  hands[0].palm = [.35, -.6, .1]; const f = cross(way, hands[0].palm); hands[0].fingers = [-f[0], -f[1], -f[2]]; hands[0].elbow = [-1, -.2, -.7]
  hands[1].palm = [-.45, .88, 0]; hands[1].fingers = cross(way, hands[1].palm); hands[1].elbow = [.9, -.6, .1]
  return hands
}

/** A lens with weight: it starts and stops softly and never cuts. slow is how quickly it follows. */
export class Glide {
  readonly now: View = { eye: V(), aim: V(), fov: 46 }
  private readonly rush = { eye: V(), aim: V(), fov: 0 }
  private jolt = 0
  private jolted = 9
  set(v: View) { this.now.eye.copy(v.eye); this.now.aim.copy(v.aim); this.now.fov = v.fov; this.rush.eye.setScalar(0); this.rush.aim.setScalar(0); this.rush.fov = 0 }
  /** Something heavy landed: at most four centimetres, and at once still again. */
  hit(strength: number) { this.jolt = Math.min(.038, .013 * strength); this.jolted = 0 }
  to(want: View, dt: number, slow = 1.8) {
    const { now, rush } = this, steps = Math.max(1, Math.ceil(dt * slow * 6)), h = dt / steps, w = slow
    this.jolted += dt
    for (let i = 0; i < steps; i++) {
      for (const k of ['eye', 'aim'] as const) { const v = rush[k]; v.addScaledVector(a.copy(want[k]).sub(now[k]), w * w * h).multiplyScalar(1 / (1 + 2 * w * h)); now[k].addScaledVector(v, h) }
      rush.fov = (rush.fov + (want.fov - now.fov) * w * w * h) / (1 + 2 * w * h); now.fov += rush.fov * h
    }
  }
  /** Into the world. */
  put(house: House, out: View) {
    const { now } = this, k = this.jolted > .5 ? 0 : this.jolt * (1 - this.jolted / .5) ** 2 * Math.sin(this.jolted * 46)
    house.at(now.eye.x, now.eye.y + k, now.eye.z, out.eye); house.at(now.aim.x, now.aim.y + k * .6, now.aim.z, out.aim); out.fov = now.fov
  }
}
export const view = (ex: number, ey: number, ez: number, ax: number, ay: number, az: number, fov: number): View => ({ eye: V(ex, ey, ez), aim: V(ax, ay, az), fov })
export const between = (p: View, r: View, u: number, out: View) => { out.eye.lerpVectors(p.eye, r.eye, u); out.aim.lerpVectors(p.aim, r.aim, u); out.fov = mix(p.fov, r.fov, u); return out }
/** The walls, seen from inside: where something thrown from a place in a direction would hit, and how the wall looks there. */
export function wallFrom(x: number, z: number, dx: number, dz: number, at: T.Vector3, face: T.Vector3) {
  let far = 99
  const hit = (d: number, nx: number, nz: number) => { if (d > .01 && d < far) { far = d; face.set(nx, 0, nz) } }
  if (dx < 0) hit((room.left + .06 - x) / dx, 1, 0); if (dx > 0) hit((room.right - .5 - x) / dx, -1, 0)
  if (dz < 0) hit((room.back + .05 - z) / dz, 0, 1); if (dz > 0) hit((room.front - .02 - z) / dz, 0, -1)
  at.set(x + dx * far, 0, z + dz * far)
  return far
}
export { clamp, soft }
