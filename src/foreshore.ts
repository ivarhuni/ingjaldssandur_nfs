import { openScenery } from './open-scenery'
import * as THREE from 'three'
import { skyDirection, type SkyLight } from './sky'
import type { terrainFor } from './terrain-height'
import { coastline } from './terrain-hydrography'

// LOD is measured to the patch centre. Let each piece settle into the sand
// before the nearest edge reaches the culling distance. Only the small
// stones (under 28 cm high) and ribbons use this material.
const shingleRange = 250
function shingleMaterial(base: THREE.MeshBasicMaterial) {
  const material = base.clone()
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      #include <begin_vertex>
      float range = distance(cameraPosition, position);
      transformed.y -= .34 * smoothstep(155., ${shingleRange - 4}., range);
    `)
  }
  return material
}

export function foreshore(land: ReturnType<typeof terrainFor>, light: SkyLight): THREE.Object3D[] {
  if (land.shoreline(0) < -1000) return []
  const { track } = land
  const field = openScenery(track)
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  const shingle = shingleMaterial(material)
  const sun = skyDirection(track, light)
  const grade = new THREE.Color()
  if (light === 'day') grade.setRGB(3.55, 3.58, 2.75)
  if (light === 'sunset') grade.setRGB(2.35, 1.56, 1.37)
  grade.multiplyScalar(65535) // Normalized 16-bit RGB keeps the dark night shades.
  const color = new THREE.Color()
  const parts: THREE.Object3D[] = []
  let seed = 0
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const points: number[] = [], colors: number[] = [], triangles: number[] = []
  function vertex(x: number, y: number, z: number, shade: number) {
    points.push(x, y, z)
    colors.push(color.r * shade, color.g * shade, color.b * shade)
  }

  // Sink the bottom ring individually into the beach, even on the steep
  // margins. Bake highlights and dark contact edges into the shared mesh.
  function stone(x: number, y: number, z: number, size: number) {
    const grain = random()
    color.setHex(grain < .19 ? 0x71675d : grain < .54 ? 0x656866 : 0x5c636c)
    color.multiply(grade).multiplyScalar(.29 + .94 * random() ** 2)
    const height = size * (.31 + .44 * random())
    const depth = size * (.58 + .4 * random())
    const start = points.length / 3
    const angle = random() * Math.PI * 2
    vertex(x + .12 * size, y + height, z, 1.24)
    for (let k = 0; k < 6; k++) {
      const phi = angle + k * Math.PI / 3
      const u = Math.cos(phi), v = Math.sin(phi)
      const a = x + size * u, b = z + depth * v
      const r = .57 + .2 * random()
      const base = land.height(a, b)
      const shade = .65 + .51 * (sun.x * u + sun.z * v)
      vertex(x + (a - x) * r, y + (base - y) * r + height * (.52 + .29 * random()), z + (b - z) * r, shade)
      vertex(a, base - .018 - .05 * size, b, .07)
      const i = start + 1 + k * 2, j = start + 1 + ((k + 1) % 6) * 2
      triangles.push(start, j, i, i, j, j + 1, i, j + 1, i + 1)
    }
  }

  // A torn, tapering ribbon follows the ground, curling up at the folds.
  function weed(x: number, z: number, angle: number) {
    color.setHex(random() < .5 ? 0x583a21 : 0x48301e)
    color.multiply(grade).multiplyScalar(.28 + .56 * random())
    const u = Math.cos(angle), v = Math.sin(angle)
    const length = .28 + .94 * random(), bend = random() - .5
    const radius = .024 + .09 * random()
    for (let i = 0; i < 5; i++) {
      const t = (i - 2) * .25
      const wave = length * (bend * Math.sin(t * 6) * .34 + .072 * random())
      const width = radius * (1 - 3.5 * t * t)
      const n = points.length / 3
      // Keep the inside edge of each fold against the sand. A darker
      // fringe and a raised wet rib break up the long strips of wrack.
      const fold = random(), twist = random() - .5
      const tip = i === 0 || i === 4
      const span = tip ? 0 : 1
      for (let side = -span; side <= span; ++side) {
        const rib = side === 0
        const cross = wave + width * (rib ? twist * .72 : side)
        const a = x + u * t * length - v * cross, b = z + v * t * length + u * cross
        const tucked = tip || side * bend < 0
        const lift = rib ? .006 + width * (.24 + .33 * fold) : .005 + width * (.13 + .31 * twist)
        const shade = rib ? .5 + .62 * fold : .46 + .44 * twist
        vertex(a, land.height(a, b) + (tucked ? -.004 : lift), b, tucked ? .09 : shade)
      }
      if (i === 1) triangles.push(n - 1, n + 1, n, n - 1, n + 2, n + 1)
      else if (i === 4) triangles.push(n - 3, n - 2, n, n - 2, n - 1, n)
      else if (i) {
        triangles.push(n - 3, n - 2, n, n - 2, n + 1, n)
        triangles.push(n - 2, n - 1, n + 1, n - 1, n + 2, n + 1)
      }
    }
  }

  // See docs/landmarks.md, shore polygons 4197 and 4198. Offset from the
  // mapped coast, leaving the sand open below the patchy wrack line.
  const west = -23.7099, east = -23.6866
  const length = (east - west) * 45400
  for (let section = -1; section <= 6; section++) {
    const rocky = section < 0 || section === 6
    points.length = colors.length = triangles.length = 0
    for (let i = 0; i < 30; i++) {
      // Separate seed per patch so a road cut in one race cannot rearrange
      // the rest of the beach when the player changes circuits.
      seed = 4187 + (section * 30 + i) * 137
      const d = (section + (i + random()) / 30) * length / 6
      const lon = west + d / 45400
      if (lon > -23.6848) break // Leave room for sand pocket 4199.
      const j = coastline.findIndex(([lo]) => lo >= lon)
      const a = coastline[j - 1], b = coastline[j]
      const slope = (a[1] - b[1]) * 111500 / ((b[0] - a[0]) * 45400)
      const x = (lon - track.lon) * 45400
      const z = (track.lat - a[1]) * 111500 + slope * (lon - a[0]) * 45400
      const width = Math.max(0, z - land.shoreline(x))
      const wrack = !rocky && random() < .42
      const offset = rocky ? 4 + 11 * random() : wrack
        ? -width * (.24 + .12 * Math.sin(d * .097) + .42 * random() ** 3)
        : 1 + 8 * random() - 18 * random() ** 4
      const centre = z + offset
      // Both clearances fit inside the local road and water search radii.
      if (land.nearbyRoad(x, centre) < track.width / 2 + 16 || land.nearbyRiver(x, centre) < 21) continue

      const count = 3 + Math.floor((wrack ? 42 : 23) * random() ** 1.5)
      const spread = 1 + 5 * random()
      const bend = random() - .5
      for (let k = 0; k < count; k++) {
        const along = (random() * 2 - 1) * spread
        const cross = (random() - .5) * (wrack ? 1.1 : 4.8)
        const px = x + along
        const pz = centre + along * slope + cross + bend * Math.sin(along)
        const y = land.height(px, pz)
        if (y < .57 || y > 4.6 || land.wet(px, pz) || land.inYard(px, pz)) continue
        if (field?.occupied(px,pz,3)) continue
        if (wrack) weed(px, pz, Math.atan(slope) + (random() - .5) * 1.35)
        else stone(px, y, pz, .065 + (rocky ? 1.06 : .29) * random() ** 2)
      }
    }
    if (!points.length) continue
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    geometry.setAttribute('color', new THREE.Uint16BufferAttribute(colors, 3, true))
    geometry.setIndex(triangles)
    const mesh = new THREE.Mesh(geometry, rocky ? material : shingle)
    mesh.name = rocky ? 'Sæbólsvík | rocky margin' : 'Sæbólsvík | wrack and shingle'
    if (rocky) {
      parts.push(mesh)
      continue
    }
    // At long range, only the larger flank rocks need to remain visible.
    geometry.computeBoundingSphere()
    const bounds = geometry.boundingSphere!
    const patch = new THREE.LOD()
    // Opposite translations keep vertices in the same world coordinates
    // as cameraPosition in the fade, with no extra attributes.
    patch.position.copy(bounds.center)
    mesh.position.copy(bounds.center).negate()
    patch.addLevel(mesh, 0)
    patch.addLevel(new THREE.Object3D(), shingleRange + bounds.radius)
    parts.push(patch)
  }
  return parts
}
