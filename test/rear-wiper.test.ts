import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { applyRainFinish } from '../src/rain-paint'
import { makeVehicle } from '../src/vehicle'
import type { Car } from '../src/types'

const hatches = ['cx30', 'volvo', 'cx3', 'legacy01'] as const

function make(id: Car['id']) {
  const car = cars.find(c => c.id === id)!
  const { root, update, resetMotion } = makeVehicle(car, makeTune(car))
  const arm = root.getObjectByName('Rear wiper')
  const glass = root.getObjectByName('Privacy glass')
  assert.ok(glass instanceof T.Mesh && glass.material instanceof T.MeshStandardMaterial)
  const material = glass.material
  const advance = (dt: number, motion = true) => update(dt, 20, 0, false, false, motion)
  function wet() {
    applyRainFinish(root)
    const shader = { ...T.ShaderLib.standard, uniforms: {} } as T.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader, {} as T.WebGLRenderer)
    return { ...shader, key: material.customProgramCacheKey() }
  }
  return { arm, glass, advance, wet, resetMotion }
}

test('only wet hatch glass selects the sweep program and each car owns its motor clock', () => {
  const programs = new Set<string>(), clocks = new Set()
  for (const id of hatches) {
    const { wet } = make(id)
    const shader = wet()
    programs.add(shader.key)
    clocks.add(shader.uniforms.wipeTime)
    assert.equal(wet().uniforms.wipeTime, shader.uniforms.wipeTime)
    assert.match(shader.fragmentShader, /wet \*= .*fan/)
  }
  assert.equal(programs.size, 1)
  assert.equal(clocks.size, hatches.length)
  for (const id of ['corolla', 'lancer', 'legacy03'] as const) {
    const { arm, wet } = make(id)
    assert.equal(arm, undefined)
    const shader = wet()
    assert.ok(!programs.has(shader.key))
    assert.doesNotMatch(shader.fragmentShader, /wipeTime/)
  }
})

test('sweep follows elapsed race time, freezes on redraw and parks on retry or reduced motion', () => {
  const { advance, arm, wet, resetMotion } = make('cx30')
  assert.ok(arm instanceof T.Mesh)
  const p = arm.geometry.attributes.position
  const park = p.array.slice(), initial = p.version
  advance(1.1)
  assert.equal(p.version, initial, 'dry finish stays parked')
  const clock = wet().uniforms.wipeTime
  advance(.8)
  assert.equal(p.version, initial)
  advance(.3)
  const midway = p.array.slice(), moving = p.version, time = clock.value
  assert.notDeepEqual(midway, park)
  advance(0)
  assert.equal(p.version, moving)
  assert.equal(clock.value, time)
  assert.ok(resetMotion)
  resetMotion()
  assert.deepEqual(p.array, park)
  assert.ok(clock.value < 0)
  for (let i = 0; i < 132; i++) advance(1 / 120)
  assert.deepEqual(p.array, midway)
  advance(.1, false)
  assert.deepEqual(p.array, park)
  advance(2)
  assert.deepEqual(p.array, park)
  const resting = p.version
  advance(.8)
  assert.equal(p.version, resting)
  advance(1.75)
  assert.deepEqual(p.array, midway)
})

test('the moving lip tracks the cleared fan on the curved glass throughout both strokes', () => {
  for (const id of hatches) {
    const { advance, arm, glass, wet } = make(id)
    assert.ok(arm instanceof T.Mesh)
    const { spindle, blade, sweepArc } = wet().uniforms
    const origin: T.Vector4 = spindle.value
    const { x: y, y: z, z: inner, w: lift } = blade.value as T.Vector4
    // The hatch shares a material with all other panes. No triangle on the
    // side windows or windscreen may overlap the shader's bounding region.
    const { index, attributes: { position, normal } } = glass.geometry
    const bounds = new T.Box3(), vertex = new T.Vector3()
    for (let n = 0; n < index.count; n += 3) {
      bounds.makeEmpty()
      for (let j = 0; j < 3; j++) bounds.expandByPoint(vertex.fromBufferAttribute(position, index.getX(n + j)))
      if (bounds.max.z < origin.z - origin.w || bounds.min.x > origin.w || bounds.max.x < -origin.w) continue
      if ((bounds.max.y - origin.y) * y + (bounds.min.z - origin.z) * z <= 0) continue
      const face = index.getX(n)
      assert.ok(y * normal.getZ(face) - z * normal.getY(face) > .7, id + ' reached an unrelated pane')
    }
    const ray = new T.Raycaster()
    ray.ray.direction.set(0, z, -y)
    // Probe the outside, middle and heel of the lip along the shader's fan.
    for (let i = 0; i <= 22; i++) {
      advance(i ? .05 : .84)
      const phase = Math.min(.52, Math.min(i, 22 - i) * .05)
      const angle = sweepArc.value * (1 - Math.cos(Math.PI * phase / .52)) / 2
      const c = Math.cos(angle), s = Math.sin(angle)
      for (const u of [.03, .5, .97]) {
        const radius = T.MathUtils.lerp(inner, origin.w, u)
        const r = Math.sqrt(radius ** 2 - lift ** 2)
        const up = r * s + lift * c
        ray.ray.origin.set(origin.x - r * c + lift * s, origin.y + y * up - z * .12, origin.z + z * up + y * .12)
        const lip = ray.intersectObject(arm, false).at(-1)
        const pane = ray.intersectObject(glass, false)[0]
        assert.ok(lip && pane && Math.abs(pane.distance - lip.distance) < .005, id + ' at step ' + i)
      }
    }
  }
})
