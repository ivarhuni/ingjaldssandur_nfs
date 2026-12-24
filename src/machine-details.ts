import * as T from 'three'
import { type Machined } from './machine-parts'
import { dark, ivory, steel, type Point } from './story-machinery-parts'

// The small things that make a machine look bought and used: lamps in bowls,
// rows of bolts, louvres, hinges, handrails on flanges, clamped pipes. Every
// one goes into the draw of the assembly it is bolted to.

const sides = [-1, 1] as const
export const ink = 0x202833, chrome = 0xdce8ef, zinc = 0x627482
type Flat = [number, number]

/** A row of bolt heads. way is where they point, out how far they stand. */
export function bolts(g: Machined, from: Point, to: Point, count: number, way: Point, r = .014, out = r) {
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : .5, at = from.map((v, k) => v + (to[k] - v) * t) as Point
    g.bar(steel, r, at, at.map((v, k) => v + way[k] * out) as Point, 6)
  }
}

/** A round lamp in a black bowl with a bright rim. way is -1 or 1 along z. */
export function lamp(g: Machined, [x, y, z]: Point, way: number, r = .062, lens = ivory) {
  g.bar(ink, r * .62, [x, y, z - way * r * .75], [x, y, z - way * r * .2], 18, r * 1.04)
  g.bar(ink, r * 1.04, [x, y, z - way * r * .2], [x, y, z], 22)
  g.bar(chrome, r * .95, [x, y, z], [x, y, z + way * .008], 22)
  g.bar(lens, r * .80, [x, y, z + way * .006], [x, y, z + way * .016], 20, r * .70)
  g.bar(steel, .007, [x, y - r * 1.0, z - way * r * .3], [x, y - r * 1.5, z - way * r * .3], 8)
}
/** The same with square glass, as on a lorry. */
export function headlamp(g: Machined, [x, y, z]: Point, way: number, w: number, h: number) {
  g.box(ink, [w + .05, h + .05, .07], [x, y, z - way * .012], .018)
  g.box(chrome, [w, h, .02], [x, y, z + way * .020], .010)
  g.box(ivory, [w - .035, h - .035, .02], [x, y, z + way * .028], .008)
  for (let i = 1; i < 6; i++) g.box(0x627482, [.003, h - .05, .005], [x + (i / 6 - .5) * (w - .04), y, z + way * .039], .001)
}

/** Slats in a dark opening. along: the axis that the slats lie on, and way where they look. */
export function louvres(g: Machined, [x, y, z]: Point, w: number, h: number, count: number, face: 'x' | 'z', way: number, slat = zinc) {
  const across = face === 'z', depth = .05
  g.box(0x141c26, across ? [w + .05, h + .05, .02] : [.02, h + .05, w + .05], [x, y, z], .006)
  for (const s of sides) g.box(ink, across ? [.022, h + .06, .04] : [.04, h + .06, .022], [x + (across ? s * (w / 2 + .02) : way * .012), y, z + (across ? way * .012 : s * (w / 2 + .02))], .005)
  for (const s of sides) g.box(ink, across ? [w + .06, .022, .04] : [.04, .022, w + .06], [x + (across ? 0 : way * .012), y + s * (h / 2 + .02), z + (across ? way * .012 : 0)], .005)
  for (let i = 0; i < count; i++) {
    const up = y + ((i + .5) / count - .5) * h, slatted = h / count
    g.add(slat, new T.BoxGeometry(across ? w : depth, slatted * .20, across ? depth : w).rotateX(across ? way * .62 : 0).rotateZ(across ? 0 : -way * .62)
      .translate(x + (across ? 0 : way * .016), up, z + (across ? way * .016 : 0)))
  }
}

