import * as T from 'three'
import type { BallState } from './rough-run'
import { Shape, State } from './toy-bodies'
import type { HeathToys, Stand, ToyAct } from './toy-heath'
import { Fleck, roll, spread } from './toy-flecks'

// The giant football and the goals across the trail. Where the ball is, the
// race says (rough-run.ts); the picture lets it roll about its own middle,
// flatten where it lands and swell again. A goal answers with its flags, its
// net and two cannons full of straw.

const m = new T.Matrix4(), n = new T.Matrix4(), q = new T.Quaternion(), axis = new T.Vector3(), at = new T.Vector3()
interface Turn { x: number, z: number, y: number, vy: number, q: T.Quaternion, flat: number }
const turns = new WeakMap<Stand, Turn>()

function draw(h: HeathToys, s: Stand, x: number, floor: number, high: number, z: number, dt: number) {
  const r = s.toy.size / 2, t = turns.get(s)!, dx = x - t.x, dz = z - t.z, far = Math.hypot(dx, dz)
  // Put back in its place: it did not roll there.
  if (far > 0 && far < 6) t.q.premultiply(q.setFromAxisAngle(axis.set(dz / far, 0, -dx / far), far / r)).normalize()
  t.x = x; t.z = z
  if (dt > 0) {
    const vy = (high - t.y) / dt
    if (t.vy < -2.4 && vy > -.4) t.flat = Math.min(.30, -t.vy * .032)
    t.vy = vy; t.y = high
    t.flat *= Math.exp(-7 * dt)
  }
  const a = t.flat * Math.cos(Math.min(3, (1 - t.flat / .3) * 5)), k = 1 + .5 * a
  m.makeScale(k * r, (1 - a) * r, k * r).setPosition(x, floor + high + r * (1 - a) - .04, z).multiply(n.makeRotationFromQuaternion(t.q))
  h.hard.set(s.slots[0], m)
}

export const ball: ToyAct = {
  hard: ['ball'],
  range: 420, levels: [20, 70],
  stand(h, s) {
    s.slots.push(h.hard.take('ball'))
    turns.set(s, { x: s.x, z: s.z, y: 0, vy: 0, q: new T.Quaternion(), flat: 0 })
  },
  whole(h, s) { Object.assign(turns.get(s)!, { x: s.x, z: s.z, y: 0, vy: 0, flat: 0 }); turns.get(s)!.q.setFromEuler(new T.Euler(s.lot * 6, s.lot * 9, 0)); draw(h, s, s.x, s.y, 0, s.z, 0) },
  show(h, s, on, level) { h.hard.model(s.slots[0], 'ball', level); h.hard.show(s.slots[0], on) },
  hit(h, s, _hit, car) {
    const t = turns.get(s)!, floor = h.ground(t.x, t.z)
    t.flat = .26
    for (let i = 0; i < (h.low ? 8 : 26); i++) h.flecks.add(i % 3 ? Fleck.Clod : Fleck.Straw, t.x + spread() * .7, floor + .1, t.z + spread() * .7, car.vx * .4 * roll() + spread() * 4, 1.5 + 3.5 * roll(), car.vz * .4 * roll() + spread() * 4, .03 + .05 * roll(), 1.3 + roll(), floor, .16, .19, .06)
    if (h.told) return
    // Nobody says where it goes: it finds its own way.
    for (const b of s.bodies.splice(0)) h.bodies.free(b)
    const r = s.toy.size / 2, b = h.unseen(s, { shape: Shape.Ball, hx: r, hy: r, hz: r, bounce: .58, grip: .5, drag: .10, roll: .22, weight: 1.1 })
    h.bodies.place(b, t.x, floor + r + t.y, t.z, 0, 0, 0, 1)
    h.bodies.go(b, car.vx * 1.14, 3 + Math.hypot(car.vx, car.vz) * .05, car.vz * 1.14, 0, 0, 0)
  },
  tick(h, s, dt) {
    const state: BallState | undefined = h.balls?.find(b => b.toy === s.toy.id)
    if (state && h.told) {
      const f = h.track.at(state.s)
      at.copy(f.position).addScaledVector(f.right, state.x)
      draw(h, s, at.x, h.ground(at.x, at.z), state.y, at.z, dt)
      return
    }
    const b = s.bodies[0]
    if (b === undefined || h.bodies.state[b] === State.Free) { if (s.at >= 0) draw(h, s, turns.get(s)!.x, h.ground(turns.get(s)!.x, turns.get(s)!.z), 0, turns.get(s)!.z, dt); return }
    const x = h.bodies.x(b), z = h.bodies.z(b), floor = h.ground(x, z)
    draw(h, s, x, floor, Math.max(0, h.bodies.y(b) - floor - s.toy.size / 2), z, dt)
  },
}

