import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshStandardMaterial, ShaderLib, Vector3, type Group, type WebGLRenderer } from 'three'
import { makeWheel, setWheelSpeed } from '../src/wheel'

function tread(wheel: Group, name = 'Tire') {
  const mesh = wheel.getObjectByName(name)
  assert.ok(mesh instanceof Mesh && mesh.material instanceof MeshStandardMaterial)
  const shader = { ...ShaderLib.standard, uniforms: {} } as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
  mesh.material.onBeforeCompile(shader, {} as WebGLRenderer)
  return shader.uniforms.treadPhase?.value as Vector3 | undefined
}

test('only the tractor rubber pass has rolling chevrons and no extra geometry', () => {
  for (const side of [-1, 1] as const) {
    const tractor = makeWheel(.86, .69, '#ff331e', side, true)
    assert.equal(tractor.children.length, 3)
    assert.deepEqual(tread(tractor)?.toArray(), [1, 0, 0])
    assert.equal(tread(tractor, 'Wheel and hub'), undefined)
    assert.equal(tread(makeWheel(.35, .24, '#ff331e', side)), undefined)
  }
})

test('rolling highlights keep direction, freeze while paused and reset on retry', () => {
  const wheel = makeWheel(.86, .69, '#ff331e', 1, true)
  const phase = tread(wheel)!
  wheel.rotation.x = -.74
  setWheelSpeed(wheel, 50, .86, 1 / 60)
  const position = phase.clone()
  assert.ok(position.z > 0)
  assert.equal(position.x, Math.cos(wheel.rotation.x))
  assert.equal(position.y, Math.sin(wheel.rotation.x))
  setWheelSpeed(wheel, 50, .86, 0)
  assert.deepEqual(phase, position)
  setWheelSpeed(wheel, -50, .86, 2 / 60)
  assert.equal(phase.z, -position.z)
  setWheelSpeed(wheel, 0, .86, 0)
  assert.equal(phase.z, 0)
  assert.equal(tread(wheel), phase)
})

test('tread exposure advances consistently across frame rates with at most a quarter turn per frame', () => {
  for (const speed of [18, 38, 85]) {
    let reference = 0
    for (const hz of [24, 30, 60, 90, 120, 144, 240]) {
      const wheel = makeWheel(.86, .69, '#ff331e', 1, true)
      const phase = tread(wheel)!
      let distance = 0
      for (let i = 0; i < hz; ++i) {
        wheel.rotation.x -= speed / (.86 * hz)
        const previous = phase.z
        setWheelSpeed(wheel, speed, .86, 1 / hz)
        const step = (phase.z - previous + 2 * Math.PI) % (2 * Math.PI)
        assert.ok(step > 0 && step <= Math.PI / 2 + 1e-12)
        distance += step
      }
      if (hz === 24) reference = distance
      assert.ok(Math.abs(distance - reference) < 1e-10)
    }
  }
})
