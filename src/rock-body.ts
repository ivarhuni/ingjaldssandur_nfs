import type * as Rapier from '@dimforge/rapier3d-compat'
import * as T from 'three'
import type { EarthSite } from './earth-site'
import { EarthGround } from './earth-ground'
import { boulder, part, type Boulder, type BoulderPlan } from './rock-shape'
import { blowRoom, rockDepth, rockMaterial, rockUniforms, type RockUniforms } from './rock-look'

// Rock that lies in the way and can be broken. A boulder stands until the hammer
// has driven its cracks right through; then it goes to pieces along them, and the
// pieces are heavy things of their own: they roll, knock against each other, come
// to rest, are struck again, are carried off in the bucket, or are crushed to
// gravel under the tracks, which is the same matter the ground is made of.

type Api = typeof Rapier
let api: Api | undefined, loading: Promise<void> | undefined
/** Fetches the physics. Ask for it while the mission loads. */
export function rockPhysics(): Promise<void> {
  return loading ??= import('@dimforge/rapier3d-compat').then(async a => { await a.init(); api = a }).catch(() => { /* boulders then go straight to gravel */ })
}

const stone = Float32Array.of(.06, 0, 0, .94), grey = Float32Array.of(.30, .02, 0, .68)
const groundBits = 1 << 16 | 0xffff, rockBits = 2 << 16 | 0xffff
/** Cubic metres a bucket takes in one piece; what is larger wants the hammer. */
export const large = .8
const v = new T.Vector3(), w = new T.Vector3(), q = new T.Quaternion(), r3 = new T.Matrix4(), one = new T.Vector3(1, 1, 1)

export class RockPiece {
  /** Where its middle is, how it is turned, and its middle in the boulder it came from. */
  readonly at = new T.Vector3(); readonly q = new T.Quaternion(); readonly mid = new T.Vector3()
  readonly v = new T.Vector3()
  /** stands: part of the hill. loose: rolls and rests. held: something carries it. gone: gravel now. */
  state: 'stands' | 'loose' | 'held' | 'gone' = 'stands'
  damage = 0; need = 1; volume = 0; radius = 0
  carrier?: T.Object3D
  /** Where it lies in what carries it, and how far it has settled there. */
  readonly seat = new T.Vector3(); readonly from = new T.Vector3(); readonly local = new T.Quaternion(); settled = 1
  body?: Rapier.RigidBody
  under = 0; rest = 0; age = 0
  /** So old it comes to rest: sooner in a bed than on the ground. */
  calm = 1.6
  /** Too much for a bucket: this one wants the hammer. */
  get tough() { return this.state !== 'gone' && this.parts.length > 1 && (this.state === 'stands' || this.volume > large) }
  constructor(readonly rock: Rock, readonly parts: number[]) {
    const { shards } = rock.boulder
    for (const i of parts) { this.mid.addScaledVector(shards[i].at, shards[i].volume); this.volume += shards[i].volume }
    this.mid.divideScalar(this.volume)
    for (const i of parts) this.radius = Math.max(this.radius, shards[i].at.distanceTo(this.mid) + shards[i].radius)
    // Three blows, whatever it is.
    this.need = 3
  }
  /** Somewhere in the valley, seen from the boulder it was. */
  local_(x: T.Vector3, into: T.Vector3) { return into.copy(x).sub(this.at).applyQuaternion(q.copy(this.q).invert()).add(this.mid) }
}
export interface Rock { readonly boulder: Boulder, readonly mesh: T.Mesh, readonly uniforms: RockUniforms, readonly reach: Float32Array, blow: number, moved: boolean }
export interface Blow { piece: RockPiece, broke: boolean, /** 0 to 1: how near it is to going. */ far: number }

