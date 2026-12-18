// The Saga's breakables on screen: the arena's taped kit laid out in the
// valley. One InstancedMesh per kind holds every unit of the mission, each
// placed on its site's ground, yaw and grade; each site has its own arena
// debris, so rubble lands on that site's ground. A break hides its units
// and throws pieces; a bump or a burst sends one impact event through the
// shared bus (sound by playImpact, shake and haptics from the same call);
// a slow touch wobbles. Presentation only: it reads StoryBreakables and
// never writes simulation state. Everything is built in the constructor,
// before the field is prepared, and dispose releases all of it.
import * as T from 'three'
import { wobbleSeconds, type TownEvent } from './arena-breakables'
import { ArcDebris, type DebrisBase } from './arena-debris'
import { breakableKinds, kindBase, signalMaterial, tapeFace, tapeTextures, type TapeTextures } from './arena-props'
import { baseTone, settledCap, tapeFloor, tapeInk, tapeYellow, type PropDeclaration } from './arena-signal'
import type { BreakableKind } from './arena-town-plan'
import { impacts } from './impact-events'
import { storySiteExtent, toWorld } from './story-break-plan'
import type { StoryBreakables, StoryHit } from './story-breakables'

/** The arena's caps (decision X11): each site's ArcDebris pool, and the settled pieces every site shares. */
export const storyDebrisPool = 192
export const storyDebrisSettled = settledCap
const piecesPerUnit = 4
const noHits: readonly StoryHit[] = Object.freeze([])

/** The debris, tape face and rubble tone a kind uses: the arena's own base for it. */
export const debrisBase = (kind: BreakableKind): DebrisBase => kindBase[kind]

export type StoryBreakPropsOptions = {
  /** Ground height of the valley, for each site's base. Default flat at 0. */
  ground?: (x: number, z: number) => number
  /** False for reduced motion: no wobble, no camera shake from breaks. */
  motion?: boolean
  /** Shared tape atlas; one is made (and disposed) when absent. */
  textures?: TapeTextures
}

type Kind = { mesh: T.InstancedMesh, signal: T.InstancedBufferAttribute }

export class StoryBreakProps {
  readonly root = new T.Group()
  readonly kinds = new Map<BreakableKind, Kind>()
  /** One group per site at its ground height, yaw and grade; its debris lives inside. */
  readonly sites: T.Group[] = []
  readonly debris: ArcDebris[] = []
  /** Impact events sent, for checks. */
  emitted = 0
  private readonly slot: { kind: BreakableKind, index: number }[] = []
  private readonly wobble = new Map<number, number>()
  private readonly textures: TapeTextures
  private readonly ownsTextures: boolean
  private readonly motion: boolean
  private townCursor = 1
  private hitCursor = 1
  private disposed = false
  private readonly matrix = new T.Matrix4()
  private readonly local = new T.Matrix4()
  private readonly hidden = new T.Matrix4().makeScale(0, 0, 0)

