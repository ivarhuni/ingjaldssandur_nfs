import assert from 'node:assert/strict'
import test from 'node:test'
import type { InstancedBufferGeometry, Mesh } from 'three'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { makeSpray } from '../src/spray'
import { tracks } from '../src/tracks'

const gravel = tracks.find(t => t.id === 'astun')!

function tractor(id: string, light: 'sunset' | 'rain' = 'sunset') {
  const car = cars.find(c => c.id === id)!
  const race = new Race(gravel, car, makeTune(car), false, 'club', 1)
  race.countdown = 0
  race.player.lateral = 0
  const spray = makeSpray(gravel, light)
  const pool = (name: string) => (spray.root.getObjectByName('Wheel effect ' + name) as Mesh<InstancedBufferGeometry>).geometry
  return { race, spray, marks: pool('PRINT'), dust: pool('CLOUD'), chips: pool('CHIP') }
}

test('Massey tracks follow each wheel radius through phase wraps and mirrored rows', () => {
  for (const [id, radius, width] of [
    ['massey', .92, .55], ['massey-rally', .92, .55], ['massey-rod', .76, .69],
    ['massey-super', 1.01, .69], ['massey-max', .86, .69],
  ] as const) {
    const { race, spray, marks } = tractor(id)
    const p = race.player
    p.speed = 48
    p.distance = 95
    spray.update(1 / 60, race)
    const birth = marks.getAttribute('birth'), end = marks.getAttribute('motion')
    const shade = marks.getAttribute('shade'), shape = marks.getAttribute('shape')
    for (let i = 0; i < 48; i++) {
      const dt = 1 / [30, 60, 120][i % 3]
      p.yaw = .31 * Math.sin(.13 * i)
      p.distance += p.speed * dt
      spray.update(dt, race)
      const count = marks.instanceCount
      spray.update(0, race, false)
      assert.equal(marks.instanceCount, count, 'a paused frame lays nothing')
    }
    const count = marks.instanceCount
    // About 1150 m of tread at 0.45 m a print on each of two wheels.
    assert.ok(count > 2 * .95 * 48 * .9 / .45 / 1.6, String(count))
    let joins = 0
    const firsts: number[] = [], next = new Map<number, number>()
    // The steepest horizontal shortening any frame of this run could give.
    let rise = 0
    for (let d = 95; d < p.distance; d += .5) rise = Math.max(rise, .31 * Math.abs(gravel.at(d).forward.y))
    for (let k = 0; k < count; k++) {
      // Each print turns the lugs by the wheel's own roll over its time span.
      const start = shade.getZ(k), advance = shade.getW(k)
      let previous = -1
      for (let j = 0; j < k; j++) if (end.getX(j) === birth.getX(k) && end.getZ(j) === birth.getZ(k)) previous = j
      if (previous >= 0) {
        joins++
        next.set(previous, k)
        const span = birth.getW(k) - birth.getW(previous)
        assert.ok(Math.abs(advance - 16 * p.speed * span / (2 * Math.PI * radius)) < 1e-4, id)
        assert.ok(Math.abs(start - (shade.getZ(previous) + shade.getW(previous)) % 16) < 1e-4, id)
        assert.equal(shape.getX(k), shape.getZ(previous))
        assert.equal(shape.getY(k), shape.getW(previous))
      } else firsts.push(k)
      assert.ok(start >= 0 && start < 16 && advance > 0)
      // On a slope a yawed spindle has a vertical component. The print
      // stores the horizontal projection of the contact strip.
      const strip = 2 * Math.hypot(shape.getZ(k), shape.getW(k))
      assert.ok(strip <= width + 1e-4 && strip >= width * Math.sqrt(1 - rise * rise) - 1e-4, id)
    }
    assert.equal(joins, count - 2)
    // The two rows mirror each other print for print: their strips point opposite ways.
    const rows = firsts.map(k => {
      const row = [k]
      for (let j = next.get(k); j !== undefined; j = next.get(j)) row.push(j)
      return row
    })
    assert.equal(rows.length, 2)
    assert.equal(rows[0].length + rows[1].length, count)
    for (let n = 0; n < Math.min(rows[0].length, rows[1].length); n++) {
      const [a, b] = [rows[0][n], rows[1][n]]
      assert.ok(shape.getZ(a) * shape.getZ(b) + shape.getW(a) * shape.getW(b) < 0, id + ' ' + n)
    }
    p.distance += 100
    spray.update(1 / 60, race)
    assert.equal(marks.instanceCount, count, 'a recovery lays no print across the gap')
  }
})

