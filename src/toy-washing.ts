import * as T from 'three'
import type { Shover } from './toy-bodies'
import type { HeathToys, Stand, ToyAct } from './toy-heath'
import { Fleck, roll, spread } from './toy-flecks'

// Washing day. Everything on the line breathes with the wind. A car that goes
// through takes the lot along: pegs fly, sheets sail off and settle on the
// grass, and one thing stays on the roof, flapping, for ten seconds more.

/** What hangs where: right of the middle, on which of the two lines, and its colour if it is white. */
const week = [
  ['line-sheet', -3.85, -.4, [.93, .95, .94]], ['line-johns', -2.50, .4, null], ['line-stripes', -1.35, -.4, null], ['line-socks', -.20, .4, null],
  ['line-jumper', .55, -.4, null], ['line-sheet', 1.75, .4, [.98, .80, .30]], ['line-socks', 2.85, -.4, null], ['line-sheet', 3.80, .4, [.55, .80, .93]],
] as const
const high = 2.42, sag = (x: number) => -.16 * (1 - (x / 5) ** 2)
interface Cloth { x: number, y: number, z: number, vx: number, vy: number, vz: number, turn: number, tip: number, spin: number, rock: number, down: number, rider: boolean, free: boolean }
const white = [1, 1, 1] as const, straight = new T.Vector3(1, 1, 1)
const wardrobe = new WeakMap<Stand, Cloth[]>()
const m = new T.Matrix4(), n = new T.Matrix4(), e = new T.Euler()

function hung(h: HeathToys, s: Stand, k: number, sway = 0) {
  const [, x, z] = week[k]
  h.frame(s, false, m).multiply(n.makeTranslation(x, high + sag(x) - .02, z))
  if (sway) m.multiply(n.makeRotationX(sway))
  h.soft!.set(s.cloth[k], m)
}

function tear(h: HeathToys, s: Stand, car: Shover) {
  const list = wardrobe.get(s)!, speed = Math.hypot(car.vx, car.vz)
  // The red johns always come along for the ride, wherever on the line they hung.
  const rider = week.findIndex(([name]) => name === 'line-johns')
  week.forEach(([, x, z], k) => {
    const c = list[k], off = x - s.dx, fair = Math.exp(-off * off / 6), wx = s.x - s.fz * x - s.fx * z, wz = s.z + s.fx * x - s.fz * z
    c.free = true; c.rider = k === rider
    const tone = week[k][3] ?? white
    h.soft!.own(s.cloth[k], tone[0], tone[1], tone[2], 0)
    c.x = wx; c.y = s.y + s.slope * x + high + sag(x); c.z = wz
    // The car takes them along: they sail ahead of it, low enough to be seen, out to the sides, and come down where they like.
    const go = .10 + fair * (1.04 + .30 * roll()), out = (off < 0 ? -1 : 1) * (2 + 5 * roll()) * fair + off * 1.7
    c.vx = car.vx * go - car.fz * out; c.vz = car.vz * go + car.fx * out; c.vy = 1.2 + (1.6 + speed * .05) * fair * (.6 + .6 * roll())
    c.turn = Math.atan2(-s.fx, -s.fz); c.tip = 0; c.spin = spread() * 3; c.rock = roll() * 6; c.down = 0
    // Its pegs.
    for (let i = 0; i < 4; i++) h.flecks.add(Fleck.Splinter, wx, c.y, wz, c.vx * .6 + spread() * 3, 2 + 4 * roll(), c.vz * .6 + spread() * 3, .045, 2.6, s.y, .70, .50, .26)
  })
}

