// Debris of broken crates, behind one interface with two backends: a
// per-client cosmetic Rapier world (slice K8) and the scripted arcs, which
// stay the fallback when WebAssembly is missing or the physics fails to
// start, and the story's debris.
// Decision A3: a piece keeps bright tape only while it flies, at most 2 s;
// a settled piece fades to raw wood within 0.5 s; at most 400 settled
// pieces, and a restock sweeps the rubble off its own site. Pieces are
// decoration: they never block a car and never change a score (decision
// section 2: the 2D simulation decides every outcome).
import * as T from 'three'
import type * as Rapier from '@dimforge/rapier3d-compat'
import type { BreakEvent } from './arena-breakables'
import { ArenaWorld } from './arena-world'
import { townPlan, type SurfacePlan, type TownPlan, type UnitPlan } from './arena-town-plan'
import { baseTone, flyingTapeSeconds, rubbleFadeSeconds, settledCap, type TapeBase } from './arena-signal'
import { tapeFace, type TapeTextures } from './arena-props'

/** What the pieces are made of: one of the tape bases. */
export type DebrisBase = TapeBase
/** The crate town's bases: wood and cardboard. */
export const townDebrisBases: readonly DebrisBase[] = ['wood', 'cardboard']
/** Which engine moves the pieces. */
export type DebrisBackend = 'rapier' | 'arcs'
export interface Debris {
  readonly root: T.Object3D
  readonly backend: DebrisBackend
  /** Pieces in the air now. Never more than the pool. */
  readonly active: number
  /** Pieces resting on the deck. Never more than settledCap. */
  readonly settled: number
  readonly pool: number
  /** Throw the pieces of one broken unit. */
  burst(event: BreakEvent, unit: UnitPlan, base: DebrisBase): void
  /** Clear settled rubble from a footprint before a restock lands there. */
  sweep(x: number, z: number, hx: number, hz: number): void
  update(dt: number): void
  /** Tape share (1 bright, 0 raw wood) of every live piece, for checks. */
  tapes(): { flying: boolean, age: number, tape: number }[]
  dispose(): void
}

const gravity = 20
const piecesPerUnit = 4
type Shape = readonly [number, number, number]
// Fractions of the unit's size, four pieces a unit. Wood and cardboard
// split into plank, plank, plank and lid; snow into chunks; a bale into
// flakes; a paper panel into sheets.
const planks: readonly Shape[] = [[.95, .2, .12], [.95, .2, .12], [.9, .18, .12], [.7, .5, .08]]
const shapes: Readonly<Record<DebrisBase, readonly Shape[]>> = {
  wood: planks, cardboard: planks,
  snow: [[.45, .45, .4], [.4, .4, .38], [.35, .38, .35], [.5, .3, .45]],
  hay: [[.9, .9, .22], [.9, .9, .22], [.85, .85, .2], [.6, .5, .3]],
  paper: [[.7, .55, .1], [.6, .5, .1], [.55, .6, .1], [.5, .45, .1]],
}

type Piece = {
  live: boolean, flying: boolean, base: DebrisBase, age: number, rest: number,
  x: number, y: number, z: number, vx: number, vy: number, vz: number,
  rx: number, ry: number, rz: number, wx: number, wy: number, wz: number,
  sx: number, sy: number, sz: number, bounced: boolean, order: number,
}

type PieceMeshes = {
  flying: Partial<Record<DebrisBase, T.InstancedMesh>>
  resting: Partial<Record<DebrisBase, T.InstancedMesh>>
  tapeShare: Partial<Record<DebrisBase, T.InstancedBufferAttribute>>
}
/** The drawn pieces of either backend: per base, a taped flying mesh and a settled mesh that fades to raw. */
function pieceMeshes(root: T.Object3D, textures: TapeTextures, bases: readonly DebrisBase[], pool: number, cap: number): PieceMeshes {
  const out: PieceMeshes = { flying: {}, resting: {}, tapeShare: {} }
  const box = new T.BoxGeometry(1, 1, 1)
  const make = (base: DebrisBase, flight: boolean) => {
    const map = tapeFace(textures, base)
    const material = new T.MeshStandardMaterial({ map, roughness: .85 })
    if (flight) {
      material.emissiveMap = textures.floor
      material.emissive = new T.Color(.35, .35, .35)
    } else {
      // Settled rubble fades from the tape to its plain base.
      material.onBeforeCompile = shader => {
        shader.vertexShader = 'attribute float tapeShare;\nvarying float vTapeShare;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\nvTapeShare = tapeShare;')
        shader.fragmentShader = 'varying float vTapeShare;\nuniform vec3 rawTone;\n' + shader.fragmentShader.replace(
          '#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(rawTone, diffuseColor.rgb, vTapeShare);')
        shader.uniforms.rawTone = { value: new T.Color(baseTone[base].face) }
      }
      material.customProgramCacheKey = () => 'town-rubble-' + base
    }
    const mesh = new T.InstancedMesh(box.clone(), material, flight ? pool : cap)
    mesh.name = 'Kassaborgin · ' + (flight ? 'flying' : 'settled') + ' ' + base + ' pieces'
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.castShadow = flight
    mesh.receiveShadow = true
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.userData = { propClass: 'breakable', kind: 'debris', debris: flight ? 'flying' : 'settled' }
    root.add(mesh)
    return mesh
  }
  for (const base of bases) out.flying[base] = make(base, true)
  for (const base of bases) out.resting[base] = make(base, false)
  for (const base of bases) {
    const share = new T.InstancedBufferAttribute(new Float32Array(cap), 1)
    share.setUsage(T.DynamicDrawUsage)
    out.resting[base]!.geometry.setAttribute('tapeShare', share)
    out.tapeShare[base] = share
  }
  box.dispose()
  return out
}

