import * as T from 'three'
import { Shape, State } from './toy-bodies'
import type { HeathToys, Stand, ToyAct } from './toy-heath'
import { Fleck, roll, spread } from './toy-flecks'

// Driftwood posts with sheep net between them. The car takes the nearest post
// with it, the net pulls the next one out, and that one the next: it opens like
// a zip to both sides. It lies where it fell until the race is over.

const posts = 6, m = new T.Matrix4(), ax = new T.Vector3(), ay = new T.Vector3(), az = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), ua = new T.Vector3(), ub = new T.Vector3(), q = new T.Quaternion()
/** Seconds from one post to the next. */
const zip = .075
const wood = { shape: Shape.Box, hx: .07, hy: .85, hz: .07, bounce: .3, grip: .6, drag: .25, roll: 1.8, weight: 1 } as const
interface Post { body: number, x: number, y: number, z: number, q: T.Quaternion, gone: boolean }
const rows = new WeakMap<Stand, Post[]>()
const across = (s: Stand, k: number) => (k / (posts - 1) - .5) * s.toy.width

function net(h: HeathToys, s: Stand) {
  const list = rows.get(s)!
  for (let k = 0; k < posts - 1; k++) {
    const p = list[k], o = list[k + 1]
    a.set(p.x, p.y, p.z); b.set(o.x, o.y, o.z)
    ua.set(0, 1, 0).applyQuaternion(p.q); ub.set(0, 1, 0).applyQuaternion(o.q)
    ax.subVectors(b, a)
    const long = ax.length() || 1
    // It gives a little, then it holds back.
    ax.multiplyScalar(Math.min(long, 1.35 * 2.8) / long / 2.8)
    ay.addVectors(ua, ub)
    if (ay.lengthSq() < .05) ay.set(0, .3, 0)
    ay.normalize()
    az.crossVectors(ax, ay).normalize()
    // The panel's foot is .35 below the middle of its posts.
    m.makeBasis(ax, ay, az).setPosition((a.x + b.x) / 2 - ay.x * .30, (a.y + b.y) / 2 - ay.y * .30 + (ay.y < .5 ? .03 : 0), (a.z + b.z) / 2 - ay.z * .30)
    h.soft!.set(s.cloth[k], m)
  }
}

export const fence: ToyAct = {
  hard: ['fence-post'], soft: ['fence-net'], cloth: () => posts - 1, room: () => posts, stays: true,
  range: 300, levels: [22, 70],
  stand(h, s) {
    for (let k = 0; k < posts; k++) s.slots.push(h.hard.take('fence-post'))
    for (let k = 1; k < posts; k++) s.cloth.push(h.soft!.take('fence-net'))
    rows.set(s, Array.from({ length: posts }, () => ({ body: -1, x: 0, y: 0, z: 0, q: new T.Quaternion(), gone: false })))
  },
  whole(h, s) {
    rows.get(s)!.forEach((p, k) => {
      const v = across(s, k)
      p.x = s.x - s.fz * v; p.z = s.z + s.fx * v; p.y = h.ground(p.x, p.z) + .50 + .05 * Math.sin(k * 3 + s.lot * 9)
      p.body = -1; p.gone = false
      p.q.setFromEuler(new T.Euler(.07 * Math.sin(k * 5 + s.lot * 20), k * 1.9 + s.lot * 6, .08 * Math.sin(k * 7 + s.lot * 31)))
      h.hard.set(s.slots[k], m.makeRotationFromQuaternion(p.q).setPosition(p.x, p.y, p.z))
    })
    net(h, s)
  },
  show(h, s, on, level) {
    rows.get(s)!.forEach((p, k) => { h.hard.model(s.slots[k], 'fence-post', level); h.hard.show(s.slots[k], on && p.body < 0) })
    for (const slot of s.cloth) { h.soft!.model(slot, 'fence-net', level); h.soft!.show(slot, on) }
  },
  hit(h, s) {
    for (let i = 0; i < 3; i++) h.clouds.add(s.x - s.fz * (s.dx + spread()), s.y + .4, s.z + s.fx * (s.dx + spread()), h.cars[s.hit!.seat].vx * .2, 1, h.cars[s.hit!.seat].vz * .2, .6, .22, .9, .5, .44, .34)
  },
  tick(h, s) {
    if (s.at < 0 || s.step > 1) return
    const list = rows.get(s)!, age = h.now - s.at, hit = s.hit!, car = h.cars[hit.seat], rx = -s.fz, rz = s.fx
    let moving = 0
    list.forEach((p, k) => {
      const off = across(s, k) - s.dx, far = Math.abs(off)
      if (!p.gone && age >= Math.max(0, far - 1.3) / 2.8 * zip) {
        p.gone = true
        // Torn out by the car, or by the net that the car has.
        const near = Math.exp(-Math.max(0, far - 1.2) * .42), go = (.30 + .42 * near + .1 * roll()) * Math.sqrt(hit.weight), pull = far < 1.3 ? (off < 0 ? -2.5 : 2.5) : -Math.sign(off) * (2 + hit.speed * .10) * near
        const i = h.piece(s, 'fence-post', wood)
        h.hard.show(s.slots[k], false)
        h.bodies.place(i, p.x, p.y, p.z, p.q.x, p.q.y, p.q.z, p.q.w)
        h.bodies.go(i, car.vx * go + rx * pull, 2.5 + 3.5 * near + 2 * roll(), car.vz * go + rz * pull, rx * -(3 + 5 * roll()) + spread() * 2, spread() * 3, rz * -(3 + 5 * roll()) + spread() * 2)
        p.body = i
        for (let j = 0; j < (h.low ? 4 : 14); j++) h.flecks.add(j % 3 ? Fleck.Clod : Fleck.Splinter, p.x + spread() * .1, p.y - .4, p.z + spread() * .1, car.vx * .3 * roll() + spread() * 3, 2 + 4 * roll(), car.vz * .3 * roll() + spread() * 3, .03 + .05 * roll(), 1.4 + roll(), p.y - .5, .16, .12, .075)
      }
      const i = p.body
      if (i < 0) { if (!p.gone) moving++; return }
      if (!s.bodies.includes(i)) return   // somebody else needed it
      if (h.bodies.state[i] === State.Live) moving++
      h.bodies.matrix(i, m)
      p.x = m.elements[12]; p.y = m.elements[13]; p.z = m.elements[14]
      p.q.copy(q.setFromRotationMatrix(m))
    })
    net(h, s)
    for (const slot of s.cloth) h.soft!.show(slot, s.on)
    if (moving || age < 1) return
    // All at rest: the posts lie there as things of their own, and the bodies are free for others.
    list.forEach((p, k) => {
      h.hard.set(s.slots[k], m.makeRotationFromQuaternion(p.q).setPosition(p.x, p.y, p.z))
      if (p.body >= 0 && s.bodies.includes(p.body)) h.drop(s, p.body)
      p.body = -1
      h.hard.show(s.slots[k], s.on)
    })
    s.step = 2
  },
}
