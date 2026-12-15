import { MathUtils, Vector3 } from 'three'
import centres from './data/road-624.json'
import { approach, bridge, deckHalfLength, descentLength, lowerHairpin, roadWidth, runout } from './descent'
import { elevation } from './elevation'
import { tr } from './i18n'
import type { Track, TrackFrame } from './types'

// Adapted IS 50V Samgöngur, Náttúrufræðistofnun and Vegagerðin, CC BY 4.0.
// See production/road-624.md. Each row holds the projected station relative
// to the grid, then east and south in the same local frame as Brekka.
const lat = 66.0346, lon = -23.6845
const spacing = 2
const start = -approach - 20
const end = descentLength + runout + 20
const count = (end - start) / spacing + 1
const index = (distance: number) => (distance - start) / spacing

// Even spacing gives the same smoothing radius on long straights and in
// tightly sampled corners. The extra survey at either end supports the filter.
function smooth(input: Float64Array, sigma: number) {
  const output = new Float64Array(count)
  const n = Math.ceil(3 * sigma / spacing)
  const kernel = Array.from({ length: n + 1 }, (_, i) => Math.exp(-.5 * (i * spacing / sigma) ** 2))
  let total = 1
  for (let i = 1; i <= n; ++i) total += 2 * kernel[i]
  for (let i = 0; i < count; ++i) {
    let sum = input[i]
    for (let j = 1; j <= n; ++j) {
      const left = i-j < 0 ? 2 * input[0] - input[j-i] : input[i-j]
      const right = i+j >= count ? 2 * input[count-1] - input[2*count-2-i-j] : input[i+j]
      sum += kernel[j] * (left + right)
    }
    output[i] = sum / total
  }
  return output
}

function alignment() {
  const x = new Float64Array(count), z = new Float64Array(count)
  for (let i = 0, j = 0; i < count; ++i) {
    const s = start + spacing * i
    while (centres[j+1][0] < s) ++j
    const a = centres[j], b = centres[j+1]
    const u = (s - a[0]) / (b[0] - a[0])
    x[i] = a[1] + u * (b[1] - a[1])
    z[i] = a[2] + u * (b[2] - a[2])
  }
  // Give the lower hairpin and the Hraun turn room for both shoulders.
  // Ease the racing line outwards along its own normal, keeping the close
  // switchback legs distinct. These small offsets are track design.
  const sx = smooth(x, 7), sz = smooth(z, 7)
  x.set(sx)
  z.set(sz)
  for (const [bend, shift] of [[lowerHairpin, 4], [6236, -2.5]]) {
    for (let i = index(bend - 54); i <= index(bend + 54); ++i) {
      const d = Math.abs(start + spacing * i - bend)
      const t = Math.max(0, (d - 14) / 40)
      const dx = sx[i+1] - sx[i-1], dz = sz[i+1] - sz[i-1]
      const k = shift * (1 - t*t*(3 - 2*t)) / Math.hypot(dx,dz)
      x[i] -= k * dz
      z[i] += k * dx
    }
  }
  const east = smooth(x, 2.5), south = smooth(z, 2.5)
  const arc = new Float64Array(count)
  for (let i = 1; i < count; ++i) {
    arc[i] = arc[i-1] + Math.hypot(east[i]-east[i-1], south[i]-south[i-1])
  }

  // Redistribute the metres lost in rounding the switchbacks. Keep the
  // timing lines and bridge fixed, and preserve horizontal survey distance.
  let first = 0
  const anchors = [0, 3600, 4150, bridge, 6400, descentLength, end]
  for (const station of anchors) {
    const last = index(station)
    for (let i = first, j = first; i < last; ++i) {
      const d = arc[first] + (arc[last] - arc[first]) * (i - first) / (last - first)
      while (arc[j+1] < d) ++j
      const u = (d - arc[j]) / (arc[j+1] - arc[j])
      x[i] = east[j] + u * (east[j+1]-east[j])
      z[i] = south[j] + u * (south[j+1]-south[j])
    }
    first = last
  }
  x[count-1] = east[count-1]
  z[count-1] = south[count-1]

  // Bridge 788 fixes the crossing over Áin, 25 m west of the stream vector.
  // The flat deck height and connecting earthworks are artistic grading.
  const deckX = (-23.6841305426 - lon) * 45400, deckZ = (lat - 66.0324662757) * 111500
  const samples = new Float64Array(count)
  const blend = (d: number) => {
    const t = Math.max(0, Math.min(1, (Math.abs(d) - 10) / 60))
    return 1 - t * t * (3 - 2 * t)
  }
  for (let i = 0; i < count; ++i) {
    const d = start + spacing * i - bridge
    const weight = blend(d)
    x[i] += weight * (deckX - .997 * d - x[i])
    z[i] += weight * (deckZ - .077 * d - z[i])
    samples[i] = elevation(lat - z[i] / 111500, lon + x[i] / 45400) + .27
  }
  // Keep the sustained steep stretches, attenuating short DEM artefacts only.
  const y = smooth(samples, 18)
  for (let i = 0; i < count; ++i) y[i] += blend(start + spacing * i - bridge) * (31.3 - y[i])
  return { x, y, z }
}

