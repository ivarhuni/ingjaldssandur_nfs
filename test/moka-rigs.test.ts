import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { BigLorry, LittleLoader, Spreader } from '../src/missions/moka/rigs'

const rolls = (r: { update(dt: number, metres: number, steer: number): void }, seconds: number, hz = 60, speed = 0, steer = 0) => { for (let i = 0; i < Math.round(seconds * hz); i++) r.update(1 / hz, speed / hz, steer) }
function things(root: T.Object3D) {
  const own = new Set<T.BufferGeometry | T.Material>()
  root.traverse(o => { if (o instanceof T.Mesh) { own.add(o.geometry); for (const m of [o.material].flat()) own.add(m) } })
  return own
}

test('the bed rises at its front and turns about a hinge that stays where it is', () => {
  const l = new BigLorry(0), front = () => { l.root.updateMatrixWorld(true); return l.bed.localToWorld(new T.Vector3(0, 0, -l.hold.long)) }
  rolls(l, 2); const low = front().y, hinge = l.bed.getWorldPosition(new T.Vector3())
  l.tip(1, true); rolls(l, 3)
  assert.ok(front().y > low + 4, 'the front is up')
  assert.ok(l.bed.getWorldPosition(new T.Vector3()).distanceTo(hinge) < .03, 'the hinge stands')
  l.tip(0, false); rolls(l, 3)
  assert.ok(Math.abs(front().y - low) < .03, 'and it comes down again')
  l.dispose()
})
test('a blow sinks the lorry alike at 30, 60 and 120 pictures a second, never through the stops, and it comes to rest', () => {
  const deep = [30, 60, 120].map(hz => { const l = new BigLorry(1); rolls(l, 1, hz); l.bump(2.4); let most = 0; for (let i = 0; i < hz; i++) { l.update(1 / hz, 0, 0); most = Math.max(most, l.sag) } rolls(l, 5, hz); assert.ok(Math.abs(l.sag) < .01); l.bump(40); for (let i = 0; i < hz; i++) { l.update(1 / hz, 0, 0); assert.ok(l.sag <= .381) } l.dispose(); return most })
  assert.ok(deep[1] > .10 && deep[1] < .20, 'deep ' + deep)
  assert.ok(Math.max(...deep) - Math.min(...deep) < .02, 'alike ' + deep)
})
test('the windscreen: muck lies on it, and after the wipers nothing is left', () => {
  for (const who of [0, 1] as const) {
    const l = new BigLorry(who), mud = l.root.getObjectByName('Muck on the windscreen')!
    rolls(l, .5); assert.equal(mud.visible, false)
    l.flapped(); rolls(l, .3); assert.ok(mud.visible && l.wipes)
    rolls(l, 4); assert.ok(!mud.visible && !l.wipes)
    l.dispose()
  }
})
test('it sighs once when it comes to a stand, not while it stands', () => {
  const l = new BigLorry(0); let sighs = 0; l.onSigh = () => { sighs++ }
  rolls(l, 2); assert.equal(sighs, 0)
  rolls(l, 2, 60, 9); rolls(l, 4); assert.equal(sighs, 1)
  l.dispose()
})
test('the bucket goes up and empties, the lamps look out of the heap, the beaters run out', () => {
  const a = new LittleLoader(0); rolls(a, 1); const edge = a.edge.y, eye = a.eyes[0].position.y
  a.bucket(1, 0); a.peek(1); rolls(a, 2)
  assert.ok(a.edge.y > edge + .8); assert.ok(a.eyes[0].position.y > eye + .3)
  a.peek(0); rolls(a, .3); assert.ok(a.eyes[0].position.y < eye + .01, 'the lamps are down in .3 s'); a.dispose()
  const s = new Spreader(), whisk = s.body.getObjectByName('Beater')!
  s.beat(2.5); rolls(s, 3); const from = whisk.rotation.y; rolls(s, .2); assert.ok(Math.abs(whisk.rotation.y - from) > 2)
  s.beat(0); rolls(s, 6); const still = whisk.rotation.y; rolls(s, .2); assert.ok(Math.abs(whisk.rotation.y - still) < .02)
  s.dispose()
})
test('every visit gives back all of its own and nothing of its guests', () => {
  for (let visit = 0; visit < 3; visit++) {
    const world = new T.Group(), rigs = [new BigLorry(0), new BigLorry(1), new LittleLoader(0), new LittleLoader(1), new Spreader()]
    const guest = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial()), own = new Set<T.BufferGeometry | T.Material>()
    for (const r of rigs) { world.add(r.root); for (const t of things(r.root)) own.add(t) }
    rigs[0].root.add(guest)
    let freed = 0, robbed = 0
    for (const t of own) t.addEventListener('dispose', () => { freed++; own.delete(t) })
    for (const t of [guest.geometry, guest.material]) t.addEventListener('dispose', () => { robbed++ })
    const all = own.size
    for (const r of rigs) r.dispose()
    assert.equal(own.size, 0, own.size + ' of ' + all + ' left: ' + [...own].map(t => t.name || t.type).join()); assert.ok(freed >= all); assert.equal(robbed, 0); assert.equal(world.children.length, 0)
  }
})

test('the empty wagon shakes its beaters as far, however often it is drawn', () => {
  const ends = [30, 144].map(rate => {
    const s = new Spreader(), whisk = s.body.getObjectByName('Beater')!
    let far = 0
    s.shake()
    for (let t = 0; t < 1.2; t += 1 / rate) { s.update(1 / rate, 0, 0); s.update(0, 0, 0); far = Math.max(far, Math.abs(whisk.rotation.y)) }
    for (let t = 0; t < .5; t += 1 / rate) s.update(1 / rate, 0, 0)
    const left = whisk.rotation.y
    s.dispose()
    return { far, left }
  })
  assert.ok(ends[0].far > .3 && Math.abs(ends[0].far - ends[1].far) < .12, 'how far: ' + ends.map(e => e.far.toFixed(2)))
  assert.ok(ends.every(e => Math.abs(e.left) < .01), 'and it stands as before')
})
