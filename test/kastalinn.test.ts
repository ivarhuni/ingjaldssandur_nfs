import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { begin, type HutMission } from '../src/missions/kastalinn/mission'
import { Hut } from '../src/missions/kastalinn/hut'
import { Shelf } from '../src/missions/kassabill/kit'
import { keepHut, readHut } from '../src/missions/kastalinn/save'
import { words } from '../src/missions/kastalinn/words'
import { road624 } from '../src/road-624'
import type { FieldContext } from '../src/field'
import type { Drive } from '../src/types'

const drive = (more: Partial<Drive> = {}): Drive => ({ steer: 0, throttle: 0, brake: 0, boost: false, handbrake: false, item: false, itemHold: false, reset: false, ...more }) as Drive
const box = () => { const kept = new Map<string, string>(); return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } } as unknown as Storage }
const step = 1 / 30
type Seats = () => { driver: Drive, helper: Drive } | undefined
function visit({ resume = false, seats }: { resume?: boolean, seats?: Seats } = {}) {
  const world = new T.Scene(), root = new T.Group(), ends: string[] = [], said: string[] = []
  const sun = new T.DirectionalLight(0xffffff, 3)
  world.add(root, sun)
  let draws = 0, worst = 0
  const eye = new T.Vector3(), lens = new T.PerspectiveCamera(50, 16 / 9, .1, 500)
  const ctx = { root, hud: undefined, light: 'day', winter: false, track: road624, ground: (x: number) => 38.27 + Math.max(0, x - 68) * .024, seats,
    draw(e: T.Vector3, a: T.Vector3, fov: number) { if (draws++ && eye.distanceTo(e) > worst) worst = eye.distanceTo(e); eye.copy(e); lens.fov = fov; lens.position.copy(e); lens.lookAt(a); lens.updateProjectionMatrix(); lens.updateMatrixWorld(true) }, say: (id: string) => said.push(id), end: (summary: string) => ends.push(summary) } as unknown as FieldContext
  const mission = begin(ctx, resume) as HutMission
  return { mission, ends, said, world, sun, lens, drawn: () => draws, jump: () => worst }
}
/** Plays until it ends, or for so long. Seconds of each step. */
function play(v: ReturnType<typeof visit>, hand: (t: number) => Drive, most = 900) {
  const secs = [0, 0, 0, 0, 0, 0]
  const phase = (): string => v.mission.phase
  let t = 0
  for (; t < most && phase() !== 'done'; t += step) { v.mission.update(step, hand(t)); secs[phase() === 'outro' || phase() === 'done' ? 5 : v.mission.now] += step }
  return { t, secs }
}
test.beforeEach(() => { globalThis.localStorage = box() })

test('whoever only holds W builds the whole hut in two and a half to three and a half minutes', () => {
  const v = visit(), { t, secs } = play(v, () => drive({ throttle: 1 }))
  console.log('end:', secs[5].toFixed(1)); assert.ok(secs[5] > 1.6 && secs[5] <= 2, 'the end takes ' + secs[5])
  console.log('W alone:', secs.map(s => s.toFixed(1)).join(' '), 'whole', t.toFixed(1), 'lens moved at most', v.jump().toFixed(2), 'm a frame')
  assert.equal(v.ends.length, 1)
  assert.equal(v.mission.phase, 'done')
  assert.ok(t > 150 && t < 200, 'it took ' + t)
  const [saw, haul, build, paint, flag] = secs
  assert.ok(saw > 15 && saw < 30, 'saw ' + saw); assert.ok(haul > 30 && haul < 62, 'haul ' + haul)
  assert.ok(build > 55 && build < 65, 'build ' + build); assert.ok(paint > 40 && paint < 58, 'paint ' + paint); assert.ok(flag > 5 && flag < 9, 'flag ' + flag)
  assert.equal(v.drawn(), Math.round(t / step), 'the picture is drawn once a frame')
  assert.deepEqual(v.said, [], 'nobody speaks without a picture: the kit has no voice here')
  assert.ok([0, 1, 2, 3].every(i => v.mission.paint.coat.share(i) > .9), 'all four walls are painted')
  assert.deepEqual(readHut(), { part: 0, colour: 0, done: true })
  v.mission.dispose()
  assert.equal(v.sun.intensity, 3, 'the light of the valley is given back')
})

