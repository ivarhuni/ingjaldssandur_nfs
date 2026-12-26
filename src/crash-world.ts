import * as T from 'three'
import { acts, type ActName, type Blow, type Piece, type Play, type Stand, type Theatre } from './crash-acts'
import { Actor, CrashBatch, type Boards } from './crash-cast'
import { fencePlay, type FenceAct } from './crash-fence'
import { fly, planFlight, type Flight, type Pose } from './crash-flight'
import { crash, type CrashGuard, type CrashStep } from './crash-guard'
import { Hosts } from './crash-hosts'
import { cutHouse, houseShow, Stunt } from './crash-house'
import { colours, Mess } from './crash-mess'
import { apart } from './crash-parts'
import type { Ensemble } from './crash-sets'
import { Playgrounds } from './crash-sites'
import { lifted, sunk, type Wheels } from './crash-stance'
import { Solids, touching, type Hull, type Touch } from './crash-shapes'
import { CrashSound, strike, type CrashBus } from './crash-sound'
import { bridgeWalls, instances, inventory, kinds, plainHouses, put, type Building, type FenceSpan, type Told2 } from './crash-stands'
import { parapet } from './bridge-parapet'
import { bridge, deckHalfLength, descentWidth, isDescent } from './descent'
import { asGeometry, farmSheet, hasFarmModel, type Sheet } from './farm-models'
import { farmsModelled } from './farm-stand'
import { melt } from './farm-things'
import type { FieldContext } from './field'
import type { FieldBales } from './field-bales'
import { activeGraphics } from './graphics'
import { impacts } from './impact-events'
import { roamFinds } from './roam-discoveries'
import type { NeonSigns } from './neon-signs'
import { road624 } from './road-624'
import { offLimits } from './roam-drive'
import { fieldLens } from './story-impacts'
import { terrainFor } from './terrain-height'
import { gives, TreeSway } from './tree-sway'
import { rememberedGround, ToyBodies, type Shover } from './toy-bodies'
import { Fleck } from './toy-flecks'
import type { VehicleModel } from './types'

// The world answers. One of these stands behind every field in the valley: it
// knows all that stands there, asks 120 times a second whether a machine touches
// any of it, and puts on the play that follows. The machine is never hurt, stays on
// its wheels, and is its driver's again within a second.

const { sin, cos, min, max, abs, hypot, atan2, exp } = Math
const wrap = (a: number) => atan2(sin(a), cos(a))
const deck = road624.at(bridge), deckYaw = atan2(deck.forward.x, -deck.forward.z)

/** One machine that drives in the valley. */
interface Body {
  x: number, y: number, z: number, yaw: number, vx: number, vz: number
  wide: number, long: number, roof: number
  flight?: Flight
  /** The tree it touched last. */ wood?: Stand
  pose: Pose
  /** Springs that squash it: along, and up. */ squash: number, rush: number
  /** Seconds since its last hit. */ since: number
  /** Nudges against a wall that led nowhere. */ nudges: number
  model?: VehicleModel, wheels: Wheels, seen: number
  hop: number, hopRush: number
}
interface Running { play: Play, stand?: Stand, span?: FenceSpan, set?: Ensemble, actors: Actor[], done?(): void }

class Instances implements Boards {
  readonly rigid = true
  private readonly m = new T.Matrix4()
  constructor(private readonly stand: Stand) {}
  set(_slot: number, matrix: T.Matrix4) { const { mesh, i, inverse } = instances.get(this.stand)!; put(mesh, i, this.m.multiplyMatrices(inverse, matrix)) }
  tell() {}
}

export class CrashWorld implements CrashGuard, Theatre {
  readonly mess: Mess
  readonly sound: CrashSound
  readonly bodies: ToyBodies
  readonly solids = new Solids()
  readonly told: Told2
  readonly ground: (x: number, z: number) => number
  readonly car: Theatre['car'] = { x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, roof: 1.5, long: 2.2, wide: .95 }
  private readonly root = new T.Group()
  private readonly batch?: CrashBatch
  private readonly pieces = new Map<string, { name: string, half: readonly [number, number, number], home: readonly [number, number, number] }[]>()
  private readonly stunts: Stunt[] = []
  readonly playgrounds?: Playgrounds
  private readonly hosts?: Hosts
  private pictures = 0
  /** The bales of the fields on High. They burst and roll by themselves; what comes of it is told here. */ private bales?: FieldBales
  private readonly machines = new Map<object, Body>()
  private readonly running: Running[] = []
  private readonly later: Stand[] = []
  private readonly shover: Shover = { x: 0, y: 0, z: 0, fx: 0, fz: 0, vx: 0, vz: 0, wide: 1, long: 2.2, high: 1.5 }
  private readonly hull: Hull = { x: 0, z: 0, fx: 0, fz: 1, wide: .95, long: 2.2, low: 0, high: 1.5 }
  private readonly touch: Touch = { nx: 0, nz: 0, deep: 0, px: 0, pz: 0 }
  private readonly deepest: Touch = { nx: 0, nz: 0, deep: 0, px: 0, pz: 0 }
  private readonly land
  private readonly closeLens: () => void
  private readonly span?: Building
  private current?: Actor[]
  private seed = 7919
  private readonly eye = new T.Vector3()
  private readonly target = new T.Vector3()
  private readonly near = { pull: 1 }
  private readonly sway = new TreeSway()
  /** How often anything was hit. */
  private hits = 0

