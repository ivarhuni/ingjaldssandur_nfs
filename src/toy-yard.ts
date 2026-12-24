import * as T from 'three'
import { Shape, type Shover } from './toy-bodies'
import { chaff } from './toy-bale'
import type { HeathToys, Stand, ToyAct } from './toy-heath'
import { Fleck, roll, spread } from './toy-flecks'

// What stands about a farm in groups and goes off like skittles: milk churns
// (full ones), oil drums in the colours of the festival, stacked like the tins
// at a fair, the big tubs from the harbour, and loose haystacks.

const m = new T.Matrix4(), n = new T.Matrix4(), up = new T.Matrix4().makeRotationX(-Math.PI / 2)
type Place = readonly [right: number, height: number, ahead: number, turn: number]

const tins = (row: number, pitch: number, tall: number): Place[] => {
  const out: Place[] = []
  for (let j = 0; j < row; j++) for (let i = 0; i < row - j; i++) out.push([(i - (row - j - 1) / 2) * pitch, tall * (j + .5), .03 * Math.sin(i * 9 + j * 5), i * 2.1 + j])
  return out
}
const paints = [[.80, .045, .012], [.035, .16, .55], [.92, .50, .012], [.70, .72, .70], [.05, .30, .12], [.80, .045, .012]] as const
const tubs = [[.055, .22, .46], [.72, .74, .73], [.86, .23, .035], [.055, .22, .46]] as const

interface Kind {
  model: string
  places(count: number): readonly Place[]
  body: { shape: 0 | 1 | 2, hx: number, hy: number, hz: number, bounce: number, grip: number, drag: number, roll: number, weight: number }
  upright: boolean
  paint?(k: number, s: Stand): readonly number[]
  burst(h: HeathToys, s: Stand, car: Shover): void
}

/** Whatever was in them. White is milk, clear is rain. */
function spill(h: HeathToys, s: Stand, car: Shover, tone: readonly [number, number, number], much: number, reach = 1) {
  for (let i = 0, k = (h.low ? 24 : 130) * much; i < k; i++) {
    const a = 6.283 * roll(), out = 1 + 4.5 * roll() * reach, go = .2 + .6 * roll()
    h.flecks.add(Fleck.Drop, s.x + s.dx * -s.fz + spread() * .8, s.y + .3 + .6 * roll(), s.z + s.dx * s.fx + spread() * .8, car.vx * go + Math.cos(a) * out, 2.5 + 6 * roll(), car.vz * go + Math.sin(a) * out, .02 + .055 * roll() * roll(), 1.4 + .8 * roll(), s.y, ...tone)
  }
  for (let i = 0, k = (h.low ? 3 : 9) * much; i < k; i++)
    h.clouds.add(s.x + spread() * .7, s.y + .6, s.z + spread() * .7, car.vx * (.2 + .4 * roll()) + spread() * 3, 2 + 3 * roll(), car.vz * (.2 + .4 * roll()) + spread() * 3, .5 + .4 * roll(), .42, .6 + .4 * roll(), ...tone)
}

const kinds: Record<'churn' | 'drum' | 'tub', Kind> = {
  churn: {
    model: 'churn', upright: true,
    places: count => count > 3 ? [[-.98, .405, .1, 0], [-.42, .405, -.25, 1], [.12, .405, .12, 2.2], [.66, .405, -.18, 3], [1.18, .405, .15, 4.4]] : [[-.5, .405, .05, 0], [.06, .405, -.2, 1.3], [.6, .405, .1, 2.9]],
    body: { shape: Shape.Drum, hx: .20, hy: .20, hz: .39, bounce: .42, grip: .42, drag: .05, roll: .22, weight: 1.05 },
    burst(h, s, car) { spill(h, s, car, [.93, .92, .87], 1) },
  },
  drum: {
    model: 'drum', upright: true,
    places: count => count > 3 ? tins(3, .66, .912) : tins(2, .66, .912),
    body: { shape: Shape.Drum, hx: .30, hy: .30, hz: .455, bounce: .36, grip: .40, drag: .05, roll: .16, weight: .95 },
    paint: (k, s) => paints[(k + s.toy.id) % paints.length],
    burst(h, s, car) { spill(h, s, car, [.40, .52, .56], .45) },
  },
  tub: {
    model: 'tub', upright: false,
    places: count => count > 3 ? [[-1.4, .40, 0, .06], [0, .40, .12, -.08], [1.4, .40, -.05, .1], [-.66, 1.20, .02, -.16]] : [[-.7, .40, 0, .06], [.68, .40, .08, -.1], [0, 1.20, 0, .2]],
    body: { shape: Shape.Box, hx: .60, hy: .39, hz: .48, bounce: .40, grip: .5, drag: .12, roll: .5, weight: 1 },
    paint: (k, s) => tubs[(k + s.toy.id) % tubs.length],
    burst(h, s, car) {
      // Ice and sea water from the harbour.
      spill(h, s, car, [.44, .56, .60], .8, 1.4)
      for (let i = 0; i < (h.low ? 12 : 60); i++) h.flecks.add(Fleck.Snow, s.x + spread(), s.y + .6 + roll(), s.z + spread(), car.vx * (.2 + .6 * roll()) + spread() * 5, 2 + 5 * roll(), car.vz * (.2 + .6 * roll()) + spread() * 5, .025 + .05 * roll(), 2 + 2 * roll(), s.y, .80, .90, .96)
    },
  },
}

