import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import type { FieldContext } from '../src/field'
import type { Drive } from '../src/types'
import { deliverFarms, farmShape } from '../src/farm-models'
import { MissionKit } from '../src/mission-kit'
import { openGable, unpaint } from '../src/missions/moka/house'
import { keepPack, packOf } from '../src/creatures/pack'
import { Faces, places } from '../src/missions/moka/faces'
import { hatch, window_ } from '../src/missions/moka/layout'
import { begin, type Moka } from '../src/missions/moka/play'

// The three beats in the sheep house, each by itself: how long it lasts, how often the two throw as one,
// what a press and a letting go do, and that nobody ends inside a wall or another loader.

const drive = (throttle = 0): Drive => ({ steer: 0, throttle, brake: 0, boost: false, handbrake: false, item: false, itemHold: false, reset: false }) as Drive
const base = 39.416, yaw = 1.8012, house = { x: 32.003, z: -34.546 }, step = 1 / 30
const ground = (x: number, z: number) => { const c = Math.cos(yaw), s = Math.sin(yaw), a = (x - house.x) * s + (z - house.z) * c; return base - .05 - (a > 16 && a < 40 ? .21 * (a - 16) : a >= 40 ? 5 : 0) }
type Pair = readonly [() => boolean, () => boolean]
function visit(pair?: Pair) {
  const bytes = readFileSync(new URL('../public/farms/brekka.farm', import.meta.url))
  deliverFarms(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  const world = new T.Scene(), root = new T.Group(), lod = new T.LOD(), said: string[] = []
  world.add(root)
  lod.name = 'Farms · brekka-sheepFront'; lod.position.set(house.x, base, house.z); lod.rotation.y = yaw
  lod.addLevel(new T.Mesh(farmShape('brekka-sheepFront', 0)!, new T.MeshStandardMaterial())); world.add(lod); world.updateMatrixWorld(true)
  const ctx = { root, hud: undefined, light: 'rain', winter: false, ground, end() {}, say: (id: string) => said.push(id), driverHero: () => 'aron', draw() {},
    ...pair ? { pedals: () => pair.map(f => f()), seats: () => ({ driver: drive(+pair[0]()), helper: drive(+pair[1]()) }) } : {} } as unknown as FieldContext
  ctx.kit = new MissionKit(ctx, { id: 'moka', title: '', idles: true, card() {} })
  return { m: begin(ctx, false) as Moka, said }
}
/* eslint-disable @typescript-eslint/no-explicit-any */
const beat = (m: Moka, n: number) => (m as any).beats[n]
/** One beat from its beginning until the next has the picture. */
function play(n: number, key: (t: number) => number, look?: (b: any, t: number, m: Moka) => void, pair?: (at: () => number) => Pair) {
  let t = 0
  const { m, said } = visit(pair?.(() => t))
  m.skipTo(11 + n)
  for (; t < 110 && m.at === n && m.rest < 0; t += step) { m.update(step, drive(key(t))); look?.(beat(m, n), t, m) }
  const over = t < 109.9, now = m.visit.litres.now()
  m.dispose()
  return { t, over, now, said, strays: m.strays }
}
export { play, beat, visit, drive, step }

const ways: readonly [string, (t: number) => number][] = [['held', () => 1], ['tapped', t => +(t % 1.7 < 1.1)], ['quick taps', t => +(t % .5 < .2)], ['the shortest taps', t => +(t % .7 < .07)], ['short and seldom', t => +(t % 1.3 < .06)], ['no key', () => 0]]
for (const [n, name, least, most] of [[0, 'shovels', 34, 56], [1, 'little loaders', 34, 62], [2, 'last lump', 20, 44]] as const) test(name + ': as long as a child likes it, however the key is used', () => {
  for (const [how, key] of ways) {
    const { t, over, strays } = play(n, key)
    console.log(name, how, t.toFixed(1))
    assert.ok(over && t < most * 1.6, how + ' comes to an end: ' + t.toFixed(0))
    assert.deepEqual(strays, [])
    if (how === 'held') assert.ok(t > least && t < most, how + ' takes ' + t.toFixed(0))
  }
})

/** Where the two stand in the picture, from -1 left to 1 right, as the lens of the beat has them; undefined behind it. */
function across(b: any, p: { x: number, z: number }) {
  const { eye, aim } = b.lens_.now, dx = aim.x - eye.x, dz = aim.z - eye.z, far = Math.hypot(dx, dz), x = p.x - eye.x, z = p.z - eye.z, ahead = (x * dx + z * dz) / far
  return ahead < .3 ? undefined : (-x * dz + z * dx) / far / ahead
}
/** The lens glides: no leap, no wall. Through the gable it goes by the open door. */
function steady() {
  const was = new T.Vector3(NaN), way = new T.Vector3(), old = new T.Vector3()
  return (b: any, t: number) => {
    const { eye, aim } = b.lens_.now
    way.copy(aim).sub(eye).normalize()
    if (!Number.isNaN(was.x)) {
      assert.ok(was.distanceTo(eye) < 9 * step, 'the lens leaps at ' + t.toFixed(2))
      assert.ok(old.angleTo(way) < 4 * step, 'the lens whips round at ' + t.toFixed(2) + ': ' + (old.angleTo(way) / step).toFixed(1))
      if ((was.z - 12.2) * (eye.z - 12.2) <= 0) assert.ok(Math.abs(eye.x) < .9 && eye.y < 1.92, 'the lens goes through the wall: ' + eye.toArray().map((v: number) => v.toFixed(2)))
    }
    was.copy(eye); old.copy(way)
  }
}
test('indoors the house is drawn before the valley and only its walls throw a shadow; outside everything is as it was', () => {
  const { m } = visit(), look = () => { const l: [string, boolean, number, boolean][] = []; for (const g of (m as any).visit.ctx.root.children) if (/house$|lorries$/.test(g.name)) g.traverse((o: T.Mesh) => { if (o.isMesh || o.name.startsWith('Moka · lorry')) l.push([o.name, o.castShadow, o.renderOrder, o.name.startsWith('Moka · lorry') && o.visible]) }); return l }
  m.skipTo(11)
  const house = (m as any).visit.house, before = look()
  for (let t = 0; t < 1.5; t += step) m.update(step, drive())
  const within = look(), walls = within.find(l => l[0] === 'Moka · walls and roof')!
  assert.ok(walls[1] && walls[2] < 0, 'the walls come first and shade the yard')
  assert.ok(within.filter(l => l[1]).length < before.filter(l => l[1]).length / 3, 'little else throws a shadow')
  assert.equal(within.find(l => l[0] === 'Moka · lorry red')![3], false)
  house.inside(false)
  assert.deepEqual(look().map(l => l.join()), before.map(l => l.join()))
  m.dispose()
})
test('dry muck, rougher than 1, never gives the lamp a negative power: no white spot on the last lump', () => {
  const source = readFileSync(new URL('../src/missions/moka/indoors.ts', import.meta.url), 'utf8'), shine = source.slice(source.indexOf('#ifdef STANDARD'), source.indexOf('wet *= shine'))
  assert.match(shine, /float dry = clamp\(roughnessFactor,/)
  assert.equal(shine.match(/roughnessFactor/g)!.length, 1, 'everything else asks for dry')
})
test('the hatch: nothing is left of the old door that stood there', () => {
  visit().m.dispose()
  const g = openGable(farmShape('brekka-sheepFront', 0)!), { position: p, make } = g.attributes, index = g.index!, paints = new Set([3, 4, 5])
  let left = 0
  for (let i = 0; i < index.count; i += 3) {
    const at = [0, 1, 2].map(k => index.getX(i + k)), mean = (of: (k: number) => number) => at.reduce((s, k) => s + of(k), 0) / 3
    if (mean(k => p.getZ(k)) < 12.03 || !paints.has(Math.round(make.getX(at[0]) * 255))) continue
    const x = mean(k => p.getX(k)), y = mean(k => p.getY(k))
    if (x > hatch.x - 1.8 && x < hatch.x + .35 && y > .05 && y < 1.95) left++
  }
  assert.equal(left, 0)
})
test('the valley of plain boxes: the doors painted on this gable go, those of the other houses stay, and all come back', () => {
  const g = new T.BufferGeometry(), at = [[0, 1, 12.3], [1, 1, 12.3], [0, 2, 12.3], [9, 1, 12.3], [10, 1, 12.3], [9, 2, 12.3], [0, 1, -12.3], [1, 1, -12.3], [0, 2, -12.3]]
  g.setAttribute('position', new T.Float32BufferAttribute(at.flat(), 3)); g.setIndex([...at.keys()])
  const sheet = new T.Mesh(g), place = new T.Matrix4().makeRotationY(yaw).setPosition(house.x, base, house.z)
  sheet.applyMatrix4(place)
  const back = unpaint(sheet, place.clone().invert())
  assert.deepEqual([...g.index!.array], [0, 0, 0, 3, 4, 5, 6, 7, 8])
  back()
  assert.deepEqual([...g.index!.array], [...at.keys()])
})
test('shovels: the first picture is both of them, turned to whoever plays, boots and all, and neither of them scowls', () => {
  let seen = 0
  const faces: string[] = []
  play(0, () => 1, (s, t) => {
    if (!seen) for (const d of s.men) { const { man } = d, pose = man.pose.bind(man); man.pose = (dt: number, b: any) => { if (d.state === 'greet') faces.push(b.face); return pose(dt, b) } }
    if (t > .9) return
    seen++
    const { eye, aim, fov } = s.lens_.now, [a, j] = s.men.map((d: any) => d.man)
    assert.ok(across(s, a.at)! < -.1 && across(s, j.at)! > .1, 'Aron Máni on the left, Jói Afi on the right')
    for (const m of [a, j]) {
      assert.ok(Math.cos(m.yaw - Math.atan2(eye.x - m.at.x, eye.z - m.at.z)) > .8, 'he turns his back')
      const flat = Math.hypot(m.at.x - eye.x, m.at.z - eye.z), tilt = Math.atan2(aim.y - eye.y, Math.hypot(aim.x - eye.x, aim.z - eye.z)), half = fov * Math.PI / 360
      for (const y of [.1, m.child ? 1.15 : 1.75]) assert.ok(Math.abs(Math.atan2(y - eye.y, flat) - tilt) < half, 'cut off at ' + y)
    }
  })
  assert.ok(seen > 20); assert.ok(faces.length > 40 && !faces.includes('set'), [...new Set(faces)].join())
})
for (const [how, a, b] of [['one', () => 1, 0], ['two', () => 0, 1]] as const) test('shovels, ' + how + ': the lens walks after them and never loses either', () => {
  const calm = steady()
  let lost = 0, first = 0, last = 0, wrong = 0
  play(0, a, (s, t) => {
    calm(s, t)
    if (s.clock < 4) { first = s.lens_.now.eye.z; return }
    last = s.lens_.now.eye.z
    { const [x, y] = s.men.map((d: any) => across(s, d.man.at)); if (x === undefined || y === undefined || x > y + .02) wrong++ }
    for (const d of s.men) { const x = across(s, d.man.at); if (!s.near && (x === undefined || Math.abs(x) > .80)) lost++ }
  }, b ? at => [() => at() % 2.3 < 1.7, () => at() % 1.9 < 1.3] : undefined)
  assert.equal(wrong, 0, 'Aron Máni was on the right for ' + (wrong * step).toFixed(1) + ' s')
  assert.ok(lost * step < 1, 'one of them was out of the picture for ' + (lost * step).toFixed(1) + ' s')
  assert.ok(last > first + .8, 'it stood still: ' + first.toFixed(2) + ' to ' + last.toFixed(2))
})
test('shovels: a boy alone gets three giants, and only the last one is of the whole strength', () => {
  const giants = new Set<any>()
  const { over } = play(0, t => +(t % 3.4 < 2.6), b => { for (const f of b.flying) if (f.kind === 'giant') giants.add(f) })
  assert.ok(over)
  assert.equal(giants.size, 3)
  assert.deepEqual([...giants].map(f => f.last), [false, false, true])
})
test('shovels: the lens goes to the hatch with a giant and stays until the splat is over', () => {
  let falls = 0, there = 0, after = 9, stays = 0
  play(0, t => +(t % 3.4 < 2.6), b => {
    const f = b.flying.find((f: any) => f.kind === 'giant'), { aim, fov } = b.lens_.now
    if (f && f.t > .75) { falls++; if (fov < 41 && Math.hypot(aim.x - hatch.x, aim.z - 12.6) < 1.4) there++ }
    after = f ? 0 : after + step
    if (after && after < .35 && b.near) stays++
  })
  assert.ok(falls > 10 && there === falls, there + ' of ' + falls)
  assert.ok(stays > 15, 'it left at once')
})
test('a lump that hangs on the wall as a star, and is not seen itself, is nobody else’s', () => {
  // Too short: it slaps on the wall. While it hangs there he already lifts the next.
  let hung = 0, both_ = 0
  const { over } = play(0, t => +(t % 1.1 < .25), b => {
    const mine = [...b.flying.map((f: any) => f.lump), ...b.men.flatMap((d: any) => d.lump ? [d.lump] : [])]
    assert.equal(new Set(mine).size, mine.length, 'two have the same lump')
    if (b.flying.some((f: any) => f.stuck && !f.lump.mesh.visible)) { hung++; if (b.men.some((d: any) => d.lump)) both_++ }
  })
  assert.ok(over && hung > 10 && both_ > 3, hung + ' ' + both_)
})
test('shovels: a key touched every four seconds is enough, and whoever waits turns round and scrapes', () => {
  // Not at the very beginning: that press is kept, and then nobody has to wait for his first.
  const seldom = (at: () => number) => () => at() > 1 && at() % 4 < .12
  let waited = 0, shown = 0, scraped = 0
  const { t, over } = play(0, () => 0, b => {
    b.sound = (_what: string, _who: number, level: number) => { if (level > .1 && level < .5) scraped++ }
    for (const d of b.men) if (d.idle > .6) { waited++; if (Math.abs(d.man.yaw) > .25) shown++ }
  }, at => [seldom(at), seldom(at)])
  assert.ok(over && t < 100, 'it takes ' + t.toFixed(0))
  assert.ok(waited > 30 && shown > waited * .8, shown + ' of ' + waited + ' turned')
  assert.ok(scraped > 30, 'scraped ' + scraped)
})
test('shovels: two who let go together make a giant of their own', () => {
  const giants = new Set<any>()
  play(0, () => 0, b => { for (const f of b.flying) if (f.kind === 'giant') giants.add(f) }, at => [() => at() % 3.2 < 2.5, () => at() % 3.2 < 2.5])
  assert.ok(giants.size > 3, 'only ' + giants.size)
})
test('little loaders: hold on and he is swallowed, let go and he whirls out of it', () => {
  let deep = 0, whirls = 0, seen = false, rings = 0
  const { over } = play(1, () => +!(seen && whirls < 1), b => {
    const [m] = b.men
    if (b.run === 1 && m.swallowed > .97) { deep++; if (deep > 20) seen = true }
    if (seen && m.whirl) { whirls++; assert.equal(m.swallowed, 0) }
    if (m.whirl) rings = Math.max(rings, b.work.splats.air.filter((d: any) => d.live).length)
  })
  assert.ok(over)
  assert.ok(deep > 20, 'the wave never closed over him')
  assert.ok(whirls > 0, 'he never whirled out of it')
  assert.ok(rings > 20, 'nothing flew: ' + rings)
})
test('little loaders: whoever only holds is thrown out of his heap once, at the end of the lane, and is swallowed again', () => {
  const story: string[] = []
  let dark = 0, wall = 0
  play(1, () => 1, b => {
    const [m] = b.men, now = m.whirl ? 'whirl' : m.swallowed > .9 ? 'heap' : ''
    if (b.run === 1 && now && story.at(-1) !== now) story.push(now)
    if (b.joined > .8 && m.over < .9) { wall++; for (const q of b.men) if (q.peek < .9) dark++ }
  })
  assert.deepEqual(story, ['heap', 'whirl', 'heap'])
  assert.ok(wall > 20 && dark === 0, 'the lamps are not over the wall: ' + dark + ' of ' + wall)
})
for (const [how, a, b] of [['held', () => 1, 0], ['both, each in his own time', () => 0, 1]] as const) test('little loaders, ' + how + ': nobody drives through the other, Aron Máni is on the left, and the lens glides', () => {
  const calm = steady()
  let near = 9, joined = 0, wrong = 0, lost = 0
  const { over } = play(1, a, (l, t) => {
    const [m, o] = l.men
    if (l.clock < .9) return
    calm(l, t)
    near = Math.min(near, Math.hypot(m.x - o.x, m.z - o.z)); joined = Math.max(joined, l.joined)
    if (l.run === 2 && m.over < 0 && [m, o].every(q => { const x = across(l, q); return x === undefined || Math.abs(x) > .95 })) lost++
    if (m.his && o.his) { const x = across(l, m), y = across(l, o); if (x !== undefined && y !== undefined && x > y) wrong++ }
  }, b ? at => [() => at() % 2.3 < 1.7, () => at() % 1.9 < 1.3] : undefined)
  assert.ok(over)
  assert.ok(near > .90, 'they stand ' + near.toFixed(2) + ' m from each other')
  assert.ok(joined > 0, 'the two waves never became one')
  assert.ok(lost * step < .4, 'neither was in the picture for ' + (lost * step).toFixed(1) + ' s')
  assert.equal(wrong, 0, 'Aron Máni was on the right for ' + (wrong * step).toFixed(1) + ' s')
})
test('last lump: three heaves, her line while they are clean, and a floor to dance on', () => {
  const calm = steady(), order: string[] = [], tall: number[] = []
  let steps = 0
  const said: string[] = []
  const { over } = play(2, t => +(t % .8 < .4), (b, t) => {
    const { kit } = b.visit
    if (!Object.hasOwn(kit, 'say')) { const say = kit.say.bind(kit); kit.say = (id: string) => { said.push(id + ' ' + b.phase); return say(id) } }
    calm(b, t)
    if (order.at(-1) !== b.phase) { order.push(b.phase); if (b.phase === 'back' || b.phase === 'still') tall.push(b.tall) }
    if (b.phase === 'dance') { steps = Math.max(steps, b.dancers[0].step); assert.equal(b.sign(), 'dance') } else assert.equal(b.sign(), b.phase === 'look' || b.phase === 'heave' || b.phase === 'back' ? undefined : b.phase === 'coat' && b.t > 1.2 ? 'water' : 'none')
    const x = across(b, b.riders[0]), y = across(b, b.riders[1])
    if ((b.phase === 'heave' || b.phase === 'back') && x !== undefined && y !== undefined) assert.ok(x < y, 'Aron Máni is on the left')
  })
  assert.ok(over)
  assert.deepEqual(order.filter(p => p !== 'heave' && p !== 'back'), ['look', 'still', 'fly', 'sit', 'hush', 'flap', 'coat', 'rinse', 'rise', 'dance'])
  assert.equal(tall.length, 3)
  assert.ok(tall[1] > tall[0] * .9 && tall[2] > 2.1, tall.map(v => v.toFixed(2)).join())
  assert.deepEqual(said, ['mk-2 sit', 'mk-3 rise'])
  assert.ok(steps > 6, 'he danced ' + steps)
})
test('last lump: Jói Afi gets his first, and the water falls when the key says so', () => {
  const wait = (press: number) => {
    let asked = 0, first = -1, most = 0, far = 0
    play(2, t => press && asked ? +(asked > press) : +(t % .8 < .4 && !asked), b => {
      if (b.phase === 'flap' && first < 0) first = b.coated.indexOf(true)
      if (b.sign() === 'water') asked += step
      most = Math.max(most, b.work.pats.lying.length)
      for (const p of b.work.pats.lying) far = Math.max(far, Math.min(Math.hypot(p.x + 1.72, p.z - 8.35), Math.hypot(p.x + 2.98, p.z - 8.15)))
      if (b.phase === 'dance') { assert.equal(b.work.pats.lying.length, 0, 'the gust left some'); assert.equal(b.work.splats.discs.count, 0, 'round pats on a clean floor') }
    })
    assert.equal(first, 1); assert.ok(most > 5 && most <= 8 && far < 1, most + ' stars, ' + far.toFixed(2) + ' m')
    return asked
  }
  const his = wait(.4), none = wait(0)
  assert.ok(his < .6, 'he pressed and waited ' + his.toFixed(1)); assert.ok(none > 2.3 && none < 2.8, 'by itself after ' + none.toFixed(1))
})
test('last lump: every tap in a heave is seen, two are a heave, and nothing stands still for two seconds under his key', () => {
  let was = 0, at = -9, low = 0, checked = 0, still = 0, worst = 0, before = '', left = 0, n = 0, face = 0, all = 0
  const taps: number[] = []
  play(2, t => +(t % 1.7 < .15), (b, t) => {
    if (b.phase === 'heave' && b.idle < .1 && b.ram[0] < step * 1.5 && t - at > 1) { at = t; low = was; left = 6; taps[b.n] = (taps[b.n] ?? 0) + 1 }
    if (left && !--left) { checked++; assert.ok(b.tall - low > .10 || b.phase !== 'heave', 'the tap at ' + at.toFixed(1) + ' moves it ' + (b.tall - low).toFixed(2)) }
    was = b.tall
    if (b.phase !== 'heave' && b.phase !== 'back' && b.phase !== 'look') return
    all++; if (b.riders[1].bearing.twist) face++
    const now = [b.tall, b.riders[0].x, b.riders[1].z].map(v => v.toFixed(2)).join()
    still = now === before && b.phase === 'heave' ? still + step : 0; before = now; worst = Math.max(worst, still); n = t
  })
  assert.ok(checked >= 4, checked + ' taps'); assert.ok(taps.every(k => k <= 3), taps.join())
  assert.ok(worst < 2, 'still for ' + worst.toFixed(1)); assert.ok(n < 12, 'it takes him ' + n.toFixed(1) + ' s to the plopp')
  assert.ok(face > all * .5, 'one sees Jói Afi’s face ' + (face / all).toFixed(2) + ' of the time')
})
test('last lump: a whole second is Jói Afi’s alone, and the boy laughs at him', () => {
  let alone = 0, laughs = 0
  play(2, t => +(t % .8 < .4), b => { if (b.coated[1] && !b.coated[0]) { alone += step; if (b.laughs(0) && !b.laughs(1)) laughs += step } })
  assert.ok(alone > .95 && alone < 1.6 && laughs > .95, alone.toFixed(2) + ', laughs ' + laughs.toFixed(2))
})
test('little loaders: between the runs they stand at the door six seconds at the most', () => {
  for (const [how, key] of [['one tap in 1.7 s', (t: number) => +(t % 1.7 < .15)], ['held', () => 1]] as const) {
    let idle = 0, begun = false
    play(1, key, b => {
      begun ||= b.men.some((m: any) => m.his)
      if (begun && b.run < 3 && b.men.every((m: any) => !m.his && m.over < 0 || m.over > 1.41)) idle += step
    })
    console.log('at the door', how, idle.toFixed(2)); assert.ok(idle < 6, how + ': ' + idle.toFixed(1))
  }
})
test('the blue lorry goes down as it fills: over its heap there is sky in the hatch', () => {
  const low: number[] = [], { m } = visit(), house = (m as any).visit.house, blue = (m as any).visit.fleet.trucks[0].rig.root
  for (const n of [11, 13]) { m.skipTo(n); for (let t = 0; t < .5; t += step) m.update(step, drive()); low.push(house.low); assert.ok(Math.abs(house.at(0, -2.20 - house.low, 0).y - blue.position.y) < 1e-3) }
  assert.ok(low[0] < .05 && low[1] > .55, low.map(v => v.toFixed(2)).join())
  m.dispose()
})
test('last lump: a boy who dances alone has his grandfather up in the air with his every third tap', () => {
  let pairs = 0, taps = 0, was = -9, own = 0, step1 = 0
  play(2, t => +(t % .7 < .3), b => {
    if (b.phase !== 'dance' || b.ended) return
    if (b.lastPair !== was && b.lastPair > 0) { was = b.lastPair; pairs++; assert.ok(b.dancers[1].high > .5 && b.dancers[0].high > .5) } else if (b.dancers[1].step !== step1 && b.dancers[1].since > 1.5 && b.dancers[0].since < 1.5) own++
    step1 = b.dancers[1].step; taps = b.solo
  })
  assert.ok(taps > 8 && pairs === Math.floor(taps / 3), pairs + ' of ' + taps); assert.equal(own, 0, 'he jumps by himself while the boy does')
})
test('the two at the window: they rise until their noses are at the glass, and never through it', () => {
  const bytes = readFileSync(new URL('../public/animals/sheep.beast', import.meta.url))
  keepPack('sheep', bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
  const world = new T.Group(), house = new T.Group(), near = new T.Group(), faces = new Faces(), pack = packOf('sheep')!, bone = new T.Matrix4(), nose = new T.Vector3()
  world.add(house); house.add(near); near.add(faces.root); house.position.set(100, 7, -30); house.rotation.y = 1.1; world.updateMatrixWorld(true)
  const herd = (faces as any).herd, home = house.matrixWorld.clone().invert(), at = (i: number) => { herd.bone(i, pack.bone('head'), bone); return nose.set(...pack.measure.muzzle as [number, number, number]).applyMatrix4(bone).applyMatrix4(home) }
  faces.up = 1; faces.update(step)
  for (const i of [0, 1]) assert.ok(at(i).y < window_.sill, 'he is there at once: ' + nose.y)
  for (let t = 0; t < 3; t += step) { faces.turned = +(t > 2); faces.update(step); for (const i of [0, 1]) assert.ok(at(i).x < -4.82, 'through the glass: ' + nose.x) ; if (Math.abs(t - 1.9) < step) for (const i of [0, 1]) { at(i); assert.ok(nose.y > window_.sill + .15 && nose.y < window_.sill + .6 && nose.x > -5.1 && Math.abs(nose.z - window_.z) < window_.wide / 2, nose.toArray().join()) } }
  faces.dispose()
})
test('last lump: the two at the window are in the picture while they watch, and one is covered a good while before the other', () => {
  let alone = 0, watched = 0, unseen = 0, breath = 0
  play(2, t => +(t % .8 < .4), b => {
    const { house, phase } = b
    if (b.coated[1] && !b.coated[0]) alone += step
    if (phase === 'heave') breath = Math.max(breath, house.sheep.up)
    if (phase !== 'coat' && phase !== 'dance' || phase === 'dance' && b.t < 1) return
    watched++
    assert.equal(house.sheep.up, 1)
    for (const z of places) { const x = across(b, { x: -5.0, z }); if (x === undefined || Math.abs(x) > .95) unseen++ }
  })
  assert.ok(watched > 100)
  assert.equal(unseen, 0)
  assert.ok(alone > .55, 'only ' + alone.toFixed(2) + ' s')
  assert.equal(breath, 0, 'they breathe on a pane nobody sees')
})

test('the very first press counts, also while the two still stand there: down from .2 to 1.2 s is a shovelful', () => {
  const first = (how: 'alone' | 'two' | 'nobody') => {
    let t = 0
    const down = () => how !== 'nobody' && t >= .2 && t < 1.2, dips = [99, 99], { m } = visit(how === 'two' ? [down, down] : undefined)
    m.skipTo(11)
    for (; t < 6; t += step) { m.update(step, drive(how === 'alone' ? +down() : 0)); for (const d of beat(m, 0).men) if (d.state === 'dip') dips[d.who] = Math.min(dips[d.who], t) }
    m.dispose()
    console.log('first shovelful', how, dips.map(s => s.toFixed(1)).join())
    return dips
  }
  const none = first('nobody'), alone = first('alone'), two = first('two')
  assert.ok(alone[0] < 3.2 && two[0] < 3.2 && two[1] < 3.2, alone + ' / ' + two); assert.ok(none[0] > 3.8, 'without it he waits: ' + none)
})
test('last lump: two who press in the same picture are two shoves, and one is one', () => {
  const reach = (both: boolean) => {
    let on = false
    const { m } = visit([() => on, () => on && both]), b = beat(m, 2)
    m.skipTo(13)
    for (let k = 0; k < 200 && b.phase !== 'heave'; k++) m.update(step, drive())
    on = true; m.update(step, drive()); on = false
    const { kept } = b
    m.dispose()
    return kept
  }
  const one = reach(false), two = reach(true)
  console.log('one', one.toFixed(2), 'two', two.toFixed(2))
  assert.ok(Math.abs(one - .3) < .01 && Math.abs(two - .6) < .01, one.toFixed(2) + ', ' + two.toFixed(2))
})
test('no key is shown while the machines do the rest: the last way home, and both beds up', () => {
  const home = new Set<unknown>(), before = new Set<unknown>()
  play(1, () => 1, b => (b.run === 3 ? home : before).add(b.sign()))
  assert.deepEqual([...home], ['none']); assert.deepEqual([...before], [undefined])
  const up = new Set<unknown>(), first = new Set<unknown>()
  play(4, () => 1, b => (b.one.every((o: any) => !['backs', 'waits'].includes(o.does)) ? up : first).add(b.sign()))
  assert.deepEqual([...up], ['none']); assert.deepEqual([...first], [undefined])
})
