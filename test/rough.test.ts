import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { CircuitHost, CircuitPlayback, snapshotTicks, validCircuitFrame } from '../src/network-circuit-sim'
import { stuntDivide } from '../src/open-track'
import { extraRoom, vergeEdge } from '../src/open-verges'
import { Race } from '../src/race'
import { RoughBody } from '../src/rough-body'
import { heathLove, heathPace } from '../src/rough-drive'
import { roughGround } from '../src/rough-ground'
import { groundKinds, roughPlan, roundKinds, toyWorth, trailAt, type ToyKind } from '../src/rough-plan'
import { backAfter, RoughRun, type RoughHand, type RoughSeat } from '../src/rough-run'
import { HeathStand, spits } from '../src/rough-stand'
import { landAt } from '../src/terrain-height'
import { racingTracks } from '../src/tracks'
import type { Drive, Racer, VehicleModel } from '../src/types'

const gas: Drive = { steer: 0, throttle: 1, brake: 0, clutch: 0, boost: false, handbrake: false, shiftUp: false, shiftDown: false, reset: false }
const cx30 = cars.find(c => c.id === 'cx30')!, massey = cars.find(c => c.id === 'massey')!
const brekka = racingTracks.find(t => t.id === 'brekka')!, saebol = racingTracks.find(t => t.id === 'saebol')!
const wrap = (d: number, lap: number) => d - Math.round(d / lap) * lap

for (const track of racingTracks) test(track.name + ': something to play with beside the road, and nothing in its way', () => {
  const plan = roughPlan(track, false), { toys, trails } = plan
  assert.equal(roughPlan(track, false), plan)
  toys.forEach((t, i) => assert.equal(t.id, i))
  assert.ok(trails.length >= 8, trails.length + ' trails')
  assert.ok(trails.some(t => t.start < 200), 'a way out right after the start')
  assert.equal(toys.filter(t => t.kind === 'elfstone').length, 1)
  for (const t of toys) if (t.kind !== 'post') {
    const side = t.x < 0 ? -1 : 1, edge = vergeEdge(track, t.s, side), road = edge - extraRoom(track, t.s, side)
    assert.ok(Math.abs(t.x) <= edge + .5, t.kind + ' ' + t.id + ' lies beyond the heath')
    if (!['shoe', 'gate', 'ditch', 'hummocks', 'whoop', 'ramp', 'hollow', 'flowers', 'mud', 'puddle'].includes(t.kind))
      assert.ok(Math.abs(t.x) > road - .6, t.kind + ' ' + t.id + ' lies on the road')
    const wide = stuntDivide(track, t.s)
    if (wide) assert.ok(Math.abs(t.x) - t.width / 2 > wide - .5, t.kind + ' ' + t.id + ' stands in a ramp or a loop')
  }
  trails.forEach((trail, i) => {
    assert.equal(toys.filter(t => t.trail === i && t.kind === 'gate').length, 1)
    assert.ok(toys.filter(t => t.trail === i && t.kind === 'shoe').length >= 5, 'a string of shoes')
    // A car at full speed can follow the way, and it begins and ends at the road.
    for (let k = 1; k < trail.line.length; k++) {
      const [s0, x0] = trail.line[k - 1], [s1, x1] = trail.line[k]
      assert.ok(Math.abs(x1 - x0) <= .28 * (s1 - s0))
    }
    for (const s of [trail.start, trail.end]) assert.ok(Math.abs(trailAt(trail.line, s).x) < vergeEdge(track, s, trail.side) - extraRoom(track, s, trail.side) + 3.5)
  })
  // Nobody drives longer than a few seconds beside the road without meeting something.
  for (const side of [-1, 1] as const) {
    const at = toys.filter(t => t.x * side > 0).map(t => t.s).sort((a, b) => a - b)
    let bare = 0
    for (let s = 60; s < track.length - 60; s += 6) {
      const near = at.some(q => Math.abs(q - s) < 45)
      bare = near || extraRoom(track, s, side) < 6 ? 0 : bare + 6
      assert.ok(bare < 90, 'bare ground at ' + s)
    }
  }
})

