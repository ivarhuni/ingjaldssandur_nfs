import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Flock, type Threat } from '../src/herd-mind'

const flat = { height: () => 0 }
const quad = (x: number, z: number): Threat => ({ x, z, vx: 0, vz: 0, reach: 15, force: 1, half: .9 })
/** A driver who knows the trade: round the outside, never through the middle. */
function drive(flock: Flock, t: Threat, goal: { x: number; z: number }, dt: number, speed = 9) {
  const at = flock.post(goal.x, goal.z, { x: 0, z: 0, id: -1 }), m = flock.middle, room = m.r + 8
  let dx = at.x - t.x, dz = at.z - t.z
  const cx = t.x - m.x, cz = t.z - m.z, c = Math.hypot(cx, cz)
  if (at.id < 0 && c < room + 6 && (cx * (at.x - m.x) + cz * (at.z - m.z)) / (c * Math.hypot(at.x - m.x, at.z - m.z)) < .75) {
    const side = Math.sign(cx * (at.z - m.z) - cz * (at.x - m.x)) || 1
    dx = -cz * side + cx * (room - c) * .3
    dz = cx * side + cz * (room - c) * .3
  }
  const d = Math.hypot(dx, dz) + 1e-6, v = Math.min(speed, d * 2)
  t.vx += (dx / d * v - t.vx) * Math.min(1, dt * 5)
  t.vz += (dz / d * v - t.vz) * Math.min(1, dt * 5)
  t.x += t.vx * dt
  t.z += t.vz * dt
}
const home = (flock: Flock, goal: { x: number; z: number }, r: number) => flock.sheep.filter(s => Math.hypot(s.x - goal.x, s.z - goal.z) < r).length

test('a sensible driver brings eighty home from any start', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const flock = new Flock(flat, { seed, groups: [{ x: 0, z: 0, count: 50, spread: 12 }, { x: 30, z: 12, count: 30, spread: 9 }] }), t = quad(-20, -30), goal = { x: 120, z: 160 }
    flock.goal = { ...goal, pull: .3 }
    flock.restless = 12
    flock.threats.push(t)
    let time = 0, touch = Infinity
    while (time < 260 && home(flock, goal, 26) < 80) {
      drive(flock, t, goal, 1 / 60)
      flock.update(1 / 60)
      flock.news.length = 0
      for (const s of flock.sheep) touch = Math.min(touch, Math.hypot(s.x - t.x, s.z - t.z))
      time += 1 / 60
    }
    console.log('seed', seed, 'home', home(flock, goal, 26), 'after', time.toFixed(0), 's, nearest', touch.toFixed(2), 'spread', flock.middle.r.toFixed(1))
    assert.equal(home(flock, goal, 26), 80)
    assert.ok(touch > .9, 'the quad came within ' + touch)
  }
})

test('a wild driver loses nobody for good', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const flock = new Flock(flat, { seed }), t = quad(-20, 0), rnd = (() => { let a = seed * 99; return () => (a = (a * 16807) % 2147483647) / 2147483647 })()
    flock.goal = { x: 200, z: 0, pull: .3 }
    flock.restless = 8
    flock.threats.push(t)
    let yaw = 0, touch = Infinity
    for (let i = 0; i < 60 * 120; i++) {
      // Straight at the middle of them, with a horn.
      if (i % 40 === 0) yaw = Math.atan2(flock.middle.x - t.x, flock.middle.z - t.z) + (rnd() - .5) * 1.6
      t.vx = Math.sin(yaw) * 12; t.vz = Math.cos(yaw) * 12
      t.x += t.vx / 60; t.z += t.vz / 60
      if (i % 200 === 0) flock.startle(t.x, t.z, 25, 1)
      flock.update(1 / 60)
      flock.news.length = 0
      for (const s of flock.sheep) touch = Math.min(touch, Math.hypot(s.x - t.x, s.z - t.z))
    }
    const far = Math.max(...flock.sheep.map(s => Math.hypot(s.x - flock.middle.x, s.z - flock.middle.z)))
    console.log('wild', seed, 'spread', flock.middle.r.toFixed(1), 'farthest', far.toFixed(0), 'nearest', touch.toFixed(2))
    assert.ok(far < 110, 'somebody is ' + far + ' m away')
    // Then a good shepherd takes over.
    const goal = { x: flock.middle.x + 120, z: flock.middle.z }
    flock.goal = { ...goal, pull: .3 }
    let time = 0
    while (time < 240 && home(flock, goal, 26) < 80) { drive(flock, t, goal, 1 / 60); flock.update(1 / 60); flock.news.length = 0; time += 1 / 60 }
    assert.equal(home(flock, goal, 26), 80, 'after the wild one only ' + home(flock, goal, 26))
    assert.ok(touch > .85, 'the quad came within ' + touch)
  }
})

