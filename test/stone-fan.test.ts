import assert from 'node:assert/strict'
import test from 'node:test'
import type { InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { Race } from '../src/race'
import { makeSpray } from '../src/spray'
import { tracks } from '../src/tracks'

type Layer = Mesh<InstancedBufferGeometry, ShaderMaterial>
const farm = tracks.find(t => t.id === 'alfadalur')!
const car = cars.find(c => c.id === 'cx30')!
test.afterEach(() => activateGraphics({ quality: 'low' }))

function release(yaw: number, winter = false, lateral = 0, motion = true, hz = 60) {
  activateGraphics({ quality: 'low', graphics: { particles: 'high' } })
  const spray = makeSpray(farm, 'sunset', motion, undefined, winter)
  const race = new Race(farm, car, makeTune(car), false, 'club', 1)
  race.countdown = 0
  race.drifting = !!yaw
  Object.assign(race.player, { speed: 42, yaw, lateral })
  for (let i = 0; i <= hz / 2; ++i) {
    race.player.distance = 110 + 42 * i / hz
    spray.update(1 / hz, race)
  }

  const chips = spray.root.getObjectByName('Wheel effect CHIP') as Layer
  assert.equal(spray.root.children.length, 4)
  assert.equal(chips.geometry.index!.count, 42)
  assert.equal(chips.geometry.attributes.birth.count, 1216)
  const { birth, motion: path, shape } = chips.geometry.attributes
  const wheels = [-1, 1].map(() => ({ count: 0, outward: 0, coarse: 0, radius: 0, largest: 0 }))
  const cs = Math.cos(yaw), sn = Math.sin(yaw)
  for (let k = 0; k < chips.geometry.instanceCount; ++k) {
    // Reconstruct the contact and velocity in the yawed axle frame.
    const { position, forward, right } = farm.at(110 + 42 * (birth.getW(k) - 1 / hz))
    const x = birth.getX(k) - position.x, z = birth.getZ(k) - position.z
    const offset = ((x * right.x + z * right.z) - lateral + 1.36 * sn) / cs
    const side = Math.sign(offset)
    assert.ok(Math.abs(Math.abs(offset) - .82) < .12)
    const wheel = wheels[side < 0 ? 0 : 1]
    const vx = path.getX(k), vz = path.getZ(k)
    wheel.outward += side * (vx * (right.x * cs - forward.x * sn) + vz * (right.z * cs - forward.z * sn))
    wheel.count++
    const radius = shape.getX(k)
    wheel.radius += radius
    wheel.largest = Math.max(wheel.largest, radius)
    assert.ok(radius > 0 && radius < (winter ? .04 : .028))
    if (radius < (winter ? .028 : .019)) continue
    // The two ballistic contacts must complete before the final skid
    // fades. Heavy pieces stay within ten centimetres of the road.
    const up = shape.getY(k)
    assert.ok(up * up / 19.62 < .10)
    assert.ok(path.getW(k) > 1.34 * up / 4.905 + .045)
    wheel.coarse++
  }
  for (const wheel of wheels) {
    assert.ok(wheel.count > 20)
    wheel.radius /= wheel.count
    wheel.outward /= wheel.count
  }
  return { wheels, count: chips.geometry.instanceCount }
}

test('High slides cast a low fan of skipping gravel and larger snow clods off both tyre contacts', () => {
  for (const yaw of [-.28, .28]) {
    const stone = release(yaw)
    const snow = release(yaw, true)
    assert.equal(stone.count, snow.count)
    for (const run of [stone, snow]) {
      const outside = run.wheels[yaw < 0 ? 1 : 0], inside = run.wheels[yaw < 0 ? 0 : 1]
      assert.ok(inside.outward > 1)
      assert.ok(outside.outward > inside.outward + 6)
      assert.ok(outside.coarse > 1.4 * inside.coarse)
      assert.ok(outside.coarse < .55 * outside.count)
    }
    for (const i of [0, 1]) {
      // The crust produces larger clumps. The fine gravel underneath
      // contributes to the mean radius in both seasons.
      assert.ok(snow.wheels[i].largest > stone.wheels[i].largest * 1.25)
      assert.ok(snow.wheels[i].radius > stone.wheels[i].radius)
      assert.ok(snow.wheels[i].outward < stone.wheels[i].outward)
    }
  }
})

test('packed ruts and reduced motion suppress large skips without changing frame-rate scaling', () => {
  const coarse = (run: ReturnType<typeof release>) => run.wheels[0].coarse + run.wheels[1].coarse
  const cruise = release(0)
  assert.ok(coarse(cruise) > 8)
  assert.ok(coarse(release(0, false, 2.7)) < coarse(cruise) / 2)
  assert.equal(coarse(release(.28, true, 0, false)), 0)
  for (const hz of [30, 120]) assert.ok(Math.abs(release(0, false, 0, true, hz).count - cruise.count) <= 2)
})