test('snow changes what lies there, never where', () => {
  for (const track of racingTracks) {
    const summer = roughPlan(track, false), winter = roughPlan(track, true)
    assert.equal(winter.toys.length, summer.toys.length)
    assert.equal(winter.trails, summer.trails)
    summer.toys.forEach((t, i) => {
      const w = winter.toys[i]
      assert.ok(w.id === t.id && w.s === t.s && w.x === t.x && w.trail === t.trail)
      if (groundKinds.has(t.kind)) assert.equal(w, t)
    })
    assert.ok(winter.toys.some(t => t.kind === 'drift') && winter.toys.some(t => t.kind === 'snowball'))
  }
})

test('what is felt is ground that is drawn: ramps rise, ditches fall, and the road stays as it was', () => {
  const land = landAt(brekka), ground = roughGround(brekka)!, { toys } = roughPlan(brekka, false)
  const at = (s: number, x: number) => { const f = brekka.at(s); return [f.position.x + f.right.x * x, f.position.z + f.right.z * x] as const }
  const ramp = toys.find(t => t.kind === 'ramp')!, ditch = toys.find(t => t.kind === 'ditch')!
  const c = Math.cos(ramp.yaw), n = Math.sin(ramp.yaw)
  assert.ok(ground.lift(...at(ramp.s + c * (ramp.length / 2 - .5), ramp.x + n * (ramp.length / 2 - .5))) > .8 * ramp.size)
  assert.ok(ground.lift(...at(ditch.s, ditch.x)) < -.7)
  for (let s = 0; s < brekka.length; s += 7) for (const x of [-4, 0, 4]) assert.equal(ground.lift(...at(s, x)), 0)
  assert.ok(Number.isFinite(land.height(...at(ramp.s, ramp.x))))
})

test('a ramp throws a car the same way at 60, 120 and 240 ticks a second', () => {
  // The first course with a ramp that stands along the road.
  const [track, ramp] = racingTracks.flatMap(t => roughPlan(t, false).toys.filter(q => q.kind === 'ramp' && Math.abs(q.yaw) < .1).map(q => [t, q] as const))[0]
  const flight = (rate: number, car = cx30) => {
    const race = new Race(track, car, makeTune(car), false, 'club'), p = race.player, body = new RoughBody()
    Object.assign(p, { lateral: ramp.x, speed: 50, sideSpeed: 0, open: true })
    let aloft = 0, high = 0, slam = 0
    for (p.distance = ramp.s - 40; p.distance < ramp.s + 110; p.distance += 50 / rate) {
      body.step(1 / rate, track, track.at(p.distance), p, 1)
      aloft = Math.max(aloft, body.aloft); high = Math.max(high, p.air); slam = Math.max(slam, body.slam)
    }
    assert.equal(p.air, 0)
    return { aloft, high, slam }
  }
  const [a, b, c] = [60, 120, 240].map(r => flight(r))
  assert.ok(b.aloft > .6 && b.aloft < 2, String(b.aloft))
  assert.ok(b.high > .8 && b.high < 5, String(b.high))
  for (const q of [a, c]) assert.ok(Math.abs(q.aloft - b.aloft) < .12 && Math.abs(q.high - b.high) < .45, JSON.stringify([a, b, c]))
})

function player(distance: number, lateral: number, car = cx30): RoughSeat & { distance: number, lateral: number, air: number, climb?: number } {
  return { car, distance, lateral, speed: 45, sideSpeed: 0, heath: 1, air: 0, halfWidth: 1, halfLength: 2.2, limit: 8, finished: null }
}
function hand() {
  const got = { up: 0, seconds: 0, gifts: 0, bottle: 0 }
  const h: RoughHand = { helped: false, soap: 0, leap: 0, throw: v => { got.up = Math.max(got.up, v) }, rocket: (s, up) => { got.seconds = s; got.up = up }, gift: () => { got.gifts++ }, fill: v => { got.bottle += v } }
  return { h, got }
}