test('the first wall takes its time, the other three have the broad sleeve and half the bands, and what is on it dries in five', () => {
  const v = visit(), { paint, y } = v.mission, inside = paint as unknown as { stage: string, now: number, rollers: { bands: { x: number, parts: number[][], done: boolean }[] }[] }
  v.mission.skipTo(4)
  const secs = [0, 0, 0, 0], share = [0, 0, 0, 0], place = new T.Vector3(), order = [3, 0, 1, 2], wasWet = new Map<string, number>(), dried = new Set<string>()
  for (let t = 0; t < 110 && v.mission.now === 3; t += step) {
    const was = inside.stage, wall = inside.now
    v.mission.update(step, drive({ throttle: 1 }))
    if (was === 'paint') { secs[wall] += step; share[wall] = paint.coat.share(order[wall]) }
    // The middle of every band that is done: wet once, dry within five seconds, and never wet again.
    inside.rollers.forEach((r, i) => r.bands.forEach((b, k) => {
      if (!b.done) return
      const id = [inside.now, i, k].join(), [low, high] = b.parts[0], wet = paint.wet.at(y.hut.on(y.hut.walls[order[inside.now]], b.x, (low + high) / 2, 0, place))
      if (!wasWet.has(id)) wasWet.set(id, t)
      if (wet > 0) { assert.ok(!dried.has(id), id + ' is wet a second time'); assert.ok(t - wasWet.get(id)! <= 5.05, id + ' is still wet') }
      else dried.add(id)
    }))
  }
  console.log('walls:', secs.map((s, i) => s.toFixed(1) + ' s ' + (share[i] * 100).toFixed(1) + ' %').join(', '))
  for (const i of [0, 1, 2, 3]) { assert.ok(i ? secs[i] >= 6 && secs[i] <= 8.6 : secs[i] >= 12 && secs[i] <= 14.5, 'wall ' + i + ' takes ' + secs[i]); assert.ok(share[i] >= .94, 'wall ' + i + ' has ' + share[i]) }
  assert.ok(dried.size > 26, dried.size + ' bands were seen to dry')
  v.mission.dispose()
})

test('a wall that is done is laid whole until a picture has shown it', () => {
  const v = visit(), { paint, y } = v.mission, { owed } = paint as unknown as { owed: number[] }, faces = y.hut.faces
  const look = () => { for (const f of faces) f.onBeforeRender(undefined as never, undefined as never, undefined as never, undefined as never, undefined as never, undefined as never) }
  v.mission.skipTo(4)
  // Nobody draws a picture: the first wall stays owed however long it takes.
  for (let t = 0; t < 30; t += step) v.mission.update(step, drive({ throttle: 1 }))
  assert.equal(owed[3], 2); assert.equal(owed[1], 0)
  look(); v.mission.update(step, drive())
  assert.equal(owed[3], 0)
  // And once more all four of them before the flag goes up.
  for (let t = 0; t < 90 && v.mission.now === 3; t += step) { v.mission.update(step, drive({ throttle: 1 })); if (v.mission.now === 3) look() }
  assert.equal(v.mission.now, 4)
  for (const k of [0, 1, 2, 3]) assert.ok(paint.coat.share(k) > .99, 'wall ' + k + ' has ' + paint.coat.share(k))
  v.mission.dispose()
})

test('letting go stops the roller where it is, and nothing is painted meanwhile', () => {
  const v = visit(), { paint } = v.mission, r = (paint as unknown as { rollers: { x: number, y: number }[] }).rollers[0]
  v.mission.skipTo(4)
  for (let t = 0; t < 9; t += step) v.mission.update(step, drive({ throttle: 1 }))
  const { x, y } = r, had = paint.coat.share(3)
  for (let t = 0; t < 4; t += step) v.mission.update(step, drive())
  assert.deepEqual([r.x, r.y], [x, y]); assert.ok(Math.abs(paint.coat.share(3) - had) < .02)
  v.mission.dispose()
})

