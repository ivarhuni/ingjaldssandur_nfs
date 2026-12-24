import * as T from 'three'
import { activeGraphics } from './graphics'
import { barnArt, onSheet } from './barn-art'
import { BarnFile, corners } from './barn-file'
import { BarnMirror } from './barn-mirror'
import { dustFragment, dustVertex, eveningFragment, floorFragment, floorVertex, glowFragment, glowVertex, roomFragment, roomVertex } from './barn-glsl'
import type { Stands } from './body-ground'
import { fetched } from './coachwork'
import { surround, Surroundings, type Room } from './surroundings'

// The workshop at Brekka: built, furnished and lit in art/blender/hlada, read
// from public/cars/hlada.car. One picture of it costs a dozen draws, whatever
// stands on its shelves. When the file cannot be had, workshop.ts builds the
// old room.

/** The room's turn in the world. The big door lies behind the car, a little to the left. */
export const barnTurn = Math.PI + .57
const plateRadius = 2.80
// The room lies a stop and a half below the car, so the eye goes where the light is.
const bulbLight = .84, clothLight = 2.1

// What stands in the big door. Both are the yard as the game itself draws it.
const evenings = {
  aurora: { sky: [.62, 1.35, 1.65], sun: [.26, .36, .56], beam: [.05, .30, .36], curtain: [1.25, 2.6, 1, .24] },
  sunset: { sky: [1.75, 1.15, .95], sun: [2.4, 1.05, .36], beam: [1.05, .50, .22], curtain: [.92, 2.1, 0, 0] },
} as const
export type Evening = keyof typeof evenings

type Uniforms = Record<string, T.IUniform>
interface Parts {
  file: BarnFile
  room: T.BufferGeometry[]
  glow: T.BufferGeometry
  colours: T.DataArrayTexture
  forms: T.DataArrayTexture
  floor: Record<'ground0' | 'ground1' | 'ground2' | 'floorColour' | 'floorForm' | Evening, T.Texture>
}

