import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { applyTreadDust } from '../src/tread-dust'
import { makeVehicle } from '../src/vehicle'
import { makeWheel, setWheelSpeed } from '../src/wheel'

function compile(material: T.MeshStandardMaterial) {
  const shader = { ...T.ShaderLib.standard, uniforms: {} } as Parameters<T.Material['onBeforeCompile']>[0]
  material.onBeforeCompile(shader, {} as T.WebGLRenderer)
  return shader
}

function rubber(wheel: T.Group) {
  const tyre = wheel.getObjectByName('Tire')
  assert.ok(tyre instanceof T.Mesh && tyre.material instanceof T.MeshStandardMaterial)
  return tyre.material
}

test('all vehicles keep their original meshes and only their tyre materials change', () => {
  for (const car of cars) {
    const { root } = makeVehicle(car, makeTune(car))
    const amount = new T.Uniform(0)
    const before = new Map<T.Mesh, { geometry: T.BufferGeometry, mat: T.Material, key: string, version: number }>()
    root.traverse(node => {
      if (!(node instanceof T.Mesh) || !(node.material instanceof T.Material)) return
      const mat = node.material
      before.set(node, { geometry: node.geometry, mat, key: mat.customProgramCacheKey(), version: mat.version })
    })
    applyTreadDust(root, amount, false)
    applyTreadDust(root, amount, false)
    let tyres = 0
    root.traverse(node => {
      if (!(node instanceof T.Mesh) || !(node.material instanceof T.Material)) return
      const original = before.get(node)!
      assert.equal(node.geometry, original.geometry)
      assert.equal(node.material, original.mat)
      before.delete(node)
      if (node.name === 'Tire') {
        tyres++
        assert.ok(node.material instanceof T.MeshStandardMaterial)
        assert.notEqual(node.material.customProgramCacheKey(), original.key)
        assert.equal(node.material.version, original.version + 1)
        assert.equal(compile(node.material).uniforms.treadDust, amount)
      } else {
        assert.equal(node.material.customProgramCacheKey(), original.key)
        assert.equal(node.material.version, original.version)
      }
    })
    assert.equal(before.size, 0)
    assert.equal(tyres, car.id==='motorbike'?2:4, car.id)
  }
})

test('dust follows the filtered exposure and takes no extra samples or animation state', () => {
  for (const broad of [true, false]) {
    const wheel = makeWheel(.86, .69, '#ff331e', -1, broad)
    const amount = new T.Uniform(0)
    const mat = rubber(wheel), map = mat.map, clean = compile(mat)
    applyTreadDust(wheel, amount, false)
    const shader = compile(mat)
    assert.equal(mat.map, map)
    assert.equal(shader.uniforms.wheelSpin, clean.uniforms.wheelSpin)
    assert.equal(shader.uniforms.treadPhase, clean.uniforms.treadPhase)
    const fragment = shader.fragmentShader
    assert.equal(fragment.match(/texture2D\(/g)?.length, clean.fragmentShader.match(/texture2D\(/g)?.length)
    const guard = fragment.indexOf('if (treadDust > 0.)')
    assert.ok(guard > fragment.indexOf('#include <color_fragment>'))
    assert.ok(guard < fragment.indexOf('#include <normal_fragment_begin>'))
    assert.equal(shader.uniforms.treadDust.value, 0)
    const version = mat.version
    amount.value = .73
    wheel.rotation.x = -.51
    setWheelSpeed(wheel, 43, .86, 1 / 60)
    assert.equal(shader.uniforms.wheelSpin.value, 50)
    assert.equal(shader.uniforms.treadDust.value, .73)
    if (broad) {
      const phase = shader.uniforms.treadPhase.value.clone()
      assert.ok(phase.z > 0)
      setWheelSpeed(wheel, 43, .86, 0)
      assert.deepEqual(shader.uniforms.treadPhase.value, phase)
    }
    amount.value = 0
    assert.equal(shader.uniforms.treadDust.value, 0)
    assert.equal(mat.version, version)
  }
})

test('broad chevrons hold more sediment and damp pigment is darker without another program', () => {
  function finish(broad: boolean, wet: boolean) {
    const wheel = makeWheel(.6, .4, '#ff331e', 1, broad)
    applyTreadDust(wheel, new T.Uniform(1), wet)
    const mat = rubber(wheel), shader = compile(mat)
    return { key: mat.customProgramCacheKey(), pigment: shader.uniforms.treadPigment.value as T.Color }
  }
  for (const wet of [false, true]) {
    const broad = finish(true, wet), narrow = finish(false, wet)
    assert.notEqual(broad.key, narrow.key)
    for (const channel of ['r', 'g', 'b'] as const) {
      assert.ok(broad.pigment[channel] > narrow.pigment[channel])
      assert.ok(narrow.pigment[channel] > 0)
    }
  }
  for (const broad of [false, true]) {
    const dry = finish(broad, false), damp = finish(broad, true)
    assert.equal(dry.key, damp.key)
    for (const channel of ['r', 'g', 'b'] as const) assert.ok(dry.pigment[channel] > damp.pigment[channel])
  }
})
