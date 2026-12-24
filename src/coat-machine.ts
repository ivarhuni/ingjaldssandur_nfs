import * as T from 'three'
import { Parts, pivot, dark, ivory, red, rubber, steel, yellow } from './story-machinery-parts'
import { newBrush, type Brush } from './coat-brush'
import { Spring } from './hands-worker'

// The car wash of Sæból, put together from what lies about on a farm: a hay conveyor with
// slats, oil drums with bristles of every colour, an arch of milking pipes, and one large
// red button. Along x runs the belt, across it (z) stand the drums. Metres of its own.

const paint = () => new T.MeshStandardMaterial({ vertexColors: true, metalness: .28, roughness: .46 })
export const belt = { long: 11.5, half: 1.42, high: .30 } as const
const blue = 0x2f7fd6, green = 0x35a35a, pink = 0xff6f9f, orange = 0xff8a24
const colours = [blue, yellow, red, green, pink, orange]
export type PieceName = 'belt' | 'left post' | 'right post' | 'left drum' | 'right drum' | 'beam' | 'top drum' | 'arch'
export interface Piece { name: PieceName, root: T.Group, home: T.Vector3, /** Where a hammer hits it. */ hit: T.Vector3, /** 0 lies about, 1 in place. */ fit: number, wobble: Spring, pop: Spring }

/** A drum with bristles: long ones, in stripes, round an oil drum. Its axis is y. */
function drum(root: T.Group, tall: number, r: number, wide: number, material: T.Material) {
  const p = new Parts(), spin = pivot(root, 'Drum', 0, 0, 0), hair = pivot(spin, 'Bristles', 0, 0, 0)
  p.add(0x3a6ea8, new T.CylinderGeometry(r, r, tall, 22)); for (const y of [-.32, 0, .32]) p.add(steel, new T.TorusGeometry(r + .004, .014, 6, 24).rotateX(Math.PI / 2).translate(0, y * tall, 0))
  p.bar(steel, .045, [0, -tall / 2 - .14, 0], [0, tall / 2 + .14, 0], 12)
  p.finish(spin, 'Oil drum', material)
  // Each tuft is a thin wedge that droops a little.
  const at: number[] = [], up: number[] = [], tint: number[] = [], c = new T.Color(), rows = Math.round(tall / .085), round = 26
  for (let j = 0; j < rows; j++) for (let i = 0; i < round; i++) {
    const a = (i + (j % 2) * .5) / round * Math.PI * 2, y = ((j + .5) / rows - .5) * tall, x0 = Math.cos(a), z0 = Math.sin(a), k = .86 + .14 * Math.sin(i * 7.3 + j * 3.1), e = wide * k, w = .030, droop = -.05 - .03 * Math.sin(i * 5.1 + j)
    c.setHex(colours[(j + Math.floor(i / 5)) % colours.length])
    const tx = -z0 * w, tz = x0 * w
    const A = [x0 * r - tx, y, z0 * r - tz], B = [x0 * r + tx, y, z0 * r + tz], C = [x0 * e - tx * 1.8, y + droop, z0 * e - tz * 1.8], D = [x0 * e + tx * 1.8, y + droop, z0 * e + tz * 1.8], E = [x0 * (r + e) / 2, y + .022, z0 * (r + e) / 2]
    for (const [P, Q, R] of [[A, B, E], [B, D, E], [D, C, E], [C, A, E]]) { at.push(...P, ...Q, ...R); for (const V of [P, Q, R]) { up.push(V[0] - x0 * r * .4, .35, V[2] - z0 * r * .4); const lit = V === C || V === D ? 1.12 : V === E ? .95 : .55; tint.push(c.r * lit, c.g * lit, c.b * lit) } }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(up.map((_, i) => { const b = i - i % 3; return up[i] / Math.hypot(up[b], up[b + 1], up[b + 2]) }), 3)); g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  hair.add(new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: T.DoubleSide })))
  return { spin, hair }
}