function pixels(image: ImageBitmap) {
  const canvas = typeof OffscreenCanvas === 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(image.width, image.height)
  canvas.width = image.width
  canvas.height = image.height
  const c = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  c.drawImage(image, 0, 0)
  image.close()
  return c.getImageData(0, 0, canvas.width, canvas.height).data
}
function layers(data: Uint8ClampedArray, side: number, name: string) {
  const map = new T.DataArrayTexture(new Uint8Array(data.buffer as ArrayBuffer), side, side, data.length / 4 / side / side)
  map.name = name
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}
function sheet(image: ImageBitmap, name: string, colour: boolean) {
  const map = new T.Texture(image)
  map.name = name
  map.flipY = false
  map.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

async function read(bytes: ArrayBuffer): Promise<Parts> {
  const file = new BarnFile(bytes), { head } = file
  const names = ['place', 'normal', 'uv', 'tint', 'light0', 'light1', 'light2', 'index', 'shine', 'shineAt', 'shineIndex'] as const
  const pictures = ['colour', 'form', 'ground0', 'ground1', 'ground2', 'floorColour', 'floorForm', 'aurora', 'sunset'] as const
  const [tables, images] = await Promise.all([Promise.all(names.map(name => file.table(name))), Promise.all(pictures.map(name => file.picture(name)))])
  const [place, lie, spread, dye, light0, light1, light2, index, shine, shineAt, shineIndex] = tables
  // The pictures on the walls find their place on the sheet of barn-art.ts.
  for (const { name, first, points } of head.art) for (let i = first; i < first + points; i++) {
    const [u, v] = onSheet(name, spread[2 * i] / 4095, spread[2 * i + 1] / 4095)
    spread[2 * i] = Math.round(u * 4095)
    spread[2 * i + 1] = Math.round(v * 4095)
  }
  const shared = { place: new T.BufferAttribute(place, 4, true), lie: new T.BufferAttribute(lie, 2, true), spread: new T.BufferAttribute(spread, 2, true),
    dye: new T.BufferAttribute(dye, 4, true), light0: new T.BufferAttribute(light0, 4, true), light1: new T.BufferAttribute(light1, 4, true), light2: new T.BufferAttribute(light2, 4, true) }
  const order = new T.BufferAttribute(corners(index as Uint32Array), 1)
  const { low, size } = head
  const part = (name: string, at: number, n: number) => {
    const g = new T.BufferGeometry()
    for (const [key, value] of Object.entries(shared)) g.setAttribute(key, value)
    g.setIndex(order)
    g.setDrawRange(at, n)
    g.name = name
    const box = new T.Box3(), p = new T.Vector3()
    for (let i = at; i < at + n; i += 7) {
      const k = 4 * order.array[i]
      box.expandByPoint(p.set(low[0] + place[k] / 65535 * size[0], low[1] + place[k + 1] / 65535 * size[1], low[2] + place[k + 2] / 65535 * size[2]))
    }
    g.boundingBox = box.expandByScalar(.2)
    g.boundingSphere = box.getBoundingSphere(new T.Sphere())
    return g
  }
  const room = head.spans.map(span => part(span.name, span.at, span.n))
  const last = head.art.at(-1)
  if (last) room.push(part('art', head.art[0].at, last.at + last.n - head.art[0].at))
  const glow = new T.BufferGeometry()
  const rows = shine as Float32Array, spots = new Float32Array(rows.length / 2), faces = new Float32Array(rows.length / 2)
  for (let i = 0; i < rows.length / 6; i++) {
    spots.set(rows.subarray(6 * i, 6 * i + 3), 3 * i)
    faces.set(rows.subarray(6 * i + 3, 6 * i + 6), 3 * i)
  }
  glow.setAttribute('position', new T.BufferAttribute(spots, 3))
  glow.setAttribute('normal', new T.BufferAttribute(faces, 3))
  glow.setAttribute('seat', new T.BufferAttribute(shineAt, 3))
  glow.setIndex(new T.BufferAttribute(shineIndex, 1))
  glow.computeBoundingSphere()
  const [colour, form, ...rest] = images
  const colours = layers(pixels(colour), head.pictures.colour.w, 'Workshop materials')
  colours.colorSpace = T.SRGBColorSpace
  const forms = layers(pixels(form), head.pictures.form.w, 'Workshop relief')
  const floor = Object.fromEntries(rest.map((image, i) => [pictures[i + 2], sheet(image, 'Workshop ' + pictures[i + 2], i > 2 && pictures[i + 2] !== 'floorForm')])) as Parts['floor']
  return { file, room, glow, colours, forms, floor }
}

// Whoever films a car hangs light where the lens does not look. These are seen
// by the paint alone: one long band of light on every wall.
function banks(hx: number, hz: number) {
  const group = new T.Group(), material = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })
  group.rotation.y = barnTurn
  // Its lower edge is hard: that is the line that runs along a shoulder.
  const bank = (long: number, high: number, colour: readonly number[], x: number, y: number, z: number, turn: number) => {
    const g = new T.PlaneGeometry(long, high, 32, 34), { position: p } = g.attributes, tints = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const up = p.getY(i) / high + .5, soft = T.MathUtils.smoothstep(1 - Math.abs(p.getX(i)) * 2 / long, 0, .06) * T.MathUtils.smoothstep(up, 0, .13) * (1 - up) ** 2.4
      tints.set(colour.map(c => c * soft), 3 * i)
    }
    g.setAttribute('color', new T.BufferAttribute(tints, 3))
    const mesh = new T.Mesh(g, material)
    mesh.position.set(x, y, z)
    mesh.rotation.y = turn
    group.add(mesh)
  }
  // All the way round, so that it stays unbroken while the table turns.
  bank(2 * hz - 1, 1.7, [10, 9.5, 8.7], hx - .5, 2.35, 0, Math.PI / 2)
  bank(2 * hz - 1, 1.7, [6.0, 6.3, 7.0], .5 - hx, 2.35, 0, Math.PI / 2)
  bank(2 * hx - 1, 1.7, [9.5, 9.0, 8.2], 0, 2.35, hz - .5, 0)
  bank(2 * hx - 1, 1.7, [3.4, 4.2, 5.6], 0, 2.35, .5 - hz, 0)
  return group
}