function disposePieces(root: T.Object3D) {
  root.traverse(o => {
    if (o instanceof T.InstancedMesh) { o.geometry.dispose(); (o.material as T.Material).dispose(); o.dispose() }
  })
  root.removeFromParent()
}

/** Commit one frame of pieces to the meshes: flying pieces taped, settled ones fading by their rest time. */
function drawPieces(meshes: PieceMeshes, bases: readonly DebrisBase[], pieces: readonly { live: boolean, flying: boolean, base: DebrisBase, rest: number }[],
  pose: (index: number, matrix: T.Matrix4) => void, matrix: T.Matrix4) {
  for (const base of bases) { meshes.flying[base]!.count = 0; meshes.resting[base]!.count = 0 }
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i]
    if (!p.live) continue
    pose(i, matrix)
    if (p.flying) {
      const mesh = meshes.flying[p.base]!
      mesh.setMatrixAt(mesh.count++, matrix)
    } else {
      const mesh = meshes.resting[p.base]!, k = mesh.count++
      mesh.setMatrixAt(k, matrix)
      meshes.tapeShare[p.base]!.setX(k, Math.max(0, 1 - p.rest / rubbleFadeSeconds))
    }
  }
  for (const base of bases) {
    meshes.flying[base]!.instanceMatrix.needsUpdate = true
    meshes.resting[base]!.instanceMatrix.needsUpdate = true
    meshes.tapeShare[base]!.needsUpdate = true
  }
}

/** Scripted arcs: ballistic flight, one bounce, then rest. No new dependency. */
export class ArcDebris implements Debris {
  readonly root = new T.Group()
  readonly backend = 'arcs'
  private readonly pieces: Piece[]
  private readonly meshes: PieceMeshes
  /** The bases this debris draws. A burst of any other base is drawn as the first. */
  readonly bases: readonly DebrisBase[]
  private order = 0
  private readonly free: Piece[] = []
  private readonly airborne: [Piece, number][] = []
  private readonly lying: [Piece, number][] = []
  private flyingCount = 0
  private settledCount = 0
  private clock = 0
  private fadeUntil = 0
  private dirty = true
  private readonly matrix = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly e = new T.Euler()
  private readonly p = new T.Vector3()
  private readonly s = new T.Vector3()

  constructor(textures: TapeTextures, readonly pool = 192, private readonly cap = settledCap, private readonly gravity = 20,
    bases: readonly DebrisBase[] = townDebrisBases) {
    this.bases = bases.length ? [...new Set(bases)] : townDebrisBases
    this.root.name = 'Kassaborgin · debris'
    this.pieces = Array.from({ length: pool + cap }, () => ({
      live: false, flying: false, base: 'wood' as DebrisBase, age: 0, rest: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, sx: 1, sy: 1, sz: 1, bounced: false, order: 0,
    }))
    this.free.push(...this.pieces)
    this.meshes = pieceMeshes(this.root, textures, this.bases, pool, cap)
  }

  get active() { return this.flyingCount }
  get settled() { return this.settledCount }

  burst(event: BreakEvent, unit: UnitPlan, base: DebrisBase) {
    if (!this.meshes.flying[base]) base = this.bases[0]
    const power = event.cause === 'blast' ? 7 : event.cause === 'touch' ? 4.5 : 3
    // A burst bigger than the free pool throws one piece per unit, so the
    // arcs of a big blast are not landed at their spawn points at once.
    const count = this.pool - this.flyingCount >= piecesPerUnit ? piecesPerUnit : 1
    for (let k = 0; k < count; k++) {
      const p = this.take()
      if (!p) return
      // Deterministic spread from the event, so a replay throws the same arc.
      const h = hash(event.unit * 31 + k * 7 + event.tick)
      const [fx, fy, fz] = shapes[base][k]
      Object.assign(p, {
        live: true, flying: true, base, age: 0, rest: 0, bounced: false, order: ++this.order,
        x: unit.x + (h[0] - .5) * unit.w * .5, y: unit.y + unit.h * (.2 + .2 * k), z: unit.z + (h[1] - .5) * unit.d * .5,
        vx: event.dx * power * (.6 + .6 * h[2]) + (h[0] - .5) * 3, vz: event.dz * power * (.6 + .6 * h[2]) + (h[1] - .5) * 3,
        vy: 3 + 4.5 * h[3], rx: h[0] * 3, ry: h[1] * 3, rz: h[2] * 3,
        wx: (h[3] - .5) * 14, wy: (h[0] - .5) * 10, wz: (h[1] - .5) * 14,
        sx: unit.w * fx, sy: unit.h * fy, sz: unit.d * fz,
      })
      this.airborne.push([p, p.order])
      this.flyingCount++
      this.dirty = true
    }
  }

