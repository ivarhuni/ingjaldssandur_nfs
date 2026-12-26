import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import type { FieldContext } from '../src/field'
import type { Drive } from '../src/types'
import { deliverFarms, farmShape } from '../src/farm-models'
import { MissionKit } from '../src/mission-kit'
import { Growth, plot } from '../src/missions/moka/growth'
import type { Field } from '../src/missions/moka/field'
import type { Spread } from '../src/missions/moka/spread'
import type { LastPicture } from '../src/missions/moka/last'
import { seen } from '../src/missions/moka/growth'
import { mousse } from '../src/missions/moka/mousse-paint'
import { Fan, outdoors } from '../src/missions/moka/spread-fan'
import { begin, type Moka } from '../src/missions/moka/play'

const drive = (throttle = 0): Drive => ({ steer: 0, throttle, brake: 0, boost: false, handbrake: false, item: false, itemHold: false, reset: false }) as Drive
const base = 39.416, yaw = 1.8012, house = { x: 32.003, z: -34.546 }
const ground = () => base - 1.5
/** The mission from one of its beats on, as the game begins it: 16 is the spreading, 17 the last picture. */
function from(part: number, seat?: { aron: () => boolean, joi: () => boolean }) {
  const bytes = readFileSync(new URL('../public/farms/brekka.farm', import.meta.url))
  deliverFarms(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  const world = new T.Scene(), root = new T.Group(), ends: string[] = [], said: string[] = [], lod = new T.LOD()
  world.add(root)
  lod.name = 'Farms · brekka-sheepFront'; lod.position.set(house.x, base, house.z); lod.rotation.y = yaw
  lod.addLevel(new T.Mesh(farmShape('brekka-sheepFront', 0)!, new T.MeshStandardMaterial()))
  world.add(lod); world.updateMatrixWorld(true)
  const eye = new T.Vector3(), held = (on?: () => boolean) => drive(on?.() ? 1 : 0)
  const ctx = { root, hud: undefined, light: 'rain', winter: false, ground, end: (s: string) => ends.push(s), say: (id: string) => said.push(id), driverHero: () => 'aron', draw: (e: T.Vector3) => { eye.copy(e) },
    ...seat ? { pedals: () => [seat.aron(), seat.joi()], seats: () => ({ driver: held(seat.aron), helper: held(seat.joi) }) } : {} } as unknown as FieldContext
  ctx.kit = new MissionKit(ctx, { id: 'moka', title: '', idles: true, card: s => ends.push(s) })
  const mission = begin(ctx, false, undefined, part) as Moka
  return { mission, field: mission.visit.field as Field, eye, ends, world, spread: (mission as unknown as { beats: unknown[] }).beats[5] as Spread }
}

test('what the two draw stays in the field, and nobody sees it before the flowers open', () => {
  const g = new Growth(() => 0, 0)
  assert.equal(g.marked, false)
  g.splash(90, 20, 3, 0, 1); g.splash(110, 20, 3, 0, 2); g.splash(70, 20, 3, 0)
  const { blue, red } = g.drawn
  assert.ok(blue > 90 && red > 90, 'both have drawn: ' + blue + ', ' + red)
  g.update(.1); assert.deepEqual(g.drawn, { blue, red })
  g.set(true); assert.equal(g.marked, false); assert.equal(g.share, 1)
  g.dispose()
})

test('a splash of brown is grass two seconds later, however fast or slowly the pictures come', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 12]) {
    const g = new Growth(() => 0, 0)
    g.splash(90, 20, 2)
    let t = 0
    for (; t < 1.8; t += dt) g.update(dt)
    assert.equal(g.at(90, 20), 0, 'still brown at ' + t.toFixed(2))
    for (; t < 4.2; t += dt) g.update(dt)
    assert.equal(g.at(90, 20), 1, 'green at ' + t.toFixed(2))
    g.dispose()
  }
})

test('two play: a tap of the boy kicks a lump too, the sign is for both, and what he holds is still the lever', () => {
  let t = 0
  const { mission, spread, field } = from(16, { aron: () => t > 3.4 && t < 9.4 ? t % 1.2 < .08 : t > 9.4, joi: () => true }), aims: unknown[] = []
  let before = 0, tapped = 0
  for (; t < 11.5; t += 1 / 60) {
    if (t < 3.4) before = spread.kicked
    if (t < 9.3) tapped = spread.kicked
    if (t < 4.3) assert.equal(spread.sign(), 'none', 'before the line is over')
    if (t > 4.5 && spread.look < 0) aims.push(spread.sign())
    mission.update(1 / 60, drive())
  }
  assert.ok(tapped - before >= 4, 'his lumps: ' + (tapped - before))
  assert.ok(aims.length > 60 && aims.every(s => s === 'kick'), 'the sign names nobody')
  assert.ok(field.pull > .95, 'the lever ' + field.pull.toFixed(2)); assert.ok(spread.kicked <= tapped + 2, 'holding is one lump, not many: ' + (spread.kicked - tapped))
  mission.dispose()
})

