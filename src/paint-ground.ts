import * as T from 'three'
import type { Steps } from './steps'
import type { Track } from './types'

// The valley as the paint of a car sees it. One side of the paint's picture is
// 256 points across, yet the ground came into it with every blade-fine square
// of its half metre grid and one draw for each of its regions. This is the same
// ground in one draw: its own corners, in squares of eight metres beside the
// road and of up to a hundred and twenty-eight where nobody can tell.

const finest = 8, widest = 128
/** More triangles than this are too many for one thing in the picture. */
const enough = 46000
/** Metres down a stream between two of its rows. */
const coarse = 8
// Nearer to the middle of a road than this the ground is laid below every
// corner of the squares round it, so that a wide square never comes up through
// the gravel. The road, its shoulders and its verges cover it there.
const beside = 15

/** What the paint gets in place of the ground and the river of a world. None of it hangs in a scene. */
const stands = new WeakMap<T.Object3D, { mesh: T.Mesh, of: T.Mesh }[]>()
const given: T.Mesh[] = []
export const paintsFor = (world: T.Object3D) => stands.has(world)
const nothing: readonly T.Object3D[] = []
/** What of it has something in its place. */
export const replaced = (world: T.Object3D): readonly T.Object3D[] => stands.get(world)?.map(({ of }) => of) ?? nothing
/** They look as what they stand for does now: the season changes a surface after it was made. The list is only good until the next call. */
export function groundForPaint(world: T.Object3D): readonly T.Mesh[] {
  given.length = 0
  for (const { mesh, of } of stands.get(world) ?? []) {
    if (!of.visible) continue
    mesh.material = of.material
    mesh.receiveShadow = of.receiveShadow
    given.push(mesh)
  }
  return given
}

function standFor(world: T.Object3D, of: T.Mesh, geometry: T.BufferGeometry, name: string) {
  const mesh = new T.Mesh(geometry, of.material)
  mesh.name = name
  mesh.frustumCulled = mesh.matrixAutoUpdate = false
  mesh.renderOrder = of.renderOrder
  of.geometry.addEventListener('dispose', () => geometry.dispose())
  const list = stands.get(world)
  if (list) list.push({ mesh, of })
  else stands.set(world, [{ mesh, of }])
}

export interface Ground {
  extent: { west: number, east: number, north: number, south: number }
  /** Where the road runs, a point at least every sixteen metres. */
  way: ArrayLike<number>
  height(x: number, z: number): number
  /** Which corner of the ground stands at this place of its grid. */
  corner(x: number, z: number): number
  /** Metres to the middle of the nearest road, Infinity where none is near. */
  nearbyRoad(x: number, z: number): number
}

/** How far a square may miss the ground: two points of the picture from the road, and no more than a step where a car can come. */
const slack = (away: number, height: number) => Math.min(Math.max(.5, away * .02), height < 60 ? 1.5 : 400)

/** loose: how much more than usual a square may miss the ground, for a course whose hills would ask for too many. */
export function* paintGroundSteps(land: Ground, attributes: Record<string, T.BufferAttribute>, loose = 1): Steps<T.BufferGeometry> {
  // The squares beside the road.
  const small = loose > 1 ? 2 * finest : finest
  const { extent: { west, east, north, south }, way } = land
  const wide = (east - west) / finest, sizes = new Uint8Array(wide * (south - north) / finest)
  const sizeAt = (x: number, z: number) => x < west || z < north || x >= east || z >= south ? 0 : sizes[Math.floor((x - west) / finest) + Math.floor((z - north) / finest) * wide]
  const squares = new Map<number, number[]>()
  const away = (x: number, z: number) => {
    let least = Infinity
    for (let k = 0; k < way.length; k += 2) least = Math.min(least, (way[k] - x) ** 2 + (way[k + 1] - z) ** 2)
    return Math.sqrt(least)
  }
  const fits = (x: number, z: number, size: number) => {
    const far = Math.max(0, away(x + size / 2, z + size / 2) - size * .71)
    if (size > small && (far < 24 || land.nearbyRoad(x + size / 2, z + size / 2) < 24)) return false
    // No lens of the paint sees that far.
    if (far > 2700) return true
    const step = size / 4, a = land.height(x, z), b = land.height(x, z + size), c = land.height(x + size, z), d = land.height(x + size, z + size), may = loose * slack(far, Math.min(a, b, c, d))
    for (let i = 0; i < 25; i++) {
      const u = i % 5 / 4, v = Math.floor(i / 5) / 4
      const flat = u + v <= 1 ? (1 - u - v) * a + b * v + c * u : (u + v - 1) * d + b * (1 - u) + c * (1 - v)
      if (Math.abs(land.height(x + u * 4 * step, z + v * 4 * step) - flat) > may) return false
    }
    return true
  }
  const lay = (x: number, z: number, size: number) => {
    if (x >= east || z >= south || x + size <= west || z + size <= north) return
    const inside = x >= west && z >= north && x + size <= east && z + size <= south
    if (size > finest && !(inside && fits(x, z, size))) {
      const half = size / 2
      for (const [u, v] of [[0, 0], [half, 0], [0, half], [half, half]]) lay(x + u, z + v, half)
      return
    }
    const list = squares.get(size)
    if (list) list.push(x, z)
    else squares.set(size, [x, z])
    for (let v = z; v < z + size; v += finest) {
      const row = (x - west) / finest + (v - north) / finest * wide
      sizes.fill(size, row, row + size / finest)
    }
  }
  for (let z = Math.floor(north / widest) * widest; z < south; z += widest) {
    for (let x = Math.floor(west / widest) * widest; x < east; x += widest) lay(x, z, widest)
    yield
  }
  // The wide ones first: a narrow one that meets the side of a wide one keeps to it.
  const corners = new Map<number, number>(), from: number[] = [], places: number[] = [], heights: number[] = [], index: number[] = []
  const at = (x: number, z: number) => (x + 65536) * 262144 + z + 131072
  const corner = (x: number, z: number, size: number) => {
    const key = at(x, z), known = corners.get(key)
    if (known !== undefined) return known
    let beyond = size
    for (const [u, v] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) beyond = Math.max(beyond, sizeAt(x + u, z + v))
    const s = x - Math.floor(x / beyond) * beyond, t = z - Math.floor(z / beyond) * beyond
    let y: number
    if (s || t) {
      const a = corners.get(at(x - s, z - t))!, b = corners.get(at(s ? x - s + beyond : x, t ? z - t + beyond : z))!, share = (s || t) / beyond
      y = heights[a] + (heights[b] - heights[a]) * share
    } else {
      y = land.height(x, z)
      if (land.nearbyRoad(x, z) < beside) {
        for (let v = -small; v <= small; v += 2) for (let u = -small; u <= small; u += 2) y = Math.min(y, land.height(x + u, z + v))
        y -= .06
      }
    }
    corners.set(key, heights.length)
    from.push(land.corner(x, z))
    places.push(x, y, z)
    return heights.push(y) - 1
  }
  for (let size = widest; size >= finest; size /= 2) {
    const list = squares.get(size) ?? []
    for (let k = 0; k < list.length; k += 2) {
      if (k % 2048 === 2046) yield
      const x = list[k], z = list[k + 1]
      const a = corner(x, z, size), b = corner(x, z + size, size), c = corner(x + size, z, size), d = corner(x + size, z + size, size)
      index.push(a, b, c, b, d, c)
    }
    yield
  }
  const geometry = new T.BufferGeometry()
  for (const [name, { array, itemSize: n, normalized }] of Object.entries(attributes)) {
    const own = new (array.constructor as Float32ArrayConstructor)(from.length * n)
    for (let i = 0; i < from.length; i++) for (let k = 0; k < n; k++) own[i * n + k] = name === 'position' ? places[i * n + k] : array[from[i] * n + k]
    geometry.setAttribute(name, new T.BufferAttribute(own, n, normalized))
    yield
  }
  geometry.setIndex(new T.BufferAttribute(from.length > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1))
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), Infinity)
  return geometry
}

