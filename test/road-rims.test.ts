import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { Mesh, MeshStandardMaterial, ShaderLib, type Group, type WebGLRenderer } from 'three'
import { cars, isTractor } from '../src/cars'
import { makeWheel, setWheelSpeed } from '../src/wheel'

function hub(wheel: Group) {
  const mesh = wheel.getObjectByName('Wheel and hub')
  assert.ok(mesh instanceof Mesh && mesh.material instanceof MeshStandardMaterial)
  const shader = { ...ShaderLib.standard, uniforms: {} } as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
  mesh.material.onBeforeCompile(shader, {} as WebGLRenderer)
  return { mesh, shader, key: mesh.material.customProgramCacheKey() }
}

test('nine distinct road castings share one shader and preserve tyre geometry and draw count', () => {
  const original = makeWheel(.35, .25, '#eee', 1)
  const tyre = original.getObjectByName('Tire') as Mesh
  const castings = new Set<string>(), keys = new Set<string>()
  for (const car of cars.filter(car => !isTractor(car))) {
    const wheel = makeWheel(.35, .25, car.accent, 1, false, 'front', car.id)
    const { mesh, shader, key } = hub(wheel)
    const position = mesh.geometry.getAttribute('position')
    castings.add(createHash('sha256').update(position.array).digest('hex'))
    keys.add(key)
    assert.ok(shader.uniforms.rimMetal && shader.uniforms.rimProfile)
    assert.equal(wheel.children.length, 3)
    let triangles = 0
    for (const child of wheel.children) {
      assert.ok(child instanceof Mesh)
      assert.equal(child.material.transparent, false)
      assert.equal(child.geometry.groups.length, 0)
      triangles += child.geometry.index.count / 3
    }
    assert.ok(triangles < 2600)
    const rubber = wheel.getObjectByName('Tire') as Mesh
    assert.deepEqual(rubber.geometry.index!.array, tyre.geometry.index!.array)
    assert.deepEqual(rubber.geometry.attributes.position.array, tyre.geometry.attributes.position.array)
  }
  assert.equal(castings.size, 9)
  assert.equal(keys.size, 1)
  assert.ok(!keys.has(hub(original).key))
})

test('the Massey chevrons and narrow drag fronts never opt into road casting exposure', () => {
  for (const car of cars.filter(isTractor)) {
    for (const chevron of [true, false]) {
      const base = hub(makeWheel(.42, .28, car.accent, 1, chevron))
      const wheel = makeWheel(.42, .28, car.accent, 1, chevron, undefined, car.id)
      const { shader, mesh, key } = hub(wheel)
      assert.equal(shader.uniforms.rimPhase, undefined)
      assert.equal(shader.uniforms.rimMetal, undefined)
      assert.equal(shader.uniforms.brakeFrame, undefined)
      assert.equal(key, base.key)
      assert.deepEqual(mesh.geometry.attributes.position.array, base.mesh.geometry.attributes.position.array)
    }
  }
})

test('turning highlights obey direction and pause, keeping independent front and rear heat on retry', () => {
  for (const hz of [24, 60, 120]) {
    const front = makeWheel(.32, .257, '#edf2ff', -1, false, 'front', 'volvo')
    const rear = makeWheel(.32, .257, '#edf2ff', -1, false, 'rear', 'volvo')
    const { rimPhase: phase, brakeFrame: brake } = hub(front).shader.uniforms
    const back = hub(rear).shader.uniforms
    assert.notEqual(phase, back.rimPhase)
    let swept = 0
    for (let i = 0; i < hz; i++) {
      const prev = phase.value
      setWheelSpeed(front, 42, .32, 1/hz, true)
      setWheelSpeed(rear, 42, .32, 1/hz, true)
      const step = (phase.value - prev + 2*Math.PI) % (2*Math.PI)
      assert.ok(step > 0 && step <= Math.PI/3 + 1e-10)
      swept += step
    }
    assert.ok(Math.abs(swept - 8*Math.PI) < 1e-9)
    assert.ok(brake.value.w > back.brakeFrame.value.w && back.brakeFrame.value.w > 0)
    const old = phase.value, heat = brake.value.w
    setWheelSpeed(front, 42, .32, 0, false)
    assert.equal(phase.value, old)
    assert.equal(brake.value.w, heat)
    setWheelSpeed(front, -42, .32, 1/hz, false)
    assert.ok(phase.value < old)
    setWheelSpeed(front, 0, .32, 0, false)
    assert.equal(phase.value, 0)
    assert.equal(brake.value.w, 0)
  }
})