export const washing: ToyAct = {
  hard: ['line-poles'], soft: ['line-sheet', 'line-stripes', 'line-jumper', 'line-johns', 'line-socks'],
  cloth: () => week.length,
  range: 330, levels: [24, 70],
  stand(h, s) {
    s.slots.push(h.hard.take('line-poles'))
    wardrobe.set(s, week.map(() => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, turn: 0, tip: 0, spin: 0, rock: 0, down: 0, rider: false, free: false })))
    for (const [name, , , tone] of week) {
      const slot = h.soft!.take(name)
      s.cloth.push(slot)
      if (tone) h.soft!.own(slot, tone[0], tone[1], tone[2])
    }
  },
  whole(h, s) {
    h.hard.set(s.slots[0], h.frame(s, false, m))
    for (const [k, c] of wardrobe.get(s)!.entries()) { const tone = week[k][3] ?? white; c.free = c.rider = false; h.soft!.own(s.cloth[k], tone[0], tone[1], tone[2]); hung(h, s, k) }
  },
  show(h, s, on, level) {
    h.hard.model(s.slots[0], 'line-poles', level); h.hard.show(s.slots[0], on)
    s.cloth.forEach((slot, k) => { h.soft!.model(slot, week[k][0], level); h.soft!.show(slot, on || wardrobe.get(s)![k].rider) })
  },
  hit(h, s, _hit, car) { tear(h, s, car) },
  tick(h, s, dt) {
    const list = wardrobe.get(s)!, { wind } = h, gone = s.at < 0 ? 9 : h.now - s.at
    // The poles nod after the car, and calm down.
    if (gone < 4.2) h.hard.set(s.slots[0], h.frame(s, false, m).multiply(n.makeRotationX(gone > 4 ? 0 : -.24 * Math.sin(gone * 9) * Math.exp(-1.3 * gone))))
    // The wind in the thing's own axes: right, and back.
    const wr = wind.x * -s.fz + wind.z * s.fx, wb = -(wind.x * s.fx + wind.z * s.fz)
    list.forEach((c, k) => {
      const slot = s.cloth[k]
      if (!c.free) {
        if (!s.on) return
        const gust = .42 + .26 * Math.sin(h.now * .83 + s.lot * 7) + .16 * Math.sin(h.now * 2.1 + k)
        h.soft!.act(slot, gust, h.now + k * 1.37, wr * .35, wb)
        return
      }
      const age = h.now - s.at
      if (c.rider && s.hit) {
        const root = h.vehicles[s.hit.seat]?.root, car = h.cars[s.hit.seat]
        if (root && age < 10) {
          // Caught at the back of the roof by its waist, and up it stands in the wind behind the car, kicking.
          const speed = Math.min(1, Math.hypot(car.vx, car.vz) / 30), up = speed * (1.02 + .16 * Math.sin(h.now * 6.1) + .08 * Math.sin(h.now * 15.7)), side = s.lot < .5 ? -1 : 1
          const came = Math.min(1, age / .4), late = 1 - came * came * (3 - 2 * came)
          m.compose(root.position, root.quaternion, straight).multiply(n.makeTranslation(side * car.wide * .42, car.high + .04, car.long * .40)).multiply(n.makeRotationFromEuler(e.set(-1.42 - up, .30 * Math.sin(h.now * 4.7) * speed, side * .22 + .16 * Math.sin(h.now * 7.9) * speed, 'YXZ')))
          if (late > 0) {
            // It is whipped off the line and catches the car up.
            const [, x, z] = week[k], el = m.elements
            el[12] += (s.x - s.fz * x - s.fx * z + car.vx * age - el[12]) * late; el[13] += (s.y + s.slope * x + high + 1.2 * came - el[13]) * late; el[14] += (s.z + s.fx * x - s.fz * z + car.vz * age - el[14]) * late
          }
          h.soft!.set(slot, m)
          h.soft!.act(slot, .12 + .22 * speed, h.now * 2.3, .5 * Math.sin(h.now * 8.3), -.6)
          h.soft!.show(slot, true)
          c.x = m.elements[12]; c.y = m.elements[13]; c.z = m.elements[14]
          return
        }
        if (root) { c.rider = false; c.vx = car.vx * .7; c.vz = car.vz * .7; c.vy = 4; c.down = 0 }
      }
      if (dt <= 0 || c.down > 1) return
      // A sheet falls slowly and slides about on the air.
      const floor = h.ground(c.x, c.z) + .07, slow = Math.exp(-(age < .7 ? .35 : 1.1) * dt), still = c.y > floor
      c.vx = c.vx * slow + (wind.x * 1.6 + Math.sin(h.now * 2.7 + c.rock) * 2.2) * dt; c.vz = c.vz * slow + (wind.z * 1.6 + Math.cos(h.now * 2.3 + c.rock) * 2.2) * dt
      c.vy = (c.vy - 4.4 * dt) * Math.exp(-1.7 * dt)
      if (still) {
        c.x += c.vx * dt; c.y = Math.max(floor, c.y + c.vy * dt); c.z += c.vz * dt
        c.turn += c.spin * dt * .6
        c.tip += (-1.1 + .7 * Math.sin(h.now * 3.1 + c.rock) - c.tip) * (1 - Math.exp(-3 * dt))
      } else {
        // Lies down flat.
        c.down += dt * 1.6
        c.tip += (-1.555 - c.tip) * Math.min(1, dt * 7)
      }
      h.soft!.set(slot, m.makeRotationFromEuler(e.set(c.tip, c.turn, 0, 'YXZ')).setPosition(c.x, c.y, c.z))
      h.soft!.act(slot, still ? .5 : Math.max(0, .5 - c.down), h.now * 1.7 + k, Math.sin(h.now + k) * .5, .6)
    })
  },
}
