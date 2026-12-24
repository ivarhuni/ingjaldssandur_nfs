import * as T from 'three'
import type { HeathToys, Stand, ToyAct } from './toy-heath'
import { Fleck, roll, spread } from './toy-flecks'

// The stone of the elves. Nobody touches it and nobody sees them. But whoever
// drives by close finds the windows lit, golden dust rises off the rock, and a
// parcel comes down out of the air onto the roof and rides along for a while.

const m = new T.Matrix4(), n = new T.Matrix4()
/** Seconds until it lands, and until it has given what is in it. */
const lands = .85, opens = 6.5
const paper = [[1, .10, .02], [.04, .55, .85], [1, .60, .02], [.95, .95, .95]] as const
const straight = new T.Vector3(1, 1, 1)
const warmth = new WeakMap<Stand, { value: number }>()

function burst(h: HeathToys, x: number, y: number, z: number, vx: number, vz: number, floor: number) {
  for (let i = 0; i < (h.low ? 30 : 130); i++) {
    const a = 6.283 * roll(), out = 5 * Math.sqrt(roll()), c = paper[i % 4], star = i % 4 === 0
    h.flecks.add(star ? Fleck.Spark : Fleck.Petal, x, y, z, vx * (.8 + .2 * roll()) + Math.cos(a) * out, 3 + 6 * roll(), vz * (.8 + .2 * roll()) + Math.sin(a) * out, star ? .06 + .08 * roll() : .04 + .05 * roll(), star ? .8 + .7 * roll() : 2.4 + 2 * roll(), floor + .03, star ? 1 : c[0], star ? .66 : c[1], star ? .2 : c[2], star ? 1 : 0)
  }
}

export const elfstone: ToyAct = {
  hard: ['elfstone', 'gift'], room: () => 2,
  range: 420, levels: [30, 90],
  stand(h, s) { s.slots.push(h.hard.take('elfstone'), h.hard.take('gift')); warmth.set(s, { value: 0 }) },
  whole(h, s) {
    // The door looks at whoever comes along the road.
    const k = s.toy.size / 3.1
    h.hard.set(s.slots[0], m.makeRotationY(Math.atan2(-s.fx, -s.fz) + (s.toy.x < 0 ? .75 : -.75)).multiply(n.makeScale(k, k, k)).setPosition(s.x, s.y - .06, s.z))
    h.hard.show(s.slots[1], false)
    warmth.get(s)!.value = 0
  },
  show(h, s, on, level) {
    h.hard.model(s.slots[0], 'elfstone', level); h.hard.show(s.slots[0], on)
    h.hard.model(s.slots[1], 'gift', level); h.hard.show(s.slots[1], s.at >= 0 && h.now - s.at < opens)
  },
  hit(h, s) {
    for (let i = 0; i < (h.low ? 24 : 90); i++) {
      const a = 6.283 * roll(), r = .6 + 1.7 * roll()
      h.flecks.add(Fleck.Spark, s.x + Math.cos(a) * r, s.y + .4 + 2.4 * roll(), s.z + Math.sin(a) * r, Math.cos(a) * 1.2, 3 + 5 * roll(), Math.sin(a) * 1.2, .05 + .08 * roll(), 1 + 1.3 * roll(), s.y, 1, .70, .26, 1, .5 * roll())
    }
    s.step = 1
  },
  tick(h, s, dt) {
    const warm = warmth.get(s)!
    if (s.near < 160) {
      // Somebody is at home: the lamps burn low, and high for a guest.
      const want = s.near < 14 || s.at >= 0 && h.now - s.at < 4 ? 5.5 : s.near < 45 ? 2.2 : .8
      warm.value += (want - warm.value) * (1 - Math.exp(-4 * dt))
      h.hard.act(s.slots[0], warm.value * (.93 + .07 * Math.sin(h.now * 9) * Math.sin(h.now * 5.3)), 0)
      if (s.near < 60 && roll() < dt * 5) h.flecks.add(Fleck.Spark, s.x + spread() * 2, s.y + .3 + 2.4 * roll(), s.z + spread() * 2, spread() * .4, 1.6 + roll(), spread() * .4, .025 + .03 * roll(), 1.4 + roll(), s.y, 1, .72, .3, .6)
    }
    if (s.step !== 1 || !s.hit) return
    const age = h.now - s.at, root = h.vehicles[s.hit.seat]?.root, car = h.cars[s.hit.seat], slot = s.slots[1]
    if (!root || age >= opens) {
      if (root) burst(h, car.x, car.y + car.high + .5, car.z, car.vx, car.vz, h.ground(car.x, car.z))
      h.hard.show(slot, false)
      s.step = 2
      return
    }
    // Down out of the air, a squash, two small hops, and then it sits there.
    const t = age / lands, high = t < 1 ? 7 * (1 - t * t) : Math.abs(Math.sin((age - lands) * 9)) * .5 * Math.exp(-(age - lands) * 4.4), flat = t < 1 ? 0 : .34 * Math.exp(-(age - lands) * 7) * Math.cos((age - lands) * 22)
    const shake = age > opens - 1 ? (age - opens + 1) * .12 : 0
    m.compose(root.position, root.quaternion, straight).multiply(n.makeTranslation(0, car.high + .27 * (1 - flat) + high, .15)).multiply(n.makeRotationY(t < 1 ? 5 * (1 - t) + .4 : .4 + shake * Math.sin(h.now * 60)))
    m.multiply(n.makeScale(1 + flat * .5 + shake, 1 - flat + shake, 1 + flat * .5 + shake))
    h.hard.set(slot, m)
    h.hard.own(slot, 1, 1, 1, 0)
    h.hard.show(slot, true)
    if (roll() < dt * 26) h.flecks.add(Fleck.Spark, m.elements[12] + spread() * .4, m.elements[13] + spread() * .4, m.elements[14] + spread() * .4, car.vx * .75, 1 + roll(), car.vz * .75, .03 + .04 * roll(), .5 + .4 * roll(), s.y, 1, .68, .22, 1)
  },
}