const flags = [[.95, .10, .02], [.03, .34, .62], [.98, .56, .015]] as const
const confetti = [[1, .10, .02], [.05, .55, .85], [1, .60, .02], [.92, .94, .95]] as const
export const goal: ToyAct = {
  hard: ['goal'], soft: ['goal-net', 'flag'],
  cloth: () => 3,
  range: 420, levels: [34, 100],
  stand(h, s) {
    s.slots.push(h.hard.take('goal'))
    s.cloth.push(h.soft!.take('goal-net'), h.soft!.take('flag'), h.soft!.take('flag'))
    s.cloth.slice(1).forEach((c, k) => { const f = flags[(s.toy.id + k) % 3]; h.soft!.own(c, f[0], f[1], f[2]) })
  },
  whole(h, s) {
    h.frame(s, false, m)
    h.hard.set(s.slots[0], m); h.soft!.set(s.cloth[0], m)
    // Flags stand off with the wind, the same for all.
    for (let k = 0; k < 2; k++) h.soft!.set(s.cloth[1 + k], h.frame(s, false, m).multiply(n.makeTranslation(k ? 4.5 : -4.5, 3.62, 0)).multiply(n.makeRotationY(Math.atan2(h.wind.x * s.fx + h.wind.z * s.fz, h.wind.z * s.fx - h.wind.x * s.fz))))
    h.soft!.act(s.cloth[0], 0, 0)
  },
  show(h, s, on, level) {
    h.hard.model(s.slots[0], 'goal', level); h.hard.show(s.slots[0], on)
    s.cloth.forEach((c, k) => { h.soft!.model(c, k ? 'flag' : 'goal-net', level); h.soft!.show(c, on && !(k && level > 1)) })
  },
  hit(h, s, _hit, car) {
    // Straw, scraps of colour and golden sparks out of both posts, up and inwards.
    for (let side = -1; side < 2; side += 2) {
      const x = s.x - s.fz * 4.5 * side, z = s.z + s.fx * 4.5 * side
      for (let i = 0; i < (h.low ? 30 : 130); i++) {
        const c = confetti[i % 4], out = -side * (1 + 7 * roll()), up = 7 + 9 * roll(), kind = i % 5 === 0 ? Fleck.Spark : i % 2 ? Fleck.Petal : Fleck.Straw
        const tone = kind === Fleck.Spark ? [1, .64, .18] : kind === Fleck.Straw ? [.74, .50, .17] : c
        h.flecks.add(kind, x, s.y + 2.8, z, -s.fz * out + s.fx * (3 + 5 * roll()) + spread() * 2, up, s.fx * out + s.fz * (3 + 5 * roll()) + spread() * 2, kind === Fleck.Petal ? .06 + .05 * roll() : .05 + .08 * roll(), kind === Fleck.Spark ? .8 + .6 * roll() : 3 + 2.4 * roll(), s.y + .03, tone[0], tone[1], tone[2], kind === Fleck.Spark ? 1 : 0, .12 * roll())
      }
      for (let i = 0; i < 6; i++) h.clouds.add(x, s.y + 3, z, -s.fz * -side * (2 + 3 * roll()) + spread(), 4 + 4 * roll(), s.fx * -side * (2 + 3 * roll()) + spread(), .7 + .4 * roll(), .4, 1 + .5 * roll(), .84, .66, .34)
    }
    void car
  },
  tick(h, s) {
    if (!s.on) return
    const age = s.at < 0 ? 99 : h.now - s.at, gust = .5 + .2 * Math.sin(h.now * .7 + s.lot * 9)
    // The net bellies out and swings itself calm.
    const net = age < 5 ? 1.5 * Math.exp(-1.7 * age) * Math.cos(age * 6) : 0
    h.soft!.act(s.cloth[0], net, h.now, 0, -1)
    for (let k = 1; k < 3; k++) h.soft!.act(s.cloth[k], .28 + .18 * gust + (age < 3 ? .5 * (1 - age / 3) : 0), h.now * (age < 3 ? 1.5 : 1) + k * 1.7, 0, 1)
  },
}
