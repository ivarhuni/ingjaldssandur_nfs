import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { drain, type Steps } from './steps'

// One periodic tile for the whole water mesh. Integer wave vectors close at
// the boundaries, so the normal, height and curvature can all be mipmapped.
// The shader advects different bands of this spectrum at different speeds.
const size = 256
let cached: Uint8Array<ArrayBuffer> | undefined

function* spectrum(): Steps<Uint8Array<ArrayBuffer>> {
  const field = new Float32Array(size * size * 4)
  const sine = Float32Array.from({ length: size }, (_, i) => Math.sin(i * Math.PI * 2 / size))
  let seed = 624
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  // Broad swells are more directional than the short, crossing wavelets.
  // Give each octave similar slope energy, with progressively less height.
  for (let n = 0; n < 64; ++n) {
    if (n % 3 === 0) yield
    const frequency = 4 * 2 ** ((n + random()) / 16)
    const angle = (random() - .5) * (1.32 + n * .024)
    const u = Math.round(frequency * Math.sin(angle))
    const v = Math.round(frequency * Math.cos(angle))
    const k = Math.hypot(u, v), phase = Math.floor(random() * size)
    const inv = 1 / k
    for (let y = 0, i = 0; y < size; ++y) {
      let p = phase + v * y
      for (let x = 0; x < size; ++x, p += u, i += 4) {
        const height = sine[(p + size / 4) & (size - 1)]
        const slope = sine[p & (size - 1)] * inv
        field[i] += u * slope
        field[i + 1] += v * slope
        field[i + 2] += height * inv
        field[i + 3] += height * k
      }
    }
  }
  // Encode signed slopes, elevation and negative Laplacian. High curvature
  // at a positive elevation gives us the tops that can carry whitecaps.
  const gains = [12, 7, 57, .24]
  yield
  const pixels = new Uint8Array(field.length)
  for (let i = 0; i < field.length; i++) {
    pixels[i] = Math.min(255, Math.max(0, 128 + Math.round(field[i] * gains[i & 3])))
  }
  return pixels
}

export function* waveSteps(): Steps<void> { cached ??= yield* spectrum() }
export function waveSpectrum() {
  const map = new DataTexture(cached ??= drain(spectrum()), size, size)
  map.name = 'Sæbólsvík · wind waves'
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
