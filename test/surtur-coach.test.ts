import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, Mesh, Vector3, type BufferGeometry, type MeshStandardMaterial, type Object3D } from 'three'
import { cars, makeTune } from '../src/cars'
import { Coach, coaches, deliver, type Finish } from '../src/coachwork'
import { activateGraphics } from '../src/graphics'
import { tones } from '../src/machine-finish'
import { makeMotorbike } from '../src/motorbike'
import { rims, spoilers } from '../src/parts'
import { restingLoad } from '../src/sprung-body'

const spec = cars.find(c => c.id === 'motorbike')!, tune = makeTune(spec)
const bytes = () => { const b = readFileSync(new URL('../public/cars/motorbike.car', import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
const meshes = (root: Object3D) => { const all: Mesh<BufferGeometry, MeshStandardMaterial>[] = []; root.traverse(o => { if (o instanceof Mesh) all.push(o) }); return all }

test.beforeEach(() => { activateGraphics({ quality: 'high' }); deliver('motorbike', bytes()) })
test.afterEach(() => { activateGraphics({ quality: 'low' }); deliver('motorbike') })

test('the bike has a body in the game, in three copies that get lighter, as long and wide as the old one', () => {
  assert.ok((coaches as readonly string[]).includes('motorbike'))
  const coach = new Coach(bytes()), box = new Box3(), corner = new Vector3(), most = [230_000, 80_000, 16_000]
  let before = Infinity
  for (const level of [0, 1, 2] as const) {
    let triangles = 0
    for (const finish of ['paint', 'works', 'decal']) {
      const sheet = coach.sheet(level, finish as Finish, ['street', 'blade'])!
      triangles += sheet.index.length / 3
      assert.ok(sheet.position.every(Number.isFinite) && sheet.uv.every(Number.isFinite) && sheet.bake.every(b => b >= 0 && b <= 1), level + finish)
      if (finish === 'works') for (let i = 0; i < sheet.bake.length; i++) assert.ok(sheet.uv[2 * i] >= 0 && sheet.uv[2 * i] < tones.length, 'tone')
      if (!level) for (let i = 0; i < sheet.position.length; i += 3) box.expandByPoint(corner.fromArray(sheet.position, i))
    }
    assert.ok(triangles > 1000 && triangles < most[level] && triangles < before, level + ': ' + triangles)
    before = triangles
  }
  assert.ok(box.max.x < .5 && box.min.x > -.5 && box.min.y > .08 && box.max.y < 1.2, JSON.stringify(box))
  assert.ok(box.min.z > -1.1 && box.max.z < 1.05, JSON.stringify(box))
})

test('every kit, wing and casting of the bike comes together with light on each corner', () => {
  for (const kit of ['street', 'rally', 'turbo'] as const) for (const spoiler of kit === 'street' ? spoilers : [spoilers[0]]) for (const rim of kit === 'street' && spoiler === spoilers[0] ? rims : [rims[0]]) {
    const model = makeMotorbike(spec, { ...tune, kit, spoiler, rim }), all = meshes(model.root), label = [kit, spoiler, rim].join(' ')
    for (const mesh of all) {
      const { position, bake } = mesh.geometry.attributes
      assert.ok(position.count > 0, label + ' ' + mesh.name + ' is empty')
      if (/openSky = bake/.test(String(mesh.material.onBeforeCompile))) assert.ok(bake, label + ' ' + mesh.name)
      if (bake) assert.equal(bake.count, position.count, label + ' ' + mesh.name)
    }
    for (const name of ['Fork head', 'Swing arm', 'Rider helmet', 'Front wheel', 'Rear wheel']) assert.ok(model.root.getObjectByName(name), label + ' ' + name)
    assert.equal(all.filter(m => m.name === 'Dish').length, 2, label)
    assert.equal(all.filter(m => m.name === 'Swept dish' && m.visible).length, 0, label)
  }
})

test('fork legs stay on the front axle and in the yokes, the arm on the rear axle, however she dives and steers', () => {
  const model = makeMotorbike(spec, tune), { root } = model, load = restingLoad(), at = new Vector3(), to = new Vector3()
  const stem = root.getObjectByName('Steering stem')!, head = root.getObjectByName('Fork head')!, arm = root.getObjectByName('Swing arm')!, rear = root.getObjectByName('Rear wheel')!
  const rake = head.position.clone().sub(stem.position), reach = rear.position.clone().sub(arm.position)
  model.resetMotion!()
  for (const o of [stem, head, arm]) assert.ok(Math.abs(Math.abs(o.quaternion.w) - 1) < 1e-7, o.name + ' at rest')
  for (const [along, across, steer] of [[-14, 0, 0], [9, 0, 1], [0, 22, .6], [-8, -20, -1], [0, 0, 1]]) {
    for (let i = 0; i < 40; i++) model.update(1 / 60, along === 0 && across === 0 ? 1 : 24, steer, along < 0, false, true, 0, undefined, { ...load, along, across })
    root.updateMatrixWorld(true)
    // The way the legs point from the wheel meets the head, and both ends turn alike.
    const legs = stem.localToWorld(at.copy(rake).normalize().multiplyScalar(head.getWorldPosition(to).distanceTo(stem.getWorldPosition(new Vector3()))))
    assert.ok(legs.distanceTo(head.getWorldPosition(to)) < .002, 'legs miss the yokes by ' + legs.distanceTo(to))
    assert.ok(stem.getWorldQuaternion(stem.quaternion.clone()).angleTo(head.getWorldQuaternion(head.quaternion.clone())) < 1e-3)
    const axle = arm.localToWorld(at.copy(reach))
    assert.ok(axle.distanceTo(rear.getWorldPosition(to)) < .02, 'arm misses the axle by ' + axle.distanceTo(to))
  }
  model.resetMotion!()
  for (const o of [stem, head, arm]) assert.ok(Math.abs(Math.abs(o.quaternion.w) - 1) < 1e-7, o.name + ' after a new start')
})

test('forces of a bend lean her as far as they ask', () => {
  const model = makeMotorbike(spec, tune), bank = model.root.getObjectByName('Lean pivot')!, load = restingLoad()
  for (const across of [26, -26]) {
    for (let i = 0; i < 90; i++) model.update(1 / 60, 40, Math.sign(across) * .5, false, false, true, 0, undefined, { ...load, across })
    const lean = bank.rotation.z * 180 / Math.PI
    assert.ok(across > 0 ? lean < -36 : lean > 36, lean + ' degrees')
    assert.ok(Math.abs(lean) < 45)
  }
})

test('spokes give way to a swept face at speed and come back', () => {
  const model = makeMotorbike(spec, tune), all = meshes(model.root), spokes = all.filter(m => m.name === 'Dish'), swept = all.filter(m => m.name === 'Swept dish')
  model.update(1 / 60, 40, 0, false, false)
  assert.ok(spokes.every(m => !m.visible) && swept.every(m => m.visible))
  model.update(1 / 60, 0, 0, false, false)
  assert.ok(spokes.every(m => m.visible) && swept.every(m => !m.visible))
})

test('without its file the bike is still built the old way', () => {
  deliver('motorbike')
  const model = makeMotorbike(spec, tune)
  assert.equal(model.root.getObjectByName('Fork head'), undefined)
  assert.ok(meshes(model.root).length > 6)
})
