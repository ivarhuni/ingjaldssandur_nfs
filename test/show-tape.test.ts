import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { localGridSize, Race } from '../src/race'
import { RaceTape, spot, type Twin } from '../src/show/tape'
import { trailAt } from '../src/rough-plan'
import { SplitRace } from '../src/split-race'
import { racingTracks } from '../src/tracks'
import type { Drive, Track } from '../src/types'

const cx30 = cars.find(c => c.id === 'cx30')!, massey = cars.find(c => c.id === 'massey')!
function build(track: Track, split: boolean, assisted: boolean): Twin {
  const first = new Race(track, cx30, makeTune(cx30), false, 'club', 0, assisted, undefined, undefined, false, localGridSize)
  first.items.setSeed(4711)
  first.seedGrid(4711)
  if (!split) return { first, step: a => first.step(1 / 120, a) }
  const pair = new SplitRace(first, makeTune(massey))
  return { first, second: pair.second, step: (a, b) => pair.step(1 / 120, a, b!) }
}
// A wild driver: everything on the pad gets used.
// Out into the heath along every string of horseshoes.
function hands(race: Race, t: number, seed: number, wild = false): Drive {
  const p = race.player, s = p.distance % race.track.length, trail = wild && race.rough?.plan.trails.find(l => s > l.start && s < l.end)
  if (trail) {
    const to = trailAt(trail.line, s + p.speed * .5).x - p.lateral
    return { throttle: 1, brake: 0, steer: Math.max(-1, Math.min(1, to * .5 - .12 * p.sideSpeed)), clutch: 0, boost: false, handbrake: false, item: false, shiftUp: false, shiftDown: false, reset: false }
  }
  const c = race.track.at(p.distance + p.speed * .14).curvature * p.speed * p.speed, wave = Math.sin(t * .7 + seed)
  return { throttle: wave > -.9 ? 1 : .4, brake: wave < -.97 ? .6 : 0, steer: Math.max(-1, Math.min(1, (c * .46 + 9 * (wave * 3 - p.lateral) - 3.2 * p.sideSpeed) / 22)), clutch: 0,
    boost: Math.sin(t * .31 + seed) > .6, handbrake: Math.sin(t * .9 + seed) > .93, item: Math.floor(t * 120) % 240 === 0, ...(Math.floor(t * 120) % 700 === 0 && { itemNext: true }), shiftUp: false, shiftDown: false, reset: Math.floor(t * 120) === 9000 }
}

test('a race driven again from its tape is the same race to the last digit', () => {
  for (const [track, split, assisted, wild] of [[racingTracks[0], false, true, false], [racingTracks[0], false, true, true], [racingTracks.find(t => t.id === 'airport')!, false, false, false], [racingTracks.find(t => t.id === 'hraun')!, true, true, true]] as const) {
    const live = build(track, split, assisted), tape = new RaceTape(live.first, () => build(track, split, assisted))
    for (let k = 0; k < 120 * 75; k++) {
      const a = hands(live.first, k / 120, 1, wild), b = live.second && hands(live.second, k / 120, 4)
      live.step(a, b)
      tape.record(a, b)
    }
    const state = (r: Race) => JSON.stringify([r.time, r.racers.map(x => [x.distance, x.lateral, x.speed, x.yaw, x.finished, x.reaction, x.stand]), r.items.events.map(e => [e.id, e.kind, e.racer]), r.nitro])
    // Two copies side by side: neither may lean on the other.
    const one = tape.play(), two = tape.play()
    const t0 = performance.now()
    while (!one.done) {
      one.step()
      assert.ok(one.astray() < 1e-3, track.id + ' went astray at ' + one.tick + ' by ' + one.astray())
      if (one.tick % 3 === 0) { two.step(); two.step(); two.step() }
    }
    console.log(track.id, split ? 'two' : 'one', ((performance.now() - t0) / one.tick / 2 * 1000).toFixed(1) + ' us a tick', tape.moments.length + ' moments')
    while (!two.done) two.step()
    assert.equal(state(one.race), state(live.first), track.id)
    assert.equal(state(two.race), state(live.first), track.id)
    assert.ok(tape.moments.some(m => m.kind === 'hit') || wild, track.id + ' had no hit in 75 seconds')
    if (!wild) continue
    // What happened beside the road is on the film too.
    const leaps = tape.moments.filter(m => m.kind === 'leap'), at = spot()
    assert.ok(leaps.length > 2 && tape.moments.some(m => m.kind === 'toys'), leaps.length + ' leaps')
    for (const { tick, racer, power, from, to } of leaps) {
      assert.ok(tick >= from! && tick < to! && power > .5)
      assert.ok(Number.isFinite(tape.pose(tick, racer, at).stand), 'a leap has a height')
    }
  }
})

test('the film between two pictures is smooth and stops at both ends', () => {
  const live = build(racingTracks[0], false, true), tape = new RaceTape(live.first, () => build(racingTracks[0], false, true)), at = spot()
  for (let k = 0; k < 120 * 8; k++) { const a = hands(live.first, k / 120, 1); live.step(a); tape.record(a) }
  let before = tape.pose(0, 0, at).distance
  for (let t = 0; t <= tape.ticks + 50; t++) {
    const now = tape.pose(t, 0, at).distance
    assert.ok(now >= before - 1e-3 && now - before < 1)
    before = now
  }
  assert.ok(Math.abs(before - live.first.player.distance) < 3)
})

test('a tape ends where it is cut, and what came after is gone from it', () => {
  const track = racingTracks[0], live = build(track, true, true), tape = new RaceTape(live.first, () => build(track, true, true))
  const states: string[] = [], state = (r: Race) => JSON.stringify(r.racers.map(x => [x.distance, x.lateral, x.speed]))
  for (let k = 0; k < 120 * 20; k++) {
    const a = hands(live.first, k / 120, 1), b = hands(live.second!, k / 120, 4)
    live.step(a, b)
    tape.record(a, b)
    if (k === 1499) states.push(state(live.first))
  }
  tape.moments.push({ tick: 1490, kind: 'hit', racer: 0, power: 1 }, { tick: 1600, kind: 'hit', racer: 0, power: 1 })
  tape.trim(1500)
  assert.equal(tape.ticks, 1500)
  assert.ok(tape.moments.some(m => m.tick === 1490) && tape.moments.every(m => m.tick <= 1500))
  const play = tape.play()
  while (!play.done) play.step()
  assert.equal(state(play.race), states[0])
  tape.trim(9000)
  assert.equal(tape.ticks, 1500)
})
