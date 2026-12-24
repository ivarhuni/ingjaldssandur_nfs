import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { BaleWall, clearOf } from '../src/bale-wall'
import { baleHalf, WallField, wallStacks } from '../src/bale-wall-field'
import { courseCard } from '../src/course-cards'
import { acts, lapOf, placesOn } from '../src/course-acts'
import { impacts, type Impact } from '../src/impact-events'
import { withOpenSides } from '../src/open-track'
import { bodyHalf, edgeReach } from '../src/piece-pop'
import { rampArcs } from '../src/race-jumps'
import { raceRows } from '../src/race-rows'
import type { SceneState } from '../src/replay'
import { clearToys, deliverToys } from '../src/toy-models'
import { makeTrackFrame, racingTracks } from '../src/tracks'

const bytes = readFileSync(new URL('../public/toys/heath.toys', import.meta.url))
const deliver = () => deliverToys(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
const at = makeTrackFrame()

test('every raced course has its wall: on open road that is nearly straight, just before a row that pushes, clear of what else stands there', () => {
  for (const track of racingTracks) {
    const place = placesOn(track)!
    assert.ok(place, track.id)
    for (const s of Object.values(place)) assert.ok(s > 0 && s < track.length, track.id + ' ' + s)
    for (let s = place.wall - 80; s <= place.wall + 40; s += 4) assert.ok(Math.abs(track.at(s, at).curvature) < 1 / 90, track.id + ' bends at ' + s)
    const row = raceRows(track).find(r => r.distance > place.wall && r.distance < place.wall + 12)
    assert.ok(row && row.line !== 'cogs', track.id + ' has a push behind its wall')
    for (const p of courseCard(track)?.pieces ?? []) assert.ok(place.wall < p.start - 8 || place.wall > p.start + p.span + 8, track.id + ' ' + p.id)
    for (const arc of rampArcs(track)) assert.ok(place.wall < arc.start || place.wall > arc.end + 40, track.id + ' has cars in the air there')
  }
})

test('the same road, another story each lap: the wall always, the sheep on the lap before the last, the rest at the end', () => {
  assert.deepEqual(acts(1, 3), ['wall'])
  assert.deepEqual(acts(2, 3), ['wall', 'flock'])
  assert.ok(acts(3, 3).includes('giant') && acts(3, 3).includes('barn'))
  assert.ok(acts(1, 2).includes('flock'))
  assert.equal(lapOf(-20, 1000), 1)
  assert.equal(lapOf(2400, 1000), 3)
})

test('there is no way round it: the taped bales close the road from edge to edge, and plain ones stand on level grass', () => {
  for (const { width } of racingTracks) {
    const all = wallStacks(width, () => true), taped = all.filter(s => s.taped)
    for (let lateral = -(width / 2 + edgeReach - bodyHalf); lateral <= width / 2 + edgeReach - bodyHalf; lateral += .1)
      assert.ok(taped.some(s => Math.abs(s.lateral - lateral) <= baleHalf + bodyHalf), width + ' at ' + lateral.toFixed(1))
    assert.equal(all.length - taped.length, 4)
    const by = [...all].sort((a, b) => a.lateral - b.lateral)
    for (let i = 1; i < by.length; i++) assert.ok(by[i].lateral - by[i - 1].lateral > 2 * baleHalf, 'no bale stands in another')
    assert.equal(wallStacks(width, () => false).length, taped.length)
  }
})

test('a person always finds bales in his own lane, whoever came first, and a rival still gets his hole', () => {
  let holes = 0
  for (const lateral of [-6.5, -3, 0, 2.2, 6.8]) for (const gap of [9, 22, 60, 150]) {
    const track = racingTracks[0], place = placesOn(track)!, field = new WallField(track.length, place.wall, wallStacks(track.width, () => true))
    const racers = Array.from({ length: 12 }, (_, i) => ({ distance: place.wall - 300 - i * gap / 4, lateral: i === 11 ? lateral : ((i * 3.7) % 14) - 7, speed: 38 + (i % 3) }))
    const humans = new Uint8Array(12); humans[11] = 1
    for (let lap = 0; lap < 2; lap++) {
      let mine = 0, theirs = 0
      const goal = lap * track.length + place.wall + 200
      while (racers[11].distance < goal) {
        for (const r of racers) r.distance += r.speed / 60
        const e = field.step(racers, 1 / 60, humans)
        for (let k = 0; k < e.count; k++) if (e.racer[k] === 11) mine++; else theirs++
      }
      assert.ok(mine >= 1, 'lap ' + (lap + 1) + ' at ' + lateral + ' behind ' + gap)
      holes += theirs
    }
  }
  assert.ok(holes > 40, 'the rivals burst ' + holes)
})

const scene = (track: (typeof racingTracks)[number], spec: { distance: number, lateral: number, speed: number, car: string }[]) => {
  const race = { time: 0, racers: spec.map(s => ({ ...s, yaw: 0, car: { id: s.car } })) } as unknown as SceneState
  const vehicles = spec.map(() => ({ root: { position: { x: 0, y: 0, z: 0, distanceTo(o: { x: number, y: number, z: number }) { return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z) } }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, visible: true } }))
  const place = () => race.racers.forEach((r, i) => {
    const f = track.at(r.distance, at), { root } = vehicles[i], yaw = Math.atan2(-f.forward.x, -f.forward.z)
    root.position.x = f.position.x + f.right.x * r.lateral; root.position.y = f.position.y; root.position.z = f.position.z + f.right.z * r.lateral
    root.quaternion.y = Math.sin(yaw / 2); root.quaternion.w = Math.cos(yaw / 2)
  })
  place()
  return { race, vehicles: vehicles as never, step(wall: BaleWall, dt = 1 / 60, seats = 1) {
    ;(race as { time: number }).time += dt
    for (const r of race.racers as { distance: number, speed: number }[]) r.distance += r.speed * dt
    place()
    wall.update(dt, race, vehicles as never, seats)
  } }
}

