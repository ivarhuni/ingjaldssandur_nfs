import * as T from 'three'
import type { RoomLight } from './bakery-light'
import { Make } from './bakery-make'
import { jacketRings } from './story-suits'

// The sweater, one stitch at a time. Its colours are one small map, a texel for
// every stitch, with the three yokes one above the other; the shader draws the
// knitting. The same map is on the needles, on the three samples on the wall and
// on Aron, so it is the same sweater all the way.

export const round = 72, hem = 4, yokeFrom = 32, yokeRows = 18, neckFrom = yokeFrom + yokeRows, total = neckFrom + 5
const yokes = ['waves', 'sheep', 'mountains'] as const
export type Yoke = 0 | 1 | 2

// One repeat of twelve stitches, the top row first. # is the brown ewe's wool.
const sheepYoke = [
  '............',
  '#.#.#.#.#.#.',
  '............',
  '..#####.....',
  '.#######.#..',
  '.##########.',
  '.##########.',
  '.########.#.',
  '.########...',
  '..######....',
  '..#....#....',
  '..#....#....',
  '............',
  '############',
  '............',
  '.#...#...#..',
  '###.###.###.',
  '#.#.#.#.#.#.',
], mountainYoke = [
  '............',
  '...#.....#..',
  '............',
  '......#.....',
  '.....###....',
  '....#.#.#...',
  '...##...##..',
  '..####.####.',
  '.###########',
  '############',
  '###..####..#',
  '##....##....',
  '............',
  '############',
  '............',
  '#..#..#..#..',
  '.##.##.##.##',
  '#.#.#.#.#.#.',
], waveYoke = [
  '............',
  '..#...#...#.',
  '............',
  '..####......',
  '.######.....',
  '.##..###....',
  '.#....###...',
  '##....####..',
  '#######..###',
  '#####......#',
  '............',
  '........####',
  '#......#####',
  '###..#####..',
  '.########...',
  '...####.....',
  '............',
  '#.#.#.#.#.#.',
]
export const patterns = [waveYoke, sheepYoke, mountainYoke] as const
/** Whether a stitch is brown. row 0 is the hem. */
export const brown = (yoke: Yoke, row: number, col: number) => row >= yokeFrom && row < neckFrom && patterns[yoke][yokeRows - 1 - (row - yokeFrom)][((col % 12) + 12) % 12] === '#'

function stitchMap() {
  const data = new Uint8Array(round * total * 3)
  for (let y = 0; y < 3; y++) for (let r = 0; r < total; r++) for (let c = 0; c < round; c++) data[(y * total + r) * round + c] = brown(y as Yoke, r, c) ? 255 : 0
  const map = new T.DataTexture(data, round, total * 3, T.RedFormat)
  map.minFilter = map.magFilter = T.NearestFilter; map.wrapS = T.RepeatWrapping; map.unpackAlignment = 1; map.needsUpdate = true
  map.name = 'Sweater · stitches'
  return map
}

