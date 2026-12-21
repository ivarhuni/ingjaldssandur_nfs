import * as THREE from 'three'
import { drain, type Steps } from './steps'

// A tile of periodic fractal noise, with independent erosion, grain and
// ridge channels. Flat fields and distant cliffs consume the same 256 KiB.
let packed: Uint8Array<ArrayBuffer> | undefined
function* paintNoise(): Steps<Uint8Array<ArrayBuffer>> {
  const size = 256
  let state = 0xf4a5309
  const random = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
  const values = Float32Array.from({ length: size * size }, random)
  const read = (x: number, y: number) => values[(x & 255) + (y & 255) * size]
  function noise(x: number, y: number, frequency: number, offset: number) {
    const a = x * frequency / size, b = y * frequency / size
    const i = a | 0, j = b | 0
    const u = a - i, v = b - j
    const x1 = (i + 1) % frequency, y1 = (j + 1) % frequency
    return (1 - v) * ((1 - u) * read(i + offset, j) + u * read(x1 + offset, j)) +
      v * ((1 - u) * read(i + offset, y1) + u * read(x1 + offset, y1))
  }
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    if (y % 16 === 0) yield
    for (let x = 0; x < size; x++) {
      const p = 4 * (x + y * size)
      let low = 0, ridge = 0, weight = .4
      for (let f = 4; f <= size; f *= 2) {
        low += noise(x, y, f, 0) * weight
        ridge += Math.abs(noise(x, y, f, 91) * 2 - 1) * weight
        weight *= .62
      }
      data[p] = Math.min(255, low * 251)
      data[p+1] = Math.min(255, ridge * 307)
      data[p+2] = read(x, y) * 255
      data[p+3] = noise(x, y, 64, 173) * 255
    }
  }
  return data
}
export const terrainNoise = () => packed ??= drain(paintNoise())
/** The same tile painted ahead, a few rows at a time. */
export function* noiseSteps(): Steps<void> { packed ??= yield* paintNoise() }

export function repeatTile(data: Uint8Array<ArrayBuffer>) {
  const tile = new THREE.DataTexture(data, 256, 256)
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping
  tile.magFilter = THREE.LinearFilter
  tile.minFilter = THREE.LinearMipMapLinearFilter
  tile.generateMipmaps = true
  tile.anisotropy = 2
  tile.needsUpdate = true
  return tile
}

// Separate lifetimes for the sky and land, one shared GPU source.
// Three keys its upload cache by source and sampling parameters.
let surface: THREE.DataTexture | undefined
export function surfaceTexture() {
  surface ??= repeatTile(terrainNoise())
  return surface.clone()
}