test('it bursts once for whoever drives into it, tells the ear and the seat, stands again, and a restart puts every bale back', () => {
  deliver()
  const track = withOpenSides(racingTracks.find(t => t.id === 'brekka')!, true), place = placesOn(track)!, wall = new BaleWall(track, place.wall, 'day', false)
  const heard: Impact[] = [], stop = impacts.subscribe(e => heard.push({ ...e }))
  const { race, step } = scene(track, [{ distance: place.wall - 60, lateral: .4, speed: 42, car: 'cx30' }])
  const full = wall.field.left
  for (let i = 0; i < 60; i++) step(wall)
  assert.equal(wall.field.left, full, 'whole until he is there')
  for (let i = 0; i < 40; i++) step(wall)
  const gone = full - wall.field.left
  assert.ok(gone >= 3 && gone <= 8, 'a hole and its neighbours, not the wall: ' + gone)
  assert.equal(heard.filter(e => e.seat < 0).length, 1)
  assert.equal(heard.filter(e => e.seat === 0).length, 1)
  assert.ok((race.racers[0] as { speed: number }).speed === 42, 'it costs nobody any speed')
  for (let i = 0; i < 60 * 8; i++) step(wall)
  assert.equal(wall.field.left, full, 'it stands again')
  wall.reset()
  assert.equal(wall.field.left, full)
  stop()
  clearToys()
})

test('two people on one screen each get their own hole', () => {
  deliver()
  const track = withOpenSides(racingTracks.find(t => t.id === 'saebol')!, true), place = placesOn(track)!, wall = new BaleWall(track, place.wall, 'sunset', false)
  const heard: Impact[] = [], stop = impacts.subscribe(e => heard.push({ ...e }))
  const { step } = scene(track, [{ distance: place.wall - 50, lateral: -3.4, speed: 40, car: 'cx30' }, { distance: place.wall - 62, lateral: 3.4, speed: 40, car: 'massey' }])
  for (let i = 0; i < 160; i++) step(wall, 1 / 60, 2)
  assert.deepEqual(heard.filter(e => e.seat >= 0).map(e => e.seat), [0, 1])
  stop()
  clearToys()
})

test('an armful of straw between a car and its lens is folded away, and one ahead or beside it is not', () => {
  for (const [fx, fz] of [[0, 1], [1, 0], [-.6, .8]]) {
    const car = { x: 12, y: 3, z: -7, fx, fz, vx: 0, vz: 0, wide: .92, long: 2.15, high: 1.45 }
    const left = (behind: number, aside: number, up: number) => clearOf(car, car.x - fx * behind - fz * aside, car.y + up, car.z - fz * behind + fx * aside)
    for (const behind of [1, 3, 5, 7.5]) assert.equal(left(behind, 0, .9 + 1.7 * (behind - .5) / 8), 0, 'in the way at ' + behind)
    assert.equal(left(4, 3, 1.5), 1, 'beside the line of sight')
    assert.equal(left(4, -3, 1.5), 1)
    assert.equal(left(-6, 0, 1.5), 1, 'ahead of the car')
    assert.equal(left(3, 0, 4.5), 1, 'high over the roof')
  }
})
