import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { FireLines, flameSpacing, lineEnd } from '../src/fire-line'
import { NitroBurn, nitroGap, nitroSteps, perfectMoment, perfectWindow, type NitroNews } from '../src/nitro-burn'
import { NitroSound } from '../src/nitro-sound'
import { beatOf, nitroStyles } from '../src/nitro-styles'
import { perfectPush, Race } from '../src/race'
import { Rearing } from '../src/rearing'
import { racingTracks } from '../src/tracks'
import { warmed } from '../src/hot-paint'

/** Burns for seconds and tells what was heard when. */
function run(hz:number, open:(t:number) => boolean, seconds:number, perfect = false) {
  const burn = new NitroBurn(), news:[NonNullable<NitroNews>, number][] = []
  for (let i = 1; i <= seconds * hz; i++) {
    const told = burn.update(1 / hz, open(i / hz), perfect && i < 3)
    if (told) news.push([told, i / hz])
  }
  return {burn, news}
}

test('a bottle lights, climbs twice and goes out, at the same moments on a slow machine and a fast one', () => {
  for (const hz of [30, 60, 144]) {
    const {news} = run(hz, t => t < 2.5, 4)
    assert.deepEqual(news.map(n => n[0]), ['lit', 'step', 'step', 'out'], String(hz))
    const at = [0, nitroSteps[1], nitroSteps[2], 2.5 + nitroGap]
    news.forEach(([, t], i) => assert.ok(Math.abs(t - at[i]) < 2.5 / hz + 1e-9, hz + ' Hz, ' + i + ': ' + t))
  }
})

test('a gear change does not put it out, and does not light it again', () => {
  const {news, burn} = run(60, t => !(t > .5 && t < .5 + .15) && !(t > 1.1 && t < 1.25), 3)
  assert.deepEqual(news.map(n => n[0]), ['lit', 'step', 'step'])
  assert.equal(burn.step, 3)
  assert.ok(burn.heat > .8)
})

test('a tap goes out with a cough and a whole bottle with a roar', () => {
  const tap = new NitroBurn(), whole = new NitroBurn()
  tap.update(1 / 60, true)
  for (let i = 0; i < 120; i++) whole.update(1 / 60, true)
  for (let i = 0; i < 16; i++) { tap.update(1 / 60, false); whole.update(1 / 60, false) }
  assert.ok(tap.out > .2 && tap.out < .45 && whole.out > .9, tap.out + ' ' + whole.out)
})

test('the right moment is the green light and the end of a slide', () => {
  assert.ok(perfectMoment(.1) && !perfectMoment(perfectWindow.start + .1) && !perfectMoment(-.2))
  assert.ok(perfectMoment(20, .2) && !perfectMoment(20, 1.5) && perfectMoment(20, 1.5, 1.2))
})

test('every machine has its own fire, and no two burn alike', () => {
  const seen = new Set(cars.map(c => JSON.stringify(nitroStyles[c.id])))
  assert.equal(seen.size, cars.length)
  for (const c of cars) for (let i = 0; i < 200; i++) {
    const b = beatOf(nitroStyles[c.id], i / 60, i % 2, 3)
    assert.ok(b > .05 && b < 1.3, c.id + ' ' + b)
  }
})

test('the burning line has a flame every half metre and never runs out of room', () => {
  const lines = new FireLines(64, {value:0}), end = lineEnd()
  for (let i = 0; i < 400; i++) lines.to(end, 0, 0, -i * .8, i / 60, .2, .6, 1.2, 0xff7a1e, 1, 1, flameSpacing)
  lines.flush()
  assert.ok(lines.mesh.count <= 64)
  lines.reset()
})

test('the front wheels come up with the bang and always come down again, alike at 30 and 120 frames a second', () => {
  for (const id of ['motorbike', 'massey', 'cx30'] as const) {
    const top = [30, 120].map(hz => {
      const r = new Rearing(id)
      let most = 0
      for (let i = 0; i < 3 * hz; i++) most = Math.max(most, r.update(1 / hz, i < hz, false))
      assert.ok(r.up < .004, id + ' stands up still: ' + r.up)
      return most
    })
    assert.ok(Math.abs(top[0] - top[1]) < .12 * top[1] + .002, id + ' ' + top.join(' '))
    assert.ok(top[1] > (id === 'motorbike' ? .2 : id === 'massey' ? .09 : .02), id + ' ' + top[1])
  }
})