export class Machine {
  readonly root = new T.Group()
  readonly pieces: Piece[] = []
  /** Presses on the button go here. */
  readonly button = new T.Vector3(2.7, 1.05, 3.05)
  private readonly knob: T.Group
  private readonly slats: T.InstancedMesh
  private readonly drums: { root: T.Group, spin: T.Group, hair: T.Group, way: number, side: number }[] = []
  private readonly m = new T.Matrix4()
  private readonly press = new Spring(0, 300, 18)
  private went = 0
  private turn = 0
  /** 0 still, 1 at full speed: the drums. */
  spin = 0
  /** Metres a second of the belt. */
  speed = 0
  /** How far in the side drums stand (0 open, 1 closed on something so wide) and how low the top one hangs (its axis, metres). */
  close = 0
  reach = 1
  low = 3.2
  /** Metres it shakes about: it is in trouble. */
  mad = 0
  private readonly brush: Brush = newBrush()
  constructor() {
    const { root } = this, material = paint(), piece = (name: PieceName, x: number, y: number, z: number, hit: [number, number, number]) => {
      const g = pivot(root, name, x, y, z)
      this.pieces.push({ name, root: g, home: g.position.clone(), hit: new T.Vector3(...hit), fit: 1, wobble: new Spring(0, 260, 7), pop: new Spring(1, 320, 12) })
      return g
    }
    root.name = 'Car wash of drums'
    const p = new Parts(), { long, half, high } = belt
    // ---- the hay conveyor
    const frame = piece('belt', 0, 0, 0, [-2.4, .4, half + .1])
    for (const s of [-1, 1]) {
      p.box(green, [long, .20, .10], [0, high - .10, s * (half + .06)], .02); p.box(yellow, [long, .035, .104], [0, high - .06, s * (half + .062)], .008)
      for (let i = 0; i < 7; i++) p.box(dark, [.12, high - .06, .10], [-long / 2 + .5 + i * (long - 1) / 6, (high - .06) / 2, s * (half + .06)], .01)
    }
    for (const x of [-1, 1]) { p.add(steel, new T.CylinderGeometry(.12, .12, 2 * half, 18).rotateX(Math.PI / 2).translate(x * (long / 2 - .08), high - .13, 0)); p.add(yellow, new T.CylinderGeometry(.15, .15, .05, 18).rotateX(Math.PI / 2).translate(x * (long / 2 - .08), high - .13, half + .14)) }
    p.box(0x20262e, [long - .2, .03, 2 * half], [0, high - .16, 0])
    p.finish(frame, 'Conveyor', material)
    const slat = new Parts(), hold = new T.Group()
    slat.box(rubber, [.20, .045, 2 * half - .04], [0, 0, 0], .012); slat.box(0x59636e, [.05, .05, 2 * half - .10], [0, .018, 0], .010)
    slat.finish(hold, 'Slat', material)
    const one = hold.children[0] as T.Mesh
    this.slats = new T.InstancedMesh(one.geometry, one.material as T.Material, 46)
    this.slats.name = 'Slats'; this.slats.receiveShadow = true; this.slats.frustumCulled = false
    frame.add(this.slats)
    // ---- posts out of fence and gate, with a hay fork's guard
    for (const s of [-1, 1]) {
      const post = piece(s < 0 ? 'left post' : 'right post', 0, 0, s * 2.32, [.1, 1.5, 0])
      for (const x of [-.62, .62]) { p.bar(red, .055, [x, 0, 0], [x * .72, 3.42, 0], 12); p.add(dark, new T.CylinderGeometry(.13, .15, .05, 18).translate(x, .025, 0)) }
      for (const y of [.62, 1.5, 2.4]) p.bar(red, .035, [-.60 + y * .05, y, 0], [.60 - y * .05, y, 0], 10)
      p.box(ivory, [.74, .30, .03], [0, 2.0, s * .05], .02); p.box(blue, [.66, .05, .034], [0, 2.0, s * .052], .01); p.box(blue, [.60, .05, .034], [0, 2.08, s * .052], .01); p.box(blue, [.60, .05, .034], [0, 1.92, s * .052], .01)
      p.finish(post, 'Post', material)
    }
    for (const s of [-1, 1]) {
      const g = piece(s < 0 ? 'left drum' : 'right drum', 0, 1.42, s * 1.72, [.3, .1, s * .2])
      this.drums.push({ root: g, ...drum(g, 2.05, .24, .62, material), way: s, side: s })
    }
    const beam = piece('beam', 0, 3.44, 0, [0, .1, 1.9])
    p.box(red, [.36, .16, 4.9], [0, 0, 0], .03); p.box(yellow, [.364, .05, 4.9], [0, .02, 0], .01)
    p.box(dark, [.42, .34, .46], [0, .22, .9], .04); p.bar(steel, .05, [0, .42, .9], [0, .62, .9], 12); p.bar(dark, .035, [0, .60, .9], [.12, .74, .9], 10)
    for (let i = 0; i < 9; i++) p.oval(colours[i % 6], [.05, .07, .05], [.20, -.02, -2 + i * .5])
    p.finish(beam, 'Beam', material)
    const top = piece('top drum', 0, 3.02, 0, [0, .1, 1.3]), lying = pivot(top, 'Lying', 0, 0, 0)
    lying.rotation.x = Math.PI / 2
    this.drums.push({ root: top, ...drum(lying, 2.7, .20, .56, material), way: 1, side: 0 })
    // ---- the arch: milking pipes with eight shower heads
    const arch = piece('arch', 1.35, 0, 0, [0, 1.4, 2.0])
    p.pipe(steel, .035, [[0, 0, -2.05], [0, 1.6, -2.10], [0, 2.9, -1.75], [0, 3.28, 0], [0, 2.9, 1.75], [0, 1.6, 2.10], [0, 0, 2.05]], 60)
    for (const [y, z] of this.heads) { p.bar(0xd9a441, .028, [0, y, z], [0, y - .10 * Math.sign(y - .9) * (y > 2.6 ? 1 : 0), z * .94], 10, .062) }
    p.finish(arch, 'Shower arch', material)
    // ---- the button, on a milk churn
    const desk = pivot(root, 'Button', this.button.x, 0, this.button.z)
    p.add(steel, new T.LatheGeometry([[0, 0], [.21, 0], [.23, .05], [.23, .55], [.15, .70], [.15, .80], [.19, .82], [.19, .86], [0, .86]].map(([r, y]) => new T.Vector2(r, y)), 28))
    p.box(yellow, [.40, .08, .40], [0, .90, 0], .03)
    p.finish(desk, 'Churn', material)
    this.knob = pivot(desk, 'Knob', 0, .94, 0)
    p.add(red, new T.SphereGeometry(.155, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .75, 1)); p.add(red, new T.CylinderGeometry(.155, .155, .05, 24).translate(0, -.02, 0))
    p.finish(this.knob, 'Red button', material)
    root.traverse(o => { if (o instanceof T.Mesh) { o.castShadow = o !== this.slats; o.receiveShadow = true } })
    this.update(0)
  }
  /** The shower heads on the arch, in the arch's own height and depth. */
  readonly heads: readonly (readonly [number, number])[] = [[.8, -2.06], [1.6, -2.10], [2.45, -1.95], [3.16, -.9], [3.16, .9], [2.45, 1.95], [1.6, 2.10], [.8, 2.06]]
  push() { this.press.v = -3.2 }
  /** What the drums touch now, in the world: everything between x - r and x + r. */
  slab(r = .62): Brush {
    const b = this.brush, { root, m } = this
    b.was.copy(b.now)
    root.updateWorldMatrix(true, false)
    m.copy(root.matrixWorld).invert()
    b.now.set(1 / r, 0, 0, 0, 0, 1 / 2.1, 0, -1.7 / 2.1, 0, 0, 1 / 2, 0, 0, 0, 0, 1).multiply(m)
    b.from.set(root.position.x, root.position.y, root.position.z, 2)
    b.round = 6; b.hard = .55; b.far = 1e6
    return b
  }
  update(dt: number) {
    const { root } = this
    this.turn += dt * (1.2 + 11 * this.spin) * +(this.spin > .01)
    this.went += this.speed * dt
    const n = this.slats.count, gap = (belt.long - .3) / n
    for (let i = 0; i < n; i++) { const x = ((i * gap + this.went) % (n * gap) + n * gap) % (n * gap) - n * gap / 2; this.slats.setMatrixAt(i, this.m.makeTranslation(x, belt.high - .06, 0)) }
    this.slats.instanceMatrix.needsUpdate = true
    for (const d of this.drums) {
      d.spin.rotation.y = this.turn * d.way
      // Standing still the bristles hang; at speed they stand out.
      const out = .70 + .30 * Math.min(1, this.spin * 1.6)
      d.hair.scale.set(out, 1 + .10 * (1 - out), out)
    }
    for (const q of this.pieces) {
      const w = q.wobble.to(0, dt), s = q.pop.to(1, dt), drum = q.name.endsWith('drum')
      if (q.fit < 1) continue
      q.root.position.copy(q.home)
      if (q.name === 'left drum') q.root.position.z = -1.72 + (1.72 - this.reach - .42) * this.close
      if (q.name === 'right drum') q.root.position.z = 1.72 - (1.72 - this.reach - .42) * this.close
      if (q.name === 'top drum') q.root.position.y = this.low
      q.root.rotation.set(0, 0, w * .25 + (drum ? .03 * this.mad * Math.sin(this.turn * 3 + q.home.z) : 0)); q.root.scale.setScalar(s)
    }
    this.knob.position.y = .94 + .06 * Math.max(-1, this.press.to(0, dt))
    root.rotation.z = .012 * this.mad * Math.sin(this.turn * 2.3); root.rotation.x = .010 * this.mad * Math.sin(this.turn * 3.1)
  }
  dispose() { this.root.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } }); this.slats.dispose(); this.root.removeFromParent() }
}

