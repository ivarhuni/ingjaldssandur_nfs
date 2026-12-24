import * as T from 'three'
import type { HeathToys, ToyAct } from './toy-heath'
import { Fleck, roll, spread } from './toy-flecks'

// The golden horseshoes: they turn together like a wave along their string,
// and whoever drives through one takes it along over the roof in a shower of sparks.

const m = new T.Matrix4(), n = new T.Matrix4()
/** Seconds from the touch until it is gone. */
const taken = .46

/** The whole string: two rings of gold run out from the car and a crown of it goes up. */
export function strung(h: HeathToys, seat: number) {
  const c = h.cars[seat]
  if (!c) return
  for (let ring = 0; ring < 2; ring++) for (let i = 0, k = h.low ? 26 : 84; i < k; i++) {
    const a = 6.283 * i / k, fast = 7 + 5 * ring
    h.flecks.add(Fleck.Spark, c.x + Math.cos(a) * 1.4, c.y + .5 + .5 * ring, c.z + Math.sin(a) * 1.4, c.vx * 1.02 + Math.cos(a) * fast, ring ? 6.5 : 1.6, c.vz * 1.02 + Math.sin(a) * fast, .07 + .07 * roll(), .9 + .5 * roll(), c.y, 1, .64, .16, 1, .1 * ring)
  }
}

export const shoes: ToyAct = {
  hard: ['shoe', 'jar'], room: (_toy, dark) => dark ? 2 : 1,
  range: 210, levels: [15, 52],
  stand(h, s) {
    s.slots.push(h.hard.take('shoe'))
    // After dark a candle burns in a jam jar under every one of them.
    if (h.light === 'aurora') s.slots.push(h.hard.take('jar'))
  },
  whole(h, s) {
    if (s.slots.length < 2) return
    const x = s.x - s.fz * .5, z = s.z + s.fx * .5
    h.hard.set(s.slots[1], m.makeRotationY(s.lot * 6).setPosition(x, h.ground(x, z) - .02, z))
  },
  show(h, s, on, level) {
    if (s.slots.length > 1) { h.hard.model(s.slots[1], 'jar', level); h.hard.show(s.slots[1], on) }
    h.hard.model(s.slots[0], 'shoe', level)
    h.hard.show(s.slots[0], on && (s.at < 0 || h.now - s.at < taken))
  },
  hit(h, s, hit, car) {
    const y = s.y + s.toy.size
    for (let i = 0, k = h.low ? 8 : 26; i < k; i++) {
      const a = 6.283 * i / k, go = .72 + .3 * roll()
      h.flecks.add(Fleck.Spark, s.x - s.fz * Math.cos(a) * .4, y + Math.sin(a) * .4, s.z + s.fx * Math.cos(a) * .4, car.vx * go - s.fz * Math.cos(a) * (2 + 4 * roll()), 1.5 + Math.sin(a) * 4 + 2 * roll(), car.vz * go + s.fx * Math.cos(a) * (2 + 4 * roll()),
        .05 + .07 * roll(), .45 + .55 * roll(), s.y, 1, .62, .16, 1)
    }
    void hit
  },
  tick(h, s) {
    const slot = s.slots[0]
    if (s.at < 0) {
      if (s.near > 150) { if (s.step) return; s.step = 1 } else s.step = 0
      // Open end up, turning so that the glint runs down the string.
      const a = h.now * 2.3 - s.toy.s * .16, bob = .05 * Math.sin(h.now * 2.1 - s.toy.s * .2), c = Math.cos(a), k = Math.sin(a)
      const e = m.elements, rx = -s.fz * c - s.fx * k, rz = s.fx * c - s.fz * k
      e[0] = rx; e[1] = 0; e[2] = rz; e[3] = 0; e[4] = 0; e[5] = 1; e[6] = 0; e[7] = 0; e[8] = -rz; e[9] = 0; e[10] = rx; e[11] = 0
      e[12] = s.x; e[13] = s.y + s.toy.size + bob; e[14] = s.z; e[15] = 1
      h.hard.set(slot, m)
      return
    }
    const t = (h.now - s.at) / taken
    if (t >= 1) { h.hard.show(slot, false); return }
    const car = h.cars[s.hit!.seat], u = Math.min(1, t * 2.6), grab = u * u * (3 - 2 * u), size = (1 + .35 * Math.sin(Math.min(1, t * 2.2) * Math.PI)) * (1 - Math.max(0, t - .55) / .45)
    // On to a place over the roof, spinning ever faster, and up.
    const x = s.x + (car.x - s.x) * grab, z = s.z + (car.z - s.z) * grab, y = (s.y + s.toy.size) * (1 - grab) + (car.y + car.high + .55 + 1.1 * t) * grab
    m.makeRotationY(h.now * 9 + 30 * t * t).setPosition(x, y, z).multiply(n.makeScale(size, size, size))
    h.hard.set(slot, m)
    if (s.on && roll() < .8) h.flecks.add(Fleck.Spark, x + spread() * .3, y + spread() * .3, z + spread() * .3, car.vx * .9 + spread(), 1 + spread(), car.vz * .9 + spread(), .03 + .05 * roll(), .35 + .3 * roll(), s.y, 1, .66, .2, 1)
  },
}
