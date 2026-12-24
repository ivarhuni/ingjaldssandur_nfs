import * as T from 'three'
import type { Shover } from './toy-bodies'
import { Shape } from './toy-bodies'
import type { HeathToys, Stand, ToyAct } from './toy-heath'
import { baleSize, chaff, wrapLight } from './toy-bale'
import { Fleck, roll, spread } from './toy-flecks'

// Round bales. In their film they are beach balls of half a ton: they go oval
// under the bumper, bounce off, shiver, and roll until the hill lets them lie.
// Stacked they are bowling pins. One without film bursts into a golden cloud.

const { radius, half } = baleSize
const film = { shape: Shape.Drum, hx: radius, hy: radius, hz: half, bounce: .52, grip: .62, drag: .04, roll: .34 } as const
const wraps = [wrapLight.white, wrapLight.green, wrapLight.pink, wrapLight.black] as const
const m = new T.Matrix4(), n = new T.Matrix4()

const loose = (s: Stand) => s.toy.kind === 'bale' && s.lot > .80
const model = (s: Stand, k = 0) => loose(s) ? 'haybale' : (s.toy.id + k) % 2 ? 'bale-a' : 'bale-b'
function wrap(s: Stand, k: number) {
  if (loose(s)) return [1, 1, 1] as const
  // A yard is wrapped in one colour, with a few of the neighbour's.
  const home = s.toy.trail >= 0 ? [0, 1, 0, 3, 1, 0][s.toy.trail % 6] : 0, r = (s.lot * 7.3 + k * .377) % 1
  return wraps[r < .62 ? home : r < .80 ? 2 : r < .92 ? 1 - Math.min(1, home) : 3]
}
/** Where the bales of a stack lie: right and up, in metres. */
export function stack(count: number) {
  const rows = count >= 10 ? 4 : 3, out: [number, number][] = []
  for (let j = 0; j < rows; j++) for (let i = 0; i < rows - j; i++) out.push([(i - (rows - j - 1) / 2) * radius * 2.02, radius + j * radius * 1.74])
  return out
}

// A shove from the nose of a car, for a bale so far right of it.
function send(h: HeathToys, s: Stand, body: number, car: Shover, off: number, share: number) {
  const speed = Math.hypot(car.vx, car.vz), g = Math.sqrt(s.hit!.weight), out = Math.abs(off) < .12 ? s.toy.x < 0 ? -1 : 1 : off < 0 ? -1 : 1
  const go = (.58 + .24 * roll()) * share * g, side = out * (3.2 + speed * (.10 + .12 * Math.min(1, Math.abs(off)))) * share, up = (2.6 + speed * .085 + 1.6 * roll()) * share
  const rx = -car.fz, rz = car.fx
  h.bodies.go(body, car.vx * go + rx * side, up, car.vz * go + rz * side, rx * -speed * .5 * share + spread() * 2, spread() * 3, rz * -speed * .5 * share + spread() * 2)
}
function shiver(h: HeathToys, body: number, k: number, s: Stand) {
  const knock = h.bodies.knock(body)
  // The wobble is kept in the table itself: how far, since when.
  const big = Math.min(.20, knock * .011)
  if (big > .02 && big > wobble[body] * .7) { wobble[body] = big; since[body] = h.now; way[body] = roll() * 6.3 }
  const age = h.now - since[body], a = wobble[body] * Math.exp(-3.1 * age)
  if (a < .003) { if (wobble[body]) h.hard.act(h.slot(body), 0, 0); wobble[body] = 0 } else h.hard.act(h.slot(body), a, age, 0, way[body])
  void k; void s
}
const wobble = new Float32Array(512), since = new Float32Array(512), way = new Float32Array(512)

