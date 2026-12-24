import * as T from 'three'
import { fastNormals } from './fast-normals'
import { Parts, type Point } from './story-machinery-parts'

// What every boat is built from: a hull of rigid shells, joints that move them
// and a few moving fittings. Nothing here ever changes its shape: a part slides,
// swings or turns, and clicks shut. Metres in the frame of the vehicle: x to the
// right, y up from the ground its wheels stand on, the front towards -z.

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const white = 0xf4f3ec, ink = 0x131a22, chrome = 0xd7dee2, orange = 0xff6a13, gold = 0xffc23c, teak = 0xb9793f

export type Pose = readonly [x: number, y: number, z: number, rx?: number, ry?: number, rz?: number]
/** One moving part: from where it is stowed, over a turning point, to where it clicks shut. a and b are its share of the whole change. */
export interface Joint { node: T.Object3D, a: number, b: number, from: Pose, via?: Pose, to: Pose, /** Grows out of nothing, as rubber does when it is blown up or cloth when it unrolls. */ swell?: readonly [number, number, number], soft?: boolean }

/** Past its mark and back: how a sprung part shuts. */
const snap = (t: number) => t >= 1 ? 1 : 1 + 2.5 * (t - 1) ** 3 + 1.5 * (t - 1) ** 2
const ease = (t: number) => t * t * (3 - 2 * t)

export function setJoint(j: Joint, open: number) {
  const t = clamp((open - j.a) / (j.b - j.a)), { node, from, via, to } = j
  let p = from, q = to, k = j.soft ? ease(t) : snap(t)
  if (via) { if (t < .5) { q = via; k = ease(t * 2) } else { p = via; k = j.soft ? ease(t * 2 - 1) : snap(t * 2 - 1) } }
  node.visible = t > 0
  node.position.set(mix(p[0], q[0], k), mix(p[1], q[1], k), mix(p[2], q[2], k))
  node.rotation.set(mix(p[3] ?? 0, q[3] ?? 0, k), mix(p[4] ?? 0, q[4] ?? 0, k), mix(p[5] ?? 0, q[5] ?? 0, k))
  if (j.swell) { const s = j.soft ? ease(t) : snap(t); node.scale.set(mix(j.swell[0], 1, s), mix(j.swell[1], 1, s), mix(j.swell[2], 1, s)) }
}

type Hue = number | ((u: number, v: number) => number)
const tint = new T.Color()
/** A curved sheet, seen from both sides. */
export function skin(parts: Parts, hue: Hue, cols: number, rows: number, at: (u: number, v: number) => Point, side = 1) {
  const xyz: number[] = [], rgb: number[] = [], index: number[] = []
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const p = at(i / cols, j / rows)
    xyz.push(...p)
    tint.setHex(typeof hue === 'number' ? hue : hue(i / cols, j / rows))
    rgb.push(tint.r, tint.g, tint.b)
    if (i < cols && j < rows) {
      const a = j * (cols + 1) + i, d = a + cols + 1
      if (side > 0) index.push(a, a + 1, d, d, a + 1, d + 1)
      else index.push(a, d, a + 1, d, d + 1, a + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(xyz.length / 3 * 2), 2))
  g.setIndex(index)
  fastNormals(g)
  parts.add(0xffffff, g)
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
}

/** The lines of a hull. */
export interface Hull {
  stem: number, stern: number
  /** Half its greatest width, and where it starts to narrow towards the stem. */
  beam: number, mid: number
  keel: number, chine: number, sheer: number
  /** How much the side climbs towards the stem, and how full the bow is: 1.4 a needle, 4 a tub. */
  rise: number, full: number
  /** Where the bow parts from the sides, and how far in the deck reaches. */
  split: number, inner: number
  /** A waist that leaves room for something beside it. */
  waist?: (z: number) => number
  side: number, under: number, stripe: number, deck: number, rail: number
}
export function lines(h: Hull, z: number) {
  const f = clamp((h.mid - z) / (h.mid - h.stem)), b = h.beam * (1 - f ** h.full) * (h.waist?.(z) ?? 1)
  const y = h.sheer + h.rise * f ** 1.6
  return { f, b, y, k: mix(h.keel, y - .03, .94 * Math.max(0, (f - .5) / .5) ** 2.5), c: h.chine + (y - h.chine) * .60 * f ** 1.9, cx: b * (.87 - .20 * f) }
}