test('a fright runs through them from one to the next', () => {
  const flock = new Flock(flat, { seed: 3, groups: [{ x: 0, z: 0, count: 80, spread: 14 }] })
  for (let i = 0; i < 60; i++) flock.update(1 / 60)
  flock.startle(-14, 0, 6, 1)
  const early = flock.sheep.filter(s => s.fear > .3).length
  for (let i = 0; i < 90; i++) flock.update(1 / 60)
  const late = flock.sheep.filter(s => s.fear > .2).length
  console.log('frightened', early, 'then', late)
  assert.ok(early > 0 && early < 25)
  assert.ok(late > 60)
  for (let i = 0; i < 60 * 14; i++) flock.update(1 / 60)
  assert.ok(flock.sheep.every(s => s.fear < .1), 'and it passes')
})

test('they pour through a gap and jump a low wall', () => {
  const flock = new Flock(flat, { seed: 5 }), t = quad(0, -30), goal = { x: 0, z: 70, gate: { x: 0, z: 25, dx: 0, dz: 1 } }
  flock.walls.push({ ax: -60, az: 25, bx: -2.5, bz: 25 }, { ax: 2.5, az: 25, bx: 60, bz: 25 }, { ax: -60, az: 45, bx: 60, bz: 45, low: .6 })
  flock.goal = { x: 0, z: 27, pull: .6 }
  flock.threats.push(t)
  const over = new Set<number>()
  let time = 0, leaps = 0
  while (time < 200 && flock.sheep.some(s => s.z < 45.05)) {
    const through = flock.sheep.filter(s => s.z > 26).length
    if (through > 60) flock.goal = { ...goal, pull: .5 }
    drive(flock, t, through > 79 ? goal : { x: 0, z: 34 }, 1 / 60, 7)
    flock.update(1 / 60)
    for (const s of flock.sheep) {
      if (s.z > 45 && !over.has(s.id)) { over.add(s.id); if (s.air > 0) leaps++ }
    }
    flock.news.length = 0
    time += 1 / 60
  }
  console.log('through in', time.toFixed(0), 's with', leaps, 'leaps', flock.sheep.filter(s => s.z < 45.05).slice(0, 6).map(s => [s.x.toFixed(1), s.z.toFixed(1), s.act, s.fear.toFixed(1), s.astray]).join(' | '))
  assert.ok(flock.sheep.every(s => s.z > 44))
  assert.ok(leaps >= 80)
})

test('they stop at the water until the leader jumps, and then all swim over', () => {
  const wet = (_: number, z: number) => z > 20 && z < 30
  const flock = new Flock({ height: () => 0, wet }, { seed: 2 }), t = quad(0, -30)
  flock.ford = { ax: 0, az: 19, bx: 0, bz: 32, half: 1.6, every: .28, open: false }
  flock.goal = { x: 0, z: 19, pull: .5 }
  flock.threats.push(t)
  for (let i = 0; i < 60 * 30; i++) { drive(flock, t, { x: 0, z: 19 }, 1 / 60, 6); flock.update(1 / 60); flock.news.length = 0 }
  assert.equal(flock.crossed, 0)
  assert.ok(flock.sheep.every(s => !wet(s.x, s.z)), 'somebody stands in the river')
  t.x = 0; t.z = -30; t.vx = t.vz = 0
  flock.ford.open = true
  let time = 0
  while (time < 90 && flock.crossed < 80) {
    flock.goal = { x: 0, z: 19, pull: .5 }
    if (time > 8) drive(flock, t, { x: 0, z: 19 }, 1 / 60, 6)
    flock.update(1 / 60)
    flock.news.length = 0
    time += 1 / 60
  }
  console.log('over in', time.toFixed(0), 's:', flock.crossed)
  assert.equal(flock.crossed, 80)
})