const knitGLSL = /* glsl */`
  uniform sampler2D stitches; uniform float yoke, knitRow, knitCol;
  uniform vec3 knitWhite, knitBrown;
  varying vec2 vStitch;
  float stitchAt(vec2 c) { return texelFetch(stitches, ivec2(int(mod(c.x, ${round}.)), int(clamp(c.y, 0., ${total - 1}.) + yoke * ${total}.)), 0).r; }
  // x: how high the yarn lies, y: how brown it is, z: the row this stitch belongs to.
  vec3 knit(vec2 p) {
    float x = abs(fract(p.x) - .5) * 2., rise = p.y - x * .62 + .30;
    float row = floor(rise), f = fract(rise), col = floor(p.x);
    float leg = 1. - pow(abs(x - .50) / .52, 2.), arch = 1. - pow(abs(f - .5) / .56, 2.);
    float rib = row < ${hem}. || row >= ${neckFrom}. ? step(1., mod(col, 3.)) : 1.;
    float high = max(0., leg) * (.60 + .40 * max(0., arch)) * mix(.45, 1., rib);
    // The yarn has two strands that turn round each other, and a little down.
    float fine = 1. - smoothstep(.10, .30, length(fwidth(p)));
    high += fine * (.10 * sin((f * 2.2 + x * 1.6) * 6.283) + .10 * (fz(vec3(p * vec2(9., 26.), 2.)) - .5));
    // From far off a stitch is a dot of its colour, not a flicker.
    vec2 w = fwidth(p); float wide = max(w.x, w.y);
    float own = stitchAt(vec2(col, row));
    if (wide > .45) {
      vec2 q = p - .5, i = floor(q), g = q - i;
      float soft = mix(mix(stitchAt(i), stitchAt(i + vec2(1., 0.)), g.x), mix(stitchAt(i + vec2(0., 1.)), stitchAt(i + 1.), g.x), g.y);
      own = mix(own, soft, smoothstep(.45, 1.1, wide));
    }
    // And its relief goes before that: two threads a stitch, and a picture has to have room for both.
    high = mix(high, .50, smoothstep(.10, .27, wide));
    return vec3(high, own, row);
  }
`
interface KnitUniforms { yoke: { value: number }; knitRow: { value: number }; knitCol: { value: number } }
let shared: T.DataTexture | undefined
/** Knitted wool. knitRow, knitCol: only stitches up to there are there (everything unless said). */
function knitPaint(light: RoomLight): T.MeshStandardMaterial & { userData: { knit: KnitUniforms } } {
  const map = shared ??= stitchMap()
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: T.DoubleSide, envMap: light.picture, envMapIntensity: 1.1 })
  m.name = 'Sweater'
  const knit = m.userData.knit = { yoke: { value: 0 }, knitRow: { value: 999 }, knitCol: { value: 0 } }
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, knit, { stitches: { value: map }, knitWhite: { value: new T.Color(0xeee6d4) }, knitBrown: { value: new T.Color(0x5b4230) } })
    shader.vertexShader = 'attribute vec2 stitch; varying vec2 vStitch;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvStitch = stitch;')
    shader.fragmentShader = knitGLSL + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 stitch3 = knit(vStitch);
        if (stitch3.z > knitRow || (stitch3.z == knitRow && floor(vStitch.x) >= knitCol) || vStitch.y < .02) discard;
        diffuseColor.rgb = diffuse * mix(knitWhite, knitBrown, stitch3.y) * mix(.40, 1.10, smoothstep(.05, .85, stitch3.x)) * (.95 + .10 * fz(vec3(vStitch * 3.1, 8.)));
        if (!gl_FrontFacing) diffuseColor.rgb *= .55;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx);
          float det = dot(sx, a), high = stitch3.x * .0021;
          normal = normalize(abs(det) * normal - clamp(sign(det) * (dFdx(high) * a + dFdy(high) * b), -abs(det) * 1.1, abs(det) * 1.1));
        }`)
      .replace('#include <opaque_fragment>', `
        float knitRim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
        outgoingLight += diffuseColor.rgb * (.04 + .16 * knitRim);
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'wool-knit'
  m.userData.inside = light.indoors(m)
  return m as T.MeshStandardMaterial & { userData: { knit: KnitUniforms } }
}

// ---------- on the needles ----------
/** Metres from the hem to a row, and half the width there, of the sweater laid flat. */
const rowHigh = (r: number) => r < yokeFrom ? r * .0088 : yokeFrom * .0088 + (Math.min(r, neckFrom) - yokeFrom) * .0076 + Math.max(0, r - neckFrom) * .008
const mix = (a: number, b: number, u: number) => a + (b - a) * u
const smooth = (v: number, a: number, b: number) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u) }
export const flatHalf = (r: number) => r < yokeFrom ? mix(.158, .172, smooth(r, 1, 7)) : mix(.172, .074, ((Math.min(r, neckFrom) - yokeFrom) / yokeRows) ** 1.15)
/** Columns the lens sees of the round: the front of it. */
const front = round / 2

