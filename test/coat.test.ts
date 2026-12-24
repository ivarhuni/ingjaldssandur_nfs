import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Coat, ball, dirts, jet, lift, newBrush, onto, pad } from '../src/coat'
import { chart, scatter } from '../src/coat-chart'

const wall = (at = new T.Matrix4()) => { const mesh = new T.Mesh(new T.BoxGeometry(4, 3, .4, 8, 6, 1), new T.MeshStandardMaterial()); mesh.applyMatrix4(at); return mesh }
const front = (_x: number, _y: number, _z: number, _nx: number, _ny: number, nz: number) => nz > .5 ? 0 : 1

test('a thing is unwrapped without two of its faces sharing a place', () => {
  const c = chart([{ geometry: new T.TorusKnotGeometry(1, .3, 60, 10) }, { geometry: new T.BoxGeometry(1, 2, 3), at: new T.Matrix4().makeTranslation(4, 0, 0) }], { size: 256 })
  assert.ok(c.filled > .3 && c.filled < 1)
  assert.equal(c.shown.length, 2)
  const hit = new Uint8Array(256 * 256), at = c.sheet.attributes.coatAt, p = c.sheet.attributes.position, index = c.sheet.index!, a = new T.Vector2(), b = new T.Vector2(), d = new T.Vector2()
  let twice = 0, all = 0
  for (let f = 0; f < index.count; f += 3) {
    const [i, j, k] = [index.getX(f), index.getX(f + 1), index.getX(f + 2)], u = new T.Vector3().fromBufferAttribute(p, i), v = new T.Vector3().fromBufferAttribute(p, j), w = new T.Vector3().fromBufferAttribute(p, k)
    // The hems beyond an edge have no width in the world: they may lie over each other.
    if (v.sub(u).cross(w.sub(u)).length() < 1e-7) continue
    a.set(at.getX(i), at.getY(i)).multiplyScalar(256); b.set(at.getX(j), at.getY(j)).multiplyScalar(256); d.set(at.getX(k), at.getY(k)).multiplyScalar(256)
    for (const q of [a, b, d]) assert.ok(q.x >= 0 && q.y >= 0 && q.x <= 256 && q.y <= 256)
    const area = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x)
    if (Math.abs(area) < 1e-6) continue
    for (let y = Math.floor(Math.min(a.y, b.y, d.y)); y <= Math.max(a.y, b.y, d.y); y++) for (let x = Math.floor(Math.min(a.x, b.x, d.x)); x <= Math.max(a.x, b.x, d.x); x++) {
      const e = [[a, b], [b, d], [d, a]].map(([m, n]) => ((n.x - m.x) * (y + .5 - m.y) - (n.y - m.y) * (x + .5 - m.x)) * Math.sign(area))
      if (e.every(q => q > 1e-3)) { all++; if (hit[y * 256 + x]) twice++; hit[y * 256 + x] = 1 }
    }
  }
  assert.ok(all > 5000)
  assert.ok(twice <= all * .002, twice + ' of ' + all)
})

test('places are spread evenly, so many to the square metre', () => {
  const c = chart([{ geometry: new T.BoxGeometry(2, 2, 2, 3, 3, 3) }], { size: 128, part: front }), { part } = scatter(c, 100)
  assert.ok(Math.abs(part.length - 2400) < 30)
  assert.ok(Math.abs(part.filter(p => p === 0).length - 400) < 12)
})

test('a jet washes what it hits and nothing behind it, and the two books agree on done', () => {
  const mesh = wall(new T.Matrix4().makeTranslation(10, 1.5, -6)), coat = new Coat([{ mesh }], { dirt: [dirts.mud], part: front, size: 64, points: 60 })
  assert.ok(mesh.geometry.attributes.coatAt)
  assert.equal(coat.share(0), 0)
  assert.ok(Math.abs(coat.parts[0].area - 12) < .3)
  const b = newBrush(), own = newBrush(), eye = new T.Vector3(10, 1.5, -2), way = new T.Vector3(0, 0, -1)
  jet(b, eye, way, new T.Vector3(0, 1, 0), .2, .2, 9); lift(b)
  const got = coat.stroke(onto(b, coat.toWorld, coat.toRest, own), .5, { take: [20, 0, 0, 0] })
  assert.ok(got.all > .5 && got.all < 2.2, 'washed ' + got.all)
  assert.ok(Math.hypot(got.at.x, got.at.y) < .15)
  assert.equal(coat.share(1), 0)
  // Too far away it does nothing.
  jet(b, new T.Vector3(10, 1.5, 9), way, new T.Vector3(0, 1, 0), .2, .2, 9); lift(b)
  assert.equal(coat.stroke(onto(b, coat.toWorld, coat.toRest, own), .5, { take: [20, 0, 0, 0] }).all, 0)
  coat.dispose()
})

