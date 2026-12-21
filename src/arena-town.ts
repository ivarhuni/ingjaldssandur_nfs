// Kassaborgin, the walled crate town on the festival deck: the tyre-wall
// octagon, the prop kit for the four districts and the castle, debris, and
// the two visible restock sources: the post-office conveyor and the
// circling plane. Original procedural art; it sits on the deck root and
// never touches the airstrip below. Presentation only: it reads town
// events and never writes simulation state.
import { fastNormals } from './fast-normals'
import * as T from 'three'
import type { Breakables, TownEvent } from './arena-breakables'
import { outlineSeconds } from './arena-breakables'
import { townDebris, type Debris, type DebrisBackend } from './arena-debris'
import { TownProps, kindBase, signalMaterial, tapeTextures, type TapeTextures } from './arena-props'
import { flashSeconds, type PropDeclaration } from './arena-signal'
import { loopLane, townPlan, wallNormal, type PadPlan, type SurfacePlan, type TownPlan } from './arena-town-plan'
import { loopPoint, surfaceHeight } from './arena-world'

const tau = Math.PI * 2
const tyreRed = 0xd7263d, tyreWhite = 0xf2f4f6, belt = 0x22313f, frame = 0x2f6fd6, steel = 0xc9d1d9
const planeRed = 0xe63946, planeWhite = 0xf4f4f4, planeBlue = 0x1d4e89, chute = [0xe63946, 0xf4f4f4] as const
const deliveryCard = 0xa8805a
// The castle mound and the big jump: a grass hill, steel ramps with white
// chevrons, cyan boost pads, steel hoop frames. Nothing near the tape.
const grass = 0x3f8f3a, kerb = 0xe8edf2, rampSteel = 0x7d8b9c, chevron = 0xf4f7fa, padCyan = 0x23d9ff, frameBlue = 0x1d4e89
// The loop, the turntable, the spring pads, the hay loft and the
// quarter-pipes: steel and red-white kerbs, bright blue, pink coils, barn
// red and black rubber. Still nothing near the tape.
// Per-frame scratch for the boost arrows.
const arrowTurn = new T.Quaternion(), arrowScale = new T.Vector3(), arrowAt = new T.Vector3(), up = new T.Vector3(0, 1, 0)
const loopSteel = 0x5b6b7d, loopRed = 0xe63946, discBlue = 0x1e7bff, springPink = 0xff4f9a, loftRed = 0x9e2b25, rubber = 0x30343c
/** The plane circles the town at this radius. */
export const planeCircle = 30