  sweep(x: number, z: number, hx: number, hz: number) {
    for (const p of this.pieces) {
      if (p.live && !p.flying && Math.abs(p.x - x) <= hx && Math.abs(p.z - z) <= hz) this.retire(p)
    }
  }

  update(dt: number) {
    dt = Math.min(dt, .1)
    this.clock += dt
    for (const p of this.pieces) {
      if (!p.live) continue
      p.age += dt
      if (!p.flying) { p.rest += dt; continue }
      p.vy -= this.gravity * dt
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
      p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt
      const floor = p.sy / 2
      if (p.y <= floor && p.vy < 0) {
        p.y = floor
        if (!p.bounced && p.vy < -3) {
          // One small hop, then the piece lies down flat.
          p.bounced = true
          p.vy *= -.28; p.vx *= .5; p.vz *= .5; p.wx *= .4; p.wy *= .4; p.wz *= .4
        } else this.land(p)
      }
      // A3: nothing flies with bright tape longer than 2 s.
      if (p.flying && p.age >= flyingTapeSeconds) { p.y = floor; this.land(p) }
    }
    // Idle frames upload nothing: draw only while pieces fly, fade or change.
    if (this.dirty || this.flyingCount || this.clock < this.fadeUntil + .05) this.draw()
    this.dirty = false
  }

  tapes() {
    return this.pieces.filter(p => p.live).map(p => ({
      flying: p.flying, age: p.age, tape: p.flying ? 1 : Math.max(0, 1 - p.rest / rubbleFadeSeconds),
    }))
  }

  dispose() {
    disposePieces(this.root)
  }

  private land(p: Piece) {
    p.flying = false
    p.rest = 0
    // Lie flat on the deck with the spin it had about the vertical.
    p.rx = 0; p.rz = 0
    p.y = Math.min(p.sx, p.sy, p.sz) / 2
    this.flyingCount--
    this.settledCount++
    this.lying.push([p, p.order])
    this.fadeUntil = this.clock + rubbleFadeSeconds
    this.dirty = true
    if (this.settledCount > this.cap) {
      const oldest = this.oldest(this.lying, false)
      if (oldest) this.retire(oldest)
    }
  }

  private retire(p: Piece) {
    p.live = false
    this.settledCount--
    this.free.push(p)
    this.dirty = true
  }

  /** Oldest still-valid entry of a queue; stale entries are dropped lazily. */
  private oldest(queue: [Piece, number][], flying: boolean) {
    while (queue.length) {
      const [p, order] = queue.shift()!
      if (p.live && p.flying === flying && p.order === order) return p
    }
    return undefined
  }

  private take() {
    if (this.flyingCount >= this.pool) {
      // The pool is full: the oldest flying piece lands where it is.
      const oldest = this.oldest(this.airborne, true)
      if (oldest) this.land(oldest)
    }
    let p = this.free.pop()
    if (!p) {
      const oldest = this.oldest(this.lying, false)
      if (oldest) { this.retire(oldest); p = this.free.pop() }
    }
    return p
  }

  private readonly pose = (i: number, matrix: T.Matrix4) => {
    const p = this.pieces[i]
    this.q.setFromEuler(this.e.set(p.rx, p.ry, p.rz))
    matrix.compose(this.p.set(p.x, p.y, p.z), this.q, this.s.set(p.sx, p.sy, p.sz))
  }

  private draw() {
    drawPieces(this.meshes, this.bases, this.pieces, this.pose, this.matrix)
  }
}

// ---------------------------------------------------------------------------
// Rapier: the cosmetic physics world (K8)
//
// @dimforge/rapier3d-compat is pinned to exactly 0.21.0, the current release
// on npm when K8 landed. The compat build inlines its WebAssembly as base64,
// so the single-file build stays one file and the desktop build needs only
// 'wasm-unsafe-eval' in its policy, never 'unsafe-eval'. It loads through a
// dynamic import after boot, into its own chunk on the desktop build.

type RapierApi = typeof Rapier
let physics: RapierApi | undefined
let loading: Promise<DebrisBackend> | undefined
let failure: string | undefined

const importRapier = () => import('@dimforge/rapier3d-compat')

/**
 * Start the physics once per session. Resolves the backend new town debris
 * will use; any failure resolves 'arcs', silently: the arcs are a complete
 * fallback, so nothing is logged as an error.
 */
export function loadDebrisPhysics(load: () => Promise<RapierApi> = importRapier): Promise<DebrisBackend> {
  if (physics) return Promise.resolve('rapier')
  loading ??= (async (): Promise<DebrisBackend> => {
    try {
      if (typeof WebAssembly !== 'object' || typeof WebAssembly.instantiate !== 'function') throw new Error('WebAssembly is missing')
      const api = await load()
      await api.init()
      // A small pile proves the module runs before any town relies on it,
      // and warms every contact path before play. The first step of a
      // session otherwise costs about 40 ms, a hitch on the first break.
      warmUp(api)
      physics = api
      failure = undefined
      return 'rapier'
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error)
      return 'arcs'
    }
  })()
  return loading
}

