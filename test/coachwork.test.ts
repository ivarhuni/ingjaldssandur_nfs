import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, Mesh, Vector3, type MeshStandardMaterial, type Object3D } from 'three'
import { cars, makeTune } from '../src/cars'
import { Coach, coaches, coachOf, deliver, finishes } from '../src/coachwork'
import { activateGraphics } from '../src/graphics'
import { spoilers } from '../src/parts'
import { makeVehicle } from '../src/vehicle'

const bytes = (id: string) => {
  const b = readFileSync(new URL('../public/cars/' + id + '.car', import.meta.url))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}
// Tractors and their wheels have a test of their own (tractor-coach.test.ts).
const bodies = coaches.filter(id => id !== 'wheels' && id !== 'farm' && id !== 'motorbike' && !id.startsWith('massey'))
const meshes = (root: Object3D) => { const all: Mesh[] = []; root.traverse(o => { if (o instanceof Mesh) all.push(o) }); return all }

test.beforeEach(() => activateGraphics({ quality: 'high' }))
test.afterEach(() => { activateGraphics({ quality: 'low' }); for (const id of coaches) deliver(id) })

test('every body file holds three whole copies of its car, each lighter than the last', () => {
  const most = [300_000, 90_000, 30_000], at = new Vector3()
  for (const id of bodies) {
    const coach = new Coach(bytes(id)), box = new Box3()
    let before = Infinity
    for (const level of [0, 1, 2] as const) {
      let triangles = 0
      for (const finish of finishes) {
        const sheet = coach.sheet(level, finish, ['street', 'blade'])
        if (!sheet) continue
        const points = sheet.position.length / 3, label = [id, level, finish].join(' ')
        triangles += sheet.index.length / 3
        assert.ok(sheet.index.every(i => i < points), label + ' index')
        assert.ok(sheet.position.every(Number.isFinite) && sheet.uv.every(Number.isFinite), label + ' numbers')
        assert.ok(sheet.bake.every(b => b >= 0 && b <= 1), label + ' light')
        for (let i = 0; i < points; i += 97) {
          const n = sheet.normal.subarray(3 * i, 3 * i + 3)
          assert.ok(Math.abs(Math.hypot(...n) - 1) < .01, label + ' normal')
        }
        // The skin may lie on either sheet: the Legacys have their bumpers on the livery's.
        if (!level && (finish === 'paint' || finish === 'wrap')) for (let i = 0; i < points; i++) box.expandByPoint(at.fromArray(sheet.position, 3 * i))
      }
      assert.ok(triangles > 1000 && triangles < most[level] && triangles < before, id + ' copy ' + level + ': ' + triangles)
      before = triangles
    }
    // Both halves are there, and the car is as big as a car.
    assert.ok(Math.abs(box.min.x + box.max.x) < .01, id + ' stands off its centre line')
    assert.ok(box.max.x - box.min.x > 1.4 && box.max.x - box.min.x < 2.3 && box.max.z - box.min.z > 3.2 && box.max.z - box.min.z < 5.2, id + ' size')
  }
})

test('every kit and wing of a modelled car comes together with light on each corner', () => {
  for (const id of coaches) deliver(id, bytes(id))
  for (const id of bodies) {
    const car = cars.find(c => c.id === id)!, tune = makeTune(car)
    for (const kit of ['street', 'rally', 'turbo'] as const) for (const spoiler of spoilers) {
      const model = makeVehicle(car, { ...tune, kit, spoiler }), label = [id, kit, spoiler].join(' ')
      let modelled = 0, shaded = 0
      for (const mesh of meshes(model.root)) {
        const { position, bake } = mesh.geometry.attributes
        assert.ok(position.count > 0, label + ' ' + mesh.name + ' is empty')
        if (bake) { assert.equal(bake.count, position.count, label + ' ' + mesh.name); modelled++ }
        const material = mesh.material as MeshStandardMaterial
        // A mesh without the attribute would read darkness.
        if (!Array.isArray(material) && /openSky = bake/.test(String(material.onBeforeCompile))) { assert.ok(bake, label + ' ' + mesh.name); shaded++ }
      }
      assert.ok(modelled > 6 && shaded > 4, label + ' has a modelled body')
    }
  }
})

test('forged wheels stand on every road car, blur at speed and come to rest again', () => {
  for (const id of coaches) deliver(id, bytes(id))
  for (const car of cars.filter(c => !c.id.startsWith('massey') && c.id !== 'motorbike')) {
    const model = makeVehicle(car, makeTune(car)), parts = meshes(model.root).filter(m => m.userData.forged)
    assert.equal(parts.filter(m => m.name === 'Tire').length, 4, car.id)
    assert.equal(parts.filter(m => m.name === 'Calliper').length, 4, car.id)
    const swept = parts.filter(m => m.name === 'Swept spokes')
    assert.ok(swept.every(m => !m.visible), car.id + ' stands')
    for (let i = 0; i < 90; i++) model.update(1 / 60, 50, 0, false, false)
    assert.ok(swept.every(m => m.visible), car.id + ' runs')
    model.resetMotion?.()
    assert.ok(swept.every(m => !m.visible), car.id + ' rests')
  }
})

test('without its file, or with a broken one, a car is still built', () => {
  assert.equal(coachOf('cx30'), undefined)
  const car = cars.find(c => c.id === 'cx30')!
  assert.ok(meshes(makeVehicle(car, makeTune(car)).root).length > 6)
  assert.throws(() => deliver('cx30', new TextEncoder().encode('<!doctype html><html>').buffer as ArrayBuffer), /Not a file of a car/)
  assert.equal(coachOf('cx30'), undefined)
})
