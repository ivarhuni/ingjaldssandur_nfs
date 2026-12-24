import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics } from '../src/graphics'
import { FarmKit } from '../src/farm-kit'
import { fence } from '../src/farm-fence'
import { clearFarms, deliverFarms, farmFiles, farmSheet, hasFarmModel } from '../src/farm-models'
import { farmSurfaces } from '../src/farm-surface'
import { gathered, melt, stand } from '../src/farm-things'
import { buildingModel, standFarm } from '../src/farm-stand'
import { farmLife, farmPlaces } from '../src/farm-life'
import { linePlaces } from '../src/farm-line'
import { parcels } from '../src/farm-parcels'
import { makeScenery } from '../src/scenery'
import { drain } from '../src/steps'
import { tracks } from '../src/tracks'

const files = farmFiles.filter(name => name.endsWith('.farm'))
function furnish(t: { after(work: () => void): void }) {
  t.after(() => { clearFarms(); activateGraphics({ quality: 'low' }) })
  for (const name of files) {
    const b = readFileSync('public/farms/' + name)
    deliverFarms(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
  }
  activateGraphics({ quality: 'high' })
}
const named = (root: T.Object3D, name: string) => { const all: T.Object3D[] = []; root.traverse(o => { if (o.name === name) all.push(o) }); return all }

test('every modelled building and thing has corners that make sense in all three copies', t => {
  furnish(t)
  const ids = ['brekka', 'brekka-garage', 'brekka-sheepFront', 'brekka-sheepBack', 'tank', 'trailer', 'washing', 'post', 'gate', 'pole', 'yardlamp', 'flagpole']
  for (const id of ids) {
    let last = Infinity
    for (const level of [0, 1, 2] as const) {
      const s = farmSheet(id, level)!
      const n = s.position.length / 3
      assert.ok(n > 0 && s.index.length % 3 === 0 && s.index.length > 0, id + level)
      assert.ok(s.index.every(i => i < n), id + level)
      assert.ok(s.position.every(Number.isFinite), id + level)
      assert.ok(s.make.every((v, i) => i % 4 || v < farmSurfaces.length), id + level)
      assert.ok(s.index.length <= last, id + ' grows with the distance')
      last = s.index.length
    }
  }
})

test('the house at Brekka keeps its roof, its eaves and its walls where the signs and lights expect them', t => {
  furnish(t)
  const g = farmSheet('brekka', 0)!, box = new T.Box3().setFromArray(g.position)
  assert.ok(Math.abs(box.max.y - 6.62) < .12, 'ridge ' + box.max.y)
  assert.ok(box.max.x < 7.1 / 2 + 1.9 && box.min.x > -7.1 / 2 - 1.9)
  assert.ok(box.max.z < 13.6 / 2 + .8 && box.min.z > -13.6 / 2 - 2.2)
})

test('things melted together keep their size, their light and their way up', () => {
  const sheet = { position: new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, -1]), normal: new Int8Array([0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0]), uv: new Int16Array(6),
    tint: new Uint8Array(12).fill(200), make: new Uint8Array(12).fill(3), index: new Uint16Array([0, 1, 2]) }
  const turned = new T.Matrix4().makeRotationZ(Math.PI / 2).setPosition(5, 0, 0)
  const all = melt([{ sheet, at: new T.Matrix4() }, { sheet, at: turned, tone: .5 }])
  assert.deepEqual([...all.index], [0, 1, 2, 3, 4, 5])
  assert.deepEqual([...all.position.slice(12, 15)].map(v => Math.round(v * 1000) / 1000), [5, 1, 0])
  assert.deepEqual([...all.normal.slice(12, 15)], [-127, 0, 0])
  assert.equal(all.tint[12], 100)
  assert.equal(all.tint[15], 200)
})

test('without files, and on Low, the plain farms are built', t => {
  const kit = new FarmKit(() => 0, 'day')
  activateGraphics({ quality: 'high' })
  t.after(() => activateGraphics({ quality: 'low' }))
  assert.equal(standFarm(kit.world.ground(0, 0), 'brekka'), false)
  furnish(t)
  activateGraphics({ quality: 'low' })
  assert.equal(standFarm(kit.world.ground(0, 0), 'brekka'), false)
  assert.equal(stand('yard', { p: kit.world.ground(0, 0), id: 'tank' }), false)
  activateGraphics({ quality: 'medium' })
  assert.equal(standFarm(kit.world.ground(0, 0), 'brekka'), true)
})

test('sheep netting runs from post to post along the ground, and opens at a gate', t => {
  furnish(t)
  const kit = new FarmKit((x, z) => .075 * z - .01 * x, 'sunset')
  const frames = Array.from({ length: 12 }, (_, i) => kit.world.ground(0, i * 4.12))
  frames.forEach((p, i) => fence(p, frames[i - 1] ?? null, i === 6))
  fence(kit.world.ground(60, 0), null, false)
  const group = kit.finish()
  assert.equal(group.children.length, 2)
  const net = named(group, 'Farms · fence · netting')[0] as T.Mesh, lod = group.children[0]
  const p = net.geometry.getAttribute('position'), uv = net.geometry.getAttribute('uv')
  let foot = 0, gap = 0
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + lod.position.x, y = p.getY(i) + lod.position.y, z = p.getZ(i) + lod.position.z, h = y - kit.height(x, z)
    if (!uv.getY(i)) { foot++; assert.ok(h > 0 && h < .1, 'foot ' + h) }
    else assert.ok(h > .7 && h < 1.2, 'wire ' + h)
    if (z > 5 * 4.12 + .01 && z < 6 * 4.12 - .01) gap++
  }
  assert.ok(foot > 50)
  assert.equal(gap, 0)
  // The wire bends less light than it hides, so it casts no shadow of a wall.
  assert.equal((net.material as T.Material).transparent, true)
})