/** A door in sheet metal: a dark gap round a pressed panel, a handle and two hinges. Looks along x. */
export function door(g: Machined, hex: number, x: number, way: number, [y0, y1]: Flat, [z0, z1]: Flat, handle = -1) {
  const y = (y0 + y1) / 2, z = (z0 + z1) / 2, h = y1 - y0, l = z1 - z0
  g.box(0x141c26, [.012, h + .018, l + .018], [x, y, z], .003)
  g.box(hex, [.026, h, l], [x + way * .004, y, z], .010)
  g.box(hex, [.018, h * .62, l * .74], [x + way * .014, y - h * .04, z], .008)
  const hz = z + handle * (l / 2 - .075)
  g.box(0x141c26, [.012, .055, .115], [x + way * .020, y1 - .075, hz], .004)
  g.box(steel, [.014, .018, .095], [x + way * .030, y1 - .070, hz], .005)
  for (const t of [.2, .8]) g.bar(ink, .012, [x + way * .018, y0 + h * t - .035, z - handle * (l / 2 + .004)], [x + way * .018, y0 + h * t + .035, z - handle * (l / 2 + .004)], 9)
}

/** A bent tube with a flange and two bolts where it lands. */
export function rail(g: Machined, hex: number, points: Point[], r = .019, feet: Point = [0, 1, 0]) {
  g.pipe(hex, r, points, points.length * 5)
  for (const [x, y, z] of [points[0], points[points.length - 1]]) {
    const top: Point = [x + feet[0] * .012, y + feet[1] * .012, z + feet[2] * .012]
    g.bar(ink, r * 2.1, [x, y, z], top, 14)
  }
}

/** A guard that follows a wheel. Degrees run from behind over the top to the front; one is thick sheet with a rolled lip. */
export function mudguard(g: Machined, hex: number, x: number, width: number, y: number, z: number, r: number, from: number, to: number, side = 0) {
  const steps = Math.max(6, Math.round(Math.abs(to - from) / 11)), outer: Flat[] = [], inner: Flat[] = []
  for (let i = 0; i <= steps; i++) {
    const a = (from + (to - from) * i / steps) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a)
    outer.push([z + c * (r + .016), y + s * (r + .016)])
    inner.unshift([z + c * r, y + s * r])
  }
  g.profile(hex, width, x, [...outer, ...inner], .004)
  if (side) g.profile(hex, .020, x + side * (width / 2 - .006), [...outer.map(([p, q]): Flat => [p, q]), ...inner.map(([p, q]): Flat => [z + (p - z) * (1 - .055 / r), y + (q - y) * (1 - .055 / r)])], .004)
}

/** The pin of a joint: a turned boss on each side, a lock plate with two bolts and a grease nipple. */
export function joint(g: Machined, y: number, z: number, width: number, r = .13) {
  g.bar(ink, r, [-width / 2, y, z], [width / 2, y, z], 24)
  for (const s of sides) {
    g.bar(zinc, r * .84, [s * width / 2, y, z], [s * (width / 2 + .020), y, z], 24)
    g.bar(steel, r * .56, [s * (width / 2 + .018), y, z], [s * (width / 2 + .040), y, z], 20)
    g.box(ink, [.012, r * .36, r * 1.5], [s * (width / 2 + .026), y + r * .52, z], .004)
    for (const d of sides) g.bar(steel, .014, [s * (width / 2 + .030), y + r * .52, z + d * r * .55], [s * (width / 2 + .046), y + r * .52, z + d * r * .55], 6)
    g.bar(0xffb51c, .007, [s * (width / 2 + .038), y, z], [s * (width / 2 + .060), y, z], 8)
  }
}

/** Pipes side by side along a path, held by clamps at some of its points. */
export function pipework(g: Machined, path: Point[], count: number, gap: number, across: Point, clamps: number[] = [], r = .014, hex = steel) {
  for (let i = 0; i < count; i++) {
    const d = (i - (count - 1) / 2) * gap
    g.pipe(hex, r, path.map(p => p.map((v, k) => v + across[k] * d) as Point), path.length * 4)
  }
  const wide = (count - 1) * gap + 4 * r
  for (const i of clamps) g.box(ink, [Math.max(.03, across[0] * wide), Math.max(.03, across[1] * wide), Math.max(.03, across[2] * wide)], path[i], .006)
}