test('it goes within three seconds, also when nobody touches a key; a press is answered at once', () => {
  for (const press of [0, .8]) {
    let t = 0
    const { mission, spread, field } = from(16, { aron: () => press > 0 && t > press && t < press + .1, joi: () => false }), s = spread.s
    let flew = 0, went = 0
    for (; t < 5 && !went; t += 1 / 60) { mission.update(1 / 60, drive()); if (field.fan.count && !flew) flew = t; if (spread.s > s + .02) went = t }
    assert.ok(went > 1 && went < (press ? 2.2 : 3.1), 'it goes after ' + went.toFixed(2)); assert.ok(!press || flew < press + .1, 'answered after ' + flew.toFixed(2))
    mission.dispose()
  }
})

test('on the umbrella lies one cap, no ring; on the car nothing stands off the paint or above the roof', () => {
  const { mission, field } = from(17), { neighbour, polished } = field.targets, p = new T.Vector3(), cap: T.Mesh[] = [], pats: T.Mesh[] = []
  neighbour.root.traverse(o => { if (o.name === 'Moka · on the umbrella') cap.push(o as T.Mesh) }); polished.root.traverse(o => { if (o.name === 'Moka · pat') pats.push(o as T.Mesh) })
  assert.equal(cap.length, 20); assert.equal(pats.length, 16)
  // Seen from above: every place within half a metre of the stick is covered.
  const covered = (x: number, z: number) => cap.some(m => { const g = m.geometry.getAttribute('position'); let far = 0, a = Math.atan2(z - m.position.z, x - m.position.x), best = 9; for (let i = 0; i < g.count; i++) { const d = Math.abs(((Math.atan2(g.getZ(i), g.getX(i)) - a) % 6.2832 + 9.4248) % 6.2832 - 3.1416), r = Math.hypot(g.getX(i), g.getZ(i)); if (r > .12 && d < best - .02) { best = d; far = r } else if (d < best + .02) far = Math.max(far, r) } return Math.hypot(x - m.position.x, z - m.position.z) <= far })
  for (let r = 0; r <= .5; r += .1) for (let a = 0; a < 6.28; a += .5) assert.ok(covered(r * Math.cos(a), r * Math.sin(a)), 'a hole at ' + r.toFixed(1) + ', ' + a.toFixed(1))
  polished.root.updateWorldMatrix(true, true)
  const car = new T.Box3(), box = new T.Box3(); polished.car.root.traverseVisible(o => { const m = o as T.Mesh; if (m.isMesh) car.union(box.setFromObject(m)) })
  pats.forEach((m, k) => {
    const g = m.geometry.getAttribute('position'), muck = m.geometry.getAttribute('muck'); let top = -9, out = 9
    for (let i = 0; i < g.count; i++) if (muck.getZ(i) < .5) { p.fromBufferAttribute(g, i).applyMatrix4(m.matrixWorld); top = Math.max(top, p.y - polished.y); out = Math.min(out, p.z - polished.z) }
    if (k < 11) { assert.ok(top < 1.62, 'pat ' + k + ' is ' + top.toFixed(2) + ' high'); assert.ok(out > -1.06, 'pat ' + k + ' stands out to ' + out.toFixed(2)) }
  })
  assert.ok(car.max.y > polished.y + 1.2)
  // And from where one looks no paint comes through the pat on the front wing, which goes over its rounded edge.
  const paint: T.Object3D[] = [], ray = new T.Raycaster(), wing = pats[0], dir = new T.Vector3(.12, -.22, 1).normalize(), q = new T.Vector3(), [wx, wy] = [wing.position.x, wing.position.y]; let seen = 0, white = 0
  polished.car.root.traverseVisible(o => { if ((o as T.Mesh).isMesh && !(o as T.InstancedMesh).isInstancedMesh) paint.push(o) })
  for (let u = -.2; u <= .2; u += .02) for (let v = -.2; v <= .12; v += .01) {
    q.set(wx + u, wy + v, -.9).applyMatrix4(wing.parent!.matrixWorld); ray.set(q.addScaledVector(dir, -3), dir)
    const muck = ray.intersectObject(wing, false)[0]
    if (!muck) continue
    const car = ray.intersectObjects(paint, false)[0]
    seen++; if (car && car.distance < muck.distance - .001) white++
  }
  assert.ok(seen > 400, 'rays: ' + seen); assert.equal(white, 0, white + ' of ' + seen + ' rays meet paint before muck')
  mission.dispose()
})

