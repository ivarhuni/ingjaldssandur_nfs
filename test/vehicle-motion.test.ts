import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { applyRainFinish } from '../src/rain-paint'
import { makeVehicle } from '../src/vehicle'

const mazda = cars.find(car => car.id === 'cx30')!
test.afterEach(() => activateGraphics({ quality: 'low' }))

function compile(mesh: T.Object3D | undefined) {
  assert.ok(mesh instanceof T.Mesh && mesh.material instanceof T.MeshStandardMaterial)
  const shader = { ...T.ShaderLib.standard, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0]
  mesh.material.onBeforeCompile(shader, {} as T.WebGLRenderer)
  return shader
}

test('road tyres follow independent sprung load while the machined lip settles and resumes at the real angle', () => {
  activateGraphics({ quality: 'high' })
  const car = makeVehicle(mazda, makeTune(mazda))
  const wheels = car.root.getObjectsByProperty('name', 'Tire').map(tyre => {
    const wheel = tyre.parent!
    const hub = wheel.getObjectByName('Wheel and hub')
    assert.ok(hub instanceof T.Mesh)
    assert.equal(hub.material.name, hub.name)
    const { brakeFrame, rimPhase } = compile(hub).uniforms
    const { brakeFrame: upright, tyreLoad } = compile(tyre).uniforms
    assert.equal(brakeFrame, upright)
    return { wheel, rimPhase, tyreLoad, brakeFrame }
  })
  assert.equal(wheels.length, 4)
  assert.equal(new Set(wheels.map(w => w.tyreLoad)).size, 4)
  for (let i = 0; i < 60; ++i) car.update(1/120, 38, .8, false, false)
  for (const { wheel, tyreLoad, brakeFrame } of wheels) {
    assert.ok(wheel.parent!.position.x < 0 ? tyreLoad.value > 1 : tyreLoad.value < 1)
    assert.ok(wheel.rotation.x !== 0)
    assert.equal(wheel.children.length, 3)
    for (const part of wheel.children) assert.equal(part.rotation.x, -wheel.rotation.x)
    assert.equal(brakeFrame.value.x, 1)
    assert.equal(brakeFrame.value.y, 0)
  }
  const snapshot = () => wheels.map(w => [w.tyreLoad.value, w.wheel.rotation.x, w.rimPhase.value])
  const moving = snapshot()
  car.update(0, 38, .8, false, false)
  assert.deepEqual(snapshot(), moving)
  car.update(1/120, 2, 0, true, false)
  for (const { wheel, brakeFrame } of wheels) {
    assert.equal(brakeFrame.value.x, Math.cos(wheel.rotation.x))
    for (const part of wheel.children) assert.equal(part.rotation.x, 0)
  }
  car.update(.1, 44, 0, true, false)
  car.resetMotion!()
  for (const { wheel, tyreLoad, rimPhase, brakeFrame } of wheels) {
    assert.equal(tyreLoad.value, 1)
    assert.equal(rimPhase.value, 0)
    assert.equal(brakeFrame.value.w, 0)
    for (const part of wheel.children) assert.equal(part.rotation.x, 0)
  }
})

test('High rear glass projects only a mounted blade or GT plane through the rain finish', () => {
  const tune = makeTune(mazda)
  for (const [quality, wing, spoiler, present] of [
    ['high', true, 'blade', true], ['high', true, 'gt', true],
    ['high', false, 'gt', false], ['high', true, 'lip', false],
    ['medium', true, 'blade', false], ['low', true, 'gt', false],
  ] as const) {
    activateGraphics({ quality })
    const car = makeVehicle(mazda, { ...tune, wing, spoiler })
    applyRainFinish(car.root)
    const { uniforms, fragmentShader } = compile(car.root.getObjectByName('Privacy glass'))
    assert.equal(!!uniforms.wing, present)
    assert.equal(!!uniforms.wingFoot, present)
    assert.ok((quality === 'high' ? uniforms.rainRun : uniforms.beadMap) && uniforms.wipeTime)
    assert.equal(fragmentShader.split('#include <tonemapping_fragment>').length, 2)
    if (present) {
      assert.equal(uniforms.wing.value.w, Number(spoiler === 'gt'))
      const {x,y,z} = uniforms.wingFoot.value
      assert.ok(x > 0 && x < uniforms.wing.value.x)
      assert.ok(y < uniforms.wing.value.y && z < uniforms.wing.value.z)
    }
    assert.equal(compile(car.root.getObjectByName('Bodywork')).uniforms.wing, undefined)
    assert.equal(!!compile(car.root.getObjectByName('Tire')).uniforms.tyreLoad, quality === 'high')
  }
})
