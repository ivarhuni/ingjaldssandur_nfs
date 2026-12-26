import { aheadSteps } from './ahead'
import * as THREE from 'three'
import { approach, bridge, isDescent, runout } from './descent'
import { openScenery } from './open-scenery'
import { cobbleGeometry, cobbleMaterial } from './loose-stones'
import { parcels } from './farm-parcels'
import { sedgeMaterial, sedgeShadows, sedgeSteps, sedgeTexture } from './verge-sedge'
import { roadsideSteps } from './roadside'
import { activeGraphics } from './graphics'
import { wildVergeSteps } from './wild-verge'
import { ranged } from './descent-scenery'
import { onAirfieldRoad } from './airfield-fields'
import { saebolVergeMask } from './saebol-lanes'
import type { terrainFor } from './terrain-height'
import type { SkyLight } from './sky'
import { drain, type Steps } from './steps'
import { sheetReach } from './water/level'

function generator(seed: number) {
  let state = seed | 1
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
}

export function verge(land: ReturnType<typeof terrainFor>, time: THREE.Uniform<number>, light: SkyLight, grain?: THREE.Texture) {
  return drain(vergeSteps(land,time,light,grain))
}

/** sown: standing grass covers the valley, so the cards that stood for it and its flowers stay out. Stones are the same. */
export function* vergeSteps(land: ReturnType<typeof terrainFor>, time: THREE.Uniform<number>, light: SkyLight,
                            grain?: THREE.Texture, sown = false): Steps<THREE.Object3D[]> {
  const { track } = land
  const farmLane = saebolVergeMask(track)
  // The ungraded bank has no level yard in the DEM. Keep grass cards out
  // of the small east-facing clearing in front of the store at Bolaflöt.
  const [,la,lo] = parcels.find(([type])=>type==='cellar')!
  const threshold = track.id==='alfadalur' ? {x:(lo-track.lon)*45400+3, z:(track.lat-la)*111500} : null
  const random = generator(track.seed)
  const limit = track.width / 2 + 2
  const descent = isDescent(track)
  const length = track.length + (descent ? approach + runout : 0)
  const count = Math.ceil(length / (descent ? 1.78 : 1.35))
  const dense = activeGraphics().model === 'high'
  // One low fan and two groups of three on High. An independent stream
  // leaves the main seed heads and every stone in their original positions.
  const tussock = generator(track.seed ^ 0x752c)
  const extra = dense ? 7 : 0
  const pasture = dense && !descent
  const shoots = generator(track.seed ^ 0x7364)
  const drive = (x:number,z:number) => onAirfieldRoad(land.runway,x,z) || farmLane?.(x,z)
  const blade = new THREE.BufferGeometry()
  blade.setAttribute('position',new THREE.Float32BufferAttribute([
    0,0,0, -.5,dense ? .72 : 1,0, 0,1,0, .5,dense ? .83 : 1,0
  ],3))
  blade.setAttribute('uv',new THREE.Float32BufferAttribute([.5,0, 0,1, .5,1, 1,1],2))
  blade.setIndex([0,1,2, 0,2,3])
  yield* aheadSteps('prints', sedgeSteps(), 'print of the sedge')
  const map = sedgeTexture()
  const mat = sedgeMaterial(track, time, light, map)
  const cast = sedgeShadows(mat,time)
  // Group consecutive stretches of the lap. Keep the instance transforms in
  // world space for the wind shader, but put the LOD origin at the patch centre.
  const patches: THREE.LOD[] = []
  const fieldRoute = openScenery(track)
  const stride = 112
  // One patch at a time is gathered here and copied out at its final size.
  // Half the room a patch may need is usually left over.
  const capacity = stride * ((descent ? 12 : 14) + 2*extra) + (pasture ? 10 * Math.ceil(stride/3) : 0)
  const tufts = new Float32Array(capacity * 16), tints = new Float32Array(capacity * 3)
  let planted = 0
  function plant(matrix: THREE.Matrix4, color: THREE.Color) {
    if (sown) return
    const e = matrix.elements, at = planted * 16
    for (let k = 0; k < 16; k++) tufts[at+k] = e[k]
    // Crop the tall fringe across the opening. Keep the same footprints,
    // seed and wind pattern as the uncut sward on both sides.
    if(fieldRoute?.occupied(e[12],e[14],.25)) {
      tufts[at+1]*=.21
      tufts[at+4]*=.21
      tufts[at+5]*=.21
    }
    const tint = planted++ * 3
    tints[tint] = color.r
    tints[tint+1] = color.g
    tints[tint+2] = color.b
  }
  function finishPatch() {
    if (!planted) return
    const grass = new THREE.InstancedMesh(blade, mat, 0)
    grass.instanceMatrix = new THREE.InstancedBufferAttribute(tufts.slice(0,planted*16),16)
    grass.instanceColor = new THREE.InstancedBufferAttribute(tints.slice(0,planted*3),3)
    grass.count = planted
    planted = 0
    cast(grass)
    grass.name = 'Sedge and meadow grasses'
    grass.computeBoundingSphere()
    const bounds = grass.boundingSphere!
    bounds.radius += 1 // Full wind deflection plus any blade bent to ground level.
    const patch = new THREE.LOD()
    patch.position.copy(bounds.center)
    grass.position.copy(bounds.center).negate()
    patch.addLevel(grass, 0)
    // At this range the far edge of the shader fade has already flattened
    // every blade in the patch. Culling it cannot remove a visible tuft.
    patch.addLevel(new THREE.Object3D(), 125 + bounds.radius)
    patches.push(patch)
  }
  const cobble = cobbleGeometry()
  const stoneMat = cobbleMaterial(track, light, grain)
  const stoneBins = new Map<number, number[]>()
  const stoneLimit = 3800
  const transforms = new Float32Array(stoneLimit * 16)
  const colors = new Float32Array(stoneLimit * 3)

  const obj = new THREE.Object3D()
  const color = new THREE.Color()
  const grade = new THREE.Color()
  if (light === 'day') grade.setRGB(3.55,3.58,2.75)
  if (light === 'sunset') grade.setRGB(2.35,1.56,1.37)
  const deck = descent ? track.at(bridge).position : undefined
  let stones = 0
  // Medium and High fit every stone to the ground, which reads the land four times more: a breath after every eight of them.
  const fit = activeGraphics().model !== 'low', steepest = Math.tan(24 * Math.PI / 180)
  const upright = new THREE.Vector3(0,1,0), bedded = new THREE.Vector3(), turned = new THREE.Quaternion()
  let settled = 0
  function stone(x: number, z: number, size: number, base = land.height(x,z)) {
    if (stones >= stoneLimit || base < -.5 || land.inYard(x,z) ||
        land.stripOffset(x,z) < size + 4 || onAirfieldRoad(land.runway,x,z)) return
    obj.position.set(x, base - size * .03, z)
    obj.rotation.set(.07 * random(), random() * 6.28, .06 * random())
    obj.scale.set(size, size * (.33 + random() * .62), size * (.44 + random() * .51))
    color.setHex(random() < .14 ? 0x958873 : 0x70737a)
    color.multiplyScalar(.52 + random() ** 2 * .64)
    // Áin has its own fitted shingle on this reach. Consume the usual
    // random samples first so plants farther down the road stay unchanged.
    if (deck && Math.hypot(x-deck.x,z-deck.z) < 69) return
    if (fieldRoute?.occupied(x,z,2.6+size*1.25)) return
    if (fit) {
      // It lies as the ground lies, up to 24 degrees, with its heel in the soil.
      const half = size * .5, span = 2 * half
      const fallX = (land.height(x-half,z) - land.height(x+half,z)) / span, fallZ = (land.height(x,z-half) - land.height(x,z+half)) / span
      const slope = Math.min(1, steepest / Math.max(1e-6, Math.hypot(fallX,fallZ)))
      bedded.set(fallX * slope, 1, fallZ * slope).normalize()
      turned.setFromAxisAngle(upright, obj.rotation.y)
      obj.position.y = base - .14 * obj.scale.y
      obj.quaternion.setFromUnitVectors(upright, bedded).multiply(turned)
      settled++
    }
    obj.updateMatrix()
    const cell = Math.round(x / 700) * 64 + Math.round(z / 700)
    let bin = stoneBins.get(cell)
    if (!bin) stoneBins.set(cell, bin = [])
    obj.matrix.toArray(transforms, stones * 16)
    color.toArray(colors, stones * 3)
    bin.push(stones++)
  }

  // A probe midway along four rows certifies a disk on each side. The
  // distance to the nearest road or stream can decrease by at most the
  // distance from the probe. Outside each disk we still check the root,
  // so the second leg of a hairpin and bends in Áin cannot be overlooked.
  const clearance = limit + 1.05
  const inner = limit + 1.35, spread = 22
  const reach = inner + spread
  const disks = [{x:0, z:0, road2:0, dry2:0}, {x:0, z:0, road2:0, dry2:0}]
  const rows = 4
  const ahead = (rows - 1) * .5 * length / count
  const wetMargin = Math.max(...land.streams.flatMap(stream => stream.points.map(p => sheetReach(p.width ?? stream.width, p.turn)))) // the widest pool and its drowned bank
  const yaw = new THREE.Quaternion()
  const straw = new THREE.Color(0x74745b).multiply(grade)
  const green = new THREE.Color(0x58634f).multiply(grade)
  const frame = track.at(0)
  for (let i = 0; i < count; i++) {
    if (i && i % stride === 0) finishPatch()
    if (i % 8 === 0) yield
    const station = i * length / count - (descent ? approach : 0)
    const { position, forward, right } = track.at(station, frame)
    const meadow = descent ? 1 - THREE.MathUtils.smoothstep(position.y,110,355) : 1
    if (meadow === 0) continue
    for (const side of [-1,1]) {
      const disk = disks[side > 0 ? 1 : 0]
      if (i % rows === 0) {
        disk.x = position.x + right.x * reach * side + forward.x * ahead
        disk.z = position.z + right.z * reach * side + forward.z * ahead
        // Bounded queries may return Infinity beyond their search radii.
        const road = Math.min(40, land.nearbyRoad(disk.x,disk.z))
        const water = Math.min(45, land.nearbyRiver(disk.x,disk.z))
        disk.road2 = Math.max(0, road - clearance) ** 2
        disk.dry2 = Math.max(0, water - wetMargin) ** 2
      }
      const strength = .78 + .22 * Math.sin(i * .4) + .23 * Math.sin(i * .13 + side)
      const base = random() < .42 ? straw : green
      const plants = descent ? Math.floor(6 * meadow + random()) : 7
      // Beyond the flower verge, gather the taller seed heads into broken
      // stands with shorter outer leaves. Use the same checked placement,
      // wind, shadow and distance fade as the close fans.
      let centre = 0, crown = 1
      // Carry the last stand across the low coastal pastures using the
      // existing fans. Keep the runway, farm approaches and Áin clear.
      const shore = !descent && position.y > 12 && position.y < 22
      for (let j = 0; j < plants + Math.round(extra*meadow); j++) {
        const field = shore && j >= plants + 4
        const low = j >= plants
        const group = j > plants
        const sample = low ? tussock : random
        if (group && (j-plants-1) % 3 === 0) {
          centre = field ? 15 + 53*sample()**1.16 : 2 + 35 * sample() ** 1.55
          crown = .42 + .86 * sample()
        }
        const offset = group ? centre + (sample()-.5)*(field ? 3.4 : 2.1)
                             : (low ? 13.2 : j < 4 ? 4.8 : spread) * sample() ** 1.55
        const lateral = side * (inner + offset)
        const along = (sample() * 2 - 1) * (field ? 2.3 : group ? 1.38 : 1)
        const x = position.x + right.x * lateral + forward.x * along
        const z = position.z + right.z * lateral + forward.z * along
        const d2 = (x - disk.x) ** 2 + (z - disk.z) ** 2
        if (field ? land.nearbyRoad(x,z) < inner+8 : d2 >= disk.road2 && land.nearbyRoad(x,z) < clearance) continue
        const y = land.height(x,z)
        if (field && (Math.abs(y-position.y)>2.6 || land.nearbyRiver(x,z)<11)) continue
        if (y < 3.1 || (d2 >= disk.dry2 && land.wet(x,z,y)) || land.inYard(x,z) ||
            land.stripOffset(x,z) < (field ? 9 : 4) || onAirfieldRoad(land.runway,x,z)) continue
        if (!low && random() < .035) {
          stone(x,z,.14 + random() ** 2 * .32, y)
          if (settled >= 8) { settled = 0; yield }
          continue
        }
        const halfAngle = sample() * Math.PI * .5
        const width = (low ? 1.58 : 1.1) + sample() * .97
        const height = (.29 + .45 * sample()) * strength * (.48 + .52 * meadow)
        const tint = .49 + sample() * .48
        // Consume every plant sample before clearing the farm access.
        if (farmLane && farmLane(x,z)) continue
        if (deck && Math.hypot(x-deck.x,z-deck.z) < 69 && land.nearbyRiver(x,z) < 11) continue
        if (threshold && Math.abs(x-threshold.x)<2.8 && Math.abs(z-threshold.z)<3.4) continue
        // Compose the upright base without synchronising Euler angles.
        yaw.set(0, Math.sin(halfAngle), 0, Math.cos(halfAngle))
        obj.position.set(x, y - .06, z)
        color.copy(low ? green : base).multiplyScalar(tint)
        obj.scale.set(width, height*(low ? .84 : dense ? 1.12 : 1), 1)
        if (dense) {
          const beyond = THREE.MathUtils.smoothstep(offset,1.4,8)
          const patch = Math.sin(x*.25 + z*.46) + Math.sin(x*.84 - z*.13)
          if (field) {
            obj.scale.x *= .82 + .11*patch
            obj.scale.y = (.39 + .41*height) * (.52 + .47*crown)
            color.lerp(straw,.21 + .055*patch)
          } else if (group) {
            obj.scale.x *= .81 + .14*patch
            obj.scale.y = height * crown * (1.54 - .48*Math.abs(along))
            color.lerp(straw,.21 + .1*patch)
          } else {
            obj.scale.x *= 1 - .28*beyond
            obj.scale.y *= 1 + beyond * (.22*patch - .14)
          }
          // Even an unusually vigorous patch stays below a wrapped bale.
          obj.scale.y = Math.min(obj.scale.y, .78 + .045*patch)
          color.multiplyScalar(1 + beyond * (-.41 + .12*patch))
          if (group && !descent && light==='sunset') {
            // Warm patches of ripening seed remain visible behind the lower
            // green leaves when the low western sun catches the meadow.
            const ears = THREE.MathUtils.smoothstep(Math.sin(.17*x+.25*z)+.48*patch,-.68,1.18)
            color.r *= 1+.72*ears
            color.g *= 1+.39*ears
          }
        }
        obj.matrix.compose(obj.position, yaw, obj.scale)
        // Tilt the crown independently of its root to break up the fan
        // silhouettes, including when seen from the other side of a bend.
        if (dense) {
          const lean = Math.sin(x*1.8 + z*2.2)
          obj.matrix.elements[1] = obj.scale.y * .62 * lean
          obj.matrix.elements[4] = obj.scale.y * (.44 * lean - .16)
        }
        plant(obj.matrix, color)
      }
      // Five fans crest a broken tuft beyond the grazed verge. The lower
      // fields have room for a wider scatter. Keep these in the existing
      // sectors, on the same wind, shadow and distance fades as the grass.
      if (pasture && i % 3 === 0 && position.y > 4 && position.y < 109) {
        const offset = side * (inner + 14 + (position.y < 28 ? 41 : 18) * shoots())
        const angle = shoots() * Math.PI
        const ux = Math.cos(angle), uz = Math.sin(angle)
        const warm = shoots(), rise = .59 + .19 * shoots()
        const sway = (shoots()-.5) * 2.1
        for (let j=-2; j<=2; j++) {
          const u = (1.82 + 1.16 * shoots()) * j
          const v = .27 * j*j * sway + .75 * (shoots()-.5)
          const x = position.x + right.x * offset + ux*u - uz*v
          const z = position.z + right.z * offset + uz*u + ux*v
          if (land.nearbyRoad(x,z) < inner+8 || land.nearbyRiver(x,z) < 14 ||
              land.stripOffset(x,z) < 10 || land.inYard(x,z,3.5) || drive(x,z)) continue
          if (threshold && Math.abs(x-threshold.x)<6 && Math.abs(z-threshold.z)<7) continue
          const y = land.height(x,z)
          if (y < 4 || Math.abs(position.y-y) > 4.5 || land.wet(x,z,y)) continue
          // Cross the crowns, leaving daylight between the tufts. A broad
          // line of pale seed heads used to hide the grazing sheep.
          const cross = j % 2 ? .91 : -.82
          const turn = .5 * (-angle + cross + .45*j*sway + shoots()-.5)
          yaw.set(0, Math.sin(turn), 0, Math.cos(turn))
          obj.position.set(x, y-.06, z)
          obj.scale.set(1.6 + 1.7 * shoots(), rise * (1.06 - .14*Math.abs(j)) * (.8 + .21*shoots()), 1)
          obj.matrix.compose(obj.position, yaw, obj.scale)
          // Check both shoulders of the fan where a lane cuts across it.
          const dx = .29 * obj.matrix.elements[0], dz = .29 * obj.matrix.elements[2]
          if (drive(x+dx,z+dz) || drive(x-dx,z-dz) || drive(x+2*dx,z+2*dz) || drive(x-2*dx,z-2*dz)) continue
          obj.matrix.elements[1] = .08 * (2*shoots()-1)
          color.copy(green).lerp(straw, .08 + .29*warm).multiplyScalar(.32 + .29*shoots())
          plant(obj.matrix, color)
        }
      }
    }
  }
  finishPatch()

  for (const { points, width: usual } of land.streams) {
    yield
    for (let i = 1; i < points.length; i++) {
      const a = points[i-1], b = points[i], width = b.width ?? usual
      if (Math.hypot(b.x,b.z) > 1040) continue
      const dx = b.x - a.x, dz = b.z - a.z
      const distance = Math.hypot(dx,dz)
      const side = random() < .5 ? -1 : 1
      for (let j = 0; j < 4; j++) {
        const edge = side * (width + .17 + random() * 2) / distance
        const t = random()
        const x = a.x + dx * t - dz * edge, z = a.z + dz * t + dx * edge
        if (land.nearbyRoad(x,z) > limit + 1) stone(x,z,.26 + .81 * random() ** 2)
        if (settled >= 8) { settled = 0; yield }
      }
    }
  }

  // Break up the grassy aprons with a few clusters on the scree and the
  // hummocky ground at Hraun. Keep large rocks out of the road corridor.
  for (let i = 0; i < 160; i++) {
    if (i % 32 === 0) yield
    const x = (random() - .5) * 1420, z = (random() - .5) * 1420
    const y = land.height(x,z)
    const grade = Math.hypot(land.height(x + 3, z) - y, land.height(x, z + 3) - y)
    const debris = track.id === 'hraun' && Math.abs(x) < 315 && Math.abs(z) < 365
    if (grade < .78 && !debris || land.distance(x,z) < 54 || land.wet(x,z,y)) continue
    for (let j = 0; j < 7; j++) {
      const size = (debris ? 2.7 : 4.2) * (.13 + .87 * random() ** 2)
      stone(x + random() * 24, z + random() * 24, size)
      if (settled >= 8) { settled = 0; yield }
    }
  }
  // Stones remain visible at any distance. Broad cells let us cull either
  // bank of Áin without a draw per stone cluster.
  const rocks = Array.from(stoneBins.values(), bin => {
    const mesh = new THREE.InstancedMesh(cobble, stoneMat, 0)
    mesh.name = 'Shingle and talus'
    mesh.count = bin.length
    const placed = new Float32Array(bin.length * 16), tint = new Float32Array(bin.length * 3)
    bin.forEach((id, i) => {
      placed.set(transforms.subarray(id * 16, id * 16 + 16), i * 16)
      tint.set(colors.subarray(id * 3, id * 3 + 3), i * 3)
    })
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(placed,16)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(tint,3)
    return descent ? ranged(mesh,460) : mesh
  })
  yield
  const objects: THREE.Object3D[]=[...patches, ...rocks, yield* roadsideSteps(land,light,map,sown)]
  if (dense && !sown) objects.push(yield* wildVergeSteps(land,time,light))
  return objects
}