  constructor(private readonly ctx: FieldContext, scene: T.Object3D, bus: () => CrashBus | undefined, play: boolean) {
    const land = this.land = terrainFor(ctx.track), low = activeGraphics().model === 'low'
    this.ground = rememberedGround(ctx.ground)
    this.root.name = 'Crash'
    this.root.userData.world = this
    scene.updateMatrixWorld()
    this.told = inventory(scene, this.solids)
    scene.traverse(o => { this.bales ??= o.userData.bales as FieldBales | undefined })
    if (this.bales) this.bales.news = { hit: (x, y, z, car, burst) => this.bale(x, y, z, hypot(car.vx, car.vz), burst), rolls: (x, y, z, vx, vz) => this.bowled(x, y, z, vx, vz) }
    plainHouses(this.told, this.solids, ctx.track, ctx.ground)
    if (isDescent(ctx.track)) this.span = bridgeWalls(this.told, this.solids)
    this.mess = new Mess(this.root, this.ground, low)
    this.sound = new CrashSound(bus)
    this.bodies = new ToyBodies(160, this.ground)
    this.bodies.cars.push(this.shover)
    if (farmsModelled()) {
      const shapes = this.shapes()
      if (shapes.length) {
        this.batch = new CrashBatch('farm', shapes, activeGraphics().model === 'high' ? 160 : 96, ctx.light, ctx.winter, land.time)
        this.root.add(this.batch.mesh)
      }
      for (const { id, lod } of this.told.buildings) if (lod) cutHouse(id)
      this.hosts = new Hosts()
      this.root.add(this.hosts.root)
      let signs: NeonSigns | undefined
      scene.traverse(o => { signs ??= o.userData.neon as NeonSigns | undefined })
      for (let i = 0; i < 4; i++) { const s = new Stunt(ctx.light, ctx.winter, land.time); s.signs = signs; this.stunts.push(s); this.root.add(s.root) }
    }
    if (play) this.playgrounds = new Playgrounds(this.root, this.told, this.solids, { ground: this.ground, shut: (x, z) => this.outside(x, z) || land.wet(x, z), road: (x, z) => land.distance(x, z), yard: (x, z) => land.inYard(x, z),
      keep: [...roamFinds.map(({ x, z }) => ({ x, z, r: 7 })), ...(this.bales?.places() ?? []).map(({ x, z }) => ({ x, z, r: 2 }))] }, ctx.track, low, ctx.light, ctx.winter, land.time)
    ctx.root.add(this.root)
    this.closeLens = fieldLens.open()
  }

  /** The doubles of everything that stands in this valley, whole and in parts. */
  private shapes() {
    const shapes: { name: string, geometry: T.BufferGeometry }[] = [], done = new Set<string>(), still = new T.Matrix4()
    for (const { shapes: [name], acts: list } of this.told.stands) {
      if (!name || done.has(name)) continue
      done.add(name)
      const [id, ...groups] = name.split('+'), sheets = ['', ...groups].flatMap(g => farmSheet(id, 0, g) ?? [])
      if (!hasFarmModel(id) || !sheets.length) continue
      const sheet: Sheet = sheets.length > 1 ? melt(sheets.map(one => ({ sheet: one, at: still }))) : sheets[0]
      shapes.push({ name, geometry: asGeometry(sheet) })
      if (list.includes('burst')) this.pieces.set(name, apart(sheet, 12).map((part, k) => {
        shapes.push({ name: name + '#' + k, geometry: asGeometry(part.sheet) })
        return { name: name + '#' + k, half: part.half, home: part.home }
      }))
    }
    return shapes
  }

