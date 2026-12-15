import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { gridVapour } from '../src/grid-vapour'
import { Race } from '../src/race'
import { tracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

function grid() {
  const race = new Race(tracks[0], cars[0], makeTune(cars[0]), false, 'club')
  const vehicles = race.racers.map(r => makeVehicle(r.car, makeTune(r.car)))
  const vapour = gridVapour('aurora')
  const update = (dt: number, motion = true) => vapour.update(dt, race, vehicles, motion)
  return { race, vehicles, ...vapour, update }
}

test('cold exhaust starts at each actual pipe in the sprung frame, including four-tip kits', () => {
  for (const car of cars) for (const kit of ['street', 'turbo'] as const) {
    const tune = { ...makeTune(car), kit }
    const vehicle = makeVehicle(car, tune)
    const race = new Race(tracks[0], car, tune, false, 'club', 1)
    vehicle.root.position.set(82, 20, -137)
    vehicle.root.rotation.y = .73
    vehicle.lamps.frame.rotation.x = .058
    const { root, update } = gridVapour('sunset')
    update(0, race, [vehicle], true)
    const mesh = vehicle.root.getObjectByName('Boost exhaust')
    assert.ok(mesh instanceof Mesh)
    const tips = mesh.geometry.getAttribute('position')
    const seen = new Set<number>()
    const centre = root.geometry.getAttribute('birth')
    for (let i = 0; i < root.geometry.instanceCount; i++) {
      const p = vehicle.lamps.frame.worldToLocal(new Vector3().fromBufferAttribute(centre, i))
      assert.ok(Math.hypot(p.y - tips.getY(0), p.z - tips.getZ(0)) < .00002)
      seen.add(Math.round(p.x * 1000))
    }
    const expected = new Set<number>()
    for (let i = 0; i < tips.count; i++) expected.add(Math.round(tips.getX(i) * 1000))
    assert.deepEqual(seen, expected)
  }
})

test('one bounded pool responds to revs, holds on pause and clears on motion off, launch and retry', () => {
  const { root, update, race, vehicles, reset } = grid()
  const samples = root.geometry.getAttribute('jet')
  update(0)
  const initial = samples.array.slice()
  const count = root.geometry.instanceCount
  assert.ok(root.visible && count > 0 && count <= 128)
  assert.equal(samples.getW(0), 0)
  race.rpm = 6350
  vehicles[0].lamps.emission.x = .82
  for (let i = 0; i < 70; i++) update(1 / 60)
  assert.equal(root.material.uniforms.stopLamp.value.x, .82)
  assert.equal(samples.getW(0), 1)
  assert.equal(root.geometry.instanceCount, count)
  const held = samples.array.slice()
  update(0)
  assert.deepEqual(samples.array, held)
  update(0, false)
  assert.ok(!root.visible && root.geometry.instanceCount === 0)
  race.rpm = 900
  reset()
  update(0)
  assert.deepEqual(samples.array, initial)
  race.player.speed = 5
  update(1 / 60)
  const weight = root.material.uniforms.pressure.value.x
  assert.ok(weight > 0 && weight < 1)
  race.player.speed = 11
  update(1 / 60)
  assert.ok(!root.visible && root.geometry.instanceCount === 0)
  race.time = 5
  race.player.speed = 0
  update(1 / 60)
  assert.ok(!root.visible, 'stopping later in the race must not replay the start')
})

test('the vapour visibility mask follows camera changes made after the last simulation tick', () => {
  const { root, vehicles, update } = grid()
  update(0)
  const beforeDraw = () => Reflect.apply(root.onBeforeRender, root, [])
  vehicles[0].root.visible = false
  beforeDraw()
  const mask = root.material.uniforms.visibleCars.value
  assert.deepEqual(mask.toArray(), [0, 1, 1, 1])
  vehicles[0].root.visible = true
  vehicles[2].root.visible = false
  beforeDraw()
  assert.deepEqual(mask.toArray(), [1, 1, 0, 1])
})

test('the same countdown fills the same fixed bank at 30, 60 and 120 Hz', () => {
  const { root, update, race, reset } = grid()
  const bank = root.geometry.getAttribute('birth').array
  const run = (hz: number) => {
    reset()
    race.rpm = 900
    update(0)
    for (let frame = 1; frame <= 2 * hz; frame++) {
      race.rpm = frame > hz ? 5300 : 900
      update(1 / hz)
    }
    assert.equal(root.geometry.getAttribute('birth').array, bank)
    return bank.slice()
  }
  const at60 = run(60)
  assert.deepEqual(run(30), at60)
  assert.deepEqual(run(120), at60)
})
