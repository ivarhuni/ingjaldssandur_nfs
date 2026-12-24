import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { makeSpray } from '../src/spray'
import { tracks } from '../src/tracks'
import type { Vehicle } from '../src/types'

function fixture(emission = new T.Vector4(0,0,0,0)): Vehicle {
  const root = new T.Group(), frame = new T.Group()
  root.add(frame)
  return {
    root, update() {},
    lamps: {
      frame, emission, paint: new T.Color(), halfWidth: .98, brake: false, boosting: false,
      front: [.7, .74, -2.14], rear: [.81, .82, 2.22], exhaust: [.6, .31, 2.3],
    },
  }
}

function setup(trackId: string, light: 'rain' | 'aurora') {
  const track = tracks.find(t => t.id === trackId)!
  const race = new Race(track, cars[0], makeTune(cars[0]), false, 'club')
  race.countdown = 0
  const spray = makeSpray(track, light)
  function pool(name: string) {
    return spray.root.getObjectByName('Wheel effect ' + name) as T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  }
  return { race, spray, mist: pool('CLOUD'), chips: pool('CHIP') }
}

test('spray follows sprung lenses before rendering, even with the player hidden in bumper view', () => {
  const { race, spray, mist, chips } = setup('vonarland', 'rain')
  const player = fixture(new T.Vector4(.42, 1, .2, .6))
  const { root, lamps } = player
  root.visible = false
  root.position.set(432, 154, -346)
  root.rotation.set(.15, 1.2, .01)
  lamps.frame.rotation.set(-.08, 0, .04)
  lamps.frame.position.set(.04, .09, -.03)
  const retired = fixture(), rival = fixture()
  retired.root.visible = false
  rival.lamps.brake = true
  rival.lamps.emission.x = 1
  spray.update(1 / 60, race, true, [player, retired, rival])
  const u = mist.material.uniforms
  assert.equal(u.sprayCount.value, 2)
  assert.equal(u.sprayFrame, chips.material.uniforms.sprayFrame)
  assert.equal(u.sprayPower, chips.material.uniforms.sprayPower)
  assert.deepEqual(u.sprayPower.value[0], lamps.emission)
  assert.deepEqual(u.sprayPower.value[1].toArray(), [1, 0, 0, 0])
  for (const [name, lens] of [['sprayFront', lamps.front], ['sprayRear', lamps.rear], ['sprayJet', lamps.exhaust]] as const) {
    const p = new T.Vector3(...lens).applyQuaternion(lamps.frame.quaternion).add(lamps.frame.position)
      .applyQuaternion(root.quaternion).add(root.position)
    assert.ok(p.applyMatrix4(u.sprayFrame.value[0]).distanceTo(u[name].value[0]) < 1e-9)
  }
})

test('airborne particles can change colour without a new birth and stay frozen on pause', () => {
  for (const [id, sky] of [['brekka', 'aurora'], ['airport', 'aurora'], ['vonarland', 'aurora'], ['brekka', 'rain']] as const) {
    const { race, spray, mist, chips } = setup(id, sky)
    const emission = new T.Vector4(0, 0, 1, 0)
    const player = fixture(emission)
    const u = mist.material.uniforms
    race.player.speed = 40
    for (let k = 0; k < 4; k++) {
      race.player.distance = 100 + k * 40 / 60
      spray.update(1 / 60, race, true, [player])
    }
    assert.ok(chips.visible)
    // Damp tarmac gives drops and no mist.
    assert.equal(mist.visible, id !== 'airport')
    const count = mist.geometry.instanceCount
    const seconds = u.seconds.value
    emission.set(.6, 0, 0, .8)
    spray.update(0, race, false, [player])
    assert.equal(u.seconds.value, seconds)
    assert.deepEqual(u.sprayPower.value[0].toArray(), [0, 0, 1, 0])
    spray.update(1 / 60, race, false, [player])
    assert.deepEqual(u.sprayPower.value[0], emission)
    assert.equal(mist.geometry.instanceCount, count)
    assert.equal(spray.root.children.length, 4)
    assert.equal(chips.material.uniforms.flow.value, u.flow.value)
  }
})
