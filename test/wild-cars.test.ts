import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { Vector3 } from 'three'
import { near, type Beast } from '../src/creatures/rig'
import { lots, type Car } from '../src/creatures/flock'
import { keepPack } from '../src/creatures/pack'
import { Wildlife } from '../src/creatures/wildlife'
import { makeScenery } from '../src/scenery'
import { terrainFor } from '../src/terrain-height'
import { racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

// Cars leave the road wherever they like, up to 45 metres out and as fast as they
// go. Whatever lives there is out of their way in time.

const folder = new URL('../public/animals/', import.meta.url)
for (const name of readdirSync(folder)) if (name.endsWith('.beast')) {
  const b = readFileSync(new URL(name, folder))
  keepPack(name.slice(0, -6) as Parameters<typeof keepPack>[0], b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
}
const dt = 1 / 60
const farms = new Map<Track, ReturnType<typeof makeScenery>>()
function valley(track: Track) {
  const farm = farms.get(track) ?? makeScenery(track, 'day')
  farms.set(track, farm)
  return new Wildlife({ track, light: 'day', winter: false, farm, still: [farm], mode: 'race' })
}

test('a car off the road touches nothing alive, on any course, on any line, at any speed', () => {
  const total = { met: 0, aside: 0 }
  for (const track of racingTracks) {
    const land = terrainFor(track), life = valley(track), random = lots(track.seed + 3)
    const runners: { body: Beast; long: number; broad: number }[] = [
      ...life.folds.flatMap(f => f.sheep.map(({ body }) => ({ body, long: .5 * body.size, broad: .3 * body.size }))),
      ...life.drove?.horses.map(({ body }) => ({ body, long: .9, broad: .3 })) ?? [],
    ]
    assert.ok(runners.length > 12, track.id + ' has animals')
    // Half of the lines go straight at somebody, the rest anywhere beside the road.
    for (let run = 0; run < 14; run++) {
      const { body } = runners[Math.floor(random() * runners.length)], speed = 9 + 49 * random(), a = 2 * Math.PI * random(), aim = run % 2 === 0, back = Math.max(60, speed * 2.6)
      const { position: p, right } = track.at(random() * track.length), off = (random() < .5 ? -1 : 1) * (track.width / 2 + 45 * random())
      const x = aim ? body.x : p.x + right.x * off, z = aim ? body.z : p.z + right.z * off
      const c: Car = { x: x - Math.sin(a) * back, z: z - Math.cos(a) * back, vx: 0, vz: 0, speed, half: 2.2, wide: .95, tall: 1.45, noseX: 0, noseZ: 1 }
      const sway = (random() - .5) * .5, beat = .5 + 2 * random(), met = new Set<Beast>(), jumped = new Set<Beast>()
      const cars = [c], folds = life.folds.filter(f => Math.hypot(f.x - x, f.z - z) < 260)
      for (let t = 0; t < 2 * back / speed; t += dt) {
        const h = a + sway * Math.sin(t * beat)
        c.noseX = Math.sin(h); c.noseZ = Math.cos(h)
        c.vx = c.noseX * speed; c.vz = c.noseZ * speed
        c.x += c.vx * dt; c.z += c.vz * dt
        c.loose = land.roadEdge(c.x, c.z) > .3
        for (const f of folds) f.step(dt, cars)
        life.drove?.step(dt, cars)
        // Getting up takes as long as it takes on the screen.
        for (const { body: b } of runners) b.lying = near(b.lying, b.lie, 3.2 + 5 * b.alarm, dt)
        const what = () => track.id + ', line ' + run + ', ' + (speed * 3.6).toFixed(0) + ' km/h'
        for (const { body: b, long, broad } of runners) {
          const rx = b.x - c.x, rz = b.z - c.z
          if (Math.abs(rx) > 8 || Math.abs(rz) > 8) continue
          const on = Math.abs(rx * c.noseX + rz * c.noseZ), across = Math.abs(rx * c.noseZ - rz * c.noseX)
          if (on < c.half && across < 6) met.add(b)
          if (on < c.half + long && across < c.wide + broad) { assert.ok(b.air >= c.tall, what()); jumped.add(b) }
        }
      }
      total.met += met.size
      total.aside += met.size - jumped.size
      life.reset()
    }
    life.dispose()
  }
  // A leap over the roof is for those who had no other way.
  assert.ok(total.met > 80, total.met + ' met')
  assert.ok(total.aside / total.met > .92, total.aside + ' of ' + total.met + ' were out of the way on foot')
})

test('the giant ball rolls through a flock and finds nobody under it', () => {
  const track = racingTracks[0], life = valley(track), fold = life.folds[0], { body } = fold.sheep[0]
  let s = 0, best = Infinity
  for (let d = 0; d < track.length; d += 1) { const { position: p } = track.at(d), r = Math.hypot(p.x - body.x, p.z - body.z); if (r < best) { best = r; s = d } }
  const { position: p, right: r } = track.at(s), x = (body.x - p.x) * r.x + (body.z - p.z) * r.z, ball = { toy: 0, s, x: x - 30, y: 0, vs: 0, vx: 11, vy: 0, turn: 0, scored: -1 }, eye = new Vector3(body.x, body.y + 3, body.z + 8)
  let ran = 0
  for (let t = 0; t < 5; t += dt) {
    ball.x += ball.vx * dt
    life.update(dt, [], [eye], [ball])
    const bx = p.x + r.x * ball.x, bz = p.z + r.z * ball.x
    for (const { body: b } of fold.sheep) { assert.ok(Math.hypot(b.x - bx, b.z - bz) > 1.3 + .2 * b.size || b.air > 2, 'at ' + t.toFixed(2)); ran = Math.max(ran, Math.hypot(b.vx, b.vz)) }
  }
  assert.ok(ran > 4, 'they run')
  life.dispose()
})
