import { openGround } from './open-contact'
import { landAt } from './terrain-height'
import { rememberedGround } from './toy-bodies'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'

// The height of whatever a loose thing would come down on along a piece of a
// course: gravel on the road, grass beside it. The land runs below the road, so
// land.height alone would let a bale sink in to its middle.

const step = 2
/** Heights between two lap stations, asked for once a cell and then remembered. Elsewhere it is the land. */
export function roadGround(track: Track, from: number, to: number) {
  const n = Math.ceil((to - from) / step) + 1, at = makeTrackFrame(), L = track.length, land = landAt(track)
  const p = new Float64Array(n * 8)
  for (let i = 0; i < n; i++) {
    track.at((((from + i * step) % L) + L) % L, at)
    const flat = Math.hypot(at.forward.x, at.forward.z)
    p.set([at.position.x, at.position.y, at.position.z, at.right.x, at.right.z, at.forward.x / flat, at.forward.z / flat, at.forward.y / flat], i * 8)
  }
  const wide = (track.width / 2 + 2.4) ** 2
  return rememberedGround((x, z) => {
    let best = Infinity, k = 0
    for (let i = 0; i < n; i++) {
      const dx = x - p[i * 8], dz = z - p[i * 8 + 2], d = dx * dx + dz * dz
      if (d < best) { best = d; k = i }
    }
    if (best > wide + step * step) return land.height(x, z)
    const o = k * 8, dx = x - p[o], dz = z - p[o + 2], along = dx * p[o + 5] + dz * p[o + 6], across = dx * p[o + 3] + dz * p[o + 4]
    return openGround(track, from + k * step + along, across, x, z, p[o + 1] + along * p[o + 7])
  }, .6)
}
