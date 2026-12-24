import { terrainFor } from '../../terrain-height'
import type { Track } from '../../types'
import { origin, type Land } from './course'

/** The land as it was before anybody dug, and the brook that crosses it. */
export function roadUnder(track: Track): Land {
  const land = terrainFor(track)
  return { height: (x, z) => land.height(x, z), brook: (x, z) => Math.min(60, land.riverDistance(x, z)) }
}
void origin
