// Static model builder. All local coordinates are metres, with the front gable on +Z.
import { aheadSteps } from './ahead'
import { fastNormals } from './fast-normals'
import * as T from 'three'
import { makeBales } from './farm-bales'
import { FieldBales } from './field-bales'
import type { Roll } from './hay-store'
import { makeSheep, sheepPosts } from './farm-sheep'
import { packOf } from './creatures/pack'
import { fencePost, fenceTimber, timberSteps } from './farm-fence'
import type { Glow } from './lamp-field'
import type { SkyLight } from './sky'
import { drain, type Steps } from './steps'
import { lampGlow, plotOf, plotSteps } from './farm-footing'
import { panesFollow, yardFollows, type HandHouse } from './home-by-hand'
import { homeByHand } from './lit-homes'
import { activeGraphics } from './graphics'

type Shape = 'post' | 'box' | 'drum' | 'spruce' | 'gable' | 'hip' | 'arch' | 'ring' | 'rock' | 'pane' | 'halo'
type Vertex = [number, number, number]
type Pose = { matrix: T.Matrix4, color: number }
/** Soft patches on the ground: corners, colours with alpha, triangles. */
type Paint = { positions: number[], colors: number[], indices: number[] }
const paint = (): Paint => ({ positions: [], colors: [], indices: [] })
const up = new T.Vector3(0, 1, 0)

// Stagger hanging boughs around the trunk. The shelterbelts are wind-pruned
// and irregular, with light catching the top of each fan.
function evergreen() {
  const vertices: number[] = []
  for (let i = 0; i < 62; ++i) {
    const t = i / 62, a = i * 2.4
    const y = .32 + .68 * t, r = (.54 + .14 * Math.sin(2.3 * i)) * (1 - t) ** .63
    function branch(angle: number, radius: number, drop: number): Vertex {
      return [Math.cos(angle) * radius * r + .095 * t, y - r * drop, Math.sin(angle) * radius * r]
    }
    const tip = branch(a, 1, .33)
    const left = branch(a - .72, .61, .36), right = branch(a + .72, .69, .37)
    const peak = branch(a, 0, -.04), bottom = branch(a, 0, .51)
    vertices.push(...peak, ...tip, ...left, ...peak, ...right, ...tip, ...bottom, ...left, ...tip, ...bottom, ...tip, ...right)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  fastNormals(geometry)
  return geometry
}

function form(shape: Shape): T.BufferGeometry {
  switch (shape) {
    case 'post': return fencePost()
    case 'box':
    case 'pane': return new T.BoxGeometry()
    case 'drum': return new T.CylinderGeometry(.5, .5, 1, 12)
    case 'spruce': return evergreen()
    case 'ring': return new T.TorusGeometry(.5, .08, 6, 24)
    case 'rock': return new T.DodecahedronGeometry(.5)
    case 'halo': return new T.PlaneGeometry()
    case 'hip': {
      const geometry = new T.BoxGeometry()
      const p = geometry.getAttribute('position')
      for (let i = 0; i < p.count; ++i) {
        if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * .01, .5, p.getZ(i) * .43)
      }
      fastNormals(geometry)
      return geometry
    }
    case 'arch':
    case 'gable': {
      const outline = new T.Shape()
      outline.moveTo(-.5, 0)
      outline.lineTo(.5, 0)
      if (shape !== 'gable') {
        outline.lineTo(.5, .75)
        outline.absellipse(0, .75, .5, .25, 0, Math.PI, false, 0)
      } else outline.lineTo(0, 1)
      outline.closePath()
      return new T.ExtrudeGeometry(outline, {depth: 1, bevelEnabled: false, curveSegments: 6}).translate(0, 0, -.5)
    }
  }
}

// Additive porch-light spill on the wall. No lights or shadow maps per building.
function spill(opacity: number) {
  const n = 32, rgba = new Uint8Array(n * n * 4).fill(255)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x - 15.5, y - 15.5) / 16
    rgba[(y * n + x) * 4 + 3] = Math.round(190 * Math.max(0, 1 - r) ** 3)
  }
  const map = new T.DataTexture(rgba, n, n)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return new T.MeshBasicMaterial({
    map, opacity, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    toneMapped: false,
  })
}

export class FarmKit {
  private instances = new Map<Shape, Pose[]>()
  readonly bales: Roll[] = []
  readonly flock: {p:Frame, black:boolean}[] = []
  private details: T.Object3D[] = []
  private patches = paint()
  /** Plots worked out beforehand (farm-footing.ts), with the patches they stand for until all of their houses are here. */
  private readonly plots = new Map<number, { needs: number, parts: number, frame?: Frame, patches: Paint }>()
  private readonly fits = new Map<string, T.IUniform<number>>()
  readonly world = new Frame(this, new T.Vector3(), 0)
  private readonly glow: number
  private readonly lamps: Glow[] = []
  constructor(readonly height: (x: number, z: number) => number, readonly light: SkyLight,
              readonly time = new T.Uniform(0), readonly winter = false,
              /** The yards of one scenery share it (lit-homes.ts): a new one for every scenery, or the old farms would never leave. */
              readonly valley: object = time) {
    this.glow = lampGlow(light)
  }

