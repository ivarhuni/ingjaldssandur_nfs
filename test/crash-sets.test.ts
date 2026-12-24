import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4 } from 'three'
import type { Blow, Stand, Theatre } from '../src/crash-acts'
import { Actor, type Boards } from '../src/crash-cast'
import { Pile, type Ensemble } from '../src/crash-sets'
import { solid } from '../src/crash-shapes'
import { ToyBodies } from '../src/toy-bodies'

// The piles by the road, without a picture: whoever is hit, all of it comes down,
// and once nobody is near everything stands where it stood.

const dt = 1 / 60
function stage() {
  const still: Boards = { set() {}, tell() {} }, quiet = new Proxy({}, { get: () => () => undefined }), cast = new Map<Stand, Actor>(), later: { set: Ensemble, play: Generator<undefined, void, number> }[] = []
  let n = 0, seed = 7
  const s: Theatre = {
    mess: quiet as Theatre['mess'], sound: quiet as Theatre['sound'], bodies: new ToyBodies(64, () => 0), ground: () => 0, free: () => true,
    car: { x: 0, y: 0, z: 400, vx: 0, vz: 0, yaw: 0, roof: 1.5, long: 2.2, wide: .95 },
    whole(o) { let a = cast.get(o); if (!a) cast.set(o, a = new Actor(still, [1], o.matrix, o.x, o.y, o.z)); return a },
    parts: () => [], drop() {}, knock() {}, dice: () => (seed = seed * 16807 % 2147483647) / 2147483647,
    count() { n++ },
    rouse(o, b) {
      const set = o.set!
      if (!set.hit(s, o, b)) return false
      if (!set.busy) { set.busy = true; const play = set.play(s); play.next(0); later.push({ set, play }) }
      return true
    },
  }
  return { s, cast, get count() { return n },
    /** Plays on until all are done, or so many seconds have gone. */
    run(seconds: number) {
      for (let t = 0; t < seconds && later.length; t += dt) {
        s.bodies.step(dt)
        for (let i = later.length; i--;) if (later[i].play.next(dt).done) { later[i].set.busy = false; later.splice(i, 1) }
      }
      return later.length === 0
    } }
}
let id = 0
const thing = (name: string, x: number, z: number, high: number, y = 0): Stand => ({ id: id++, name, matrix: new Matrix4().makeTranslation(x, y, z), x, y, z, yaw: 0, high, wide: .4, tone: 1, stuff: 'wood', weight: 10, acts: ['poof'], solid: solid(id, x, z, 0, .4, .4, y, y + high, true), shapes: [], scenery() {}, busy: false, hits: 0 })
const together = <E extends Ensemble>(set: E) => { for (const o of set.stands) o.set = set; return set }
const blow = (o: Stand, dx: number, dz: number, speed: number): Blow => ({ x: o.x, y: 1, z: o.z, dx, dz, speed, hard: speed / 55, side: 1 })
const home = (cast: Map<Stand, Actor>) => { for (const [o, a] of cast) { assert.ok(Math.hypot(a.x - o.x, a.y - o.y, a.z - o.z) < 1e-6, o.name + ' is not at home'); assert.ok(Math.abs(a.turn.w) > .999999, o.name + ' does not stand straight'); assert.ok(a.visible) } }

test('a pile comes down altogether, never back at the lens and at most four metres up, and is built again', () => {
  for (const hard of [12, 40]) {
    const w = stage(), pile = together(new Pile(Array.from({ length: 15 }, (_, i) => thing('drum', i % 5, 0, 1.3, Math.floor(i / 5) * 1.3)), { noise: 'tin' }))
    let highest = 0
    w.s.rouse(pile.stands[2], blow(pile.stands[2], 0, -1, hard))
    for (let k = 0; k < 90; k++) { w.run(1 / 60); for (const [o, a] of w.cast) highest = Math.max(highest, a.y - o.y) }
    assert.equal(w.count, 15)
    assert.ok(highest < 4.2, 'up ' + highest)
    for (const [o, a] of w.cast) assert.ok(a.z - o.z < 1.5, o.name + ' came back ' + (a.z - o.z))
    assert.ok(w.run(60)); home(w.cast)
    // Once more: nothing of the first time is left.
    assert.ok(w.s.rouse(pile.stands[0], blow(pile.stands[0], 0, -1, hard)))
    w.run(1)
    assert.equal(w.count, 30)
  }
})

test('nothing of a pile stands up while the car is still there', () => {
  const w = stage(), pile = together(new Pile([thing('bale', 0, 0, 1.2), thing('bale', 0, 0, 1.2, 1.2)], { noise: 'pop' }))
  w.s.car.z = 10
  w.s.rouse(pile.stands[0], blow(pile.stands[0], 0, -1, 20))
  assert.equal(w.run(30), false)
  w.s.car.z = 100
  assert.ok(w.run(3)); home(w.cast)
})