function flat(from: number, to: number, halfWide: (r: number) => number, columns: number, first: number, bulge: number, high = rowHigh) {
  const g = new T.BufferGeometry(), n = 40, position: number[] = [], stitch: number[] = [], index: number[] = [], steps = (to - from) * 2
  for (let i = 0; i <= steps; i++) {
    const r = from + i / 2, w = halfWide(r), y = high(r)
    for (let k = 0; k <= n; k++) {
      const u = k / n * 2 - 1, a = u * Math.PI / 2
      position.push(w * (.55 * u + .45 * Math.sin(a)), y, bulge * Math.cos(a) * (.55 + .45 * w / .17)); stitch.push(first + (u + 1) / 2 * columns, r)
      if (i < steps && k < n) { const p = i * (n + 1) + k; index.push(p, p + 1, p + n + 2, p, p + n + 2, p + n + 1) }
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setAttribute('stitch', new T.Float32BufferAttribute(stitch, 2)); g.setIndex(index)
  g.setAttribute('normal', new T.Float32BufferAttribute(position.map((_, i) => i % 3 === 2 ? 1 : 0), 3))
  normals(g)
  return g
}
/** A sleeve that joins the body: its outer corner runs on down from the slope of the yoke. s: which side, v: 0 as it hangs on its own needles, 1 joined. */
function shoulder(g: T.BufferGeometry, s: number, v: number) {
  const p = g.getAttribute('position') as T.BufferAttribute, q = g.getAttribute('stitch') as T.BufferAttribute, steps = yokeFrom * 2, n = p.count / (steps + 1) - 1
  for (let i = 0; i <= steps; i++) for (let k = 0; k <= n; k++) {
    const u = k / n * 2 - 1, out = Math.max(0, (s * u + .25) / 1.25), r = i / 2 * (1 - v * .42 * out ** 1.5), w = sleeveHalf(r), a = u * Math.PI / 2, j = i * (n + 1) + k
    p.setXYZ(j, w * (.55 * u + .45 * Math.sin(a)), rowHigh(r) - rowHigh(yokeFrom), .026 * Math.cos(a) * (.55 + .45 * w / .17) - .022 * v * out * smooth(i / steps, .7, 1)); q.setY(j, r)
  }
  p.needsUpdate = q.needsUpdate = true
  normals(g)
}
/** Normals of a grid of triangles, summed over the corners. */
function normals(g: T.BufferGeometry) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal') as T.BufferAttribute, ix = g.index!, sum = new Float32Array(3 * p.count)
  for (let t = 0; t < ix.count; t += 3) {
    const i = ix.getX(t), j = ix.getX(t + 1), k = ix.getX(t + 2)
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, j).sub(a); c.fromBufferAttribute(p, k).sub(a); b.cross(c)
    for (const v of [i, j, k]) { sum[3 * v] += b.x; sum[3 * v + 1] += b.y; sum[3 * v + 2] += b.z }
  }
  for (let i = 0; i < p.count; i++) { a.set(sum[3 * i], sum[3 * i + 1], sum[3 * i + 2]).normalize(); n.setXYZ(i, a.x, a.y, a.z) }
  n.needsUpdate = true
}
const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), ahead = new T.Vector3(0, 0, 1), turn = new T.Quaternion(), back = new T.Quaternion(), arm_ = new T.Quaternion(), fore_ = new T.Quaternion(), hung = new T.Quaternion(), own = new T.Quaternion()

/** A wooden needle with a knob. Its tip is at the origin and it runs out along +x. */
function needle(paint: T.Material, long = .36, thick = .0062) {
  const m = new Make(), wood = { tone: 0xc08a4e, stuff: 'wood' as const, grain: 1 as const, rough: .38, turn: [0, 0, -Math.PI / 2] as const }
  m.turned([0, 0, 0], [[0, 0], [.0016, .001], [thick * .8, .024], [thick, .034], [thick, long], [thick * 1.9, long + .002], [thick * 2.2, long + .010], [thick * 1.7, long + .018], [0, long + .021]], wood, 18)
  return m.mesh(paint, 'Needle')
}

