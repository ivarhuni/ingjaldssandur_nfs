import * as T from 'three'
import type { Herb } from './meadow-herbs'

// The flowers of the valley, modelled petal by petal at their own size, or a
// little over it: a real buttercup is a pixel wide where a car passes it.
// Colours are those of the plant itself, as a photograph of it in shade would
// show them. The fourth number of a colour says how much light a petal lets
// through.

export type P = readonly [number, number, number]
export const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: P): P => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

export class Sprig {
  private readonly at: number[] = []
  private readonly normals: number[] = []
  private readonly colours: number[] = []
  private readonly index: number[] = []
  private seed: number
  private scraps = 0
  /** plain: a third of the triangles, for a plant that is a finger's breadth on the screen. */
  constructor(seed: number, private readonly plain = false) { this.seed = seed }
  random() { return (this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0) / 4294967296 }
  between(a: number, b: number) { return a + (b - a) * this.random() }
  get triangles() { return this.index.length / 3 }

  corner(p: P, n: P, colour: number, light = 1, through = 0) {
    this.at.push(...p)
    // A fourth byte keeps the corners in step.
    this.normals.push(...n, 0)
    this.colours.push(...[colour >> 16 & 255, colour >> 8 & 255, colour & 255].map(c => Math.min(255, Math.round(c * light))), Math.round(255 * through))
    return this.at.length / 3 - 1
  }
  face(a: number, b: number, c: number) { this.index.push(a, b, c) }

