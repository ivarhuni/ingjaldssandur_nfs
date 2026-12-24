import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { withOpenSides } from '../src/open-track'
import type { SceneState } from '../src/replay'
import { roughPlan } from '../src/rough-plan'
import { HeathToys, toyActs, toyWater } from '../src/toy-heath'
import { clearToys, deliverToys, hasToys, toyModel } from '../src/toy-models'
import { toyLayers, toySlopes } from '../src/toy-skins'
import { toySurfaces } from '../src/toy-surface'
import { banks, bed } from '../src/toy-wild'
import { racingTracks } from '../src/tracks'

const bytes = readFileSync(new URL('../public/toys/heath.toys', import.meta.url))
const deliver = () => deliverToys(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

test('every toy that the heath asks for is in the file, with lighter copies', () => {
  deliver()
  assert.ok(hasToys())
  for (const act of Object.values(toyActs)) for (const name of [...act.hard, ...act.soft ?? []]) {
    const model = toyModel(name)
    assert.ok(model, name)
    const counts = model.copies.map(g => g.index!.count)
    assert.equal(counts.length, 3, name)
    assert.ok(counts[0] > counts[1] && counts[1] > counts[2], name + ' ' + counts)
    for (const g of model.copies) for (const n of g.getAttribute('position').array) assert.ok(Number.isFinite(n))
    const make = model.copies[0].getAttribute('make')
    for (let i = 0; i < make.count; i++) assert.ok(Math.round(make.getX(i) * 255) < toySurfaces.length, name)
  }
})

test('the fine surface keeps its middle: a flat grey leans nowhere', () => {
  const out = toySlopes(new Uint8Array(3 * 512 * 512 * toyLayers.length).fill(128))
  assert.deepEqual([...out.slice(0, 4)], [128, 128, 128, 128])
})

test('what a car goes through bursts, lies about, and stands again after a restart', () => {
  deliver()
  const track = withOpenSides(racingTracks.find(t => t.id === 'brekka')!, true), plan = roughPlan(track, false), heath = new HeathToys(track, 'day', false)
  const gate = plan.toys.find(t => t.kind === 'gate')!, stand = heath.stands.find(s => s.toy === gate)!
  const root = { position: { x: stand.x - stand.fx * 3, y: stand.y, z: stand.z - stand.fz * 3 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, visible: true }
  const race = { time: 0, racers: [{ distance: gate.s - 60, lateral: gate.x, speed: 30, yaw: 0, car: { id: 'cx30' } }] } as unknown as SceneState
  const drive = (frames: number) => { for (let i = 0; i < frames; i++) {
    const r = race.racers[0] as { distance: number }
    r.distance += .5
    ;(race as { time: number }).time += 1 / 60
    root.position.x += stand.fx * .5; root.position.z += stand.fz * .5
    heath.update(1 / 60, race, [{ root }] as never, undefined, 1)
  } }
  root.position.x -= stand.fx * 57; root.position.z -= stand.fz * 57
  drive(110)
  assert.equal(stand.at, -1, 'not yet')
  drive(30)
  assert.ok(stand.at > 0, 'burst')
  assert.ok(stand.bodies.length > 10, 'into pieces')
  heath.reset()
  assert.equal(stand.at, -1)
  assert.equal(stand.bodies.length, 0)
  assert.equal(heath.now, 0)
  clearToys()
})

test('nothing that lies in the heath is left to the stand-ins', () => {
  // Ground is the ground's own, and a post is a mast that the festival has put up.
  const others = new Set<string>(['hummocks', 'whoop', 'hollow', 'post'])
  for (const winter of [false, true]) for (const track of racingTracks) for (const toy of roughPlan(withOpenSides(track, true), winter).toys)
    assert.ok(toyActs[toy.kind] || toyWater.has(toy.kind) || others.has(toy.kind), toy.kind)
})

test('beds of flowers keep to their place, and a ditch stays open where the way goes', () => {
  const toy = { id: 5, kind: 'flowers', s: 0, x: 0, length: 22, width: 9, yaw: 0, size: 0, trail: 0 } as const
  for (const size of [0, 1, 2, 3]) {
    const tiles = bed({ ...toy, size })
    assert.ok(tiles.length > 20 && tiles.length < 100, String(tiles.length))
    for (const [u, v] of tiles) assert.ok(Math.abs(u) < 11.6 && Math.abs(v) < 5.2)
    assert.deepEqual(tiles, bed({ ...toy, size }), 'the same for everybody')
  }
  for (const [, v] of banks({ ...toy, kind: 'ditch', length: 2.6, width: 24, size: 1.2 })) assert.ok(Math.abs(v) > 1.6)
})

// One toy of every kind is driven through: nothing breaks, nothing is lost, and a restart puts all of it back.
for (const winter of [false, true]) for (const id of ['brekka', 'saebol']) test(`every kind of toy on ${id}${winter ? ' in winter' : ''} can be hit and is put back`, () => {
  deliver()
  const track = withOpenSides(racingTracks.find(t => t.id === id)!, true), heath = new HeathToys(track, winter ? 'aurora' : 'day', winter)
  const { hard, soft } = heath, at = new Matrix4()
  const places = () => [hard, soft!].map(b => Array.from({ length: b.capacity }, (_, i) => { b.mesh.getMatrixAt(i, at); return at.elements.slice() }))
  const root = { position: new Vector3(), quaternion: new Quaternion(), visible: true }
  const racer = { distance: 0, lateral: 0, speed: 30, yaw: 0, car: { id: 'cx30' } }, race = { time: 0, racers: [racer] }
  const step = () => heath.update(1 / 60, race as unknown as SceneState, [{ root }] as never, undefined, 1)
  const fresh = heath.stands.map(s => s.slots.concat(s.cloth).length)
  assert.ok(fresh.every(n => n > 0))
  const before = places()
  for (const slot of heath.stands.flatMap(s => s.slots)) assert.ok(slot >= 0, 'there is room for all of them')
  for (const slot of heath.stands.flatMap(s => s.cloth)) assert.ok(slot >= 0, 'and for all that is cloth')
  for (const kind of new Set(heath.stands.map(s => s.toy.kind))) {
    const s = heath.stands.find(s => s.toy.kind === kind)!
    heath.reset()
    root.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-s.fx, -s.fz))
    for (let i = -20; i < 260; i++) {
      const d = i * .5, x = s.x + s.fx * d, z = s.z + s.fz * d
      root.position.set(x, heath.ground(x, z), z)
      racer.distance = s.toy.s + d; racer.lateral = s.toy.x
      race.time += 1 / 60
      step()
    }
    for (const list of places()) for (const e of list) for (const n of e) assert.ok(Number.isFinite(n), kind)
  }
  heath.reset()
  // Once round without a car near anything, so that what turns by itself has its place.
  const after = places()
  heath.stands.forEach(s => {
    if (s.toy.kind === 'shoe') return
    for (const slot of s.slots) if (!(s.toy.kind === 'elfstone' && slot === s.slots[1]) ) assert.deepEqual(after[0][slot], before[0][slot], s.toy.kind)
    for (const slot of s.cloth) assert.deepEqual(after[1][slot], before[1][slot], s.toy.kind)
  })
  clearToys()
})
