import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { FarmKit } from '../src/farm-kit'
import { FieldBales } from '../src/field-bales'
import { activateGraphics } from '../src/graphics'
import { rowNear, rowSpacing } from '../src/hay-rows'
import { balePile, baleRow, fieldBales } from '../src/hay-store'
import type { Profile } from '../src/profile'
import { clearToys, deliverToys } from '../src/toy-models'
import { tracks } from '../src/tracks'

const all = { clear: () => true }

test('bales lie end to end, and a second layer rests in the hollows of the first', () => {
  const kit = new FarmKit((x, z) => 6 + x / 30 - z / 40, 'day')
  const row = baleRow(kit.world.ground(4, 9, .7), 6, all)
  assert.equal(row.length, 6)
  for (let i = 1; i < 6; i++) {
    const gap = row[i].origin.distanceTo(row[i - 1].origin)
    assert.ok(gap > 1.18 && gap < 1.36, 'the row has a gap of ' + gap)
  }
  kit.bales.length = 0
  const foot = balePile(kit.world.ground(-30, 9, .7), 5, 2, all)
  assert.ok(foot.length === 5 && kit.bales.length === 9)
  for (const top of kit.bales.filter(b => b.raised)) {
    const near = foot.map(f => f.origin.distanceTo(top.origin)).sort((a, b) => a - b)
    // Touching two, inside neither.
    assert.ok(near[1] - near[0] < .05 && near[0] > 1.28 && near[0] < 1.38, 'rests at ' + near.slice(0, 2))
  }
})

test('a store keeps to the longest clear and level part of its row, or is left out', () => {
  const kit = new FarmKit(x => x > 40 ? 2 * x : 3, 'day'), blocked = { clear: (p: { origin: T.Vector3 }) => p.origin.z > -1 }
  assert.equal(baleRow(kit.world.ground(0, 0), 7, blocked).length, 4)
  assert.equal(baleRow(kit.world.ground(80, 0), 7, all).length, 0, 'a slope would send them rolling')
  assert.equal(balePile(kit.world.ground(0, 0), 7, 2, { clear: () => false }).length, 0)
  assert.equal(kit.bales.length, 4)
})

test('dry bales stand on the rows of hay beside the course, a stride apart from one another', () => {
  let some = 0
  for (const track of tracks.filter(t => ['brekka', 'saebol-1', 'hals', 'alfadalur'].includes(t.id))) {
    const kit = new FarmKit(() => 2, 'day'), east = (-23.7049 - track.lon) * 45400, south = (track.lat - 66.0572) * 111500
    const bales = fieldBales(track, (x, z, yaw) => kit.world.ground(x, z, yaw), () => true)
    some += bales.length
    assert.ok(bales.length <= 34)
    for (const [i, { origin, yaw, straw }] of bales.entries()) {
      const row = rowNear(origin.x - east, origin.z - south, 6)
      assert.ok(row && straw && Math.hypot(row.x - origin.x + east, row.z - origin.z + south) < .01)
      // The axis of the roll lies across the way the baler drove.
      assert.ok(Math.abs(Math.sin(yaw) * Math.cos(row.way) + Math.cos(yaw) * Math.sin(row.way)) < .13)
      for (const other of bales.slice(0, i)) assert.ok(other.origin.distanceTo(origin) > rowSpacing * .6)
    }
  }
  assert.ok(some > 30, some + ' bales in the fields')
})

const bytes = readFileSync(new URL('../public/toys/heath.toys', import.meta.url))
const profile = { quality: 'high', light: 'day', motion: true, units: 'kmh' } as unknown as Profile

test('a car that goes through a field bursts dry hay, bowls over bales in film with what lies on them, and finds them all back at the next start', () => {
  activateGraphics(profile)
  deliverToys(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  const kit = new FarmKit(() => 0, 'day')
  baleRow(kit.world.ground(0, 0), 3, { ...all, straw: true })
  balePile(kit.world.ground(0, -30), 5, 2, { ...all, film: 'green' })
  baleRow(kit.world.ground(40, 0), 4, { ...all, film: 'black' })
  assert.equal(FieldBales.of(kit.bales, 'day', true, () => 0)!.count, 13, 'dry hay is indoors in winter')
  const field = FieldBales.of(kit.bales, 'day', false, () => 0)!, eye = new T.Vector3(0, 2, 20), root = new T.Group()
  assert.equal(field.count, 16)
  const mesh = field.root.children[0] as T.BatchedMesh, shown = () => Array.from({ length: 16 }, (_, i) => mesh.getVisibleAt(i))
  const at = () => Array.from({ length: 16 }, (_, i) => new T.Vector3().setFromMatrixPosition(mesh.getMatrixAt(i, new T.Matrix4())))
  const drive = (from: number, to: number, frames = 60) => { for (let i = 0; i <= frames; i++) { root.position.z = from + (to - from) * i / frames; root.updateMatrixWorld(); field.update(1 / 60, [{ root }], eye) } }
  const before = at()
  assert.ok(shown().every(Boolean))
  assert.ok(before.every(p => p.y > .55 && p.y < 2.1), 'on the ground or on another bale')
  drive(15, 8, 20)
  assert.deepEqual(at(), before, 'nothing moves until it is hit')
  drive(8, -12)
  assert.deepEqual(shown().slice(0, 4), [false, false, false, true])
  drive(-12, -44)
  const after = at(), moved = after.map((p, i) => p.distanceTo(before[i]))
  assert.ok(moved.slice(3, 12).filter(d => d > 1).length >= 4, moved.map(d => d.toFixed(1)).join())
  assert.ok(moved.slice(12).every(d => d === 0), 'the row on the other side of the field')
  root.position.set(300, 0, 0)
  drive(0, 0, 900)
  assert.ok(at().every((p, i) => !shown()[i] || p.y > .4 && p.y < 2.1), 'nothing hangs in the air or sinks')
  field.reset()
  field.update(0, [], eye)
  assert.ok(shown().every(Boolean))
  assert.deepEqual(at(), before)
  field.root.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } })
  clearToys()
})
