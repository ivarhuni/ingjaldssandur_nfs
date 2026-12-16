// Kassaborgin, the walled crate town on the festival deck: the tyre-wall
// octagon, the prop kit for the four districts and the castle, debris, and
// the two visible restock sources: the post-office conveyor and the
// circling plane. Original procedural art; it sits on the deck root and
// never touches the airstrip below. Presentation only: it reads town
// events and never writes simulation state.
import * as T from 'three'
import type { Breakables, TownEvent } from './arena-breakables'
import { outlineSeconds } from './arena-breakables'
import { ArcDebris, type Debris, type DebrisBase } from './arena-debris'
import { TownProps, signalMaterial, tapeTextures, type TapeTextures } from './arena-props'
import { flashSeconds, type PropDeclaration } from './arena-signal'
import { townPlan, wallNormal, type TownPlan } from './arena-town-plan'

const tau = Math.PI * 2
const tyreRed = 0xd7263d, tyreWhite = 0xf2f4f6, belt = 0x22313f, frame = 0x2f6fd6, steel = 0xc9d1d9
const planeRed = 0xe63946, planeWhite = 0xf4f4f4, planeBlue = 0x1d4e89, chute = [0xe63946, 0xf4f4f4] as const
const deliveryCard = 0xa8805a
/** The plane circles the town at this radius. */
export const planeCircle = 30

export type TownSetOptions = { motion?: boolean, pieces?: number, textures?: TapeTextures, plan?: TownPlan }

type Delivery = { live: boolean, site: number, from: T.Vector3, to: T.Vector3, age: number, plane: boolean }

export class TownSet {
  readonly root = new T.Group()
  readonly props: TownProps
  readonly debris: Debris
  readonly plane = new T.Group()
  private readonly tyres: T.InstancedMesh
  private readonly tyreSignal: T.InstancedBufferAttribute
  private readonly tyreWall: number[] = []
  private readonly flashes = new Map<number, number>()
  private readonly conveyorSignals: T.BufferAttribute[] = []
  private conveyorFlash = 0
  private readonly deliveries: T.InstancedMesh
  private readonly chutes: T.InstancedMesh
  private readonly flights: Delivery[]
  private readonly beltMap: T.CanvasTexture | T.Texture
  private readonly propeller: T.Object3D
  private readonly textures: TapeTextures
  private cursor = 1
  private clock = 0
  private readonly matrix = new T.Matrix4()
  private readonly plan: TownPlan
  private readonly motion: boolean