export class Rocks {
  readonly rocks: Rock[] = []
  readonly pieces: RockPiece[] = []
  /** Where a machine with people in it stands: what goes apart near it falls away from it, and rolls no nearer than this many metres. */
  shy?: { readonly x: number, readonly z: number }; room = 0
  /** A boulder or a piece went apart here: into so many. */
  broke?: (x: number, y: number, z: number, volume: number, into: number) => void
  /** A piece came down or knocked against another. */
  knocked?: (x: number, y: number, z: number, volume: number, speed: number) => void
  private world?: Rapier.World
  private earth?: Rapier.Collider
  private heights = new Float32Array()
  private readonly grid
  private clock = 0
  private dirty = true
  private readonly beds: { root: T.Object3D, body: Rapier.RigidBody }[] = []
  /** Firm ground at another place, where pieces are set down. */
  floor(x: number, y: number, z: number, half = 9) { const world = this.start(); if (world && api) world.createCollider(api.ColliderDesc.cuboid(half, .5, half).setTranslation(x, y - .5, z).setFriction(1).setCollisionGroups(groundBits)) }
  /** A wall that moves out of the way, as the gate of a lorry that tips. */
  gate(root: T.Object3D, shut: boolean) {
    for (const b of this.beds) if (b.root === root && b.body.isEnabled() !== shut) {
      b.body.setEnabled(shut)
      this.dirty = true
      // While it was away it did not move: it is set down where it hangs now, and strikes nothing on its way there.
      if (shut) { root.updateWorldMatrix(true, false); root.matrixWorld.decompose(v, q, w); b.body.setTranslation(v, true); b.body.setRotation(q, true) }
    }
  }

  constructor(private readonly site: EarthSite, private readonly root: T.Object3D) {
    const { plan } = site.field, cell = .5, margin = 16
    this.grid = { cell, margin, nu: Math.round((plan.long + margin * 2) / cell), nv: Math.round((plan.wide + margin * 2) / cell) }
  }
  private start() {
    if (this.world || !api) return this.world
    const world = this.world = new api.World({ x: 0, y: -11.5, z: 0 }), { field } = this.site, { plan } = field, { nu, nv, cell } = this.grid
    this.heights = new Float32Array((nu + 1) * (nv + 1))
    this.sample(true)
    const cu = plan.long / 2, cv = plan.wide / 2, body = world.createRigidBody(api.RigidBodyDesc.fixed().setTranslation(field.worldX(cu, cv), 0, field.worldZ(cu, cv)).setRotation(q.setFromAxisAngle(v.set(0, 1, 0), Math.atan2(-plan.fz, plan.fx))))
    this.earth = world.createCollider(api.ColliderDesc.heightfield(nv, nu, this.heights, { x: nu * cell, y: 1, z: nv * cell }).setFriction(1.0).setRestitution(.05).setCollisionGroups(groundBits), body)
    for (const p of this.pieces) if (p.state === 'stands' || p.state === 'loose') this.embody(p)
    return world
  }
  /** Rows run across the road, columns along it, as the physics wants them. */
  private sample(all: boolean) {
    const { site: { field }, heights, grid: { nu, nv, cell, margin } } = this, { long, wide } = field.plan
    let changed = false
    for (let j = 0; j <= nu; j++) for (let i = 0; i <= nv; i++) {
      const a = j * cell - margin, b = i * cell - margin, k = j * (nv + 1) + i
      if (!all) {
        if (a < 0 || b < 0 || a > long || b > wide) continue
        const n = Math.round(b / field.cell) * field.nx + Math.round(a / field.cell)
        if (!field.state[4 * n + 1]) continue
        const h = field.h[n]
        if (Math.abs(h - heights[k]) > .01) { heights[k] = h; changed = true }
      } else heights[k] = field.height(field.worldX(a, b), field.worldZ(a, b))
    }
    return changed
  }
  private embody(p: RockPiece) {
    const { world } = this
    if (!world || !api) return
    const fixed = p.state === 'stands', desc = fixed ? api.RigidBodyDesc.fixed() : api.RigidBodyDesc.dynamic().setLinearDamping(.35).setAngularDamping(2.4).setCcdEnabled(true)
    const body = p.body = world.createRigidBody(desc.setTranslation(p.at.x, p.at.y, p.at.z).setRotation(p.q))
    const { shards } = p.rock.boulder
    for (const i of p.parts) {
      const s = shards[i], hull = new Float32Array(s.hull.length), k = fixed ? 1 : .955
      for (let c = 0; c < hull.length; c += 3) { hull[c] = s.hull[c] * k + s.at.x - p.mid.x; hull[c + 1] = s.hull[c + 1] * k + s.at.y - p.mid.y; hull[c + 2] = s.hull[c + 2] * k + s.at.z - p.mid.z }
      const c = api.ColliderDesc.convexHull(hull) ?? api.ColliderDesc.ball(s.radius * .7).setTranslation(s.at.x - p.mid.x, s.at.y - p.mid.y, s.at.z - p.mid.z)
      world.createCollider(c.setDensity(2.8).setFriction(.85).setRestitution(.12).setCollisionGroups(rockBits), body)
    }
    this.dirty = true
  }

