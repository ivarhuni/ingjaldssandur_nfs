import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Vector3 } from 'three'
import type { SkyLight } from './sky'
import { drain, type Steps } from './steps'

// Display-space tones shared by the ground and the buried road edge.
export const packedStone: Record<SkyLight, Vector3> = {
  day: new Vector3(.548,.535,.502),
  sunset: new Vector3(.468,.389,.365),
  rain: new Vector3(.282,.323,.357),
  aurora: new Vector3(.337,.369,.411),
}

// Replace just the moisture channel of the High road's aggregate. Rotated,
// integer lattice vectors close the print on both axes without the square
// patches of a single interpolated grid. Bake once, before the GPU builds
// the mip chain. Tyre dust keeps the original grains and signed slopes.
export function* siltPrint(source: Uint8Array<ArrayBuffer>, side: number): Steps<Uint8Array<ArrayBuffer>> {
  const data = source.slice()
  const ease = (t: number) => t * t * (3 - 2 * t)
  function layer(x: number, y: number, a: number, b: number) {
    // A shift by one tile moves by (a,b) or (-b,a) lattice cells.
    const u = (x * a - y * b) / side, v = (x * b + y * a) / side
    const i = Math.floor(u), j = Math.floor(v)
    const dx = ease(u - i), dy = ease(v - j)
    const sample = (p: number, q: number) => {
      const span = a * a + b * b
      const k = ((p * a + q * b) % span + span) % span
      return source[4 * (k + a * side)] - 127.5
    }
    return (1 - dy) * ((1 - dx) * sample(i,j) + dx * sample(i+1,j))
      + dy * ((1 - dx) * sample(i,j+1) + dx * sample(i+1,j+1))
  }
  for (let y = 0; y < side; y++) {
    if (y % 8 === 0) yield
    for (let x = 0; x < side; x++) {
      const wash = .63 * layer(x,y,7,4) + .39 * layer(x,y,17,-5)
        + .24 * layer(x,y,29,19) + .124 * layer(x,y,63,-26)
      data[(x + y * side) * 4 + 3] = Math.max(0,Math.min(255,128 + wash))
    }
  }
  return data
}

const size = 512
let gravel: Uint8Array<ArrayBuffer> | undefined

// Broken chips pressed into the fines. RG holds signed slopes, B the local
// change in value (mean .477), A the exposed footprint. Both the road
// and the field edge can read this in a single filtered lookup.
function* gravelPixels(): Steps<Uint8Array<ArrayBuffer>> {
  const pixels = new Uint8Array(size * size * 4)
  let state = 0x678fb103
  const random = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = pixels[i + 1] = 128
    pixels[i + 2] = 126
  }
  // A split slab sheds groups of smaller flakes with similar orientation.
  // Leave open pockets of fines between them. The broadest sample spans
  // 8.4 metres, so even a five-texel radius reads as a substantial stone.
  let groupX = 0, groupY = 0, strike = 0
  const pieces = 17100
  for (let n = 0; n < pieces; n++) {
    if (n % 1000 === 0) yield
    if (n % 13 === 0) {
      groupX = size * random()
      groupY = size * random()
      strike = Math.PI * 2 * random()
    }
    const spread = 8 + 37 * random()
    const cx = groupX + spread * (random() - .5), cy = groupY + spread * (random() - .5)
    const angle = strike + (random() - .5) * 2.3
    const c = Math.cos(angle), s = Math.sin(angle)
    const a = 1.12 + 1.3 * random() ** 2 + 3.2 * (n / pieces) ** 9
    const b = Math.max(.62, a * (.24 + .56 * random()))
    const skew = .49 * random() - .245
    const nose = .61 + .96 * random(), heel = .7 + .98 * random()
    const tiltX = 58 * random() - 29, tiltY = 58 * random() - 29
    const cleft = .65 * (random() - .5)
    const albedo = 141 + (random() - .5) * (a > 3 ? 133 : 158)
    // Bound the rotated, sheared flake and its rim in tile space.
    const rx = 1.31 * (Math.abs(a * c + b * s * skew) + Math.abs(b * s))
    const ry = 1.31 * (Math.abs(a * s - b * c * skew) + Math.abs(b * c))
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
        const u = ((x - cx) * c + (y - cy) * s) / a
        const v = ((y - cy) * c - (x - cx) * s) / b + u * skew
        // Fracture two corners independently. Keep the opposite edge
        // straight and the fresh split face a little lighter.
        const d = Math.max(Math.abs(u), Math.abs(v), (u + v) / nose, (-u + .8 * v) / heel, .78 * u - .65 * v)
        if (d >= 1.31) continue
        const i = 4 * ((x & (size - 1)) + (y & (size - 1)) * size)
        if (d >= 1) {
          // Settle the contact rim into bare soil without drawing a
          // dark outline across a neighbour or deepening an older rim.
          if (!pixels[i + 3]) pixels[i + 2] = Math.min(pixels[i + 2], 55 + 187 * (d - 1))
          continue
        }
        const face = u - .41 * v > cleft ? 1 : -1
        const bevel = d > .73 ? 51 : 9
        pixels[i] = 128 + tiltX + bevel * (u * c - v * s) + 10 * face * c
        pixels[i + 1] = 128 + tiltY + bevel * (v * c + u * s) + 10 * face * s
        pixels[i + 2] = albedo + 14 * face + 5 * v - (d > .84 ? 15 : 0)
        pixels[i + 3] = 255
      }
    }
  }
  return pixels
}

// Share the read-only pixels, never the GPU resource or the Source that
// the stage releases between Scenic Tour stops.
export function* gravelSteps(): Steps<void> { gravel ??= yield* gravelPixels() }
export function gravelTexture(anisotropy = 4) {
  gravel ??= drain(gravelPixels())
  const texture = new DataTexture(gravel, size, size)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = anisotropy
  texture.needsUpdate = true
  return texture
}
