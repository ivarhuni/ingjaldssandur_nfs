import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Group, InstancedMesh, Vector2, type LOD } from 'three'
import { yard } from '../src/christmas'
import { christmasRoutes } from '../src/christmas-drive'
import { solid, Solids, type Solid } from '../src/crash-shapes'
import { inventory } from '../src/crash-stands'
import { FarmKit } from '../src/farm-kit'
import { descentPosts, descentTurns } from '../src/descent-props'
import { deliverFarms } from '../src/farm-models'
import type { Told } from '../src/farm-things'
import { activateGraphics } from '../src/graphics'
import type { Profile } from '../src/profile'
import { drivingSurface } from '../src/field-session'
import { fieldFences } from '../src/ground/field-fences'
import { road624 } from '../src/road-624'
import { makeScenery } from '../src/scenery'
import { Shrubs } from '../src/shrubs'
import { terrainFor } from '../src/terrain-height'
import { trailRoutes } from '../src/trailride-drive'
import { grazers, watch, Way } from '../src/trailride-met'

// The yellow line of these visits never leads a child who only holds the
// pedal into something: a pole, a fence, a bale, a house, a tree, an old wall.
for (const file of ['brekka', 'houses', 'barns', 'land', 'yard']) {
  const bytes = readFileSync(new URL('../public/farms/' + file + '.farm', import.meta.url))
  deliverFarms(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
}
type Thing = { name: string, solid: Solid }
function valley(light: 'day' | 'aurora', winter: boolean): Thing[] {
  activateGraphics({ quality: 'high', light, motion: true, units: 'kmh' } as unknown as Profile)
  const scene = new Group(), farms = makeScenery(road624, light, winter), all = new Solids()
  scene.add(farms, new Shrubs(road624, { origin: { value: new Vector2((road624.lon + 23.69) * 45400, (66.04 - road624.lat) * 111500) } }, {}).root)
  // The netting round the hayfields stands only on the painted ground, which no test loads.
  const kit = new FarmKit(drivingSurface(road624), light)
  for (const _ of fieldFences(terrainFor(road624), (x, z, yaw) => kit.world.ground(x, z, yaw), () => true));
  scene.add(kit.finish())
  scene.updateMatrixWorld(true)
  const told = inventory(scene, all), things: Thing[] = told.stands.map(s => ({ name: s.name, solid: s.solid }))
  for (const { spans } of told.fences) for (const { solid } of spans) things.push({ name: 'fence', solid })
  for (const { id, solids } of told.buildings) for (const solid of solids) things.push({ name: id, solid })
  for (const { origin, yaw } of farms.userData.rolls ?? []) things.push({ name: 'bale', solid: solid(0, origin.x, origin.z, yaw, .7, .7, 0, 1.3, true) })
  // The rolls along the lane to Brekka that glow on the neon night.
  farms.traverse(o => { if (o instanceof InstancedMesh && o.geometry.hasAttribute('slot')) for (let i = 0; i < o.count; i++) {
    const e = o.instanceMatrix.array
    things.push({ name: 'neon bale', solid: solid(0, e[16 * i + 12], e[16 * i + 14], 0, .7, .7, 0, 1.3, true) })
  } })
  // The poles and the arrows along the road: whoever joins it passes between them.
  const beside = (name: string, d: number, side: number) => {
    const { position: { x, z }, right } = road624.at(d)
    things.push({ name, solid: solid(0, x + right.x * side, z + right.z * side, 0, .05, .05, 0, 1.1, true) })
  }
  for (const { distance, offset } of descentPosts(road624)) for (const side of [-1, 1]) beside('marker', distance, side * offset)
  for (const { stations, side } of descentTurns) for (const d of stations) beside('marker', d, side * (road624.width / 2 + 1.18))
  // The old walls stand in the way of nobody's wheels, only of the eye.
  scene.traverse(o => { for (const { id, at } of (o.userData.things ?? []) as Told[]) if (id.startsWith('ruin')) {
    const e = (o as LOD).matrixWorld.clone().multiply(at).elements
    things.push({ name: 'old wall', solid: solid(0, e[12], e[14], Math.atan2(-e[2], e[0]), .75, .5, 0, 1) })
  } })
  return things
}
/** Metres from a point to the outline of what stands there. */
function away(p: { x: number, z: number }, s: Solid) {
  const dx = p.x - s.x, dz = p.z - s.z
  if (s.round) return Math.hypot(dx, dz) - s.hx
  return Math.hypot(Math.max(0, Math.abs(dx * s.cos - dz * s.sin) - s.hx), Math.max(0, Math.abs(dx * s.sin + dz * s.cos) - s.hz))
}
function met(things: Thing[], path: readonly { x: number, z: number }[], room: number) {
  const found = new Map<Thing, string>(), near = new Map<Thing, number>()
  // Every metre, not only every point of the path.
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)))
    for (let k = 0; k < n; k++) {
      const p = { x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n }
      for (const t of things) {
        if (Math.abs(t.solid.x - p.x) > 40 || Math.abs(t.solid.z - p.z) > 40) continue
        const d = away(p, t.solid)
        // The road itself is narrower between its poles than the open ground.
        if (d < (t.name === 'marker' ? 2.4 : room) && d < (near.get(t) ?? 99)) { near.set(t, d); found.set(t, t.name + ' ' + d.toFixed(1) + ' m from ' + Math.round(p.x) + ',' + Math.round(p.z) + ' (it stands at ' + t.solid.x.toFixed(1) + ',' + t.solid.z.toFixed(1) + ')') }
      }
    }
  }
  return [...found.values()]
}

test('nothing stands within reach of the way of the quad and the six-wheeler', () => {
  const things = valley('day', false)
  assert.ok(things.length > 500)
  for (const kind of ['quad', 'six'] as const) assert.deepEqual(met(things, trailRoutes[kind].path, 3), [], kind)
  // Nor where the horses graze, where the dog sits, and where the two gates stand with their fences.
  const way = new Way(trailRoutes.six), beside = (s: number, a: number, b = a + .5) => [way.at(s, a), way.at(s, b)]
  for (const { at, off } of grazers) assert.deepEqual(met(things, beside(at, off), 1.2), [], 'a horse at ' + at)
  assert.deepEqual(met(things, beside(way.long - 4, 4.6), .7), [], 'the dog')
  assert.deepEqual(met(things, [way.beyond(watch.past, watch.off), way.beyond(watch.past, watch.off + .4)], .8), [], 'the dog')
})
test('nothing stands within reach of the way of the sled and the Christmas car', () => {
  const things = valley('aurora', true)
  assert.deepEqual(met(things, trailRoutes.sled.path, 3), [], 'sled')
  christmasRoutes.forEach((path, leg) => assert.deepEqual(met(things, path, 3), [], 'leg ' + leg))
  // Where the family stands at the end before the great tree, and the lens that looks at them all.
  for (const { x, z } of [yard.floor, yard.lens]) assert.deepEqual(met(things, [{ x: x - 3, z }, { x: x + 3, z }], 1), [], 'the yard')
})