  /** Sets a boulder into the ground at a place, so much of its height below the surface. */
  add(plan: BoulderPlan, x: number, z: number, sunk = .3, yaw = 0, old = 1, red = 0) {
    const b = boulder(plan), uniforms = rockUniforms(b.axis)
    uniforms.old.value = old
    uniforms.red.value = red
    const mesh = new T.Mesh(b.geometry, rockMaterial(uniforms))
    mesh.name = 'Boulder'
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    mesh.customDepthMaterial = rockDepth(uniforms)
    EarthGround.above(mesh)
    this.root.add(mesh)
    const rock: Rock = { boulder: b, mesh, uniforms, reach: new Float32Array(blowRoom).fill(-9), blow: 0, moved: true }
    this.rocks.push(rock)
    const p = new RockPiece(rock, b.shards.map((_, i) => i))
    p.q.setFromAxisAngle(v.set(0, 1, 0), yaw)
    // Its lowest corner so far down.
    p.at.set(x, this.site.height(x, z) - b.low - (plan.tall - b.low) * sunk, z).add(w.copy(p.mid).applyQuaternion(p.q))
    this.pieces.push(p)
    this.embody(p)
    this.pose(p)
    return p
  }

  /** Carries a whole boulder somewhere, as a film does with one that rolls. still: here it stays, and the physics knows it. */
  put(p: RockPiece, at: T.Vector3, turn: T.Quaternion, still = false) {
    p.at.copy(at); p.q.copy(turn)
    this.pose(p)
    if (still) { this.drop(p); p.state = 'stands'; this.embody(p) }
  }
  /** Everything of rock goes, as behind a cloud of dust. */
  clear() {
    for (const p of this.pieces) { this.drop(p); p.state = 'gone'; p.carrier = undefined; this.pose(p) }
    for (const r of this.rocks) r.mesh.visible = false
    this.pieces.length = 0
  }
  /** How high rock stands here, or nothing. */
  top(x: number, z: number) {
    const { world } = this
    if (!world || !api) {
      let best = -1e9
      for (const p of this.pieces) if (p.state === 'stands') { const d = Math.hypot(x - p.at.x, z - p.at.z) / (p.radius * .8); if (d < 1) best = Math.max(best, p.at.y + p.radius * .7 * Math.sqrt(1 - d * d)) }
      return best
    }
    const from = this.site.height(x, z) + 9, hit = world.castRay(new api.Ray({ x, y: from, z }, { x: 0, y: -1, z: 0 }), 14, true, undefined, 0xffff << 16 | 2)
    return hit ? from - hit.timeOfImpact : -1e9
  }
  /** The piece a tool's point is on. */
  near(at: T.Vector3, reach = .35) {
    let best: RockPiece | undefined, least = reach
    for (const p of this.pieces) {
      if (p.state === 'gone' || p.state === 'held' || at.distanceTo(p.at) > p.radius + reach) continue
      p.local_(at, v)
      for (const i of p.parts) { const s = p.rock.boulder.shards[i], d = v.distanceTo(s.at) - s.radius * .72; if (d < least) { least = d; best = p } }
    }
    return best
  }

