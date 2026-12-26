import type { Frame } from '../farm-kit'
import { fence } from '../farm-fence'
import { hayAt } from '../hayfields'
import { plots } from '../hay-plots'
import type { Steps } from '../steps'
import type { terrainFor } from '../terrain-height'

// Sheep netting along the hayfields. Which sides stand is an artistic choice: a farmer mends the ones by the road
// first and lets the others go. Posts stand just outside the ditch that runs round each plot.
const between = 4.2, outside = 3.1, most = 620, more = 520
const luck = (a: number, b: number) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s) }

/** Openings, 7 m to either side of these places (east and south in metres, like the plots): somebody rides through there on a visit, or walks with the sheep. */
const openings: readonly (readonly [number, number])[] = [[1065, 2582], [287, 1452], [292, 1289], [386, 1177], [254, 1146], [292, 1281], [292, 1294], [378, 1179], [1078, 2663], [1066, 2590], [1079, 2668], [1064, 2574], [1077, 2655], [1068, 2598], [838, 2562], [837, 2549], [837, 2537], [836, 2529], [839, 2570], [836, 2524], [417, 1258], [151, 108], [154, 98]]
const turnOf = (ring: readonly (readonly [number, number])[]) => Math.sign(ring.reduce((sum, [x, z], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * z }, 0))

/** Stands the fences near one course. at gives a frame on the ground, clear whether a post may stand there. */
export function* fieldFences(land: ReturnType<typeof terrainFor>, at: (x: number, z: number, yaw: number) => Frame, clear: (p: Frame) => boolean): Steps<number> {
  const east = (-23.7049 - land.track.lon) * 45400, south = (land.track.lat - 66.0572) * 111500
  const taken: [number, number][] = [], without = new Set(plots)
  let posts = 0
  /** One side of a field. */
  const stand = (ring: readonly (readonly [number, number])[], side: number) => {
    const [ax, az] = ring[side], [bx, bz] = ring[(side + 1) % ring.length], dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz)
    const turn = turnOf(ring), ox = turn * dz / length * outside, oz = -turn * dx / length * outside
    const yaw = Math.atan2(-dz, dx), n = Math.ceil(length / between), gate = 2 + Math.floor(luck(bx, az) * (n - 4))
    let previous: Frame | null = null
    for (let i = 0; i <= n; i++) {
      const x = ax + dx * i / n + ox, z = az + dz * i / n + oz, p = at(east + x, south + z, yaw)
      if (openings.some(([u, v]) => Math.hypot(u - x, v - z) < 7) || hayAt(x - 676.46, z - 1917.8) > -1.6 || land.roadEdge(p.origin.x, p.origin.z) < 5 || land.nearbyRiver(p.origin.x, p.origin.z) < 11 ||
          land.inYard(p.origin.x, p.origin.z, 3) || land.stripOffset(p.origin.x, p.origin.z) < 40 || !clear(p)) { previous = null; continue }
      if (previous && Math.abs(previous.origin.y - p.origin.y) > 1.6) previous = null
      fence(p, previous, i === gate)
      previous = p
      posts++
    }
  }
  for (const plot of plots) {
    const ring = plot[4]
    for (let side = 0; side < ring.length; side++) {
      const [ax, az] = ring[side], [bx, bz] = ring[(side + 1) % ring.length], length = Math.hypot(bx - ax, bz - az)
      if (length < 34 || luck(ax, bz) < .22 || posts > most) continue
      const mx = (ax + bx) / 2, mz = (az + bz) / 2
      if (land.distance(east + mx, south + mz) > 190 + length / 2) continue
      // Two plots side by side share one fence.
      if (taken.some(([x, z]) => Math.hypot(x - mx, z - mz) < 26)) continue
      taken.push([mx, mz])
      without.delete(plot)
      yield
      stand(ring, side)
    }
  }
  // The wire was used up on the fields by the sea. Each of the others near the road has one fence at least, on the side towards it: when all is white it is the only thing that says where a field lies.
  const enough = posts + more
  for (const [, , , , ring] of without) {
    if (posts > enough) break
    const sides = ring.map(([ax, az], side) => {
      const [bx, bz] = ring[(side + 1) % ring.length], mx = (ax + bx) / 2, mz = (az + bz) / 2
      return { side, mx, mz, long: Math.hypot(bx - ax, bz - az), away: land.distance(east + mx, south + mz) }
    }).filter(s => s.long > 34 && s.away < 230).sort((a, b) => a.away - b.away)
    for (const { side, mx, mz } of sides) {
      if (taken.some(([x, z]) => Math.hypot(x - mx, z - mz) < 26)) continue
      taken.push([mx, mz])
      yield
      const before = posts
      stand(ring, side)
      // By the water and by the road hardly a post finds room. Then it is the next side.
      if (posts - before > 5) break
    }
  }
  return posts
}
