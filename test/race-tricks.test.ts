import assert from 'node:assert/strict'
import test from 'node:test'
import { Object3D, Vector3 } from 'three'
import { mostExtra, readTrick, rivalTrick, trickBeat, trickPlaces, trickSide, trickStyles, trickThrow, trickWindow, TrickRun, validTrick, wireTrick, type TrickMark } from '../src/race-tricks'
import { applyTrick, trickPose } from '../src/trick-pose'
import { Race } from '../src/race'
import { cars, makeTune } from '../src/cars'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import { posePieceAt } from '../src/set-piece-director'
import { makePiecePose } from '../src/set-piece'
import type { Drive } from '../src/types'

const tracks = racingTracks.filter(t => trickPlaces(t).length)
const idle: Drive = { steer: 0, throttle: 1, brake: 0, clutch: 0, boost: false, handbrake: false, shiftUp: false, shiftDown: false, reset: false }
const car = cars.find(c => c.id === 'cx30')!

test('three places stand on the first three tracks of the story, each of its own kind', () => {
  assert.deepEqual(tracks.map(t => t.id).sort(), ['astun', 'brekka', 'saebol-1'])
  assert.deepEqual(tracks.flatMap(t => trickPlaces(t).map(p => p.style)).sort(), [...trickStyles].sort())
  for (const t of tracks) for (const p of trickPlaces(t)) {
    assert.ok(p.call > 100 && p.out < t.length, p.id)
    assert.ok(p.bars[0] > p.spec.start - 10 && p.bars[2] === p.sweet - trickBeat, p.id + ' bars')
    assert.ok(p.out > p.sweet + 40, p.id + ' leaves room for the move')
  }
})

// Presses at a chosen moment, in seconds after the flash, at an even speed.
function ride(level: 'rookie' | 'club' | 'pro', assisted: boolean, late: number | undefined, steer = 0) {
  const track = tracks[0], place = trickPlaces(track)[0], run = new TrickRun(track, level, assisted)
  const p = { distance: place.call - 5, speed: 40, finished: null as number | null, trick: null as TrickMark | null }
  let marked: TrickMark | null = null, swallowed = 0
  for (let t = 0; t < 12; t += 1 / 120) {
    const now = (p.distance - place.sweet) / p.speed, handbrake = late !== undefined && now >= late && now < late + .1
    const got = run.step(1 / 120, p, { ...idle, steer, handbrake })
    if (handbrake && !got.handbrake) swallowed++
    marked ??= p.trick
    p.distance += p.speed / 120
    if (run.thrown < 1) return { run, marked, grade: run.power, swallowed, p }
    if (p.distance > place.out + 50) break
  }
  return { run, marked, grade: 0, swallowed, p }
}

test('the press decides, from perfect at the flash to nothing far from it', () => {
  assert.equal(ride('rookie', false, .01).grade, 3)
  assert.equal(ride('rookie', false, -.2).grade, 2)
  assert.equal(ride('rookie', false, .4).grade, 1)
  assert.equal(ride('rookie', false, undefined).grade, 0)
  assert.equal(ride('rookie', false, -1.2).grade, 0, 'far too early counts for nothing')
})

test('whoever only holds the pedal still turns over and is still thrown', () => {
  const { grade, marked, run } = ride('rookie', true, undefined)
  assert.equal(grade, 1)
  assert.ok(marked && run.helped)
})

test('a perfect one without help wants the arrow held as well, and with help it does not', () => {
  const side = trickSide(trickPlaces(tracks[0])[0], 0)
  assert.equal(ride('club', false, 0, 0).grade, 2)
  assert.equal(ride('club', false, 0, side).grade, 3)
  assert.equal(ride('club', true, 0, 0).grade, 3)
})

test('the better the driver, the narrower the moment; help widens it', () => {
  for (let i = 0; i < 3; i++) {
    assert.ok(trickWindow('rookie', false)[i] > trickWindow('club', false)[i] && trickWindow('club', false)[i] > trickWindow('pro', false)[i])
    assert.ok(trickWindow('rookie', true)[i] > trickWindow('rookie', false)[i])
  }
  assert.ok(trickThrow[3].seconds > trickThrow[2].seconds && trickThrow[2].speed > trickThrow[1].speed && trickThrow[0].seconds === 0)
})

test('on the way up the button belongs to the trick, not to the brake', () => {
  const { swallowed } = ride('rookie', true, 0)
  assert.ok(swallowed > 5)
})

