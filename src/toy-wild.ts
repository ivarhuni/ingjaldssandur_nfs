import * as T from 'three'
import { Shape } from './toy-bodies'
import type { HeathToys, Stand, ToyAct } from './toy-heath'
import { Fleck, roll, spread } from './toy-flecks'
import type { Toy } from './rough-plan'
import { snowTone } from './toy-surface'

// What grows and what marks the way: beds of lupins, buttercups and cotton
// grass, rows of mown hay, reeds on both banks of a ditch, the old boards
// before it and the two pennants beside a ramp. A car lays the plants flat
// where it goes, those beside it bow, and the air behind it is full of petals.

const m = new T.Matrix4(), n = new T.Matrix4()
const names = ['lupin', 'buttercup', 'cotton', 'windrow', 'powder'] as const
type Tile = readonly [ahead: number, right: number, turn: number, size: number]
const lot = (a: number, b: number) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x) }

/** Where the clumps of a bed stand. The same for everybody. */
export function bed(toy: Toy): Tile[] {
  const out: Tile[] = [], hl = toy.length / 2, hw = toy.width / 2
  if (toy.size === 3) {
    // Rows lie across the way, as the rake left them.
    const rows = Math.floor(toy.length / 3.5), many = Math.round(toy.width / 1.72)
    for (let i = 0; i < rows; i++) for (let j = 0; j < many; j++)
      out.push([(i - (rows - 1) / 2) * 3.5 + .22 * Math.sin(j * 1.3 + i * 2), (j - (many - 1) / 2) * 1.72, .16 * (lot(i, j) - .5), .92 + .2 * lot(j, i)])
    return out
  }
  const pitch = 1.42, rows = Math.floor(toy.length / pitch), many = Math.floor(toy.width / pitch)
  for (let i = 0; i < rows; i++) for (let j = 0; j < many; j++) {
    const u = (i - (rows - 1) / 2) * pitch + .7 * (lot(i, j + toy.id) - .5), v = (j - (many - 1) / 2) * pitch + .7 * (lot(j + 40, i + toy.id) - .5)
    // It frays out at its ends.
    if ((u / hl) ** 4 + (v / hw) ** 4 > .55 + .6 * lot(i + 9, j + 5)) continue
    out.push([u, v, 6.283 * lot(i + 3, j + 71), .82 + .42 * lot(i + 31, j + 17)])
  }
  return out
}
/** Reeds on the banks and in the water of a ditch, open in the middle where the way goes. */
export function banks(toy: Toy): Tile[] {
  const out: Tile[] = [], hw = toy.width / 2 - 2
  for (let v = -hw, k = 0; v <= hw; v += .95, k++) {
    const q = lot(k, toy.id)
    if (Math.abs(v) < 1.9 || q < .16) continue
    out.push([(k % 2 ? 1 : -1) * (q < .6 ? .55 + .5 * q : 1.35 + .5 * q), v + .4 * (lot(k + 5, toy.id) - .5), 6.283 * lot(k + 11, toy.id), .7 + .5 * lot(k + 23, toy.id)])
  }
  return out
}

interface Field { tiles: Tile[], x: Float32Array, z: Float32Array, press: Float32Array, floor: Float32Array, dx: Float32Array, dz: Float32Array, level: Int8Array, still: boolean }
const fields = new WeakMap<Stand, Field>()

