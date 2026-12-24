import * as T from 'three'
import type { RoomLight } from './bakery-light'
import { Make, type P3 } from './bakery-make'
import { woolInside } from './wool-fleece'

// From the fleece to the ball: a basket whose wool goes down, Adda Langamma's
// wheel that turns, the thread between them, and a ball that grows as it is
// wound. Metres.

const smooth = (v: number, a = 0, b = 1) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u) }
const hash = (n: number) => { const s = Math.sin(n * 91.7 + 47.3) * 43758.5453; return s - Math.floor(s) }

/** A thread through a few places, drawn anew whenever they move. */
export class Thread {
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  private readonly at: T.BufferAttribute
  private readonly normal: T.BufferAttribute
  private readonly curve = new T.CatmullRomCurve3([new T.Vector3(), new T.Vector3(1), new T.Vector3(2)], false, 'centripetal')
  constructor(material: T.MeshStandardMaterial, private readonly radius: number, private readonly steps = 40, private readonly sides = 6) {
    const n = (steps + 1) * sides, g = new T.BufferGeometry(), index: number[] = []
    this.at = new T.BufferAttribute(new Float32Array(3 * n), 3).setUsage(T.DynamicDrawUsage); this.normal = new T.BufferAttribute(new Float32Array(3 * n), 3).setUsage(T.DynamicDrawUsage)
    const twist = new Float32Array(2 * n)
    for (let i = 0; i <= steps; i++) for (let s = 0; s < sides; s++) {
      twist[2 * (i * sides + s)] = i; twist[2 * (i * sides + s) + 1] = s / sides
      if (i < steps) { const a = i * sides + s, b = i * sides + (s + 1) % sides; index.push(a, b, a + sides, b, b + sides, a + sides) }
    }
    g.setAttribute('position', this.at); g.setAttribute('normal', this.normal); g.setAttribute('twist', new T.BufferAttribute(twist, 2)); g.setIndex(index)
    this.mesh = new T.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.name = 'Thread'
  }
  /** Through these places, hanging down by `sag` in the longest gap. */
  lay(points: readonly T.Vector3[], sag = 0) {
    const { curve, steps, sides, radius } = this, list: T.Vector3[] = []
    points.forEach((p, i) => {
      list.push(p)
      const q = points[i + 1]
      if (sag && q && p.distanceTo(q) > .3) list.push(new T.Vector3().lerpVectors(p, q, .5).add(new T.Vector3(0, -sag * p.distanceTo(q), 0)))
    })
    curve.points = list.length > 2 ? list : [list[0], new T.Vector3().lerpVectors(list[0], list[1], .5), list[1]]
    for (let i = 0; i <= steps; i++) {
      curve.getPoint(i / steps, a); curve.getTangent(i / steps, along)
      side.crossVectors(along, Math.abs(along.y) > .95 ? east : up).normalize(); high.crossVectors(side, along)
      for (let s = 0; s < sides; s++) {
        const w = s / sides * 2 * Math.PI, c = Math.cos(w), v = Math.sin(w), k = i * sides + s
        this.normal.setXYZ(k, side.x * c + high.x * v, side.y * c + high.y * v, side.z * c + high.z * v)
        this.at.setXYZ(k, a.x + this.normal.getX(k) * radius, a.y + this.normal.getY(k) * radius, a.z + this.normal.getZ(k) * radius)
      }
    }
    this.at.needsUpdate = this.normal.needsUpdate = true
  }
}
const a = new T.Vector3(), along = new T.Vector3(), side = new T.Vector3(), high = new T.Vector3(), up = new T.Vector3(0, 1, 0), east = new T.Vector3(1, 0, 0)

