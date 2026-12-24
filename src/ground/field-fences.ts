import type { Frame } from '../farm-kit'
import { fence } from '../farm-fence'
import { hayAt } from '../hayfields'
import { plots } from '../hay-plots'
import type { Steps } from '../steps'
import type { terrainFor } from '../terrain-height'

// Sheep netting along the hayfields. Which sides stand is an artistic choice: a farmer mends the ones by the road
// first and lets the others go. Posts stand just outside the ditch that runs round each plot.
const between = 4.2, outside = 3.1, most = 620
const luck = (a: number, b: number) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s) }

/** Stands the fences near one course. at gives a frame on the ground, clear whether a post may stand there. */
export function* fieldFences(land: ReturnType<typeof terrainFor>, at: (x: number, z: number, yaw: number) => Frame, clear: (p: Frame) => boolean): Steps<number> {
  const east = (-23.7049 - land.track.lon) * 45400, south = (land.track.lat - 66.0572) * 111500
  const taken: [number, number][] = []
  let posts = 0
  for (const [, , , , ring] of plots) {
    const turn = Math.sign(ring.reduce((sum, [x, z], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * z }, 0))
    for (let side = 0; side < ring.length; side++) {
      const [ax, az] = ring[side], [bx, bz] = ring[(side + 1) % ring.length], dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz)
      if (length < 34 || luck(ax, bz) < .22 || posts > most) continue
      const ox = turn * dz / length * outside, oz = -turn * dx / length * outside, mx = (ax + bx) / 2, mz = (az + bz) / 2
      if (land.distance(east + mx, south + mz) > 190 + length / 2) continue
      // Two plots side by side share one fence.
      if (taken.some(([x, z]) => Math.hypot(x - mx, z - mz) < 26)) continue
      taken.push([mx, mz])
      yield
      const yaw = Math.atan2(-dz, dx), n = Math.ceil(length / between), gate = 2 + Math.floor(luck(bx, az) * (n - 4))
      let previous: Frame | null = null
      for (let i = 0; i <= n; i++) {
        const x = ax + dx * i / n + ox, z = az + dz * i / n + oz, p = at(east + x, south + z, yaw)
        if (hayAt(x - 676.46, z - 1917.8) > -1.6 || land.roadEdge(p.origin.x, p.origin.z) < 5 || land.nearbyRiver(p.origin.x, p.origin.z) < 11 ||
            land.inYard(p.origin.x, p.origin.z, 3) || land.stripOffset(p.origin.x, p.origin.z) < 40 || !clear(p)) { previous = null; continue }
        if (previous && Math.abs(previous.origin.y - p.origin.y) > 1.6) previous = null
        fence(p, previous, i === gate)
        previous = p
        posts++
      }
    }
  }
  return posts
}