test('the bang pushes the song down and lets it swell back, and none of its notes glides for longer than a fifth of a second', () => {
  const ducks:number[] = [], glides:number[] = []
  let notes = 0
  const s = {glass:{} as PeriodicWave, reed:{} as PeriodicWave, duckMusic:(_t:number, d:number) => { ducks.push(d) }, note:(_o:AudioNode, _t:number, _v:unknown, from:number, length:number, _level:number, _pan = 0, _attack = 0, to = from) => { notes++; if (Math.abs(to / from - 1) > .05) glides.push(length) }, burst() {}}
  const sound = new NitroSound(s, {} as AudioNode, 'massey', () => .5), burn = new NitroBurn()
  for (let i = 0; i < 200; i++) sound.update(i / 60, burn.update(1 / 60, i < 130, i < 2), burn)
  assert.equal(ducks.length, 4)
  assert.ok(ducks[0] === Math.max(...ducks) && notes > 4)
  assert.ok(glides.every(length => length <= .2), glides.join())
})

test('a bottle opened with the green light pushes harder for a moment, and only then', () => {
  const car = cars.find(c => c.id === 'cx30')!, track = racingTracks.find(t => t.id === 'brekka')!
  const drive = {throttle:1, brake:0, steer:0, handbrake:false, clutch:0, shiftUp:false, shiftDown:false, reset:false}
  const start = (from:number) => {
    const race = new Race(track, car, makeTune(car), false, 'club')
    race.countdown = 0
    for (let i = 0; i < 120 * 5; i++) race.step(1 / 120, {...drive, boost:race.time >= from && race.time < from + 1.4})
    return race
  }
  const early = start(.15), late = start(2)
  assert.equal(early.perfects, 1)
  assert.equal(late.perfects, 0)
  assert.ok(perfectPush.more > 1.2 && early.perfect === 0)
})

test('one green light pays one perfect start, however often the key is pumped, and a slow car still gets its own', () => {
  const car = cars.find(c => c.id === 'corolla')!, track = racingTracks.find(t => t.id === 'airport')!
  const drive = {throttle:1, brake:0, steer:0, handbrake:false, clutch:0, shiftUp:false, shiftDown:false, reset:false}
  const start = (open:(time:number, speed:number) => boolean) => {
    const race = new Race(track, car, {...makeTune(car), kit:'street'}, false, 'club')
    let most = 0
    race.countdown = 0
    for (let i = 0; i < 120 * 3; i++) {
      const was = race.perfect
      race.step(1 / 120, {...drive, boost:open(race.time, race.player.speed)})
      if (race.perfect > was) most++
    }
    return {perfects:race.perfects, times:most}
  }
  assert.deepEqual(start(() => true), {perfects:1, times:1}, 'held')
  for (const [out, again] of [[.52, .85], [.52, .8], [.46, .74], [.6, .95]])
    assert.deepEqual(start(time => time < out || time > again), {perfects:1, times:1}, 'pumped at ' + again)
  assert.deepEqual(start(time => time > .4), {perfects:1, times:1}, 'pressed in the light, rolling a little later')
  assert.equal(start(time => time > 1.3).perfects, 0)
})

test('metal under a nitro grows hot within a second and needs a few seconds to be cold again', () => {
  let heat = 0, after = 0
  for (let i = 0; i < 60; i++) heat = warmed(heat, 1, 1 / 60)
  assert.ok(heat > .85 && heat < 1, String(heat))
  while (heat > 0 && after < 20) { const next = warmed(heat, 0, 1 / 60); assert.ok(next < heat); heat = next; after += 1 / 60 }
  assert.ok(after > 2.5 && after < 7, 'cold after ' + after)
  assert.equal(warmed(.5, .5, 0), .5)
})