/** Something that grows on a pair of needles. The work is at the origin; what is done hangs below it. */
export class Knitting {
  readonly root = new T.Group()
  readonly cloth = new T.Group()
  readonly paint
  private readonly left: T.Mesh
  private readonly right: T.Mesh
  private readonly loops: T.InstancedMesh
  private readonly arms: T.Mesh[] = []
  private readonly joined = [0, 0]
  /** Stitches along the edge that are seen. */
  private readonly wide: number
  /** The stitch at its left edge: the middle of the front is the same one on Aron. */
  private readonly first: number
  private sway = 0
  constructor(light: RoomLight, wood: T.Material, readonly kind: 'body' | 'sleeve') {
    const body = kind === 'body', paint = this.paint = knitPaint(light)
    this.wide = body ? front : 14; this.first = body ? round / 4 : 0
    const g = body ? flat(0, total, flatHalf, front, this.first, .040) : flat(0, yokeFrom, sleeveHalf, 14, 0, .026)
    const cloth = new T.Mesh(g, paint); cloth.name = 'Knitting · ' + kind; cloth.castShadow = cloth.receiveShadow = true; cloth.frustumCulled = false
    this.cloth.add(cloth)
    if (body) {
      // The sleeves are knitted apart, and join in where the yoke begins.
      this.sleevePaint = knitPaint(light)
      for (const s of [-1, 1]) { const arm = new T.Mesh(flat(0, yokeFrom, sleeveHalf, 14, 0, .026), this.sleevePaint); arm.name = 'Knitting · sleeve on'; arm.castShadow = arm.receiveShadow = true; arm.position.set(s * .155, rowHigh(yokeFrom), -.004); arm.rotation.z = s * .30; arm.geometry.translate(0, -rowHigh(yokeFrom), 0); arm.visible = false; this.root.add(arm); this.arms.push(arm) }
    }
    this.left = needle(wood, body ? .37 : .27, body ? .0066 : .0052); this.right = needle(wood, body ? .37 : .27, body ? .0066 : .0052)
    for (const n of [this.left, this.right]) n.castShadow = true
    // The loops of the open row, round the needles.
    const t = new T.TorusGeometry(body ? .0098 : .0078, .0030, 7, 16); t.rotateY(Math.PI / 2)
    this.loops = new T.InstancedMesh(t, loopPaint(light), this.wide); this.loops.name = 'Knitting · loops'; this.loops.frustumCulled = false; this.loops.castShadow = true
    for (let i = 0; i < this.wide; i++) this.loops.setColorAt(i, white)
    this.root.add(this.cloth, this.left, this.right, this.loops)
    this.root.name = 'Knitting ' + kind
    this.show(0, 0, 0)
  }
  private readonly sleevePaint?: ReturnType<typeof knitPaint>
  get rows() { return this.kind === 'body' ? total : yokeFrom }
  /** Both hands, in the knitting's own metres: right one first, as the heroes have them. */
  readonly grip = [new T.Vector3(), new T.Vector3()] as const
  /** The way each needle runs out from its tip. */
  readonly run = [new T.Vector3(), new T.Vector3()] as const
  /** rows: whole rows and the part of the open one. beat: how deep the right needle is in the stitch, 0 to 1. */
  show(rowsDone: number, time: number, beat: number, yoke: Yoke = 0) {
    const { cloth, paint, loops, left, right, grip, run, kind, wide } = this, body = kind === 'body', all = this.rows, row = Math.min(all, Math.floor(rowsDone)), part = Math.min(all, rowsDone) - row
    const { knit } = paint.userData, there = row % 2 === 0, high = body ? rowHigh : (r: number) => r * .0088, half = body ? flatHalf : sleeveHalf
    knit.yoke.value = yoke; knit.knitRow.value = row; knit.knitCol.value = Math.floor(part * wide) + this.first
    if (this.sleevePaint) this.sleevePaint.userData.knit.yoke.value = yoke
    this.sway += (.012 * Math.sin(time * .9) - this.sway) * .05
    const y = high(Math.min(all - .01, row + part))
    cloth.position.y = -y - .004; cloth.rotation.x = -.02 + this.sway; cloth.visible = rowsDone > .3
    // The place of the work goes to and fro along the row; the rows themselves always fill from the same side.
    const w = half(row), s = (there ? part : 1 - part) * 2 - 1, x = s * w * .42
    const dip = .10 + .13 * beat
    left.position.set(x + .028, .003 - .004, .006); left.rotation.set(0, .05, Math.PI + .035 + .02 * beat)
    right.position.set(x - .026, .004 + .008 * beat, .013); right.rotation.set(0, -.10, dip * .55)
    for (const [i, n] of [[1, left], [0, right]] as const) { a.set(1, 0, 0).applyEuler(n.rotation); run[i].copy(a); const out = Math.max(.10, w + (body ? .055 : .05) + (i ? x + .028 : -(x - .026))); grip[i].copy(n.position).addScaledVector(a, Math.min(body ? .30 : .21, out)) }
    // Open loops: each in the colour of its own stitch, round the needle that carries it.
    for (let i = 0; i < wide; i++) {
      const u = (i + .5) / wide * 2 - 1, at = w * (.55 * u + .45 * Math.sin(u * Math.PI / 2)), n = at < x ? left : right, d = Math.abs(at - n.position.x)
      n === left ? a.copy(run[1]) : a.copy(run[0])
      spot.copy(n.position).addScaledVector(a, d); spot.y -= .0025
      o.position.copy(spot); o.rotation.set(.18 * Math.sin(i * 2.1), .25, 0); o.scale.setScalar(rowsDone < .02 ? 1e-4 : w / (half(0) * 1.03) * .3 + .7); o.updateMatrix(); loops.setMatrixAt(i, o.matrix)
      const dark = body && brown(yoke, i / wide < part ? row : row - 1, i + this.first)
      loops.setColorAt(i, dark ? darkWool : white)
    }
    loops.instanceMatrix.needsUpdate = true; loops.instanceColor!.needsUpdate = true
    loops.visible = rowsDone < all
  }
  /** A sleeve from another pair of needles. from: where it is, in this knitting's own metres; u: how far it has come from there to its place at the body. */
  sleeve(k: 0 | 1, from: T.Matrix4 | undefined, u: number) {
    const arm = this.arms[k], s = k ? 1 : -1, v = smooth(u, 0, 1)
    arm.visible = !!from || u >= 1
    if (from) from.decompose(arm.position, arm.quaternion, spot)
    else arm.position.set(0, 0, 0)
    o.rotation.set(this.cloth.rotation.x, 0, s * .30); o.updateMatrix()
    arm.position.lerp(spot.set(s * .155, rowHigh(yokeFrom) + this.cloth.position.y, -.004), v); arm.position.z += .10 * Math.sin(Math.PI * v)
    if (this.joined[k] !== v) shoulder(arm.geometry, s, this.joined[k] = v)
    arm.quaternion.slerp(o.quaternion, v)
  }
  /** Where the thread comes to the work. */
  thread(out: T.Vector3) { return out.copy(this.right.position).add(a.set(.03, .010, .004)) }
}
const sleeveHalf = (r: number) => mix(.052, .080, smooth(r, 2, 26))
const white = new T.Color(0xe8dfcb), darkWool = new T.Color(0x5b4230), spot = new T.Vector3(), o = new T.Object3D()
function loopPaint(light: RoomLight) { const m = new T.MeshStandardMaterial({ roughness: 1, envMap: light.picture, envMapIntensity: 1.1 }); m.name = 'Loops'; light.indoors(m); return m }

