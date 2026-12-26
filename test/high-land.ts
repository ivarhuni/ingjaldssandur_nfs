import type { BufferGeometry } from 'three'
import { loadLand } from '../src/ground/valley-relief'
import { loadMaterials } from '../src/material-library'

// High asks for its pictures: a hill that nobody has carved, and materials that nobody unpacks.
Object.assign(globalThis, {
  document: { getElementById: () => null }, fetch: async (name: string) => new Response('RIFF....WEBP' + name),
  createImageBitmap: async (b: Blob) => { const plan = (await b.text()).includes('plan'); return { width: plan ? 1281 : 2561, height: plan ? 3122 : 3121, close() {} } },
  OffscreenCanvas: class { getContext() { return { drawImage() {}, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(4 * w * h).fill(128) }) } } },
})
await Promise.all([loadLand('land/'), loadMaterials('materials/')])
Reflect.deleteProperty(globalThis, 'document')

/** How high a drawn sheet lies over a place, below everything where there is none. water: only where it is no gravel, which the river lays over itself, and which is dry. */
export function heights(geometry: BufferGeometry, water = false) {
  const lie = water ? geometry.attributes.lie?.array : undefined
  const p = geometry.attributes.position.array, index = geometry.index!.array, bins = new Map<string, number[]>()
  for (let i = 0; i < index.length; i += 3) {
    const xs = [0, 1, 2].map(k => p[index[i + k] * 3]), zs = [0, 1, 2].map(k => p[index[i + k] * 3 + 2])
    for (let a = Math.floor(Math.min(...xs) / 8); a <= Math.max(...xs) / 8; a++) for (let b = Math.floor(Math.min(...zs) / 8); b <= Math.max(...zs) / 8; b++) {
      const key = a + ',' + b, list = bins.get(key)
      if (list) list.push(i); else bins.set(key, [i])
    }
  }
  return (x: number, z: number) => {
    let y = -Infinity
    for (const i of bins.get(Math.floor(x / 8) + ',' + Math.floor(z / 8)) ?? []) {
      const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2])
      if (!d) continue
      const u = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / d, v = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / d
      if (lie && u * lie[4 * index[i] + 2] + v * lie[4 * index[i + 1] + 2] + (1 - u - v) * lie[4 * index[i + 2] + 2] <= 0) continue
      if (u > -1e-6 && v > -1e-6 && u + v < 1 + 1e-6) y = Math.max(y, u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1])
    }
    return y
  }
}
