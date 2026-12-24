import * as T from 'three'
import type { Stand, HeathToys, ToyAct } from './toy-heath'
import { Shape } from './toy-bodies'
import { Fleck, roll, spread } from './toy-flecks'
import { toyModel } from './toy-models'

// The yellow gate at the start of a trail. For two frames its rails bend over
// the nose of the car, then they crack along the grain and fly: what was hit
// goes up and over, what still hung on a post swings out. The posts stay, and
// tremble. The golden shoe on top goes highest of all.

const rails = 5, parts = ['a', 'b', 'c'] as const
const names = [...Array.from({ length: rails }, (_, k) => parts.map(p => 'gate-rail-' + k + p)).flat(), 'gate-stile-0', 'gate-stile-1', 'gate-stile-2',
  'gate-brace-0a', 'gate-brace-0b', 'gate-brace-1a', 'gate-brace-1b']
/** Seconds the wood gives before it breaks. */
const gives = .05
const post = 2.70, top = 1.78
const m = new T.Matrix4(), n = new T.Matrix4(), lean = new T.Matrix4()
const wood = { shape: Shape.Box, bounce: .34, grip: .55, drag: .22, roll: 1.6 } as const

function posts(h: HeathToys, s: Stand, swing: number) {
  for (let k = 0; k < 2; k++) {
    h.frame(s, false, m)
    n.makeTranslation(k ? post : -post, 0, 0)
    if (swing) n.multiply(lean.makeRotationX(-swing)).multiply(lean.makeRotationZ((k ? -1 : 1) * swing * .4))
    h.hard.set(s.slots[1 + k], m.multiply(n))
  }
}

function crack(h: HeathToys, s: Stand) {
  const hit = s.hit!, car = h.cars[hit.seat], { speed } = hit, w = Math.sqrt(hit.weight), up = 4 + Math.min(4.6, speed * .085)
  const rx = -s.fz, rz = s.fx, vx = car.vx, vz = car.vz
  for (const body of s.bodies) {
    const right = (h.bodies.x(body) - s.x) * rx + (h.bodies.z(body) - s.z) * rz, off = right - s.dx, out = off < 0 ? -1 : 1, high = h.bodies.y(body) - s.y
    // Struck fairly: over the roof. At the ends: torn off its hinge and swung round it.
    const fair = Math.max(0, 1 - Math.max(0, Math.abs(off) - .9) / 1.6), go = (.24 + (.38 + .36 * roll()) * fair) * w
    // Over the roof and along with the car for a while, out of the way of the road ahead.
    const side = out * (1.6 + 5.2 * (1 - fair) + 3.2 * roll()), lift = up * (.55 + .75 * fair) * (.75 + .5 * roll()) + high * 1.1
    h.bodies.go(body, vx * go + rx * side, lift, vz * go + rz * side,
      rx * -(4 + 9 * roll()) * fair + spread() * 3, out * -(2 + 7 * roll()) * (1.3 - fair), rz * -(4 + 9 * roll()) * fair + spread() * 3)
  }
  const floor = s.y
  for (let i = 0, n = h.low ? 26 : 90; i < n; i++) {
    const x = s.dx + spread() * 1.7, y = .2 + 1.4 * roll(), kind = i % 3 ? Fleck.Splinter : Fleck.Flake, go = .25 + .55 * roll()
    const [r, g, b] = kind === Fleck.Flake ? [.86, .42, .012] : [.66, .43, .20]
    h.flecks.add(kind, s.x + rx * x, s.y + y, s.z + rz * x, vx * go + spread() * 4, 1.5 + 6.5 * roll(), vz * go + spread() * 4, kind === Fleck.Flake ? .022 + .03 * roll() : .04 + .12 * roll() * roll(), 1.6 + 2.6 * roll(), floor + .02, r, g, b)
  }
  for (let i = 0; i < 7; i++) h.clouds.add(s.x + rx * (s.dx + spread() * 1.3), s.y + .3 + .5 * roll(), s.z + rz * (s.dx + spread() * 1.3), vx * .22 + spread() * 2, .8 + 1.4 * roll(), vz * .22 + spread() * 2, .55 + .4 * roll(), .30, .9 + .5 * roll(), .62, .50, .36)
}

export const gate: ToyAct = {
  hard: ['gate', 'gate-post', 'shoe', ...names],
  room: () => 4,
  range: 420, levels: [26, 85],
  stand(h, s) {
    s.slots.push(h.hard.take('gate'), h.hard.take('gate-post'), h.hard.take('gate-post'), h.hard.take('shoe'))
  },
  whole(h, s) {
    h.hard.set(s.slots[0], h.frame(s, false, m))
    // Its shoe is as tall as the rails are high.
    h.hard.set(s.slots[3], m.multiply(n.makeTranslation(0, top, .07)).multiply(n.makeScale(1.12, 1.12, 1.12)))
    posts(h, s, 0)
  },
  show(h, s, on, level) {
    h.hard.model(s.slots[0], 'gate', level)
    h.hard.model(s.slots[1], 'gate-post', level); h.hard.model(s.slots[2], 'gate-post', level)
    h.hard.model(s.slots[3], 'shoe', level)
    h.hard.show(s.slots[0], on && s.at < 0); h.hard.show(s.slots[3], on && s.at < 0)
    h.hard.show(s.slots[1], on); h.hard.show(s.slots[2], on)
  },
  hit(h, s) {
    h.hard.show(s.slots[0], false); h.hard.show(s.slots[3], false)
    h.frame(s, false, m)
    for (const name of names) {
      const { half, home } = toyModel(name)!
      const i = h.piece(s, name, { ...wood, hx: half.x, hy: half.y, hz: half.z, weight: 1 })
      h.hang(i, m, home[0], home[1], home[2], home[3])
    }
    const { half } = toyModel('shoe')!
    const i = h.piece(s, 'shoe', { shape: Shape.Box, hx: half.x, hy: half.y, hz: half.z, bounce: .5, grip: .4, drag: .05, roll: .5, weight: .8 })
    h.hang(i, m, 0, top, .07)
  },
  tick(h, s) {
    if (s.at < 0) return
    const age = h.now - s.at
    if (s.step === 0) {
      if (age < gives) {
        // Drawn out over the bonnet, most where the nose is.
        const far = Math.min(1.5, s.hit!.speed * age)
        h.frame(s, false, m)
        s.bodies.forEach((body, k) => {
          const home = k < names.length ? toyModel(names[k])!.home : [0, top, .07, 0], off = home[0] - s.dx, bow = Math.exp(-off * off / 1.5)
          h.hang(body, m, home[0], home[1] + .12 * far * bow, home[2] - far * bow, home[3])
        })
        return
      }
      s.step = 1
      crack(h, s)
    }
    const swing = age < 2.4 ? .16 * Math.min(1, s.hit!.speed / 25) * Math.exp(-3.2 * age) * Math.cos(21 * age) : 0
    if (s.step === 1) { posts(h, s, swing); if (age > 2.4) s.step = 2 }
  },
}