test('every move ends on its wheels, whatever the grade, the side and the flair', () => {
  const out = { lift: 0, yaw: 0, roll: 0, pitch: 0 }
  for (const style of trickStyles) for (const grade of [0, 1, 2, 3] as const) for (const side of [-1, 1] as const) for (const flair of [0, 1, 2] as const) {
    const mark: TrickMark = { style, grade, side, flair, from: 100, to: 160 }
    for (const at of [100, 160, 90, 170]) assert.deepEqual(trickPose(mark, at, out), { lift: 0, yaw: 0, roll: 0, pitch: 0 })
    trickPose(mark, 159.98, out)
    const root = new Object3D()
    applyTrick(root, mark, 159.98, false)
    assert.ok(root.position.length() < .06 && new Vector3(0, 1, 0).applyQuaternion(root.quaternion).y > .995, style + grade)
    let high = 0
    for (let d = 100; d < 160; d += .5) high = Math.max(high, trickPose(mark, d, out).lift)
    assert.ok(high > .5 && high < 7.5)
  }
})

test('every further press in the air is a further turn that ends on its wheels, and the throw grows with it', () => {
  const track = tracks[0], place = trickPlaces(track)[0]
  function mash(every: number) {
    const run = new TrickRun(track, 'rookie', true), p = { distance: place.call - 5, speed: 40, finished: null as number | null, trick: null as TrickMark | null }
    const out = { lift: 0, yaw: 0, roll: 0, pitch: 0 }, turned: number[] = []
    let was = 0
    for (let i = 0; p.distance < place.out + 5; i++) {
      const now = (p.distance - place.sweet) / p.speed
      run.step(1 / 120, p, { ...idle, handbrake: every ? now >= 0 && i % every < 3 : now >= 0 && now < .1 })
      if (p.trick) {
        trickPose(p.trick, p.distance, out)
        const angle = Math.atan2(Math.sin(out.roll), Math.cos(out.roll)), step = Math.abs(Math.atan2(Math.sin(angle - was), Math.cos(angle - was)))
        turned.push(step)
        was = angle
      }
      if (run.thrown < 1) return { extra: run.extra, push: run.push, turned: Math.max(...turned) }
      p.distance += p.speed / 120
    }
    throw Error('never thrown')
  }
  const once = mash(0), often = mash(14)
  assert.equal(once.extra, 0)
  assert.ok(often.extra >= 3 && often.extra <= mostExtra, 'turns ' + often.extra)
  assert.ok(often.push > once.push + .5)
  assert.ok(often.turned < .75, 'no turn begins with a jerk: ' + often.turned)
})

test('a mark survives the wire, and a broken one is refused', () => {
  const mark: TrickMark = { style: 'whale', grade: 3, side: -1, flair: 2, from: 2210.25, to: 2274.5 }
  assert.deepEqual(readTrick(JSON.parse(JSON.stringify(wireTrick(mark)))), mark)
  assert.ok(validTrick(wireTrick(mark)) && validTrick(undefined))
  const more: TrickMark = { ...mark, extra: 2, last: 2240.5 }
  assert.deepEqual(readTrick(JSON.parse(JSON.stringify(wireTrick(more)))), more)
  for (const bad of [[9, 1, 1, 0, 1, 2, 0, 0], [0, 4, 1, 0, 1, 2, 0, 0], [0, 1, 0, 0, 1, 2, 0, 0], [0, 1, 1, 0, 2, 1, 0, 0], [0, 1, 1, 0, 1, 900, 0, 0], [0, 1, 1, 0, NaN, 3, 0, 0],
    [0, 1, 1, 0, 1, 2], [0, 1, 1, 0, 1, 2, 9, 1.5], [0, 1, 1, 0, 1, 2, 1, 7]])
    assert.ok(!validTrick(bad as never), JSON.stringify(bad))
})

test('rivals do it too, each his own way, with misses, and the same every time', () => {
  const seen = new Set<string>(), grades = [0, 0, 0, 0]
  for (let slot = 1; slot < 13; slot++) for (let lap = 0; lap < 3; lap++) {
    const a = rivalTrick(4242, slot, lap, 0, 'club')
    assert.deepEqual(a, rivalTrick(4242, slot, lap, 0, 'club'))
    seen.add(a.grade + ' ' + a.side + ' ' + a.flair)
    grades[a.grade]++
  }
  assert.ok(seen.size > 6 && grades.every(n => n > 0), grades.join())
})