test('a string of shoes fills the leap, the last shoe pays the whole string, and the road pays it out', () => {
  const run = new RoughRun(saebol, 2), index = run.plan.trails.findIndex(t => t.start < 200), trail = run.plan.trails[index]
  const p = player(trail.start, 0), { h, got } = hand()
  let time = 0
  for (; p.distance < trail.end; p.distance += p.speed / 120) {
    p.lateral = trailAt(trail.line, p.distance).x
    // As high as the shoe that hangs here.
    p.air = run.plan.toys.filter(t => t.kind === 'shoe' && t.trail === index && Math.abs(t.s - p.distance) < 6).reduce((n, t) => Math.max(n, t.size - .95), 0)
    p.sideSpeed = Math.tan(trailAt(trail.line, p.distance).yaw) * p.speed
    run.move(1 / 120, time += 1 / 120, 0, p, h)
  }
  const me = run.seats[0]
  assert.ok(me.string > 0, 'the whole string')
  assert.ok(got.bottle > .1 && got.bottle < 1, 'the nitro fills ' + got.bottle)
  p.air = 0; p.lateral = trail.side * 7.9
  run.move(1 / 120, time, 0, p, h)
  assert.ok(me.home === time && me.homeSize > .6 && got.seconds > 1.4 && got.seconds <= 2.2 && got.up > 2.8 && got.up < 6, JSON.stringify([me, got]))
  assert.equal(me.leap, 0)
  // Whoever comes home with empty hands gets a little push.
  const q = player(trail.start + 30, trail.side * 12), second = hand()
  const empty = new RoughRun(saebol, 1)
  empty.seats[0].out = true
  q.lateral = trail.side * 7.9
  empty.move(1 / 120, 1, 0, q, second.h)
  assert.ok(second.got.seconds >= .4 && second.got.seconds < .5)
})

test('things fall once, come back for the next lap, and a broken fence stays broken', () => {
  const run = new RoughRun(saebol, 2), toys = run.plan.toys
  for (const kind of ['bale', 'fence'] as const) {
    const t = toys.find(q => q.kind === kind)!, p = player(t.s, t.x), { h } = hand()
    run.move(1 / 120, 10, 0, p, h)
    assert.equal(run.standing(t.id, 10), false)
    const n = run.serial
    run.move(1 / 120, 10.1, 1, player(t.s, t.x), undefined)
    assert.equal(run.hits.filter(q => q.toy === t.id).length, 1)
    assert.ok(run.serial >= n)
    assert.equal(run.standing(t.id, 10 + backAfter + 1), kind === 'bale')
  }
  assert.equal(run.seats[1].leap, 0, 'a rival only knocks things over')
})

test('nobody ever touches the stone of the elves, and it gives a present', () => {
  for (const car of [cx30, massey]) for (const track of racingTracks) {
    const run = new RoughRun(track, 1), stone = run.plan.toys.find(t => t.kind === 'elfstone')!, { h, got } = hand()
    const p = player(stone.s - 60, stone.x, car)
    let nearest = Infinity
    for (; p.distance < stone.s + 20; p.distance += p.speed / 120) {
      run.move(1 / 120, p.distance / 45, 0, p, h)
      p.lateral += p.sideSpeed / 120
      if (Math.abs(p.distance - stone.s) < stone.length / 2) nearest = Math.min(nearest, Math.abs(p.lateral - stone.x) - stone.width / 2)
    }
    assert.ok(nearest > p.halfWidth, track.id + ' ' + nearest)
    assert.equal(got.gifts, 1)
  }
})