test('nobody touches a key: the hut is built all the same', () => {
  const v = visit(), { t, secs } = play(v, () => drive(), 1200)
  console.log('no key:', secs.map(s => s.toFixed(1)).join(' '), 'whole', t.toFixed(1))
  assert.equal(v.ends.length, 1)
  v.mission.dispose()
})

test('each step ends by itself and the next begins, from every place where one can come in', () => {
  for (let part = 1; part <= 5; part++) {
    const v = visit()
    v.mission.skipTo(part)
    assert.equal(v.mission.now, part - 1)
    let t = 0
    while (v.mission.now === part - 1 && v.mission.phase === 'drive' && t < 90) { v.mission.update(step, drive({ throttle: 1 })); t += step }
    assert.ok(t > 3 && t < 82, 'step ' + part + ' took ' + t)
    assert.ok(v.mission.now === part || v.mission.phase === 'outro', 'step ' + part + ' is done')
    v.mission.dispose()
  }
})

test('while the tractor pulls, it stands on the grass, and it and its load are whole in the picture', () => {
  const v = visit(), { haul, y } = v.mission
  v.mission.skipTo(2)
  const load = new T.Box3(), corner = new T.Vector3(), place = new T.Vector3(), out: string[] = []
  let loads = 0, was = '', seen = 0, since = 0
  for (let t = 0; t < 80 && v.mission.now === 1; t += step) {
    v.mission.update(step, drive({ throttle: 1 }))
    const { stage, lift } = haul as unknown as { stage: string, lift: number }
    if (stage !== was) { if (stage === 'pull') { loads++; since = 0 } was = stage }
    const r = haul.tractor.root.position
    assert.ok(Math.abs(r.y - y.ground(r.x, r.z)) < .02, 'the tractor is on the ground')
    if (stage !== 'pull' || (since += step) < .5) continue
    seen++
    haul.tractor.root.updateMatrixWorld(true)
    load.setFromCenterAndSize(corner.copy(haul.hook.position).setY(haul.hook.position.y - .9), new T.Vector3(2, 1.6, 2))
    // What is seen of it: grandfather in his seat has a rake with him that nobody sees.
    const whole = new T.Box3(), part = new T.Box3()
    haul.tractor.root.traverseVisible(o => { const { geometry: g } = o as T.Mesh; if (g) { if (!g.boundingBox) g.computeBoundingBox(); whole.union(part.copy(g.boundingBox!).applyMatrix4(o.matrixWorld)) } })
    for (const [name, box] of [['tractor', whole], ['load', load]] as const) for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(v.lens)
      // The dial of the tractor hangs in the lower right corner, 240 of 1280 by 720.
      const under = name === 'tractor' && corner.x > 1 - 2 * 240 / 1280 && corner.y < -1 + 2 * 240 / 720
      if (under || Math.abs(corner.x) > 1 || Math.abs(corner.y) > 1) out.push(lift + ' ' + name + (under ? ' behind the dial' : '') + ' at ' + t.toFixed(1) + ': ' + corner.x.toFixed(2) + ' ' + corner.y.toFixed(2))
    }
    // The boy who looks after it is in the picture too, and far enough from what hangs there.
    y.aron.root.getWorldPosition(corner); const near = Math.hypot(corner.x - haul.hook.position.x, corner.z - haul.hook.position.z)
    assert.ok(near > 2.9, 'he stands under the load: ' + near)
    for (const up of [0, 1.2]) { const p = place.copy(corner).setY(corner.y + up).project(v.lens); if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) out.push(lift + ' boy at ' + t.toFixed(1) + ': ' + p.x.toFixed(2) + ' ' + p.y.toFixed(2)) }
  }
  assert.equal(loads, 2, 'two loads'); assert.ok(seen > 200)
  assert.deepEqual([...new Set(out.map(o => o.split(' ').slice(0, 2).join(' ')))], [], out.slice(0, 6).join('\n'))
  v.mission.dispose()
})

