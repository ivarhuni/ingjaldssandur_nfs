// Ray-cast the game's story terrain for every Nth pixel of a title still:
// tsx scripts/title-stills/heights.ts <render.json> [step] > heights.json
// <render.json> is the per-shot JSON render.mjs writes (eye, target and the
// request's lens). Each sample gives the altitude (metres above sea), the
// distance and the bearing of the first terrain hit, or null for sky. The
// still's own buildings, plants and car are not in this model, so read
// plates and keep near objects out of any statistic.
import { readFileSync } from 'node:fs'
import { road624 } from '../../src/road-624'
import { terrainFor } from '../../src/terrain-height'

const [file, stepArg] = process.argv.slice(2)
const shot = JSON.parse(readFileSync(file, 'utf8'))
const step = Number(stepArg ?? 8)
const { width, height, frame } = shot.request
const land = terrainFor(road624)
const ground = (x: number, z: number) => land.height(x, z)
const [ex, ey, ez] = shot.eye as number[], [tx, ty, tz] = shot.target as number[]
const norm = (v: number[]) => { const l = Math.hypot(...v); return v.map(c => c / l) }
const cross = (a: number[], b: number[]) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
const fwd = norm([tx-ex, ty-ey, tz-ez])
const right = norm(cross(fwd, [0, 1, 0]))
const up = cross(right, fwd)
const tanV = Math.tan(frame.fov * Math.PI / 360), tanH = tanV * width / height
const cols = Math.floor(width / step), rows = Math.floor(height / step)
const alt: (number|null)[] = [], dist: (number|null)[] = [], bear: (number|null)[] = []
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  const px = (c + .5) * step, py = (r + .5) * step
  const nx = (2 * px / width - 1) * tanH, ny = (1 - 2 * py / height) * tanV
  const d = norm([0, 1, 2].map(i => fwd[i] + nx * right[i] + ny * up[i]))
  let t = .5, prev = 0, hit = -1
  while (t < 7000) {
    const x = ex + d[0] * t, y = ey + d[1] * t, z = ez + d[2] * t
    // Earth curvature with refraction (k = 0.13), as the data lenses used.
    if (y - t * t * (1 - .13) / (2 * 6371000) <= ground(x, z)) { hit = t; break }
    prev = t
    t += Math.max(.25, t * .004)
  }
  if (hit < 0) { alt.push(null); dist.push(null); bear.push(null); continue }
  let lo = prev, hi = hit
  for (let i = 0; i < 12; i++) {
    const m = (lo + hi) / 2, x = ex + d[0] * m, y = ey + d[1] * m, z = ez + d[2] * m
    if (y - m * m * .87 / 12742000 <= ground(x, z)) hi = m; else lo = m
  }
  const x = ex + d[0] * hi, z = ez + d[2] * hi
  alt.push(+ground(x, z).toFixed(1))
  dist.push(Math.round(Math.hypot(x - ex, z - ez)))
  bear.push(+((Math.atan2(x - ex, -(z - ez)) * 180 / Math.PI + 360) % 360).toFixed(1))
}
console.log(JSON.stringify({ id: shot.id, width, height, step, cols, rows, alt, dist, bear }))