  private readonly endings: (() => void | Steps<void>)[] = []
  /** Work that waits until everything has been placed. */
  last(work: () => void | Steps<void>) { this.endings.push(work) }

  // Keep detailed models inside the same culling sector as their farm.
  add(object: T.Object3D) {
    this.details.push(object)
    this.building?.details.push(object)
  }

  private readonly houses: HandHouse[] = []
  private building?: HandHouse
  /** A dwelling built by hand: its windows follow the sign of the place. */
  house(id: string, { origin, yaw }: Frame, build: () => void) {
    // Elsewhere the houses are models, and those see to it themselves.
    if (activeGraphics().model !== 'low') return build()
    homeByHand(this.valley, id, origin)
    this.houses.push(this.building = { id, x: origin.x, z: origin.z, yaw, panes: [], halos: [], details: [] })
    build()
    this.building = undefined
  }

  draw(shape: Shape, color: number, matrix: T.Matrix4) {
    // In daylight the glazing catches sky light with the rest of the facade.
    if (!this.glow) {
      if (shape === 'halo') return
      if (shape === 'pane') {
        shape = 'box'
        color = 0x364e60
      }
    }
    let poses = this.instances.get(shape)
    if (!poses) this.instances.set(shape, poses = [])
    const pose = {color, matrix}
    poses.push(pose)
    if (shape === 'pane') this.building?.panes.push(pose)
    if (shape === 'halo') this.building?.halos.push(pose)
  }

  /** What a building does to the ground it stands on. A plot that was fitted to it takes the place of its patches; the lamps stay lamps. */
  foot(frame: Frame, id: string, marks: () => void) {
    const plot = plotOf(id)
    if (!plot) return marks()
    let found = this.plots.get(plot.layer)
    if (!found) this.plots.set(plot.layer, found = { needs: plot.parts, parts: 0, patches: paint() })
    const own = this.patches
    this.patches = found.patches
    marks()
    this.patches = own
    found.parts++
    if (plot.middle) found.frame = frame.at(plot.middle[0], 0, plot.middle[1])
  }

  /** 1 once the farm is finished and a plot lies under this building: whoever draws the yard then leaves its shade out. */
  fitted(id: string) {
    let fit = this.fits.get(id)
    if (!fit) this.fits.set(id, fit = { value: 0 })
    return fit
  }

