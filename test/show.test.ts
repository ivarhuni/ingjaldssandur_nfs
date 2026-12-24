import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars as garage, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { coursePieces } from '../src/set-piece-director'
import { AnyPress } from '../src/show/any-press'
import { Arrival, greatest, lookout } from '../src/show/arrival'
import { Cutter, through } from '../src/show/camera-moves'
import { Finale, placed } from '../src/show/finale'
import { blip, packRpm, packThrottle, waitingRpm } from '../src/show/pack-revs'
import { podiumSpot } from '../src/show/podium-spot'
import { ShowArt } from '../src/show/show-art'
import { nowWindow, startLamps } from '../src/show/start-line'
import { skyDirection } from '../src/sky'
import { terrainFor } from '../src/terrain-height'
import { racingTracks } from '../src/tracks'
import type { Track, VehicleModel } from '../src/types'


const cx30 = garage.find(c => c.id === 'cx30')!
const race = (track: Track) => new Race(track, cx30, makeTune(cx30), false, 'rookie')
const sun = (track: Track) => skyDirection(track, 'day')
const land = (track: Track) => { const l = terrainFor(track); return (x: number, z: number) => l.height(x, z) }
const finite = (v: T.Vector3) => Number.isFinite(v.x + v.y + v.z)
// As much of a car as a show touches.
const car = () => ({ root: new T.Group(), axles: { front: -1.3, rear: 1.3, radius: .33 },
  lamps: { frame: new T.Group(), halfWidth: .9, exhaust: [.5, .3, 2.1], emission: new T.Vector4(1, 1, 1, 1) } }) as unknown as VehicleModel

test('the field answers the countdown together and never leaves the dial', () => {
  for (let c = 0; c < 12; c++) {
    for (let t = 3; t > 0; t -= .01) {
      const p = packThrottle(t, c)
      assert.ok(p >= 0 && p <= 1)
      assert.equal(packRpm(t, 0, c), packRpm(t, 9, c), 'the same moment of the countdown always sounds the same')
    }
    assert.ok(packThrottle(.12, c) > .75, 'car ' + c + ' is up when the lamps turn')
    for (let s = 0; s < 20; s += .05) assert.ok(waitingRpm(s, c) > 800 && waitingRpm(s, c) < 7300)
  }
  assert.equal(blip(-1), 0)
})

test('a cut waits for the next beat, but never long', () => {
  let next: number | undefined = .3
  const cutter = new Cutter(() => next)
  assert.equal(cutter.due(1, 2), false)
  next = .2
  assert.equal(cutter.due(2.01, 2), false, 'a beat is near')
  next = .5
  assert.equal(cutter.due(2.2, 2), true, 'and there it was')
  next = .4
  assert.equal(new Cutter(() => next).due(2 + Cutter.patience, 2), true)
  assert.equal(new Cutter().due(2, 2), true, 'no song, no waiting')
})

test('a flight path goes through its points', () => {
  const path = [0, 1, 2, 3].map(i => new T.Vector3(i, i * i, -i)), out = new T.Vector3()
  path.forEach((p, i) => assert.ok(through(path, i / 3, out).distanceTo(p) < 1e-9))
})

test('every course has a lookout over it and a podium on open road', () => {
  for (const track of racingTracks) {
    const height = land(track), view = lookout(track, height, sun(track)), spot = podiumSpot(track, height, sun(track))
    assert.ok(view.clear > .55, track.id + ' is hidden from the air: ' + view.clear.toFixed(2))
    assert.ok(greatest(track), track.id)
    assert.ok(spot.score > 0, track.id + ' fell back to the first straight')
    for (const p of coursePieces(track)) assert.ok(spot.station < p.start - 20 || spot.station > p.start + p.span + 20, track.id + ': the podium stands in ' + p.id)
    assert.ok(Math.abs(spot.facing.length() - 1) < 1e-6)
  }
})

test('the arrival keeps its length, stays above the ground and gives the lens back', () => {
  for (const track of racingTracks.slice(0, 2)) for (const own of [[0], [0, 1]]) for (const short of [false, true]) {
    const r = race(track), height = land(track), art = new ShowArt(track, 'day', false), cars = r.racers.map(car)
    r.racers.forEach((racer, i) => { const f = track.at(racer.distance); cars[i].root.position.copy(f.position) })
    const show = new Arrival({ track, racers: r.racers, own, height, sun: sun(track), course: art.course, short })
    assert.ok(short ? show.length < 6 : show.length > 10 && show.length < 17, track.id + ' ' + show.length)
    const cam = new T.PerspectiveCamera(60, 1.6), seat = track.at(r.player.distance - 6).position.clone().add(new T.Vector3(0, 2.4, 0)), seen = new Set<string>()
    let k = 0
    for (; !show.done && k < 2000; k++) {
      cam.position.copy(seat)
      cam.lookAt(cars[0].root.position)
      show.pose(cars, 1 / 60)
      show.aim(cam, 1 / 60)
      seen.add(show.scene)
      assert.ok(finite(cam.position) && finite(show.focus) && Number.isFinite(cam.fov) && Number.isFinite(show.station))
      if (show.scene === 'valley' || show.scene === 'flight') assert.ok(cam.position.y > height(cam.position.x, cam.position.z) + 1, track.id + ' ' + show.scene)
    }
    assert.ok(Math.abs(k / 60 - show.length) < .2)
    assert.equal(seen.size, show.shots.length)
    assert.ok(cam.position.distanceTo(seat) < .3, 'the last picture is the first of the race')
    assert.equal(art.course.strength, 0)
    art.reset()
  }
})