/** Three samples of the yokes on a cord by the wall, for choosing. */
export class Samples {
  readonly root = new T.Group()
  private readonly pieces: { mesh: T.Mesh; paint: ReturnType<typeof knitPaint>; lift: number }[] = []
  constructor(light: RoomLight, wood: T.Material, readonly apart = .30) {
    const m = new Make(), w = apart * 1.75
    m.pipe([[-w, .125, 0], [-w * .5, .108, .006], [0, .103, .008], [w * .5, .108, .006], [w, .125, 0]], .0022, { tone: 0xb9a77f, stuff: 'cloth' }, false, 60, 5)
    for (const s of [-1, 1]) m.bar([s * w, .125, -.02], [s * w, .125, .012], .006, { tone: 0x6a6460, stuff: 'iron' })
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) m.box([(i - 1) * apart + s * .075, .103, .010], [.012, .046, .012], { tone: 0xc9985c, stuff: 'wood', grain: 1 }, .003)
    this.root.add(m.mesh(wood, 'Samples · cord'))
    for (let i = 0; i < 3; i++) {
      const paint = knitPaint(light), g = new T.PlaneGeometry(.224, .206, 24, 22), p = g.getAttribute('position') as T.BufferAttribute, stitch = new Float32Array(2 * p.count)
      for (let k = 0; k < p.count; k++) { stitch[2 * k] = (p.getX(k) / .224 + .5) * 24; stitch[2 * k + 1] = yokeFrom - 1 + (p.getY(k) / .206 + .5) * 21.4; p.setZ(k, .005 * Math.sin(p.getX(k) * 30 + i) * (.5 - p.getY(k) / .206)) }
      g.setAttribute('stitch', new T.BufferAttribute(stitch, 2))
      paint.userData.knit.yoke.value = i
      const mesh = new T.Mesh(g, paint); mesh.position.set((i - 1) * apart, 0, .010); mesh.name = 'Sample · ' + yokes[i]; mesh.castShadow = mesh.receiveShadow = true
      this.pieces.push({ mesh, paint, lift: 0 }); this.root.add(mesh)
    }
  }
  /** The one that is chosen comes forward. */
  update(dt: number, chosen: number, time: number) {
    this.pieces.forEach((p, i) => {
      p.lift += ((i === chosen ? 1 : 0) - p.lift) * (1 - Math.exp(-7 * dt))
      p.mesh.position.z = .010 + .16 * p.lift; p.mesh.position.y = -.010 * p.lift; p.mesh.scale.setScalar(1 + .32 * p.lift); p.mesh.rotation.y = .03 * Math.sin(time * .8 + i * 2) * (1 - p.lift)
      // It is in the light, and the other two are in the shade.
      p.paint.color.setScalar(.50 + .62 * p.lift)
    })
  }
}

