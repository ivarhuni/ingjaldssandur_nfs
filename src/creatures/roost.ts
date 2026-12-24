import type { Terrain } from './pasture'
import { Thermal, type Party } from './fowl'
import { lots } from './flock'
import type { Track } from '../types'

// Which birds a course has, and where. Two ravens under the steepest mountain and
// two gulls over the shore, the same ones on every lap: never nearer to the road
// than this, and never lower than that.

export const birdsAway = 170, birdsHigh = 42
const wide = 17

export function roostsOf(track: Track, terrain: Terrain, height: (x: number, z: number) => number): Party[] {
  const out: Party[] = [], random = lots(track.seed * 53 + 11), half = track.width / 2, least = birdsAway + 2 * wide
  let rise = 0, cliff: { x: number; z: number } | undefined, shore: { x: number; z: number } | undefined, near = 420
  for (let k = 0; k < 90; k++) {
    const { position: p, right } = track.at(track.length * random()), side = random() < .5 ? -1 : 1, off = side * (half + least + 130 * random())
    const x = p.x + right.x * off, z = p.z + right.z * off
    if (terrain.distance(x, z) >= least) {
      const y = terrain.height(x, z), up = terrain.height(x + right.x * side * 60, z + right.z * side * 60) - y
      if (up > rise) { rise = up; cliff = { x, z } }
    }
    const beach = terrain.shoreline(p.x), away = terrain.distance(p.x, beach)
    if (away >= least && away < near) { near = away; shore = { x: p.x, z: beach } }
  }
  if (cliff) out.push(new Thermal(height, 'raven', cliff.x, cliff.z, birdsHigh, wide, 2, track.seed * 3))
  if (shore) out.push(new Thermal(height, 'gull', shore.x, shore.z, birdsHigh, wide, 2, track.seed * 3 + 1))
  return out
}