function sow(h: HeathToys, s: Stand, tiles: Tile[], name: string) {
  const k = tiles.length, make = () => new Float32Array(k), tone = snowTone(h.light)
  fields.set(s, { tiles, x: make(), z: make(), press: make(), floor: make(), dx: make(), dz: make(), level: new Int8Array(k).fill(-1), still: false })
  tiles.forEach((_, i) => {
    const slot = h.soft!.take(name), g = .82 + .3 * lot(i, s.toy.id)
    s.cloth.push(slot)
    // Plants differ from clump to clump, snow is one white.
    if (name === 'powder') h.soft!.own(slot, .95 * tone[0], .95 * tone[1], .95 * tone[2])
    else h.soft!.own(slot, g * (1 + .1 * (lot(i, 7) - .5)), g, g * (1 + .16 * (lot(i, 13) - .5)))
  })
}
function settle(h: HeathToys, s: Stand) {
  // Deep snow lies in one quilt: each heap is broad and low and runs into the next.
  const f = fields.get(s)!, deep = s.toy.kind === 'flowers' && s.toy.size === 4, broad = deep ? 1.4 : 1, tall = deep ? .62 : 1
  f.tiles.forEach(([u, v, turn, size], i) => {
    const x = f.x[i] = s.x + s.fx * u - s.fz * v, z = f.z[i] = s.z + s.fz * u + s.fx * v
    const face = Math.atan2(-s.fx, -s.fz) + turn, sx = (h.ground(x + .5, z) - h.ground(x - .5, z)), sz = (h.ground(x, z + .5) - h.ground(x, z - .5))
    // On its own feet, and its foot on the ground.
    m.makeRotationY(face)
    const e = m.elements
    e[1] = e[0] * sx + e[2] * sz; e[9] = e[8] * sx + e[10] * sz
    m.multiply(n.makeScale(size * broad, size * tall, size * broad)).setPosition(x, h.ground(x, z) - .03, z)
    h.soft!.set(s.cloth[i], m)
    f.press[i] = f.floor[i] = 0
    f.dx[i] = h.wind.x; f.dz[i] = h.wind.z
  })
  f.still = false
}
function lean(h: HeathToys, s: Stand, f: Field, i: number) {
  // Which way, in the clump's own axes.
  const face = Math.atan2(-s.fx, -s.fz) + f.tiles[i][2], c = Math.cos(face), k = Math.sin(face)
  h.soft!.act(s.cloth[i], f.press[i], h.now + i * .37, f.dx[i] * c - f.dz[i] * k, f.dx[i] * k + f.dz[i] * c)
}
/** Presses, bows and rights itself. petals is called for every car that is in it, once a frame. */
function grow(h: HeathToys, s: Stand, dt: number, name: string, lies: number, close: number, petals?: (car: HeathToys['cars'][number], speed: number) => void) {
  const f = fields.get(s)!
  if (s.near > 95) { if (!f.still) { f.still = true; for (let i = 0; i < f.tiles.length; i++) { h.soft!.model(s.cloth[i], name, 2); f.level[i] = 2; lean(h, s, f, i) } } return }
  f.still = false
  const reach = Math.hypot(s.toy.length, s.toy.width) / 2 + 4, [a, b] = h.eyes
  if (dt > 0) for (let k = 0; k < h.vehicles.length; k++) {
    const c = h.cars[k], speed = Math.hypot(c.vx, c.vz), ox = c.x - s.x, oz = c.z - s.z
    if (ox * ox + oz * oz > reach * reach || c.y - h.ground(c.x, c.z) > .8) continue
    let into = false
    for (let i = 0; i < f.tiles.length; i++) {
      const dx = f.x[i] - c.x, dz = f.z[i] - c.z, u = dx * c.fx + dz * c.fz, v = -dx * c.fz + dz * c.fx, side = Math.abs(v)
      if (Math.abs(u) > c.long + .5 || side > c.wide + 1.7) continue
      if (side < c.wide + .30) {
        into = true
        f.press[i] = 1; f.floor[i] = lies
        f.dx[i] = c.fx - c.fz * v * .35; f.dz[i] = c.fz + c.fx * v * .35
      } else if (f.floor[i] < .1 && speed > 5) {
        // Blown aside.
        f.press[i] = Math.max(f.press[i], .46 * Math.min(1, speed / 30) * (1 - (side - c.wide - .3) / 1.5))
        const w = v < 0 ? -1 : 1
        f.dx[i] = c.fx * .6 - c.fz * w; f.dz[i] = c.fz * .6 + c.fx * w
      }
      const l = Math.hypot(f.dx[i], f.dz[i]) || 1
      f.dx[i] /= l; f.dz[i] /= l
    }
    if (into && speed > 3) petals?.(c, speed)
  }
  const back = 1 - Math.exp(-1.9 * dt)
  for (let i = 0; i < f.tiles.length; i++) {
    f.press[i] += (f.floor[i] - f.press[i]) * back
    const d = Math.min(Math.hypot(f.x[i] - a.x, f.z[i] - a.z), Math.hypot(f.x[i] - b.x, f.z[i] - b.z)), level = d < close && !h.low ? 0 : d < 34 * (h.low ? .4 : 1) ? 1 : 2
    if (level !== f.level[i]) { f.level[i] = level; h.soft!.model(s.cloth[i], name, level) }
    lean(h, s, f, i)
  }
}