export const bales: ToyAct = {
  hard: ['bale-a', 'bale-b', 'haybale', 'clump-a', 'clump-b'],
  range: 330, levels: [17, 62],
  stand(h, s) {
    const slot = h.hard.take(model(s))
    s.slots.push(slot)
    const c = wrap(s, 0)
    h.hard.own(slot, c[0], c[1], c[2], 1)
  },
  whole(h, s) { h.hard.set(s.slots[0], h.frame(s, true, m).multiply(n.makeTranslation(0, radius - .05, 0))) },
  show(h, s, on, level) { h.hard.model(s.slots[0], model(s), level); h.hard.show(s.slots[0], on && s.at < 0) },
  hit(h, s, hit, car) {
    h.hard.show(s.slots[0], false)
    h.frame(s, true, m)
    if (loose(s)) {
      chaff(h, s.x, s.y + .7, s.z, car.vx, car.vz, s.y)
      for (let i = 0; i < (h.low ? 4 : 9); i++) {
        const big = i % 2 === 0, r = big ? .24 : .17, k = h.piece(s, big ? 'clump-a' : 'clump-b', { shape: Shape.Box, hx: r * 1.2, hy: r * .6, hz: r, bounce: .12, grip: .8, drag: .7, roll: 3, weight: .5 })
        h.hang(k, m, spread() * .5, .4 + roll() * .8, spread() * .4, spread() * 90, spread() * 90)
        const off = (h.bodies.x(k) - car.x) * -car.fz + (h.bodies.z(k) - car.z) * car.fx, go = .2 + .5 * roll()
        h.bodies.go(k, car.vx * go - car.fz * (off * 4 + spread() * 3), 3 + 5 * roll(), car.vz * go + car.fx * (off * 4 + spread() * 3), spread() * 9, spread() * 9, spread() * 9)
      }
      return
    }
    const k = h.piece(s, model(s), film), c = wrap(s, 0)
    h.hard.own(h.slot(k), c[0], c[1], c[2], 0)
    h.hang(k, m, 0, radius, 0)
    send(h, s, k, car, -s.dx, 1)
    wobble[k] = 0
    shiver(h, k, 0, s)
    wobble[k] = .20; since[k] = h.now; way[k] = 0
    for (let i = 0; i < (h.low ? 5 : 16); i++) h.flecks.add(Fleck.Clod, s.x + spread() * .5, s.y + .1, s.z + spread() * .5, car.vx * .3 * roll() + spread() * 3, 2 + 3 * roll(), car.vz * .3 * roll() + spread() * 3, .02 + .035 * roll(), 1.2 + roll(), s.y, .12, .085, .05)
  },
  tick(h, s) {
    if (s.at < 0 || loose(s)) return
    s.bodies.forEach((body, k) => shiver(h, body, k, s))
  },
}

export const pyramid: ToyAct = {
  hard: ['bale-a', 'bale-b'],
  room: toy => toy.size,
  range: 420, levels: [24, 78],
  stand(h, s) {
    for (let k = 0; k < s.toy.size; k++) {
      const slot = h.hard.take(model(s, k)), c = wrap(s, k)
      s.slots.push(slot)
      h.hard.own(slot, c[0], c[1], c[2], 1)
    }
  },
  whole(h, s) {
    stack(s.toy.size).forEach(([x, y], k) => {
      h.frame(s, true, m)
      h.hard.set(s.slots[k], m.multiply(n.makeTranslation(x, y - .05, .05 * Math.sin(k * 5.1))).multiply(n.makeRotationZ(k * 1.7)))
    })
  },
  show(h, s, on, level) { s.slots.forEach((slot, k) => { h.hard.model(slot, model(s, k), level); h.hard.show(slot, on && s.at < 0) }) },
  hit(h, s, hit, car) {
    h.frame(s, true, m)
    stack(s.toy.size).forEach(([x, y], k) => {
      h.hard.show(s.slots[k], false)
      const body = h.piece(s, model(s, k), film), c = wrap(s, k)
      h.hard.own(h.slot(body), c[0], c[1], c[2], 0)
      h.hang(body, m, x, y - .05, .05 * Math.sin(k * 5.1), k * 1.7 * 180 / Math.PI)
      const off = x - s.dx, low = y < radius * 1.5
      wobble[body] = 0
      if (Math.abs(off) < 1.5 && low) { send(h, s, body, car, off, 1); wobble[body] = .2; since[body] = h.now; way[body] = 0 }
      else {
        // What stood on top loses its footing.
        const share = Math.exp(-off * off / 5), go = (.16 + .16 * roll()) * share
        h.bodies.go(body, car.vx * go - car.fz * (off * 1.4 + spread()), (1.2 + 2.6 * roll()) * share, car.vz * go + car.fx * (off * 1.4 + spread()), spread() * 2, spread() * 2, spread() * 2)
      }
    })
    for (let i = 0; i < 6; i++) h.clouds.add(s.x + spread() * 1.5, s.y + .4, s.z + spread() * .8, car.vx * .2 + spread() * 2, .5 + roll(), car.vz * .2 + spread() * 2, .8 + .4 * roll(), .28, 1 + .5 * roll(), .55, .47, .34)
  },
  tick(h, s) { if (s.at >= 0) s.bodies.forEach((body, k) => shiver(h, body, k, s)) },
}