  constructor(private readonly town: Breakables, options: TownSetOptions = {}) {
    this.plan = options.plan ?? townPlan
    this.motion = options.motion ?? true
    this.root.name = 'Kassaborgin'
    this.textures = options.textures ?? tapeTextures()
    this.props = new TownProps(town, this.motion, this.plan, this.textures)
    this.debris = new ArcDebris(this.textures, options.pieces ?? 192)
    this.root.add(this.props.root, this.debris.root)
    // Debris is the broken units of every site.
    this.debris.root.traverse(o => { if (o instanceof T.Mesh) o.userData.sites = this.plan.sites.map(s => s.id) })

    // Tyre wall: two rows of red and white tyres along every flat.
    const { apothem, wallThickness } = this.plan
    const edge = 2 * apothem * Math.tan(Math.PI / 8), pitch = 1.2, perRow = Math.floor(edge / pitch)
    const tyre = new T.TorusGeometry(.5, .26, 8, 16)
    this.tyres = new T.InstancedMesh(tyre, signalMaterial(new T.MeshStandardMaterial({ roughness: .8 })), 8 * perRow * 2)
    this.tyres.name = 'Kassaborgin · tyre wall'
    this.tyres.castShadow = this.tyres.receiveShadow = true
    this.tyres.userData = { propClass: 'solid', kind: 'tyreWall', solids: this.plan.solids.filter(s => s.kind === 'tyreWall').map(s => s.id) }
    this.tyreSignal = new T.InstancedBufferAttribute(new Float32Array(this.tyres.count * 3), 3)
    this.tyres.geometry.setAttribute('signal', this.tyreSignal)
    const colour = new T.Color(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), one = new T.Vector3(1, 1, 1)
    let i = 0
    for (let n = 0; n < 8; n++) {
      const w = wallNormal(n), r = apothem + wallThickness / 2, ex = -w.z, ez = w.x
      for (let row = 0; row < 2; row++) for (let k = 0; k < perRow; k++) {
        const along = (k - (perRow - 1) / 2) * pitch
        this.matrix.compose(p.set(w.x * r + ex * along, .3 + row * .55, w.z * r + ez * along),
          q.setFromEuler(e.set(Math.PI / 2, 0, Math.atan2(ex, ez))), one)
        this.tyres.setMatrixAt(i, this.matrix)
        this.tyres.setColorAt(i, colour.setHex((k + row) % 2 ? tyreRed : tyreWhite))
        this.tyreWall.push(n)
        i++
      }
    }
    this.root.add(this.tyres)

    // Færibandið: a belt from a chute in the south-east wall, the visible
    // source of new parcels. Its stripes run while the town is live.
    const conveyor = this.plan.solids.find(s => s.id === this.plan.conveyor.id)
    const beltMap = this.beltMap = beltTexture()
    const parts = new T.Group()
    parts.name = 'Kassaborgin · conveyor'
    if (conveyor?.shape.kind === 'box') {
      const { x, z, hx, hz, yaw, height } = conveyor.shape
      // The chute stands just inside the wall; local +z points out through it.
      const wallEnd = this.plan.apothem - (x * Math.sin(yaw) + z * Math.cos(yaw)) - .7
      const body = new T.Mesh(new T.BoxGeometry(hx * 2, height - .12, hz * 2).translate(0, (height - .12) / 2, 0),
        signalMaterial(new T.MeshStandardMaterial({ color: frame, roughness: .4, metalness: .3 })))
      const top = new T.Mesh(new T.BoxGeometry(hx * 2 - .2, .12, hz * 2).translate(0, height - .06, 0),
        signalMaterial(new T.MeshStandardMaterial({ color: 0xffffff, map: beltMap, roughness: .9 })))
      const hood = new T.Mesh(new T.BoxGeometry(hx * 2 + .3, 2.2, 1.4).translate(0, 1.1 + height, wallEnd),
        signalMaterial(new T.MeshStandardMaterial({ color: frame, roughness: .4, metalness: .3 })))
      for (const m of [body, top, hood]) {
        // Per-vertex signal so a hit flashes the whole conveyor white.
        const signal = new T.BufferAttribute(new Float32Array(m.geometry.getAttribute('position').count * 3), 3)
        signal.setUsage(T.DynamicDrawUsage)
        m.geometry.setAttribute('signal', signal)
        this.conveyorSignals.push(signal)
        m.position.set(x, 0, z)
        m.rotation.y = yaw
        m.castShadow = m.receiveShadow = true
        m.userData = { propClass: 'solid', kind: 'conveyor', solids: [conveyor.id] }
        parts.add(m)
      }
      body.name = 'Kassaborgin · conveyor body'
      top.name = 'Kassaborgin · conveyor belt'
      hood.name = 'Kassaborgin · conveyor chute'
    }
    this.root.add(parts)

    // Flugvélin: an original cartoon propeller plane circling the town.
    this.plane.name = 'Kassaborgin · plane'
    const paint = (c: number) => new T.MeshStandardMaterial({ color: c, roughness: .35, metalness: .1 })
    const add = (g: T.BufferGeometry, c: number, x = 0, y = 0, z = 0) => {
      const m = new T.Mesh(g, paint(c))
      m.position.set(x, y, z)
      m.castShadow = true
      m.userData = { propClass: 'solid', kind: 'plane', plan: this.plan.plane.id }
      this.plane.add(m)
      return m
    }
    add(new T.CapsuleGeometry(.8, 4.2, 6, 14).rotateX(Math.PI / 2), planeRed)
    add(new T.BoxGeometry(9, .16, 1.5), planeWhite, 0, .25, -.3)
    add(new T.BoxGeometry(3.2, .12, .9), planeWhite, 0, .3, 2.6)
    add(new T.BoxGeometry(.12, 1.3, 1), planeBlue, 0, .9, 2.7)
    add(new T.SphereGeometry(.55, 12, 10, 0, tau, 0, Math.PI / 2).rotateX(-Math.PI / 2), planeBlue, 0, .55, -.6)
    this.propeller = add(new T.BoxGeometry(.18, 2.4, .06), steel, 0, 0, -2.95)
    add(new T.ConeGeometry(.3, .5, 12).rotateX(-Math.PI / 2), planeWhite, 0, 0, -2.95)
    this.root.add(this.plane)

    // Deliveries: plain card bundles, untaped while they travel, so every
    // yellow thing on screen is still something to smash. They land as
    // the outline ends and the site's taped units appear.
    const most = this.plan.sites.length
    this.flights = Array.from({ length: most }, () => ({ live: false, site: 0, from: new T.Vector3(), to: new T.Vector3(), age: 0, plane: false }))
    this.deliveries = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: deliveryCard, roughness: .9 }), most)
    this.deliveries.name = 'Kassaborgin · deliveries'
    this.deliveries.count = 0
    this.deliveries.frustumCulled = false
    this.deliveries.userData = { propClass: 'solid', kind: 'delivery', plan: [this.plan.conveyor.id, this.plan.plane.id] }
    this.chutes = new T.InstancedMesh(new T.SphereGeometry(1, 12, 6, 0, tau, 0, Math.PI / 2),
      new T.MeshStandardMaterial({ roughness: .7, side: T.DoubleSide }), most)
    this.chutes.name = 'Kassaborgin · parachutes'
    this.chutes.count = 0
    this.chutes.frustumCulled = false
    this.chutes.userData = { propClass: 'solid', kind: 'parachute', plan: [this.plan.plane.id] }
    for (let k = 0; k < most; k++) this.chutes.setColorAt(k, colour.setHex(chute[k % 2]))
    this.root.add(this.deliveries, this.chutes)
    this.update(0)
  }

  /** What each mesh draws, for the A5 lint. */
  declarations(): PropDeclaration[] {
    return [
      ...this.props.declarations(),
      { id: this.tyres.name, class: 'solid', colours: [tyreRed, tyreWhite] },
      { id: 'Kassaborgin · conveyor', class: 'solid', colours: [frame, belt, 0xe8edf2] },
      { id: this.plane.name, class: 'solid', colours: [planeRed, planeWhite, planeBlue, steel] },
      { id: this.deliveries.name, class: 'solid', colours: [deliveryCard] },
      { id: this.chutes.name, class: 'solid', colours: [...chute] },
      { id: 'Kassaborgin · debris', class: 'breakable', colours: [], tape: true, glyph: true },
    ]
  }

  /** A car met a solid: flash it white. Tyre-wall flats flash too. */
  hit(solid: string) {
    const wall = /^wall-(\d)$/.exec(solid)
    if (wall) this.flashes.set(+wall[1], flashSeconds)
    else if (solid === this.plan.conveyor.id) this.conveyorFlash = flashSeconds
    else this.props.hit(solid)
  }

  /** Current white flash of any plan solid, 0..1. */
  flashLevel(solid: string) {
    const wall = /^wall-(\d)$/.exec(solid)
    if (wall) {
      const k = this.tyreWall.indexOf(+wall[1])
      return k < 0 ? 0 : this.tyreSignal.getX(k)
    }
    if (solid === this.plan.conveyor.id) return this.conveyorSignals[0]?.getX(0) ?? 0
    return this.props.flashLevel(solid)
  }

  update(dt: number) {
    this.clock += dt
    for (const e of this.town.events.since(this.cursor)) this.take(e)
    this.cursor = this.town.events.head
    this.props.update(dt)
    this.debris.update(dt)
    // Plane: one lap of the circle per 2*pi*r/speed seconds, banked inwards.
    const { altitude, speed } = this.plan.plane
    const a = this.clock * speed / planeCircle
    this.plane.position.set(Math.sin(a) * planeCircle, altitude, -Math.cos(a) * planeCircle)
    this.plane.rotation.set(0, -a - Math.PI / 2, -.35, 'YXZ')
    this.propeller.rotation.z += dt * 40
    if (this.motion) this.beltMap.offset.y = (this.beltMap.offset.y - dt * .6) % 1
    for (const [n, left] of this.flashes) {
      const next = Math.max(0, left - dt)
      this.tyreWall.forEach((w, k) => { if (w === n) this.tyreSignal.setX(k, next / flashSeconds) })
      this.tyreSignal.needsUpdate = true
      if (next > 0) this.flashes.set(n, next)
      else this.flashes.delete(n)
    }
    if (this.conveyorFlash > 0 || this.conveyorSignals[0]?.getX(0)) {
      this.conveyorFlash = Math.max(0, this.conveyorFlash - dt)
      for (const s of this.conveyorSignals) {
        for (let k = 0; k < s.count; k++) s.setX(k, this.conveyorFlash / flashSeconds)
        s.needsUpdate = true
      }
    }
    this.flyDeliveries(dt)
  }

  dispose() {
    this.props.dispose()
    this.debris.dispose()
    const done = new Set<object>()
    this.root.traverse(o => {
      if (!(o instanceof T.Mesh)) return
      for (const r of [o.geometry, o.material]) if (!done.has(r)) { done.add(r); r.dispose() }
      if (o instanceof T.InstancedMesh) o.dispose()
    })
    this.beltMap.dispose()
    this.root.removeFromParent()
  }

  private take(e: TownEvent) {
    if (e.kind === 'break') {
      const site = this.town.sites[e.site]
      const base: DebrisBase = site.kind === 'milkCarton' || site.kind === 'parcel' ? 'cardboard' : 'wood'
      this.debris.burst(e, this.town.units[e.unit], base)
    } else if (e.kind === 'outline') {
      const s = this.town.sites[e.site]
      const flight = this.flights.find(f => !f.live)
      if (!flight) return
      flight.live = true
      flight.site = e.site
      flight.age = 0
      flight.plane = e.source === 'plane'
      flight.to.set(s.x, 0, s.z)
      if (flight.plane) flight.from.copy(this.plane.position)
      else {
        const c = this.plan.conveyor
        flight.from.set(c.from.x, 1.2, c.from.z)
      }
    } else if (e.kind === 'restock') {
      const s = this.town.sites[e.site]
      let hx = 0, hz = 0
      for (const i of this.town.members[e.site]) {
        const u = this.town.units[i]
        hx = Math.max(hx, Math.abs(u.x - s.x) + u.w / 2 + .3)
        hz = Math.max(hz, Math.abs(u.z - s.z) + u.d / 2 + .3)
      }
      this.debris.sweep(s.x, s.z, hx, hz)
      for (const f of this.flights) if (f.live && f.site === e.site) f.live = false
    }
  }

  private flyDeliveries(dt: number) {
    let n = 0, chutes = 0
    const c = this.plan.conveyor, q = new T.Quaternion(), s = new T.Vector3(), p = new T.Vector3()
    for (const f of this.flights) {
      if (!f.live) continue
      f.age += dt
      const k = Math.min(1, f.age / outlineSeconds)
      // G1 can hold a restock while a car sits on the site: the bundle then
      // waits off the ground (under its chute, or at the belt end) instead
      // of resting under the car.
      const waiting = f.age > outlineSeconds + .1
      if (waiting && f.plane) p.set(f.to.x, holdHeight, f.to.z)
      else if (waiting) p.set(c.to.x, 1.25, c.to.z)
      else if (f.plane) {
        // Drop from the plane under a parachute, drifting onto the outline.
        p.lerpVectors(f.from, f.to, 1 - (1 - k) ** 2)
        p.y = f.from.y * (1 - k) + .45
      } else if (k < .5) {
        // Ride the belt from the chute to its end.
        p.set(c.from.x + (c.to.x - c.from.x) * k * 2, 1.25, c.from.z + (c.to.z - c.from.z) * k * 2)
      } else {
        // Then hop in an arc to the outlined site.
        const j = (k - .5) * 2
        p.set(c.to.x + (f.to.x - c.to.x) * j, 1.25 * (1 - j) + .45 + 6 * j * (1 - j), c.to.z + (f.to.z - c.to.z) * j)
      }
      this.matrix.compose(p, q.identity(), s.set(.9, .9, .9))
      this.deliveries.setMatrixAt(n++, this.matrix)
      if (f.plane && (k < .97 || waiting)) {
        this.matrix.compose(s.set(p.x, p.y + 1.6, p.z), q.identity(), new T.Vector3(1.4, 1, 1.4))
        this.chutes.setMatrixAt(chutes++, this.matrix)
      }
    }
    this.deliveries.count = n
    this.chutes.count = chutes
    this.deliveries.instanceMatrix.needsUpdate = true
    this.chutes.instanceMatrix.needsUpdate = true
  }
}

/** Height a held plane delivery hovers at while its site is occupied. */
const holdHeight = 3.2

function beltTexture() {
  if (typeof document === 'undefined') return new T.Texture()
  const c = document.createElement('canvas')
  c.width = 32
  c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#22313f'
  g.fillRect(0, 0, 32, 64)
  g.fillStyle = '#e8edf2'
  for (let y = 0; y < 64; y += 16) g.fillRect(0, y, 32, 4)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(1, 4)
  return t
}
