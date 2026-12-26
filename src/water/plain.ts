import { MathUtils } from 'three'
import { film, type Banks } from './level'

const { smoothstep } = MathUtils

/** The rivers as Medium and Low draw them: a middle and two rims at each point of the line. rapids: how lively, how sheltered, where the waterline lies, how deep in its gully. */
export type Plain = { positions: number[], uv: number[], rapids: number[], indices: number[] }

function build(land: Banks): Plain {
  const positions: number[] = [], uv: number[] = [], rapids: number[] = [], indices: number[] = []
  const descent = !!land.runway.continuation
  for (const { points, width: usual, brook, line } of land.streams) {
    // Two long triangles across the full channel shear the flow map at
    // bends, particularly under the bridge. Keep a vertex on the survey
    // line and interpolate the two banks separately.
    const last = points.length - 1
    const tangents = points.map((_,i) => {
      const a = points[Math.max(0,i-1)], b = points[Math.min(last,i+1)]
      const u = points[Math.max(0,i-2)], v = points[Math.min(last,i+2)]
      const dx = b.x - a.x + .32 * (v.x - u.x), dz = b.z - a.z + .32 * (v.z - u.z)
      const span = Math.hypot(dx,dz) || 1
      return { x: dx / span, z: dz / span }
    })
    let travel = 0, previous = 0, far = 0
    for (let i = 0; i < points.length; i++) {
      const p = points[i], a = points[Math.max(0,i-1)], width = p.width ?? usual
      const u = points[Math.max(0,i-2)], v = points[Math.min(last,i+2)]
      const nx = -tangents[i].z, nz = tangents[i].x
      const grade = (v.y - u.y) / Math.max(.1, Math.hypot(v.x - u.x,v.z - u.z))
      const level = p.y + film
      // Find the pinch between steep banks without encoding a particular
      // bridge in the material. A road fill occluding the centre is dry.
      const across = (d: number) => land.height(p.x + nx * d,p.z + nz * d)
      const high = Math.min(across(-width * .72),across(width * .72)) - level
      const narrow = smoothstep(high,-.25,1.9)
      const shelter = smoothstep(high,1.05,3.6)
      const bend = Math.abs((p.x-u.x) * (v.z-p.z) - (p.z-u.z) * (v.x-p.x))
                 / Math.max(.1, Math.hypot(p.x-u.x,p.z-u.z) * Math.hypot(v.x-p.x,v.z-p.z))
      const energy = Math.min(1,smoothstep(grade,.007,.085) + narrow + bend * 1.22)
      // Integrate travel time once. Foam accelerates through the narrows
      // without sliding apart as the simulation clock grows.
      const step = Math.hypot(p.x-a.x,p.z-a.z)
      far += step
      travel += step * (1 - .21 * (energy + previous))
      previous = energy
      // The upper branch over Ástún crosses exposed rock. Its wet width
      // tapers into the incision (water/level.ts).
      const gully = brook ? smoothstep(p.y,18,55) : 0
      const reach = line.reach(far)
      // Stop the inner bank just short of crossing a neighbouring section.
      // A folded triangle otherwise reverses the current at tight turns.
      let left = -reach, right = reach
      for (let j = i - 1; j <= i + 1; j += 2) {
        if (j < 0 || j > last) continue
        const q = points[j], t = tangents[j]
        const cross = nx * t.x + nz * t.z
        if (Math.abs(cross) < .001) continue
        const limit = .9 * ((q.x-p.x) * t.x + (q.z-p.z) * t.z) / cross
        if (limit < 0) left = Math.max(left,limit)
        else right = Math.min(right,limit)
      }
      const index = positions.length / 3
      for (const offset of [left,0,right]) {
        const x = p.x + nx * offset, z = p.z + nz * offset
        // Bury the upstream cap and any exposed outer edge. Tuck the
        // downstream end below even the trough of a passing wave.
        let y = level
        if (!i || i === last || offset) y = Math.min(y,land.height(x,z) - .12)
        if (p.y === 0) y = level - .44 * smoothstep(land.shoreline(x) - z,-3,10)
        positions.push(x,y,z)
        uv.push(offset / reach,travel)
        // The ribbon extends into the bank. Find the visible waterline on
        // each side once, so the foam can follow the actual narrows without
        // a depth texture or a second render pass. Zero marks the centre.
        let edge = 0
        if (descent && offset && p.y > 0) {
          let lo = 0, hi = 1
          for (let j = 0; j < 6; j++) {
            const t = (lo + hi) * .5
            if (across(t * offset) < level + (y - level) * t) lo = t
            else hi = t
          }
          edge = 1 / Math.max(.32,(lo + hi) * .5)
        }
        rapids.push(energy,shelter,edge,gully)
      }
      if (i) {
        const a = index - 3
        indices.push(a,a+1,index, index,a+1,index+1, a+1,a+2,index+1, index+1,a+2,index+2)
      }
    }
  }
  return { positions, uv, rapids, indices }
}

const kept = new WeakMap<Banks, Plain>()
/** Built once: the mesh and whoever asks where the water is (drawn.ts) read the same triangles. */
export function plainSheet(land: Banks) {
  let sheet = kept.get(land)
  if (!sheet) kept.set(land, sheet = build(land))
  return sheet
}
