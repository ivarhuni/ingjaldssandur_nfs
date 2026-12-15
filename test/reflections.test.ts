import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, DataTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3, Vector4 } from 'three'
import { addGround } from '../src/body-ground'
import { cars, makeTune } from '../src/cars'
import { RoadLights } from '../src/road-reflections'
import type { Vehicle } from '../src/types'

function rig(): Vehicle {
  const root = new Group(), frame = new Group()
  root.add(frame)
  return {
    root, update() {},
    lamps: {
      frame, front: [.71, .79, -2.09], rear: [.66, .83, 2.16],
      exhaust: [.59, .22, 2.5], paint: new Color('#9a1013'),
      emission: new Vector4(0,0,0,0), halfWidth: .945, brake: false, boosting: false,
    },
  }
}

test('lamp centres follow the moving chassis on a grade before the scene graph updates', () => {
  const lights = new RoadLights()
  const car = rig()
  const { root, lamps } = car
  root.position.set(-814, 147, 411)
  root.rotation.set(.11, 1.96, -.04)
  lamps.frame.rotation.set(-.05, 0, .03)
  lamps.frame.position.set(.035, 0, .012)
  lamps.brake = lamps.boosting = true
  lamps.emission.set(1,0,1,0)
  lights.update([car])
  for (const [pair, bank] of [
    [lamps.front, lights.front], [lamps.rear, lights.rear], [lamps.exhaust, lights.jet],
  ] as const) {
    const a = lamps.frame.localToWorld(new Vector3(...pair))
    const b = lamps.frame.localToWorld(new Vector3(-pair[0], pair[1], pair[2]))
    const { x, y, z, w } = bank[0]
    assert.ok(a.lerp(b, .5).distanceTo(new Vector3(x, y, z)) < 1e-9)
    assert.equal(w, pair === lamps.rear ? -pair[0] : pair[0])
  }
  assert.deepEqual(lights.body[0].toArray(), [...lamps.paint.toArray(), lamps.halfWidth])
})

test('hidden drivers, lift-off, retry and a solo grid leave no phantom reflections', () => {
  const lights = new RoadLights()
  const grid = Array.from({ length: 4 }, rig)
  for (const { lamps } of grid) {
    lamps.brake = lamps.boosting = true
    lamps.emission.set(1,0,1,0)
  }
  lights.update(grid)
  const slots = [...lights.rear]
  assert.ok(slots.every(slot => slot.w < 0))
  grid[0].root.visible = grid[2].root.visible = false
  lights.update(grid)
  for (const bank of [lights.front, lights.rear, lights.jet]) {
    assert.deepEqual(bank.map(p => !!p.w), [false, true, false, true])
  }
  grid[0].root.visible = true
  grid[0].lamps.brake = grid[0].lamps.boosting = false
  grid[0].lamps.emission.set(0,0,0,0)
  lights.update([grid[0]])
  assert.deepEqual(lights.rear.map(p => p.w), [.66, 0, 0, 0])
  assert.ok(lights.jet.every(p => !p.w))
  assert.ok(slots.every((slot, i) => slot === lights.rear[i]))
})

test('tractor ground map shades both asymmetric axles independently of the neon setting', () => {
  const tractor = cars.find(c => c.id === 'massey-super')!
  const front = { x: .84, z: -1.77, width: .21, radius: .39 }
  const rear = { x: .92, z: 1.1, width: .69, radius: 1.01 }
  for (const neon of [false, true]) {
    const root = new Group()
    addGround(root, 1.47, 3.41, { ...makeTune(tractor), neon }, front, rear)
    assert.equal(root.children.length, 1)
    const shadow = root.children[0]
    assert.ok(shadow instanceof Mesh && shadow.geometry instanceof PlaneGeometry)
    assert.ok(shadow.material instanceof MeshBasicMaterial && shadow.material.map instanceof DataTexture)
    const { width, height } = shadow.geometry.parameters
    const image = shadow.material.map.image
    function alpha(x: number, z: number) {
      const col = Math.floor((x / width + .5) * image.width)
      const row = Math.floor((.5 - z / height) * image.height)
      return image.data[4 * (col + row * image.width) + 3]
    }
    for (const axle of [front, rear]) {
      assert.ok(alpha(axle.x, axle.z) >= 235)
      assert.equal(alpha(-axle.x, axle.z), alpha(axle.x, axle.z))
    }
    assert.ok(alpha(1.18, rear.z) > alpha(1.18, front.z) + 140)
    assert.ok(alpha(front.x, front.z) > alpha(front.x, -front.z) + 35)
  }
})
