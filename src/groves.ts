import type { Shrub } from './shrub-models'
import { terrainFor } from './terrain-height'
import { surveyRoads } from './tracks'
import type { Track } from './types'

// The trees of the valley, each where it was planted: for whoever draws them
// (shrubs.ts), runs into them (crash-stands.ts) or looks for a way (way-map.ts).

/** Places where somebody planted trees, or never cut them: kind, latitude, longitude, how many, metres along and across, the way the row runs, height. */
const groves: readonly (readonly [Shrub, number, number, number, number, number, number, number])[] = [
  ['birch', 66.02862, -23.68255, 40, 46, 15, .35, 1.9],    // above Hraun, in the lee of the slope
  ['birch', 66.04655, -23.69795, 30, 36, 13, 1.2, 1.75],   // Ástún
  ['birch', 66.03555, -23.68265, 26, 32, 12, .2, 1.7],     // up behind the sheep sheds at Brekka
  ['spruce', 66.04168, -23.70082, 14, 32, 2.4, 1.5, 5.6],  // Vonarland
  ['spruce', 66.05632, -23.70412, 12, 27, 2.2, .5, 5],     // the southern houses at Sæból
  // Woods of the farmers' own planting, each beside a bend that some course goes through.
  ['birch', 66.03739, -23.68573, 30, 34, 14, .9, 1.8],
  ['birch', 66.04381, -23.70252, 24, 30, 12, 1.9, 1.6],
  ['birch', 66.02578, -23.68254, 32, 36, 14, .3, 1.8],
  ['birch', 66.04551, -23.69382, 24, 30, 12, .7, 1.7],
  ['birch', 66.05349, -23.70670, 26, 32, 13, 1.4, 1.6],
  ['birch', 66.04427, -23.68176, 28, 34, 13, 2.2, 1.75],
  ['birch', 66.01811, -23.67845, 34, 40, 15, 1.1, 1.9],
  ['spruce', 66.05561, -23.68987, 14, 32, 2.4, .8, 4.6],
  ['rowan', 66.05619, -23.69933, 5, 18, 3, .3, 1.3],
  ['rowan', 66.04078, -23.69684, 5, 18, 3, .3, 1.3],
  // Every farm has its rowans, red with berries before the first night of frost.
  ['rowan', 66.02842, -23.68330, 4, 15, 3, .35, 1.25],
  ['rowan', 66.04632, -23.69830, 4, 15, 3, 1.2, 1.2],
  ['rowan', 66.03538, -23.68330, 5, 18, 3, .2, 1.3],
  ['rowan', 66.04190, -23.70040, 4, 14, 3, 1.5, 1.2],
  ['rowan', 66.05612, -23.70360, 4, 15, 3, .5, 1.15],
]
/** What a car can run into: how thick its foot and how high its crown is, for its size. */
export const trees: Readonly<Partial<Record<Shrub, readonly [foot: number, high: number]>>> = { birch: [.16, 2.67], spruce: [.16, .97], rowan: [.16, 3.12] }
export interface Tree { readonly kind: Shrub, readonly x: number, readonly z: number, /** a number of its own below 1 */ readonly lot: number, readonly size: number, readonly foot: number, readonly high: number }

const known = new WeakMap<Track, readonly Tree[]>()
export function groveTrees(track: Track): readonly Tree[] {
  let list = known.get(track)
  if (!list) known.set(track, list = plant(track))
  return list
}
/** Metres to the middle of the nearest farm track. */
function toLane(track: Track) {
  const lines = surveyRoads.map(line => line.map(([lon, lat]) => [(lon - track.lon) * 45400, (track.lat - lat) * 111500] as const))
  return (x: number, z: number) => {
    let least = Infinity
    for (const line of lines) for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
      least = Math.min(least, Math.hypot(x - ax - dx * t, z - az - dz * t))
    }
    return least
  }
}
function plant(track: Track) {
  const lane = toLane(track), land = terrainFor(track), river = land.streams[0]?.width ?? 5, list: Tree[] = []
  for (const [g, [kind, lat, lon, count, along, across, way, size]] of groves.entries()) {
    const x = (lon - track.lon) * 45400, z = (track.lat - lat) * 111500, c = Math.cos(way), s = Math.sin(way), [foot, high] = trees[kind]!
    for (let k = 0; k < count; k++) {
      const u = ((k + .5) / count - .5) * along, wild = kind === 'birch', a = wild ? u + 2.4 * Math.sin(k * 4.7 + g) : u + .4 * Math.sin(k * 5.1), b = (wild ? across : across * .5) * (((k * .618 + .3) % 1) - .5)
      const px = x + a * c - b * s, pz = z + a * s + b * c
      // A tree keeps out of the way of cars that have left the road.
      if (land.nearbyRoad(px, pz) < 13 || land.nearbyRiver(px, pz) < river + 3 || lane(px, pz) < 5) continue
      const tall = size * (.72 + .5 * ((k * .5698 + .2) % 1))
      list.push({ kind, x: px, z: pz, lot: .04 + .92 * ((k * .7548 + g * .31) % 1), size: tall, foot: foot * tall, high: high * tall })
    }
  }
  return list
}