  // ---- What the plays ask of the stage.
  dice() { return (this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0) / 4294967296 }
  free(x: number, z: number, r: number) { return !this.outside(x, z) && this.solids.clear(x, z, r, s => this.told.of[s.id] !== undefined) }
  private roomy = (x: number, z: number, r: number) => !this.outside(x, z) && this.solids.clear(x, z, r, s => { const o = this.told.of[s.id]; return 'solids' in o || 'weight' in o && o.weight >= 250 })
  private readonly open = { wet: (x: number, z: number) => this.land.wet(x, z), inYard: () => false }
  private outside(x: number, z: number) { return offLimits(this.open, x, z) }
  whole(st: Stand) {
    if (this.playgrounds?.has(st)) { const a = this.playgrounds.whole(st); this.current?.push(a); return a }
    const rigid = instances.has(st)
    let boards: Boards, slot = 0
    if (rigid) boards = new Instances(st)
    else {
      if (!this.batch) return
      slot = this.batch.take(st.shapes[0])
      if (slot < 0) return
      boards = this.batch
      st.scenery(false)
    }
    const a = new Actor(boards, [slot], st.matrix, st.x, st.y, st.z, st.tone)
    a.tall = st.high / (hypot(st.matrix.elements[4], st.matrix.elements[5], st.matrix.elements[6]) || 1)
    a.wide = st.wide
    this.current?.push(a)
    return a
  }
  parts(st: Stand): Piece[] {
    const list = this.pieces.get(st.shapes[0])
    if (!this.batch || !list || this.batch.free < list.length) return []
    st.scenery(false)
    const { elements: e } = st.matrix, sx = hypot(e[0], e[1], e[2]), sy = hypot(e[4], e[5], e[6]), sz = hypot(e[8], e[9], e[10]), turn = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(st.matrix))
    return list.map(({ name, half, home }) => {
      const at = new T.Vector3(...home), matrix = st.matrix.clone().multiply(new T.Matrix4().makeTranslation(at.x, at.y, at.z)), spot = at.applyMatrix4(st.matrix)
      const actor = new Actor(this.batch!, [this.batch!.take(name)], matrix, spot.x, spot.y, spot.z, st.tone)
      actor.draw()
      this.current?.push(actor)
      return { actor, half: [half[0] * sx, half[1] * sy, half[2] * sz] as const, home: spot.clone(), turn }
    })
  }
  drop(actor: Actor) {
    if (actor.batch === this.batch) for (const slot of actor.slots) this.batch!.give(slot)
    const list = this.current
    if (list) { const i = list.indexOf(actor); if (i >= 0) list.splice(i, 1) }
  }
  knock(x: number, y: number, z: number, r: number, vx: number, vz: number, by?: Stand) {
    const speed = hypot(vx, vz)
    if (speed < 2.5) return
    this.solids.near(x, z, r + 1.2, s => {
      const o = this.told.of[s.id]
      if (!s.on || !('acts' in o) || o === by || o.busy || kinds[o.name].mast || kinds[o.name].grows || y > s.high + r || y + r < s.low) return
      const d = hypot(s.x - x, s.z - z)
      if (d > r + s.reach) return
      this.start(o, { x: s.x, y: s.low + .3, z: s.z, dx: vx / speed, dz: vz / speed, speed: speed * .8, hard: min(1, speed / 40), side: this.dice() < .5 ? -1 : 1 }, true)
    })
  }

  // ---- The machine and what it meets.
  private machine(ref: object, s: CrashStep) {
    let b = this.machines.get(ref)
    if (!b) this.machines.set(ref, b = { x: s.x, y: 0, z: s.z, yaw: s.yaw, vx: 0, vz: 0, wide: .95, long: 2.2, roof: 1.5, pose: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }, squash: 0, rush: 0, since: 99, nudges: 0, wheels: { front: 1.3, rear: 1.3, half: .78 }, seen: 0, hop: 0, hopRush: 0 })
    return b
  }

  step(ref: object, s: CrashStep, dt: number) {
    const b = this.machine(ref, s)
    s.hit = 0
    b.since += dt
    if (b.flight) { this.inFlight(b, s, dt); this.keep(b, s); s.air = b.flight !== undefined; return true }
    s.air = false
    const { hull, touch, deepest } = this, fx = sin(s.yaw), fz = -cos(s.yaw), y = this.ground(s.x, s.z)
    hull.x = s.x; hull.z = s.z; hull.fx = fx; hull.fz = fz; hull.wide = b.wide; hull.long = b.long; hull.low = y + .12 + b.hop; hull.high = y + b.roof + b.hop
    let wall: Building | undefined, changed = this.lead(b, s, dt)
    hull.x = s.x; hull.z = s.z; hull.fx = sin(s.yaw); hull.fz = -cos(s.yaw)
    deepest.deep = 0
    this.solids.near(s.x, s.z, b.long + 1.2, solid => {
      if (!solid.on || !touching(hull, solid, touch)) return
      const o = this.told.of[solid.id]
      if ('solids' in o) { if (touch.deep > deepest.deep) { Object.assign(deepest, touch); wall = o } return }
      if ('fence' in o) { changed = this.fence(b, s, o) || changed; return }
      changed = this.meet(b, s, o, dt) || changed
    })
    if (wall) changed = this.wall(b, s, wall, deepest) || changed
    // Too long to turn round between the parapets: she stays as she stood.
    if (wall && wall === this.span && !b.flight && this.wedged(b, s) && !this.wedged(b, b)) { s.x = b.x; s.z = b.z; s.yaw = b.yaw; s.vx = s.vz = 0 }
    this.keep(b, s)
    return changed
  }
  private wedged(b: Body, { x, z, yaw }: Readonly<Record<'x' | 'z' | 'yaw', number>>) {
    const { hull, touch } = this
    hull.x = x; hull.z = z; hull.fx = sin(yaw); hull.fz = -cos(yaw)
    return this.span!.solids.some(solid => touching(hull, solid, touch) && touch.deep > .03)
  }
  /** Before the narrow bridge the road takes a car to its middle, so that nobody on it meets the end of a parapet. */
  private lead(b: Body, s: CrashStep, dt: number) {
    if (!this.span) return false
    const { forward: f, right: r, position: p } = deck, dx = s.x - p.x, dz = s.z - p.z, along = dx * f.x + dz * f.z, far = abs(along) - deckHalfLength
    if (far < 0 || far > 30) return false
    const way = along < 0 ? 1 : -1, speed = way * (s.vx * f.x + s.vz * f.z), aside = dx * r.x + dz * r.z
    if (speed < .5 || speed < .8 * hypot(s.vx, s.vz)) return false
    const over = abs(aside) - max(.05, parapet.inner - b.wide - .1) - max(0, far - b.long) * .08
    if (over <= 0 || abs(aside) > descentWidth(bridge + along) / 2 + .3) return false
    const side = aside < 0 ? 1 : -1, shift = side * min(over, speed * dt * .25), turn = wrap(deckYaw + (way < 0 ? Math.PI : 0) - s.yaw)
    s.x += r.x * shift; s.z += r.z * shift
    // The nose comes round only when it points out over the edge.
    if (turn * way * side > 0) s.yaw += turn * min(1, dt * 5)
    return true
  }
  moved(ref: object) {
    const b = this.machines.get(ref)
    if (!b) return
    b.flight = undefined
    b.pose.pitch = b.pose.roll = b.hop = b.hopRush = 0
  }
  retired(ref: object) { this.machines.delete(ref) }
  private keep(b: Body, s: CrashStep) { b.x = s.x; b.z = s.z; b.yaw = s.yaw; b.vx = s.vx; b.vz = s.vz }

  private blow(b: Body, s: CrashStep, x: number, z: number): Blow {
    const speed = hypot(s.vx, s.vz), fx = sin(s.yaw), fz = -cos(s.yaw), dx = speed > .3 ? s.vx / speed : fx, dz = speed > .3 ? s.vz / speed : fz
    const side = (x - b.x) * -fz + (z - b.z) * fx
    return { x, y: this.ground(x, z) + .5, z, dx, dz, speed, hard: min(1, speed / 55), side: abs(side) < .1 ? (this.dice() < .5 ? -1 : 1) : side < 0 ? -1 : 1 }
  }

  /** A thing that stands loose. */
  private meet(b: Body, s: CrashStep, o: Stand, dt: number) {
    const speed = hypot(s.vx, s.vz)
    if (kinds[o.name].grows) return this.wade(b, s, o, speed, dt)
    if (o.busy || speed < .6) return false
    const { touch } = this, blow = this.blow(b, s, touch.px, touch.pz), kind = kinds[o.name]
    if (kind.mast) return this.mast(b, s, o, blow)
    if (!this.start(o, blow)) return false
    // It costs a little speed, never the ride.
    const keep = max(.8, 1 - o.weight / (o.weight + 1500) * .5)
    s.vx *= keep; s.vz *= keep
    s.hit = min(.8, .12 + .5 * blow.hard + o.weight / 2500)
    b.squash = min(b.squash, -.06 - .16 * blow.hard * min(1, o.weight / 150))
    return true
  }
  /** Through a wood nobody drives faster than 30 km/h. The trees bend aside (tree-sway.ts). */
  private wade(b: Body, s: CrashStep, o: Stand, speed: number, dt: number) {
    const slow = 30 / 3.6
    if (speed < slow) return false
    if (b.wood !== o) {
      b.wood = o
      strike(this.sound, 'hay', .3 * min(1, speed / 20), o.x, o.y + 1, o.z)
      s.hit = .15
    }
    const keep = (slow + (speed - slow) * exp(-dt * 5)) / speed
    s.vx *= keep; s.vz *= keep
    return true
  }
  /** Rooted: it bends and springs back, and one slips by on the side that is nearer. */
  private mast(b: Body, s: CrashStep, o: Stand, blow: Blow) {
    if (b.since > .5) {
      this.start(o, blow)
      s.hit = .3 + .5 * blow.hard
      s.vx *= .85; s.vz *= .85
    }
    b.since = 0
    const fx = sin(s.yaw), fz = -cos(s.yaw), across = (s.x - o.solid.x) * -fz + (s.z - o.solid.z) * fx, side = across < 0 ? -1 : 1, out = b.wide + o.solid.hx + .12 - abs(across)
    s.x += -fz * side * max(0, out); s.z += fx * side * max(0, out)
    return true
  }

  private fence(b: Body, s: CrashStep, o: FenceSpan) {
    const speed = hypot(s.vx, s.vz)
    if (o.down || speed < .6) return false
    const { touch } = this, blow = this.blow(b, s, touch.px, touch.pz)
    this.tear(o, blow, 0)
    s.vx *= .95; s.vz *= .95
    s.hit = .15 + .4 * blow.hard
    b.squash = min(b.squash, -.12)
    return true
  }

  /** A length of fence goes down, whoever ran into it. */
  private tear(o: FenceSpan, blow: Blow, seat: number) {
    const act: FenceAct = blow.speed < 9 || this.hits % 2 ? 'sling' : 'popped'
    o.down = true; o.solid.on = false
    const posts = [o.fence.posts[o.i - 1], o.fence.posts[o.i]]
    for (const p of posts) if (p) p.solid.on = false
    this.play({ play: fencePlay(this, o, blow, act), span: o, actors: [], done: () => { o.solid.on = true; o.down = false; for (const p of posts) if (p) this.later.push(p) } })
    this.count()
    strike(this.sound, 'wood', blow.hard * .7, blow.x, blow.y, blow.z, seat)
    this.mess.hit('wood', .5 * blow.hard, blow.x, blow.y, blow.z, blow.dx * blow.speed, blow.dz * blow.speed)
  }
  /** A bale of the field was hit. */
  private bale(x: number, y: number, z: number, speed: number, burst: boolean) {
    if (this.closing) return
    this.count()
    strike(this.sound, 'hay', min(1, .3 + speed / 60), x, y, z, 0)
    if (burst) this.bump(min(1.6, .6 + speed * .03))
  }
  /** A bale that rolls takes along what stands in its way, and against a house it bursts. */
  private bowled(x: number, y: number, z: number, vx: number, vz: number) {
    if (this.closing) return false
    const speed = hypot(vx, vz), blow: Blow = { x, y, z, dx: vx / speed, dz: vz / speed, speed, hard: min(1, speed / 50), side: this.dice() < .5 ? -1 : 1 }
    let house: Building | undefined
    this.solids.near(x, z, 1, s => {
      if (!s.on || y - .7 > s.high || y + .7 < s.low) return
      const o = this.told.of[s.id], dx = x - s.x, dz = z - s.z
      if ('acts' in o || abs(dx * s.cos - dz * s.sin) > s.hx + .6 || abs(dx * s.sin + dz * s.cos) > s.hz + .6) return
      if ('solids' in o) { house = o; return true }
      if (!o.down && this.running.length < 30) this.tear(o, { ...blow }, -1)
    })
    this.knock(x, y, z, .7, vx, vz)
    if (!house) return false
    this.count()
    strike(this.sound, 'hay', blow.hard, x, y, z)
    this.show(house, blow)
    return true
  }

  /** A house. Along the wall it scrapes, slowly it bounces, and else it is pushed back. */
  private wall(b: Body, s: CrashStep, o: Building, t: Touch) {
    s.x += t.nx * (t.deep + .01); s.z += t.nz * (t.deep + .01)
    const speed = hypot(s.vx, s.vz), into = -(s.vx * t.nx + s.vz * t.nz)
    if (into <= 0) return true
    // Over a parapet nobody is thrown back: behind it is the other one, and the river.
    const rail = o === this.span && abs(t.nx * deck.right.x + t.nz * deck.right.z) > .7
    if (rail || into < 4 || into < speed * .36) {
      s.vx += t.nx * into * 1.02; s.vz += t.nz * into * 1.02
      const along = hypot(s.vx, s.vz)
      if (along > 2.5) {
        // Its nose follows the wall.
        const turn = wrap(atan2(s.vx, -s.vz) - s.yaw)
        if (abs(turn) < 1.2) s.yaw += turn * .16 + .012 * Math.sign(turn)
        if (this.dice() < .12) { this.mess.bits(Fleck.Clod, 6, t.px, this.ground(t.px, t.pz) + .6, t.pz, s.vx * .4, s.vz * .4, .06, colours.plaster, { up: 3 }); this.mess.dust(1, t.px, this.ground(t.px, t.pz) + .5, t.pz, 0, 0, .5, colours.plaster) }
        b.nudges = 0
      } else if (b.since > .35) {
        // A soft nose against a soft wall.
        b.since = 0; b.nudges++
        b.squash = -.22
        s.vx = t.nx * 2.6; s.vz = t.nz * 2.6
        s.hit = .2
        this.sound.play('thud', t.px, t.pz, .5)
        this.mess.dust(4, t.px, this.ground(t.px, t.pz) + .5, t.pz, 0, 0, .5, colours.plaster)
        if (b.nudges >= 3 && !rail) this.throwBack(b, s, o, t, 12)
      }
      return true
    }
    this.throwBack(b, s, o, t, speed)
    return true
  }
  /** Four to seven metres back, on its wheels, with its nose a little to the open side. */
  private throwBack(b: Body, s: CrashStep, o: Building, t: Touch, speed: number) {
    const { x, z } = s, blow = this.blow(b, s, t.px, t.pz), hard = blow.hard = min(1, speed / 50)
    blow.dx = -t.nx; blow.dz = -t.nz; blow.speed = speed
    b.nudges = 0
    b.since = 0
    const f = b.flight = planFlight({ x, y: this.ground(x, z), z, yaw: s.yaw, nx: t.nx, nz: t.nz, speed, far: min(7, 4 + speed * .1), high: min(.6, .25 + speed * .02), flips: 0, rolls: 0, ground: this.ground, free: this.roomy })
    f.turn = max(-.6, min(.6, f.turn))
    f.after = min(f.after, 5)
    fly(f, 0, b.pose)
    s.hit = .5 + .5 * hard
    b.squash = -.3
    this.count()
    impacts.emit({ kind: 'crash', intensity: .6 + .4 * hard, cause: 'solid', x: t.px, y: blow.y, z: t.pz, seat: 0, shake: .3 + .5 * hard })
    this.show(o, blow)
  }
  /** What the house does about it. */
  private show(o: Building, blow: Blow) {
    if (o.busy) return
    const stunt = this.stunts.find(h => !h.house)
    if (o.id === 'church') this.sound.toll(o.x, o.z)
    if (stunt && o.lod && cutHouse(o.id)) this.play({ play: houseShow(this, stunt, o, blow, this.hosts), actors: [] })
    else this.mess.dust(26, blow.x, blow.y, blow.z, blow.dx * -5, blow.dz * -5, 1.2, colours.plaster, { out: 4.5, up: 3.4, stay: 1.2 })
  }

  private inFlight(b: Body, s: CrashStep, dt: number) {
    const f = b.flight!, landed = fly(f, dt, b.pose)
    s.x = b.pose.x; s.z = b.pose.z; s.yaw = b.pose.yaw
    s.vx = sin(s.yaw) * f.after * .4; s.vz = -cos(s.yaw) * f.after * .4
    if (!landed) return
    b.flight = undefined
    b.pose.pitch = b.pose.roll = 0
    s.yaw = wrap(s.yaw)
    s.vx = sin(s.yaw) * f.after; s.vz = -cos(s.yaw) * f.after
    b.squash = 0; b.rush = -3
    impacts.emit({ kind: 'landing', intensity: .3, cause: 'landing', x: s.x, y: this.ground(s.x, s.z), z: s.z, seat: 0, shake: .1 })
  }

  // ---- The plays.
  private choose(o: Stand): ActName {
    const list = o.acts.length > 1 ? o.acts.filter(a => a !== o.last) : o.acts
    return list[Math.floor(this.dice() * list.length)]
  }
  /** One of a company was hit: all of them play. */
  rouse(o: Stand, blow: Blow) {
    const { set } = o
    if (this.closing || !set || !set.busy && this.running.length >= 30 || !set.hit(this, o, blow)) return false
    if (set.busy) return true
    set.busy = true
    this.play({ play: set.play(this), set, actors: [] })
    return true
  }
  start(o: Stand, blow: Blow, chained = false, act: ActName = chained && blow.speed > 4 && o.acts.includes('tumble') ? 'tumble' : this.choose(o)) {
    if (o.set) {
      if (this.rouse(o, blow)) { strike(this.sound, o.stuff, blow.hard * .8, blow.x, blow.y, blow.z, chained ? -1 : 0); this.mess.hit(o.stuff, .2 + .5 * blow.hard, blow.x, blow.y, blow.z, blow.dx * blow.speed * .6, blow.dz * blow.speed * .6); return true }
      return false
    }
    if (this.closing || this.running.length >= 30) return false
    o.busy = true; o.hits++; o.last = act
    if (!kinds[o.name].mast) o.solid.on = false
    this.count()
    strike(this.sound, o.stuff, blow.hard * min(1, .4 + o.weight / 200), blow.x, blow.y, blow.z, chained ? -1 : 0)
    this.mess.hit(o.stuff, .3 + .7 * blow.hard, blow.x, max(blow.y, o.y + min(1, o.high * .5)), blow.z, blow.dx * blow.speed * .7, blow.dz * blow.speed * .7, colours.wood)
    this.play({ play: acts[act](this, o, blow), stand: o, actors: [] })
    // What lay on it comes down, and what lay on that.
    if (o.name === 'bale') this.solids.near(o.x, o.z, 1.7, s => { const t = this.told.of[s.id]; if ('acts' in t && t.name === 'bale' && !t.busy && t.y > o.y + .4) this.start(t, { ...blow, x: t.x, y: t.y + .5, z: t.z, speed: blow.speed * .5, side: this.dice() < .5 ? -1 : 1 }, true) })
    return true
  }
  private play(r: Running) {
    this.running.push(r)
    this.advance(r, 0)
  }
  private advance(r: Running, dt: number) {
    const outer = this.current
    this.current = r.actors
    const { done } = r.play.next(dt)
    this.current = outer
    if (done) this.ended(r)
  }
  private ended(r: Running) {
    this.running.splice(this.running.indexOf(r), 1)
    for (const a of r.actors) if (a.batch === this.batch) for (const slot of a.slots) this.batch!.give(slot)
    r.stand?.scenery(true)
    if (r.span) for (const p of r.span.fence.posts) if (p && !p.busy) p.scenery(true)
    if (r.stand) this.later.push(r.stand)
    if (r.set) { r.set.busy = false; for (const o of r.set.stands) { o.scenery(true); if (!o.solid.on) this.later.push(o) } }
    r.done?.()
  }
  private closing = false
  /** The valley is kept for whoever comes next, so every play runs to its end at once, with nobody near, and all stands where it stood. */
  private settle() {
    this.closing = this.sound.quiet = true
    this.car.x += 600; this.car.vx = this.car.vz = 0
    for (let i = 0; i < 900 && this.running.length; i++) for (let k = this.running.length; k--;) if (this.running[k]) this.advance(this.running[k], .05)
    for (const r of [...this.running]) { r.play.return(); this.ended(r) }
  }
  count() {
    if (this.closing) return
    this.hits++
    // Whoever breaks things drives faster.
    for (const [ref] of this.machines) if ('nitro' in ref && typeof ref.nitro === 'number') ref.nitro = min(1, ref.nitro + .05)
  }
  bump(rise: number) {
    const { car } = this
    for (const b of this.machines.values()) if (!b.flight && b.hop <= 0 && hypot(b.x - car.x, b.z - car.z) < .5) { b.hopRush = rise; b.rush += rise * .8 }
  }

  /** Once for every picture, before it is drawn. */
  frame(dt: number) {
    if (!(dt > 0)) { this.sound.prepare(); this.flush(); return }
    this.sound.prepare()
    // The first machine that is drawn is the one that shoves what lies about.
    const { car, shover } = this
    shover.x = car.x; shover.y = car.y; shover.z = car.z; shover.fx = sin(car.yaw); shover.fz = -cos(car.yaw); shover.vx = car.vx; shover.vz = car.vz; shover.wide = car.wide; shover.long = car.long; shover.high = car.roof
    this.bodies.carCount = this.machines.size ? 1 : 0
    this.bodies.step(dt)
    // After a few pictures everything is linked, and what is not needed is not drawn.
    if (++this.pictures === 12) { for (const one of this.stunts) if (!one.house) one.root.visible = false; this.hosts?.rest() }
    this.playgrounds?.update(car.x, car.z)
    for (let i = this.running.length; i--;) this.advance(this.running[i], dt)
    this.sway.step(dt)
    // Solid again when nobody stands in it.
    for (let i = this.later.length; i--;) {
      const o = this.later[i]
      let free = true
      for (const b of this.machines.values()) if (hypot(b.x - o.solid.x, b.z - o.solid.z) < b.long + o.solid.reach + .4) free = false
      if (free) { o.solid.on = true; o.busy = false; this.later.splice(i, 1) }
    }
    this.mess.update(dt)
    this.flush()
  }
  private flush() { this.batch?.flush(); this.playgrounds?.flush(); this.mess.flush() }

  /** Puts the machine where its play has it: pushed back, squashed. */
  dress(driver: VehicleModel, dt: number) {
    let b: Body | undefined, near = 6
    for (const o of this.machines.values()) { const d = hypot(o.x - driver.root.position.x, o.z - driver.root.position.z); if (d < near) { near = d; b = o } }
    if (!b) return false
    if (b.model !== driver) { b.model = driver; this.measure(b, driver) }
    const { root } = driver, { pose } = b, { car } = this
    let y = root.position.y
    car.x = b.x; car.z = b.z; car.y = y; car.vx = b.vx; car.vz = b.vz; car.yaw = b.yaw; car.roof = b.roof; car.long = b.long; car.wide = b.wide
    // Springs.
    const n = max(1, Math.ceil(dt * 240)), h = dt / n
    for (let i = 0; i < n; i++) {
      b.rush += (-420 * b.squash - 17 * b.rush) * h; b.squash += b.rush * h
      if (b.hop > 0 || b.hopRush > 0) { b.hopRush -= 24 * h; b.hop += b.hopRush * h; if (b.hop < 0) { b.hop = 0; b.hopRush = b.hopRush < -2 ? b.hopRush * -.35 : 0 } }
    }
    const q = max(-.55, min(.4, b.squash))
    // Never a wheel under the ground, whichever mode has placed it.
    if (!b.flight) {
      const { x, y: high, z } = root.position, w = b.wheels
      const lift = lifted(sunk(this.ctx.ground, x, high, z, root.rotation.x, -root.rotation.y, root.rotation.z, w))
      y += min(.6, lift); root.position.y = y
    }
    if (b.flight) root.position.y = car.y = y + max(0, pose.y - this.ground(b.x, b.z))
    else root.position.y = y + b.hop
    if (abs(q) > .002 || b.seen) { b.seen = abs(q) > .002 ? 1 : 0; root.scale.set(1 - q * .45, b.hopRush || b.rush < -4 ? 1 + q : 1 - q * .5, 1 + q) }
    return true
  }
  private measure(b: Body, model: VehicleModel) {
    const box = new T.Box3(), one = new T.Box3(), back = new T.Matrix4(), at = new T.Matrix4()
    model.root.updateMatrixWorld(true)
    back.copy(model.root.matrixWorld).invert()
    model.root.traverseVisible(o => {
      const mesh = o as T.Mesh
      if (!mesh.isMesh || (mesh as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh) return
      const { material } = mesh
      if (!Array.isArray(material) && (material.transparent || material.blending !== T.NormalBlending)) return
      mesh.geometry.boundingBox ?? mesh.geometry.computeBoundingBox()
      if (mesh.geometry.boundingBox) box.union(one.copy(mesh.geometry.boundingBox).applyMatrix4(at.multiplyMatrices(back, mesh.matrixWorld)))
    })
    if (box.isEmpty()) return
    const { axles } = model
    b.wide = max(.35, min(1.35, (box.max.x - box.min.x) / 2))
    b.long = max(.8, min(3.2, max(-box.min.z, box.max.z, -axles.front + .3, axles.rear + .3)))
    b.roof = max(.8, min(3, box.max.y))
    b.wheels.front = -axles.front; b.wheels.rear = axles.rear; b.wheels.half = max(.05, b.wide - .16)
  }

  // ---- The lens.
  /** Where the picture is really taken from. */
  frameLens(eye: T.Vector3, target: T.Vector3, dt: number) {
    this.eye.copy(eye); this.target.copy(target)
    this.clearView(dt)
    this.partTrees()
    const { ear } = this.sound, dx = this.target.x - this.eye.x, dz = this.target.z - this.eye.z, l = hypot(dx, dz) || 1
    ear.x = this.eye.x; ear.z = this.eye.z; ear.rx = -dz / l; ear.rz = dx / l
    return { eye: this.eye, target: this.target }
  }
  /** No wall comes between the lens and the machine: the lens comes nearer and higher instead. */
  private clearView(dt: number) {
    const { eye } = this, x = this.car.x, y = this.car.y + 1.2, z = this.car.z
    let open = 1
    for (let k = 3; k <= 12; k++) {
      const t = k / 12, px = x + (eye.x - x) * t, pz = z + (eye.z - z) * t, py = y + (eye.y - y) * t
      if (this.solids.near(px, pz, .5, s => {
        if (!('solids' in this.told.of[s.id]) || py > s.high + .3) return
        const dx = px - s.x, dz = pz - s.z
        return abs(dx * s.cos - dz * s.sin) < s.hx + .45 && abs(dx * s.sin + dz * s.cos) < s.hz + .45
      })) { open = max(.2, t - 1 / 12); break }
    }
    this.near.pull += (open - this.near.pull) * (1 - exp(-dt * (open < this.near.pull ? 14 : 2.5)))
    if (this.near.pull > .995) return
    const k = this.near.pull
    eye.x = x + (eye.x - x) * k; eye.z = z + (eye.z - z) * k; eye.y = y + (eye.y - y) * k + 1.9 * (1 - k)
  }
  /** What grows between the lens and the machine bends aside. */
  private partTrees() {
    const { car, eye } = this, x = (car.x + eye.x) / 2, z = (car.z + eye.z) / 2, seen = new Set<Stand>()
    this.solids.near(x, z, hypot(car.x - eye.x, car.z - eye.z) / 2 + 5, s => {
      const o = this.told.of[s.id]
      if (!('acts' in o) || !kinds[o.name].grows || seen.has(o)) return
      seen.add(o)
      const lean = gives(o, car, eye)
      if (hypot(...lean) > .05) this.sway.hold(o, lean)
    })
  }

  dispose() {
    this.settle()
    this.sway.dispose()
    this.closeLens()
    if (crash.guard === this) crash.guard = undefined
    if (this.bales) this.bales.news = undefined
    this.batch?.dispose()
    this.playgrounds?.dispose()
  }
}

let now: CrashWorld | undefined
export const crashWorld = () => now
/** Behind the loading card: from here on this valley answers. Every other field is as it was. */
export function openCrash(ctx: FieldContext, bus: () => CrashBus | undefined, play = false) {
  closeCrash()
  const scene = ctx.root.parent
  if (!isDescent(ctx.track) || !scene) return
  const world = now = new CrashWorld(ctx, scene, bus, play), draw = ctx.draw
  crash.guard = world
  ctx.draw = (eye, target, fov, dt, driver, speed) => {
    world.frame(dt)
    // A film, a change of place and a celebration have a lens of their own.
    const lens = driver && world.dress(driver, dt) && ctx.kit?.playing !== false ? world.frameLens(eye, target, dt) : { eye, target }
    draw(lens.eye, lens.target, fov, dt, driver, speed)
  }
  return world
}
export function closeCrash() {
  now?.dispose()
  now = undefined
  crash.guard = undefined
}