export class Yard {
  readonly joints: Joint[] = []
  /** Things that turn or flap by themselves while it is a boat. */
  readonly alive: ((run: CraftRun, open: number) => void)[] = []
  constructor(readonly root: T.Group, readonly paint: T.Material, readonly bright: T.Material) {}

  /** A part of its own. from is where it hides, to where it ends up. */
  part(name: string, build: (p: Parts) => void, joint: Omit<Joint, 'node'>, material = this.paint, parent: T.Object3D = this.root) {
    const node = new T.Group(), parts = new Parts()
    node.name = 'Boat · ' + name
    build(parts)
    const mesh = parts.finish(node, 'Boat · ' + name, material)
    mesh.castShadow = material === this.paint
    mesh.receiveShadow = material === this.paint
    parent.add(node)
    this.joints.push({ node, ...joint })
    return node
  }

  hull(h: Hull, when = 0) {
    const at = (t: number) => t + when, long = h.stern - h.split, waist = Math.max(8, Math.round(long * 3.2))
    for (const s of [-1, 1]) {
      const z0 = h.stern, pivot = lines(h, h.mid), px = pivot.cx, py = h.chine
      const zAt = (u: number) => mix(z0, h.split, u), n = s
      // The side: it slides out flat from under the sill and swings up against the body.
      this.part(s < 0 ? 'left side' : 'right side', p => {
        const wall = (v0: number, v1: number, hue: number, out = 0) => skin(p, hue, waist, 3, (u, v) => {
          const l = lines(h, zAt(u)), w = mix(v0, v1, v)
          return [s * (mix(l.cx, l.b, w) + .045 * Math.sin(Math.PI * w) + out - px), mix(l.c, l.y, w) - py, zAt(u)]
        }, n)
        wall(0, .26, h.stripe); wall(.26, 1, h.side)
        // Deck along the side, and a rail to bump against.
        skin(p, h.deck, waist, 1, (u, v) => { const l = lines(h, zAt(u)); return [s * (mix(l.b, Math.min(h.inner, l.b - .02), v) - px), l.y - py + .015 * v, zAt(u)] }, n)
        const rail: Point[] = Array.from({ length: 7 }, (_, i) => { const z = mix(z0, h.split, i / 6), l = lines(h, z); return [s * (l.b - px), l.y - py, z] })
        p.pipe(h.rail, .032, rail, 14)
        for (const z of [.25, .75]) { const l = lines(h, zAt(z)); p.bar(chrome, .014, [s * (l.b - .07 - px), l.y - py, zAt(z) - .09], [s * (l.b - .07 - px), l.y - py + .055, zAt(z) - .06], 6); p.bar(chrome, .014, [s * (l.b - .07 - px), l.y - py + .055, zAt(z) - .06], [s * (l.b - .07 - px), l.y - py + .055, zAt(z) + .06], 6); p.bar(chrome, .014, [s * (l.b - .07 - px), l.y - py + .055, zAt(z) + .06], [s * (l.b - .07 - px), l.y - py, zAt(z) + .09], 6) }
      }, { a: at(.10), b: at(.62), from: [s * Math.max(.10, px - .82), .16, 0, 0, 0, -s * 1.5], via: [s * (px + .16), .13, 0, 0, 0, -s * 1.42], to: [s * px, py, 0] })
      // The bottom: two leaves that fall open like a book and close along the keel.
      this.part(s < 0 ? 'left bottom' : 'right bottom', p => {
        skin(p, h.under, waist, 4, (u, v) => { const l = lines(h, zAt(u)); return [s * (l.cx * v - px), mix(l.k, l.c, v ** 1.15) - py, zAt(u)] }, -n)
        // Strakes that throw the water down and out.
        for (const v of [.42, .72]) p.pipe(h.under, .022, Array.from({ length: 6 }, (_, i): Point => { const z = mix(z0 - .1, h.split, i / 5), l = lines(h, z); return [s * (l.cx * v - px), mix(l.k, l.c, v ** 1.15) - py - .012, z] }), 10)
        if (s > 0) p.pipe(chrome, .030, Array.from({ length: 6 }, (_, i): Point => { const z = mix(z0, h.split, i / 5); return [-px, lines(h, z).k - py - .012, z] }), 10)
      }, { a: at(.30), b: at(.60), from: [s * (px - .10), .22, 0, 0, 0, s * .16], via: [s * px, py - .10, 0, 0, 0, -s * .62], to: [s * px, py, 0] })
      // The bow comes out of the nose in two halves, like a beak.
      this.part(s < 0 ? 'left bow' : 'right bow', p => {
        const cols = 14, z = (u: number) => mix(h.split, h.stem, 1 - (1 - u) ** 1.35), o = h.split
        const wall = (v0: number, v1: number, hue: number) => skin(p, hue, cols, 3, (u, v) => {
          const l = lines(h, z(u)), w = mix(v0, v1, v)
          return [s * (mix(l.cx, l.b, w) + .045 * Math.sin(Math.PI * w) * (1 - l.f)), mix(l.c, l.y, w), z(u) - o]
        }, n)
        wall(0, .26, h.stripe); wall(.26, 1, h.side)
        skin(p, h.under, cols, 4, (u, v) => { const l = lines(h, z(u)); return [s * l.cx * v, mix(l.k, l.c, v ** 1.15), z(u) - o] }, -n)
        const crown = (l: ReturnType<typeof lines>, x: number) => l.y + .10 * (1 - (x / Math.max(.01, l.b)) ** 2) * (1 - l.f * .5)
        const deck = (v0: number, v1: number, hue: number) => skin(p, hue, cols, 3, (u, v) => { const l = lines(h, z(u)), x = l.b * mix(v0, v1, v); return [s * x, crown(l, x), z(u) - o] }, n)
        deck(1, .34, h.deck); deck(.34, .14, h.stripe); deck(.14, 0, h.side)
        p.pipe(h.rail, .032, Array.from({ length: 8 }, (_, i): Point => { const l = lines(h, z(i / 7)); return [s * l.b, l.y, z(i / 7) - o] }), 16)
        if (s > 0) p.pipe(chrome, .026, Array.from({ length: 9 }, (_, i): Point => { const l = lines(h, z(i / 8)); return [0, l.k - .008, z(i / 8) - o] }), 18)
      }, { a: at(.36), b: at(.74), from: [-s * .12, .10, h.split + 1.25, 0, s * .10, 0], via: [s * .20, .02, h.split - .34, 0, -s * .30, 0], to: [0, 0, h.split] })
    }
    this.part('stern', p => {
      const l = lines(h, h.stern)
      for (const s of [-1, 1]) skin(p, h.side, 6, 4, (u, v) => { const low = u < .87 ? mix(l.k, l.c, (u / .87) ** 1.15) : mix(l.c, l.y, (u - .87) / .13); return [s * l.b * Math.min(1, u * 1.0), mix(low, l.y, v), 0] }, -s)
      p.box(h.deck, [l.b * 1.96, .05, .62], [0, l.y - .02, -.30], .02)
      p.bar(h.rail, .032, [-l.b, l.y, 0], [l.b, l.y, 0], 8)
    }, { a: at(.26), b: at(.56), from: [0, -.10, h.stern - .95], to: [0, 0, h.stern] })
  }

