import * as T from 'three'
import { eyeshine, spots } from './afar'
import { extras, hideMaterials, rowWidth } from './hide'
import { packOf, type Pack } from './pack'
import { send } from '../planting'
import type { Beast, Ground } from './rig'
import { footprint } from '../snow-press'

// All the animals of one kind in a scene. Each has a row in one table of bones;
// three meshes, near, middle and far, draw the rows that are theirs. The middle
// body throws the shadow of a near one, which saves the shadow map its locks.

/** What the table keeps of any body, on four legs or two wings. */
export interface Body {
  x: number; y: number; z: number; yaw: number; size: number; air: number; vx: number; vz: number; fresh: boolean
  /** The ground under it, and its slope. */
  height: number; planeX: number; planeZ: number
  blink: number; bounce: number; wet: number; snow: number
  /** How far up it is muddy: metres on an animal of one metre. */
  mud?: number
  coat: ArrayLike<number>
  /** A bird's wings: 1 spread, 0 folded. */
  wing?: number
}
/** Puts the pose of one body into the table, three rows of a matrix for each bone. */
export interface Skeleton<B extends Body> { readonly count: number; write(a: B, dt: number, ground: Ground, into: Float32Array, at: number): void }

export interface Reach { near: number; middle: number; far: number }
/** Metres to the lens at which a body changes, for an animal one metre tall. */
const reach: Reach = { near: 20, middle: 62, far: 650 }
const crowd = 10
// The sun's shadows end this far from the car.
const shade = 80

export class Herd<B extends Body = Beast> {
  readonly root = new T.Group()
  readonly beasts: B[] = []
  private readonly table: Float32Array
  private readonly texture: T.DataTexture
  private readonly width: number
  private readonly time = new T.Uniform(0)
  private readonly meshes: { mesh: T.Mesh<T.InstancedBufferGeometry, T.Material>; rows: T.InstancedBufferAttribute }[] = []
  private readonly lists: number[][] = [[], [], []]
  private readonly late: Float64Array
  private readonly far2: Float64Array
  private readonly wind = new T.Vector3(-.921, -.39, .38)
  readonly triangles: readonly number[]
  private readonly spots: T.InstancedMesh
  private readonly eyes?: T.Points