  /** A thin round stalk with three sides. */
  stalk(from: P, to: P, r0: number, r1: number, colour: number, tip = colour) {
    if (this.plain) {
      // Two crossed slips that run out to a point: one of them is always seen.
      const way = unit(add(to, from, -1)), u = unit(cross(way, [.31, .2, .93])), v = cross(way, u), r = 1.5 * (r0 + r1) / 2
      for (const side of [u, v]) this.face(this.corner(add(from, side, r), v, colour, .7), this.corner(add(from, side, -r), v, colour, .7), this.corner(to, u, tip))
      return
    }
    const way = unit(add(to, from, -1)), u = unit(cross(way, [.31, .2, .93])), v = cross(way, u), k = this.at.length / 3
    for (const [p, r, c, l] of [[from, r0, colour, .55], [to, r1, tip, 1]] as const) for (let i = 0; i < 3; i++) {
      const a = i * 2.0944, n = add([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], v, Math.sin(a))
      this.corner(add(p, n, r), n, c, l)
    }
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; this.face(k + i, k + j, k + 3 + i); this.face(k + j, k + 3 + j, k + 3 + i) }
  }

  /** A leaf or a petal: a pointed or rounded blade that starts at p and runs along way. up is the side that sees the sky. */
  leaf(p: P, way: P, up: P, length: number, width: number, colour: number, { base = colour, bend = 0, round = .5, through = .5, light = 1 } = {}) {
    const d = unit(way), s = unit(cross(d, up)), n = unit(cross(s, d))
    const spot = (t: number, w: number): P => add(add(add(p, d, length * t), s, width * w * .5), n, bend * length * t * t + Math.abs(w) * width * .12)
    const tilt = (t: number, w: number): P => unit(add(add(n, d, -2 * bend * t), s, -w * .35))
    const a = this.corner(spot(0, 0), n, base, light * .8, through)
    if (this.plain) {
      const l = this.corner(spot(.7, -1.15), tilt(.7, -.8), colour, light * .96, through), r = this.corner(spot(.7, 1.15), tilt(.7, .8), colour, light * 1.03, through)
      this.face(a, r, l); this.face(l, r, this.corner(spot(1, 0), tilt(1, 0), colour, light * 1.08, through))
      return
    }
    const l1 = this.corner(spot(.45, -.86), tilt(.45, -1), colour, light * .94, through), r1 = this.corner(spot(.45, .86), tilt(.45, 1), colour, light, through)
    const l2 = this.corner(spot(.82, -1.1 * round), tilt(.82, -.6), colour, light, through), r2 = this.corner(spot(.82, 1.1 * round), tilt(.82, .6), colour, light * 1.05, through)
    const tip = this.corner(spot(1, 0), tilt(1, 0), colour, light * 1.08, through)
    this.face(a, r1, l1); this.face(l1, r1, l2); this.face(r1, r2, l2); this.face(l2, r2, tip)
  }

  /** A folded floret: two triangles that meet along a keel. */
  floret(p: P, way: P, up: P, length: number, width: number, colour: number, base: number, light: number) {
    const d = unit(way), s = unit(cross(d, up)), n = unit(cross(s, d))
    const foot = this.corner(p, n, base, light, .5), tip = this.corner(add(add(p, d, length), n, length * .22), n, colour, light * 1.06, .5)
    const l = this.corner(add(add(p, d, length * .55), s, -width * .5), unit(add(n, s, -.7)), colour, light * .92, .5), r = this.corner(add(add(p, d, length * .55), s, width * .5), unit(add(n, s, .7)), colour, light, .5)
    this.face(foot, tip, l); this.face(foot, r, tip)
  }

  /** A scrap of blossom: one small triangle that faces outward. */
  scrap(p: P, out: P, size: number, colour: number, light = 1, through = .5) {
    const n = unit(out), u = unit(cross(n, [this.random() - .5, this.random() - .5, this.random() - .5])), v = cross(n, u), k = this.at.length / 3
    if (this.plain) {
      if (this.scraps++ % 2) return
      size *= 1.42
    }
    for (let i = 0; i < 3; i++) this.corner(add(add(p, u, size * Math.cos(i * 2.0944)), v, size * Math.sin(i * 2.0944)), n, colour, light, through)
    this.face(k, k + 1, k + 2)
  }

  /** The button in the middle of a flower. */
  button(p: P, up: P, r: number, h: number, colour: number, sides = 6) {
    const n = unit(up), u = unit(cross(n, [.3, .1, .9])), v = cross(n, u), top = this.corner(add(p, n, h), n, colour, 1.12, .2), k = this.at.length / 3
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2, o = add([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], v, Math.sin(a))
      this.corner(add(p, o, r), unit(add(o, n, .6)), colour, .8, .2)
    }
    for (let i = 0; i < sides; i++) this.face(top, k + i, k + (i + 1) % sides)
  }

  /** Petals round a middle, all facing up. */
  flower(p: P, up: P, { petals, r, width, colour, base = colour, cup = .35, round = .6, middle, button = .22, twist = 0 }: { petals: number, r: number, width: number, colour: number, base?: number, cup?: number, round?: number, middle?: number, button?: number, twist?: number }) {
    const n = unit(up), u = unit(cross(n, [.3, .1, .9])), v = cross(n, u)
    if (this.plain && petals > 6) { width *= petals / 5; petals = 5 }
    for (let i = 0; i < petals; i++) {
      const a = i / petals * Math.PI * 2 + twist, o = add([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], v, Math.sin(a))
      this.leaf(add(p, o, r * .08), add(o, n, cup), n, r * this.between(.92, 1.06), width, colour, { base, round, bend: cup * -.25, through: .7, light: this.between(.92, 1.04) })
    }
    if (middle !== undefined) this.button(add(p, n, r * .05), n, r * button, r * button * .7, middle)
  }

  shape() {
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.at, 3))
    geometry.setAttribute('normal', new T.Int8BufferAttribute(this.normals.map(v => Math.round(v * 127)), 4, true))
    geometry.setAttribute('tint', new T.Uint8BufferAttribute(this.colours, 4, true))
    geometry.setIndex(this.index)
    return geometry
  }
}

export const polar = (a: number, r: number, y: number): P => [Math.cos(a) * r, y, Math.sin(a) * r]