// The release checks can force the arcs or a failed start.
function debrisOverride() {
  try { return globalThis.sessionStorage?.getItem('sandur.debris') } catch { return null }
}

/** Fetch the module while players choose seats. Importing it does not
 * initialize WebAssembly or run the warm-up simulation during a menu. */
export async function fetchDebrisModule() {
  if (loading || debrisOverride() || typeof WebAssembly !== 'object') return
  try { await importRapier() } catch { /* The town can still start with arcs. */ }
}

export function startDebrisPhysics(): Promise<DebrisBackend> {
  const forced = debrisOverride()
  if (forced === 'arcs') { failure = 'arcs forced'; return Promise.resolve('arcs') }
  if (forced === 'fail') return loadDebrisPhysics(() => Promise.reject(new Error('physics start forced to fail')))
  return loadDebrisPhysics()
}

/** Planks dropped on a deck, a cylinder, a hull and a mesh, then rested and parked, as a town does. */
function warmUp(api: RapierApi) {
  const world = new api.World({ x: 0, y: -gravity, z: 0 })
  try {
    world.timestep = physicsStep
    const deck = world.createRigidBody(api.RigidBodyDesc.fixed())
    world.createCollider(api.ColliderDesc.cuboid(6, .5, 6).setTranslation(0, -.5, 0), deck)
    world.createCollider(api.ColliderDesc.cylinder(.5, 1).setTranslation(-2, .5, 0), deck)
    const hull = api.ColliderDesc.convexHull(new Float32Array([1, 0, -1, 3, 0, -1, 1, 0, 1, 3, 0, 1, 1, .8, -1, 1, .8, 1]))
    if (hull) world.createCollider(hull, deck)
    world.createCollider(api.ColliderDesc.trimesh(new Float32Array([-1, 0, 2, 1, 0, 2, 1, .3, 4, -1, .3, 4]),
      new Uint32Array([0, 3, 2, 0, 2, 1]), api.TriMeshFlags.FIX_INTERNAL_EDGES), deck)
    const bodies: Rapier.RigidBody[] = []
    for (let i = 0; i < 12; i++) {
      const body = world.createRigidBody(api.RigidBodyDesc.dynamic().setTranslation((i % 4) - 1.5, 1 + i * .25, (i % 3) - 1)
        .setCanSleep(true).setLinearDamping(.05).setAngularDamping(.2))
      body.setAngvel({ x: i - 6, y: 2, z: 6 - i }, false)
      world.createCollider(api.ColliderDesc.cuboid(.45, .1, .06).setDensity(.4).setFriction(.8).setRestitution(.25)
        .setCollisionGroups(i % 2 ? staticGroups : flightGroups), body)
      bodies.push(body)
    }
    for (let i = 0; i < 90; i++) {
      if (i === 60) { bodies[0].setBodyType(api.RigidBodyType.Fixed, false); bodies[1].setEnabled(false) }
      world.step()
    }
  } finally { world.free() }
}

/** The backend new town debris gets now: 'rapier' once the physics has started. */
export function debrisBackend(): DebrisBackend { return physics ? 'rapier' : 'arcs' }
/** Why the physics is not running, if it tried and failed. */
export function debrisFailure() { return failure }
/** Forget the session's physics (tests only). */
export function resetDebrisPhysics() { physics = undefined; loading = undefined; failure = undefined }

export type DebrisOptions = {
  pool?: number, cap?: number, gravity?: number, bases?: readonly DebrisBase[],
  /** Ground, walls and solids the Rapier pieces land on. */
  plan?: TownPlan,
  /** Ask for one backend; Rapier is used only once the physics has started. */
  backend?: DebrisBackend,
}

/** The town's debris: Rapier when it has started and builds, else the arcs. */
export function townDebris(textures: TapeTextures, options: DebrisOptions = {}): Debris {
  const { pool = 192, cap = settledCap, gravity = 20, bases = townDebrisBases } = options
  let debris: Debris | undefined
  if ((options.backend ?? 'rapier') === 'rapier' && physics) {
    try { debris = new RapierDebris(physics, textures, { ...options, pool, cap, gravity, bases }) } catch (error) {
      failure = error instanceof Error ? error.message : String(error)
    }
  }
  debris ??= new ArcDebris(textures, pool, cap, gravity, bases)
  // Release checks read which engine the town runs on from the page; the
  // timing A/B (bench sessions only) reads the live piece counts.
  globalThis.document?.body?.setAttribute('data-debris', debris.backend)
  try { if (globalThis.sessionStorage?.getItem('sandur.bench') === '1') Object.assign(globalThis, { sandurDebris: debris }) } catch { /* storage blocked */ }
  return debris
}