  /** A blade on two posts that rises behind, its tips folding out. */
  wing(z: number, y: number, half: number, hue: number, tips: number, lean = 0) {
    const post = this.part('wing posts', p => { for (const s of [-1, 1]) p.profile(ink, .035, s * half * .46, [[-.06, 0], [.16, 0], [.30, y - .02], [.10, y - .02]], .006) },
      { a: .58, b: .78, from: [0, .55, z - .35, -1.35], to: [0, .55, z, lean] })
    const blade = (x0: number, x1: number, h: number) => (p: Parts) => {
      for (const [dy, dz, c] of [[0, 0, .34], [.16, .24, .15]] as const) for (const up of [1, -1]) skin(p, h, 6, 5, (u, v) => {
        const t = 4 * v * (1 - v)
        return [mix(x0, x1, u), dy + (up > 0 ? .036 : -.012) * t + .16 * (v - .2) * (dy ? 1.5 : .5), dz + mix(-c / 2, c / 2, v)]
      }, -up)
    }
    const main = this.part('wing', blade(-half * .62, half * .62, hue), { a: .60, b: .80, from: [0, y, .16], to: [0, y, .20] }, this.paint, post)
    for (const s of [-1, 1]) this.part('wing tip', p => { blade(s > 0 ? 0 : -half * .38, s > 0 ? half * .38 : 0, tips)(p); p.profile(hue, .03, s * half * .38, [[-.26, -.10], [.34, -.10], [.42, .30], [.06, .30]], .006) },
      { a: .72, b: .92, from: [s * half * .62, .01, 0, 0, 0, s * 2.9], to: [s * half * .62, 0, 0] }, this.paint, main)
    return post
  }