test('any button ends the arrival at once', () => {
  const track = racingTracks[0], r = race(track), art = new ShowArt(track, 'day', false)
  const show = new Arrival({ track, racers: r.racers, own: [0], height: land(track), sun: sun(track), course: art.course })
  show.aim(new T.PerspectiveCamera(), .5)
  show.skip()
  assert.ok(show.done)
  assert.equal(art.course.strength, 0)
})

test('the finish show never touches the race that was driven', () => {
  for (const track of [racingTracks[0], racingTracks.find(t => t.id === 'airport')!]) for (const own of [[0], [0, 1]]) {
    const r = race(track), end = track.length * track.laps
    r.racers.forEach((racer, i) => { racer.distance = end + 1 - i * 9; racer.speed = 50 })
    r.racers[0].finished = 100
    const facts = () => JSON.stringify([r.racers.map(x => [x.distance, x.lateral, x.speed, x.finished, x.yaw, x.steer, x.brake, x.boost]), r.time, r.countdown])
    const before = facts(), art = new ShowArt(track, 'day', false), cars = r.racers.map(car), height = land(track)
    const show = new Finale({ race: r, own, height, sun: sun(track), art }), cam = new T.PerspectiveCamera(60, 1.6), cues = new Set<string>(), scenes: string[] = []
    for (let k = 0; k < 60 * 14; k++) {
      show.step(1 / 60)
      show.state.racers.forEach((racer, i) => { cars[i].root.position.copy(track.at(racer.distance).position) })
      show.pose(cars)
      show.aim(cam, 1 / 60)
      art.update(1 / 60, cam, show.state, cars, 720, true)
      show.cues.forEach(c => cues.add(c))
      if (scenes.at(-1) !== show.scene) scenes.push(show.scene)
      assert.ok(finite(cam.position) && Number.isFinite(cam.fov), show.scene)
    }
    assert.deepEqual(scenes, ['line', 'wheel', 'spin', 'podium'])
    // No horns over the finish: the owner found them noisy (23 December 2026).
    for (const cue of ['line', 'shell', 'open', 'spin', 'podium', 'paper']) assert.ok(cues.has(cue), cue)
    assert.equal(facts(), before)
    show.release()
    for (const c of cars) assert.equal(c.lamps.emission.y, 1, 'the headlights are as bright as before')
    art.reset()
    assert.ok(art.root.children.every(c => c === art.start.root || !c.visible || c.children.every(x => !x.visible)), 'a sleeping show draws nothing but the lamps at the line')
  }
})

test('the podium takes the first three in the order they came', () => {
  const r = race(racingTracks[0]), end = r.track.length * r.track.laps
  r.racers.forEach((racer, i) => { racer.distance = end - i * 10 })
  r.racers[3].finished = 90
  r.racers[0].finished = 91
  const order = placed(r.racers)
  assert.deepEqual(order.slice(0, 3), [3, 0, 1])
  assert.equal(new Set(order).size, r.racers.length)
})

test('a fresh press counts once, a held button never', () => {
  const pad = { key: 'pad', buttons: [0, 1] }, host = new EventTarget() as unknown as Window
  Object.assign(globalThis, { KeyboardEvent: globalThis.KeyboardEvent ?? class extends Event {} })
  const press = new AnyPress({ devices: [pad] } as never, host)
  assert.equal(press.poll(), false, 'the trigger was down already')
  pad.buttons[0] = 1
  assert.equal(press.poll(), true)
  assert.equal(press.poll(), false)
  pad.buttons[1] = 0
  press.poll()
  pad.buttons[1] = 1
  assert.equal(press.poll(), true)
  host.dispatchEvent(new Event('pointerdown'))
  assert.equal(press.poll(), true)
  press.dispose()
  host.dispatchEvent(new Event('pointerdown'))
  assert.equal(press.poll(), false)
})

test('the lamps count one, two, three in red, say now in amber and go green together', () => {
  assert.deepEqual(startLamps(3, 0), { lit: 0, colour: 1, idle: true })
  assert.deepEqual([2.9, 1.9, .9].map(c => startLamps(c, 0)), [1, 2, 3].map(lit => ({ lit, colour: 0, idle: false })))
  assert.deepEqual(startLamps(nowWindow, 0), { lit: 3, colour: 1, idle: false })
  assert.deepEqual(startLamps(0, 0), { lit: 3, colour: 2, idle: false })
  assert.equal(startLamps(0, 60).lit, 0, 'dark again when the field comes round')
})

test('the start throws its dust and sparks once, and a kept valley can start again', () => {
  const track = racingTracks[0], r = race(track), art = new ShowArt(track, 'day', false), cars = r.racers.map(car), cam = new T.PerspectiveCamera(60, 1.6)
  const go = { throttle: 1, brake: 0, steer: 0, clutch: 0, boost: false, handbrake: false, item: false, shiftUp: false, shiftDown: false, reset: false }
  for (let round = 0; round < 2; round++) {
    const again = round ? race(track) : r
    let dusty = 0
    for (let k = 0; k < 60 * 6; k++) {
      again.step(1 / 120, go); again.step(1 / 120, go)
      art.update(1 / 60, cam, again, cars, 720, true)
      if (again.countdown > 0) assert.ok(!art.dust.mesh.visible, 'nobody has moved yet')
      dusty += Number(art.dust.mesh.visible)
    }
    assert.ok(dusty > 60 && dusty < 60 * 4.5, 'dust for ' + dusty / 60 + ' s')
    art.reset()
    assert.ok(!art.dust.mesh.visible && !art.start.root.children.at(-1)!.visible)
  }
})