export class BarnRoom {
  readonly root = new T.Group()
  /** What stands on the turntable: the car, and the lamp that looks at it. */
  readonly table = new T.Group()
  /** The room as the paint of a car sees it (surroundings.ts). */
  readonly room: Room
  /** How brightly the evening, the bulbs and the cloths shine. 1 is the light it was built for. */
  readonly power = new T.Vector3(1, bulbLight, clothLight)
  private readonly unseen: T.Object3D[] = []
  private readonly shown = { value: 1 }
  private readonly glare = { value: 1 }
  private readonly mirror = new BarnMirror()
  private readonly shared: Uniforms
  private readonly floor: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private readonly dust: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private readonly spans = new Map<string, T.Mesh>()
  private readonly lights = new T.Group()
  private readonly footprint = new T.Vector4(.95, 2.2, .55, 0)
  private readonly spot = new T.Vector4(0, 0, 1, 0)
  private readonly axles = [new T.Vector4(), new T.Vector4()] as const
  private readonly sill = new T.Color(0)
  private readonly strip = new T.Color(0)
  /** The light has changed, so what paint mirrors has to be drawn again. */
  stale = false
  private readonly outside: Uniforms = { sky: { value: new T.Vector3() }, sun: { value: new T.Vector3() }, beam: { value: new T.Vector3() } }
  private readonly curtain = new T.Vector4()
  private readonly yard: T.IUniform<T.Texture | null> = { value: null }
  private readonly plate = new T.Vector2(plateRadius, 0)
  private readonly behind = new T.DirectionalLight(0xffffff, .12)
  private art?: T.Texture