test('what is still bare at the end shoots up in a wave that one can watch', () => {
  const g = new Growth(() => 0, 0)
  g.wave(66, 37, 9, 18)
  const up = [70, 80, 130].map(() => 0)
  for (let t = 0; t < 8; t += 1 / 30) { g.update(1 / 30); [70, 80, 130].forEach((x, i) => { if (!up[i] && g.at(x, 30) === 1) up[i] = t }) }
  assert.ok(up[1] - up[0] > .6 && up[1] < 3.2 && up[2] > up[1] && up[2] < 6, 'up after ' + up.map(n => n.toFixed(1)))
  g.dispose()
})

test('red presses kick: each one lump, never two at once, and only the blue key makes the fan high', () => {
  let t = 0
  const v = from(16, { aron: () => t > 12 || t % 1.6 < .06, joi: () => t % .5 < .25 }), { mission, spread, field } = v, at: number[] = []
  let last = 0, low = 1, high = 0
  for (; t < 22; t += 1 / 60) {
    mission.update(1 / 60, drive())
    if (spread.kicked > last) { at.push(t); last = spread.kicked }
    if (t > 9 && t < 12) low = Math.min(low, field.pull); if (t > 14) high = Math.max(high, field.pull)
  }
  assert.ok(at.length >= 8, 'lumps: ' + at.length)
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] > .75, 'one after ' + (at[i] - at[i - 1]).toFixed(2) + ' s')
  assert.ok(low < .1 && high > .95, 'the lever: ' + low.toFixed(2) + ', ' + high.toFixed(2))
  assert.ok(field.growth.drawn.red > 100)
  mission.dispose()
})

test('the lens never drives through the tractor or the wagon', () => {
  const v = from(16), { mission, field, eye } = v, p = new T.Vector3()
  let t = 0
  for (; t < 110 && mission.at === 5; t += 1 / 30) {
    mission.update(1 / 30, drive(+(t % 3 < 2.4)))
    if (t < 7) continue
    for (const [m, half] of [[field.tractor.root, 2.3], [field.wagon.root, 3.0]] as const) {
      m.updateWorldMatrix(true, false); p.copy(eye).applyMatrix4(m.matrixWorld.clone().invert())
      assert.ok(Math.abs(p.x) > 1.25 || Math.abs(p.z) > half || p.y > 3.4, m.name + ' at ' + t.toFixed(1) + ': ' + p.toArray().map(n => n.toFixed(1)))
    }
  }
  assert.ok(mission.at === 6, 'the last picture has come'); assert.ok(t < 100, 'after ' + t.toFixed(0) + ' s')
  assert.equal(field.growth.share, 1, 'no bare place is left')
  assert.ok(field.growth.marked)
  mission.dispose()
})

test('the last picture: the flowers open first, then the door; eight sheep graze in the picture, ten metres from every machine', () => {
  const v = from(17), { mission, field } = v, house = mission.visit.house, was = house.open.bind(house)
  let door = 0, opened = -1, done = -1
  const beat = (mission as unknown as { beats: LastPicture[] }).beats[6], step = beat.step.bind(beat)
  beat.step = (dt, hands) => { const now = step(dt, hands); if (now === 'complete' && done < 0) done = t; return now }
  let t = 0
  house.open = n => { door = n; was(n) }
  assert.ok(field.growth.marked && field.growth.drawn.red > 100, 'also when nobody has played the spreading')
  for (; t < 60 && done < 0; t += 1 / 30) {
    mission.update(1 / 30, drive())
    if (door > 0 && opened < 0) opened = t
    if (field.flock.t > 0) for (const b of field.flock.beasts) for (const m of [field.tractor.root.position, field.wagon.root.position]) assert.ok(Math.hypot(b.x - m.x, b.z - m.z) > 10, 'a sheep beside a machine at ' + t.toFixed(1))
    if (field.flock.grazing) for (const b of field.flock.beasts) {
      assert.ok(b.x > plot.x0 && b.x < plot.x1 && b.z > plot.z0 && b.z < plot.z1, 'on the grass')
      assert.ok(Math.abs(b.x - seen.x) < .66 * (b.z - seen.z), 'in the picture: ' + b.x.toFixed(1) + ', ' + b.z.toFixed(1))
    }
  }
  assert.ok(opened > 6.5, 'the door waits for the flowers: ' + opened.toFixed(1))
  assert.ok(field.flock.grazing && done > 18 && done < 36, 'all of them graze, after ' + done.toFixed(0) + ' s')
  mission.dispose()
})

