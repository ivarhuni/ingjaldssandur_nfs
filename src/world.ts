import * as THREE from 'three'
import { festivalLight } from './race-festival-light'
import { isDescent } from './descent'
import { trimCourseDraw } from './course-culling'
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
function waterways(land: ReturnType<typeof terrainFor>, material: THREE.ShaderMaterial, open = false) {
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
  const descent = !!land.runway.continuation
  material.defines.DESCENT = descent
  const rapids: number[] = new Array(positions.length / 3 * 4).fill(0)
  for (const { points, width, brook } of land.streams) {
    // Two long triangles across the full channel shear the flow map at
    // bends, particularly under the bridge. Keep a vertex on the survey
    // line and interpolate the two banks separately.
    const last = points.length - 1
    const tangents = points.map((_,i) => {
      const a = points[Math.max(0,i-1)], b = points[Math.min(last,i+1)]
      const u = points[Math.max(0,i-2)], v = points[Math.min(last,i+2)]
      const dx = b.x - a.x + .32 * (v.x - u.x), dz = b.z - a.z + .32 * (v.z - u.z)
      const span = Math.hypot(dx,dz) || 1
      return { x: dx / span, z: dz / span }
    })
    let travel = 0, previous = 0
    for (let i = 0; i < points.length; i++) {
      const p = points[i], a = points[Math.max(0,i-1)]
      const u = points[Math.max(0,i-2)], v = points[Math.min(last,i+2)]
      const nx = -tangents[i].z, nz = tangents[i].x
      const grade = (v.y - u.y) / Math.max(.1, Math.hypot(v.x - u.x,v.z - u.z))
      const level = p.y + .04
      // Find the pinch between steep banks without encoding a particular
      // bridge in the material. A road fill occluding the centre is dry.
      const across = (d: number) => land.height(p.x + nx * d,p.z + nz * d)
      const high = Math.min(across(-width * .72),across(width * .72)) - level
      const narrow = THREE.MathUtils.smoothstep(high,-.25,1.9)
      const shelter = THREE.MathUtils.smoothstep(high,1.05,3.6)
      const bend = Math.abs((p.x-u.x) * (v.z-p.z) - (p.z-u.z) * (v.x-p.x))
                 / Math.max(.1, Math.hypot(p.x-u.x,p.z-u.z) * Math.hypot(v.x-p.x,v.z-p.z))
      const energy = Math.min(1,THREE.MathUtils.smoothstep(grade,.007,.085) + narrow + bend * 1.22)
      // Integrate travel time once. Foam accelerates through the narrows
      // without sliding apart as the simulation clock grows.
      travel += Math.hypot(p.x-a.x,p.z-a.z) * (1 - .21 * (energy + previous))
      previous = energy
      const source = THREE.MathUtils.smoothstep(last-i,0,5)
      // The upper branch over Ástún crosses exposed rock. Taper its wet
      // width into the incision, leaving the confluence and fill untouched.
      const gully = brook ? THREE.MathUtils.smoothstep(p.y,18,55) : 0
      const reach = (width * 1.23 + .55) * (1 - .33 * narrow) * (.24 + .76 * source) * (1 - .53 * gully)
      // Stop the inner bank just short of crossing a neighbouring section.
      // A folded triangle otherwise reverses the current at tight turns.
      let left = -reach, right = reach
      for (let j = i - 1; j <= i + 1; j += 2) {
        if (j < 0 || j > last) continue
        const q = points[j], t = tangents[j]
        const cross = nx * t.x + nz * t.z
        if (Math.abs(cross) < .001) continue
        const limit = .9 * ((q.x-p.x) * t.x + (q.z-p.z) * t.z) / cross
        if (limit < 0) left = Math.max(left,limit)
        else right = Math.min(right,limit)
      }
      const index = positions.length / 3
      for (const offset of [left,0,right]) {
        const x = p.x + nx * offset, z = p.z + nz * offset
        // Bury the upstream cap and any exposed outer edge. Tuck the
        // downstream end below even the trough of a passing wave.
        let y = level
        if (!i || i === last || offset) y = Math.min(y,land.height(x,z) - .12)
        if (p.y === 0) y = level - .44 * THREE.MathUtils.smoothstep(land.shoreline(x) - z,-3,10)
        positions.push(x,y,z)
        uv.push(offset / reach,travel)
        // The ribbon extends into the bank. Find the visible waterline on
        // each side once, so the foam can follow the actual narrows without
        // a depth texture or a second render pass. Zero marks the centre.
        let edge = 0
        if (descent && offset && p.y > 0) {
          let lo = 0, hi = 1
          for (let j = 0; j < 6; j++) {
            const t = (lo + hi) * .5
            if (across(t * offset) < level + (y - level) * t) lo = t
            else hi = t
          }
          edge = 1 / Math.max(.32,(lo + hi) * .5)
        }
        rapids.push(energy,shelter,edge,gully)
      }
      if (i) {
        const a = index - 3
        indices.push(a,a+1,index, index,a+1,index+1, a+1,a+2,index+1, index+1,a+2,index+2)
      }
    }
  }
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
  yield* terrainPrints(land.runway)
  const texture = surfaceTexture()
  const { time } = land
  time.value = 0
  yield
  const surface = terrainMaterial(texture, sun, origin, time, land.runway, light)
  // At a distance the depth buffer can put a rock and its hillside at
  // the same depth. Keep the solid already there when they tie.
  surface.depthFunc = THREE.LessDepth
  // On High the ground is made of real materials instead of paint.
  if (landReady()) yield* noiseSteps()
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
  // The bay of the long road has a sea one drives in (src/sea-*.ts).
  const bay = isDescent(track)
  if (watersReady(sky)) {
    yield* watersPrints()
    yield
    root.add(yield* watersOf(land, light, winter, time, origin, sky, bay))
  } else {
    yield* waterPrints(track, sky)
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
  if (watersReady(sky)) {
    const rocks: THREE.InstancedMesh[] = []
    root.traverse(o => { if (o.name === 'Shingle and talus') rocks.push(o as THREE.InstancedMesh) })
    wornRocks(rocks, winter)
  }
  if (seesFjord(track)) root.add(farCoast(track,light,texture,sun))
  if (isDescent(track)) root.add(...passRocks(land,texture,winter))
  if (track.id === 'brekka' || isDescent(track)) {
    yield* yardSteps(track)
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