// ---------- on Aron ----------
type Ring = readonly [y: number, w: number, d: number, z: number, row: number]
/** Round the body in the centimetres of his chest: over the jacket, a finger's breadth of wool. */
const torso: readonly Ring[] = (() => {
  const at = (y: number) => { let i = 1; while (i < jacketRings.length - 1 && jacketRings[i][0] < y) i++; const [y0, w0, d0, z0 = 0] = jacketRings[i - 1], [y1, w1, d1, z1 = 0] = jacketRings[i], u = (y - y0) / (y1 - y0); return [w0 + (w1 - w0) * u, d0 + (d1 - d0) * u, z0 + (z1 - z0) * u] as const }
  const rings: Ring[] = []
  for (let r = 0; r <= yokeFrom; r += 2) { const y = -6.2 + r / yokeFrom * 30.2, [w, d, z] = at(Math.max(-3.5, y)), rib = r < hem ? .35 : 0; rings.push([y, w + 1.45 - rib, d + 1.5 - rib, z, r]) }
  for (let r = yokeFrom + 1; r <= neckFrom; r++) { const y = 24 + (r - yokeFrom) / yokeRows * 11.0, [w, d, z] = at(Math.min(35.2, y)); rings.push([y, Math.max(8.3, w + 1.4), Math.max(7.6, d + 1.45), z, r]) }
  // The neck stands up, rolls over and ends.
  for (const [y, w, d, r] of [[36.4, 8.2, 7.6, neckFrom + 1.5], [38.2, 8.1, 7.5, neckFrom + 3], [39.0, 8.5, 7.9, neckFrom + 4], [38.8, 9.0, 8.4, total - .01]] as const) rings.push([y, w, d, -.4, r])
  return rings
})()
const upper: readonly Ring[] = [[-17.6, 4.1, 4.1, 0, 17], [-14, 4.2, 4.25, 0, 20], [-10, 4.4, 4.45, 0, 24.5], [-7, 4.6, 4.65, 0, 28], [-4.4, 4.85, 4.85, 0, 31.5], [-2, 4.95, 4.95, 0, 35], [0, 4.95, 4.95, 0, 38], [1.8, 4.6, 4.6, 0, 41], [3.2, 3.6, 3.6, 0, 44], [4.4, 2.1, 2.1, 0, 47], [4.95, .4, .4, 0, 49]]
const lower: readonly Ring[] = [[-16.3, 3.5, 3.45, 0, 0], [-14.6, 3.6, 3.55, 0, 2], [-12.9, 3.7, 3.65, 0, 4], [-11, 4.0, 4.0, 0, 6], [-7, 4.2, 4.25, 0, 10], [-3.5, 4.3, 4.35, 0, 14], [0, 4.15, 4.2, 0, 17], [1.8, 3.2, 3.3, 0, 19]]
function loft(rings: readonly Ring[], stitches: number, sides = 36) {
  const g = new T.BufferGeometry(), position: number[] = [], stitch: number[] = [], index: number[] = []
  rings.forEach(([y, w, d, z, row], r) => { for (let s = 0; s <= sides; s++) { const v = (s / sides - .5) * 2 * Math.PI; position.push(w * Math.sin(v), y, z + d * Math.cos(v)); stitch.push(s / sides * stitches, row + .02); if (r + 1 < rings.length && s < sides) { const p = r * (sides + 1) + s; index.push(p, p + 1, p + sides + 2, p, p + sides + 2, p + sides + 1) } } })
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setAttribute('stitch', new T.Float32BufferAttribute(stitch, 2)); g.setIndex(index)
  g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(position.length), 3)); normals(g)
  // The seam at the back of the count: both ends of a ring have one normal.
  const n = g.getAttribute('normal') as T.BufferAttribute
  for (let r = 0; r < rings.length; r++) { const i = r * (sides + 1), j = i + sides; a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, j)).normalize(); n.setXYZ(i, a.x, a.y, a.z); n.setXYZ(j, a.x, a.y, a.z) }
  return g
}
const named = (root: T.Object3D, name: string) => { const list: T.Object3D[] = []; root.traverse(q => { if (q.name === name) list.push(q) }); return list }