function act(kind: Kind): ToyAct {
  const stand = (h: HeathToys, s: Stand, p: Place) => {
    // They lean as the ground does, and the lowest find their own bit of it.
    h.frame(s, true, m).multiply(n.makeTranslation(p[0], p[1] - .03, -p[2]))
    if (p[1] < .6) {
      const e = m.elements, x = s.x - s.fz * p[0] + s.fx * p[2], z = s.z + s.fx * p[0] + s.fz * p[2]
      e[13] += Math.max(-.14, Math.min(.14, h.ground(x, z) - s.y - s.slope * p[0] - s.climb * p[2]))
    }
    m.multiply(n.makeRotationY(p[3] + (kind.upright ? s.lot * 6 : 0)))
    if (kind.upright) m.multiply(up)
    return m
  }
  return {
    hard: [kind.model],
    room: toy => kind.places(toy.size).length,
    range: 260, levels: [17, 52],
    stand(h, s) {
      const places = kind.places(s.toy.size)
      places.forEach((_, k) => {
        const slot = h.hard.take(kind.model), c = kind.paint?.(k, s)
        s.slots.push(slot)
        if (c) h.hard.own(slot, c[0], c[1], c[2], 1)
      })
    },
    whole(h, s) { kind.places(s.toy.size).forEach((p, k) => h.hard.set(s.slots[k], stand(h, s, p))) },
    show(h, s, on, level) { for (const slot of s.slots) { h.hard.model(slot, kind.model, level); h.hard.show(slot, on && s.at < 0) } },
    hit(h, s, _hit, car) {
      const speed = Math.hypot(car.vx, car.vz), w = Math.sqrt(s.hit!.weight)
      kind.places(s.toy.size).forEach((p, k) => {
        h.hard.show(s.slots[k], false)
        const body = h.piece(s, kind.model, kind.body), c = kind.paint?.(k, s)
        if (c) h.hard.own(h.slot(body), c[0], c[1], c[2], 0)
        h.lay(body, stand(h, s, p))
        // The ones in the way are thrown, the others lose their footing.
        const off = p[0] - s.dx, fair = Math.exp(-off * off / 1.6), go = (.12 + (.46 + .4 * roll()) * fair) * w, side = (off < 0 ? -1 : 1) * (1 + 3.4 * Math.min(1, Math.abs(off)) + 2 * roll())
        h.bodies.go(body, car.vx * go - car.fz * side, (2 + speed * .085 + 3.4 * roll()) * (.45 + .6 * fair) + p[1] * 1.1, car.vz * go + car.fx * side,
          car.fz * speed * .22 * fair + spread() * 5, spread() * 4, -car.fx * speed * .22 * fair + spread() * 5)
      })
      kind.burst(h, s, car)
    },
  }
}
export const churns = act(kinds.churn), drums = act(kinds.drum), tubsOfFish = act(kinds.tub)

export const haystack: ToyAct = {
  hard: ['haystack', 'clump-a', 'clump-b'],
  range: 360, levels: [22, 70],
  stand(h, s) { s.slots.push(h.hard.take('haystack')) },
  whole(h, s) { const k = s.toy.size / 2; h.hard.set(s.slots[0], h.frame(s, false, m).multiply(n.makeRotationY(s.lot * 6)).multiply(n.makeScale(k, k, k))) },
  show(h, s, on, level) { h.hard.model(s.slots[0], 'haystack', level); h.hard.show(s.slots[0], on && s.at < 0) },
  hit(h, s, _hit, car) {
    const k = s.toy.size / 2
    h.hard.show(s.slots[0], false)
    chaff(h, s.x, s.y + .9 * k, s.z, car.vx, car.vz, s.y, 1.7 * k, 1.5 * k)
    h.frame(s, false, m)
    for (let i = 0; i < (h.low ? 6 : 18); i++) {
      const big = i % 3 !== 0, r = big ? .24 : .17, b = h.piece(s, big ? 'clump-a' : 'clump-b', { shape: Shape.Box, hx: r * 1.2, hy: r * .6, hz: r, bounce: .12, grip: .8, drag: .7, roll: 3, weight: .5 })
      const x = spread() * 1.2 * k, y = (.25 + 1.4 * roll()) * k
      h.hang(b, m, x, y, spread() * .9 * k, spread() * 90, spread() * 90)
      const off = x - s.dx, go = .14 + .5 * roll() * Math.exp(-off * off / 2)
      h.bodies.go(b, car.vx * go - car.fz * (off * 3 + spread() * 3), 2.5 + 5.5 * roll(), car.vz * go + car.fx * (off * 3 + spread() * 3), spread() * 9, spread() * 9, spread() * 9)
    }
  },
}
