import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import type { AirField } from '../src/air-field'
import { aloft } from '../src/aloft'
import { ItemWreckage, wrecks } from '../src/item-wreckage'

const air = (seconds:number) => ({seconds, ground:() => undefined}) as unknown as AirField
const blast = (kind:string, more = {}) => ({kind, size:'M' as const, x:10, y:2, z:-4, radius:4, quiet:false, surface:0, color:0, nx:0, ny:1, nz:0, seed:77, heat:0, start:0, thrown:false, ...more})
const shown = (w:ItemWreckage) => Object.fromEntries(w.root.children.filter(m => m.visible).map(m => [m.name.split(' | ')[1], ((m as T.Mesh).geometry as T.InstancedBufferGeometry).instanceCount]))

test('what went off falls apart into its own parts, and the next race starts tidy', t => {
  t.after(() => { aloft.air = undefined })
  const here = aloft.air = air(20), w = new ItemWreckage()
  assert.equal(w.live, false)
  w.add(blast('bazooka'), 0, here)
  w.flush()
  assert.deepEqual(shown(w), {nose:1, tube:2, fin:4}, 'a rocket is a nose, two halves of a tube and four fins')
  w.add(blast('mine', {seed:5}), .1, here)
  w.flush()
  assert.deepEqual(shown(w), {nose:1, tube:2, fin:4, bowl:2, leg:3}, 'a mine is two bowls on three legs')
  // They start inside the blast and are flung out of it, upwards.
  for(const mesh of w.root.children.filter(m => m.visible) as T.Mesh[]) for(let i = 0; i < (mesh.geometry as T.InstancedBufferGeometry).instanceCount; i++) {
    const {pieceX, pieceY, pieceZ, pieceGo} = mesh.geometry.attributes
    assert.ok(Math.hypot(pieceX.getW(i) - 10, pieceY.getW(i) - 2, pieceZ.getW(i) + 4) < 1.2)
    assert.ok(pieceGo.getY(i) > 1 && Math.hypot(pieceGo.getX(i), pieceGo.getY(i), pieceGo.getZ(i)) < 19)
  }
  Object.assign(here, {seconds:40})
  w.flush()
  assert.equal(w.live, false, 'and are gone after a while')
  w.add(blast('straw'), 0, here)
  w.flush()
  assert.deepEqual(shown(w), {flake:14})
  w.reset()
  assert.equal(w.live, false)
})

test('an egg leaves its shell in the road once, however many frames and seats ask', t => {
  t.after(() => { aloft.air = undefined })
  const here = aloft.air = air(20), w = new ItemWreckage()
  for(let i = 0; i < 6; i++) w.once(41, 'egg', 10, 2, -4, i / 60, .5)
  w.flush()
  assert.deepEqual(shown(w), {shard:13})
  w.once(42, 'ram', 10, 2, -4, 0)
  w.once(41, 'egg', 10, 2, -4, .2)
  w.flush()
  assert.deepEqual(shown(w), {shard:13, horn:2, wheel:4})
  // The tape of the race shows the same egg later on.
  Object.assign(here, {seconds:60})
  assert.equal(w.once(41, 'egg', 10, 2, -4, 0), 13)
  w.reset()
  assert.equal(w.once(41, 'egg', 10, 2, -4, 0), 13, 'and a new race breaks its own')
})

test('only what breaks breaks: no parts at the muzzle, from air and water, or where there is no real air', t => {
  t.after(() => { aloft.air = undefined })
  const here = aloft.air = air(1), w = new ItemWreckage()
  for(const kind of ['muzzle','shockwave','wave','jet','gatling','ride','cog','']) {
    assert.equal(w.add(blast(kind), 0, here), 0, kind)
    assert.equal(w.has(blast(kind)), false, kind)
  }
  assert.ok(w.has(blast('homing')))
  aloft.air = undefined
  // The loose fragments of the kit keep their job there.
  assert.equal(w.has(blast('homing')), false)
  for(const recipe of Object.values(wrecks)) assert.ok(recipe.reduce((n, [, count]) => n + count, 0) <= 14)
})