/** The sweater on a hero's joints. up: centimetres it still has to come down over his head and his raised arms. */
export class Worn {
  readonly paint
  readonly body: T.Mesh
  private readonly parts: T.Mesh[] = []
  private readonly sleeves: { shoulder: T.Object3D; elbow: T.Object3D; upper: T.Mesh; lower: T.Mesh; side: number }[] = []
  private readonly rest: Float32Array
  private up_ = -1
  constructor(light: RoomLight, rig: T.Object3D) {
    const paint = this.paint = knitPaint(light), add = (to: T.Object3D, g: T.BufferGeometry, name: string) => { const mesh = new T.Mesh(g, paint); mesh.name = 'Sweater · ' + name; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; to.add(mesh); return mesh }
    this.body = add(named(rig, 'Body')[0], loft(torso, round, 48), 'body')
    this.rest = Float32Array.from(this.body.geometry.getAttribute('position').array)
    for (const shoulder of named(rig, 'Shoulder')) {
      const elbow = named(shoulder, 'Elbow')[0], one = { shoulder, elbow, upper: add(shoulder, loft(upper, 24), 'upper sleeve'), lower: add(elbow, loft(lower, 24), 'lower sleeve'), side: Math.sign(shoulder.position.x) || 1 }
      this.sleeves.push(one); this.parts.push(one.upper, one.lower)
    }
    this.show(false)
  }
  show(on: boolean) { for (const p of [this.body, ...this.parts]) p.visible = on }
  set yoke(y: Yoke) { this.paint.userData.knit.yoke.value = y }
  /** Down over the head: the wool gives way where the head is. */
  set up(cm: number) {
    // The sleeves hang from its shoulders until his hands come through, and then they go up with his arms.
    // First the shoulder of a sleeve, and from the elbow on when a hand has come that far: wool is no pipe.
    const hang = smooth(cm, 28, 43), droop = smooth(cm, 16, 32)
    this.body.getWorldQuaternion(turn).invert()
    for (const { shoulder, elbow, upper, lower, side } of this.sleeves) {
      const arm = shoulder.getWorldQuaternion(arm_).premultiply(turn), fore = elbow.getWorldQuaternion(fore_).premultiply(turn)
      own.setFromAxisAngle(ahead, side * .72); hung.copy(arm).slerp(own, hang)
      upper.position.set(0, cm, 0).applyQuaternion(back.copy(arm).invert()); upper.quaternion.copy(back).multiply(hung)
      lower.position.copy(elbow.position).applyQuaternion(hung).sub(a.copy(elbow.position).applyQuaternion(arm)); lower.position.y += cm
      own.setFromAxisAngle(ahead, side * .10); hung.copy(fore).slerp(own, droop)
      lower.position.applyQuaternion(back.copy(fore).invert()); lower.quaternion.copy(back).multiply(hung)
    }
    if (cm === this.up_) return
    this.up_ = cm
    // Wide on the way down, so that the jacket stays below it.
    const p = this.body.geometry.getAttribute('position') as T.BufferAttribute, { rest } = this, wide = 1 + .11 * smooth(cm, 0, 7)
    for (let i = 0; i < p.count; i++) {
      const x = rest[3 * i] * wide, y = rest[3 * i + 1] + cm, z = .8 + (rest[3 * i + 2] - .8) * wide, v = (y - 53) / 17
      // His head with its hair, a hand's breadth above the collar.
      const head = v > -1 && v < 1 ? Math.sqrt(1 - v * v) : 0, w = 14.6 * head, d = 14.8 * head, far = head ? Math.hypot(x / w, (z - .8) / d) : 9, k = far < 1 ? 1 / Math.max(.05, far) : 1
      p.setXYZ(i, x * k, y, .8 + (z - .8) * k)
    }
    p.needsUpdate = true
    normals(this.body.geometry)
  }
  /** Both shoulders of it, in the centimetres of his chest: where somebody else's hands have it. */
  hold(side: -1 | 1, out: T.Vector3) { return out.set(side * 13.4, 27.5 + Math.max(0, this.up_), -7.2) }
}