test('nobody ever touches a mast or a parked plane, and no string leads into one', () => {
  let planes = 0, masts = 0
  for (const track of racingTracks) {
    const { toys, trails } = roughPlan(track, false)
    for (const t of toys) if (t.kind === 'plane' || t.kind === 'post') {
      const side = t.x < 0 ? -1 : 1
      if (extraRoom(track, t.s, side) < 4 || Math.abs(t.x) > vergeEdge(track, t.s, side) + 1) continue
      if (t.kind === 'plane') planes++; else masts++
      for (const trail of trails) if (trail.side === side && t.s > trail.start && t.s < trail.end)
        assert.ok(Math.abs(trailAt(trail.line, t.s).x - t.x) > t.width / 2 + 1.3, track.id + ' ' + t.kind + ' ' + Math.round(t.s))
      for (const q of toys) if (q.kind !== t.kind && Math.abs(q.s - t.s) < q.length / 2 && !groundKinds.has(q.kind)) assert.ok(Math.abs(q.x - t.x) > t.width / 2, q.kind + ' under a ' + t.kind)
      for (const car of [cx30, massey]) for (const dx of [-3, -.4, .4, 3]) {
        const run = new RoughRun(track, 1), p = player(t.s - 60, t.x + dx, car), { h } = hand()
        let nearest = Infinity
        for (; p.distance < t.s + 20; p.distance += p.speed / 120) {
          run.move(1 / 120, p.distance / 45, 0, p, h)
          p.lateral += p.sideSpeed / 120
          if (Math.abs(p.distance - t.s) < t.width / 2) nearest = Math.min(nearest, Math.abs(p.lateral - t.x) - t.width / 2)
          if (Math.abs(p.distance - t.s) < 1) assert.ok(Math.abs(p.lateral) + p.halfWidth < vergeEdge(track, t.s, side) + .6, 'and there is room beside it')
        }
        assert.ok(nearest > p.halfWidth, track.id + ' ' + t.kind + ' ' + nearest)
      }
    }
  }
  assert.ok(planes >= 2 && masts >= 5, planes + ' planes, ' + masts + ' masts')
})

test('every flight ends in one landing that everybody hears of, and the leap home bursts there', () => {
  const run = new RoughRun(saebol, 1), p = player(600, 0), { h } = hand(), me = run.seats[0]
  const fly = (from: number, seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 120) { p.air = 1; p.climb = 7 * (1 - 2 * t / seconds); run.move(1 / 120, from + t, 0, p, h) }
    p.air = p.climb = 0
    run.move(1 / 120, from + seconds, 0, p, h)
  }
  p.lateral = p.limit + 6; p.sideSpeed = 0
  fly(10, .9)
  assert.ok(Math.abs(me.landed - 10.9) < 1e-6 && Math.abs(me.aloft - .9) < .02 && me.slam > 6.5 && me.burst === 0)
  me.leap = .8
  p.lateral = p.limit; p.sideSpeed = -6
  fly(12, .6)
  assert.ok(Math.abs(me.landed - 12.6) < 1e-6 && Math.abs(me.burst - .8) < .1, 'the leap home')
  p.lateral = 0
  fly(14, .1)
  assert.ok(me.landed < 13, 'a bump is no landing')
})

test('the ball goes into the goal, wherever the car meets it', () => {
  let goals = 0, tries = 0
  for (const track of racingTracks) for (const dx of [-1.2, 0, 1.2]) {
    const run = new RoughRun(track, 1), b = run.balls[0]
    if (!b) continue
    tries++
    const p = player(b.s - 30, b.x + dx), { h } = hand()
    for (let time = 0; time < 7; time += 1 / 120) {
      if (time < 2) p.distance += p.speed / 120
      else p.distance = b.s - 300
      run.move(1 / 120, time, 0, p, h)
      run.roll(1 / 120, time, [p], 1)
      assert.ok(Number.isFinite(b.s + b.x + b.y))
      const side = run.plan.toys[b.toy].x < 0 ? -1 : 1
      assert.ok(side * b.x > 8 && side * b.x < vergeEdge(track, b.s, side) + .5, 'it stays in its meadow')
    }
    if (b.scored >= 0) goals++
  }
  assert.ok(goals > tries * .6, goals + ' goals of ' + tries)
})

test('two or three rivals leave the road on a lap, and none is lost out there', () => {
  let out = 0
  for (const track of [brekka, saebol]) {
    const race = new Race(track, cx30, makeTune(cx30), false, 'club', 0, true), was = new Map<object, unknown>()
    race.countdown = 0
    const field = (race as unknown as { opponents: { driver: Race['player'], outing?: { trail?: unknown } }[] }).opponents
    for (let i = 0; i < 120 * 75; i++) {
      race.step(1 / 120, gas)
      for (const o of field) {
        const now = o.outing?.trail
        if (now && was.get(o) !== now) out++
        was.set(o, now)
        assert.ok(Number.isFinite(o.driver.lateral) && (now || Math.abs(o.driver.lateral) <= o.driver.limit + .02))
      }
    }
  }
  assert.ok(out >= 2 && out <= 14, out + ' outings in two laps and a bit')
  assert.ok(heathLove('massey') > heathLove('volvo') && heathLove('volvo') > heathLove('lancer'))
  assert.equal(heathPace('massey'), 1)
})

