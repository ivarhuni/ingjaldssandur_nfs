import test from 'node:test'
import assert from 'node:assert/strict'
import { AdditiveBlending, Mesh, ShaderMaterial } from 'three'
import { ExhaustPulse } from '../src/exhaust'
import { cars, isTractor, makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'

test('boost pressure and release warmth agree at different display rates', () => {
  function run(hz: number) {
    const pulse = new ExhaustPulse()
    for (let i = 0; i < hz; i++) pulse.update(1 / hz, 48, true, true)
    const full = pulse.flow.x
    for (let i = 0; i < hz / 10; i++) pulse.update(1 / hz, 48, false, true)
    return [full, pulse.flow.x, pulse.flow.z, pulse.phase]
  }
  const reference = run(120)
  assert.ok(reference[0] > .99 && reference[1] < .3 && reference[2] > .6)
  for (const hz of [30, 60, 90, 240]) {
    run(hz).forEach((value, i) => assert.ok(Math.abs(value - reference[i]) < 1e-10))
  }
})

test('prewarm, freeze, lift and retry keep the boost envelope continuous', () => {
  const pulse = new ExhaustPulse()
  pulse.update(0, 0, true, true)
  assert.equal(pulse.flow.x, 1)
  pulse.update(0, 0, false, true)
  assert.equal(pulse.flow.x, 0)
  pulse.update(.025, 50, true, true)
  assert.ok(pulse.flow.x > .1 && pulse.flow.x < .7)
  pulse.update(.075, 50, true, true)
  assert.ok(pulse.flow.y > .95)
  const held = pulse.flow.clone(), phase = pulse.phase
  pulse.update(0, 50, true, true)
  assert.deepEqual(pulse.flow, held)
  assert.equal(pulse.phase, phase)
  pulse.update(.05, 50, false, true)
  assert.ok(pulse.flow.z > .5 && pulse.flow.x < held.x)
  pulse.update(.4, 50, false, true)
  assert.equal(pulse.flow.x + pulse.flow.z, 0)
  pulse.update(.1, 50, true, true)
  pulse.update(0, 0, false, true)
  assert.equal(pulse.flow.x + pulse.flow.y + pulse.flow.z + pulse.phase, 0)
})

test('Motion off keeps a steady flame with no flare, curling or amber flash', () => {
  const pulse = new ExhaustPulse()
  pulse.update(.1, 40, true, false)
  assert.ok(pulse.flow.x > .8)
  assert.equal(pulse.phase, 0)
  assert.equal(pulse.flow.y + pulse.flow.z + pulse.flow.w, 0)
  pulse.update(.05, 40, false, false)
  assert.equal(pulse.flow.y + pulse.flow.z + pulse.flow.w, 0)
})

test('all vehicles share one exhaust draw and keep each outlet at its actual pipe', () => {
  for (const car of cars) {
    for (const kit of ['street', 'turbo', 'rally'] as const) {
      const vehicle = makeVehicle(car, { ...makeTune(car), kit })
      const mesh = vehicle.root.getObjectByName('Boost exhaust')
      assert.ok(mesh instanceof Mesh && mesh.material instanceof ShaderMaterial, car.id)
      assert.equal(mesh.parent, vehicle.lamps.frame)
      assert.equal(mesh.material.blending, AdditiveBlending)
      assert.equal(mesh.material.depthWrite, false)
      assert.ok(mesh.material.forceSinglePass)
      assert.equal(mesh.visible, false)
      const positions = mesh.geometry.getAttribute('position')
      const unique = new Set<number>()
      for (let i = 0; i < positions.count; ++i) {
        unique.add(Math.round(positions.getX(i) * 1000))
        assert.ok(Math.abs(positions.getY(i) - vehicle.lamps.exhaust[1]) < 1e-5)
      }
      const tractor = isTractor(car)
      const quad = !tractor && (kit === 'turbo' || car.id === 'lancer')
      assert.deepEqual([...unique].sort((a, b) => a-b), car.id==='motorbike' ? [-163,163] : tractor ? [-439,439] :
        quad ? [-654,-508,508,654] : [-598,598])
      const flow = mesh.material.uniforms.flow.value
      vehicle.update(.08, 42, .3, false, true)
      assert.ok(mesh.visible && vehicle.lamps.boosting)
      vehicle.update(.06, 42, 0, false, false)
      assert.ok(mesh.visible && !vehicle.lamps.boosting)
      assert.equal(mesh.material.uniforms.flow.value, flow)
      vehicle.update(0, 0, 0, false, false)
      assert.equal(mesh.visible, false)
    }
  }
})