  // A feathered contact patch that follows the sampled terrain on sloping yards.
  shade(frame: Frame, width: number, depth: number, opacity: number, shape: 'footing' | 'oval' | 'lamp' = 'footing') {
    const lit = shape === 'lamp', oval = shape === 'oval'
    if (lit) {
      if (!this.glow) return
      // The paint lies on the yard. The lamp itself reaches whoever drives by (lamp-places.ts).
      const { x, y, z } = frame.point(0, 2.3, 0)
      this.lamps.push({ x, y, z, reach: 3 + .62 * Math.max(width, depth), colour: 0xffb45c, power: 6.5 * opacity })
    }
    const nx = 2 * Math.max(2, Math.ceil(width / 4))
    const nz = 2 * Math.max(2, Math.ceil(depth / 4))
    const { positions, colors, indices } = this.patches, first = positions.length / 3
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx - .5, v = j / nz - .5
      // Bend the same grid into a disk for a round roll, including the
      // outside edge. A rectangular footprint is very obvious on snow.
      const a = oval ? u * Math.sqrt(1 - 2 * v * v) : u
      const b = oval ? v * Math.sqrt(1 - 2 * u * u) : v
      const { x, z } = frame.point(a * width, 0, b * depth)
      positions.push(x, this.height(x, z) + .025, z)
      if (lit) {
        const alpha = Math.max(0, 1 - 4 * (u * u + v * v)) ** 2
        colors.push(.84, .37, .085, opacity * alpha * this.glow)
      } else {
        const alpha = oval ? 1 - 4 * (a * a + b * b)
          : Math.min(1, 3.8 * (1 - (Math.abs(u * 2) ** 4 + Math.abs(v * 2) ** 4) ** .25))
        colors.push(.012, .024, .041, opacity * Math.max(0, alpha))
      }
      if (!i || !j) continue
      const k = first + j * (nx + 1) + i
      indices.push(k - nx - 2, k - 1, k, k, k - nx - 1, k - nx - 2)
    }
  }

  // A soft return on the +Z face of a wall. Slope both edges together
  // under a gable. Keep the winding outward whether fading up or down.
  wallShade(frame: Frame, width: number, from: number, to: number, opacity: number, rise = 0) {
    const { positions, colors, indices } = this.patches, first = positions.length / 3
    for (const y of [Math.min(from, to), Math.max(from, to)]) {
      for (const side of [-1, 1]) {
        const point = frame.point(side * width / 2, y + side * rise / 2, .012)
        positions.push(point.x, point.y, point.z)
        colors.push(.012, .024, .041, y === from ? opacity : 0)
      }
    }
    indices.push(first, first + 1, first + 2, first + 2, first + 1, first + 3)
  }

  finish() {
    return drain(this.finishSteps())
  }

  *finishSteps(): Steps<T.Group> {
    for (const work of this.endings.splice(0)) { const more = work(); if (more) yield* more; yield }
    const root = new T.Group()
    root.name = 'Ingjaldssandur · farmsteads'
    root.userData.glows = this.lamps
    if (this.bales.length && !FieldBales.ready()) root.add(makeBales(this.bales, this.light))
    // With modelled sheep at hand the farm only says where they stand (creatures/wildlife.ts).
    if (this.flock.length) root.add(packOf('sheep') ? sheepPosts(this.flock) : makeSheep(this.flock, this.light, this.time))
    yield
    for (const detail of this.details) root.add(detail)
    const color = new T.Color()
    for (const [shape, poses] of this.instances) {
      if (shape === 'post') yield* aheadSteps('prints', timberSteps(), 'print of the timber')
      const material = shape === 'halo' ? spill(this.glow) : shape === 'pane'
        ? new T.MeshBasicMaterial({toneMapped: false})
        : shape === 'post' ? new T.MeshLambertMaterial({map: fenceTimber(), vertexColors: true})
        : new T.MeshLambertMaterial()
      const mesh = new T.InstancedMesh(form(shape), material, poses.length)
      mesh.name = 'Farms · ' + shape
      poses.forEach(({matrix, color: tint}, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color.setHex(tint))
      })
      if (shape === 'pane' || shape === 'halo') panesFollow(this.valley, mesh, poses, this.houses)
      root.add(mesh)
      yield
    }
    const { positions, colors, indices } = this.patches, whole: { layer: number, frame: Frame }[] = []
    for (const [layer, { needs, parts, frame, patches }] of this.plots) {
      if (frame && parts === needs) { whole.push({ layer, frame }); continue }
      const first = positions.length / 3
      for (const v of patches.positions) positions.push(v)
      for (const v of patches.colors) colors.push(v)
      for (const i of patches.indices) indices.push(first + i)
    }
    const plots = yield* plotSteps(whole, this.height, this.light)
    if (plots) root.add(plots)
    for (const [id, fit] of this.fits) fit.value = Number(whole.some(({ layer }) => layer === plotOf(id)?.layer))
    if (indices.length) {
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
      geometry.setIndex(indices)
      const shadows = new T.Mesh(geometry, new T.MeshBasicMaterial({
        vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      }))
      shadows.name = 'Farm contact shadows'
      shadows.renderOrder = -1
      root.add(shadows)
    }
    if (this.glow) yardFollows(this.valley, root, this.lamps, this.houses)
    return root
  }
}

export class Frame {
  private readonly c: number
  private readonly s: number
  constructor(readonly kit: FarmKit, readonly origin: T.Vector3, readonly yaw: number) {
    this.c = Math.cos(yaw)
    this.s = Math.sin(yaw)
  }

  point(x: number, y: number, z: number) {
    return new T.Vector3(this.origin.x + this.c * x + this.s * z, this.origin.y + y, this.origin.z - this.s * x + this.c * z)
  }

  at(x: number, y: number, z: number, yaw = 0) {
    return new Frame(this.kit, this.point(x, y, z), this.yaw + yaw)
  }

  ground(x: number, z: number, yaw = 0) {
    const frame = this.at(x, 0, z, yaw)
    frame.origin.y = this.kit.height(frame.origin.x, frame.origin.z)
    return frame
  }

  shape(type: Shape, color: number, x: number, y: number, z: number,
      w: number, h: number, d: number, rz = 0, rx = 0) {
    const quaternion = new T.Quaternion().setFromEuler(new T.Euler(rx, this.yaw, rz, 'YXZ'))
    this.kit.draw(type, color, new T.Matrix4().compose(this.point(x, y, z), quaternion, new T.Vector3(w, h, d)))
  }

  box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, rz = 0) {
    this.shape('box', color, x, y, z, w, h, d, rz)
  }

  beam(color: number, a: Vertex, b: Vertex, width: number, depth = width) {
    const start = this.point(...a), end = this.point(...b)
    const dir = end.clone().sub(start)
    const scale = new T.Vector3(width, dir.length(), depth)
    const rotation = new T.Quaternion().setFromUnitVectors(up, dir.normalize())
    this.kit.draw('box', color, new T.Matrix4().compose(start.lerp(end, .5), rotation, scale))
  }

  shade(width: number, depth: number, opacity = .59, shape: 'footing' | 'oval' = 'footing') {
    this.kit.shade(this, width, depth, opacity, shape)
  }

  pool(width: number, depth: number, opacity: number) {
    this.kit.shade(this, width, depth, opacity, 'lamp')
  }
}