/** A slab of cast concrete with a kerb and a grate in it: the washing place. Its top is flat and its middle is at the origin. */
export function washplace(long: number, wide: number, drain: readonly [number, number], height = .22) {
  const root = new T.Group(), p = new Parts(), stone = 0xa9aba6
  root.name = 'Washing place'
  const slab = new T.Mesh(new T.BoxGeometry(long, height + 1.2, wide).translate(0, -(height + 1.2) / 2, 0), new T.MeshStandardMaterial({ color: stone, roughness: .86 }))
  slab.material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vSlab;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSlab = position;')
    shader.fragmentShader = `varying vec3 vSlab;
      float slabDice(vec2 p) { p = fract(p*vec2(.1031,.1137)); p += dot(p,p.yx + 33.33); return fract((p.x + p.y)*p.x); }
      float slabNoise(vec2 p) { vec2 i = floor(p), f = p - i; f = f*f*(3. - 2.*f); return mix(mix(slabDice(i),slabDice(i + vec2(1.,0.)),f.x),mix(slabDice(i + vec2(0.,1.)),slabDice(i + vec2(1.,1.)),f.x),f.y); }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = vSlab.y > -.01 ? vSlab.xz : vSlab.xy + vSlab.z; float a = slabNoise(q*.6), b = slabNoise(q*3.1), c = slabNoise(q*34.), d = slabNoise(q*vec2(1.2,17.));
        diffuseColor.rgb *= .74 + .30*a + .14*b + .10*(c - .5) + .07*(d - .5);
        // Cast in fields three metres wide, with a joint between them.
        vec2 j = abs(fract(q/3. + .5) - .5)*3.; float seam = min(j.x,j.y);
        diffuseColor.rgb *= mix(.45,1.,smoothstep(.006,.022,seam)); }`)
  }
  slab.material.customProgramCacheKey = () => 'washing-place'
  slab.receiveShadow = true
  root.add(slab)
  for (const s of [-1, 1]) { p.box(yellow, [long + .24, .10, .12], [0, .01, s * (wide / 2 + .06)], .025) }
  for (let i = 0; i < Math.round(long); i += 2) for (const s of [-1, 1]) p.box(dark, [.5, .102, .122], [-long / 2 + .5 + i, .011, s * (wide / 2 + .06)], .02)
  // The grate.
  const [x, z] = drain
  p.add(0x0b0e12, new T.CylinderGeometry(.30, .30, .012, 28).translate(x, .004, z)); p.add(steel, new T.TorusGeometry(.31, .022, 8, 32).rotateX(Math.PI / 2).translate(x, .010, z))
  for (let i = -3; i <= 3; i++) { const w = Math.sqrt(.30 ** 2 - (i * .08) ** 2); p.box(0x59636e, [2 * w, .016, .030], [x, .014, z + i * .08], .004) }
  p.finish(root, 'Kerb and grate', paint())
  return root
}
