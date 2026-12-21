import type { Track } from './types'

// A circuit's outline for a minimap, sampled every 4 m. SVG coordinates
// follow the circuits' east and south axes. The solo HUD and the split
// screen's shared map draw the same outline (src/hud.ts, src/split-hud.ts).
export function courseOutline(track:Track, span:readonly [number,number]=[200,163], centre:readonly [number,number]=[118,99]) {
  const count = Math.ceil(track.length / 4)
  const step = track.length / count
  const samples = Array.from({ length: count }, (_, i) => track.at(i * step))
  const x = samples.map(p => p.position.x)
  const z = samples.map(p => p.position.z)
  const west = Math.min(...x), east = Math.max(...x)
  const north = Math.min(...z), south = Math.max(...z)
  const scale = Math.min(span[0] / (east - west), span[1] / (south - north))
  const map = (x: number, z: number) =>
    (centre[0] + scale * (x - (west + east) / 2)).toFixed(2) + ' ' +
    (centre[1] + scale * (z - (north + south) / 2)).toFixed(2)
  const path = 'M' + samples.map(p => map(p.position.x, p.position.z)).join('L') + 'Z'
  return { samples, step, map, path, start: map(x[0], z[0]) }
}
