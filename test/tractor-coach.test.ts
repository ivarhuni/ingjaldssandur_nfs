import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, Group, Mesh, Vector3, type BufferGeometry, type MeshStandardMaterial, type Object3D } from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { Coach, coaches, deliver, type Finish } from '../src/coachwork'
import { activateGraphics } from '../src/graphics'
import { tones } from '../src/machine-finish'
import { spoilers } from '../src/parts'
import { Soot, stackBreath } from '../src/stack-breath'
import { makeTractor } from '../src/tractor'

const bytes = (id: string) => {
  const b = readFileSync(new URL('../public/cars/' + id + '.car', import.meta.url))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
}
const tractors = cars.filter(isTractor), farm = ['farm', ...tractors.map(car => car.id)]
const meshes = (root: Object3D) => { const all: Mesh<BufferGeometry, MeshStandardMaterial>[] = []; root.traverse(o => { if (o instanceof Mesh) all.push(o) }); return all }
const places = (root: Object3D) => { const all: number[] = []; root.traverse(o => { all.push(...o.position.toArray(), ...o.quaternion.toArray(), Number(o.visible)) }); return all }

test.beforeEach(() => { activateGraphics({ quality: 'high' }); for (const id of farm) deliver(id, bytes(id)) })
test.afterEach(() => { activateGraphics({ quality: 'low' }); for (const id of farm) deliver(id) })

test('every tractor has its own body in the game, in three copies that get lighter', () => {
  const most = [300_000, 90_000, 24_000], all: readonly string[] = ['enamel', 'guard', 'works', 'decal', 'light', 'tail', 'amber', 'lens', 'glass']
  for (const { id } of tractors) {
    assert.ok((coaches as readonly string[]).includes(id), id + ' is fetched')
    const coach = new Coach(bytes(id)), box = new Box3(), corner = new Vector3()
    let before = Infinity
    for (const level of [0, 1, 2] as const) {
      let triangles = 0
      for (const finish of all) {
        const sheet = coach.sheet(level, finish as Finish, ['street', 'blade', 'glazed']), label = [id, level, finish].join(' ')
        if (!sheet) continue
        const points = sheet.position.length / 3
        triangles += sheet.index.length / 3
        assert.ok(sheet.index.every(i => i < points), label + ' index')
        assert.ok(sheet.position.every(Number.isFinite) && sheet.uv.every(Number.isFinite), label + ' numbers')
        assert.ok(sheet.bake.every(b => b >= 0 && b <= 1), label + ' light')
        for (let i = 0; i < points; i += 97) {
          assert.ok(Math.abs(Math.hypot(...sheet.normal.subarray(3 * i, 3 * i + 3)) - 1) < .02, label + ' normal')
          if (!level) box.expandByPoint(corner.fromArray(sheet.position, 3 * i))
        }
        // What it is, and whether it shakes with the engine.
        if (finish === 'works') for (let i = 0; i < points; i++) {
          assert.ok(sheet.uv[2 * i] >= 0 && sheet.uv[2 * i] < tones.length, label + ' tone')
          assert.ok(sheet.uv[2 * i + 1] >= 0 && sheet.uv[2 * i + 1] < 3.01, label + ' oil')
        }
      }
      assert.ok(triangles > 1000 && triangles < most[level] && triangles < before, id + ' copy ' + level + ': ' + triangles)
      before = triangles
    }
    assert.ok(Math.abs(box.min.x + box.max.x) < .12 && box.max.x - box.min.x > 1.4 && box.max.x - box.min.x < 2.7, id + ' width ' + box.min.x + ' ' + box.max.x)
    assert.ok(box.max.z - box.min.z > 2.6 && box.max.z - box.min.z < 5.2, id + ' length')
  }
})