/**
 * Fixed physics step, 60 Hz: half the arena simulation's 120 Hz, which
 * halves the cost of a busy pile. Flying pieces are drawn between the last
 * two steps, so they stay smooth on a 120 Hz display.
 */
const physicsStep = 1 / 60
/** At most this many steps a frame; a longer hitch slows the pieces rather than piling up work. */
const stepsPerFrame = 3
/** A piece moving slower than these (m/s, rad/s) for stillSeconds has landed. */
const stillSpeed = .25, stillSpin = .6, stillSeconds = .15
const yAxisTurn = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
// Collision groups (16-bit membership << 16 | filter). Statics and settled
// rubble are group 0 and meet everything; flying pieces are group 1 and meet
// only group 0, so they pass through each other in flight: a toppling
// tower's planks never spawn overlapping and pop apart, and a full pool of
// flying pieces costs no piece-to-piece contacts (about a quarter of a busy
// step). Every piece still lands on the rubble below it, so piles stack.
const staticGroups = (1 << 16) | 0xffff
const flightGroups = (1 << 17) | 1

type Slot = {
  live: boolean, flying: boolean, base: DebrisBase, age: number, rest: number, still: number, order: number,
  sx: number, sy: number, sz: number,
  x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number,
  /** The pose one step earlier, drawn towards the current one between steps. */
  ox: number, oy: number, oz: number, oqx: number, oqy: number, oqz: number, oqw: number,
  body: Rapier.RigidBody, collider: Rapier.Collider,
}

/**
 * Pooled Rapier cuboids. Broken planks tumble, bounce off the tyre wall and
 * the solids, and pile on the deck, the mound and the ramps; a resting
 * piece becomes a fixed body in the rubble layer, so later pieces land on
 * the pile. Same pool, caps, tape fade and sweep as the arcs.
 */
export class RapierDebris implements Debris {
  readonly root = new T.Group()
  readonly backend = 'rapier'
  readonly bases: readonly DebrisBase[]
  private world: Rapier.World | undefined
  private readonly api: RapierApi
  private readonly slots: Slot[] = []
  private readonly meshes: PieceMeshes
  private readonly ground: ArenaWorld
  private readonly free: Slot[] = []
  private readonly airborne: [Slot, number][] = []
  private readonly lying: [Slot, number][] = []
  private flyingCount = 0
  private settledCount = 0
  private order = 0
  private clock = 0
  private carry = 0
  /** How far the draw is from the previous step to the last one. */
  private between = 1
  private fadeUntil = 0
  private dirty = true
  private readonly matrix = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly p = new T.Vector3()
  private readonly s = new T.Vector3()
  // Reused Rapier inputs and outputs: no per-frame objects.
  private readonly at = { x: 0, y: 0, z: 0 }
  private readonly turn = { x: 0, y: 0, z: 0, w: 1 }
  private readonly speed = { x: 0, y: 0, z: 0 }
  private readonly spin = { x: 0, y: 0, z: 0 }
  private readonly zero = { x: 0, y: 0, z: 0 }
  readonly pool: number
  private readonly cap: number
  /** Top of the highest raised ground: a piece above it cannot be under any. */
  private readonly highest: number
  private readonly pose = (i: number, matrix: T.Matrix4) => {
    const p = this.slots[i]
    this.p.set(p.x, p.y, p.z)
    this.q.set(p.qx, p.qy, p.qz, p.qw)
    const a = this.between
    if (p.flying && a < 1) {
      const b = 1 - a, sign = (p.oqx * p.qx + p.oqy * p.qy + p.oqz * p.qz + p.oqw * p.qw < 0 ? -1 : 1)
      this.p.set(p.ox * b + p.x * a, p.oy * b + p.y * a, p.oz * b + p.z * a)
      this.q.set(p.oqx * sign * b + p.qx * a, p.oqy * sign * b + p.qy * a, p.oqz * sign * b + p.qz * a, p.oqw * sign * b + p.qw * a).normalize()
    }
    matrix.compose(this.p, this.q, this.s.set(p.sx, p.sy, p.sz))
  }

  constructor(api: RapierApi, textures: TapeTextures, options: DebrisOptions = {}) {
    const { pool = 192, cap = settledCap, gravity = 20, bases = townDebrisBases, plan = townPlan } = options
    this.api = api
    this.pool = pool
    this.cap = cap
    this.bases = bases.length ? [...new Set(bases)] : townDebrisBases
    this.root.name = 'Kassaborgin · debris'
    this.root.userData.backend = this.backend
    this.ground = new ArenaWorld(plan)
    this.highest = Math.max(0, ...plan.surfaces.map(s => Math.max(s.rise[0], s.rise[1])))
    const world = new api.World({ x: 0, y: -gravity, z: 0 })
    try {
      world.timestep = physicsStep
      this.world = world
      this.buildStatics(plan)
      // Every body up front, disabled until thrown: a break never creates one.
      for (let i = 0; i < pool + cap; i++) {
        const body = world.createRigidBody(api.RigidBodyDesc.dynamic().setEnabled(false).setTranslation(0, -50 - i, 0)
          .setCanSleep(true).setLinearDamping(.05).setAngularDamping(.2))
        const collider = world.createCollider(api.ColliderDesc.cuboid(.5, .5, .5).setDensity(.4).setFriction(.8).setRestitution(.25), body)
        this.slots.push({ live: false, flying: false, base: this.bases[0], age: 0, rest: 0, still: 0, order: 0,
          sx: 1, sy: 1, sz: 1, x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, ox: 0, oy: 0, oz: 0, oqx: 0, oqy: 0, oqz: 0, oqw: 1, body, collider })
      }
    } catch (error) {
      this.world = undefined
      world.free()
      throw error
    }
    this.free.push(...this.slots)
    this.meshes = pieceMeshes(this.root, textures, this.bases, pool, cap)
    // One idle step while the round loads builds the broadphase over the statics.
    world.step()
  }

