import assert from 'node:assert/strict'
import test from 'node:test'
import { Uniform } from 'three'
import { cars, makeTune } from '../src/cars'
import { lifted, sunk } from '../src/crash-stance'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { roadSurface } from '../src/road-surface'
import { terrainFor } from '../src/terrain-height'
import { makeVehicle } from '../src/vehicle'

// The gravel as it is drawn, asked at a point, and the heath beside it.
function drawnSurface() {
  const { position } = roadSurface(road624, new Uniform(0), 'day').geometry.attributes, index = roadSurface(road624, new Uniform(0), 'day').geometry.index!, land = terrainFor(road624), cells = new Map<number, number[]>(), key = (i: number, j: number) => i * 100003 + j
  for (let i = 0; i < index.count; i += 3) {
    const at = [0, 1, 2].map(k => index.getX(i + k)), x = at.map(k => position.getX(k)), z = at.map(k => position.getZ(k))
    for (let a = Math.floor(Math.min(...x) / 8); a <= Math.floor(Math.max(...x) / 8); a++) for (let b = Math.floor(Math.min(...z) / 8); b <= Math.floor(Math.max(...z) / 8); b++) { const list = cells.get(key(a, b)); if (list) list.push(i); else cells.set(key(a, b), [i]) }
  }
  return (x: number, z: number) => {
    let y = land.height(x, z)
    for (const i of cells.get(key(Math.floor(x / 8), Math.floor(z / 8))) ?? []) {
      const [a, b, c] = [0, 1, 2].map(k => index.getX(i + k)), ax = position.getX(a), az = position.getZ(a), bx = position.getX(b), bz = position.getZ(b), cx = position.getX(c), cz = position.getZ(c)
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
      if (Math.abs(d) < 1e-9) continue
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, w = 1 - u - v
      if (u >= -1e-6 && v >= -1e-6 && w >= -1e-6) y = Math.max(y, u * position.getY(a) + v * position.getY(b) + w * position.getY(c))
    }
    return y
  }
}

test('no wheel of any car stands under the ground that is drawn, at two hundred places on the road, its shoulders and the heath', () => {
  const drawn = drawnSurface(), ground = drivingSurface(road624), land = terrainFor(road624)
  let seed = 77
  const dice = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const places: [number, number, number][] = []
  while (places.length < 220) {
    const { position: p, right: r } = road624.at(dice() * road624.length), k = places.length % 4, out = (dice() < .5 ? -1 : 1) * (k === 0 ? dice() * 2 : k === 1 ? 3 + 3 * dice() : k === 2 ? 5 + 5 * dice() : 12 + 160 * dice()), x = p.x + r.x * out, z = p.z + r.z * out
    if (!land.wet(x, z)) places.push([x, z, dice() * 6.28])
  }
  let worst = 0, before = 0
  for (const car of cars) {
    const { axles } = makeVehicle(car, makeTune(car)), front = -axles.front, rear = axles.rear, wheels = { front, rear, half: .78 }
    for (const [x, z, yaw] of places) {
      // As every field places its machine (roam.ts).
      const dx = Math.sin(yaw), dz = -Math.cos(yaw), f = ground(x + front * dx, z + front * dz), b = ground(x - rear * dx, z - rear * dz), slope = ground(x - dz, z + dx) - ground(x + dz, z - dx)
      const pitch = Math.atan2(f - b, front + rear), roll = Math.atan2(slope, 2), y = (b * front + f * rear) / (front + rear) + .023
      const up = y + lifted(sunk(ground, x, y, z, pitch, yaw, roll, wheels)), deep = sunk(drawn, x, up, z, pitch, yaw, roll, wheels)
      before = Math.max(before, sunk(drawn, x, y, z, pitch, yaw, roll, wheels))
      assert.ok(deep < .03, car.id + ' stands ' + (deep * 100).toFixed(1) + ' cm deep at ' + x.toFixed(1) + ', ' + z.toFixed(1))
      worst = Math.max(worst, deep)
    }
  }
  assert.ok(before > .05, 'the old way sank, or this test asks nothing')
  console.log('deepest wheel: ' + (before * 100).toFixed(1) + ' cm before, ' + (worst * 100).toFixed(1) + ' cm now')
})
