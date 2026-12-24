import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, InstancedMesh, Mesh, Object3D } from 'three'
import { BumpParts, capRadius } from '../src/bump-parts'
import { BumpShow, flashTime } from '../src/bump-show'
import { BumpSound } from '../src/bump-sound'
import { BumpWatch, knockGap, type Watched } from '../src/bump-watch'
import { cars, makeTune } from '../src/cars'
import { answerTime, arm, chuckles, firstDidIt, waveAt, windowOf, type Mood } from '../src/pilot-answer'
import { makeMarks, marksAt, scrape, type Scarred } from '../src/scars'
import { springsOf } from '../src/sprung-body'
import { racingTracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

const car = (over:Partial<Watched> = {}):Watched => ({distance:100, lateral:0, speed:40, yaw:0, sideSpeed:0, halfWidth:.95, halfLength:2.2, finished:null, ...over})
const track = racingTracks.find(t => t.id === 'brekka')!

test('a knock is seen once, with its side and its strength, and leaning on goes on as a rub', () => {
  const watch = new BumpWatch(), a = car(), b = car({lateral:2.6, sideSpeed:-4}), dt = 1 / 60
  let hits = 0, rubs = 0
  for (let i = 0; i < 60; i++) {
    b.lateral = Math.max(1.92, b.lateral + b.sideSpeed! * dt)
    if (b.lateral === 1.92 && b.sideSpeed! < 0) { watch.step(dt, [a, b], 3000); hits += watch.hits; if (watch.hits) assert.ok(!watch.hit[0].nose && watch.hit[0].side === 1 && watch.hit[0].hard > .5); b.sideSpeed = 0 }
    watch.step(dt, [a, b], 3000)
    hits += watch.hits; rubs += watch.rubs
  }
  assert.equal(hits, 1)
  assert.ok(rubs > 30)
})

test('it sees a shove from behind over the line of the lap, and nobody who is far away, flies over or has finished', () => {
  const see = (b:Partial<Watched>) => {
    const watch = new BumpWatch(), pair = [car({distance:2999, speed:50}), car({distance:3003.2, speed:40, ...b})]
    watch.step(1 / 60, pair, 3000); watch.step(1 / 60, pair, 3000)
    return watch.hits
  }
  assert.equal(see({}), 1)
  assert.equal(see({distance:3.2}), 1)
  assert.equal(see({distance:3010}), 0)
  assert.equal(see({air:2}), 0)
  assert.equal(see({finished:80}), 0)
  assert.ok(knockGap > .1)
})

test('a hub cap overtakes the car it fell off, stays on the road, and is gone after a while', () => {
  const parts = new BumpParts(track, 'day')
  parts.lose('cap', 200, 1, .4, 44, .6, 2.5, new Color(1, 0, 0), .3)
  for (let i = 0; i < 60; i++) { parts.step(1 / 60); parts.begin(); parts.draw() }
  const mesh = parts.meshes[0] as InstancedMesh, {position} = track.at(200 + 42), e = mesh.instanceMatrix.array
  assert.equal(mesh.count, 1)
  assert.ok(Math.hypot(e[12] - position.x, e[14] - position.z) < 8, 'a car at forty metres a second is behind it')
  assert.ok(Math.abs(e[13] - position.y) < 2.5 && capRadius > .2)
  for (let i = 0; i < 60 * 8; i++) parts.step(1 / 60)
  parts.begin(); parts.draw()
  assert.deepEqual([mesh.count, parts.flying], [0, 0])
})

test('doors that rub leave a scrape on the side where it was, and no paint of the other car', () => {
  const me:Scarred = {distance:50}, marks = makeMarks()
  for (let i = 0; i < 20; i++) { me.distance += .5; scrape(me, 1, .8) }
  marksAt(me.scars, me.distance, marks)
  assert.ok(marks.glow.w > .5 && !marks.glow.z)
  assert.ok(!('rub' in marks))
  const other:Scarred = {distance:50}
  scrape(other, -1, .8)
  marksAt(other.scars, 60, marks)
  assert.ok(marks.glow.z > 0 && !marks.glow.w)
})

test('a good shove is two short notes and one thump of sheet metal: no horn, no cap that rings, nothing that glides', () => {
  const hits:string[] = [], glides:number[] = []
  const sound = new BumpSound({hits:{play(_out:unknown, _t:number, kind:string) { hits.push(kind) }}, glass:{} as PeriodicWave, reed:{} as PeriodicWave, burst() {}, note(_o:unknown, _t:number, _voice:unknown, from:number, length:number, _level:number, _pan = 0, _attack = 0, to = from) { if (Math.abs(to / from - 1) > .05) glides.push(length) }} as never, {} as AudioNode, () => 0)
  const me = {...car({speed:40, distance:104.2}), car:cars[0]}, him = {...car({speed:52, distance:100}), car:cars[1]}
  const shove = {count:0, perfect:true}, race = {racers:[me, him], player:me, track, shove} as never
  for (let i = 0; i < 180; i++) { if (i === 60) shove.count++; sound.update(i / 60, 1 / 60, race) }
  assert.deepEqual(hits, ['panel'])
  assert.ok(glides.length > 0 && glides.every(length => length <= .2), glides.join())
})

test('whoever came from behind or steered across did it, and the other one shakes his fist', () => {
  assert.equal(firstDidIt({nose:true, gap:4}, {}, {}), true)
  assert.equal(firstDidIt({nose:true, gap:-4}, {}, {}), false)
  assert.equal(firstDidIt({nose:false, gap:1}, {sideSpeed:-5}, {sideSpeed:1}), true)
  assert.equal(firstDidIt({nose:false, gap:1}, {sideSpeed:0}, {sideSpeed:3}), false)
})

test('an arm comes out of the window, moves, and is back at the wheel in time', () => {
  const wave = {out:0, forward:0, side:0}
  for (const mood of ['fist', 'laugh', 'cheer'] as Mood[]) {
    let low = Infinity, high = -Infinity
    for (let t = 0; t <= answerTime[mood]; t += 1 / 60) {
      waveAt(mood, t, wave)
      if (t > .25 && t < answerTime[mood] - .25) { const moves = mood === 'fist' ? wave.forward : mood === 'laugh' ? wave.side : wave.out; low = Math.min(low, moves); high = Math.max(high, moves) }
      assert.ok(wave.out >= 0 && wave.out < 1.3)
    }
    assert.ok(high - low > .3, mood)
    assert.ok(waveAt(mood, 0, wave).out < .01 && waveAt(mood, answerTime[mood], wave).out < .01)
  }
  assert.ok(chuckles.at(-1)! < answerTime.laugh)
  for (const open of [false, true]) arm(open, (g, part) => { assert.ok(g.getAttribute('position').count > 0 && part); return g })
})

test('every machine has a place for the arm of whoever drives it, on the left, and springs that can laugh', () => {
  for (const spec of cars) {
    const {root, lamps} = makeVehicle(spec, makeTune(spec)), {x, y, z} = windowOf(spec.id, lamps.frame)
    assert.ok(x < -.15 && x > -1.1 && y > .8 && y < 2.1 && z > -1.4 && z < 1, spec.id + ' ' + [x, y, z])
    const springs = springsOf.get(root)
    assert.ok(springs, spec.id)
    springs.kick(0, .6, .5)
    springs.update(1 / 60, {along:0, across:0, lift:0, tip:0, wheels:[0, 0, 0, 0], air:false, slam:0, lock:0})
    assert.ok(springs.heave > 0 && (springs.roll > 0 || spec.id === 'motorbike'), spec.id)
  }
})

test('a shove from behind flashes at the corner that is seen past his own car, for a few pictures and no longer', () => {
  const grains:number[] = [], sparks = {seconds:{value:0}, add:(x:number) => grains.push(x)}, show = new BumpShow(track, 'aurora', sparks as never, {add() {}} as never)
  const me = car({speed:52}), him = car({speed:40, distance:104.3, lateral:.9}), roots = [new Object3D(), new Object3D()]
  roots[1].position.set(.9, 0, -4.3)
  show.bind(roots.map((root, i) => ({root, id:cars[i].id})))
  const news = {mended:() => false, shoves:() => 0, perfect:() => false, played:() => true}, star = show.root.getObjectByName('Knock flashes') as Mesh
  show.step(1 / 60, 1, [me, him], news); show.step(1 / 60, 1, [me, him], news); show.draw(1)
  assert.ok(star.visible)
  const spot = star.geometry.getAttribute('spot'), lit = Array.from({length:spot.count}, (_, i) => i).filter(i => spot.getW(i) === 1)
  assert.equal(lit.length, 1)
  assert.ok(Math.abs(spot.getX(lit[0]) - .95) < .01 && Math.abs(spot.getZ(lit[0]) + 2.2) < .01, 'his own front corner on the side where the other one is')
  assert.ok(grains.some(x => x > .9) && grains.some(x => x < .1), 'sparks from both ends of what met')
  assert.ok(flashTime <= .1)
  show.draw(1 + flashTime + .01)
  assert.equal(star.visible, false)
})