test('help finds what is left until nothing is, and a finished part stays finished', () => {
  const mesh = wall(), coat = new Coat([{ mesh }], { dirt: [dirts.storm], part: front, size: 64, points: 40 }), b = newBrush(), from = new T.Vector3(), out = new T.Vector3()
  let turns = 0
  while (coat.share(0) < .955 && turns++ < 200) {
    assert.ok(coat.toDo(0, from, out))
    from.copy(out)
    lift(pad(b, out, new T.Vector3(0, 0, 1), new T.Vector3(0, 1, 0), .4, .4))
    coat.stroke(b, .2, { take: [30, 0, 0, 0] })
  }
  assert.ok(turns < 90, turns + ' strokes')
  coat.finish(0, out)
  assert.equal(coat.share(0), 1)
  assert.equal(coat.toDo(0, from, out), false)
  for (let i = 0; i < 200 && coat.washing; i++) coat.update(1 / 30)
  assert.equal(coat.washing, false)
  coat.dispose()
})

test('what is laid on has to come off again, and a rag takes the last corner', () => {
  const mesh = wall(), coat = new Coat([{ mesh }], { dirt: [dirts.storm, dirts.droppings], part: front, size: 64, points: 40, need: () => [0, 0, 0, 0] }), b = newBrush(), at = new T.Vector3(1, .5, .2)
  assert.equal(coat.share(0), 1)
  coat.need(0, [1, 0, 0, 0])
  assert.equal(coat.share(0), 0)
  coat.clean(0)
  coat.need(0, [0, 0, 0, 0])
  const before = coat.parts[0].left
  coat.stroke(ball(b, at, .5), 1, { lay: [0, 1, 0, 0] }, 0)
  assert.ok(coat.parts[0].left > before + .3)
  assert.ok(coat.around(0, at, .3) > .5)
  coat.polish(0, at, .8)
  assert.ok(coat.around(0, at, .3) < .02)
  coat.dispose()
})

test('it goes where the thing goes', () => {
  const mesh = wall(), coat = new Coat([{ mesh }], { dirt: [dirts.mud], part: front, size: 64 }), hit = { point: new T.Vector3(), normal: new T.Vector3(), far: 0, part: -1 }
  mesh.position.set(50, 3, 8); mesh.rotation.y = 1.2
  coat.update(1 / 60)
  const eye = new T.Vector3(0, 0, 5).applyMatrix4(mesh.matrixWorld), way = new T.Vector3(0, 0, -1).transformDirection(mesh.matrixWorld)
  assert.ok(coat.meets(eye.applyMatrix4(coat.toRest), way.transformDirection(coat.toRest), 20, hit))
  assert.ok(Math.abs(hit.far - 4.8) < .01)
  assert.equal(hit.part, 0)
  coat.dispose()
})

test('while nobody draws, a flood of strokes never pushes out the word that a part is done', () => {
  const coat = new Coat([{ mesh: wall() }], { dirt: [dirts.storm], part: front, size: 64, points: 20 }), b = newBrush()
  const waiting = coat as unknown as { ops: { kind: string, part: number }[], used: number }
  const flood = () => { for (let i = 0; i < 120; i++) coat.stroke(ball(b, new T.Vector3(i % 3, 0, .2), .3), .1, { take: [1, 0, 0, 0], water: 1 }) }
  flood(); coat.clean(0); flood()
  assert.ok(waiting.used <= 47)
  assert.equal(waiting.ops.slice(0, waiting.used).filter(o => o.kind === 'seal' && o.part === 0).length, 1)
  coat.dispose()
})
