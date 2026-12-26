import { strict as assert } from 'node:assert'
import test from 'node:test'
import { homeWalls } from '../src/farm-life'
import { parcels } from '../src/farm-parcels'
import { plots } from '../src/hay-plots'
import { road624 } from '../src/road-624'
import { sheepWay } from '../src/shepherd-land'
import { terrainFor } from '../src/terrain-height'
import { trailRoutes } from '../src/trailride-drive'

test('no old wall lies in a hayfield, in water or in the way of the quad, the six-wheeler and the flock', () => {
  const land = terrainFor(road624), east = (-23.7049 - road624.lon) * 45400, south = (road624.lat - 66.0572) * 111500
  const ways = [...Object.values(trailRoutes).map(r => r.path), sheepWay]
  let asked = 0
  for (const [id, line] of Object.entries(homeWalls)) {
    const [, lat, lon, bearing] = parcels.find(([kind]) => kind === id)!, turn = (180 - bearing) * Math.PI / 180, c = Math.cos(turn), s = Math.sin(turn)
    const at = ([x, z]: readonly [number, number]) => ({ x: (lon - road624.lon) * 45400 + c * x + s * z, z: (road624.lat - lat) * 111500 - s * x + c * z })
    for (let i = 1; i < line.length; i++) for (let u = 0; u <= 1; u += .05) {
      const a = at(line[i - 1]), b = at(line[i]), x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u, where = id + ' ' + x.toFixed(0) + ' ' + z.toFixed(0)
      for (const [name, , , , ring] of plots) {
        let inside = false, near = 1e9
        ring.forEach(([ax, az], k) => {
          const [bx, bz] = ring[(k + 1) % ring.length], px = x - east, pz = z - south, dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)))
          near = Math.min(near, Math.hypot(px - ax - dx * t, pz - az - dz * t))
          if (az > pz !== bz > pz && px < ax + dx * (pz - az) / dz) inside = !inside
        })
        // The wall bows .7 m and is a metre thick, and the ditch round a field is two metres wide.
        assert.ok(!inside && near > 3.5, where + ' is ' + (inside ? 'in ' : near.toFixed(1) + ' m from ') + name)
      }
      assert.ok(land.nearbyRiver(x, z) > 12 && land.roadEdge(x, z) > 8, where)
      for (const way of ways) for (const p of way) assert.ok(Math.hypot(p.x - x, p.z - z) > 4.5, where + ' stands in the way')
      asked++
    }
  }
  assert.ok(asked > 180, String(asked))
})
