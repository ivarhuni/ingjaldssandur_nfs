
import { writeFileSync } from 'node:fs'
import { tracks } from '../../src/tracks'
import { plots } from '../../src/hay-plots'
import { parcels } from '../../src/farm-parcels'
import { coastline, rivers } from '../../src/terrain-hydrography'
const at = (lon: number, lat: number) => [(lon + 23.69) * 45400, (66.04 - lat) * 111500].map(v => Math.round(v * 10) / 10)
const out: any = {
  plots: plots.map(([name, along, warmth, cut, ring]) => ({ name, along, warmth, cut, ring: ring.map(([x, z]) => [x - 676.46, z - 1917.8]) })),
  farms: parcels.map(p => ({ model: p[0], at: at(p[2], p[1]), bearing: p[3], size: [p[4], p[5]] })),
  rivers: rivers.map(r => r.map(([lon, lat]) => at(lon, lat))), coast: coastline.map(([lon, lat]) => at(lon, lat)),
  tracks: tracks.map(t => { const o = at(t.lon, t.lat); const pts: number[][] = []; for (let d = 0; d < t.length; d += 8) { const p = t.at(d).position; pts.push([Math.round((p.x + o[0]) * 10) / 10, Math.round((p.z + o[1]) * 10) / 10, Math.round(p.y * 10) / 10]) } return { id: t.id, width: t.width, length: t.length, pts } }),
}
writeFileSync(new URL('../../.studio/ground/maps/plan-input.json', import.meta.url), JSON.stringify(out))
for (const t of out.tracks) { const xs = t.pts.map((p: number[]) => p[0]), zs = t.pts.map((p: number[]) => p[1]); const q = t.pts.map((p: number[]) => p[0] + 676.46 - .32 * (p[1] + 1917.8)); console.log(t.id, t.width, Math.round(t.length), 'x', Math.min(...xs), Math.max(...xs), 'z', Math.min(...zs), Math.max(...zs), 'atlas x', Math.round(Math.min(...q)), Math.round(Math.max(...q)), 'atlas y', Math.round(Math.min(...zs) + 1917.8), Math.round(Math.max(...zs) + 1917.8)) }
