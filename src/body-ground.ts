import { DataTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, LinearFilter, LinearMipmapLinearFilter, MathUtils } from 'three'
import { activeGraphics } from './graphics'
import type { Tune } from './types'

interface Axle {
  x: number
  z: number
  width: number
  radius: number
}

/** Where a vehicle meets the ground, in metres, and the colour of the strips below its sills. */
export interface Stands { width: number, length: number, front: Axle, rear: Axle, sill?: Tune['accent'] }

// The wide rear tyres on the Masseys sit far outside the narrow chassis.
// Bake each axle into the shadow map under the body.
function contact(x: number, z: number, axle: Axle) {
  const u = (x - axle.x) / (axle.width * 0.56 + 0.085)
  const v = (z - axle.z) / (0.119 + axle.radius * 0.37)
  const d = u * u + v * v
  return 0.96 / (1 + d * d)
}

// A loaded tyre has a short flat patch across the tread. The sidewall and
// curved rubber above it block light over a larger, much softer footprint.
function tread(x: number, z: number, axle: Axle) {
  const dx = x - axle.x, dz = z - axle.z
  const u = dx / (.5 * axle.width + .019), v = dz / (.052 + .29 * axle.radius)
  const core = u * u * u * u + v * v
  const s = dx / (.54 * axle.width + .123), t = dz / (.12 + .52 * axle.radius)
  const shoulder = s * s + t * t
  return 1 - (1 - .99 / (1 + core * core)) * (1 - .88 / (1 + shoulder * shoulder))
}

export function addGround(root: Group, width: number, length: number, tune: Tune, front: Axle, rear: Axle) {
  const high = activeGraphics().shader === 'high'
  const footprint = high ? tread : contact
  const w = high ? 144 : 96, h = high ? 240 : 160
  const span = Math.max(width * 1.8, 2 * rear.x + rear.width + 0.86)
  const depth = length * 1.4
  const pixels = new Uint8Array(w * h * 4)
  for (let row = 0; row < h; row++) {
    // Both sides have the same wheel offsets. Bake only one half.
    for (let col = 0; col < w / 2; col++) {
      const lateral = Math.abs((col + .5) / w - .5) * span
      // The rotated plane's first row is at the positive Z (rear) end.
      const along = (.5 - (row + .5) / h) * depth
      const x = lateral * 2 / width
      const z = Math.abs(along) * 2 / length
      const tyres = Math.max(footprint(lateral, along, front), footprint(lateral, along, rear))
      const edge = Math.pow(x ** 6 + (z / .95) ** 6, 1 / 6)
      // The normalized footprint stretches along the longer body axis.
      // Pull its soft edge in at both bumpers so it stays close to the car.
      const shadow = high
        ? 1 - (1 - .95 / (1 + Math.exp((edge - .995) * 33))) *
          (1 - .73 / (1 + Math.exp((edge - 1.155 + .09 * z * z) * 11)))
        : .94 / (1 + Math.exp((edge - 1.02) * 16))
      const fade = high ? MathUtils.smoothstep(Math.min(span / 2 - lateral, depth / 2 - Math.abs(along)), .025, .23) : 1
      const i = (row * w + col) * 4
      const j = (row * w + w - col - 1) * 4
      // Shadow only. The sill strips used to paint their colour here as well: an
      // unlit patch that lay on sunlit grass and snow like a red smear.
      pixels[i + 3] = pixels[j + 3] = (1 - (1 - shadow) * (1 - tyres)) * fade * 255
    }
  }
  const map = new DataTexture(pixels, w, h)
  map.colorSpace = SRGBColorSpace
  map.magFilter = LinearFilter
  map.minFilter = high ? LinearMipmapLinearFilter : LinearFilter
  map.generateMipmaps = high
  map.needsUpdate = true
  const mat = new MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false })
  const shadow = new Mesh(new PlaneGeometry(span, depth), mat)
  shadow.name = 'Tyre shadows and sill light'
  // A floor that mirrors draws these itself (barn-room.ts).
  shadow.userData.stands = { width, length, front, rear, sill: tune.neon ? tune.accent : undefined } satisfies Stands
  shadow.position.y = .022
  shadow.rotation.x = -Math.PI / 2
  shadow.renderOrder = -2
  root.add(shadow)
  // Water leaves the same patch that casts the tyre shadow.
  return {front:front.z, rear:rear.z, radius:rear.radius, rearTyre:rear}
}
