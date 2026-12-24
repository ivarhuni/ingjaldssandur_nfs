import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { Solids } from '../src/crash-shapes'
import { instances, inventory } from '../src/crash-stands'
import { makeBales } from '../src/farm-bales'
import { FarmKit } from '../src/farm-kit'
import { FieldBales } from '../src/field-bales'
import { activateGraphics } from '../src/graphics'
import { baleRow } from '../src/hay-store'
import type { Profile } from '../src/profile'
import { clearToys, deliverToys } from '../src/toy-models'

const all = { density: 1, clear: () => true }
const row = (straw: boolean) => { const kit = new FarmKit(() => 0, 'day'); baleRow(kit.world.ground(0, 0), 4, { ...all, ...straw ? { straw } : { film: 'black' } } as Parameters<typeof baleRow>[2]); return kit.bales }

test('a field opens whether its farms draw plain bales or leave a list for the ones that roll', () => {
  const rolls = row(false), farm = new T.Group(), scene = new T.Scene()
  farm.userData.rolls = rolls
  scene.add(farm)
  scene.updateMatrixWorld()
  assert.equal(inventory(scene, new Solids()).stands.length, 0, 'a list is no bale')
  const plain = makeBales(rolls, 'day'), solids = new Solids()
  farm.position.x = 100
  farm.add(plain)
  scene.updateMatrixWorld()
  const { stands } = inventory(scene, solids)
  assert.deepEqual(stands.map(s => s.name), ['bale', 'bale', 'bale', 'bale'])
  stands.forEach((s, i) => {
    assert.ok(Math.hypot(s.x - 100 - rolls[i].origin.x, s.z - rolls[i].origin.z) < .2, 'it answers where it is seen')
    assert.equal(instances.get(s)!.i, i)
  })
})

test('whoever listens hears of every bale that is hit, and one that rolls into a house bursts there', () => {
  activateGraphics({ quality: 'high', light: 'day', motion: true, units: 'kmh' } as unknown as Profile)
  const bytes = readFileSync(new URL('../public/toys/heath.toys', import.meta.url))
  deliverToys(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  for (const straw of [true, false]) {
    const field = FieldBales.of(row(straw), 'day', false, () => 0)!, eye = new T.Vector3(0, 2, 20), root = new T.Group(), hits: boolean[] = []
    const mesh = field.root.children[0] as T.BatchedMesh, left = () => [0, 1, 2, 3].filter(i => mesh.getVisibleAt(i)).length
    let far = 0
    field.news = { hit: (_x, _y, _z, _car, burst) => { hits.push(burst) }, rolls: (x, _y, z) => { far = Math.max(far, Math.hypot(x, z)); return z < -14 } }
    assert.equal(field.root.userData.bales, field)
    assert.equal(field.places().length, 4)
    for (let i = 0; i < 240; i++) { root.position.z = 12 - Math.min(24, i * .4); root.updateMatrixWorld(); field.update(1 / 60, [{ root }], eye) }
    assert.ok(hits.length > 0 && hits.every(b => b === straw), hits.join())
    if (straw) assert.equal(far, 0, 'dry hay does not roll')
    else { assert.ok(far > 14, 'rolled ' + far.toFixed(1)); assert.ok(left() < 4, 'the house has opened one') }
    field.reset()
    field.update(0, [], eye)
    assert.equal(left(), 4)
    field.root.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } })
  }
  clearToys()
})

test('a bale that flies at the lens shrinks before it and is whole again when the lens has gone', () => {
  activateGraphics({ quality: 'high', light: 'day', motion: true, units: 'kmh' } as unknown as Profile)
  const bytes = readFileSync(new URL('../public/toys/heath.toys', import.meta.url))
  deliverToys(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  const field = FieldBales.of(row(false), 'day', false, () => 0)!, far = new T.Vector3(0, 2, 40), eye = far.clone(), root = new T.Group(), m = new T.Matrix4(), mesh = field.root.children[0] as T.BatchedMesh
  const size = (i: number) => { mesh.getMatrixAt(i, m); return Math.hypot(m.elements[0], m.elements[1], m.elements[2]) }
  const middle = (i: number) => new T.Vector3().setFromMatrixPosition(mesh.getMatrixAt(i, m))
  const home = [0, 1, 2, 3].map(middle)
  let least = 9, follow = -1
  for (let i = 0; i < 400; i++) {
    root.position.z = 12 - Math.min(24, i * .4); root.updateMatrixWorld()
    if (follow < 0) follow = [0, 1, 2, 3].findIndex(k => middle(k).distanceTo(home[k]) > 1)
    // The lens rides inside it until it lies still, and a while longer.
    eye.copy(follow < 0 ? far : middle(follow))
    field.update(1 / 60, [{ root }], eye)
    if (follow >= 0) least = Math.min(least, size(follow))
  }
  assert.ok(follow >= 0 && least < .3, 'smallest ' + least)
  assert.ok(size(follow) < .3)
  field.update(1 / 60, [], far)
  for (const i of [0, 1, 2, 3]) assert.ok(Math.abs(size(i) - 1) < 1e-3, i + ' is ' + size(i))
  field.root.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } })
  clearToys()
})