  /** The flag of the country on a mast that whips up at the very end. */
  flag(x: number, y: number, z: number, tall = 1.15, size = .62) {
    const mast = this.part('mast', p => { p.bar(chrome, .016, [0, 0, 0], [0, tall, 0], 8, .010); p.oval(gold, [.026, .026, .026], [0, tall + .02, 0]) },
      { a: .84, b: 1, from: [x, y, z, -1.5], to: [x, y, z, .10] })
    const blue = 0x0b4a9e, red = 0xd8203a, stops = [0, 7, 8, 10, 11, 25], rows = [0, 7, 8, 10, 11, 18], n = 3
    const xs: number[] = [], ys: number[] = []
    for (let i = 0; i < 5; i++) for (let k = 0; k < (i === 4 ? 6 : n); k++) xs.push(mix(stops[i], stops[i + 1], k / (i === 4 ? 6 : n)))
    xs.push(25)
    for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) ys.push(mix(rows[i], rows[i + 1], k / 2))
    ys.push(18)
    const at: number[] = [], rgb: number[] = [], index: number[] = [], where: number[] = [], up: number[] = []
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
      const a = (xs[i] + xs[i + 1]) / 2, b = (ys[j] + ys[j + 1]) / 2
      tint.setHex((a > 8 && a < 10) || (b > 8 && b < 10) ? red : (a > 7 && a < 11) || (b > 7 && b < 11) ? white : blue)
      const first = at.length / 3
      for (const [u, v] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) { at.push(0, 0, 0); where.push(xs[u] / 25, ys[v] / 18); rgb.push(tint.r, tint.g, tint.b); up.push(1, 0, 0) }
      index.push(first, first + 2, first + 1, first + 1, first + 2, first + 3)
    }
    const g = new T.BufferGeometry(), position = new T.Float32BufferAttribute(at, 3), normal = new T.Float32BufferAttribute(up, 3)
    position.setUsage(T.DynamicDrawUsage); normal.setUsage(T.DynamicDrawUsage)
    g.setAttribute('position', position).setAttribute('normal', normal).setAttribute('color', new T.Float32BufferAttribute(rgb, 3)).setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(where.length), 2)).setIndex(index)
    g.boundingSphere = new T.Sphere(new T.Vector3(0, tall, size * .5), size)
    const cloth = new T.Mesh(g, this.paint)
    cloth.name = 'Boat · flag'
    mast.add(cloth)
    const wave = (t: number, speed: number) => {
      const quick = 5 + speed * .34, flat = clamp(speed / 14, .25, 1)
      for (let i = 0; i < where.length / 2; i++) {
        const u = where[2 * i], v = where[2 * i + 1], a = u * 7.5 - t * quick + v * 1.1, much = (.05 + .07 * u) * u * 1.4
        position.setXYZ(i, Math.sin(a) * much, tall - size * .74 + v * size * .72 - u * u * size * .5 * (1 - flat) + Math.cos(a * .8) * .012 * u, .015 + u * size * (.96 - .04 * Math.cos(a)))
        const slope = Math.cos(a) * much * 7.5 / size, l = Math.hypot(1, slope)
        normal.setXYZ(i, 1 / l, 0, -slope / l)
      }
      position.needsUpdate = normal.needsUpdate = true
    }
    wave(0, 5)
    this.alive.push(({ seconds, speed }, open) => { if (open > .8) wave(seconds, Math.abs(speed)) })
    return mast
  }

  /** Red to port, green to starboard: they turn over out of the deck. */
  lamps(x: number, y: number, z: number) {
    for (const s of [-1, 1]) {
      const pod = this.part('lamp pod', p => { p.box(ink, [.10, .09, .17], [0, .05, 0], .02); p.box(chrome, [.11, .02, .18], [0, .10, 0], .008) }, { a: .70, b: .86, from: [s * x, y - .10, z, 0, 0, s * Math.PI], to: [s * x, y, z] })
      const parts = new Parts()
      parts.oval(s < 0 ? 0xff2b20 : 0x23ff6e, [.036, .036, .05], [s * .045, .052, -.04])
      parts.finish(pod, 'Boat · light', this.bright)
    }
  }

  /** A funnel in three lengths that push out of one another. */
  funnel(x: number, y: number, z: number, r: number, tall: number, hues: readonly number[], lean = .08) {
    let parent: T.Object3D = this.root
    hues.forEach((hue, i) => {
      const k = r * (1 - i * .10), each = tall / hues.length
      parent = this.part('funnel', p => { p.bar(hue, k, [0, 0, 0], [0, each * 1.02, 0], 20); p.bar(ink, k * 1.05, [0, each * .94, 0], [0, each * 1.02, 0], 20); if (i === hues.length - 1) p.bar(0x05070a, k * .8, [0, each * 1.021, 0], [0, each * 1.03, 0], 16) },
        i ? { a: .52 + i * .09, b: .68 + i * .09, from: [0, .02, 0], to: [0, each, 0] } : { a: .46, b: .62, from: [x, y - each, z, lean], to: [x, y, z, lean] }, this.paint, parent)
    })
    return parent
  }

  /** Rubber blown up along a path: fenders, floats and rings. */
  tube(name: string, hue: number, r: number, path: Point[], a = .30, b = .66, bands = 0, band = white, closed = false) {
    const curve = new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p)), closed), steps = path.length * 5
    const middle = curve.getPoint(.5)
    if (closed) middle.set(0, 0, 0).add(curve.getPoint(0)).add(curve.getPoint(.25)).add(curve.getPoint(.5)).add(curve.getPoint(.75)).multiplyScalar(.25)
    this.part(name, p => {
      p.add(hue, new T.TubeGeometry(curve, steps, r, 14, closed).translate(-middle.x, -middle.y, -middle.z))
      if (!closed) for (const e of [0, 1]) { const at = curve.getPoint(e), q = new T.SphereGeometry(r, 14, 8).translate(at.x - middle.x, at.y - middle.y, at.z - middle.z); p.add(hue, q) }
      for (let i = 0; i < bands; i++) {
        const t = (i + .5) / bands, at = curve.getPoint(t), way = curve.getTangent(t)
        p.bar(band, r * 1.03, at.clone().sub(middle).addScaledVector(way, -.05).toArray() as Point, at.clone().sub(middle).addScaledVector(way, .05).toArray() as Point, 14)
      }
    }, { a, b, from: [middle.x * .6, middle.y, middle.z], to: [middle.x, middle.y, middle.z], swell: [.45, .10, .85] })
  }
}

export interface CraftRun { dt: number, seconds: number, speed: number, throttle: number, steer: number, boost: boolean, air: number }

/** Blades that stand out of a wheel. Hung on the wheel itself, so they turn with it. */
export function paddles(yard: Yard, wheel: T.Object3D, r: number, wide: number, reach: number, count: number, hue: number, tip: number) {
  for (let i = 0; i < count; i++) {
    const a = i / count * Math.PI * 2, ring = new T.Group()
    ring.rotation.x = a
    wheel.add(ring)
    yard.part('paddle', p => { p.box(hue, [wide, reach, .035], [0, reach / 2, 0], .008); p.box(tip, [wide * 1.02, reach * .24, .040], [0, reach * .88, 0], .008); for (const s of [-1, 1]) p.box(chrome, [.03, reach * .7, .055], [s * wide * .32, reach * .36, 0], .006) },
      { a: .20 + .24 * i / count, b: .42 + .24 * i / count, from: [0, r * .97, 0, 1.5], to: [0, r * .97, 0] }, yard.paint, ring)
  }
}