const petal = [
  [[.13, .07, .52], [.24, .10, .56], [.50, .42, .82], [.09, .07, .42], [.62, .16, .36]],
  [[1, .60, .008], [1, .68, .02], [.92, .48, .004]],
  [[.95, .95, .90], [.90, .91, .88]],
  [[.60, .47, .22], [.50, .46, .20], [.42, .44, .16]],
  [[.82, .90, .98], [.86, .92, .98]],
] as const

export const flowers: ToyAct = {
  hard: [], soft: names, cloth: toy => bed(toy).length, room: () => 0,
  range: 380, levels: [20, 60],
  stand(h, s) { sow(h, s, bed(s.toy), names[s.toy.size]) },
  whole(h, s) { settle(h, s) },
  show(h, s, on) { for (const slot of s.cloth) h.soft!.show(slot, on) },
  hit() {},
  tick(h, s, dt) {
    if (!s.on) return
    const kind = s.toy.size, hay = kind === 3, snow = kind === 4
    grow(h, s, dt, names[kind], hay || snow ? .93 : .72, 9, (c, speed) => {
      const tones = petal[kind], many = speed * dt * (h.low ? 2.4 : snow ? 16 : hay ? 11 : 9)
      for (let k = many + roll(); k >= 1; k--) {
        const x = spread() * c.wide * 1.1, u = c.long * (.2 + roll()), go = .25 + .5 * roll(), t = tones[Math.floor(roll() * tones.length)], out = x * 1.6 + spread() * 2.4
        const fluff = kind === 2
        h.flecks.add(hay ? Fleck.Straw : snow ? Fleck.Snow : Fleck.Petal, c.x + c.fx * u - c.fz * x, c.y + .2 + .4 * roll(), c.z + c.fz * u + c.fx * x, c.vx * go - c.fz * out, 2 + (fluff ? 3 : 4.6) * roll(), c.vz * go + c.fx * out,
          hay ? .05 + .10 * roll() : snow ? .012 + .035 * roll() * roll() : fluff ? .018 + .03 * roll() : .024 + .034 * roll(), 2 + 2.6 * roll(), s.y + .03, t[0], t[1], t[2])
      }
      if (roll() < dt * (snow ? 50 : hay ? 34 : kind === 2 ? 16 : 7)) {
        const t = snow ? [.86, .92, .99] : hay ? [.70, .58, .34] : kind === 2 ? [.86, .86, .82] : [.55, .58, .34]
        h.clouds.add(c.x + spread(), c.y + .5, c.z + spread(), c.vx * .3 + spread() * 2, 1.2 + roll(), c.vz * .3 + spread() * 2, .6 + .5 * roll(), snow ? .5 : hay ? .42 : .20, .8 + .6 * roll(), t[0], t[1], t[2])
      }
    })
  },
}

