import { aheadNow, aheadSteps } from './ahead'
import * as THREE from 'three'
import { festivalLight } from './race-festival-light'
import { isDescent } from './descent'
import { trimCourseDraw } from './course-culling'
import { activeGraphics } from './graphics'
import { standInRows, standInSteps, standInWater } from './paint-ground'
import { passRocks } from './descent-scenery'
import { snowBanks } from './pass-drifts'
import { bankGrassSteps } from './bank-grass'
import { standingGrass } from './meadow-size'
import { vergeSteps } from './terrain-verge'
import { raceBeacons } from './terrain-airfield'
import { airstripVerge } from './airstrip-verge'
import { skyDirection, type SkyLight } from './sky'
import type { Track } from './types'
import { terrainFor } from './terrain-height'
import { surfaceTexture, terrainMaterial, terrainPrints } from './terrain-material'
import { landMaterial, landReady } from './ground/land'
import { noiseSteps } from './ground/noise'
import { rillSteps } from './ground/rills'
import { shadeBelow } from './meadow-ground'
import { waterMaterial, waterPrints } from './water-material'
import { wornRocks } from './water/boulders'
import { plainSheet } from './water/plain'
import { watersOf, watersPrints, watersReady } from './water/waters'
import { farCoast, seesFjord } from './far-coast'
import { makeSea } from './sea-water'
import { foreshore } from './foreshore'
import { riverbank } from './riverbank'
import { brekkaYard, yardSteps } from './brekka-yard'
import { festivalSteps, type raceFestival } from './race-festival'
import type { Race } from './race'
import { drain, type Steps } from './steps'

// The ground costs the most per pixel of anything in the valley. Draw it
// after the road, cars, houses and grass, which hide much of it, and before
// the far coast and the sky (10 000), which it hides in turn.
const groundOrder = 9_000

type Clock = { time: THREE.Uniform<number>, festival: ReturnType<typeof raceFestival>, start: number, sunset: boolean }
const clocks = new WeakMap<THREE.Group, Clock>()

// The terrain and farm transforms are fixed once the landscape is built.
// Wind and tides use shader clocks, and automatic LOD still follows the
// camera. Keep moving festival props on Three's normal update path.
export function anchorLandscape(scene: THREE.Scene, world: THREE.Group, farm: THREE.Group) {
  const festival = clocks.get(world)?.festival?.root
  function anchor(node: THREE.Object3D) {
    if (node === festival) return
    if (node.matrixAutoUpdate) node.updateMatrix()
    node.matrixAutoUpdate = false
    for (const child of node.children) anchor(child)
  }
  // Rebuilding even the identity scene matrix forces every descendant's
  // world matrix dirty. Let explicit parent updates still propagate.
  scene.updateMatrix()
  scene.matrixAutoUpdate = false
  anchor(world)
  anchor(farm)
}

/** Seconds of active play. A long pause or dropped frame cannot jump the tide. */
export function updateWorld(group: THREE.Group, dt: number, motion = true, distance = 0, live?: Pick<Race,'formation'|'lanterns'|'whales'|'mitten'|'pinwheelGust'|'parade'|'garden'>) {
  const clock = clocks.get(group)
  if (!clock) return
  if (dt > 0 && Number.isFinite(dt)) clock.time.value += Math.min(dt, .1)
  // A steady lantern glow still acknowledges the slide with motion off.
  clock.festival?.update(motion ? clock.time.value - clock.start : 0, motion ? distance : 0,
    live?.lanterns ?? (motion ? live?.formation ?? live?.whales ?? live?.mitten : undefined), motion && live?.pinwheelGust,
    live?.parade, motion, live?.garden)
}

/** On Retry, rewind a sunset world with the sky's sun. The strand, water and
 *  grass share the clock, so they restart together, as on the first start.
 *  Other lights keep their clock running through Retry. */
export function rewindSun(group: THREE.Group) {
  const clock = clocks.get(group)
  if (!clock) return
  if (clock.sunset) clock.time.value = 0
  // Every retry starts the flypast at the same point, even in daylight.
  clock.start = clock.time.value
  clock.festival?.update(0)
}

/** A kept valley starts another race at the moment a new one does. */
export function resetWorld(group: THREE.Group) {
  const clock = clocks.get(group)
  if (!clock) return
  clock.time.value = clock.start = 0
  clock.festival?.update(0)
}