/** A plant of each kind stands at the origin, in metres. rough is for a plant some way off. */
const models: Readonly<Record<Herb, (s: Sprig, rough: boolean) => void>> = {
  buttercup(s) {
    // One wiry stalk that forks, a glossy cup at the end of each branch, divided leaves at the foot.
    const fork: P = [.012, .17, -.01]
    s.stalk([0, -.02, 0], fork, .0034, .0028, 0x5d7a2c)
    for (let i = 0; i < 3; i++) {
      const a = i * 2.2 + .4, top = add(fork, polar(a, .045 + .02 * i, .17 - .045 * i))
      s.stalk(fork, top, .0024, .0019, 0x5d7a2c, 0x88a03a)
      s.flower(top, [Math.cos(a) * .35, 1, Math.sin(a) * .35], { petals: 5, r: .0215, width: .023, colour: 0xffd21a, base: 0xf0a800, cup: .55, round: .95, middle: 0xc9b01c, button: .3, twist: a })
    }
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + .9; s.leaf([0, .0, 0], polar(a, 1, .9), [0, 1, 0], s.between(.09, .14), .04, 0x587d2f, { base: 0x3a5522, bend: -.5, round: .7 }) }
  },
  dandelion(s) {
    for (let i = 0; i < 3; i++) {
      const a = i * 2.3 + .6, top = add(polar(a, .05, .11 + .05 * i), [0, 0, 0])
      s.stalk(polar(a, .008, -.02), top, .0034, .003, 0x8b9a55, 0xa7ad62)
      if (i === 1) {
        // One has gone to seed.
        for (let k = 0; k < 26; k++) { const y = 1 - 2 * (k + .5) / 26, r = Math.sqrt(1 - y * y), b = k * 2.39996, o: P = [Math.cos(b) * r, y, Math.sin(b) * r]; s.scrap(add(top, o, .021), o, .0085, 0xe9ebe4, 1, .9) }
        continue
      }
      const up: P = [Math.cos(a) * .3, 1, Math.sin(a) * .3]
      s.flower(top, up, { petals: 13, r: .025, width: .009, colour: 0xffc414, base: 0xe79a04, cup: .22, round: .9, twist: a })
      s.flower(add(top, unit(up), .003), up, { petals: 8, r: .015, width: .009, colour: 0xffd23a, base: 0xf0a800, cup: .7, round: .9, twist: a + .3 })
    }
    for (let i = 0; i < 7; i++) { const a = i * .92 + .2; s.leaf([0, .002, 0], polar(a, 1, .34), [0, 1, 0], s.between(.11, .17), .034, 0x527a2a, { base: 0x64762f, bend: -.2, round: .85 }) }
  },
  cranesbill(s) {
    const fork: P = [0, .24, .01]
    s.stalk([0, -.02, 0], fork, .0036, .003, 0x6a6a38)
    for (let i = 0; i < 4; i++) {
      const a = i * 1.65 + .3, top = add(fork, polar(a, .07 + .02 * (i % 2), .15 - .03 * i))
      s.stalk(fork, top, .0024, .0018, 0x6f6f3c, 0x7a6a50)
      s.flower(top, [Math.cos(a) * .7, 1, Math.sin(a) * .7], { petals: 5, r: .025, width: .025, colour: 0xa66ecb, base: 0xe6d3ec, cup: .3, round: 1, middle: 0xe6def0, button: .16, twist: a })
    }
    for (let i = 0; i < 4; i++) {
      // Hands of seven fingers.
      const a = i * 1.6 + 1, hand = polar(a, .09, .13 + .03 * (i % 3))
      s.stalk([0, 0, 0], hand, .0022, .0018, 0x5f7034)
      for (let k = -2; k <= 2; k++) s.leaf(hand, polar(a + k * .55, 1, .1), [0, 1, 0], .062 - .007 * Math.abs(k), .03, 0x4d7433, { base: 0x3a5a28, bend: -.3, round: .9 })
    }
  },
  bedstraw(s) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7, foot = polar(a, .02, -.01), top = polar(a + .3, .06 + .02 * (i % 2), .26 + .05 * (i % 3))
      s.stalk(foot, top, .0024, .0016, 0x6d7c34, 0xa6a63c)
      for (let k = 0; k < 15; k++) {
        const t = .42 + .58 * (k / 15), b = k * 2.4, r = .021 * (1.15 - t), p = add(add(foot, add(top, foot, -1), t), polar(b, r, 0))
        s.scrap(p, polar(b, 1, .9), .0088, k % 3 ? 0xeedf3e : 0xd8c62c, s.between(.85, 1.05), .6)
      }
      for (let k = 0; k < 5; k++) { const t = .1 + .07 * k; s.leaf(add(foot, add(top, foot, -1), t), polar(k * 2.1, 1, .5), [0, 1, 0], .024, .004, 0x5f7a34) }
    }
  },
  cotton(s) {
    for (let i = 0; i < 2; i++) {
      const a = i * 2.9 + .5, top = polar(a, .045, .29 + .06 * i)
      s.stalk(polar(a, .01, -.02), top, .0026, .0018, 0x7d8a44, 0x9a8a4c)
      // Three or four silken tails hang to leeward.
      for (let h = 0; h < 3; h++) {
        const b = a + h * 2.1, head = add(top, polar(b, .018, -.008 - .006 * h))
        for (let k = 0; k < 9; k++) { const c = b + (k - 4) * .5; s.leaf(head, polar(c, 1, s.between(-1.1, .5)), [0, 1, 0], s.between(.026, .044), .017, 0xf7f6ef, { base: 0xd9d2b8, bend: -.35, through: .95, light: s.between(.86, 1.04), round: .7 }) }
      }
    }
    for (let i = 0; i < 5; i++) s.leaf([0, -.01, 0], polar(i * 1.3, .4, 1), polar(i * 1.3 + 3.1, 1, .2), s.between(.16, .25), .006, 0x7f8c3e, { base: 0x55642c, bend: -.3 })
  },
  meadowsweet(s) {
    const top: P = [.02, .66, 0]
    s.stalk([0, -.02, 0], top, .005, .0032, 0x7a4b36, 0x74833c)
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1, r = i ? .055 : 0, puff = add(top, polar(a, r, i ? s.between(-.04, .03) : .05))
      s.stalk(add(top, [0, -.09, 0]), puff, .0022, .0014, 0x7d8a44, 0xb0ae6c)
      for (let k = 0; k < 15; k++) { const y = 1 - 1.5 * (k + .5) / 15, q = Math.sqrt(1 - y * y), b = k * 2.4 + i, o: P = [Math.cos(b) * q, y, Math.sin(b) * q]; s.scrap(add(puff, o, .031), o, .0125, k % 4 ? 0xf6eed0 : 0xe9dcae, s.between(.86, 1.05), .7) }
    }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.9 + .3, y = .12 + .13 * i, out = polar(a, .13, y + .06)
      s.stalk([0, y, 0], out, .002, .0015, 0x6a5a34)
      for (let k = 0; k < 5; k++) s.leaf(add([0, y, 0], add(out, [0, y, 0], -1), .4 + .15 * k), polar(a + (k % 2 ? 1.1 : -1.1) * (k < 4 ? 1 : 0), 1, .15), [0, 1, 0], .062, .032, 0x42672e, { base: 0x36552a, bend: -.25, round: .8 })
    }
  },
  sorrel(s) {
    for (let i = 0; i < 2; i++) {
      const a = i * 2.6, foot = polar(a, .012, -.02), top = polar(a + .5, .05, .42 - .07 * i)
      s.stalk(foot, top, .0026, .0014, 0x7c6a34, 0xa85a3c)
      for (let k = 0; k < 24; k++) { const t = .48 + .52 * k / 24, b = k * 2.4, p = add(add(foot, add(top, foot, -1), t), polar(b, .012 * (1.4 - t), 0)); s.scrap(p, polar(b, 1, .35), .0068, k % 3 ? 0xb25a3c : 0xc98452, s.between(.8, 1.05), .6) }
    }
    for (let i = 0; i < 5; i++) s.leaf([0, 0, 0], polar(i * 1.3, 1, 1.1), [0, 1, 0], s.between(.07, .12), .022, 0x5f8034, { base: 0x3f5a26, bend: -.4 })
  },
  clover(s) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.62, top = polar(a, .055 + .02 * (i % 2), .12 + .03 * (i % 3)), pink = i % 2 ? 0xd987b4 : 0xf0e4e2
      s.stalk(polar(a, .01, -.01), top, .0022, .0018, 0x66803a)
      for (let k = 0; k < 20; k++) { const y = 1 - 1.55 * (k + .5) / 20, q = Math.sqrt(1 - y * y), b = k * 2.4, o: P = [Math.cos(b) * q, y, Math.sin(b) * q]; s.scrap(add(top, o, .0125), add(o, [0, .3, 0]), .0068, pink, .74 + .3 * (k / 20), .6) }
    }
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + .5, hub = polar(a, .07, .055 + .02 * (i % 3)); for (let k = 0; k < 3; k++) s.leaf(hub, polar(a + k * 2.09, 1, .12), [0, 1, 0], .025, .024, 0x4e7d34, { base: 0x9bb67a, round: 1 }) }
  },
  lupine(s, rough) {
    for (let i = 0; i < (rough ? 2 : 3); i++) {
      const a = i * 2.3 + .4, foot = polar(a, .03, -.02), top = polar(a, .13 + .03 * i, .92 - .13 * i), way = add(top, foot, -1)
      s.stalk(foot, add(foot, way, .46), .0065, .005, 0x55722f, 0x6a7a3c)
      s.stalk(add(foot, way, .46), top, .005, .002, 0x6a6a4c, 0x6a64a0)
      const rows = rough ? 9 : 17, each = rough ? 3 : 6
      for (let k = 0; k < rows; k++) {
        const t = k / (rows - 1), wide = .036 * (1 - t) ** .55 + .006
        // Opened from below: pale flags at the foot, deep buds at the tip.
        for (let q = 0; q < each; q++) {
          const b = q / each * 6.2832 + k * .7, p = add(add(foot, way, .45 + .55 * t), polar(b, wide * .3, 0)), shade = s.between(.86, 1.08)
          if (rough) { s.scrap(add(p, polar(b, wide * .6, 0)), polar(b, 1, .3), wide * 1.05, t > .8 ? 0x5148a0 : q ? 0x6354c8 : 0x8f7fe0, shade, .5); continue }
          s.floret(p, polar(b, 1, .55 - .5 * t), [0, 1, 0], wide * 1.1, wide * .74, t > .82 ? 0x4b4590 : (k + q) % 5 ? 0x5f54bc : 0xa79bea, t < .5 ? 0xc9c0ee : 0x5548ac, shade)
        }
      }
    }
    for (let i = 0; i < (rough ? 4 : 8); i++) {
      // Leaves like the spokes of a wheel, each with a drop of dew in its hub.
      const a = i * 2.4, hub = polar(a, .10 + .13 * s.random(), .16 + .3 * (i / 8)), tilt: P = [Math.cos(a) * .4, 1, Math.sin(a) * .4], u = unit(cross(tilt, [.2, .1, .9])), v = unit(cross(tilt, u)), n = rough ? 6 : 9
      if (!rough) s.stalk([0, .02, 0], hub, .003, .0024, 0x5b7534)
      for (let k = 0; k < n; k++) { const b = k / n * 6.2832, o = add([u[0] * Math.cos(b), u[1] * Math.cos(b), u[2] * Math.cos(b)], v, Math.sin(b)); s.leaf(hub, add(o, unit(tilt), .22), tilt, s.between(.075, .1), rough ? .034 : .021, 0x5a8848, { base: 0x7ba05c, bend: -.12, round: .75, light: s.between(.85, 1.1) }) }
    }
  },
  angelica(s, rough) {
    const top: P = [.03, 1.12, .02]
    s.stalk([0, -.04, 0], [.01, .55, .01], .019, .015, 0x6f8a3c, 0x7a7a44)
    s.stalk([.01, .55, .01], top, .015, .008, 0x7a7a44, 0x86984c)
    const umbel = (p: P, up: P, r: number) => {
      const n = unit(up), u = unit(cross(n, [.3, .1, .9])), v = cross(n, u), rays = rough ? 9 : 17
      for (let k = 0; k < rays; k++) {
        const q = Math.sqrt((k + .5) / rays), b = k * 2.39996, o = add([u[0] * Math.cos(b), u[1] * Math.cos(b), u[2] * Math.cos(b)], v, Math.sin(b)), head = add(add(p, o, r * q), n, r * (.72 - .4 * q * q))
        if (!rough) s.stalk(p, head, .0022, .0014, 0x86984c, 0xa9b468)
        for (let c = 0; c < (rough ? 2 : 6); c++) { const f = unit(add(add(n, o, .5 * q), [s.random() - .5, 0, s.random() - .5], .9)); s.scrap(add(head, f, r * .10), f, r * (rough ? .22 : .105), c % 3 ? 0xdde5b2 : 0xbfcf86, s.between(.84, 1.06), .5) }
      }
    }
    umbel(top, [.1, 1, .05], .13)
    for (let i = 0; i < 3; i++) { const a = i * 2.2 + .8, y = .56 + .13 * i, tip = polar(a, .2, y + .28); s.stalk([.01, y, .01], tip, .008, .005, 0x7a7a44, 0x86984c); umbel(tip, [Math.cos(a) * .4, 1, Math.sin(a) * .4], .095) }
    for (let i = 0; i < (rough ? 4 : 6); i++) {
      const a = i * 1.35, y = .06 + .1 * i, tip = polar(a, .34 - .03 * i, y + .17)
      s.stalk([0, y, 0], tip, .007, .003, 0x7c8a48)
      for (let k = 0; k < (rough ? 3 : 5); k++) s.leaf(add([0, y, 0], add(tip, [0, y, 0], -1), rough ? .6 + .2 * k : .45 + .137 * k), polar(a + (k === (rough ? 2 : 4) ? 0 : k % 2 ? 1 : -1), 1, .1), [0, 1, 0], .17 - .015 * k, .085, 0x5c8a3a, { base: 0x4a7230, bend: -.22, round: .85, light: s.between(.88, 1.08) })
    }
  },
  mayweed(s) {
    const fork: P = [0, .1, 0]
    s.stalk([0, -.02, 0], fork, .0034, .003, 0x5e7a30)
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + .2, top = add(fork, polar(a, .07 + .015 * (i % 2), .15 - .03 * (i % 3)))
      s.stalk(fork, top, .0024, .002, 0x5e7a30, 0x7a9440)
      s.flower(top, [Math.cos(a) * .45, 1, Math.sin(a) * .45], { petals: 12, r: .027, width: .0105, colour: 0xfbfbf6, base: 0xe8ead8, cup: -.02, round: .85, middle: 0xf2b90c, button: .36, twist: a })
    }
    for (let i = 0; i < 16; i++) { const a = i * 2.4, y = .01 + .012 * i; s.leaf([0, y, 0], polar(a, 1, .5), [0, 1, 0], s.between(.05, .085), .0055, 0x4f7a34, { bend: .1 }) }
  },
  thyme(s) {
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, r = .028 * Math.sqrt(i + .3), foot = polar(a, r, -.01), top = polar(a, r * 1.15, .035 + .025 * s.random())
      s.stalk(foot, top, .0022, .0018, 0x6a3b3a, 0x7a4a52)
      for (let k = 0; k < 9; k++) { const y = 1 - 1.4 * (k + .5) / 9, q = Math.sqrt(1 - y * y), b = k * 2.4 + i, o: P = [Math.cos(b) * q, y, Math.sin(b) * q]; s.scrap(add(top, o, .0095), add(o, [0, .4, 0]), .0068, k % 3 ? 0xc05aa6 : 0xdc92c8, s.between(.82, 1.06), .6) }
      for (let k = 0; k < 4; k++) s.leaf(add(foot, [0, .008 * k, 0]), polar(a + k * 1.7, 1, .4), [0, 1, 0], .013, .008, 0x4c5f30)
    }
  },
  clock(s) {
    // A dandelion gone to seed: a ball of little parachutes that the light comes through.
    for (let i = 0; i < 3; i++) {
      const a = i * 2.2 + .5, top = polar(a, .055, .20 + .055 * i)
      s.stalk(polar(a, .008, -.02), top, .0034, .003, 0x8b9a55, 0xb0a878)
      s.scrap(top, [0, 1, 0], .012, 0x8a7a4c, .8, .2)
      for (let k = 0; k < 44; k++) { const y = 1 - 2 * (k + .5) / 44, r = Math.sqrt(1 - y * y), b = k * 2.39996, o: P = [Math.cos(b) * r, y, Math.sin(b) * r]; s.scrap(add(top, o, .031), o, .0115, k % 5 ? 0xf4f5ee : 0xd8d6c4, s.between(.9, 1.06), .95) }
    }
    for (let i = 0; i < 6; i++) { const a = i * 1.07 + .2; s.leaf([0, .002, 0], polar(a, 1, .30), [0, 1, 0], s.between(.11, .17), .034, 0x527a2a, { base: 0x64762f, bend: -.2, round: .85 }) }
  },
  campion(s) {
    // Lambagras: a cushion of moss as big as a saucer, pink all over.
    for (let k = 0; k < 46; k++) { const q = Math.sqrt((k + .5) / 46), b = k * 2.39996, o = polar(b, .085 * q, .040 * (1 - q * q) + .004); s.leaf(o, polar(b, .5 + q, 1), [0, 1, 0], s.between(.014, .024), .009, 0x587a34, { base: 0x3e5a28, round: .8 }) }
    for (let k = 0; k < 26; k++) {
      const q = Math.sqrt((k + .5) / 26), b = k * 2.39996 + .6, o = polar(b, .080 * q, .040 * (1 - q * q) + .017)
      s.flower(o, [Math.cos(b) * q * .8, 1, Math.sin(b) * q * .8], { petals: 5, r: .0088, width: .0085, colour: k % 4 ? 0xe573ab : 0xf0a3c8, base: 0xc94d8c, cup: .15, round: 1, twist: b })
    }
  },
  crowberry(s) {
    // Krækilyng, with a sprig of bilberry that has turned red already: dark mats, and black berries as big as peas.
    for (let i = 0; i < 13; i++) {
      const a = i * 2.39996, r = .05 + .17 * Math.sqrt(i / 13), tip = polar(a, r, .055 + .05 * s.random()), red = i % 5 === 3
      s.stalk(polar(a, r * .25, 0), tip, .0028, .0016, 0x5b3a28)
      for (let k = 0; k < 13; k++) { const t = .25 + .75 * k / 13, b = k * 2.4 + i, p = add(polar(a, r * .25, 0), add(tip, polar(a, r * .25, 0), -1), t); s.leaf(p, polar(b, 1, .8), [0, 1, 0], red ? .017 : .013, red ? .011 : .0052, red ? (k % 3 ? 0xb8452a : 0xd0762c) : (k % 4 ? 0x4c6430 : 0x6c8038), { base: red ? 0x7a3424 : 0x35491f, round: .7 }) }
      if (i % 2 === 0) for (let k = 0; k < 2; k++) { const at = add(tip, polar(a + 2 * k, .014, -.012 - .012 * k)); for (const o of [[1, .2, 0], [-.5, .2, .87], [-.5, .2, -.87], [0, 1, 0]] as P[]) s.scrap(add(at, unit(o), .004), unit(o), .0095, red ? 0x3b4a78 : 0x191a20, 1.1, .1) }
    }
  },
}

/** The model of one kind of plant, and how tall it is. */
export function plant(kind: Herb, rough = false) {
  const sprig = new Sprig(7000 + 97 * Object.keys(models).indexOf(kind), rough && kind !== 'lupine' && kind !== 'angelica')
  models[kind](sprig, rough)
  const geometry = sprig.shape()
  geometry.computeBoundingBox()
  return { geometry, height: geometry.boundingBox!.max.y, triangles: sprig.triangles }
}
