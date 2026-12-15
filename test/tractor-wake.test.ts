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
    const shade = marks.getAttribute('shade'), shape = marks.getAttribute('shape')
    let previous = 0
    for (let i = 0; i < 48; i++) {
      const dt = 1 / [30, 60, 120][i % 3]
      p.yaw = .31 * Math.sin(.13 * i)
      p.distance += p.speed * dt
      spray.update(dt, race)
      const index = 2 * i
      const start = shade.getZ(index), advance = shade.getW(index)
      assert.ok(Math.abs(advance - 16 * p.speed * dt / (2 * Math.PI * radius)) < 1e-5)
      if (i) assert.ok(Math.abs(start - previous % 16) < 1e-5)
      previous = start + advance
      assert.equal(start, shade.getZ(index + 1))
      // On a slope a yawed spindle has a vertical component. The print
      // stores the horizontal projection of the contact strip.
      const rise = Math.sin(p.yaw) * gravel.at(p.distance).forward.y
      const projected = width * Math.sqrt(1 - rise * rise)
      assert.ok(Math.abs(2 * Math.hypot(shape.getZ(index), shape.getW(index)) - projected) < .0001)
      assert.equal(shape.getZ(index), -shape.getZ(index + 1))
      assert.equal(shape.getW(index), -shape.getW(index + 1))
      spray.update(0, race, false)
      assert.equal(marks.instanceCount, index + 2)
    }
    p.distance += 100
    spray.update(1 / 60, race)
    assert.equal(marks.instanceCount, 96)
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
  for (const light of ['sunset', 'rain'] as const) {
    const { race, spray, marks, dust, chips } = tractor('massey-max', light)
    const p = race.player
    p.speed = 48
    p.distance = 100
    p.yaw = .4
    spray.update(1 / 60, race)
    p.distance += .8
    spray.update(1 / 60, race)
    const start = marks.getAttribute('birth'), end = marks.getAttribute('motion')
    const axis = marks.getAttribute('shape')
    for (const pool of [dust, chips]) {
      assert.ok(pool.instanceCount > 0)
      const v = pool.getAttribute('birth')
      for (let i = 0; i < pool.instanceCount; i++) {
        const t = v.getW(i) * 60 - 1
        const inside = [0, 1].some(j => {
          const x = v.getX(i) - start.getX(j) * (1 - t) - end.getX(j) * t
          const z = v.getZ(i) - start.getZ(j) * (1 - t) - end.getZ(j) * t
          // Reconstruct the heading at the sub-frame emission time on bends.
          const rx = axis.getX(j) * (1 - t) + axis.getZ(j) * t
          const rz = axis.getY(j) * (1 - t) + axis.getW(j) * t
          const cross = x * rz - z * rx
          return Math.abs(cross) < .0001 && Math.hypot(x, z) < .346
        })
        assert.ok(inside)
      }
    }
  }
})