/** Steps with a hollow tread between two cheeks, along z. */
export function ladder(g: Machined, x: number, y0: number, y1: number, z: number, wide: number, count: number, way: number, hex = ink) {
  for (const s of sides) g.box(hex, [.05, y1 - y0 + .06, .022], [x, (y0 + y1) / 2, z + s * wide / 2], .005)
  for (let i = 0; i < count; i++) {
    const y = y0 + (y1 - y0) * i / Math.max(1, count - 1)
    g.box(zinc, [.15, .022, wide - .03], [x + way * .035, y, z], .005)
    for (let k = 0; k < 7; k++) g.box(steel, [.13, .012, .010], [x + way * .035, y + .014, z + ((k + .5) / 7 - .5) * (wide - .07)], .003)
  }
}

/** A tank or a silencer lying along z with domed ends and two straps. */
export function drum(g: Machined, hex: number, [x, y, z]: Point, r: number, length: number, strap = ink) {
  const h = length / 2
  g.add(hex, new T.LatheGeometry([[0, -h - r * .16], [r * .55, -h - r * .13], [r * .90, -h - r * .02], [r, -h + r * .12], [r, h - r * .12], [r * .90, h + r * .02], [r * .55, h + r * .13], [0, h + r * .16]]
    .map(([a, b]) => new T.Vector2(a, b)), 32).rotateX(Math.PI / 2).translate(x, y, z))
  for (const s of sides) g.add(strap, new T.CylinderGeometry(r + .007, r + .007, .035, 32, 1, true).rotateX(Math.PI / 2).translate(x, y, z + s * h * .55))
}

/** The seat of whoever works here: a cushion, a back with a head rest and an arm rest with a lever, on one side or both. */
export function workSeat(g: Machined, x: number, y: number, z: number, wide: number, arm = 0) {
  g.box(ink, [wide * .5, .16, .36], [x, y - .16, z], .03)
  g.box(dark, [wide, .11, .46], [x, y, z], .045)
  g.box(dark, [wide * .94, .56, .11], [x, y + .33, z + .24], .045, -.14)
  g.box(dark, [wide * .52, .18, .09], [x, y + .69, z + .32], .04, -.14)
  for (const s of sides) {
    if (arm && s !== arm) continue
    g.box(ink, [.11, .18, .46], [x + s * (wide / 2 + .09), y + .10, z + .02], .03)
    g.bar(ink, .018, [x + s * (wide / 2 + .09), y + .19, z - .15], [x + s * (wide / 2 + .09), y + .27, z - .16], 10, .012)
    g.bar(0x141c26, .010, [x + s * (wide / 2 + .09), y + .26, z - .16], [x + s * (wide / 2 + .085), y + .36, z - .17], 9)
    g.oval(0x141c26, [.024, .040, .026], [x + s * (wide / 2 + .085), y + .385, z - .172])
  }
}

/** A curve through a few points of a side elevation, as the plate roller leaves it. */
export function bend(points: readonly Flat[], n = 14): Flat[] {
  const curve = new T.SplineCurve(points.map(([z, y]) => new T.Vector2(z, y)))
  return curve.getSpacedPoints(n).map(({ x, y }): Flat => [x, y])
}
/** A plate on edge along a line: the flange of a box beam, a worn strip under a bucket. out: which side of the line it lies on. */
export function strip(g: Machined, hex: number, width: number, x: number, line: readonly Flat[], thick = .016, out = 1) {
  const across = line.map((_, i): Flat => {
    const [a, b] = line[Math.max(0, i - 1)], [c, d] = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(c - a, d - b) || 1
    return [-(d - b) / l * thick * out, (c - a) / l * thick * out]
  })
  g.profile(hex, width, x, [...line, ...line.map(([z, y], i): Flat => [z + across[i][0], y + across[i][1]]).reverse()], .002)
}