/** Yarn on its own or wound to a ball: wound when the thread has no twist of its own. */
export function yarnPaint(light: RoomLight, tone: number, wound: boolean) {
  const m = new T.MeshStandardMaterial({ color: tone, roughness: 1, envMap: light.picture, envMapIntensity: 1.1 })
  m.name = 'Yarn'
  m.onBeforeCompile = shader => {
    shader.vertexShader = (wound ? 'varying vec3 vBall;\n' : 'attribute vec2 twist; varying vec2 vTwist;\n') + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (wound ? 'vBall = normalize(position);' : 'vTwist = twist;'))
    shader.fragmentShader = (wound ? `varying vec3 vBall;
      // Bands of thread that were wound one over the other, each round its own axis.
      vec2 windings(vec3 n) {
        float best = -9., high = 0., shade = 1.;
        for (int i = 0; i < 9; i++) {
          float k = float(i);
          vec3 w = normalize(vec3(sin(k * 2.4 + .4), cos(k * 1.7 + 1.1), sin(k * 3.9 + 2.)));
          float d = dot(n, w), band = .16 + .10 * fract(k * .37), rank = fract(k * .618) + .02 * k;
          float in_ = 1. - smoothstep(band - .03, band, abs(d - .25 * sin(k * 5.)));
          if (in_ > .5 && rank > best) { best = rank; float s = d * 58.; high = abs(sin(s)); shade = .82 + .24 * rank; }
        }
        if (best < 0.) { high = abs(sin(dot(n, vec3(.6, .7, .3)) * 58.)); shade = .72; }
        return vec2(high, shade);
      }\n` : 'varying vec2 vTwist;\n') + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${wound ? 'vec2 wind = windings(normalize(vBall)); float yarnHigh = wind.x; diffuseColor.rgb *= wind.y * mix(.55, 1.08, smoothstep(.05, .7, yarnHigh));'
          : 'float yarnHigh = .5 + .5 * sin(vTwist.x * 5. + vTwist.y * 6.283); diffuseColor.rgb *= .78 + .30 * yarnHigh;'}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx);
          float det = dot(sx, a), high = yarnHigh * ${wound ? '.0016' : '.0006'};
          normal = normalize(abs(det) * normal - clamp(sign(det) * (dFdx(high) * a + dFdy(high) * b), -abs(det), abs(det)));
        }`)
  }
  m.customProgramCacheKey = () => 'yarn' + (wound ? '-ball' : '')
  light.indoors(m)
  return m
}

/** A ball of yarn: 0 is a few turns round two fingers, 1 is all of it. */
export class Ball {
  readonly mesh: T.Mesh
  much = 0
  constructor(light: RoomLight, tone: number, name: string) {
    this.mesh = new T.Mesh(new T.IcosahedronGeometry(1, 5), yarnPaint(light, tone, true))
    this.mesh.name = name; this.mesh.castShadow = this.mesh.receiveShadow = true
    this.set(0)
  }
  get radius() { return .020 + .052 * Math.cbrt(this.much) }
  set(much: number) { this.much = much; this.mesh.scale.setScalar(this.radius); this.mesh.visible = much > .001 }
  wind(angle: number) { this.mesh.rotation.set(angle * .7, angle, angle * .23) }
}

/** A round basket of willow with a fleece in it. */
export class Basket {
  readonly root = new T.Group()
  private readonly wool: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  private readonly at: T.BufferAttribute
  private much = -1
  constructor(light: RoomLight, paint: T.Material, tone: number, name: string) {
    const m = new Make(), rows = 11, tall = .27, R = (v: number) => .175 + .075 * Math.sqrt(v)
    // Rods woven in and out of eighteen stakes.
    for (let r = 0; r < rows; r++) {
      const v = (r + .5) / rows, points: P3[] = Array.from({ length: 72 }, (_, i) => { const w = i / 72 * 2 * Math.PI, d = R(v) + .0065 * Math.sin(w * 9 + (r % 2) * Math.PI); return [d * Math.cos(w), v * tall, d * Math.sin(w)] })
      m.pipe(points, .0125, { tone: [0xa97c47, 0xb58850, 0x9d7140][r % 3], stuff: 'wood', grain: 0, rough: .75, seed: hash(r) }, true, 144, 7)
    }
    for (let i = 0; i < 18; i++) { const w = i / 18 * 2 * Math.PI; m.bar([R(0) * Math.cos(w), 0, R(0) * Math.sin(w)], [R(1) * Math.cos(w), tall + .01, R(1) * Math.sin(w)], .0065, { tone: 0x8f6636, stuff: 'wood', grain: 1 }) }
    for (const s of [0, 1]) m.pipe(Array.from({ length: 48 }, (_, i): P3 => { const w = i / 48 * 2 * Math.PI; return [(R(1) + .008 * Math.sin(w * 12 + s * Math.PI)) * Math.cos(w), tall + .014 + .008 * Math.cos(w * 12 + s * Math.PI), (R(1) + .008 * Math.sin(w * 12 + s * Math.PI)) * Math.sin(w)] }), .010, { tone: s ? 0xb58850 : 0xa06f3c, stuff: 'wood', grain: 0, rough: .7 }, true, 144, 7)
    m.turned([0, .012, 0], [[0, .004], [R(0), .004]], { tone: 0x8f6636, stuff: 'wood', grain: 0 }, 32)
    const body = m.mesh(paint, name)
    // The wool: a soft heap, whose top sinks into the basket.
    const g = new T.BufferGeometry(), place = new Float32Array(2 * this.rings * this.spokes), index: number[] = []
    this.at = new T.BufferAttribute(new Float32Array(3 * this.rings * this.spokes), 3).setUsage(T.DynamicDrawUsage)
    for (let r = 0; r < this.rings; r++) for (let s = 0; s < this.spokes; s++) {
      const i = r * this.spokes + s, w = s / (this.spokes - 1) * 2 * Math.PI, q = r / (this.rings - 1) * .30
      place.set([q * Math.cos(w), q * Math.sin(w)], 2 * i)
      if (r && s + 1 < this.spokes) index.push(i - this.spokes, i - this.spokes + 1, i, i, i - this.spokes + 1, i + 1)
    }
    g.setAttribute('position', this.at); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(3 * this.rings * this.spokes), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('place', new T.BufferAttribute(place, 2)); g.setIndex(index)
    this.wool = new T.Mesh(g, woolInside(light, tone, false))
    this.wool.name = name + ' · wool'; this.wool.castShadow = this.wool.receiveShadow = true; this.wool.frustumCulled = false
    this.root.add(body, this.wool)
    this.set(1)
  }
  private readonly rings = 26
  private readonly spokes = 61
  /** 1 a whole fleece, 0 none. */
  set(much: number) {
    if (Math.abs(much - this.much) < .002) return
    this.much = much
    const { at, rings, spokes, wool } = this, full = much ** .75, n = wool.geometry.getAttribute('normal') as T.BufferAttribute
    wool.visible = much > .004
    const heap = (r: number, w: number) => {
      const lump = .018 * Math.sin(w * 3 + r * 40) * Math.sin(w * 5 + 1.7) + .012 * Math.sin(w * 8 + r * 70 + 2), edge = r
      // Above the rim it bulges out a little; below it stays inside the willow.
      const y = .025 + .30 * full + (.105 * full + .012) * (1 - edge ** 2.4) + lump * edge * (1 - edge) * 3.2 * (.35 + .65 * full) - .05 * smooth(edge, .82, 1)
      const wide = (.165 + .080 * Math.sqrt(Math.min(1, Math.max(0, y - .02) / .27))) * (1 + .10 * smooth(y, .25, .32) * smooth(edge, .5, .9))
      return [r * wide * Math.cos(w), y, r * wide * Math.sin(w)] as const
    }
    for (let r = 0; r < rings; r++) for (let s = 0; s < spokes; s++) {
      const i = r * spokes + s, w = (s % (spokes - 1)) / (spokes - 1) * 2 * Math.PI, q = r / (rings - 1), [x, y, z] = heap(q, w), [x1, y1, z1] = heap(Math.min(1, q + .02), w), [x0, y0, z0] = heap(Math.max(0, q - .02), w), [x2, y2, z2] = heap(q, w + .06), [x3, y3, z3] = heap(q, w - .06)
      at.setXYZ(i, x, y, z)
      a.set(x2 - x3, y2 - y3, z2 - z3).cross(along.set(x1 - x0, y1 - y0, z1 - z0))
      if (r < 1 || a.lengthSq() < 1e-14) a.set(0, 1, 0)
      a.normalize(); n.setXYZ(i, a.x, a.y, a.z)
    }
    at.needsUpdate = n.needsUpdate = true
  }
}

/** The wheel: its disc towards the lens, the flyer on the left where the spinner sits behind it. The middle of the wheel is above its own origin. */
export class Wheel {
  readonly root = new T.Group()
  private readonly disc = new T.Group()
  private readonly flyer = new T.Group()
  /** Where the thread goes in, and where it leaves for the ball. */
  readonly mouth = new T.Vector3(-.50, .74, -.13)
  readonly leave = new T.Vector3(-.50, .74, .10)
  private turned = 0
  constructor(paint: T.Material) {
    const oak = (seed: number, grain: 0 | 1 | 2 = 0) => ({ tone: 0x9a5f30, stuff: 'wood' as const, grain, seed, rough: .42 }), m = new Make()
    // A slanting bench on three turned legs.
    const leg = (at: P3, to: P3, r = .017) => m.bar(at, to, r, oak(.3, 1), r * 1.25)
    m.box([-.12, .385, 0], [.88, .045, .15], { ...oak(.42), turn: [0, 0, .10] }, .012)
    leg([-.62, 0, .13], [-.44, .36, .04]); leg([-.62, 0, -.13], [-.44, .36, -.04]); leg([.44, 0, 0], [.24, .42, 0], .019)
    // Two uprights that carry the wheel, each with turned rings.
    for (const s of [-1, 1]) {
      m.bar([.10, .41, s * .062], [0, .56, s * .062], .013, oak(.7, 1))
      m.turned([0, .53, s * .062], [[0, -.02], [.017, -.02], [.021, 0], [.017, .03], [.010, .05], [0, .055]], oak(.71, 1), 20)
      m.bar([-.30, .37, s * .062], [0, .52, s * .062], .009, oak(.72, 1))
    }
    // The maidens with the flyer between them.
    m.box([-.50, .455, 0], [.09, .05, .26], oak(.51, 2), .014)
    for (const s of [-1, 1]) m.turned([-.50, .47, s * .105], [[0, 0], [.013, 0], [.018, .03], [.011, .06], [.011, .19], [.017, .22], [.017, .30], [.013, .325], [.016, .345], [0, .365]], oak(.52 + s * .1, 1), 20)
    m.box([-.10, .05, .02], [.42, .022, .16], { ...oak(.61), turn: [0, 0, .05] }, .008)
    this.root.add(m.mesh(paint, 'Spinning wheel · frame'))
    // The disc turns about the way to the lens.
    const d = new Make(), R = .325
    d.add(ring([[R - .042, -.021], [R - .012, -.026], [R, -.017], [R - .005, -.008], [R - .011, 0], [R - .005, .008], [R, .017], [R - .012, .026], [R - .042, .021]], 96), [0, 0, 0], { ...oak(.17), turn: [Math.PI / 2, 0, 0] })
    d.turned([0, 0, 0], [[0, -.045], [.030, -.045], [.036, -.030], [.044, -.020], [.044, .020], [.036, .030], [.030, .045], [0, .045]], { ...oak(.19), turn: [Math.PI / 2, 0, 0] }, 28)
    for (let i = 0; i < 12; i++) {
      const w = i / 12 * 2 * Math.PI, g: [number, number][] = [[0, .03], [.010, .03], [.010, .07], [.015, .085], [.010, .10], [.007, .15], [.012, .19], [.014, .205], [.010, .22], [.008, R - .03], [0, R - .03]]
      d.turned([0, 0, 0], g, { ...oak(.05 + i * .07, 1), turn: [0, 0, w] }, 12)
    }
    d.turned([0, 0, .046], [[0, 0], [.012, 0], [.012, .02], [0, .024]], { tone: 0x3a3532, stuff: 'iron', turn: [Math.PI / 2, 0, 0] }, 16)
    this.disc.add(d.mesh(paint, 'Spinning wheel · wheel')); this.disc.position.set(0, .545, 0)
    // The flyer: two arms with hooks round the bobbin.
    const f = new Make()
    f.turned([0, 0, 0], [[0, -.10], [.006, -.10], [.006, .10], [0, .10]], { tone: 0x6e6a66, stuff: 'iron', turn: [Math.PI / 2, 0, 0] }, 12)
    f.turned([0, 0, .0], [[0, -.055], [.026, -.055], [.026, -.049], [.013, -.046], [.013, .046], [.026, .049], [.026, .055], [0, .055]], { ...oak(.33), turn: [Math.PI / 2, 0, 0] }, 24)
    f.turned([0, 0, .078], [[0, -.012], [.030, -.012], [.024, 0], [.030, .012], [0, .012]], { ...oak(.35), turn: [Math.PI / 2, 0, 0] }, 24)
    f.pipe([[-.052, 0, .055], [-.054, 0, -.02], [-.042, 0, -.066], [0, 0, -.080], [.042, 0, -.066], [.054, 0, -.02], [.052, 0, .055]], .007, oak(.37), false, 40, 8)
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) f.bar([s * .056, 0, .045 - i * .02], [s * .066, .006, .045 - i * .02], .0015, { tone: 0x8a8580, stuff: 'iron' })
    this.flyer.add(f.mesh(paint, 'Spinning wheel · flyer')); this.flyer.position.set(-.50, .74, 0)
    // The cord from the wheel to the flyer.
    const cord = new Make(), cx = 0, cy = .545, fx = -.50, fy = .74, z = .078, far = Math.hypot(fx - cx, fy - cy), at = Math.atan2(fy - cy, fx - cx), open = Math.acos((R - .006 - .024) / far), points: P3[] = []
    for (let i = 0; i <= 40; i++) { const w = at + open + (2 * Math.PI - 2 * open) * i / 40; points.push([cx + (R - .009) * Math.cos(w), cy + (R - .009) * Math.sin(w), 0]) }
    for (let i = 0; i <= 8; i++) { const w = at - open + 2 * open * i / 8; points.push([fx + .025 * Math.cos(w), fy + .025 * Math.sin(w), z]) }
    cord.pipe(points, .0022, { tone: 0xd8cfb8, stuff: 'cloth' }, true, 260, 5)
    this.root.add(this.disc, this.flyer, cord.mesh(paint, 'Spinning wheel · cord'))
    this.root.name = 'Spinning wheel'
  }
  /** Turns it on by so many turns of the disc. */
  turn(turns: number) { this.turned = (this.turned + turns) % 1000; this.disc.rotation.z = -this.turned * 2 * Math.PI; this.flyer.rotation.z = -this.turned * 2 * Math.PI * 4.0 }
}
/** A closed profile turned round: the rim of a wheel. */
function ring(rows: readonly (readonly [number, number])[], sides: number) {
  const g = new T.BufferGeometry(), position: number[] = [], normal: number[] = [], index: number[] = [], n = rows.length
  for (let i = 0; i < n; i++) {
    const [r0, y0] = rows[(i + n - 1) % n], [r1, y1] = rows[(i + 1) % n], l = Math.hypot(r1 - r0, y1 - y0), nr = (y1 - y0) / l, ny = -(r1 - r0) / l
    for (let s = 0; s <= sides; s++) { const w = s / sides * 2 * Math.PI; position.push(rows[i][0] * Math.cos(w), rows[i][1], rows[i][0] * Math.sin(w)); normal.push(nr * Math.cos(w), ny, nr * Math.sin(w)) }
  }
  for (let i = 0; i < n; i++) for (let s = 0; s < sides; s++) { const p = i * (sides + 1) + s, q = (i + 1) % n * (sides + 1) + s; index.push(p, q, q + 1, p, q + 1, p + 1) }
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); g.setIndex(index)
  return g
}
