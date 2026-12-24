import * as THREE from 'three'
import { drain, type Steps } from '../steps'

let kept: THREE.DataTexture | undefined
/** Four smooth periodic fields, 16 bits so heights built on them stay smooth. */
export const slowNoise = () => kept ?? drain(noiseSteps())
/** Works them out a step at a time, for a menu that is on the screen. */
export function* noiseSteps(): Steps<THREE.DataTexture> {
  if (kept) return kept
  const n = 256, data = new Uint16Array(n * n * 4)
  let state = 0x51ab37
  const random = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296 }
  const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10)
  for (let c = 0; c < 4; c++) {
    const sum = new Float32Array(n * n)
    let weight = 1
    for (const cells of [16, 32, 64, 128]) {
      const grid = Float32Array.from({length: cells * cells}, random), step = n / cells
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        if (!x && !(y & 63)) yield
        const i = Math.floor(x / step), j = Math.floor(y / step), u = ease(x / step - i), v = ease(y / step - j)
        const at = (a: number, b: number) => grid[a % cells + (b % cells) * cells]
        sum[x + y * n] += weight * ((at(i,j) * (1-u) + at(i+1,j) * u) * (1-v) + (at(i,j+1) * (1-u) + at(i+1,j+1) * u) * v - .5)
      }
      weight *= .5
    }
    for (let i = 0; i < n * n; i++) data[4 * i + c] = THREE.DataUtils.toHalfFloat(.5 + .62 * sum[i])
  }
  const map = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return kept = map
}

let swell: THREE.DataTexture | undefined
/** Lumps with their own slopes: r height about 0, g and b its rise per tile across and down, a a second field. Smaller sizes average to flat ground by themselves. */
export function swellMap() {
  if (swell) return swell
  const from = slowNoise().image.data as Uint16Array, n = 256, data = new Uint16Array(n * n * 4)
  const read = (x: number, y: number) => THREE.DataUtils.fromHalfFloat(from[4 * ((x & 255) + ((y & 255) << 8))])
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = 4 * (x + y * n), half = THREE.DataUtils.toHalfFloat
    data[i] = half(read(x, y) - .5)
    data[i + 1] = half((read(x + 1, y) - read(x - 1, y)) * n / 2)
    data[i + 2] = half((read(x, y + 1) - read(x, y - 1)) * n / 2)
    data[i + 3] = from[i + 2]
  }
  const map = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 8
  map.needsUpdate = true
  return swell = map
}
