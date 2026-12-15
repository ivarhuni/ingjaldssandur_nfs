import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshStandardMaterial, ShaderLib, type WebGLRenderer } from 'three'
import { brakeHeat, DiscBrake } from '../src/brakes'
import { makeWheel, setWheelSpeed } from '../src/wheel'

test('hot iron responds to braking speed and axle load and cools in the moving air', () => {
  const front = brakeHeat(0, 1.25, 43, true, 'front')
  const rear = brakeHeat(0, 1.25, 43, true, 'rear')
  assert.ok(front > rear && rear > .47 && front < 1)
  assert.ok(brakeHeat(0, .1, 12, true, 'front') < .1)
  assert.equal(brakeHeat(0, 5, 0, true, 'front'), 0)
  assert.equal(brakeHeat(0, 5, 60, false, 'rear'), 0)
  assert.equal(brakeHeat(0, 1.25, -43, true, 'front'), front)
  const parked = brakeHeat(front, 1, 0, true, 'front')
  const coasting = brakeHeat(front, 1, 44, false, 'front')
  assert.ok(0 < coasting && coasting < parked && parked < front)
  assert.ok(brakeHeat(front, 30, 44, false, 'front') < .001)
})

test('rotor exposure agrees from 30 to 240 Hz and clears at the next starting grid', () => {
  for (const hz of [30, 60, 90, 120, 144, 165, 240]) {
    const brake = new DiscBrake('front')
    const frame = brake.frame.value
    for (let i = 0; i < hz; ++i) brake.update(i, 1 / hz, 36, true)
    const hot = frame.w
    assert.ok(Math.abs(hot - brakeHeat(0, 1, 36, true, 'front')) < 1e-12)
    brake.update(Math.PI / 2, 0, 36, false)
    assert.equal(frame.w, hot)
    assert.ok(Math.abs(frame.x) < 1e-12 && frame.y === 1)
    brake.update(0, 0, 0, true)
    assert.deepEqual(frame.toArray(), [1, 0, 1, 0])
    assert.equal(brake.frame.value, frame)
  }
})

test('stationary calipers share the alloy pass and exclude both Massey tyre styles', () => {
  for (const [tractor, axle] of [[true, undefined], [false, undefined], [false, 'front'], [false, 'rear']] as const) {
    const wheel = makeWheel(.35, .26, '#ff4422', 1, tractor, axle)
    assert.equal(wheel.children.length, 3)
    const hub = wheel.getObjectByName('Wheel and hub')
    assert.ok(hub instanceof Mesh && hub.material instanceof MeshStandardMaterial)
    const shader = { ...ShaderLib.standard, uniforms: {} } as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
    hub.material.onBeforeCompile(shader, {} as WebGLRenderer)
    const frame = shader.uniforms.brakeFrame?.value
    assert.equal(!!frame, !!axle)
    if (!axle) continue
    wheel.rotation.x = .37
    setWheelSpeed(wheel, 50, .35, 1, true)
    assert.equal(frame.x, Math.cos(.37))
    assert.equal(frame.y, Math.sin(.37))
    assert.equal(frame.z, axle === 'front' ? 1 : -1)
    assert.ok(frame.w > 0)
    setWheelSpeed(wheel, 0, .35, 0, false)
    assert.equal(frame.w, 0)
  }
})