test('stone, car, the rubbed window, umbrella and nose wait for a press: it throws, and kicks no lump; after a while it goes by itself', () => {
  for (const presses of [true, false]) {
    let on = false, t = 0, kicked = 0
    const { mission, spread, field } = from(16, { aron: () => false, joi: () => on }), { stone, polished, neighbour } = field.targets, at = [0, 0, 0, 0, 0], asked = [0, 0, 0, 0, 0], since = () => [stone.since, polished.since, polished.shut, neighbour.open, neighbour.nosed]
    for (; t < 170 && mission.at === 5; t += 1 / 60) {
      const waits = spread.sign() === 'throw', k = since().findIndex(s => s < 0)
      if (waits && k >= 0 && !asked[k]) { asked[k] = t; kicked = spread.kicked; assert.ok(k > 3 || spread.look > .75, 'one sees what at') }
      // Half a second after the lens has gone there.
      on = presses && waits && k >= 0 && t > asked[k] + 1.2 
      mission.update(1 / 60, drive())
      since().forEach((s, i) => { if (s >= 0 && !at[i]) { at[i] = t; if (i < 4) assert.ok(spread.kicked <= kicked + 1, 'no lump for that press') } })
    }
    assert.equal(mission.at, 6)
    at.forEach((s, i) => { assert.ok(asked[i] > 0 && s > asked[i], 'thing ' + i); const wait = s - asked[i]; assert.ok(presses ? wait < 3.6 : wait > 2.4 && wait < 8, (presses ? 'pressed' : 'by itself') + ', thing ' + i + ' after ' + wait.toFixed(1)) })
    if (!presses) assert.ok(field.growth.drawn.red > 9 * 60, 'the game has kicked for him: ' + field.growth.drawn.red)
    mission.dispose()
  }
})

test('however often he kicks, there is muck in every lump and in the fan to the end', () => {
  let t = 0
  const { mission, spread, field } = from(16, { aron: () => true, joi: () => t % .4 < .2 }), { litres } = mission.visit, kick = field.kicks.kick.bind(field.kicks), lumps: number[] = [], thrown = [0, 0, 0], move = litres.move.bind(litres)
  field.kicks.kick = (ml, side) => { const yes = kick(ml, side); if (yes) lumps.push(ml); return yes }
  litres.move = (a, b, ml) => { const n = move(a, b, ml); if (a === 'wagon' && b === 'air') { const z = field.tractor.root.position.z; thrown[z < 14.6 ? 0 : z < 29.3 ? 1 : 2] += n } return n }
  for (; t < 120 && mission.at === 5; t += 1 / 60) mission.update(1 / 60, drive())
  assert.ok(lumps.length > 35, lumps.length + ' lumps')
  assert.ok(Math.min(...lumps) > 500, 'the smallest has ' + Math.min(...lumps))
  assert.ok(Math.min(...thrown) > 200_000, 'lanes: ' + thrown)
  void spread
  mission.dispose()
})

test('up over the field it is still until his press opens the flowers, or for a second and a half', () => {
  for (const press of [4.6, 0]) {
    let t = 0, open = 0
    const { mission, field } = from(17, { aron: () => press > 0 && t > press && t < press + .2, joi: () => false })
    const bloom = field.growth.bloom.bind(field.growth)
    field.growth.bloom = (...a) => { open = t; bloom(...a) }
    for (; t < 9; t += 1 / 60) mission.update(1 / 60, drive())
    assert.ok(press ? open > press && open < press + .1 : open > 5 && open < 6, 'open after ' + open.toFixed(2))
    mission.dispose()
  }
})