  get active() { return this.flyingCount }
  get settled() { return this.settledCount }

  burst(event: BreakEvent, unit: UnitPlan, base: DebrisBase) {
    if (!this.world) return
    if (!this.meshes.flying[base]) base = this.bases[0]
    const power = event.cause === 'blast' ? 7 : event.cause === 'touch' ? 4.5 : 3
    const count = this.pool - this.flyingCount >= piecesPerUnit ? piecesPerUnit : 1
    const groups = flightGroups
    for (let k = 0; k < count; k++) {
      const p = this.take()
      if (!p) return
      // The arcs' deterministic spread and launch, so both backends throw alike.
      const h = hash(event.unit * 31 + k * 7 + event.tick)
      const [fx, fy, fz] = shapes[base][k]
      Object.assign(p, { live: true, flying: true, base, age: 0, rest: 0, still: 0, order: ++this.order,
        sx: unit.w * fx, sy: unit.h * fy, sz: unit.d * fz })
      const b = p.body
      b.setBodyType(this.api.RigidBodyType.Dynamic, false)
      b.setEnabled(true)
      p.collider.setHalfExtents(this.vector(this.at, p.sx / 2, p.sy / 2, p.sz / 2))
      p.collider.setCollisionGroups(groups)
      b.setTranslation(this.vector(this.at, unit.x + (h[0] - .5) * unit.w * .5, unit.y + unit.h * (.2 + .2 * k), unit.z + (h[1] - .5) * unit.d * .5), false)
      b.setRotation(yAxisTurn(h[1] * 3), false)
      b.setLinvel(this.vector(this.speed, event.dx * power * (.6 + .6 * h[2]) + (h[0] - .5) * 3, 3 + 4.5 * h[3],
        event.dz * power * (.6 + .6 * h[2]) + (h[1] - .5) * 3), false)
      b.setAngvel(this.vector(this.spin, (h[3] - .5) * 14, (h[0] - .5) * 10, (h[1] - .5) * 14), false)
      b.wakeUp()
      this.read(p)
      this.remember(p)
      this.airborne.push([p, p.order])
      this.flyingCount++
      this.dirty = true
    }
  }

  sweep(x: number, z: number, hx: number, hz: number) {
    if (!this.world) return
    for (const p of this.slots) {
      if (p.live && !p.flying && Math.abs(p.x - x) <= hx && Math.abs(p.z - z) <= hz) this.retire(p)
    }
  }

  update(dt: number) {
    const world = this.world
    if (!world) return
    dt = Math.min(dt, .1)
    this.clock += dt
    if (this.flyingCount) {
      this.carry += dt
      let steps = 0
      while (this.carry >= physicsStep && steps < stepsPerFrame) {
        // Before the frame's last step, keep each flying pose to draw from.
        if (this.carry < 2 * physicsStep || steps === stepsPerFrame - 1) {
          for (const p of this.slots) if (p.live && p.flying) { if (steps) this.read(p); this.remember(p) }
        }
        this.advance(world); this.carry -= physicsStep; steps++
      }
      if (steps === stepsPerFrame) this.carry = 0
      this.between = steps === stepsPerFrame ? 1 : this.carry / physicsStep
      const stepped = steps * physicsStep
      for (const p of this.slots) {
        if (!p.live) continue
        p.age += dt
        if (!p.flying) { p.rest += dt; continue }
        // A3 holds on frames between steps too.
        if (!stepped) { if (p.age >= flyingTapeSeconds) this.land(p); continue }
        this.read(p)
        this.surface(p)
        const v = p.body.linvel(this.speed), w = p.body.angvel(this.spin)
        const slow = v.x * v.x + v.y * v.y + v.z * v.z < stillSpeed * stillSpeed && w.x * w.x + w.y * w.y + w.z * w.z < stillSpin * stillSpin
        p.still = slow ? p.still + stepped : 0
        // A3: nothing flies with bright tape longer than 2 s.
        if (p.still >= stillSeconds || p.body.isSleeping() || p.age >= flyingTapeSeconds) this.land(p)
      }
      this.dirty = true
    } else {
      this.carry = 0
      for (const p of this.slots) if (p.live) { p.age += dt; p.rest += dt }
    }
    if (this.dirty || this.clock < this.fadeUntil + .05) this.draw()
    this.dirty = false
  }