test('the road of every place leaves and meets the lap without a step, and never doubles back', () => {
  const frame = makeTrackFrame(), road = makeTrackFrame(), out = makePiecePose(), last = new Vector3(), way = new Vector3()
  for (const track of tracks) for (const { spec, id } of trickPlaces(track)) for (const lane of [-8, 0, 8]) {
    for (const d of [spec.start + .02, spec.start + spec.span - .02]) {
      track.at(d, frame); track.at(d, road)
      posePieceAt(track, d, lane, 40, frame, out)
      assert.ok(frame.position.distanceTo(road.position) < .05, id + ' at ' + d)
      assert.ok(frame.right.dot(road.right) > .999, id)
    }
    let first = true
    for (let d = spec.start - 2; d < spec.start + spec.span + 2; d += .5) {
      track.at(d, frame)
      posePieceAt(track, d, lane, 40, frame, out)
      const at = frame.position.clone().addScaledVector(frame.right, lane)
      if (!first) {
        way.subVectors(at, last)
        assert.ok(way.length() < 2.2, id + ' jumps ' + way.length().toFixed(2) + ' m at ' + d)
        assert.ok(way.dot(frame.forward) > 0, id + ' runs backwards at ' + d)
      }
      assert.ok(Math.abs(frame.right.dot(frame.forward)) < 1e-6 && Math.abs(frame.forward.length() - 1) < 1e-6, id)
      first = false
      last.copy(at)
    }
  }
})

function lap(track: typeof tracks[number], press: boolean, assisted = true) {
  const race = new Race(track, car, makeTune(car), false, 'rookie', 0, assisted)
  const place = trickPlaces(track)[0], drive = { ...idle }
  let crossed = 0, best = 0
  for (let i = 0; i < 120 * 200 && race.player.distance < place.out + 310; i++) {
    const until = race.tricks!.until
    drive.handbrake = press && race.tricks!.grade === undefined && until < .03 && until > -.1
    race.step(1 / 120, drive)
    if (race.player.distance > place.out) best = Math.max(best, race.player.speed)
    // Where the longest throw has let go of him: half way through it a perfect one is only a quarter of a second ahead.
    if (!crossed && race.player.distance > place.out + 300) crossed = race.time
  }
  return { race, crossed, best }
}

// One grid tells little: where the next two drive depends on the items of the first minute. Counted are the
// grids with two or more in front, until nine of them have been driven, and the fewest that are still ahead.
// The throw reaches 170 metres forward (throwReach in race.ts): a grid counts when the second car
// in front is that near as it lets go, for behind two hits the next one may be 300 metres away.
test('a perfect one carries the car past two rivals, in the middle of nine grids', () => {
  for (const track of tracks) {
    const passed: number[] = []
    for (let grid = 0; grid < 60 && passed.length < 9; grid++) {
      const n = passes(track, grid)
      if (n !== undefined) passed.push(n)
    }
    assert.equal(passed.length, 9, track.id + ' has rivals to pass')
    assert.ok(passed.reduce((n, p) => n + p) / 9 >= 2, track.id + ': ' + passed.join(' ') + ' rivals passed on nine grids')
  }
})
function passes(track: typeof tracks[number], grid: number) {
  const race = new Race(track, car, makeTune(car), false, 'club', 0, false), place = trickPlaces(track)[0], drive = { ...idle }
  if (grid) race.seedGrid(grid)
  const ahead = () => race.racers.filter(r => r !== race.player && r.distance > race.player.distance).length
  const frame = makeTrackFrame()
  let was = -1, least = Infinity, near = false
  for (let i = 0; i < 120 * 200 && race.player.distance < place.out + 430; i++) {
    const run = race.tricks!, now = run.grade === undefined && run.until < .03 && run.until > -.1
    // He keeps to the road: whoever drives round the place through the heath is not thrown.
    const p = race.player, bend = track.at(p.distance + p.speed * .14, frame).curvature * p.speed ** 2
    drive.handbrake = now
    drive.steer = now ? run.side * .4 : Math.max(-1, Math.min(1, (bend * .46 - 9 * p.lateral - 3.2 * p.sideSpeed) / (22 * p.car.grip)))
    race.step(1 / 120, drive)
    // From the moment it lets go of him.
    if (was < 0 && run.power === 3) {
      was = ahead()
      near = race.racers.filter(r => r !== p && r.distance > p.distance && r.distance < p.distance + 170).length > 1
    }
    if (was >= 0) least = Math.min(least, ahead())
  }
  return near ? was - least : undefined
}
test('in a race the catapult is worth it, and the same drive gives the same race', () => {
  for (const track of tracks) {
    const plain = lap(track, false), good = lap(track, true), again = lap(track, true)
    assert.equal(good.race.player.distance, again.race.player.distance, track.id)
    assert.equal(good.crossed, again.crossed, track.id)
    assert.ok(good.best > plain.best + 5, track.id + ': ' + good.best.toFixed(1) + ' against ' + plain.best.toFixed(1))
    assert.ok(good.crossed < plain.crossed - .3, track.id + ': ' + good.crossed.toFixed(2) + ' against ' + plain.crossed.toFixed(2))
    assert.ok(Math.abs(good.race.player.lateral) < track.width / 2 + 2, track.id + ' keeps the road')
  }
})