export type TownSetOptions = {
  motion?: boolean, pieces?: number, textures?: TapeTextures, plan?: TownPlan,
  /** Debris engine; Rapier whenever its physics has started (src/arena-debris.ts). */
  debris?: DebrisBackend,
}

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
  private readonly ownsTextures: boolean
  private cursor = 1
  private clock = 0
  private readonly matrix = new T.Matrix4()
  private readonly plan: TownPlan
  private readonly motion: boolean
  /** Per-vertex signal of each raised surface, for its white flash. */
  private readonly surfaceSignals = new Map<string, T.BufferAttribute[]>()
  private readonly surfaceFlash = new Map<string, number>()
  private readonly padArrows: T.InstancedMesh
  private readonly arrowCount = 4
  private readonly arrowPads: readonly PadPlan[]
  private readonly turntables: { group: T.Object3D, spin: number }[] = []

  constructor(private readonly town: Breakables, options: TownSetOptions = {}) {
    this.plan = options.plan ?? townPlan
    this.motion = options.motion ?? true
    this.root.name = 'Kassaborgin'
    this.ownsTextures = !options.textures
    this.textures = options.textures ?? tapeTextures()
    this.props = new TownProps(town, this.motion, this.plan, this.textures)
    this.debris = townDebris(this.textures, { pool: options.pieces ?? 192, plan: this.plan, backend: options.debris })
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

    // Kassakastalinn and Stökkpallurinn: the mound, the ramps, the pads.
    const jump = new T.Group()
    jump.name = 'Kassaborgin · castle and jump'
    for (const s of this.plan.surfaces) jump.add(this.surfaceMesh(s))
    jump.add(this.chevrons(this.plan.surfaces.filter(s => s.kind === 'ramp')))
    const pads = this.plan.pads.filter(p => !p.lift)
    const padTop = new T.Mesh(new T.BoxGeometry(1, .04, 1).translate(0, .02, 0), new T.MeshBasicMaterial({ color: padCyan, toneMapped: false }))
    const padMesh = new T.InstancedMesh(padTop.geometry, padTop.material, pads.length)
    padMesh.name = 'Kassaborgin · boost pads'
    padMesh.userData = { propClass: 'solid', kind: 'boostPad', plan: pads.map(p => p.id) }
    pads.forEach((p, i) => padMesh.setMatrixAt(i, this.matrix.makeRotationY(p.yaw).scale(new T.Vector3(p.hx * 2, 1, p.hz * 2)).setPosition(p.x, 0, p.z)))
    // Arrows on each pad point up its ramp and run forward while the town is live.
    this.arrowPads = pads
    this.padArrows = new T.InstancedMesh(arrowGeometry(), new T.MeshBasicMaterial({ color: chevron, toneMapped: false }), pads.length * this.arrowCount)
    this.padArrows.name = 'Kassaborgin · boost arrows'
    this.padArrows.userData = { propClass: 'solid', kind: 'boostArrow', plan: pads.map(p => p.id) }
    this.padArrows.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.padArrows.frustumCulled = false
    jump.add(padMesh, this.padArrows, this.hoopFrames())
    this.root.add(jump)
    const rides = new T.Group()
    rides.name = 'Kassaborgin · loop, turntable, springs, loft, pipes'
    rides.add(this.loopTrack(), this.springPads())
    this.root.add(rides)
    this.update(0)
  }

  private surfaceMesh(s: SurfacePlan): T.Object3D {
    let geometry: T.BufferGeometry
    const mesh = new T.Mesh()
    let holder: T.Object3D = mesh
    if (s.kind === 'mound' && s.shape.kind === 'circle') {
      // A grass hill with a white kerb round its level top.
      const top = s.top ?? s.shape.r, h = s.rise[1]
      geometry = new T.LatheGeometry([new T.Vector2(s.shape.r, 0), new T.Vector2(top + .2, h - .02), new T.Vector2(top, h), new T.Vector2(0, h)], 48)
      const colours: number[] = [], c = new T.Color(), position = geometry.getAttribute('position')
      for (let k = 0; k < position.count; k++) {
        const r = Math.hypot(position.getX(k), position.getZ(k))
        c.setHex(Math.abs(r - top) < .25 || Math.abs(r - top - .2) < .05 ? kerb : grass)
        colours.push(c.r, c.g, c.b)
      }
      geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
      mesh.material = signalMaterial(new T.MeshStandardMaterial({ vertexColors: true, roughness: .9 }))
      mesh.position.set(s.shape.x, 0, s.shape.z)
    } else if (s.kind === 'turntable' && s.shape.kind === 'circle') {
      // A bright blue disc with a white rim and white arrows the way it turns.
      const { r } = s.shape, h = s.rise[1]
      geometry = new T.CylinderGeometry(r, r, h, 64, 1).translate(0, h / 2, 0)
      const colours: number[] = [], c = new T.Color(), position = geometry.getAttribute('position')
      for (let k = 0; k < position.count; k++) {
        c.setHex(position.getY(k) < h / 2 ? chevron : discBlue)
        colours.push(c.r, c.g, c.b)
      }
      geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
      mesh.material = signalMaterial(new T.MeshStandardMaterial({ vertexColors: true, roughness: .5 }))
      const spinner = new T.Group()
      spinner.position.set(s.shape.x, 0, s.shape.z)
      const per = 10, arrows = new T.InstancedMesh(arrowGeometry(), new T.MeshBasicMaterial({ color: chevron, toneMapped: false }), per * 2)
      arrows.name = 'Kassaborgin · turntable arrows'
      arrows.userData = { propClass: 'solid', kind: 'turntableArrow', plan: [s.id] }
      const q = new T.Quaternion(), p = new T.Vector3(), scale = new T.Vector3()
      for (let k = 0; k < per * 2; k++) {
        // Two rings of arrows, pointing the way the disc carries a car.
        const ring = k < per ? r - 1.1 : r * .45, phi = (k % per + (k < per ? 0 : .5)) * tau / per
        q.setFromAxisAngle(new T.Vector3(0, 1, 0), -phi)
        p.set(ring * Math.cos(phi), h + .01, ring * Math.sin(phi))
        arrows.setMatrixAt(k, this.matrix.compose(p, q, scale.setScalar(k < per ? 1.3 : .9)))
      }
      spinner.add(mesh, arrows)
      this.turntables.push({ group: spinner, spin: s.spin ?? 0 })
      holder = spinner
    } else if (s.kind === 'pipe' && s.shape.kind === 'circle') {
      // Black rubber curving up into the corner, a red and white kerb along
      // its top: a grid round the corner, clipped to the town side of the wall.
      const { x: cx, z: cz, r } = s.shape, rings = 14, spokes = 48
      const positions: number[] = [], colours: number[] = [], index: number[] = [], c = new T.Color()
      const inside = (x: number, z: number) => wallNormalsInside(x, z, this.plan.apothem)
      const towards = Math.atan2(-cz, -cx)
      for (let i = 0; i <= rings; i++) for (let j = 0; j <= spokes; j++) {
        const d = r * i / rings, phi = towards + (j / spokes - .5) * Math.PI * 1.6
        let x = cx + d * Math.cos(phi), z = cz + d * Math.sin(phi)
        const pull = inside(x, z)
        x -= pull.x; z -= pull.z
        const h = surfaceHeight(s, x, z)
        positions.push(x - cx, Math.max(.01, h), z - cz)
        const top = h > s.rise[1] * .62
        c.setHex(top ? (j % 4 < 2 ? loopRed : chevron) : rubber)
        colours.push(c.r, c.g, c.b)
      }
      for (let i = 0; i < rings; i++) for (let j = 0; j < spokes; j++) {
        const a = i * (spokes + 1) + j, b = a + spokes + 1
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
      geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
      geometry.setIndex(index)
      fastNormals(geometry)
      mesh.material = signalMaterial(new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: T.DoubleSide }))
      mesh.position.set(cx, 0, cz)
    } else if (s.shape.kind === 'box') {
      // A steel wedge whose top runs from rise[0] at local -z to rise[1] at
      // +z; a level ledge is the barn-red hay loft.
      const { hx, hz } = s.shape
      geometry = new T.BoxGeometry(hx * 2, 1, hz * 2).translate(0, .5, 0)
      const position = geometry.getAttribute('position')
      for (let k = 0; k < position.count; k++) {
        if (position.getY(k) < .5) continue
        const t = (position.getZ(k) + hz) / (2 * hz)
        position.setY(k, Math.max(.02, s.rise[0] + (s.rise[1] - s.rise[0]) * t))
      }
      fastNormals(geometry)
      mesh.material = signalMaterial(s.kind === 'ledge'
        ? new T.MeshStandardMaterial({ color: loftRed, roughness: .8 })
        : new T.MeshStandardMaterial({ color: rampSteel, roughness: .45, metalness: .55 }))
      mesh.position.set(s.shape.x, 0, s.shape.z)
      mesh.rotation.y = s.shape.yaw
    } else throw new Error('no art for surface ' + s.id)
    const signal = new T.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3), 3)
    signal.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('signal', signal)
    this.surfaceSignals.set(s.id, [signal])
    mesh.geometry = geometry
    mesh.name = 'Kassaborgin · ' + s.id
    mesh.castShadow = mesh.receiveShadow = true
    mesh.userData = { propClass: 'solid', kind: s.kind, plan: [s.id], setPiece: s.setPiece }
    return holder
  }

  /**
   * Lykkjan: the running surface sampled from the same path the ride
   * follows, a red and white kerb on both edges, and a steel gantry arm
   * over the top on one leg at the wall side, so nothing stands between
   * the trackside camera and the loop.
   */
  private loopTrack() {
    const loop = this.plan.loop, samples = 160
    const sx = Math.cos(loop.yaw), sz = -Math.sin(loop.yaw), ux = Math.sin(loop.yaw), uz = Math.cos(loop.yaw)
    const across = [-loopLane - .25, -loopLane, loopLane, loopLane + .25]
    const positions: number[] = [], colours: number[] = [], index: number[] = [], c = new T.Color()
    for (let i = 0; i <= samples; i++) {
      const p = loopPoint(loop, i / samples * tau)
      for (const [k, side] of across.entries()) {
        positions.push(p.x + sx * side, p.y + .02, p.z + sz * side)
        c.setHex(k === 0 || k === 3 ? (Math.floor(i / 4) % 2 ? loopRed : chevron) : loopSteel)
        colours.push(c.r, c.g, c.b)
      }
    }
    for (let i = 0; i < samples; i++) for (let k = 0; k < 3; k++) {
      const a = i * 4 + k, b = a + 4
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
    const deck = new T.BufferGeometry()
    deck.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    deck.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
    deck.setIndex(index)
    fastNormals(deck)
    const signals: T.BufferAttribute[] = []
    const signalled = (geometry: T.BufferGeometry) => {
      const signal = new T.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3), 3)
      signal.setUsage(T.DynamicDrawUsage)
      geometry.setAttribute('signal', signal)
      signals.push(signal)
      return geometry
    }
    const group = new T.Group()
    group.name = 'Kassaborgin · loop'
    const track = new T.Mesh(signalled(deck), signalMaterial(new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .35, side: T.DoubleSide })))
    track.name = 'Kassaborgin · loop track'
    group.add(track)
    // The gantry: a leg beside the loop's crown on the wall side and an arm
    // out over the track to its town-side kerb.
    const crown = loop.length / 2, top = 2 * loop.r + .7
    const reach = loopLane + .35, foot = loop.shift - loopLane - .5
    const steelMaterial = signalMaterial(new T.MeshStandardMaterial({ color: steel, roughness: .35, metalness: .6 }))
    const leg = new T.Mesh(signalled(new T.BoxGeometry(.4, top, .4).translate(0, top / 2, 0)), steelMaterial)
    leg.position.set(loop.x + ux * crown + sx * foot, 0, loop.z + uz * crown + sz * foot)
    leg.rotation.y = loop.yaw
    group.add(leg)
    const span = reach - foot
    const beam = new T.Mesh(signalled(new T.BoxGeometry(span + .4, .4, .4)), signalMaterial(new T.MeshStandardMaterial({ color: frameBlue, roughness: .4, metalness: .3 })))
    const mid = (reach + foot) / 2
    beam.position.set(loop.x + ux * crown + sx * mid, top, loop.z + uz * crown + sz * mid)
    beam.rotation.y = loop.yaw
    group.add(beam)
    const frame = this.plan.solids.find(s => s.kind === 'loopFrame')
    group.traverse(o => {
      if (!(o instanceof T.Mesh)) return
      o.castShadow = true
      o.userData = { propClass: 'solid', kind: 'loop', solids: frame ? [frame.id] : [], plan: [loop.id] }
    })
    if (frame) this.surfaceSignals.set(frame.id, signals)
    return group
  }

  /** Gormapallar: a pink plate on three fat steel coils on each spring pad. */
  private springPads() {
    const springs = this.plan.pads.filter(p => p.lift)
    const group = new T.Group()
    group.name = 'Kassaborgin · spring pads'
    const plate = new T.BoxGeometry(1, .08, 1)
    const pink = new T.MeshStandardMaterial({ color: springPink, roughness: .5 })
    const coil = new T.TorusGeometry(.62, .09, 8, 24).rotateX(Math.PI / 2)
    const steelMaterial = new T.MeshStandardMaterial({ color: steel, roughness: .35, metalness: .6 })
    for (const p of springs) {
      const holder = new T.Group()
      holder.position.set(p.x, 0, p.z)
      holder.rotation.y = p.yaw
      const base = new T.Mesh(plate, pink)
      base.scale.set(p.hx * 2, 1, p.hz * 2)
      base.position.y = .04
      holder.add(base)
      for (let k = 0; k < 3; k++) {
        const ring = new T.Mesh(coil, steelMaterial)
        ring.position.y = .14 + k * .1
        holder.add(ring)
      }
      const lid = new T.Mesh(plate, pink)
      lid.scale.set(p.hx * 1.3, 1, p.hz * 1.3)
      lid.position.y = .44
      holder.add(lid)
      holder.traverse(o => { if (o instanceof T.Mesh) { o.castShadow = true; o.userData = { propClass: 'solid', kind: 'springPad', plan: [p.id] } } })
      group.add(holder)
    }
    return group
  }

  /** White chevrons up every ramp: the way the jump goes. */
  private chevrons(ramps: SurfacePlan[]) {
    const per = 4, bars = new T.InstancedMesh(new T.BoxGeometry(.22, .03, 1.1), new T.MeshStandardMaterial({ color: chevron, roughness: .6 }), ramps.length * per * 2)
    bars.name = 'Kassaborgin · ramp chevrons'
    bars.userData = { propClass: 'solid', kind: 'chevron', plan: ramps.map(s => s.id) }
    const holder = new T.Object3D(), bar = new T.Object3D()
    holder.add(bar)
    let i = 0
    for (const s of ramps) {
      if (s.shape.kind !== 'box') continue
      const { x, z, hz, yaw } = s.shape, k = (s.rise[1] - s.rise[0]) / (2 * hz)
      holder.position.set(x, 0, z)
      holder.rotation.set(0, yaw, 0)
      for (let c = 0; c < per; c++) {
        const lz = -hz + (c + .7) * 2 * hz / (per + .4)
        for (const side of [-1, 1]) {
          // Two bars meet at the centre line, pointing up the slope.
          bar.position.set(side * .38, s.rise[0] + k * (lz + hz) + .04, lz)
          bar.rotation.set(-Math.atan(k), -side * .62, 0)
          holder.updateMatrixWorld(true)
          bars.setMatrixAt(i++, bar.matrixWorld)
        }
      }
    }
    return bars
  }

  /** A steel frame round each paper hoop, standing on its ramp's flanks. */
  private hoopFrames() {
    const group = new T.Group()
    group.name = 'Kassaborgin · hoop frames'
    const steelMaterial = new T.MeshStandardMaterial({ color: steel, roughness: .35, metalness: .6 })
    const barMaterial = new T.MeshStandardMaterial({ color: frameBlue, roughness: .4, metalness: .3 })
    for (const [index, site] of this.plan.sites.entries()) {
      if (site.kind !== 'hoop') continue
      const units = this.town.members[index].map(i => this.town.units[i])
      const left = Math.min(...units.map(u => u.x - u.w / 2)), right = Math.max(...units.map(u => u.x + u.w / 2))
      const top = Math.max(...units.map(u => u.y + u.h))
      for (const x of [left - .14, right + .14]) {
        const post = new T.Mesh(new T.BoxGeometry(.16, top + .3, .16).translate(0, (top + .3) / 2, 0), steelMaterial)
        post.position.set(x, 0, site.z)
        group.add(post)
      }
      const bar = new T.Mesh(new T.BoxGeometry(right - left + .5, .22, .22), barMaterial)
      bar.position.set((left + right) / 2, top + .3, site.z)
      group.add(bar)
    }
    group.traverse(o => { if (o instanceof T.Mesh) { o.castShadow = true; o.userData = { propClass: 'solid', kind: 'hoopFrame', plan: this.plan.sites.filter(s => s.kind === 'hoop').map(s => s.id) } } })
    return group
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
      { id: 'Kassaborgin · castle-mound', class: 'solid', colours: [grass, kerb] },
      { id: 'Kassaborgin · ramps', class: 'solid', colours: [rampSteel, chevron] },
      { id: this.padArrows.name, class: 'solid', colours: [padCyan, chevron] },
      { id: 'Kassaborgin · hoop frames', class: 'solid', colours: [steel, frameBlue] },
      { id: 'Kassaborgin · loop', class: 'solid', colours: [loopSteel, loopRed, chevron, steel, frameBlue] },
      { id: 'Kassaborgin · turntable', class: 'solid', colours: [discBlue, chevron] },
      { id: 'Kassaborgin · spring pads', class: 'solid', colours: [springPink, steel] },
      { id: 'Kassaborgin · barn-loft', class: 'solid', colours: [loftRed] },
      { id: 'Kassaborgin · quarter-pipes', class: 'solid', colours: [rubber, loopRed, chevron] },
    ]
  }

  /** A car met a solid: flash it white. Tyre-wall flats flash too. */
  hit(solid: string) {
    const wall = /^wall-(\d)$/.exec(solid)
    if (wall) this.flashes.set(+wall[1], flashSeconds)
    else if (solid === this.plan.conveyor.id) this.conveyorFlash = flashSeconds
    else if (this.surfaceSignals.has(solid)) this.surfaceFlash.set(solid, flashSeconds)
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
    const surface = this.surfaceSignals.get(solid)
    if (surface) return surface[0].getX(0)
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
    if (this.surfaceFlash.size) for (const [id, left] of this.surfaceFlash) {
      const next = Math.max(0, left - dt)
      for (const s of this.surfaceSignals.get(id)!) {
        for (let k = 0; k < s.count; k++) s.setX(k, next / flashSeconds)
        s.needsUpdate = true
      }
      if (next > 0) this.surfaceFlash.set(id, next)
      else this.surfaceFlash.delete(id)
    }
    this.runArrows()
    // The disc turns at the simulation's rate; its art is symmetric, so the
    // phase never shows. Reduced motion holds it still.
    if (this.motion) for (let i = 0; i < this.turntables.length; i++) this.turntables[i].group.rotation.y -= this.turntables[i].spin * dt
    this.flyDeliveries(dt)
  }

  // Boost arrows run up each pad, a step every 0.3 s, so the way to the
  // jump reads at a glance; with reduced motion they hold still.
  private runArrows() {
    const pads = this.arrowPads, n = this.arrowCount
    const shift = this.motion ? (this.clock / .3) % 1 : .5
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i], ux = Math.sin(pad.yaw), uz = Math.cos(pad.yaw)
      arrowTurn.setFromAxisAngle(up, pad.yaw)
      arrowScale.setScalar(pad.hx * .9)
      for (let k = 0; k < n; k++) {
        const along = -pad.hz + (k + shift) * 2 * pad.hz / n
        arrowAt.set(pad.x + ux * along, .05, pad.z + uz * along)
        this.padArrows.setMatrixAt(i * n + k, this.matrix.compose(arrowAt, arrowTurn, arrowScale))
      }
    }
    this.padArrows.instanceMatrix.needsUpdate = true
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
    if (this.ownsTextures) for (const t of Object.values(this.textures)) t.dispose()
    this.root.removeFromParent()
  }

  private take(e: TownEvent) {
    if (e.kind === 'break') {
      const site = this.town.sites[e.site]
      this.debris.burst(e, this.town.units[e.unit], kindBase[site.kind])
    } else if (e.kind === 'outline') {
      const s = this.town.sites[e.site]
      const flight = this.flights.find(f => !f.live)
      if (!flight) return
      flight.live = true
      flight.site = e.site
      flight.age = 0
      flight.plane = e.source === 'plane'
      flight.to.set(s.x, s.base ?? 0, s.z)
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

/** How far x/z lies outside the octagon (zero inside), to pull a point back in. */
function wallNormalsInside(x: number, z: number, apothem: number) {
  let px = 0, pz = 0
  for (let n = 0; n < 8; n++) {
    const w = wallNormal(n), over = (x - px) * w.x + (z - pz) * w.z - apothem
    if (over > 0) { px += w.x * over; pz += w.z * over }
  }
  return { x: px, z: pz }
}

/** A flat chevron in the unit square, pointing along local +z. */
function arrowGeometry() {
  const shape = new T.Shape()
  shape.moveTo(-.5, -.25); shape.lineTo(0, .2); shape.lineTo(.5, -.25); shape.lineTo(.5, .05); shape.lineTo(0, .5); shape.lineTo(-.5, .05)
  shape.closePath()
  // Shape space is x/y; lay it face up on the deck with its +y along local +z.
  return new T.ShapeGeometry(shape).rotateX(-Math.PI / 2).rotateY(Math.PI)
}
