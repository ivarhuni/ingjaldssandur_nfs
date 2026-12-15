import * as T from 'three'

// Immutable pixels can be reused across races. Keep each texture under
// the owning material's disposal rules when unloading a course.
const tiles = new Map<number, Uint8Array<ArrayBuffer>>()

export function farmGrain(seed: number) {
  let grain = tiles.get(seed)
  if (!grain) {
    grain = new Uint8Array(128 * 128)
    tiles.set(seed,grain)
    for (let i = 0; i < grain.length; ++i) {
      seed = Math.imul(seed, 1664525) + 1013904223 | 0
      grain[i] = seed >>> 24
    }
  }
  const map = new T.DataTexture(grain,128,128,T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}
