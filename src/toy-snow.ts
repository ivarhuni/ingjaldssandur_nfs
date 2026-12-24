import * as T from 'three'
import { Shape, type Shover } from './toy-bodies'
import type { HeathToys, Stand, ToyAct } from './toy-heath'
import { Fleck, roll, spread } from './toy-flecks'

// The heath in winter: drifts that go up in a white cloud, and snowballs as
// tall as a man that roll away and grow a tail of powder until they burst.

const m = new T.Matrix4(), n = new T.Matrix4()

/** Powder: a wall of it at the nose, blown over the roof. */
function powder(h: HeathToys, x: number, y: number, z: number, car: Shover, wide: number, much: number) {
  const { vx, vz, fx, fz } = car
  for (let i = 0; i < (h.low ? 34 : 190) * much; i++) {
    const v = spread() * wide, go = .2 + .75 * roll(), out = v * 1.8 + spread() * 3
    h.flecks.add(Fleck.Snow, x - fz * v, y + roll() * .7, z + fx * v, vx * go - fz * out, 2 + 7 * roll(), vz * go + fx * out, .012 + .05 * roll() * roll(), 1.2 + 1.6 * roll(), y, .82, .90, .98)
  }
  for (let i = 0; i < (h.low ? 9 : 24) * much; i++) {
    const v = spread() * wide, go = .10 + .5 * roll()
    h.clouds.add(x - fz * v, y + .5 + .4 * roll(), z + fx * v, vx * go - fz * v * 2 + spread() * 2, 1.5 + 4 * roll(), vz * go + fx * v * 2 + spread() * 2, .8 + .9 * roll(), .55, 1 + .9 * roll(), .86, .92, .99)
  }
}
function lumps(h: HeathToys, s: Stand, x: number, y: number, z: number, car: Shover, wide: number, many: number) {
  for (let i = 0; i < many; i++) {
    const big = i % 2 === 0, r = big ? .22 : .14, k = h.piece(s, big ? 'snow-a' : 'snow-b', { shape: Shape.Ball, hx: r, hy: r, hz: r, bounce: .12, grip: .8, drag: .3, roll: 2.4, weight: .5 }), v = spread() * wide, a = roll() * 6.28, go = .15 + .6 * roll()
    h.bodies.place(k, x - car.fz * v, y + .2 + .7 * roll(), z + car.fx * v, 0, Math.sin(a), 0, Math.cos(a))
    h.bodies.go(k, car.vx * go - car.fz * (v * 2 + spread() * 2), 2.5 + 5 * roll(), car.vz * go + car.fx * (v * 2 + spread() * 2), spread() * 8, spread() * 8, spread() * 8)
  }
}

export const drift: ToyAct = {
  hard: ['drift', 'snow-a', 'snow-b'],
  range: 300, levels: [22, 70],
  stand(h, s) { s.slots.push(h.hard.take('drift')) },
  whole(h, s) {
    h.hard.set(s.slots[0], h.frame(s, true, m).multiply(n.makeScale(s.toy.width * 1.12, s.toy.size * 1.05, s.toy.length * 1.2)))
  },
  show(h, s, on, level) { h.hard.model(s.slots[0], 'drift', level); h.hard.show(s.slots[0], on && s.at < 0) },
  hit(h, s, _hit, car) {
    h.hard.show(s.slots[0], false)
    powder(h, s.x, s.y, s.z, car, s.toy.width * .45, Math.min(1.5, s.toy.width / 3.4))
    lumps(h, s, s.x, s.y, s.z, car, s.toy.width * .4, h.low ? 4 : 12)
  },
}

export const snowball: ToyAct = {
  hard: ['snowball', 'snow-a', 'snow-b'],
  range: 330, levels: [18, 60],
  stand(h, s) { s.slots.push(h.hard.take('snowball')) },
  whole(h, s) {
    const r = s.toy.size / 2
    h.hard.set(s.slots[0], m.makeRotationY(s.lot * 6).multiply(n.makeRotationX(s.lot * 9)).multiply(n.makeScale(r, r, r)).setPosition(s.x, s.y + r - .06, s.z))
  },
  show(h, s, on, level) { h.hard.model(s.slots[0], 'snowball', level); h.hard.show(s.slots[0], s.step === 1 || on && s.at < 0) },
  hit(h, s, hit, car) {
    const r = s.toy.size / 2, b = h.unseen(s, { shape: Shape.Ball, hx: r, hy: r, hz: r, bounce: .32, grip: .7, drag: .04, roll: .2, weight: 1 }), off = -s.dx, w = Math.sqrt(hit.weight)
    h.bodies.place(b, s.x, s.y + r, s.z, 0, Math.sin(s.lot * 3), 0, Math.cos(s.lot * 3))
    h.bodies.go(b, car.vx * .92 * w - car.fz * off * 5, 2.4 + hit.speed * .07, car.vz * .92 * w + car.fx * off * 5, car.fz * hit.speed * .6, 0, -car.fx * hit.speed * .6)
    powder(h, s.x, s.y, s.z, car, .7, .3)
    s.step = 1
  },
  tick(h, s, dt) {
    if (s.step !== 1) return
    const b = s.bodies[0], age = h.now - s.at, r = s.toy.size / 2
    if (b === undefined) { h.hard.show(s.slots[0], false); s.step = 2; return }
    const x = h.bodies.x(b), y = h.bodies.y(b), z = h.bodies.z(b), vx = h.bodies.velocity(b, 0), vz = h.bodies.velocity(b, 2), hard = h.bodies.knock(b)
    // It gathers snow as it rolls, until it is too big for itself.
    const grown = 1 + Math.min(.5, age * .22)
    if (age > .5 && (hard > 8.5 || age > 2.3)) {
      h.hard.show(s.slots[0], false)
      s.step = 2
      gone.x = x; gone.z = z; gone.vx = vx; gone.vz = vz
      const l = Math.hypot(vx, vz) || 1
      gone.fx = vx / l; gone.fz = vz / l
      powder(h, x, y - r * .6, z, gone, 1, .8)
      lumps(h, s, x, y - r * .4, z, gone, .7, h.low ? 4 : 11)
      h.drop(s, b)
      return
    }
    h.bodies.matrix(b, m)
    h.hard.set(s.slots[0], m.multiply(n.makeScale(r * grown, r * grown, r * grown)))
    h.hard.show(s.slots[0], true)
    if (h.bodies.onGround(b)) for (let k = (h.low ? 20 : 70) * dt + roll(); k >= 1; k--) h.flecks.add(Fleck.Snow, x + spread() * .4, y - r * .9, z + spread() * .4, vx * .5 + spread() * 2, 1 + 3 * roll(), vz * .5 + spread() * 2, .01 + .03 * roll(), .8 + roll(), y - r, .82, .90, .98)
  },
}
const gone: Shover = { x: 0, y: 0, z: 0, fx: 0, fz: 0, vx: 0, vz: 0, wide: 0, long: 0, high: 0 }