/** open: the sea is drawn by sea-water.ts, and only the rivers are left to do here. */
export function waterways(land: ReturnType<typeof terrainFor>, material: THREE.ShaderMaterial, open = false) {
  const positions: number[] = [], uv: number[] = [], indices: number[] = []
  // Positive offshore distance follows the curved strand. Only the surf zone
  // needs enough rows for the swell to run up the sand and recede again.
  const nearby = land.shoreline(0) > -1000
  const depths = nearby
    ? [-22,-9,-6,-4,-2,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,31,34,37,40,43,46,49,52,56,60,65,70,80,100,170,540,6000]
    : [-80,0,80,6000]
  const stride = depths.length
  if (!open) for (let x = -4800; x <= 4800;) {
    const shore = land.shoreline(x)
    for (let row = 0; row < stride; row++) {
      const index = positions.length / 3, d = depths[row]
      positions.push(x, 0, shore - d)
      uv.push(3, d)
      if (row > 0 && index >= stride) {
        indices.push(index-stride-1,index-1,index, index,index-stride,index-stride-1)
      }
    }
    x += Math.abs(x) > 1420 ? 80 : nearby ? 6 : 40
  }
  material.defines.DESCENT = !!land.runway.continuation
  const rapids: number[] = new Array(positions.length / 3 * 4).fill(0)
  const rivers = plainSheet(land), base = positions.length / 3
  for (const v of rivers.positions) positions.push(v)
  for (const v of rivers.uv) uv.push(v)
  for (const v of rivers.rapids) rapids.push(v)
  for (const v of rivers.indices) indices.push(base + v)
  const mesh = new THREE.BufferGeometry()
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions,3))
  mesh.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2))
  mesh.setAttribute('rapid', new THREE.Float32BufferAttribute(rapids,4))
  mesh.setIndex(indices)
  const water = new THREE.Mesh(mesh,material)
  water.name = 'Áin, tributaries and Önundarfjörður'
  return water
}

type Land = ReturnType<typeof terrainFor>
type GroundBounds = { sphere: THREE.Sphere, boxes: THREE.Box3[] }
const terrainData = new WeakMap<Land, { normals: Float32Array<ArrayBuffer>, bounds: GroundBounds[] }>()
const indicesPerBox = 512 * 6

function* groundData(land: Land): Steps<{ normals: Float32Array<ArrayBuffer>, bounds: GroundBounds[] }> {
  const cached = terrainData.get(land)
  if (cached) return cached
  const p = land.positions, normals = new Float32Array(p.length)

  function add(i: number, x: number, y: number, z: number) {
    normals[i] += x
    normals[i+1] += y
    normals[i+2] += z
  }

  const bounds: GroundBounds[] = []
  for (const indices of land.sections) {
    const region = new THREE.Box3(), boxes: THREE.Box3[] = []
    let minX = Infinity, minY = Infinity, minZ = Infinity
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity
    // terrain-height emits each square as (a,b,c), (b,d,c), including
    // stitched edges. Only the heights vary. Accumulate area-weighted
    // cross products in the same Float32 order as computeVertexNormals.
    for (let i = 0; i < indices.length; i += 6) {
      const a = indices[i] * 3, b = indices[i+1] * 3
      const c = indices[i+2] * 3, d = indices[i+4] * 3
      const ya = p[a+1], yb = p[b+1], yc = p[c+1], yd = p[d+1]
      const step = p[c] - p[a], area = step * step
      const x1 = (ya - yc) * step, z1 = (ya - yb) * step
      const x2 = (yb - yd) * step, z2 = (yc - yd) * step
      add(a,x1,area,z1)
      add(b,x1,area,z1)
      add(c,x1,area,z1)
      add(b,x2,area,z2)
      add(d,x2,area,z2)
      add(c,x2,area,z2)

      minX = Math.min(minX,p[a])
      minY = Math.min(minY,ya,yb,yc,yd)
      minZ = Math.min(minZ,p[a+2])
      maxX = Math.max(maxX,p[d])
      maxY = Math.max(maxY,ya,yb,yc,yd)
      maxZ = Math.max(maxZ,p[d+2])
      // Reuse the normal pass for tighter groups of 512 quads. A nearby
      // sector can straddle the camera yet have most of its rows behind it.
      if ((i + 6) % indicesPerBox === 0 || i + 6 === indices.length) {
        if ((i + 6) % (indicesPerBox * 24) === 0) yield
        const box = new THREE.Box3(new THREE.Vector3(minX,minY,minZ), new THREE.Vector3(maxX,maxY,maxZ))
        region.union(box)
        boxes.push(box.expandByScalar(.05))
        minX = minY = minZ = Infinity
        maxX = maxY = maxZ = -Infinity
      }
    }
    bounds.push({ sphere: region.getBoundingSphere(new THREE.Sphere()), boxes })
    yield
  }

  // Vertices on a section boundary receive contributions from both sides.
  for (let i = 0; i < normals.length; i += 3) {
    const x = normals[i], y = normals[i+1], z = normals[i+2]
    const scale = 1 / (Math.sqrt(x*x + y*y + z*z) || 1)
    normals[i] = x * scale
    normals[i+1] = y * scale
    normals[i+2] = z * scale
  }
  const data = { normals, bounds }
  terrainData.set(land,data)
  return data
}

export function makeWorld(track: Track, light: SkyLight = 'aurora', sky?: THREE.CubeTexture,
                          prepareSurfaces?: (root: THREE.Group) => void, winter = false): THREE.Group {
  return drain(worldSteps(track,light,sky,prepareSurfaces,winter))
}

