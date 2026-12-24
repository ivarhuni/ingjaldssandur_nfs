import * as T from 'three'
import type { ToyAct } from './toy-heath'
import { Fleck, roll, spread } from './toy-flecks'
import { toyModel } from './toy-models'

// The trampoline that the autumn storm set down in the field. Its cloth sinks
// under the car, throws it at the clouds, overshoots and rings, and the whole
// thing hops on its legs.

const m = new T.Matrix4(), n = new T.Matrix4()
/** Deepest dent in metres, and the seconds the car lies in it. */
const deep = .62, lies = .15

export const trampoline: ToyAct = {
  hard: ['trampoline'], soft: ['trampoline-mat'],
  cloth: () => 1,
  range: 420, levels: [30, 95],
  stand(h, s) { s.slots.push(h.hard.take('trampoline')); s.cloth.push(h.soft!.take('trampoline-mat')) },
  whole(h, s) { pose(h, s, 0, 0); h.soft!.act(s.cloth[0], 0, 0) },
  show(h, s, on, level) {
    h.hard.model(s.slots[0], 'trampoline', level); h.soft!.model(s.cloth[0], 'trampoline-mat', level)
    h.hard.show(s.slots[0], on); h.soft!.show(s.cloth[0], on)
  },
  hit(h, s, _hit, car) {
    for (let i = 0; i < (h.low ? 10 : 40); i++) {
      const a = 6.283 * roll()
      h.flecks.add(Fleck.Straw, s.x + Math.cos(a) * 2.4, s.y + .1, s.z + Math.sin(a) * 2.4, Math.cos(a) * 3 + car.vx * .1, 1.5 + 3 * roll(), Math.sin(a) * 3 + car.vz * .1, .04 + .07 * roll(), 1.5 + 1.5 * roll(), s.y, .20, .27, .06)
    }
    for (let i = 0; i < 8; i++) h.clouds.add(s.x + spread() * 2.2, s.y + .2, s.z + spread() * 2.2, spread() * 2.5, .4 + roll(), spread() * 2.5, .7 + .4 * roll(), .26, .9 + .5 * roll(), .55, .47, .34)
  },
  tick(h, s) {
    if (s.at < 0 || s.step > 0) return
    const t = h.now - s.at
    // Down under the weight, up through level, and out in a dozen beats.
    const free = t - lies, down = t < lies ? deep * Math.sin(Math.min(1, t / lies * 1.15) * Math.PI / 2) : deep * Math.exp(-4.2 * free) * Math.cos(24 * free)
    const ring = t < lies ? 0 : .12 * Math.exp(-2.1 * free)
    h.soft!.act(s.cloth[0], down, t, ring)
    const hop = free > 0 ? Math.max(0, .34 * Math.sin(Math.min(Math.PI, free * 9))) + Math.max(0, .10 * Math.sin(Math.min(Math.PI, Math.max(0, free - .36) * 14))) : -.03 * t / lies
    pose(h, s, hop, .05 * Math.exp(-3 * t) * Math.sin(17 * t))
    if (t > 3.2) { s.step = 1; pose(h, s, 0, 0); h.soft!.act(s.cloth[0], 0, 0) }
  },
}

function pose(h: Parameters<ToyAct['whole']>[0], s: Parameters<ToyAct['whole']>[1], hop: number, sway: number) {
  h.frame(s, true, m)
  if (hop || sway) m.multiply(n.makeTranslation(0, hop, 0)).multiply(n.makeRotationZ(sway))
  h.hard.set(s.slots[0], m)
  const { home } = toyModel('trampoline-mat')!
  h.soft!.set(s.cloth[0], m.multiply(n.makeTranslation(home[0], home[1], home[2])).multiply(n.makeRotationX(home[4] * Math.PI / 180)))
}
