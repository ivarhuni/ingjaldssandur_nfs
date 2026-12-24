import * as T from 'three'
import { Shape } from './toy-bodies'
import type { HeathToys, Stand, ToyAct } from './toy-heath'
import { Fleck, roll, spread } from './toy-flecks'

// On the airfield: cones in a row that go off like skittles, and the little
// club aeroplane. Nobody can touch it. Whoever drives round it gets its
// propeller going, its lamps blink, and it rocks on its wheels as if to come.

const m = new T.Matrix4(), n = new T.Matrix4(), up = new T.Matrix4().makeRotationX(-Math.PI / 2)
const tall = .46

/** Metres right of the middle of the row. */
const spot = (s: Stand, k: number) => (k - (s.toy.size - 1) / 2) * s.toy.width / s.toy.size
function footing(h: HeathToys, s: Stand, k: number) {
  const x = spot(s, k), px = s.x - s.fz * x, pz = s.z + s.fx * x
  h.frame(s, true, m)
  m.elements[12] = px; m.elements[13] = h.ground(px, pz) + tall - .01; m.elements[14] = pz
  return m.multiply(n.makeRotationY(s.lot * 6 + k * 2.4)).multiply(up)
}

export const cone: ToyAct = {
  hard: ['cone'], room: toy => toy.size, range: 260, levels: [15, 46],
  stand(h, s) { for (let k = 0; k < s.toy.size; k++) s.slots.push(h.hard.take('cone')) },
  whole(h, s) { s.slots.forEach((slot, k) => h.hard.set(slot, footing(h, s, k))) },
  show(h, s, on, level) { for (const slot of s.slots) { h.hard.model(slot, 'cone', level); h.hard.show(slot, on && s.at < 0) } },
  hit(h, s, _hit, car) {
    const speed = Math.hypot(car.vx, car.vz)
    s.slots.forEach((slot, k) => {
      h.hard.show(slot, false)
      // Light, and with a heavy foot: they turn over and over in the air and land on it as often as not.
      const b = h.piece(s, 'cone', { shape: Shape.Box, hx: .19, hy: .19, hz: tall, bounce: .46, grip: .5, drag: .16, roll: .5, weight: .8 })
      h.lay(b, footing(h, s, k))
      const off = spot(s, k) - s.dx, fair = Math.exp(-off * off / 1.3), side = off < 0 ? -1 : 1
      const go = (.10 + 1.18 * fair) * (.85 + .3 * roll()), out = side * (1.2 + (3 + speed * .16) * fair * (.5 + roll()))
      h.bodies.go(b, car.vx * go - car.fz * out, 1.5 + (2.5 + speed * .12) * fair * (.6 + .7 * roll()), car.vz * go + car.fx * out,
        car.fz * speed * .45 * fair + spread() * 6, spread() * 9, -car.fx * speed * .45 * fair + spread() * 6)
    })
    for (let i = 0; i < (h.low ? 10 : 34); i++) {
      const go = .3 + .6 * roll()
      h.flecks.add(Fleck.Spark, s.x - s.fz * s.dx + spread(), s.y + .2 + .5 * roll(), s.z + s.fx * s.dx + spread(), car.vx * go + spread() * 5, 2 + 4 * roll(), car.vz * go + spread() * 5, .03 + .04 * roll(), .5 + .6 * roll(), s.y, 1, .42, .10, .7)
    }
  },
}

/** What a propeller remembers. */
const spins = new WeakMap<Stand, { turn: number, pace: number, rock: number }>()
export const plane: ToyAct = {
  hard: ['plane', 'plane-prop'], room: () => 2, range: 460, levels: [34, 90],
  stand(h, s) { s.slots.push(h.hard.take('plane'), h.hard.take('plane-prop')); spins.set(s, { turn: 0, pace: 0, rock: 0 }) },
  whole(h, s) { const p = spins.get(s)!; p.turn = s.lot * 6; p.pace = p.rock = 0; pose(h, s) },
  show(h, s, on, level) {
    h.hard.model(s.slots[0], 'plane', level); h.hard.model(s.slots[1], 'plane-prop', level)
    h.hard.show(s.slots[0], on); h.hard.show(s.slots[1], on)
  },
  hit() {},
  tick(h, s, dt) {
    if (!s.on || dt <= 0) return
    // It wakes up as somebody comes near, and is wide awake once he has been round.
    const p = spins.get(s)!, awake = s.at >= 0 && h.now - s.at < 9 ? 1 : s.near < 42 ? .5 : s.near < 90 ? .1 : 0
    p.pace += (awake * 34 - p.pace) * (1 - Math.exp(-(awake * 34 > p.pace ? 1.6 : .5) * dt))
    p.turn = (p.turn + p.pace * dt) % 6.2831853
    p.rock = p.pace / 34
    const blink = Math.sin(h.now * 5.2 + s.lot * 9) > .55 ? 1 : 0
    h.hard.act(s.slots[0], .25 + awake * 1.6 + blink * (1.5 + 3 * awake), 0)
    if (s.near < 160) pose(h, s)
    // The grass and the dust go flat behind it.
    if (p.pace > 20 && s.near < 70 && roll() < dt * 9) h.clouds.add(s.x - s.fx * (2 + 3 * roll()) + spread() * 1.5, s.y + .3, s.z - s.fz * (2 + 3 * roll()) + spread() * 1.5, -s.fx * 7, .5 + roll(), -s.fz * 7, .5 + .4 * roll(), .16, .9 + .5 * roll(), .62, .60, .54)
  },
}
function pose(h: HeathToys, s: Stand) {
  const p = spins.get(s)!, k = s.toy.length / 7.4, a = h.now
  h.frame(s, true, m).multiply(n.makeRotationZ(.012 * p.rock * Math.sin(a * 11))).multiply(n.makeRotationX(.010 * p.rock * Math.sin(a * 8.3)))
  if (k !== 1) m.multiply(n.makeScale(k, k, k))
  h.hard.set(s.slots[0], m)
  h.hard.set(s.slots[1], m.multiply(n.makeTranslation(0, 1.18, -3.44)).multiply(n.makeRotationZ(p.turn)))
}