test('nobody stands in the hut or in the other one, and hands reach what they hold', () => {
  const v = visit(), { y } = v.mission, far: Record<string, number> = {}, place = new T.Vector3(), other = new T.Vector3()
  for (const m of [y.aron, y.joi]) {
    const old = m.step.bind(m), child = m === y.aron
    m.step = (dt, doing) => {
      m.root.updateWorldMatrix(true, false); m.root.getWorldPosition(place)
      for (const g of doing.hands) if (g) { const d = Math.hypot(g.at.x - place.x, g.at.z - place.z), k = (child ? 'aron ' : 'joi ') + v.mission.now; far[k] = Math.max(far[k] ?? 0, d) }
      if (v.mission.now > 1 && v.mission.phase === 'drive') {
        (child ? y.joi : y.aron).root.getWorldPosition(other)
        assert.ok(other.distanceTo(place) > .30, 'they walk into each other in step ' + (v.mission.now + 1))
        if (v.mission.now > 2) assert.ok(Math.abs(place.x - 60) > 1.5 || Math.abs(place.z + 30) > 1.35, 'somebody stands in a wall')
      }
      old(dt, doing)
    }
  }
  play(v, () => drive({ throttle: 1 }))
  console.log('reach', Object.entries(far).map(([k, d]) => k + ': ' + d.toFixed(2)).join(', '))
  for (const [k, d] of Object.entries(far)) assert.ok(d < (k.startsWith('aron') ? .85 : 1.05), k + ' reaches ' + d.toFixed(2))
  v.mission.dispose()
})

test('two seats: both work, and one that lets go stops nothing', () => {
  const both = visit({ seats: () => ({ driver: drive({ throttle: 1 }), helper: drive({ throttle: 1 }) }) }), a = play(both, () => drive({ throttle: 1 }))
  console.log('two seats:', a.secs.map(s => s.toFixed(1)).join(' '))
  assert.equal(both.ends.length, 1); both.mission.dispose()
  for (const idle of ['driver', 'helper']) {
    const one = visit({ seats: () => ({ driver: drive({ throttle: idle === 'driver' ? 0 : 1 }), helper: drive({ throttle: idle === 'driver' ? 1 : 0 }) }) }), b = play(one, () => drive())
    console.log('only the', idle === 'driver' ? 'helper' : 'driver', b.secs.map(s => s.toFixed(1)).join(' '))
    assert.equal(one.ends.length, 1); one.mission.dispose()
  }
})

test('the arrows choose the pot, and the colour stays in the save', () => {
  const v = visit()
  v.mission.skipTo(4)
  for (let t = 0; t < .5; t += step) v.mission.update(step, drive({ steer: 1 }))
  for (let t = 0; t < .3; t += step) v.mission.update(step, drive())
  for (let t = 0; t < .5; t += step) v.mission.update(step, drive({ steer: 1 }))
  for (let t = 0; t < 3; t += step) v.mission.update(step, drive({ throttle: 1 }))
  assert.equal(v.mission.paint.colour, 2)
  v.mission.dispose()
  assert.deepEqual(readHut(), { part: 3, colour: 2, done: false })
  // Coming back, he stands where he left, and the colour is still his.
  const again = visit({ resume: true })
  assert.equal(again.mission.now, 3); assert.equal(again.mission.paint.colour, 2)
  again.mission.dispose()
  // From the beginning, when he asks for that.
  const fresh = visit()
  assert.equal(fresh.mission.now, 0)
  fresh.mission.dispose()
})