  tapes() {
    return this.slots.filter(p => p.live).map(p => ({
      flying: p.flying, age: p.age, tape: p.flying ? 1 : Math.max(0, 1 - p.rest / rubbleFadeSeconds),
    }))
  }

  /** Where every live piece is, for checks. */
  poses() {
    return this.slots.filter(p => p.live).map(({ flying, x, y, z, qx, qy, qz, qw, sx, sy, sz }) => ({ flying, x, y, z, qx, qy, qz, qw, sx, sy, sz }))
  }

  dispose() {
    disposePieces(this.root)
    const world = this.world
    this.world = undefined
    this.flyingCount = this.settledCount = 0
    world?.free()
  }

  private buildStatics(plan: TownPlan) {
    const world = this.world!, api = this.api
    const fixed = (x: number, y: number, z: number, yaw: number, desc: Rapier.ColliderDesc) => {
      const body = world.createRigidBody(api.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(yAxisTurn(yaw)))
      world.createCollider(desc.setFriction(.9).setRestitution(.2).setCollisionGroups(staticGroups), body)
    }
    // The deck, well past the wall.
    fixed(0, -.5, 0, 0, api.ColliderDesc.cuboid(plan.apothem + 30, .5, plan.apothem + 30))
    for (const s of plan.solids) {
      const shape = s.shape
      // The tyre wall holds at any height in the simulation; a debris wall
      // twice the tyres' height keeps the pieces in town without a lid.
      const height = s.kind === 'tyreWall' ? shape.height * 2 : shape.height
      if (shape.kind === 'box') fixed(shape.x, height / 2, shape.z, shape.yaw, api.ColliderDesc.cuboid(shape.hx, height / 2, shape.hz))
      else fixed(shape.x, height / 2, shape.z, 0, api.ColliderDesc.cylinder(height / 2, shape.r))
    }
    // The raised ground, as solids from the deck up built from the
    // simulation's own shapes, so a thin piece never sinks into it as it can
    // into a surface mesh. A mound is a cylinder for its level top and one
    // wedge hull per sector of its slope (one hull of the whole cone rests
    // pieces several centimetres low); a ramp or the loft is one box hull.
    // The concave quarter-pipes are one surface mesh sampled from the
    // simulation's height function.
    const pipes: SurfacePlan[] = []
    for (const s of plan.surfaces) {
      const shape = s.shape
      if (s.pipe) { pipes.push(s); continue }
      const points: number[] = []
      if (shape.kind === 'circle') {
        const top = Math.min(s.top ?? shape.r, shape.r), rise = s.rise[1], sectors = 24
        fixed(shape.x, rise / 2, shape.z, 0, api.ColliderDesc.cylinder(rise / 2, top))
        if (top < shape.r) for (let k = 0; k < sectors; k++) {
          const wedge: number[] = []
          for (const a of [k / sectors * Math.PI * 2, (k + 1) / sectors * Math.PI * 2]) {
            const c = Math.cos(a), n = Math.sin(a), inner = top * .98
            wedge.push(c * shape.r, 0, n * shape.r, c * inner, 0, n * inner, c * inner, rise, n * inner)
          }
          const hull = api.ColliderDesc.convexHull(new Float32Array(wedge))
          if (hull) fixed(shape.x, 0, shape.z, 0, hull)
        }
      } else {
        for (const lx of [-shape.hx, shape.hx]) for (const [lz, rise] of [[-shape.hz, s.rise[0]], [shape.hz, s.rise[1]]]) points.push(lx, 0, lz, lx, rise, lz)
        const hull = api.ColliderDesc.convexHull(new Float32Array(points))
        if (hull) fixed(shape.x, 0, shape.z, shape.yaw, hull)
      }
    }
    if (!pipes.length) return
    const cell = .4, heights = new Map<number, number>(), cells = new Set<number>()
    const key = (i: number, j: number) => (i + 512) * 1024 + j + 512
    const height = (i: number, j: number) => {
      const k = key(i, j)
      let h = heights.get(k)
      if (h === undefined) heights.set(k, h = this.ground.ground(i * cell, j * cell).height)
      return h
    }
    for (const s of pipes) {
      const shape = s.shape
      const reach = shape.kind === 'circle' ? shape.r : Math.hypot(shape.hx, shape.hz)
      const i0 = Math.floor((shape.x - reach) / cell) - 1, i1 = Math.ceil((shape.x + reach) / cell) + 1
      const j0 = Math.floor((shape.z - reach) / cell) - 1, j1 = Math.ceil((shape.z + reach) / cell) + 1
      for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
        if (height(i, j) > .001 || height(i + 1, j) > .001 || height(i, j + 1) > .001 || height(i + 1, j + 1) > .001) cells.add(key(i, j))
      }
    }
    const vertices: number[] = [], indices: number[] = [], index = new Map<number, number>()
    const vertex = (i: number, j: number) => {
      const k = key(i, j)
      let n = index.get(k)
      if (n === undefined) { index.set(k, n = vertices.length / 3); vertices.push(i * cell, height(i, j), j * cell) }
      return n
    }
    for (const k of cells) {
      const i = Math.floor(k / 1024) - 512, j = (k % 1024) - 512
      const a = vertex(i, j), b = vertex(i + 1, j), c = vertex(i + 1, j + 1), d = vertex(i, j + 1)
      // Counter-clockwise seen from above, so the faces point up.
      indices.push(a, d, c, a, c, b)
    }
    if (indices.length) fixed(0, 0, 0, 0, api.ColliderDesc.trimesh(new Float32Array(vertices), new Uint32Array(indices), api.TriMeshFlags.FIX_INTERNAL_EDGES))
  }

  private vector<V extends { x: number, y: number, z: number }>(out: V, x: number, y: number, z: number) {
    out.x = x; out.y = y; out.z = z
    return out
  }

  /**
   * World.step() without its walk over every handle: 0.21 remaps each body
   * and collider through a JS callback on every step (some 2,600 calls and
   * 16 MB/s of garbage for a town). The pool never adds or removes a body
   * after the constructor's first world.step(), so the pipeline alone is
   * the same step.
   */
  private advance(w: Rapier.World) {
    w.physicsPipeline.step(w.gravity, w.integrationParameters, w.islands, w.broadPhase, w.narrowPhase, w.bodies, w.colliders,
      w.softBodies, w.impulseJoints, w.multibodyJoints, w.ccdSolver)
  }

  private remember(p: Slot) {
    p.ox = p.x; p.oy = p.y; p.oz = p.z
    p.oqx = p.qx; p.oqy = p.qy; p.oqz = p.qz; p.oqw = p.qw
  }

  private read(p: Slot) {
    const t = p.body.translation(this.at), r = p.body.rotation(this.turn)
    p.x = t.x; p.y = t.y; p.z = t.z
    p.qx = r.x; p.qy = r.y; p.qz = r.z; p.qw = r.w
  }

  /**
   * A piece whose centre went under the ground (a fast plank through the
   * quarter-pipe mesh) comes back up onto it, so no rubble is ever buried.
   */
  private surface(p: Slot) {
    if (p.y > this.highest) return
    const floor = this.ground.ground(p.x, p.z).height
    if (p.y >= floor - .02) return
    p.y = floor + Math.min(p.sx, p.sy, p.sz) / 2
    p.body.setTranslation(this.vector(this.at, p.x, p.y, p.z), false)
    const v = p.body.linvel(this.speed)
    if (v.y < 0) p.body.setLinvel(this.vector(this.speed, v.x, 0, v.z), false)
  }

  /** Rest the piece where it is, as a fixed body of the rubble. */
  private land(p: Slot) {
    this.read(p)
    // Still above the ground at the 2 s limit: drop it flat onto what lies under it.
    const floor = this.ground.ground(p.x, p.z).height, low = Math.min(p.sx, p.sy, p.sz) / 2
    if (p.y - low > floor + Math.max(p.sx, p.sy, p.sz) || p.y < floor) {
      const yaw = 2 * Math.atan2(p.qy, p.qw)
      const flat = yAxisTurn(yaw)
      p.qx = flat.x; p.qy = flat.y; p.qz = flat.z; p.qw = flat.w
      p.y = floor + p.sy / 2
      p.body.setTranslation(this.vector(this.at, p.x, p.y, p.z), false)
      p.body.setRotation(flat, false)
    }
    p.body.setLinvel(this.zero, false)
    p.body.setAngvel(this.zero, false)
    p.body.setBodyType(this.api.RigidBodyType.Fixed, false)
    p.collider.setCollisionGroups(staticGroups)
    p.flying = false
    p.rest = 0
    this.flyingCount--
    this.settledCount++
    this.lying.push([p, p.order])
    this.fadeUntil = this.clock + rubbleFadeSeconds
    this.dirty = true
    if (this.settledCount > this.cap) {
      const oldest = this.oldest(this.lying, false)
      if (oldest) this.retire(oldest)
    }
  }

  private retire(p: Slot) {
    p.live = false
    p.body.setEnabled(false)
    this.settledCount--
    this.free.push(p)
    this.dirty = true
  }

  private oldest(queue: [Slot, number][], flying: boolean) {
    while (queue.length) {
      const [p, order] = queue.shift()!
      if (p.live && p.flying === flying && p.order === order) return p
    }
    return undefined
  }

  private take() {
    if (this.flyingCount >= this.pool) {
      // The pool is full: the oldest flying piece rests where it is.
      const oldest = this.oldest(this.airborne, true)
      if (oldest) this.land(oldest)
    }
    let p = this.free.pop()
    if (!p) {
      const oldest = this.oldest(this.lying, false)
      if (oldest) { this.retire(oldest); p = this.free.pop() }
    }
    return p
  }

  private draw() {
    drawPieces(this.meshes, this.bases, this.slots, this.pose, this.matrix)
  }
}

function hash(n: number) {
  const out: number[] = []
  let s = (n * 2654435761) >>> 0
  for (let i = 0; i < 4; i++) {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 3266489917) >>> 0
    out.push(s / 4294967296)
  }
  return out
}