test('the handbrake builds and releases tread pressure progressively on gravel', () => {
  const { race, spray, marks } = tractor('massey-max')
  const pedal = { brake: 0, clutch: 0, reset: false, shiftUp: false, shiftDown: false }
  let start = Infinity, previous = 0, peak = 0
  for (let frame = 0; frame < 360; frame++) {
    if (!Number.isFinite(start) && race.player.speed > 49) start = frame + 20
    const age = frame - start
    const slide = age >= 0 && age <= 25
    const drive = { ...pedal, throttle: slide ? .3 : 1, steer: slide ? .96 : 0,
      boost: !Number.isFinite(start), handbrake: slide }
    race.step(1 / 120, drive)
    race.step(1 / 120, drive)
    spray.update(1 / 60, race)
    if (age < -1) continue
    const opacity = marks.getAttribute('shade').getY(marks.instanceCount - 1)
    if (age >= 0) assert.ok(Math.abs(opacity - previous) < .15)
    previous = opacity
    peak = Math.max(peak, opacity)
  }
  assert.ok(peak > .85 && previous < .4)
})

test('gravel and rain leave the actual contact patches during a slide', () => {
  // Massey Max rear footprint: axle 1.18 m behind centre, half track .92 m, tread .69 m.
  const contact = (distance: number, yaw: number, side: number) => {
    const { position, right, forward } = gravel.at(distance)
    const cs = Math.cos(yaw), sn = Math.sin(yaw)
    const along = -1.18 * cs - side * .92 * sn, across = side * .92 * cs - 1.18 * sn
    return {
      x: position.x + right.x * across + forward.x * along, z: position.z + right.z * across + forward.z * along,
      rx: (right.x * cs - forward.x * sn) * .69 * side * .5, rz: (right.z * cs - forward.z * sn) * .69 * side * .5,
    }
  }
  for (const light of ['sunset', 'rain'] as const) {
    const { race, spray, marks, dust, chips } = tractor('massey-max', light)
    const p = race.player
    p.speed = 48
    p.distance = 100
    p.yaw = .4
    spray.update(1 / 60, race)
    p.distance += .8
    spray.update(1 / 60, race)
    const wheels = [-1, 1].map(side => [contact(100, .4, side), contact(100.8, .4, side)])
    for (const pool of [dust, chips]) {
      assert.ok(pool.instanceCount > 0)
      const v = pool.getAttribute('birth')
      for (let i = 0; i < pool.instanceCount; i++) {
        const t = v.getW(i) * 60 - 1
        const inside = wheels.some(([a, b]) => {
          const x = v.getX(i) - a.x * (1 - t) - b.x * t
          const z = v.getZ(i) - a.z * (1 - t) - b.z * t
          // Reconstruct the heading at the sub-frame emission time on bends.
          const rx = a.rx * (1 - t) + b.rx * t
          const rz = a.rz * (1 - t) + b.rz * t
          const cross = x * rz - z * rx
          return Math.abs(cross) < .0001 && Math.hypot(x, z) < .346
        })
        assert.ok(inside)
      }
    }
    // The prints lie on the same two contact paths.
    const start = marks.getAttribute('birth'), end = marks.getAttribute('motion')
    assert.ok(marks.instanceCount > 0)
    for (let k = 0; k < marks.instanceCount; k++) {
      assert.ok(wheels.some(([a, b]) => [start, end].every(point => {
        const dx = b.x - a.x, dz = b.z - a.z
        return Math.abs((point.getX(k) - a.x) * dz - (point.getZ(k) - a.z) * dx) / Math.hypot(dx, dz) < 1e-4
      })))
    }
  }
})