test('the valley stands its farms with few draws and hides nothing on the course', t => {
  furnish(t)
  const track = tracks.find(t => t.id === 'brekka')!
  const root = makeScenery(track, 'day')
  assert.equal(named(root, 'Farms · brekka').length > 0, true)
  const yard = named(root, 'Farms · Brekka yard')
  assert.ok(yard.length)
  let nets = 0
  root.traverse(o => { if (o instanceof T.LOD && /fence/.test(o.name)) nets++ })
  assert.ok(nets > 4 && nets < 60, 'runs of fence ' + nets)
  assert.equal(hasFarmModel('brekka'), true)
})

test('a yard falls away with the distance and leaves nothing behind', t => {
  furnish(t)
  const kit = new FarmKit(() => 0, 'day')
  const lod = drain(gathered(kit, 'yard', [{ p: kit.world.ground(3, 4), id: 'tank' }, { p: kit.world.ground(9, 4), id: 'ball' }], [10, 40, 90]))
  assert.equal(lod.levels.length, 4)
  assert.equal((lod.levels[3].object as T.Mesh).isMesh, undefined)
  assert.ok(lod.levels[1].distance > 12)
})

test('every farm on the map has a model, and all that lies about its yard', t => {
  furnish(t)
  const plain = new Set(['church', 'cellar', 'walls', 'footing'])
  for (const [type, , , , w, d] of parcels) if (!plain.has(type)) assert.equal(hasFarmModel(buildingModel(type, w, d)), true, type + ' ' + w)
  for (const [id, farm] of Object.entries(farmPlaces)) {
    assert.equal(hasFarmModel(id), true, id)
    for (const [thing] of farm.things ?? []) assert.equal(hasFarmModel(thing), true, id + ': ' + thing)
  }
  for (const id of ['weeds', 'naust', 'boat', 'driftwood', 'barrel', 'cairn', 'postbox', 'churns', 'ruin-a', 'ruin-b', 'ruin-c']) assert.equal(hasFarmModel(id), true, id)
  // Brekka has no chimney.
  assert.equal(farmPlaces.brekka.smoke, undefined)
})

test('the line with the electricity goes from the sea to Hraun in even steps, the same on every route', () => {
  const here = linePlaces({ lat: 66.04, lon: -23.69 }), there = linePlaces({ lat: 66.03, lon: -23.68 })
  assert.equal(here.length, there.length)
  for (let i = 1; i < here.length; i++) {
    const gap = Math.hypot(here[i].x - here[i - 1].x, here[i].z - here[i - 1].z)
    assert.ok(gap > 35 && gap < 50.01, 'gap ' + gap)
    assert.ok(Math.abs(here[i].x - there[i].x - (here[0].x - there[0].x)) < 1e-6)
  }
})

test('smoke rises only from a chimney, and follows the clock of the scene', t => {
  furnish(t)
  const kit = new FarmKit(() => 0, 'day')
  farmLife(kit.world.ground(0, 0), 'hraun', 15, 11, () => true)
  farmLife(kit.world.ground(90, 0), 'brekka', 7.1, 13.6, () => true)
  const smoke = named(kit.finish(), 'Farms · chimney smoke').filter(o => o instanceof T.Mesh) as T.Mesh<T.BufferGeometry, T.ShaderMaterial>[]
  assert.equal(smoke.length, 1)
  assert.equal(smoke[0].material.uniforms.clock, kit.time)
})

test('nothing that the farms have been given stands on the road', t => {
  furnish(t)
  for (const id of ['hraun', 'saebol', 'vonarland'] as const) {
    const track = tracks.find(t => t.id === id)!, root = makeScenery(track, 'day')
    let things = 0
    const road = Array.from({ length: Math.ceil(track.length / 5) }, (_, i) => track.at(i * 5).position), p = new T.Vector3()
    root.updateMatrixWorld(true)
    root.traverse(o => {
      if (!(o instanceof T.LOD) || !/home field|ruin|road post|boat house|cairn|yard/.test(o.name)) return
      const mesh = o.levels[0].object as T.Mesh, at = mesh.geometry?.getAttribute('position')
      if (!at) return
      things++
      for (let i = 0; i < at.count; i += 61) {
        p.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld)
        for (const q of road) if (Math.abs(q.x - p.x) < 9 && Math.abs(q.z - p.z) < 9) assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > track.width / 2 + .3, id + ': ' + o.name)
      }
    })
    assert.ok(things > 1, id + ' ' + things)
  }
})