test('what the field hangs on the wagon and lends to the celebration is given back with the field', () => {
  const { mission, field } = from(16), mine = ['Moka · step', 'Moka · lever'].map(n => field.wagon.body.getObjectByName(n) as T.Mesh), gone = new Set<string>()
  for (const m of mine) m.geometry.addEventListener('dispose', () => gone.add(m.name))
  let heap = 0
  field.heapBody.traverse(o => (o as T.Mesh).geometry?.addEventListener('dispose', () => heap++))
  const lent = new T.Group(); lent.add(field.heapBody)
  mission.dispose()
  assert.equal(gone.size, 2); assert.ok(heap > 0); assert.equal(lent.children.length, 0, 'the celebration keeps nothing that is gone')
})

test('the paint of what flies compiles: every name once, and each piece keeps its own tone when another lands', () => {
  const m = outdoors(mousse(), true), s = { uniforms: {}, vertexShader: T.ShaderLib.physical.vertexShader, fragmentShader: T.ShaderLib.physical.fragmentShader }
  m.onBeforeCompile(s as never, undefined as never)
  for (const text of [s.vertexShader, s.fragmentShader]) {
    const names = [...text.matchAll(/^\s*(?:varying|attribute|uniform)\s+\w+\s+(v[A-Z]\w*|tone)\s*;/gm)].map(a => a[1]).filter(n => /vLot|vRest|vMuck|tone/.test(n))
    assert.deepEqual(names, [...new Set(names)])
  }
  assert.match(s.vertexShader, /vLot = tone;/); assert.doesNotMatch(s.vertexShader, /gl_InstanceID/)
  m.dispose()
})

test('what flies is a clod from every side, never a roll', () => {
  const paint = mousse(), straw = new T.MeshBasicMaterial(), fan = new Fan(paint, straw, () => 0), from = new T.Vector3(0, 2.4, 0), m = new T.Matrix4(), s = new T.Vector3()
  for (let i = 0; i < 60; i++) fan.throw(from, 4 + i % 9, 0, i % 7, 5 + i % 3, .4 + .01 * i, 1)
  const air = fan.root.getObjectByName('Moka · dollops') as T.InstancedMesh
  // The clod itself, without the hay that stands out of it.
  const box = new T.Box3(), at = air.geometry.getAttribute('position'), muck = air.geometry.getAttribute('muck'), p = new T.Vector3()
  for (let i = 0; i < at.count; i++) if (muck.getZ(i) < .5) box.expandByPoint(p.fromBufferAttribute(at, i))
  const body = box.getSize(new T.Vector3())
  let worst = 0, seen = 0
  for (let t = 0; t < 1.4; t += 1 / 30) {
    fan.step(1 / 30, () => {}); fan.draw()
    for (let i = 0; i < fan.count; i++) { air.getMatrixAt(i, m); s.setFromMatrixScale(m).multiply(body); worst = Math.max(worst, Math.max(s.x, s.y, s.z) / Math.min(s.x, s.y, s.z)); seen++ }
  }
  assert.ok(seen > 500); assert.ok(worst < 1.75, 'longest over shortest ' + worst.toFixed(2))
  fan.dispose(); paint.dispose(); straw.dispose()
})

test('whoever plays alone and only taps draws his colour all the same', () => {
  const blue = (key: (t: number) => number) => {
    const { mission, field } = from(16)
    let drawn = 0
    for (let t = 0; t < 170 && mission.at === 5; t += 1 / 60) { mission.update(1 / 60, drive(key(t))); drawn = field.growth.drawn.blue }
    mission.dispose()
    return drawn
  }
  const held = blue(() => 1), tapped = blue(t => +(t % 1.7 < .15)), none = blue(() => 0)
  console.log('violet held', held, 'tapped', tapped, 'no key', none)
  assert.ok(tapped > held * .5, tapped + ' of ' + held)
})

test('in the last lane the lumps are a third larger, and their beds half as wide again', () => {
  const { mission, spread, field } = from(16, { aron: () => true, joi: () => false }), sizes: [number, number][] = [], kick = field.kicks.kick.bind(field.kicks)
  field.kicks.kick = (ml, side, size) => { const yes = kick(ml, side, size); if (yes) sizes.push([field.tractor.root.position.z, size ?? 1]); return yes }
  for (let t = 0; t < 170 && mission.at === 5; t += 1 / 60) mission.update(1 / 60, drive())
  void spread
  assert.ok(sizes.some(([z]) => z < 10) && sizes.some(([z]) => z > 31), sizes.length + ' lumps')
  for (const [z, size] of sizes) if (z < 27 || z > 31) assert.equal(size > 1, z > 29, 'at ' + z.toFixed(1))
  mission.dispose()
})