test('every kit, wing and cab of a tractor comes together, red, under a roof and with light on each corner', () => {
  for (const car of tractors) for (const kit of ['street', 'rally', 'turbo'] as const) for (const cab of ['glazed', 'retro'] as const)
    for (const spoiler of kit === 'street' ? spoilers : [spoilers[0]]) {
      const model = makeTractor(car, { ...makeTune(car), kit, cab, spoiler }), all = meshes(model.root), label = [car.id, kit, cab, spoiler].join(' ')
      for (const mesh of all) {
        const { position, bake } = mesh.geometry.attributes
        assert.ok(position.count > 0, label + ' ' + mesh.name + ' is empty')
        if (bake) assert.equal(bake.count, position.count, label + ' ' + mesh.name)
        // A mesh without the attribute would read darkness.
        if (!Array.isArray(mesh.material) && /openSky = bake/.test(String(mesh.material.onBeforeCompile))) assert.ok(bake, label + ' ' + mesh.name)
      }
      const enamel = all.find(m => m.name === 'Coach enamel')!
      assert.equal(enamel.material.color.getHexString(), car.paint.slice(1), label)
      assert.equal(all.some(m => m.name === 'Cab glass'), cab === 'glazed', label + ' glass')
      for (const name of ['Front axle', 'King pin', 'Drag link', 'Fan']) assert.ok(model.root.getObjectByName(name), label + ' ' + name)
      // A roof over the driver, at least a hand above the eyes.
      const top = new Box3()
      for (const m of all) if (['Coach enamel', 'Polished steel'].includes(m.name)) {
        const { position } = m.geometry.attributes, p = new Vector3()
        for (let i = 0; i < position.count; i++) if (Math.abs(position.getX(i)) < .3 && Math.abs(position.getZ(i) - .8) < .3) top.expandByPoint(p.fromBufferAttribute(position, i))
      }
      assert.ok(top.max.y > 1.95, label + ' roof at ' + top.max.y)
    }
})

test('fan, lid, axle and links move with the drive and stand where they stood after a new start', () => {
  for (const car of tractors) {
    const model = makeTractor(car, makeTune(car))
    const start = () => { model.resetMotion?.(); model.update(0, 0, 0, false, false) }
    start()
    const still = places(model.root), fan = model.root.getObjectByName('Fan')!, pin = model.root.getObjectByName('King pin')!
    for (let i = 0; i < 50; i++) model.update(1 / 60, 24, .6, false, false)
    assert.notEqual(fan.rotation.z, 0, car.id)
    assert.ok(Math.abs(pin.rotation.y) > .02, car.id + ' steers')
    const halted = fan.rotation.z
    model.update(0, 24, .6, false, false)
    assert.equal(fan.rotation.z, halted, car.id + ' stands in a pause')
    start()
    const again = places(model.root)
    assert.equal(again.length, still.length, car.id)
    for (let i = 0; i < still.length; i++) assert.ok(Math.abs(again[i] - still[i]) < 1e-6, car.id + ' part ' + i + ': ' + still[i] + ' ' + again[i])
  }
})

test('a diesel puffs when the driver stands on it and has cleared half a second later', () => {
  const soot = new Soot()
  let speed = 5
  for (let i = 0; i < 120; i++) soot.update(1 / 60, speed, false, 0)
  const calm = soot.level
  assert.ok(calm < .12, 'steady ' + calm)
  let most = 0
  for (let i = 0; i < 20; i++) most = Math.max(most, soot.update(1 / 60, speed += .13, false, 0))
  assert.ok(most > .4, 'pull ' + most)
  for (let i = 0; i < 45; i++) soot.update(1 / 60, speed, false, 0)
  assert.ok(soot.level < .2, 'cleared ' + soot.level)
  assert.equal(soot.update(0, 0, true, 1), soot.level, 'a pause holds it')
  soot.reset()
  assert.equal(soot.level, 0)
})

test('smoke and fire share one draw that is there only while there is something to see', () => {
  const parent = new Group(), breathe = stackBreath(parent, [{ at: [.3, 2, -1], way: [0, 1, 0], radius: .05 }, { at: [-.3, 2, -1], way: [0, 1, 0], radius: .05 }])
  const [mesh] = meshes(parent)
  assert.equal(parent.children.length, 1)
  assert.equal(mesh.visible, false)
  breathe(1 / 60, 10, .5, 0)
  assert.equal(mesh.visible, true)
  breathe(1 / 60, 10, 0, 0)
  assert.equal(mesh.visible, false)
  breathe(1 / 60, 10, 0, 1)
  assert.equal(mesh.visible, true)
  assert.ok([...mesh.geometry.attributes.position.array].every(Number.isFinite))
})

test('without its file a tractor is still built the old way', () => {
  for (const id of farm) deliver(id)
  for (const car of tractors) {
    const model = makeTractor(car, makeTune(car))
    assert.equal(model.root.getObjectByName('Front axle'), undefined, car.id)
    assert.ok(meshes(model.root).length > 6, car.id)
  }
})
