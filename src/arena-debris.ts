// Debris of broken crates, behind one interface so a physics backend can
// replace the scripted arcs later (slice K8) without touching the town.
// Decision A3: a piece keeps bright tape only while it flies, at most 2 s;
// a settled piece fades to raw wood within 0.5 s; at most 400 settled
// pieces, and a restock sweeps the rubble off its own site. Pieces are
// decoration: they never block a car and never change a score.
import * as T from 'three'
import type { BreakEvent } from './arena-breakables'
import type { UnitPlan } from './arena-town-plan'
import { flyingTapeSeconds, rawWood, rubbleFadeSeconds, settledCap } from './arena-signal'
import type { TapeTextures } from './arena-props'

export type DebrisBase = 'wood' | 'cardboard'
export interface Debris {
  readonly root: T.Object3D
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
// Plank, plank, plank and lid: fractions of the unit's size.
const shapes = [[.95, .2, .12], [.95, .2, .12], [.9, .18, .12], [.7, .5, .08]] as const

type Piece = {
  live: boolean, flying: boolean, base: DebrisBase, age: number, rest: number,
  x: number, y: number, z: number, vx: number, vy: number, vz: number,
  rx: number, ry: number, rz: number, wx: number, wy: number, wz: number,
  sx: number, sy: number, sz: number, bounced: boolean, order: number,
}

/** Scripted arcs: ballistic flight, one bounce, then rest. No new dependency. */
export class ArcDebris implements Debris {
  readonly root = new T.Group()
  private readonly pieces: Piece[]
  private readonly flying: Record<DebrisBase, T.InstancedMesh>
  private readonly resting: Record<DebrisBase, T.InstancedMesh>
  private readonly tapeShare: Record<DebrisBase, T.InstancedBufferAttribute>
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

  constructor(textures: TapeTextures, readonly pool = 192, private readonly cap = settledCap, private readonly gravity = 20) {
    this.root.name = 'Kassaborgin · debris'
    this.pieces = Array.from({ length: pool + cap }, () => ({
      live: false, flying: false, base: 'wood' as DebrisBase, age: 0, rest: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, sx: 1, sy: 1, sz: 1, bounced: false, order: 0,
    }))
    this.free.push(...this.pieces)
    const box = new T.BoxGeometry(1, 1, 1)
    const make = (base: DebrisBase, flight: boolean) => {
      const map = base === 'wood' ? textures.wood : textures.cardboard
      const material = new T.MeshStandardMaterial({ map, roughness: .85 })
      if (flight) {
        material.emissiveMap = textures.floor
        material.emissive = new T.Color(.35, .35, .35)
      } else {
        // Settled rubble fades from the tape to plain raw wood or card.
        material.onBeforeCompile = shader => {
          shader.vertexShader = 'attribute float tapeShare;\nvarying float vTapeShare;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>', '#include <begin_vertex>\nvTapeShare = tapeShare;')
          shader.fragmentShader = 'varying float vTapeShare;\nuniform vec3 rawTone;\n' + shader.fragmentShader.replace(
            '#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(rawTone, diffuseColor.rgb, vTapeShare);')
          shader.uniforms.rawTone = { value: new T.Color(base === 'wood' ? rawWood : '#c99b63') }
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
      this.root.add(mesh)
      return mesh
    }
    this.flying = { wood: make('wood', true), cardboard: make('cardboard', true) }
    this.resting = { wood: make('wood', false), cardboard: make('cardboard', false) }
    this.tapeShare = {
      wood: new T.InstancedBufferAttribute(new Float32Array(cap), 1),
      cardboard: new T.InstancedBufferAttribute(new Float32Array(cap), 1),
    }
    for (const base of ['wood', 'cardboard'] as const) {
      this.tapeShare[base].setUsage(T.DynamicDrawUsage)
      this.resting[base].geometry.setAttribute('tapeShare', this.tapeShare[base])
    }
  }

  get active() { return this.flyingCount }
  get settled() { return this.settledCount }

  burst(event: BreakEvent, unit: UnitPlan, base: DebrisBase) {
    const power = event.cause === 'blast' ? 7 : event.cause === 'touch' ? 4.5 : 3
    // A burst bigger than the free pool throws one piece per unit, so the
    // arcs of a big blast are not landed at their spawn points at once.
    const count = this.pool - this.flyingCount >= piecesPerUnit ? piecesPerUnit : 1
    for (let k = 0; k < count; k++) {
      const p = this.take()
      if (!p) return
      // Deterministic spread from the event, so a replay throws the same arc.
      const h = hash(event.unit * 31 + k * 7 + event.tick)
      const [fx, fy, fz] = shapes[k]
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
    this.root.traverse(o => {
      if (o instanceof T.InstancedMesh) { o.geometry.dispose(); (o.material as T.Material).dispose(); o.dispose() }
    })
    this.root.removeFromParent()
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

  private draw() {
    const counts = { wood: 0, cardboard: 0 }, rest = { wood: 0, cardboard: 0 }
    for (const p of this.pieces) {
      if (!p.live) continue
      this.q.setFromEuler(this.e.set(p.rx, p.ry, p.rz))
      this.matrix.compose(this.p.set(p.x, p.y, p.z), this.q, this.s.set(p.sx, p.sy, p.sz))
      if (p.flying) this.flying[p.base].setMatrixAt(counts[p.base]++, this.matrix)
      else {
        const i = rest[p.base]++
        this.resting[p.base].setMatrixAt(i, this.matrix)
        this.tapeShare[p.base].setX(i, Math.max(0, 1 - p.rest / rubbleFadeSeconds))
      }
    }
    for (const base of ['wood', 'cardboard'] as const) {
      this.flying[base].count = counts[base]
      this.resting[base].count = rest[base]
      this.flying[base].instanceMatrix.needsUpdate = true
      this.resting[base].instanceMatrix.needsUpdate = true
      this.tapeShare[base].needsUpdate = true
    }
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