export function* worldSteps(track: Track, light: SkyLight, sky?: THREE.CubeTexture,
                            prepareSurfaces?: (root: THREE.Group) => Steps<void> | void, winter = false): Steps<THREE.Group> {
  const root = new THREE.Group()
  root.name = 'Ingjaldssandur'
  const land = terrainFor(track)
  const { normals, bounds } = yield* groundData(land)
  const position = new THREE.BufferAttribute(land.positions,3)
  const relief = new THREE.BufferAttribute(land.terrain,4)
  const normal = new THREE.BufferAttribute(normals,3)
  normal.needsUpdate = true
  const sun = skyDirection(track,light)
  const origin = new THREE.Vector2((track.lon + 23.69) * 45400, (66.04 - track.lat) * 111500)
  yield* aheadSteps('prints', terrainPrints(land.runway), 'prints of the land')
  const texture = surfaceTexture()
  const { time } = land
  time.value = 0
  yield
  const surface = terrainMaterial(texture, sun, origin, time, land.runway, light)
  // At a distance the depth buffer can put a rock and its hillside at
  // the same depth. Keep the solid already there when they tie.
  surface.depthFunc = THREE.LessDepth
  // On High the ground is made of real materials instead of paint.
  if (landReady()) yield* aheadSteps('prints', noiseSteps(), 'noise of the land')
  const shown = landReady() ? shadeBelow(landMaterial(sun, origin, time, land.runway, light)) : surface
  shown.depthFunc = THREE.LessDepth
  yield
  const spill = festivalLight(track, light, position, shown)
  for (const [i, section] of land.sections.entries()) {
    const tile = new THREE.BufferGeometry()
    tile.setAttribute('position',position)
    if (spill) tile.setAttribute('festivalLight',spill)
    tile.setAttribute('relief',relief)
    tile.setAttribute('normal',normal)
    tile.setIndex(new THREE.BufferAttribute(section,1))
    tile.boundingSphere = bounds[i].sphere.clone()
    const ground = new THREE.Mesh(tile, shown)
    if (bounds[i].boxes.length > 1) trimCourseDraw(ground, bounds[i].boxes, indicesPerBox)
    ground.name = 'ÍslandsDEM | valley floor and basalt plateaus'
    ground.renderOrder = groundOrder
    root.add(ground)
  }
  // What the paint of a car mirrors of it.
  if (activeGraphics().shader === 'high') yield* aheadSteps('stand-ins', standInSteps(root, land, root.children[0] as THREE.Mesh), 'ground for the paint')
  // The bay of the long road has a sea one drives in (src/sea-*.ts).
  const bay = isDescent(track)
  // The land knows which rivers it is seen with: the wheels and the rescue ask it, too.
  const rich = land.rich && watersReady(sky)
  if (rich) {
    yield* aheadSteps('prints', watersPrints(), 'prints of the waters')
    yield
    const waters = yield* watersOf(land, light, winter, time, origin, sky, bay), river = waters.getObjectByName('Áin | running water')
    root.add(waters)
    if (river instanceof THREE.Mesh) aheadNow('stand-ins', () => standInWater(root, river), 'river for the paint')
    const sea = waters.getObjectByName('Önundarfjörður | open water'), lanes = sea?.userData.lanes
    // Off the strand it is short enough as it is.
    if (sea instanceof THREE.Mesh && lanes > 40) aheadNow('stand-ins', () => standInRows(root, sea, lanes, [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 48, lanes - 3, lanes - 2, lanes - 1], 4), 'sea for the paint')
  } else {
    yield* aheadSteps('prints', waterPrints(track, sky), 'prints of the water')
    yield
    yield
    root.add(waterways(land, waterMaterial(texture,sun,time,light,land,sky), bay))
  }
  if (bay) root.add(makeSea(land, light, time, sky).surface.root)
  yield
  const streams = landReady() && (yield* rillSteps(land,light,winter))
  if (streams) root.add(streams)
  const linking = prepareSurfaces?.(root)
  if (linking) yield* linking
  yield
  const sown = standingGrass() && !winter
  root.add(...yield* vergeSteps(land,time,light,texture,sown),
      ...sown ? [] : yield* bankGrassSteps(land,time,light), ...foreshore(land,light), ...snowBanks(land,texture,winter))
  yield
  if (rich) {
    const rocks: THREE.InstancedMesh[] = []
    root.traverse(o => { if (o.name === 'Shingle and talus') rocks.push(o as THREE.InstancedMesh) })
    wornRocks(rocks, winter)
  }
  if (seesFjord(track)) root.add(farCoast(track,light,texture,sun))
  if (isDescent(track)) root.add(...passRocks(land,texture,winter))
  if (track.id === 'brekka' || isDescent(track)) {
    yield* aheadSteps('prints', yardSteps(track), 'the lawn')
    root.add(brekkaYard(track,light,texture,surface.uniforms.stems.value,surface.uniforms.flakes.value))
  }
  yield
  if (track.id === 'villingadalur' || isDescent(track)) root.add(riverbank(track,light,texture))
  if (track.id === 'airport') root.add(...raceBeacons(land,light), ...airstripVerge(land,light))
  yield
  const festival = yield* festivalSteps(track,light,land.height)
  if (festival) root.add(festival.root)
  clocks.set(root,{time,festival,start:0,sunset:light==='sunset'})
  return root
}