/** Makes it for this world, from the first region of its ground. It goes when that region goes. */
export function* standInSteps(world: T.Object3D, land: Omit<Ground, 'way'> & { track: Pick<Track, 'at' | 'length'> }, region: T.Mesh): Steps<void> {
  const way: number[] = [], pieces = Math.ceil((land.track.length + 300) / 16)
  // An open road goes on past its two ends.
  for (let k = 0; k <= pieces; k++) {
    const { x, z } = land.track.at(k * 16 - 100).position
    way.push(x, z)
  }
  const make = (loose: number) => paintGroundSteps({ ...land, way }, region.geometry.attributes as Record<string, T.BufferAttribute>, loose)
  let geometry = yield* make(1)
  for (const loose of [1.5, 2.2]) if (geometry.index!.count > 3 * enough) geometry = yield* make(loose)
  standFor(world, region, geometry, 'Valley ground · for the paint')
}

/** The river and its brooks with the corners they have, in squares of about eight metres and three across. */
export function wideWater(index: ArrayLike<number>, lie: { getY(i: number): number }) {
  const wide: number[] = []
  // Rows of corners from bank to bank, one after the other down each stream, as streams.ts lays them.
  for (let k = 0; k < index.length;) {
    const lanes = index[k + 2] - index[k], quads = (lanes - 1) * 6, across = [0, 1, 2, 3].map(i => Math.round(i * (lanes - 1) / 3))
    let from = index[k], row = from
    for (;;) {
      const next = row + lanes, last = index[k + quads] !== next || index[k + quads + 2] !== next + lanes
      if (last || Math.abs(lie.getY(next) - lie.getY(from)) >= coarse) {
        for (let i = 0; i < 3; i++) {
          const a = from + across[i], b = from + across[i + 1], c = next + across[i], d = next + across[i + 1]
          wide.push(a, b, c, c, b, d)
        }
        from = next
      }
      row = next
      k += quads
      if (last) break
    }
  }
  return wide
}

/** The same corners in other triangles: only the index is new. */
export function sharing({ attributes }: T.BufferGeometry, index: number[]) {
  const geometry = new T.BufferGeometry()
  for (const name in attributes) geometry.setAttribute(name, attributes[name])
  geometry.setIndex(index)
  return geometry
}

/** The flat water of the river for the paint. */
export function standInWater(world: T.Object3D, river: T.Mesh) {
  const { attributes, index } = river.geometry
  if (!index || !attributes.lie) return
  const geometry = sharing(river.geometry, wideWater(index.array, attributes.lie))
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), Infinity)
  standFor(world, river, geometry, 'Áin · for the paint')
}

/** The road or the sea for the paint: some of the corners that lie across it, and of its rows only one in every so many.
 * columns: how many corners lie across it. across: which of them are kept. */
export function standInRows(world: T.Object3D, of: T.Mesh, columns: number, across: readonly number[], stride: number) {
  const rows = of.geometry.attributes.position.count / columns, index: number[] = []
  for (let row = 0; row < rows - 1; row += stride) {
    const next = Math.min(rows - 1, row + stride)
    for (let k = 0; k < across.length - 1; k++) {
      const a = row * columns + across[k], b = row * columns + across[k + 1], c = next * columns + across[k], d = next * columns + across[k + 1]
      index.push(a, b, c, c, b, d)
    }
  }
  const geometry = sharing(of.geometry, index)
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), Infinity)
  standFor(world, of, geometry, of.name + ' · for the paint')
}
