import { strict as assert } from 'node:assert'
import test from 'node:test'
import { FarmKit } from '../src/farm-kit'
import { cars, makeTune } from '../src/cars'
import { drivingSurface } from '../src/field-session'
import { fieldFences } from '../src/ground/field-fences'
import { plots } from '../src/hay-plots'
import { route } from '../src/missions/jolakafbatur/heath'
import { road624 } from '../src/road-624'
import { sheepWay } from '../src/shepherd-land'
import { ShepherdPlay } from '../src/shepherd-play'
import { terrainFor } from '../src/terrain-height'
import { trailRoutes } from '../src/trailride-drive'

test('the fields at Ástún and Brekka have fences like those by the sea, and none stands in the way of a visit', () => {
  const land = terrainFor(road624), kit = new FarmKit(drivingSurface(road624), 'day'), posts: { x: number, z: number }[] = []
  for (const _ of fieldFences(land, (x, z, yaw) => kit.world.ground(x, z, yaw), p => { posts.push({ x: p.origin.x, z: p.origin.z }); return true }));
  assert.ok(posts.length > 1000 && posts.length < 1200, String(posts.length))
  const east = (-23.7049 - road624.lon) * 45400, south = (road624.lat - 66.0572) * 111500
  const bare: string[] = []
  for (const [name, , , , ring] of plots) {
    if (!/^(astun|brekka-(north|upper|bank|home|lane|outer|hill|east))/.test(name) || !ring.some(([x, z]) => land.distance(east + x, south + z) < 120)) continue
    if (!posts.some(p => ring.some(([ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % ring.length], px = p.x - east - ax, pz = p.z - south - az, dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, (px * dx + pz * dz) / (dx * dx + dz * dz)))
      return Math.hypot(px - dx * t, pz - dz * t) < 9
    }))) bare.push(name)
  }
  assert.deepEqual(bare, [])
  const met = new Set<string>()
  for (const [name, way] of [...Object.entries(trailRoutes).map(([k, r]) => [k, r.path] as const), ['sheep', sheepWay] as const, ['submarine', route.line] as const])
    for (const p of posts) for (const q of way) if (Math.hypot(p.x - q.x, p.z - q.z) < 4.5) met.add(name + ' at ' + p.x.toFixed(0) + ' ' + p.z.toFixed(0))
  assert.deepEqual([...met], [])
})

test('no sheep of the round-up walks through the netting of a field, wherever the flock spreads', () => {
  const land = terrainFor(road624), kit = new FarmKit(drivingSurface(road624), 'day'), { world } = kit, nets: [number, number, number, number][] = []
  // The wires themselves, as they are strung from post to post, and the bars of the gates.
  const own = world.beam
  world.beam = function (this: typeof world, ...told: Parameters<typeof own>) { const [, a, b] = told; nets.push([a[0], a[2], b[0], b[2]]); return own.apply(this, told) } as typeof own
  try { for (const _ of fieldFences(land, (x, z, yaw) => world.ground(x, z, yaw), () => true)); } finally { world.beam = own }
  const near = nets.filter(([ax, az, bx, bz]) => Math.hypot(ax + 75, az - 180) < 330 && Math.hypot(bx - ax, bz - az) > .5)
  assert.ok(near.length > 60, String(near.length))
  const through = new Set<string>()
  for (const item of [false, true]) {
    const p = new ShepherdPlay(false, land, cars[0], makeTune(cars[0]), { getItem: () => null, setItem: () => {} })
    p.skipTo(3)
    const was = p.flock.sheep.map(s => ({ x: s.x, z: s.z }))
    for (let t = 0; t < 400 && p.phase !== 'outro' && p.phase !== 'done'; t += 1 / 30) {
      p.update(1 / 30, { steer: 0, throttle: 1, brake: 0, handbrake: false, reset: false, clutch: 0, boost: false, shiftUp: false, shiftDown: false, item: item && t % 5 < .05 })
      p.cues.length = 0
      p.flock.news.length = 0
      p.flock.sheep.forEach((s, i) => {
        const o = was[i], dx = s.x - o.x, dz = s.z - o.z
        // Not where a film puts them down somewhere else.
        if (s.air <= 0 && dx * dx + dz * dz < 1) for (const [ax, az, bx, bz] of near) {
          const ex = bx - ax, ez = bz - az, cross = dx * ez - dz * ex
          if (!cross) continue
          const u = ((ax - o.x) * ez - (az - o.z) * ex) / cross, v = ((ax - o.x) * dz - (az - o.z) * dx) / cross
          if (u >= 0 && u <= 1 && v >= 0 && v <= 1) through.add('part ' + p.part + ' at ' + (ax + ex * v).toFixed(0) + ' ' + (az + ez * v).toFixed(0))
        }
        o.x = s.x; o.z = s.z
      })
    }
    assert.equal(p.phase, 'outro')
  }
  assert.deepEqual([...through], [])
})
