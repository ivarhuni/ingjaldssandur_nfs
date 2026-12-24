import * as T from 'three'
import { bakeShade, look, Solid, type V } from './solid-kit'

// Who sits on the bikes: helmet with a peak and goggles, neck brace, jersey, body
// armour, gloves, knee guards and boots with buckles. Metres above the soles, facing
// +z, the left hand on +x, arms and legs hanging straight down, as in cast-kit.

export const joints = ['pelvis', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'] as const
export type Joint = typeof joints[number]
export interface Body {
  hip: V, knee: number, ankle: number
  waist: number, neck: number, shoulder: V
  upper: number, lower: number
  /** Head and helmet, and how stout. */
  skull: number, girth: number
}
export const grown: Body = { hip: [.095, .90, 0], knee: .485, ankle: .10, waist: 1.03, neck: 1.50, shoulder: [.185, 1.425, 0], upper: .275, lower: .25, skull: 1, girth: 1 }
export const small: Body = { hip: [.064, .53, 0], knee: .295, ankle: .068, waist: .615, neck: .905, shoulder: [.116, .855, 0], upper: .158, lower: .145, skull: .90, girth: .67 }
export type Crown = 'puffin' | 'cap' | 'ram' | 'comb' | 'cod' | 'cow' | 'crown' | 'bucket' | 'prop' | 'mohawk'

const jersey = look(0xffffff, .82, 0, 1), panel = look(0xffffff, .78, 0, 2), cream = look(0xe9e6dd, .8), dark = look(0x15171c, .8), rubber = look(0x101114, .7), shell = look(0xffffff, .16, 0, 1), stripe = look(0xffffff, .16, 0, 2), plate = look(0xf0f1ef, .34), black = look(0x121317, .4), steel = look(0xaab0b6, .3, .9), glass = look(0x3b1c08, .07, .9), leather = look(0xd8d5cc, .5)
const index = (j: Joint) => joints.indexOf(j)
const over = (a: Joint, b: Joint, from: number, to: number) => (_x: number, y: number) => { const t = Math.max(0, Math.min(1, (y - from) / (to - from))), w = t * t * (3 - 2 * t); return [[index(a), 1 - w], [index(b), w]] as const }
const only = (j: Joint) => () => [[index(j), 1]] as const

export function rest(b: Body): Record<Joint, V> {
  const [hx, hy] = b.hip, [sx, sy, sz] = b.shoulder, side = (s: number) => ({ arm: [s * sx, sy, sz] as V, fore: [s * sx, sy - b.upper, sz] as V, hand: [s * sx, sy - b.upper - b.lower, sz] as V, leg: [s * hx, hy, 0] as V, shin: [s * hx, b.knee, 0] as V, foot: [s * hx, b.ankle, 0] as V })
  const l = side(1), r = side(-1)
  return { pelvis: [0, hy, 0], chest: [0, b.waist, 0], head: [0, b.neck, 0], armL: l.arm, foreL: l.fore, handL: l.hand, armR: r.arm, foreR: r.fore, handR: r.hand, legL: l.leg, shinL: l.shin, footL: l.foot, legR: r.leg, shinR: r.shin, footR: r.foot }
}

/** Everything but what stands on the helmet. */
export function riderGeometry(b: Body, crown: Crown) {
  const g = new Solid(), k = b.girth, [hx, hy] = b.hip, [sx, sy] = b.shoulder, torso = b.neck - hy
  const up = (t: number) => hy + torso * t
  // Hips and belt.
  g.bind = only('pelvis')
  g.loft(dark, [[hy - .085 * k, .07 * k, .085 * k], [hy - .03 * k, .158 * k, .122 * k], [hy + .06 * k, .160 * k, .118 * k], [b.waist + .012 * k, .146 * k, .108 * k]], { sides: 20 })
  g.loft(panel, [[b.waist - .030 * k, .1545 * k, .1135 * k], [b.waist + .004 * k, .1545 * k, .1135 * k]], { sides: 20, rows: 1 })
  // Jersey: loose over the belt, square at the shoulders, with a yoke in the second colour.
  g.bind = over('pelvis', 'chest', b.waist - .04 * k, b.waist + .10 * k)
  const body: [number, number, number, number, number][] = [[b.waist - .02 * k, .164 * k, .122 * k, 0, 0], [up(.32), .165 * k, .124 * k, 0, 0], [up(.55), .182 * k, .132 * k, 0, 0], [up(.75), .196 * k, .134 * k, 0, 0], [up(.88), .182 * k, .118 * k, 0, 0], [up(.96), .118 * k, .092 * k, 0, 0], [up(1.02), .068 * k, .068 * k, 0, 0]]
  const cloth = (q: number, y: number) => .012 * Math.sin(q * 5 + y * 21) * Math.max(0, 1 - (y - b.waist) / (.35 * torso))
  const surface = g.loft(jersey, body, { sides: 28, rows: 22, square: .84, bulge: cloth })
  const span = up(1.02) - (b.waist - .02 * k), of = (y: number) => (y - b.waist + .02 * k) / span
  const lift = (u: number, v: number, by: number): V => { const p = surface(u, v), l = Math.hypot(p[0], p[2]) || 1; return [p[0] * (1 + by / l), p[1], p[2] * (1 + by / l)] }
  g.grid(panel, 28, 5, (u, v) => lift(u, of(up(.80)) + (of(up(.985)) - of(up(.80))) * v, .0025 * k), { closed: true })
  for (const s of [0, .5]) g.grid(cream, 8, 16, (u, v) => lift(s + .21 + .08 * u, of(up(.30 + .48 * v)), .0045 * k))
  // The print on the back.
  g.grid(jersey, 14, 12, (u, v) => lift(.31 + .38 * u, of(up(.30 + .50 * v)), .003 * k), { uv: (u, v) => [u, v, 2] })
  // Chest guard and the shield on the back of the shoulders.
  g.bind = only('chest')
  g.sheet(plate, 10, 8, (u, v) => { const w = .36 - .10 * Math.abs(v - .4), p = lift((1 + (u - .5) * w * .72) % 1, of(up(.50 + .36 * v)), .012 * k); return p }, .008 * k, black)
  g.sheet(panel, 6, 2, (u, v) => lift((1 + (u - .5) * .17) % 1, of(up(.60 + .10 * v)), .0145 * k), .003 * k, black)
  // Neck brace.
  g.bind = over('chest', 'head', b.neck + .03 * k, b.neck + .12 * k)
  g.tube(black, Array.from({ length: 13 }, (_, i): V => { const q = i / 12 * 2 * Math.PI; return [.102 * k * Math.sin(q), up(.975) + .012 * k * Math.cos(q), .100 * k * Math.cos(q)] }), [.024 * k, .017 * k].length ? () => [.024 * k, .016 * k] : .02, { sides: 8, steps: 36, caps: false })
  g.loft(dark, [[up(.93), .066 * k, .066 * k], [b.neck + .13 * b.skull, .064 * k, .068 * k]], { sides: 12 })

  for (const s of [1, -1] as const) {
    const L = s > 0 ? 'L' as const : 'R' as const, arm = `arm${L}` as Joint, fore = `fore${L}` as Joint, hand = `hand${L}` as Joint, leg = `leg${L}` as Joint, shin = `shin${L}` as Joint, foot = `foot${L}` as Joint
    const x = s * sx, elbow = sy - b.upper, wrist = elbow - b.lower
    // Sleeve.
    g.bind = (_x, y) => { const e = over(fore, arm, elbow - .035 * k, elbow + .035 * k)(_x, y), c = Math.max(0, Math.min(1, (y - sy + .02 * k) / (.06 * k))) * .55; return y > sy - .02 * k ? [[index(arm), 1 - c], [index('chest'), c]] : e }
    g.loft(jersey, [[wrist + .012 * k, .034 * k, .036 * k, x, 0], [wrist + .10 * k, .046 * k, .048 * k, x, 0], [elbow, .053 * k, .055 * k, x, -.003 * k], [elbow + .13 * k, .061 * k, .065 * k, x, 0], [sy - .02 * k, .069 * k, .077 * k, x - s * .006 * k, 0], [sy + .035 * k, .052 * k, .064 * k, x - s * .022 * k, 0], [sy + .052 * k, .018 * k, .025 * k, x - s * .036 * k, 0]], { sides: 14, rows: 26, bulge: (q, y) => .035 * Math.sin(y * 95 / k + q) * Math.exp(-(((y - elbow) / (.06 * k)) ** 2)) })
    g.loft(panel, [[wrist + .03 * k, .0385 * k, .0405 * k, x, 0], [wrist + .095 * k, .0480 * k, .0500 * k, x, 0]], { sides: 14, rows: 2 })
    // Elbow cup.
    g.bind = only(fore)
    g.sheet(black, 6, 6, (u, v) => { const q = Math.PI + (u - .5) * 2.0, r = .0605 * k * (1 - .16 * (2 * v - 1) ** 2); return [x + r * Math.sin(q), elbow - .070 * k + .082 * k * v, r * 1.05 * Math.cos(q)] }, .004 * k)
    // Glove: cuff, back of the hand, four fingers, a thumb.
    g.bind = only(hand)
    g.loft(panel, [[wrist - .015 * k, .038 * k, .040 * k, x, 0], [wrist + .022 * k, .039 * k, .042 * k, x, 0]], { sides: 12, rows: 2, cap: true })
    const h = 1.0 * k + .12 * (1 - k), palm = wrist - .055 * h
    g.ball(rubber, [x, palm, .004 * h], [.026 * h, .050 * h, .047 * h], 12, 8)
    g.sheet(panel, 4, 4, (u, v) => { const q = (s > 0 ? 1 : -1) * (.5 * Math.PI + (u - .5) * 1.5 * s), r = .0285 * h; return [x + r * Math.sin(q), palm - .032 * h + .064 * h * v, .004 * h + .050 * h * Math.cos(q)] }, .004 * h, black)
    for (let i = 0; i < 4; i++) {
      const z = (.034 - .0215 * i) * h, long = [.92, 1, .96, .8][i] * h
      g.tube(i % 2 ? rubber : dark, [[x + s * .004 * h, palm - .040 * h, z], [x + s * .002 * h, palm - .072 * h * long / h, z], [x - s * .026 * h, palm - .088 * long, z], [x - s * .046 * h, palm - .068 * long, z]], () => [.0118 * h, .0118 * h], { sides: 7, steps: 7 })
    }
    g.tube(rubber, [[x - s * .012 * h, palm + .012 * h, .040 * h], [x - s * .034 * h, palm - .022 * h, .052 * h], [x - s * .046 * h, palm - .048 * h, .040 * h]], () => [.0125 * h, .0125 * h], { sides: 7, steps: 6 })

    // Trousers: a panel down the outside, stretch over the knee.
    const X = s * hx
    g.bind = (_x, y) => y > b.knee + .1 * k ? over(leg, 'pelvis', hy - .05 * k, hy + .06 * k)(_x, y) : over(shin, leg, b.knee - .04 * k, b.knee + .05 * k)(_x, y)
    const thigh: [number, number, number, number, number][] = [[b.knee - .12 * k, .058 * k, .064 * k, X, -.004 * k], [b.knee, .068 * k, .073 * k, X, .004 * k], [b.knee + .12 * k, .074 * k, .080 * k, X, .004 * k], [hy - .10 * k, .086 * k, .096 * k, X, 0], [hy - .01 * k, .080 * k, .104 * k, X - s * .008 * k, -.004 * k], [hy + .045 * k, .050 * k, .070 * k, X - s * .02 * k, -.004 * k]]
    const trouser = g.loft(jersey, thigh, { sides: 18, rows: 24, bulge: (q, y) => .022 * Math.sin(y * 70 / k + q * 2) * Math.exp(-(((y - b.knee - .03 * k) / (.09 * k)) ** 2)) })
    g.grid(panel, 6, 10, (u, v) => { const p = trouser(((s > 0 ? .25 : .75) + (u - .5) * .22 + 1) % 1, .30 + .56 * v), cx = X, l = Math.hypot(p[0] - cx, p[2]) || 1; return [cx + (p[0] - cx) * (1 + .0025 / l), p[1], p[2] * (1 + .0025 / l)] })
    // Knee guard.
    g.bind = only(shin)
    g.sheet(plate, 8, 10, (u, v) => { const q = (u - .5) * 2.1, r = (.080 + .010 * Math.cos((v - .62) * 4)) * k; return [X + r * .94 * Math.sin(q), b.knee - .10 * k + .16 * k * v, .004 * k + r * Math.cos(q)] }, .006 * k, black)
    g.sheet(panel, 4, 3, (u, v) => { const q = (u - .5) * 1.2, r = (.0935 - .004 * v) * k; return [X + r * .94 * Math.sin(q), b.knee - .025 * k + .05 * k * v, .004 * k + r * Math.cos(q)] }, .003 * k, black)
    // Boots: a tall shaft with a shin plate and three buckles.
    const top = b.knee - .085 * k, sole = 0
    g.bind = over(foot, shin, b.ankle - .005 * k, b.ankle + .045 * k)
    g.loft(leather, [[b.ankle - .045 * k, .046 * k, .066 * k, X, .012 * k], [b.ankle + .015 * k, .050 * k, .063 * k, X, .002 * k], [b.ankle + .09 * k, .055 * k, .062 * k, X, -.004 * k], [top - .05 * k, .067 * k, .074 * k, X, -.006 * k], [top, .072 * k, .080 * k, X, -.004 * k]], { sides: 16, rows: 14 })
    g.bind = only(shin)
    g.loft(black, [[top - .012 * k, .0745 * k, .0825 * k, X, -.004 * k], [top + .012 * k, .0745 * k, .0825 * k, X, -.004 * k]], { sides: 16, rows: 1, cap: true })
    g.sheet(panel, 6, 8, (u, v) => { const y = b.ankle + .06 * k + (top - b.ankle - .09 * k) * v, q = (u - .5) * 1.7, r = (.068 + .016 * v) * k; return [X + r * .9 * Math.sin(q), y, -.004 * k + r * Math.cos(q)] }, .005 * k, black)
    for (let i = 0; i < 3; i++) { const y = b.ankle + (.075 + i * .075) * k; g.block(black, [X + s * (.060 + i * .006) * k, y, .012 * k], [.012 * k, .022 * k, .070 * k], .3); g.block(steel, [X + s * (.068 + i * .006) * k, y, .026 * k], [.006 * k, .014 * k, .026 * k], .3) }
    g.bind = only(foot)
    g.loft(leather, [[sole + .018 * k, .046 * k, .128 * k, X, .050 * k], [sole + .045 * k, .047 * k, .126 * k, X, .048 * k], [sole + .075 * k, .044 * k, .098 * k, X, .032 * k], [b.ankle + .012 * k, .043 * k, .062 * k, X, .006 * k]], { sides: 18, rows: 9, square: .85, cap: true })
    g.loft(black, [[sole, .050 * k, .134 * k, X, .050 * k], [sole + .022 * k, .050 * k, .134 * k, X, .050 * k]], { sides: 18, rows: 1, square: .8, cap: true })
    g.sheet(black, 6, 4, (u, v) => { const q = (u - .5) * 2.6, r = 1.05; return [X + .048 * k * r * Math.sin(q), sole + (.024 + .030 * v) * k, .050 * k + .130 * k * r * Math.cos(q) * (1 - .08 * v)] }, .004 * k)
  }
  helmet(g, b, crown)
  return g
}

function helmet(g: Solid, b: Body, crown: Crown) {
  const k = b.skull, y0 = b.neck + .165 * k, R: V = [.137 * k, .150 * k, .158 * k], tau = 2 * Math.PI
  g.bind = only('head')
  const at = (az: number, el: number, grow = 0): V => {
    const c = Math.cos(el), back = Math.max(0, -Math.cos(az)) * .10
    return [(R[0] + grow) * c * Math.sin(az), y0 + (R[1] + grow) * Math.sin(el) * (el < 0 ? .92 : 1), (R[2] + grow) * c * Math.cos(az) * (1 + back * c)]
  }
  const side = .84, low = -.78
  g.grid(shell, 30, 18, (u, v) => at(side + (tau - 2 * side) * u, low + (Math.PI / 2 - low) * v))
  g.grid(shell, 14, 10, (u, v) => at(-side + 2 * side * u, .40 + (Math.PI / 2 - .40) * v))
  // The dark inside, and the goggles in front of it.
  g.ball(look(0x0c0d10, .9), [0, y0 - .004 * k, 0], [R[0] * .93, R[1] * .93, R[2] * .93], 18, 12)
  g.grid(black, 30, 1, (u, v) => { const p = at(side + (tau - 2 * side) * u, low, v ? 0 : -.022 * k); return p })
  const eye = (u: number, v: number, grow: number): V => { const az = (u - .5) * 1.62, el = -.10 + .46 * v - .10 * Math.exp(-((az / .16) ** 2)) * (1 - v); return at(az, el, grow) }
  g.sheet(stripe, 16, 6, (u, v) => eye(u, v * 1.0, .010 * k), .016 * k, black)
  g.sheet(glass, 16, 6, (u, v) => eye(.07 + .86 * u, .14 + .72 * v, .014 * k), .004 * k, black)
  g.grid(panel, 30, 2, (u, v) => at(side - .1 + (tau - 2 * side + .2) * u, -.01 + .19 * v, .004 * k))
  // Chin bar: from the cheeks to a snout, with a mouth of black mesh.
  g.sheet(shell, 22, 8, (u, v) => {
    const az = (u - .5) * 2.28, c = Math.cos(az * .78), el = -.80 + .52 * v, out = (.056 * c ** 3 + .006) * k, p = at(az, el, out)
    return [p[0], p[1] - .012 * k * c, p[2]]
  }, .012 * k, black)
  g.sheet(black, 8, 4, (u, v) => { const az = (u - .5) * .52, el = -.60 + .20 * v, p = at(az, el, .060 * k); return [p[0], p[1] - .010 * k, p[2]] }, .004 * k)
  for (const s of [-1, 1]) g.sheet(stripe, 8, 3, (u, v) => { const az = s * (.50 + .55 * u), el = -.66 + .20 * v * (1 - .4 * u), c = Math.cos(az * .78), p = at(az, el, (.056 * c ** 3 + .0085) * k); return [p[0], p[1] - .012 * k * c, p[2]] }, .002 * k)
  // Stripes over the top.
  for (const s of [-1, 1]) g.grid(stripe, 3, 26, (u, v) => { const az = s * (.16 + .20 * u), e = .42 + (Math.PI - .52) * v, p = at(e > Math.PI / 2 ? Math.PI - az : az, e > Math.PI / 2 ? Math.PI - e : e, .0018 * k); return p }, { flip: s < 0 })
  // The peak.
  const beak = crown === 'puffin'
  const peak = (u: number, v: number): V => {
    const x = (u - .5) * 2, w = beak ? .095 * (1 - .80 * v ** 1.6) : .105 - .022 * v
    return [x * w * k, y0 + (beak ? .100 + .020 * v - .085 * v * v : .108 + .058 * v) * k - (beak ? .030 : .020) * x * x * k, (.092 + (beak ? .200 : .165) * v) * k]
  }
  g.sheet(beak ? look(0xf0641e, .3) : stripe, 10, 12, (u, v) => peak(1 - u, v), .005 * k, black)
  if (beak) {
    g.sheet(look(0xf6c12b, .3), 8, 3, (u, v) => { const p = peak(1 - u, .30 + .16 * v); return [p[0] * 1.01, p[1] + .002 * k, p[2]] }, .002 * k)
    g.sheet(look(0x29405e, .3), 8, 4, (u, v) => { const p = peak(1 - u, .02 + .26 * v); return [p[0] * 1.01, p[1] + .002 * k, p[2]] }, .002 * k)
    // White cheeks and a puffin's sad, painted eyes.
    for (const s of [-1, 1]) {
      const spot = (l: typeof plate, az: number, el: number, r: number, grow: number) => g.grid(l, 16, 3, (u, v) => { const q = u * tau * s, w = r * (1 - v); return at(s * az + w * Math.cos(q) * 1.1, el + w * Math.sin(q), grow * k) }, { closed: true, flip: false })
      spot(plate, 1.32, .16, .46, .0055)
      spot(look(0xf0641e, .3), 1.12, .34, .20, .0075)
      spot(black, 1.12, .34, .135, .0095)
      spot(plate, 1.07, .39, .045, .0115)
    }
  }
  const m = new T.Matrix4()
  if (crown === 'ram') for (const s of [-1, 1]) g.tube(look(0xa8946f, .62), Array.from({ length: 12 }, (_, i): V => { const q = i / 11 * 5.4, r = (.092 - .0045 * i) * k; return [s * (.105 + .012 * i) * k, y0 + .060 * k + r * Math.cos(q) * 1.0 - .02 * k, -.045 * k - r * Math.sin(q)] }), t => [(.036 - .030 * t) * k, (.036 - .030 * t) * k], { sides: 9, steps: 40 })
  if (crown === 'comb') {
    for (let i = 0; i < 6; i++) { const q = .62 + i * .36; g.ball(look(0xd9281e, .45), [0, y0 + (.150 + .020) * k * Math.sin(q), (.158 + .020) * k * Math.cos(q)], [.014 * k, .044 * k, .036 * k], 10, 7) }
    for (const s of [-1, 1]) g.ball(look(0xd9281e, .45), [s * .022 * k, y0 - .165 * k, .175 * k], [.018 * k, .042 * k, .014 * k], 8, 6)
  }
  if (crown === 'cod') {
    g.sheet(look(0x7f8f6e, .3), 12, 6, (u, v) => { const q = .75 + 1.75 * u, r = .150 + (.018 + .085 * Math.sin(Math.min(1, u * 1.3) * Math.PI) * (.85 + .15 * Math.cos(u * 40))) * v; return [.004 * k, y0 + r * k * Math.sin(q), (r + .008) * k * Math.cos(q)] }, .008 * k)
    for (const s of [-1, 1]) g.sheet(look(0x7f8f6e, .3), 6, 5, (u, v) => { const o = .10 * v; return [s * (.138 + o) * k, y0 + (-.02 + .09 * (u - .5) * (1 + 1.2 * v) + .04 * v) * k, (-.02 - .08 * v) * k] }, .006 * k)
  }
  if (crown === 'cow') for (const s of [-1, 1]) {
    g.tube(look(0xe9e2cf, .4), [[s * .105 * k, y0 + .105 * k, 0], [s * .185 * k, y0 + .140 * k, .01 * k], [s * .205 * k, y0 + .225 * k, .03 * k]], t => [(.024 - .020 * t) * k, (.024 - .020 * t) * k], { sides: 9, steps: 10 })
    g.at(m.makeTranslation(s * .165 * k, y0 + .055 * k, -.02 * k).multiply(new T.Matrix4().makeRotationZ(-s * .35)), () => g.ball(look(0x2a211d, .8), [0, 0, 0], [.052 * k, .026 * k, .016 * k], 10, 6))
  }
  if (crown === 'crown') {
    const gold = look(0xe0a92c, .24, .9)
    g.grid(gold, 40, 3, (u, v) => { const r = (.112 + .018 * v) * k, h = .118 + (v === 1 ? .055 + .040 * Math.max(0, Math.cos(u * tau * 5)) : v * .055); return [r * Math.sin(u * tau), y0 + h * k, r * Math.cos(u * tau) * 1.1] }, { closed: true })
    g.grid(gold, 40, 3, (u, v) => { const r = (.108 + .018 * v) * k, h = .118 + (v === 1 ? .055 + .040 * Math.max(0, Math.cos(u * tau * 5)) : v * .055); return [r * Math.sin(u * tau), y0 + h * k, r * Math.cos(u * tau) * 1.1] }, { closed: true, flip: true })
    for (let i = 0; i < 5; i++) { const q = i / 5 * tau; g.ball(look([0xd9281e, 0x2a7de1, 0x25a55f][i % 3], .1, .2), [.128 * k * Math.sin(q), y0 + .152 * k, .141 * k * Math.cos(q)], [.014 * k, .014 * k, .014 * k], 8, 6) }
  }
  if (crown === 'bucket') {
    const tin = look(0xaeb6bb, .36, .85)
    g.loft(tin, [[y0 + .080 * k, .152 * k, .164 * k], [y0 + .100 * k, .146 * k, .158 * k], [y0 + .285 * k, .108 * k, .116 * k]], { sides: 28, rows: 8 })
    g.loft(tin, [[y0 + .283 * k, .108 * k, .116 * k], [y0 + .285 * k, .002, .002]], { sides: 28, rows: 1 })
    g.tube(steel, Array.from({ length: 11 }, (_, i): V => { const q = i / 10 * Math.PI; return [.150 * k * Math.cos(q), y0 + (.105 - .145 * Math.sin(q)) * k, .115 * k * Math.sin(q) + .02 * k] }), .0045 * k, { sides: 6, steps: 20 })
  }
  if (crown === 'mohawk') for (let i = 0; i < 9; i++) { const q = .55 + i * .25; g.tube(stripe, [[0, y0 + .148 * k * Math.sin(q), .156 * k * Math.cos(q)], [0, y0 + .255 * k * Math.sin(q), .262 * k * Math.cos(q)]], t => [(.013 - .010 * t) * k, (.024 - .018 * t) * k], { sides: 6 }) }
}

/** Grandfather's cap. He will not ride without it, so it sits on top of the helmet. */
export function capGeometry() {
  const g = new Solid(), tweed = look(0x6b5d49, .95), check = look(0x4c4336, .95), tau = 2 * Math.PI
  g.grid(tweed, 28, 8, (u, v) => { const q = u * tau, r = Math.cos(v * Math.PI / 2) ** .55, f = Math.cos(q); return [.150 * r * Math.sin(q), .012 + .062 * Math.sin(v * Math.PI / 2) + .020 * (1 - v) * (1 - f) * .5, .172 * r * f + .012 * v] }, { closed: true })
  g.grid(check, 28, 2, (u, v) => { const q = u * tau, r = 1 - .10 * v; return [.150 * r * Math.sin(q), .012 - .020 * v + .010 * (1 - Math.cos(q)), .172 * r * Math.cos(q)] }, { closed: true, flip: true })
  for (let i = 0; i < 4; i++) g.grid(check, 1, 12, (u, v) => { const q = (i + .5) / 4 * Math.PI, e = v * Math.PI, r = .1512, a = q + (u - .5) * .035; const c = Math.cos(e), s = Math.sin(e) ** .8; return [r * c * Math.sin(a) * (1), .0135 + .0625 * s, .1735 * c * Math.cos(a) + .012 * s] })
  g.sheet(check, 12, 5, (u, v) => { const q = (u - .5) * 1.9, r = 1 + .30 * v * Math.cos(q * .8); return [.142 * r * Math.sin(q), .012 - .020 * v, .160 * r * Math.cos(q)] }, .006)
  g.ball(tweed, [0, .076, .012], [.010, .007, .010], 8, 5)
  return g.geometry(bakeShade([g], .02, .2)[0])
}
export const shadeRider = (g: Solid) => g.geometry(bakeShade([g], .022, .26)[0])