  /** One blow of the chisel. */
  strike(at: T.Vector3, power = 1, reach = .35): Blow | undefined {
    const p = this.near(at, reach)
    if (!p) return undefined
    const { rock } = p, { site } = this
    p.damage += power
    const far = Math.min(1, p.damage / p.need), local = p.local_(at, w)
    // The same place again drives the same crack on; another place starts its own.
    let slot = -1
    for (let i = 0; i < blowRoom; i++) if (rock.reach[i] > 0 && v.copy(local).distanceTo(blowAt(rock, i)) < .45) slot = i
    if (slot < 0) { slot = rock.blow++ % blowRoom; rock.uniforms.blows.value[slot].set(local.x, local.y, local.z, .05); rock.reach[slot] = .1 }
    rock.reach[slot] = Math.max(rock.reach[slot], .22 + far * p.radius * 1.25)
    rock.moved = true
    const y = at.y + .05
    site.grit(at.x, y, at.z, 14, 1.8, 2, stone, .02, .024)
    site.dust(at.x, at.z, .5, .10, at.y - site.height(at.x, at.z) + .6, 0, 0, 1.2)
    const broke = p.damage >= p.need
    if (broke) this.break_(p, at)
    return { piece: p, broke, far }
  }
  private drop(p: RockPiece) { if (p.body) this.world?.removeRigidBody(p.body); p.body = undefined; this.dirty = true }
  private break_(p: RockPiece, from: T.Vector3) {
    const { rock } = p, { shards } = rock.boulder, { site } = this
    if (p.parts.length === 1 || !this.start()) { this.crush(p); return }
    p.local_(from, w)
    // Into pieces that a bucket can carry off.
    const groups = part(shards, p.parts, Math.min(p.parts.length, Math.max(2, Math.min(8, Math.ceil(p.volume / .2)))), w)
    this.drop(p)
    p.state = 'gone'
    this.pieces.splice(this.pieces.indexOf(p), 1)
    for (const g of groups) {
      const n = new RockPiece(rock, g)
      n.q.copy(p.q)
      n.at.copy(n.mid).sub(p.mid).applyQuaternion(p.q).add(p.at)
      n.state = 'loose'
      this.pieces.push(n)
      // What is no bigger than a football is gravel.
      if (n.volume < .07) { this.crush(n); continue }
      this.embody(n)
      const out = v.copy(n.at).sub(p.at)
      out.y *= .3
      out.addScaledVector(w.copy(n.at).sub(from).setY(0), .5).normalize()
      if (this.shy) {
        const ax = n.at.x - this.shy.x, az = n.at.z - this.shy.z, l = Math.hypot(ax, az) || 1, d = (out.x * ax + out.z * az) / l
        if (l < 9 && d < .7) { out.x += ax / l * (.8 - d); out.z += az / l * (.8 - d) }
      }
      // They fall apart, they are not thrown.
      const push = .75 * (.75 + .5 * Math.random())
      n.body?.setLinvel({ x: out.x * push, y: .2, z: out.z * push }, true)
      n.body?.setAngvel({ x: out.z * 1.1 + (Math.random() - .5) * .6, y: (Math.random() - .5) * .6, z: -out.x * 1.1 + (Math.random() - .5) * .6 }, true)
      this.pose(n)
    }
    const big = Math.cbrt(p.volume)
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * 6.28, x = p.at.x + Math.cos(a) * big * .5, z = p.at.z + Math.sin(a) * big * .5
      site.dust(x, z, .6 + big * .25, .06 + .03 * big, 1 + big * .3, Math.cos(a) * 1.2, Math.sin(a) * 1.2, 1)
      site.grit(x, p.at.y + .1, z, 5, 1.2, 1.4, stone, .02, .024)
    }
    this.broke?.(p.at.x, p.at.y, p.at.z, p.volume, groups.length)
  }
  /** It is not here any more: somebody has carried it off long ago. */
  away(p: RockPiece) { this.drop(p); p.state = 'gone'; p.carrier = undefined; this.pose(p) }
  /** A piece becomes gravel where it lies. */
  crush(p: RockPiece) {
    const { site } = this
    if (p.state === 'gone') return
    this.drop(p)
    p.state = 'gone'
    p.carrier = undefined
    const n = Math.max(6, Math.round(p.volume * 60))
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, d = p.radius * .8 * Math.sqrt(Math.random())
      // It lands as what it weighed.
      site.fall.pour(p.at.x + Math.cos(a) * d, p.at.y + (Math.random() - .4) * p.radius * .7, p.at.z + Math.sin(a) * d, Math.cos(a) * 1.2, .6 + Math.random() * 1.4, Math.sin(a) * 1.2, p.volume / n, grey, .05, .1, .6)
    }
    for (let i = 0; i < 4; i++) site.dust(p.at.x + Math.random() - .5, p.at.z + Math.random() - .5, .7, .12, 1.3, 0, 0, 1.2)
    this.pose(p)
    this.broke?.(p.at.x, p.at.y, p.at.z, p.volume, 0)
  }
  /** Throws up what lies loose round a place. */
  fling(x: number, z: number, reach: number, up: number) {
    for (const p of this.pieces) {
      const d = Math.hypot(p.at.x - x, p.at.z - z)
      if (p.state !== 'loose' || !p.body || d > reach + p.radius * .5) continue
      const k = up * (1 - .45 * d / (reach + p.radius)) / Math.max(1, Math.cbrt(p.volume * 3))
      p.body.setLinvel({ x: (p.at.x - x) * .9, y: k, z: (p.at.z - z) * .9 }, true)
      p.body.setAngvel({ x: Math.random() * 4 - 2, y: Math.random() * 3, z: Math.random() * 4 - 2 }, true)
    }
  }
  /** What small pieces lie under a pair of tracks go to gravel. Returns how much. */
  crushUnder(x: number, z: number, fx: number, fz: number, long: number, wide: number) {
    let all = 0
    for (const p of this.pieces) {
      if (p.state !== 'loose' || p.tough) continue
      const dx = p.at.x - x, dz = p.at.z - z, a = Math.abs(dx * fx + dz * fz), b = Math.abs(dx * -fz + dz * fx)
      if (a < long / 2 + .1 && b < wide / 2 + .15) { all += p.volume; this.crush(p) }
    }
    return all
  }

  /** Takes loose pieces that lie at the mouth of a bucket. room is what still fits, in cubic metres. */
  grab(carrier: T.Object3D, mouth: T.Vector3, reach: number, room: number, seats: readonly T.Vector3[]) {
    let taken = 0
    for (const p of this.pieces) {
      if (p.state !== 'loose' || p.tough || p.volume > room + .25) continue
      if (p.at.distanceTo(mouth) > reach + p.radius * .55) continue
      const n = this.pieces.filter(o => o.state === 'held' && o.carrier === carrier).length
      if (n >= seats.length) break
      this.hold(p, carrier, seats[n])
      taken += p.volume
      room -= p.volume
    }
    return taken
  }
  /** Takes this one, if there is a seat left for it. */
  take(p: RockPiece, carrier: T.Object3D, seats: readonly T.Vector3[]) {
    const n = this.pieces.filter(o => o.state === 'held' && o.carrier === carrier).length
    if (p.state !== 'loose' || p.tough || n >= seats.length) return false
    this.hold(p, carrier, seats[n])
    return true
  }
  hold(p: RockPiece, carrier: T.Object3D, seat?: T.Vector3) {
    this.drop(p)
    p.state = 'held'
    p.carrier = carrier
    carrier.updateWorldMatrix(true, false)
    p.from.copy(p.at).applyMatrix4(r3.copy(carrier.matrixWorld).invert())
    p.seat.copy(seat ?? p.from)
    p.local.copy(carrier.getWorldQuaternion(q)).invert().multiply(p.q)
    p.settled = seat ? 0 : 1
  }
  /** How much something carries. */
  carried(carrier: T.Object3D) { let all = 0; for (const p of this.pieces) if (p.state === 'held' && p.carrier === carrier) all += p.volume; return all }
  /** Lets go of everything it carries, with the speed it has; or so that it falls into a bed below. */
  release(carrier: T.Object3D, vx = 0, vy = 0, vz = 0, into?: { readonly x: number, readonly z: number, readonly rim: number }) {
    for (const p of this.pieces) if (p.state === 'held' && p.carrier === carrier) {
      p.state = 'loose'; p.carrier = undefined; p.age = 0; p.calm = into ? .5 : 1.6
      if (!this.start()) { this.crush(p); continue }
      this.embody(p)
      const k = v.copy(p.v).clampLength(0, 4)
      if (into) {
        // Its way sideways is done when it comes past the rim.
        const down = Math.max(.1, p.at.y - p.radius * .6 - into.rim), s = -Math.min(k.y, 0) - vy, t = (Math.sqrt(s * s + 23 * down) - s) / 11.5
        k.x = (into.x - p.at.x) / t; k.z = (into.z - p.at.z) / t
        const l = Math.hypot(k.x, k.z); if (l > 2.4) { k.x *= 2.4 / l; k.z *= 2.4 / l }
      }
      p.body?.setLinvel({ x: k.x + vx, y: Math.min(k.y, 0) + vy, z: k.z + vz }, true)
      p.body?.setAngvel({ x: Math.random() - .5, y: Math.random() - .5, z: Math.random() - .5 }, true)
    }
  }
  /** Walls and floor that move, for a bed that pieces fall into. Boxes are in root's space: middle and half sizes. */
  bed(root: T.Object3D, boxes: readonly { at: readonly [number, number, number], half: readonly [number, number, number], lean?: number }[]) {
    const world = this.start()
    if (!world || !api) return
    root.updateWorldMatrix(true, false)
    root.matrixWorld.decompose(v, q, w)
    const body = world.createRigidBody(api.RigidBodyDesc.kinematicPositionBased().setTranslation(v.x, v.y, v.z).setRotation(q))
    for (const { at, half, lean = 0 } of boxes) world.createCollider(api.ColliderDesc.cuboid(...half).setTranslation(...at).setRotation(q.setFromAxisAngle(v.set(1, 0, 0), lean)).setFriction(.6).setRestitution(.08).setCollisionGroups(4 << 16 | 0xffff), body)
    this.beds.push({ root, body })
    this.dirty = true
  }
  /** Every loose piece inside a box of root's space is tied to it, for the road. */
  lash(root: T.Object3D, box: T.Box3) {
    root.updateWorldMatrix(true, false)
    const back = new T.Matrix4().copy(root.matrixWorld).invert()
    let n = 0
    for (const p of this.pieces) if (p.state === 'loose' && box.containsPoint(v.copy(p.at).applyMatrix4(back))) { this.hold(p, root); n++ }
    return n
  }

  /** How much rock lies loose or tied inside a box of root's space. */
  inside(root: T.Object3D, box: T.Box3) {
    back_.copy(root.matrixWorld).invert()
    let all = 0
    for (const p of this.pieces) if (p.state === 'held' && p.carrier === root || p.state === 'loose' && box.containsPoint(v.copy(p.at).applyMatrix4(back_))) all += p.volume
    return all
  }
  /** What it carries is gone out of the valley. */
  forget(carrier: T.Object3D) { for (const p of this.pieces) if (p.state === 'held' && p.carrier === carrier) { p.state = 'gone'; p.carrier = undefined; this.pose(p) } }

  private pose(p: RockPiece) {
    const { pieces } = p.rock.uniforms, { shards } = p.rock.boulder
    r3.compose(p.at, p.q, one)
    const e = r3.elements, open = p.state === 'gone' ? 0 : .030 * Math.min(1, p.damage / p.need) ** 1.4
    for (const i of p.parts) {
      const k = i * 3, rows = pieces.value
      if (p.state === 'gone') { rows[k].set(0, 0, 0, p.at.x); rows[k + 1].set(0, 0, 0, p.at.y - 40); rows[k + 2].set(0, 0, 0, p.at.z); continue }
      let mx = p.mid.x, my = p.mid.y, mz = p.mid.z
      if (open && p.parts.length > 1) { const s = shards[i].at, d = Math.hypot(s.x - mx, s.y - my, s.z - mz) || 1, o = open / d; const ax = (s.x - mx) * o, ay = (s.y - my) * o, az = (s.z - mz) * o; mx -= ax; my -= ay; mz -= az }
      rows[k].set(e[0], e[4], e[8], p.at.x - e[0] * mx - e[4] * my - e[8] * mz)
      rows[k + 1].set(e[1], e[5], e[9], p.at.y - e[1] * mx - e[5] * my - e[9] * mz)
      rows[k + 2].set(e[2], e[6], e[10], p.at.z - e[2] * mx - e[6] * my - e[10] * mz)
    }
  }

  update(dt: number) {
    const world = this.start(), { site } = this
    if (!(dt > 0)) return
    let awake = this.dirty
    for (const p of this.pieces) if (p.state === 'loose' && p.body && !p.body.isSleeping()) awake = true
    this.clock += dt
    if (world && this.clock > .14) {
      this.clock = 0
      // Somebody dug under a piece: it wakes and follows the ground.
      for (const p of this.pieces) if (p.state === 'loose' && p.body?.isSleeping()) { const h = site.height(p.at.x, p.at.z); if (Math.abs(h - p.under) > .05) { p.body.wakeUp(); p.under = h; awake = true } }
      if (awake && this.sample(false)) this.earth?.setShape(new api!.Heightfield(this.grid.nv, this.grid.nu, this.heights, { x: this.grid.nu * this.grid.cell, y: 1, z: this.grid.nv * this.grid.cell }))
    }
    if (world) {
      for (const { root, body } of this.beds) {
        root.updateWorldMatrix(true, false)
        root.matrixWorld.decompose(v, q, w)
        const t = body.translation()
        if (Math.abs(t.x - v.x) + Math.abs(t.y - v.y) + Math.abs(t.z - v.z) > 1e-4) awake = true
        body.setNextKinematicTranslation(v); body.setNextKinematicRotation(q)
      }
      if (awake) { const n = dt > 1 / 45 ? 2 : 1; world.timestep = Math.min(dt, .05) / n; for (let i = 0; i < n; i++) world.step(); this.dirty = false }
    }
    for (const p of this.pieces) {
      if (p.state === 'loose' && p.body) {
        if (p.body.isSleeping()) continue
        const t = p.body.translation(), r = p.body.rotation(), l = p.body.linvel()
        p.age += dt
        // It comes to rest where it fell: no stone goes on down the hill by itself.
        if (p.age > p.calm && p.age - dt <= p.calm) { p.body.setLinearDamping(2.6); p.body.setAngularDamping(7) }
        if (this.shy && t.y - p.under < p.radius + 1.6) {
          // Not under its arm, where the bucket cannot fetch it.
          const ax = t.x - this.shy.x, az = t.z - this.shy.z, far = Math.hypot(ax, az) || 1, to = (l.x * ax + l.z * az) / far
          if (far < this.room + p.radius * .5 && to < 0) { l.x -= to * ax / far; l.z -= to * az / far; p.body.setLinvel(l, true) }
        }
        const hit = Math.hypot(l.x - p.v.x, l.y - p.v.y + 11.5 * dt, l.z - p.v.z)
        if (hit > 1.3 && p.age > .12) this.knock(p, hit)
        p.v.set(l.x, l.y, l.z)
        p.at.set(t.x, t.y, t.z); p.q.set(r.x, r.y, r.z, r.w)
        p.under = site.height(p.at.x, p.at.z)
        if (p.at.y < p.under - 6) { p.body.setTranslation({ x: t.x, y: p.under + 1, z: t.z }, true) }
        p.rock.moved = true
        this.pose(p)
      } else if (p.state === 'held' && p.carrier) {
        p.settled = Math.min(1, p.settled + dt * 3.2)
        const k = p.settled * p.settled * (3 - 2 * p.settled), { carrier } = p
        carrier.updateWorldMatrix(true, false)
        v.copy(p.from).lerp(p.seat, k)
        v.y += Math.sin(Math.PI * k) * .12
        v.applyMatrix4(carrier.matrixWorld)
        p.v.lerp(w.copy(v).sub(p.at).divideScalar(dt), .4)
        p.at.copy(v)
        p.q.copy(carrier.getWorldQuaternion(q)).multiply(p.local)
        p.rock.moved = true
        this.pose(p)
      } else if (p.damage) this.pose(p)
    }
    for (const rock of this.rocks) {
      for (let i = 0; i < blowRoom; i++) { const b = rock.uniforms.blows.value[i]; if (rock.reach[i] > 0) b.w += (rock.reach[i] - b.w) * (1 - Math.exp(-dt * 9)) }
    }
  }
  private knock(p: RockPiece, speed: number) {
    const { site } = this, amount = Math.min(.22, p.volume * speed * .04)
    site.dust(p.at.x, p.at.z, .5 + p.radius * .6, amount, .8 + speed * .15, 0, 0, 1)
    if (p.at.y - p.radius < p.under + .15) site.field.press(p.at.x, p.at.z, 1, 0, p.radius, p.radius, Math.min(.5, speed * .1), 120)
    if (speed > 2.4) site.grit(p.at.x, p.at.y - p.radius * .5, p.at.z, 6, 2, 2.4, stone, .05, .02)
    this.knocked?.(p.at.x, p.at.y, p.at.z, p.volume, speed)
  }
  dispose() { this.world?.free(); this.world = undefined }
}
const blowAt = (rock: Rock, i: number) => { const b = rock.uniforms.blows.value[i]; return at_.set(b.x, b.y, b.z) }
const at_ = new T.Vector3(), back_ = new T.Matrix4()