export const ditch: ToyAct = {
  hard: ['boards'], soft: ['reed'], cloth: toy => banks(toy).length, room: () => 1,
  range: 300, levels: [26, 80],
  stand(h, s) {
    s.slots.push(h.hard.take('boards'))
    sow(h, s, banks(s.toy), 'reed')
    if (h.winter) s.cloth.forEach((slot, i) => { const g = .9 + .3 * lot(i, 3); h.soft!.own(slot, 1.25 * g, .95 * g, .75 * g) })
  },
  whole(h, s) {
    // Up the lip of dug-out turf, to its edge.
    const far = s.toy.length / 2 + 1.32, x = s.x - s.fx * far, z = s.z - s.fz * far, rise = (h.ground(x + .8 * s.fx, z + .8 * s.fz) - h.ground(x - .8 * s.fx, z - .8 * s.fz)) / 1.6, l = Math.hypot(1, rise)
    m.makeBasis(ax.set(-s.fz, 0, s.fx), ay.set(-s.fx * rise / l, 1 / l, -s.fz * rise / l), az.set(-s.fx / l, -rise / l, -s.fz / l)).setPosition(x, h.ground(x, z) - .055, z).multiply(n.makeScale(1, 1, .74))
    h.hard.set(s.slots[0], m)
    settle(h, s)
  },
  show(h, s, on, level) {
    h.hard.model(s.slots[0], 'boards', level); h.hard.show(s.slots[0], on)
    for (const slot of s.cloth) h.soft!.show(slot, on)
  },
  hit() {},
  tick(h, s, dt) { if (s.on) grow(h, s, dt, 'reed', .5, 11) },
}
const ax = new T.Vector3(), ay = new T.Vector3(), az = new T.Vector3()

const paints = [[.95, .10, .02], [.03, .34, .62], [.98, .56, .015]] as const
export const ramp: ToyAct = {
  hard: ['mark'], soft: ['flag'], cloth: () => 2, room: () => 2,
  range: 420, levels: [24, 90],
  stand(h, s) {
    for (let k = 0; k < 2; k++) {
      s.slots.push(h.hard.take('mark'))
      const slot = h.soft!.take('flag'), c = paints[s.toy.id % 3]
      s.cloth.push(slot)
      h.soft!.own(slot, c[0], c[1], c[2])
    }
  },
  whole(h, s) {
    for (let k = 0; k < 2; k++) {
      const [x, z] = foot(s, k), y = h.ground(x, z)
      h.hard.set(s.slots[k], m.makeTranslation(x, y, z))
      h.soft!.set(s.cloth[k], m.makeRotationY(Math.atan2(-h.wind.z, h.wind.x)).setPosition(x, y + 1.96, z))
    }
  },
  show(h, s, on, level) {
    for (let k = 0; k < 2; k++) {
      const stands = !(s.step & 1 << k)
      h.hard.model(s.slots[k], 'mark', level); h.hard.show(s.slots[k], on && stands)
      h.soft!.model(s.cloth[k], 'flag', level); h.soft!.show(s.cloth[k], on && stands)
    }
  },
  hit() {},
  tick(h, s) {
    if (!s.on || s.near > 160) return
    for (let k = 0; k < 2; k++) {
      if (s.step & 1 << k) continue
      const gust = .5 + .2 * Math.sin(h.now * .7 + s.lot * 9)
      h.soft!.act(s.cloth[k], .34 + .2 * gust, h.now * 1.1 + k * 1.7, 0, 1)
      if (s.near > 14) continue
      const [x, z] = foot(s, k)
      for (let i = 0; i < h.vehicles.length; i++) {
        const c = h.cars[i], dx = x - c.x, dz = z - c.z
        if (Math.abs(dx * c.fx + dz * c.fz) > c.long || Math.abs(-dx * c.fz + dz * c.fx) > c.wide + .1 || c.y - h.ground(x, z) > 2) continue
        // Wide of the ramp: the pole goes, and its flag with it.
        s.step |= 1 << k
        if (s.at < 0) h.stir(s, i)
        h.hard.show(s.slots[k], false); h.soft!.show(s.cloth[k], false)
        const b = h.piece(s, 'mark', { shape: Shape.Box, hx: .06, hy: 1.1, hz: .06, bounce: .4, grip: .5, drag: .15, roll: 1.4, weight: .8 })
        h.bodies.place(b, x, h.ground(x, z) + .1, z, 0, 0, 0, 1)
        h.bodies.go(b, c.vx * .7, 5, c.vz * .7, c.fz * 7, spread() * 3, -c.fx * 7)
        break
      }
    }
  },
}
function foot(s: Stand, k: number): readonly [number, number] {
  const u = s.toy.length / 2 - .5, v = (k ? 1 : -1) * (s.toy.width / 2 + .75)
  return [s.x + s.fx * u - s.fz * v, s.z + s.fz * u + s.fx * v]
}