test('leaving in the middle of any step and coming back begins that step with the work done', () => {
  for (let part = 1; part <= 5; part++) {
    const v = visit()
    v.mission.skipTo(part)
    for (let t = 0; t < 2; t += step) v.mission.update(step, drive({ throttle: 1 }))
    v.mission.dispose()
    const back = visit({ resume: true })
    assert.equal(back.mission.now, part - 1)
    assert.equal(play(back, () => drive({ throttle: 1 })).secs.length, 6)
    assert.equal(back.ends.length, 1)
    back.mission.dispose()
  }
})

test('the save reads only what it wrote', () => {
  const store = box()
  assert.deepEqual(readHut(store), { part: 0, colour: 0, done: false })
  for (const bad of ['{', 'null', '7', '{"part":99,"colour":-1,"done":"yes"}', '{"part":"3"}']) { store.setItem('sandur.kastalinn.v1', bad); assert.deepEqual(readHut(store), { part: 0, colour: 0, done: false }) }
  keepHut({ part: 4, colour: 1, done: true }, store)
  assert.deepEqual(readHut(store), { part: 4, colour: 1, done: true })
})

test('three short lines, and no more', () => {
  assert.equal(Object.keys(words).length, 3)
  for (const w of Object.values(words)) { assert.ok(w.is.split(' ').length <= 8); assert.ok(!/[0-9!]/.test(w.is)) }
})

/** The planks of a solid piece as they stand: corners, and the ways their faces look. */
function planks(o: T.Object3D) {
  const list: { name: string, points: T.Vector3[], ways: T.Vector3[] }[] = []
  o.updateWorldMatrix(true, true)
  o.traverse(m => {
    if (!(m instanceof T.Mesh) || !m.geometry.getAttribute('aRest')) return
    const p = m.geometry.getAttribute('position'), n = m.geometry.getAttribute('normal')
    for (let k = 0; k < p.count; k += 32) {
      const points: T.Vector3[] = [], ways: T.Vector3[] = []
      for (let i = k; i < k + 32; i++) {
        points.push(new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld))
        const way = new T.Vector3().fromBufferAttribute(n, i).transformDirection(m.matrixWorld)
        if (!ways.some(w => Math.abs(w.dot(way)) > .9999)) ways.push(way)
      }
      list.push({ name: m.name + ' ' + k / 32, points, ways })
    }
  })
  return list
}
/** Metres two planks reach into each other, 0 when something keeps them apart. */
function deep(a: ReturnType<typeof planks>[number], b: ReturnType<typeof planks>[number]) {
  let least = Infinity
  const ways = [...a.ways, ...b.ways, ...a.ways.flatMap(x => b.ways.map(y => new T.Vector3().crossVectors(x, y)).filter(c => c.lengthSq() > .01).map(c => c.normalize()))]
  for (const way of ways) {
    const span = (points: T.Vector3[]) => points.reduce(([low, high], p) => { const d = p.dot(way); return [Math.min(low, d), Math.max(high, d)] }, [Infinity, -Infinity]), [a0, a1] = span(a.points), [b0, b1] = span(b.points)
    least = Math.min(least, a1 - b0, b1 - a0)
    if (least <= 0) return 0
  }
  return least
}
test('no board of the finished hut passes through another one', () => {
  const hut = new Hut(() => 38, new Shelf())
  hut.whole()
  const all = [...hut.walls.map(w => w.mesh), ...hut.roof].flatMap(planks), faults: string[] = []
  all.forEach((a, i) => { for (const b of all.slice(i + 1)) { const d = deep(a, b); if (d > .004) faults.push(a.name + ' and ' + b.name + ': ' + (d * 1000).toFixed(1) + ' mm') } })
  console.log(all.length, 'boards', faults.length, 'faults')
  assert.deepEqual(faults, [])
  hut.dispose()
})

test('where the browser refuses storage the hut is simply not built, and nothing stops', () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError') } })
  try {
    assert.deepEqual(readHut(), { part: 0, colour: 0, done: false })
    keepHut({ part: 1, colour: 1, done: false })
  } finally { if (was) Object.defineProperty(globalThis, 'localStorage', was); else delete (globalThis as { localStorage?: unknown }).localStorage }
})