  constructor(readonly pack: Pack, readonly rig: Skeleton<B>, readonly room: number, name: string, private readonly scale = 1, private readonly reaches: Reach = reach, night = false) {
    const width = this.width = rowWidth(rig.count)
    this.hooves = pack === packOf('sheep')
    this.table = new Float32Array(width * room * 4)
    this.late = new Float64Array(room)
    this.far2 = new Float64Array(room)
    const texture = this.texture = new T.DataTexture(this.table, width, room, T.RGBAFormat, T.FloatType)
    texture.name = 'Creatures · ' + name
    const herd = new T.Uniform<T.Texture>(texture), { casting, plain, depth } = hideMaterials(rig.count, herd, this.time)
    this.root.add(this.spots = spots(room, name))
    if (night) this.root.add(this.eyes = eyeshine(pack, room, herd, name))
    const triangles: number[] = []
    for (let level = 0; level < 3; level++) {
      const { index, position, normal, joint, weight, mark, coat, low, size, triangles: count } = pack.copy(level), n = position.length / 3
      triangles.push(count)
      const g = new T.InstancedBufferGeometry(), at = new Float32Array(3 * n), out = new Float32Array(3 * n)
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) at[3 * i + k] = low[k] + position[3 * i + k] / 65535 * size[k]
        let x = normal[2 * i] / 32767, y = normal[2 * i + 1] / 32767
        const z = 1 - Math.abs(x) - Math.abs(y)
        if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]
        const long = Math.hypot(x, y, z)
        out[3 * i] = x / long; out[3 * i + 1] = y / long; out[3 * i + 2] = z / long
      }
      g.setAttribute('position', new T.BufferAttribute(at, 3))
      g.setAttribute('normal', new T.BufferAttribute(out, 3))
      g.setAttribute('joint', new T.BufferAttribute(joint, 4))
      g.setAttribute('weight', new T.BufferAttribute(weight, 4, true))
      g.setAttribute('mark', new T.BufferAttribute(mark, 4, true))
      g.setAttribute('coat', new T.BufferAttribute(coat, 4, true))
      g.setIndex(new T.BufferAttribute(index as Uint16Array, 1))
      const rows = new T.InstancedBufferAttribute(new Float32Array(room), 1).setUsage(T.DynamicDrawUsage)
      g.setAttribute('beast', rows)
      g.instanceCount = 1
      const mesh = new T.Mesh(g, level === 1 ? casting : plain)
      mesh.name = 'Creatures · ' + name + ' ' + ['near', 'middle', 'far'][level]
      mesh.frustumCulled = false
      mesh.matrixAutoUpdate = false
      mesh.receiveShadow = true
      mesh.castShadow = level === 1
      if (level === 1) mesh.customDepthMaterial = depth
      this.meshes.push({ mesh, rows })
      this.root.add(mesh)
    }
    this.triangles = triangles
    // The middle body goes into the shadow map for the near ones too: they come after its own in the list.
    const { mesh } = this.meshes[1]
    mesh.onBeforeShadow = () => { mesh.geometry.instanceCount = this.casting }
    mesh.onBeforeRender = mesh.onAfterShadow = () => { mesh.geometry.instanceCount = this.lists[1].length }
    casting.addEventListener('dispose', () => { texture.dispose(); depth.dispose() })
    this.root.name = 'Creatures · ' + name
    this.root.matrixAutoUpdate = false
  }
  private casting = 0
  private readonly hooves: boolean

  /** Metres a second and heading of the wind over the grass. */
  blow(x: number, z: number, strength: number) { this.wind.set(x, z, strength) }

  /** Moves every body on. eyes: where the lenses stand. Those that are far or seen by nobody move in fewer, longer steps. */
  update(dt: number, eyes: readonly T.Vector3[], ground: Ground, all = false) {
    const { beasts, lists, reaches, scale } = this
    this.time.value = (this.time.value + dt) % 3600
    for (const list of lists) list.length = 0
    let cast = 0, dark = 0, wrote = false
    for (let i = 0; i < beasts.length; i++) {
      const a = beasts[i], tall = scale * a.size
      let d = Infinity
      for (const eye of eyes) d = Math.min(d, (eye.x - a.x) ** 2 + (eye.y - a.y - a.air) ** 2 + (eye.z - a.z) ** 2)
      const metres = Math.sqrt(d) / tall
      this.far2[i] = d
      this.late[i] += dt
      const level = all ? 0 : metres < reaches.near ? 0 : metres < reaches.middle ? 1 : metres < reaches.far ? 2 : 3
      const every = level < 2 ? 0 : level === 2 ? (metres > 170 ? .09 : .045) : 1, { fresh } = a
      if (fresh || !every || this.late[i] >= every) {
        this.write(i, a, Math.max(0, this.late[i]), ground)
        // They all start with the same picture. From then on each of the far ones has its own turn, or a whole valley would move in one frame of three.
        this.late[i] = fresh ? -every * (i * .618 % 1) : 0
        wrote = true
        // Sheep tread a path through the snow.
        if (this.hooves && !a.air) footprint(a, a.x, a.height, a.z, a.yaw, 'hoof')
      }
      if (level < 3) lists[level].push(i)
      if (level < 3 && d > 55 * 55 && a.y - a.height < 4) {
        // Longer than wide, like the animal, and paler while the sun's own shadow is still there.
        const wide = this.pack.measure.long * a.size, s = Math.sin(a.yaw), c = Math.cos(a.yaw), k = Math.min(1, (Math.sqrt(d) - 55) / 25), e = this.spots.instanceMatrix.array
        const o = 16 * dark++, w = wide * .8 * k, l = wide * 1.35 * k
        e.fill(0, o, o + 16)
        e[o] = c * w; e[o + 2] = -s * w; e[o + 1] = a.planeX * c * w - a.planeZ * s * w
        e[o + 5] = 1
        e[o + 8] = s * l; e[o + 10] = c * l; e[o + 9] = a.planeX * s * l + a.planeZ * c * l
        e[o + 12] = a.x; e[o + 13] = a.height + .05; e[o + 14] = a.z; e[o + 15] = 1
      }
    }
    // A whole flock round the car: only the nearest few show every lock.
    if (!all && lists[0].length > crowd) {
      lists[0].sort((a, b) => this.far2[a] / beasts[a].size - this.far2[b] / beasts[b].size)
      lists[1].push(...lists[0].splice(crowd))
    }
    // Rows whose shadow falls inside the sun's window: the middle ones first, as they are drawn as well.
    const mid = this.meshes[1].rows.array as Float32Array
    for (const i of lists[1]) mid[cast++] = i
    for (const i of lists[0]) mid[cast++] = i
    for (const i of lists[2]) if (this.far2[i] < shade * shade) mid[cast++] = i
    this.casting = cast
    const seen = cast + dark + lists[0].length + lists[1].length + lists[2].length > 0
    if (!seen && !wrote && !this.root.visible) return
    this.root.visible = seen
    this.spots.count = dark
    this.spots.visible = dark > 0
    if (dark) send(this.spots.instanceMatrix, 0, 16 * dark)
    for (let level = 0; level < 3; level++) {
      const { mesh, rows } = this.meshes[level], list = lists[level]
      if (level !== 1) for (let k = 0; k < list.length; k++) rows.array[k] = list[k]
      const many = level === 1 ? cast : list.length
      if (many) send(rows, 0, many)
      mesh.geometry.instanceCount = list.length
      mesh.visible = level === 1 ? cast > 0 : list.length > 0
    }
    if (wrote) this.texture.needsUpdate = true
  }

  private write(i: number, a: B, dt: number, ground: Ground) {
    const at = i * this.width * 4
    this.rig.write(a, dt, ground, this.table, at)
    const o = at + this.rig.count * 12, { coat } = a, t = this.table
    for (let k = 0; k < 16; k++) t[o + k] = coat[k] ?? 0
    t[o + 16] = a.blink
    t[o + 17] = a.bounce
    t[o + 18] = Math.min(1, a.wet) + 2 * Math.round(8 * Math.min(1, a.mud ?? 0))
    t[o + 19] = a.wing ?? coat[16] ?? 0
    // A running animal makes its own wind, up to what its hair can take.
    const own = -.12 * Math.min(1, 18 / Math.max(1, Math.hypot(a.vx, a.vz)))
    t[o + 20] = this.wind.x + a.vx * own
    t[o + 21] = this.wind.y + a.vz * own
    t[o + 22] = this.wind.z
    t[o + 23] = a.snow
  }

  /** Where a bone of one of them is, for what hangs on it: turns a point of the model as it was drawn into the world. */
  bone(i: number, bone: number, into: T.Matrix4) {
    const t = this.table, o = i * this.width * 4 + bone * 12
    return into.set(t[o], t[o + 1], t[o + 2], t[o + 3], t[o + 4], t[o + 5], t[o + 6], t[o + 7], t[o + 8], t[o + 9], t[o + 10], t[o + 11], 0, 0, 0, 1)
  }

  /** How many are drawn near, middle and far. */
  get drawn() { return this.lists.map(l => l.length) }
  dispose() {
    for (const { mesh } of this.meshes) { mesh.geometry.dispose(); mesh.material.dispose() }
    this.spots.geometry.dispose()
    const spot = this.spots.material as T.MeshBasicMaterial
    spot.map?.dispose()
    spot.dispose()
    this.spots.dispose()
    this.eyes?.geometry.dispose()
    ;(this.eyes?.material as T.Material | undefined)?.dispose()
  }
}
export { extras }