  constructor(private readonly parts: Parts) {
    const { head } = parts.file, [hx, hz] = head.half
    this.root.name = 'Workshop at Brekka'
    this.root.rotation.y = barnTurn
    this.root.updateMatrixWorld()
    const home = new T.Matrix3().setFromMatrix4(this.root.matrixWorld.clone().invert())
    this.room = { box: new T.Vector4(hx, hz, 3.46, .57), eye: new T.Vector3(0, 1.05, 0), unseen: this.unseen, lamps: () => {
      // The paint and the floor get all the light of the cloths, the lens only what a film would.
      this.shown.value = 1
      this.glare.value = .5
      return banks(hx, hz)
    } }
    this.shared = { homeward: { value: home }, power: { value: this.power }, ...this.outside, clock: { value: 0 }, glare: this.glare, half_: { value: new T.Vector2(hx, hz) } }
    const make = (name: string, vertexShader: string, fragmentShader: string, uniforms: Uniforms, more: T.ShaderMaterialParameters = {}) =>
      new T.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms: { ...this.shared, ...uniforms }, ...more })
    const walls = make('Workshop', roomVertex, roomFragment, { ...surround, low: { value: new T.Vector3().fromArray(head.low) }, size: { value: new T.Vector3().fromArray(head.size) }, top: { value: new T.Vector3().fromArray(head.top) },
      colours: { value: parts.colours }, forms: { value: parts.forms }, art: { value: null }, lean: { value: head.lean }, waves: { value: head.waves } })
    for (const geometry of parts.room) {
      const mesh = new T.Mesh(geometry, walls)
      mesh.name = geometry.name
      this.spans.set(geometry.name, mesh)
      this.root.add(mesh)
    }
    const glow = new T.Mesh(parts.glow, make('Workshop lamps', glowVertex, glowFragment, { shown: this.shown }))
    glow.name = 'Lamps'
    this.root.add(glow)
    // The yard, fifteen metres behind the door. Its horizon hangs at the height of the lens.
    const yard = new T.PlaneGeometry(1, 1)
    const spots = yard.getAttribute('position'), seat = new Float32Array(12)
    const wide = 18, tall = 9, x0 = -1.1, horizon = 1.9
    for (let i = 0; i < 4; i++) {
      const x = spots.getX(i) * 74, y = spots.getY(i) * 46 + 9
      seat.set([(x - x0) / wide + .5, .5 - (y - horizon) / tall, 0], 3 * i)
      spots.setXYZ(i, x, y, -hz - 15)
    }
    yard.setAttribute('seat', new T.BufferAttribute(seat, 3))
    yard.computeBoundingSphere()
    for (const name of ['aurora', 'sunset'] as const) parts.floor[name].wrapS = T.MirroredRepeatWrapping
    const evening = new T.Mesh(yard, make('Evening at Brekka', glowVertex, eveningFragment, { evening: this.yard, curtain: { value: this.curtain } }))
    evening.name = 'The yard'
    this.root.add(evening)
    const { ground0, ground1, ground2, floorColour, floorForm } = parts.floor
    this.floor = new T.Mesh(new T.PlaneGeometry(2 * hx + .5, 2 * hz + .5).rotateX(-Math.PI / 2), make('Workshop floor', floorVertex, floorFragment, { ...surround, ...this.mirror.uniforms,
      colours: { value: parts.colours }, forms: { value: parts.forms }, ground0: { value: ground0 }, ground1: { value: ground1 }, ground2: { value: ground2 },
      floorColour: { value: floorColour }, floorForm: { value: floorForm }, floorTop: { value: new T.Vector3().fromArray(head.floorTop) }, car: { value: this.footprint }, stand: { value: this.spot }, front: { value: this.axles[0] }, rear: { value: this.axles[1] }, sill: { value: this.sill }, table: { value: this.plate } }))
    this.floor.name = 'Workshop floor'
    // Below everything, so that what stands on it hides it first.
    this.floor.renderOrder = 1
    this.root.add(this.floor)
    this.dust = this.motes(make('Dust in the light', dustVertex, dustFragment, { tall: { value: 1000 } }, { transparent: true, depthWrite: false, blending: T.AdditiveBlending }))
    this.root.add(this.dust)
    this.unseen.push(this.dust)
    this.lights.add(...this.carLights())
  }

  private motes(material: T.ShaderMaterial) {
    let seed = 624
    const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296
    const n = 520, at = new Float32Array(3 * n), mote = new Float32Array(4 * n)
    for (let i = 0; i < n; i++) {
      // Half of it drifts near the door, where the sun finds it.
      const door = i % 2
      at.set([(random() - .5) * (door ? 6.4 : 11), .25 + random() * 3, door ? -10.6 + random() * 9 : -6 + random() * 13], 3 * i)
      for (let k = 0; k < 4; k++) mote[4 * i + k] = random()
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(at, 3))
    g.setAttribute('mote', new T.BufferAttribute(mote, 4))
    const points = new T.Points(g, material)
    points.name = 'Dust'
    points.frustumCulled = false
    return points
  }

  /** Lights for what the room's own image cannot light: a soft key from the cloths, the door behind. */
  private carLights() {
    const key = new T.DirectionalLight(0xfff2e2, 1.35), door = this.behind, fill = new T.HemisphereLight(0xfff0de, 0x2a2521, .34)
    key.position.set(1.2, 9, 3.4)
    door.position.set(-3.2, 1.9, -10)
    for (const light of [key, door, fill]) light.userData.full = light.intensity
    return [key, key.target, door, door.target, fill]
  }

  enter(scene: T.Scene, evening: Evening) {
    const { sky, sun, beam, curtain } = evenings[evening], { outside } = this
    outside.sky.value.fromArray(sky)
    outside.sun.value.fromArray(sun)
    outside.beam.value.fromArray(beam)
    this.curtain.fromArray(curtain)
    this.yard.value = this.parts.floor[evening]
    this.behind.color.set(evening === 'aurora' ? 0x9cc0f2 : 0xffb072)
    const high = activeGraphics().shader === 'high'
    this.art ??= barnArt()
    this.shown.value = 1
    for (const mesh of this.spans.values()) (mesh.material as T.ShaderMaterial).uniforms.art.value = this.art
    this.dust.visible = activeGraphics().particles !== 'low'
    this.lights.rotation.y = barnTurn
    this.table.rotation.y = 0
    this.light(1, 1)
    this.stale = false
    scene.add(this.root, this.table, this.lights)
    scene.background = new T.Color(0x0a0706)
    scene.fog = null
    scene.environmentIntensity = high ? 1 : .42
  }

  /** A car drives onto the table. The floor draws its shade and what shines below its sills. */
  welcome(root: T.Object3D) {
    root.position.set(0, 0, 0)
    root.rotation.set(0, 0, 0)
    this.table.add(root)
    this.outline(root)
    this.shade(root, 0)
  }
  /** Which vehicle the floor darkens under. */
  outline(root: T.Object3D) {
    const shade = root.getObjectByName('Tyre shadows and sill light'), stands = shade?.userData.stands as Stands | undefined
    this.footprint.w = stands ? 1 : 0
    if (!shade || !stands) return
    shade.visible = false
    const { width, length, front, rear, sill } = stands
    this.footprint.x = width / 2
    this.footprint.y = length / 2
    this.axles[0].set(front.x, front.z, front.width, front.radius)
    this.axles[1].set(rear.x, rear.z, rear.width, rear.radius)
    this.sill.set(sill ?? 0)
    // As bright as a strip of diodes is beside bulbs, whatever its colour.
    if (sill !== undefined) this.sill.multiplyScalar(1.1 / Math.max(.2, this.sill.r, this.sill.g, this.sill.b))
    this.strip.copy(this.sill)
  }
  /** Where it stands by now, and how far off the floor. */
  shade(root: T.Object3D, lift: number) {
    if (root.parent === this.root) this.spot.set(root.position.x, root.position.z, Math.cos(root.rotation.y), Math.sin(root.rotation.y))
    else this.spot.set(0, 0, Math.cos(this.table.rotation.y - barnTurn), Math.sin(this.table.rotation.y - barnTurn))
    this.footprint.z = .55 * Math.exp(-lift * 2.5)
    this.footprint.w = this.footprint.w > 0 ? Math.max(.25, 1 - lift * 2.2) : 0
  }
  /** The strips below the sills, 1 at their own strength. */
  strips(share: number) { this.sill.copy(this.strip).multiplyScalar(share) }
  /** The bulbs and the cloths, 1 at the light the room was built for. */
  light(bulbs: number, cloths: number) {
    this.power.y = bulbLight * bulbs
    this.power.z = clothLight * cloths
    this.lights.children.forEach(o => { if (o instanceof T.Light) o.intensity = o.userData.full * (o === this.behind ? 1 : .12 + .88 * cloths) })
    this.stale = true
  }
  /** The table turns, and what stands on it. */
  turn(angle: number) {
    this.plate.y = barnTurn - angle
    this.table.rotation.y = angle
  }

  /** Before each picture. */
  prepare(renderer: T.WebGLRenderer, scene: T.Scene, view: T.PerspectiveCamera, dt: number) {
    this.shared.clock.value += dt
    this.dust.material.uniforms.tall.value = renderer.getDrawingBufferSize(size).y / Math.tan(view.fov * Math.PI / 360)
    // A lens that has backed out through a wall looks through it.
    view.updateMatrixWorld()
    const at = eye.setFromMatrixPosition(view.matrixWorld).applyMatrix3(this.shared.homeward.value as T.Matrix3), [hx, hz] = this.parts.file.head.half
    for (const [name, mesh] of this.spans) mesh.visible = !(name === 'back' && at.z > hz - .6 || name === 'left' && at.x < -hx + .5 || name === 'right' && at.x > hx - .5)
    this.shown.value = this.glare.value = 1
    if (Surroundings.live) this.mirror.draw(renderer, scene, view, [this.floor, this.dust])
    else this.mirror.close()
    this.shown.value = .26
  }

  leave() {
    this.root.removeFromParent()
    this.table.removeFromParent()
    this.lights.removeFromParent()
    this.mirror.close()
    const { room, glow, colours, forms, floor } = this.parts
    // The numbers stay, so that the next visit starts at once. The graphics memory goes to the race.
    for (const asset of [...room, glow, colours, forms, ...Object.values(floor), this.art, this.floor.geometry, this.dust.geometry]) asset?.dispose()
    this.art = undefined
    this.root.traverse(o => { if (o instanceof T.Mesh || o instanceof T.Points) (o.material as T.Material).dispose() })
  }
}
const size = new T.Vector2(), eye = new T.Vector3()

let barn: BarnRoom | undefined
/** The workshop, once its file is here. */
export const barnRoom = () => barn
/** Unpacks the file. Never throws: without it the garage is the old one. */
/** Reads the room. Never throws: without its file the garage keeps the old walls. */
export async function loadBarn(from: string) {
  if (barn || typeof DecompressionStream === 'undefined' || typeof createImageBitmap === 'undefined') return
  try { barn = new BarnRoom(await read(await fetched(from, 'hlada'))) }
  catch (reason) { console.warn('No workshop', reason) }
}