// Uniform cubic B-spline, evaluated with its first and second derivatives.
// All three coordinates share one polynomial parameter. No looping or search.
const path = alignment()
function at(distance: number, out?: TrackFrame): TrackFrame {
  const u = index(Math.min(descentLength + runout, Math.max(-approach, distance)))
  const i = Math.floor(u), t = u - i
  if (!out) out = { position: new Vector3(), forward: new Vector3(), right: new Vector3(), curvature: 0 }
  const { position, forward, right } = out
  let ddx = 0, ddz = 0
  for (let axis = 0; axis < 3; ++axis) {
    const values = axis === 0 ? path.x : axis === 1 ? path.y : path.z
    const p = values[i-1], q = values[i], r = values[i+1], s = values[i+2]
    const a = (p + 4*q + r) / 6, b = (r-p) / 2
    const c = (p + r) / 2 - q, d = (s - p + 3*(q-r)) / 6
    position.setComponent(axis, a + t * (b + t * (c + t * d)))
    forward.setComponent(axis, b + t * (2*c + 3*d*t))
    if (axis === 0) ddx = 2*c + 6*d*t
    if (axis === 2) ddz = 2*c + 6*d*t
  }
  const { x, z } = forward
  // Signed horizontal turning rate per metre, positive to the right.
  const h2 = x*x + z*z
  out.curvature = (x*ddz - z*ddx) / (h2 * Math.sqrt(h2))
  right.set(-z, 0, x).normalize()
  forward.normalize()
  return out
}

export const road624: Track = {
  id: 'road-624', name: 'Sandsheiði', title: tr('Road 624', 'Vegur 624'), lat, lon,
  description: tr('Cut down the gravel switchbacks, cross Áin and race past the airstrip towards Sæból.',
    'Þræddu beygjurnar niður heiðina. Þegar Áin er að baki tekur við sprettur fram hjá flugvellinum að Sæbóli.'),
  difficulty: 3, laps: 1, length: descentLength, width: roadWidth, seed: 624, theme: 'pass', at,
}

const deck = road624.at(bridge)

// The central span is straight and level. Project the actual contact, so
// angled treads and two wheels crossing in the same frame keep their timing.
// Ease the loose material into the compacted joint over the last metre.
export function bridgeGravel(x: number, z: number) {
  const dx = x - deck.position.x, dz = z - deck.position.z
  if (Math.abs(dx) > 8 || Math.abs(dz) > 8) return 1
  if (Math.abs(dx * deck.right.x + dz * deck.right.z) > 2.25) return 1
  const along = Math.abs(dx * deck.forward.x + dz * deck.forward.z)
  return MathUtils.smoothstep(along, deckHalfLength, deckHalfLength + 1)
}