  constructor(private readonly world: StoryBreakables, options: StoryBreakPropsOptions = {}) {
    const { plan, town } = world
    const ground = options.ground ?? (() => 0)
    this.motion = options.motion !== false
    this.root.name = 'Saga · breakables · ' + plan.mission
    this.ownsTextures = !options.textures
    this.textures = options.textures ?? tapeTextures()
    plan.sites.forEach((s, i) => {
      const g = new T.Group()
      g.name = 'Saga · site · ' + s.id
      // Tilt the site to the ground under its footprint, so units and the
      // rubble floor (the group's y = 0) follow a grade instead of floating.
      const e = storySiteExtent(s)
      const across = toWorld(s, e.hx, 0), back = toWorld(s, -e.hx, 0), front = toWorld(s, 0, e.hz), rear = toWorld(s, 0, -e.hz)
      const slopeX = (ground(across.x, across.z) - ground(back.x, back.z)) / (2 * e.hx)
      const slopeZ = (ground(front.x, front.z) - ground(rear.x, rear.z)) / (2 * e.hz)
      g.position.set(s.x, ground(s.x, s.z), s.z)
      g.rotation.set(-Math.atan(slopeZ), s.yaw, Math.atan(slopeX), 'YXZ')
      g.updateMatrix()
      g.userData = { propClass: 'breakable', kind: 'site', sites: [s.id] }
      this.sites.push(g)
      this.root.add(g)
      // Sites are met one at a time, so each gets a full burst's pieces up to
      // the arena's pool; what stays settled is shared by every site.
      const units = town.members[i].length * piecesPerUnit
      const pool = Math.max(1, Math.min(units, storyDebrisPool))
      const cap = Math.max(1, Math.min(units, Math.floor(storyDebrisSettled / plan.sites.length)))
      // Only this site's base: a snow drift throws snow, never the first base's wood.
      const debris = new ArcDebris(this.textures, pool, cap, undefined, [debrisBase(s.kind)])
      debris.root.name = 'Saga · debris · ' + s.id
      debris.root.visible = false
      g.add(debris.root)
      this.debris.push(debris)
    })
    const counts = new Map<BreakableKind, number>()
    for (const u of town.units) {
      const kind = town.sites[u.site].kind
      this.slot.push({ kind, index: counts.get(kind) ?? 0 })
      counts.set(kind, (counts.get(kind) ?? 0) + 1)
    }
    const cube = new T.BoxGeometry(1, 1, 1).translate(0, .5, 0)
    for (const kind of breakableKinds) {
      const count = counts.get(kind) ?? 0
      if (!count) continue
      const material = signalMaterial(new T.MeshStandardMaterial({
        map: tapeFace(this.textures, debrisBase(kind)),
        emissiveMap: this.textures.floor, emissive: new T.Color(tapeFloor, tapeFloor, tapeFloor), roughness: .82,
      }))
      const geometry = cube.clone()
      const signal = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3)
      signal.setUsage(T.DynamicDrawUsage)
      geometry.setAttribute('signal', signal)
      const mesh = new T.InstancedMesh(geometry, material, count)
      mesh.name = 'Saga · ' + kind
      mesh.castShadow = mesh.receiveShadow = true
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.userData = { propClass: 'breakable', kind, sites: plan.sites.filter(s => s.kind === kind).map(s => s.id) }
      this.kinds.set(kind, { mesh, signal })
      this.root.add(mesh)
    }
    cube.dispose()
    for (let i = 0; i < town.units.length; i++) this.place(i)
  }

  /** What each mesh draws, for the corridor lint (X3). */
  declarations(): PropDeclaration[] {
    return [...this.kinds].map(([kind, { mesh }]) => {
      const tone = baseTone[debrisBase(kind)]
      return { id: mesh.name, class: 'breakable' as const, tape: true, glyph: true, colours: [tapeYellow, tapeInk, tone.face, tone.line] }
    })
  }

  /**
   * Reads new breaks and hits. audible is false in a prime frame, a replay
   * or while paused: then nothing is emitted, though the picture still
   * follows the simulation. Returns the hits read.
   */
  update(dt: number, audible = true): readonly StoryHit[] {
    if (this.disposed) return noHits
    const { town } = this.world
    // A quiet frame allocates nothing.
    if (town.events.head !== this.townCursor) {
      for (const e of town.events.since(this.townCursor)) this.take(e)
      this.townCursor = town.events.head
    }
    let hits = noHits
    if (this.world.head !== this.hitCursor) {
      hits = this.world.hits(this.hitCursor)
      this.hitCursor = this.world.head
    }
    if (audible) for (const hit of hits) this.emit(hit)
    for (const [i, left] of this.wobble) {
      const next = Math.max(0, left - dt)
      const { kind, index } = this.slot[i]
      const { signal } = this.kinds.get(kind)!
      signal.setZ(index, next > 0 ? Math.sin(next * 40) * .07 * next / wobbleSeconds : 0)
      signal.needsUpdate = true
      if (next > 0) this.wobble.set(i, next)
      else this.wobble.delete(i)
    }
    for (const d of this.debris) {
      d.update(dt)
      // A site with no pieces left draws nothing at all.
      d.root.visible = d.active + d.settled > 0
    }
    return hits
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    for (const d of this.debris) d.dispose()
    const done = new Set<object>()
    this.root.traverse(o => {
      if (!(o instanceof T.Mesh)) return
      for (const r of [o.geometry, o.material]) if (!done.has(r)) { done.add(r); r.dispose() }
      if (o instanceof T.InstancedMesh) o.dispose()
    })
    if (this.ownsTextures) for (const t of Object.values(this.textures)) t.dispose()
    this.wobble.clear()
    this.root.removeFromParent()
  }

  private emit(hit: StoryHit) {
    if (hit.kind === 'wobble') return
    const site = this.sites[hit.site]
    const burst = hit.kind === 'burst'
    // Loud but musical: a bump is a crash scaled by the speed it cost, a burst is a boom.
    impacts.emit({
      kind: burst ? 'boom' : 'crash', cause: 'break',
      intensity: burst ? 1 : Math.min(.9, .5 + (hit.speed - hit.kept) / 10),
      x: hit.x, y: site.position.y + .8, z: hit.z,
      shake: this.motion ? (burst ? .7 : .35) : 0,
    })
    this.emitted++
  }

  private take(e: TownEvent) {
    if (e.kind === 'break') {
      this.wobble.delete(e.unit)
      this.place(e.unit)
      const u = this.world.localUnit(e.unit)
      // Plan space is the site's local frame, so the debris needs no turn.
      this.debris[u.site].burst(e, u, debrisBase(this.world.town.sites[u.site].kind))
    } else if (e.kind === 'wobble') {
      if (!this.motion || this.wobble.has(e.unit)) return
      this.wobble.set(e.unit, wobbleSeconds)
    }
  }

  private place(i: number) {
    const { kind, index } = this.slot[i]
    const { mesh, signal } = this.kinds.get(kind)!
    if (this.world.town.standing(i)) {
      const u = this.world.localUnit(i)
      this.local.makeScale(u.w, u.h, u.d).setPosition(u.x, u.y, u.z)
      this.matrix.multiplyMatrices(this.sites[u.site].matrix, this.local)
      mesh.setMatrixAt(index, this.matrix)
    } else {
      mesh.setMatrixAt(index, this.hidden)
      signal.setZ(index, 0)
      signal.needsUpdate = true
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}