test('two computers see the same ball and the same fallen things', () => {
  const models = [cx30, massey, cars.find(c => c.id === 'toggi')!]
  const host = new CircuitHost(saebol, models, [true, true, false], 7), guest = new CircuitPlayback(saebol, models, 1)
  let taken = 0, out = 0
  for (let i = 0; i < 120 * 30; i++) {
    const steer = i % 700 < 420 ? 1 : i % 700 < 520 ? -1 : 0
    host.advance(1 / 120, [{ ...gas, steer: -steer }, { ...gas, steer }, { ...gas, steer: -steer }], [true, true, true])
    // Every third packet is lost.
    if (host.tick % snapshotTicks === 0 && host.tick % 3) {
      const packet = JSON.parse(JSON.stringify(host.snapshot()))
      assert.ok(guest.accept(packet)); taken++
      if (packet.seats.some((s: { wild?: unknown }) => s.wild)) out++
    }
    guest.sample(1 / 120)
  }
  assert.ok(taken > 200 && out > 60, taken + ' ' + out)
  assert.ok(host.rough!.serial > 20)
  const late = host.rough!.touched.filter((at, i) => at < guest.time - .3 && Math.abs(at - guest.rough!.touched[i]) > .01).length
  assert.equal(late, 0)
  host.rough!.balls.forEach((b, i) => assert.ok(Math.hypot(b.s - guest.rough!.balls[i].s, b.x - guest.rough!.balls[i].x) < 6))
  // The guest's own seat comes first on his computer.
  assert.ok(Math.abs(guest.rough!.seats[0].leap - host.rough!.seats[1].leap) < .2)
  const bad = JSON.parse(JSON.stringify(host.snapshot()))
  bad.rough.hits = [[1, 9, 0, 0, 0, 0, 0]]
  assert.equal(validCircuitFrame(bad, 3, host.items.gates), false)
})

test('every kind of thing is worth something, except the stone nobody touches', () => {
  for (const [kind, worth] of Object.entries(toyWorth)) assert.ok(roundKinds.has(kind as ToyKind) ? worth === 0 : worth > 0 && worth <= .4, kind)
  assert.equal(wrap(3000, 3100), -100)
})

test('a trampoline turns a car over once in the air and sets it down on its wheels', () => {
  const s = 3 * 40, frame = saebol.at(s), ground = frame.position.y
  for (const calm of [false, true]) for (const lap of [0, 40, 80]) {
    const root = new T.Object3D(), stand = new HeathStand(), up = new T.Vector3(), nose = new T.Vector3()
    let turned = 0, last = 0
    for (let t = 0; t < 2 * 13.4 / 14; t += 1 / 60) {
      const climb = 13.4 - 14 * t, air = Math.max(.05, 13.4 * t - 7 * t * t)
      root.position.set(0, 0, 0); root.quaternion.identity()
      stand.pose(1 / 60, { root } as VehicleModel, saebol, frame, { car: cx30, distance: s + lap, lateral: 0, speed: 45, yaw: 0, stand: ground + air, air, climb } as unknown as Racer, undefined, calm)
      up.set(0, 1, 0).applyQuaternion(root.quaternion); nose.set(0, 0, -1).applyQuaternion(root.quaternion)
      last = Math.max(Math.acos(Math.min(1, up.y)), Math.acos(Math.min(1, -nose.z)))
      turned = Math.max(turned, last)
      // Its middle flies on the same arc, whatever the car does round it.
      assert.ok(Math.abs(root.position.y - ground - air) < 1.6)
    }
    assert.ok(calm ? turned < .6 : turned > 3, 'turned ' + turned)
    assert.ok(last < .5, 'lands at ' + last)
  }
})

test('the exhaust spits quicker the more he has earned', () => {
  const share = (leap: number) => { let n = 0; for (let i = 0; i < 6000; i++) n += +spits(leap, i / 600); return n / 6000 }
  assert.equal(share(0), 0)
  assert.ok(share(.3) > .05 && share(.3) < share(.6) && share(.6) < share(1) && share(1) > .7 && share(1) < .9)
})
