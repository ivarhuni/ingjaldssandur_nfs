import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Borrowed, ownSurface } from '../../coat-house'
import { coatTile } from '../../coat-tile'
import { farmShape, span } from '../../farm-models'
import { farmSurfaces } from '../../farm-surface'
import { fastNormals } from '../../fast-normals'
import type { FieldContext } from '../../field'
import { gpuJob } from '../../gpu-jobs'
import { dispose as give } from '../../scene-assets'
import { clearGround } from '../../meadow-clear'
import { Parts, type Point } from '../../story-machinery-parts'
import { volumeSky } from '../../volume-atlas'
import { Faces } from './faces'
import { haySheaf } from './gear'
import { boardPaint, gearPaint, Indoors, muckPaint, wallPaint } from './indoors'
import { bays, ceiling, clamp, dice, doorway, floor, hatch, hatchTop, lamps, manger, muck, pits, ramp, room, settle, skylight, soft, window_ } from './layout'
import { Layer } from './muck'
import type { HousePort } from './stage'
import { Work } from './work'

// The front sheep house of Brekka, as it stands in the valley, with its middle yard door for
// once a real one and a dung hatch beside it. Behind them what the valley never sees: the brown floor of a
// winter on pale boards, the long manger full of hay, one window, a pane in the roof, two lamps. Outside
// stand two pits for the lorries, so deep that the rims of their beds lie under the hatch and at the sill.

const lime = 0xe6dfcc, plank = 0xc9a46a, old = 0xa98350, beam = 0x7a5a38, worn = 0xb08a55, iron = 0x6d7276, dark = 0x23201c, white = 0xf4f0e4
const paintKind = ['paint', 'metal'].map(n => farmSurfaces.indexOf(n))

/** The middles of the two doors of the valley's house that are not there for this visit: the yard door, and the one where the hatch is now. */
const gone = [0, -3.25] as const, metres = span
/** The house without them: every triangle of their leaves and of the dark behind them. */
export function openGable(source: T.BufferGeometry) {
  const { position: p, make } = source.attributes, index = source.index!, list: number[] = []
  for (let i = 0; i < index.count; i += 3) {
    const v = [index.getX(i), index.getX(i + 1), index.getX(i + 2)], mean = (get: (k: number) => number) => (get(v[0]) + get(v[1]) + get(v[2])) / 3
    const across = mean(k => p.getX(k)), x = Math.min(...gone.map(at => Math.abs(across - at))), y = mean(k => p.getY(k)), z = v.map(k => p.getZ(k)), low = Math.min(...z), high = Math.max(...z), kind = Math.round(make.getX(v[0]) * 255)
    if (low > 12.04 && high < 12.21 && x < 1.13 && y > -.01 && y < 2.03) {
      const leaf = kind === 4 || kind === 5 || paintKind.includes(kind), behind = high < 12.075, middle = x < .9 && y < 1.9 && y > .03 && kind !== 0
      if (leaf || behind || middle) continue
    }
    list.push(...v)
  }
  // Where the second one was the wall goes on, in its own paint: one plane, and the hatch is cut out of it afterwards.
  const { normal, uv } = source.attributes, corners = [[-4.40, -.05], [-2.10, -.05], [-2.10, 2.04], [-4.40, 2.04]] as const
  let like = 0, near = Infinity
  for (let k = 0; k < p.count; k++) if (!Math.round(make.getX(k) * 255) && normal.getZ(k) > .9 && Math.abs(p.getZ(k) - 12.25) < .02) { const far = Math.hypot(p.getX(k) + 1.5, p.getY(k) - 1); if (far < near) { near = far; like = k } }
  const g = new T.BufferGeometry(), at = p.count
  for (const [name, a] of Object.entries(source.attributes)) {
    const was = a as T.BufferAttribute, size = was.itemSize, Of = was.array.constructor as new (n: number) => T.TypedArray, array = new Of((at + 4) * size), next = new T.BufferAttribute(array, size, was.normalized)
    array.set(was.array)
    corners.forEach(([x, y], n) => {
      for (let c = 0; c < size; c++) array[(at + n) * size + c] = was.array[like * size + c]
      if (was === p) next.setXYZ(at + n, x, y, 12.25)
      // Its pattern is measured in metres along the wall.
      else if (was === uv) next.setXY(at + n, uv.getX(like) + (x - p.getX(like)) / metres, uv.getY(like) + (y - p.getY(like)) / metres)
    })
    g.setAttribute(name, next)
  }
  list.push(at, at + 1, at + 2, at, at + 2, at + 3)
  g.setIndex(list)
  g.boundingSphere = source.boundingSphere?.clone() ?? null
  return g
}
/** What the valley of plain boxes has painted on these walls in one sheet with the other houses': all of it that lies on this gable is folded away, and comes back with the call it returns. */
export function unpaint(sheet: T.Mesh, house: T.Matrix4) {
  sheet.updateWorldMatrix(true, false)
  const { index, attributes: { position: p } } = sheet.geometry, v = new T.Vector3(), to = house.clone().multiply(sheet.matrixWorld)
  if (!index) return () => {}
  const old = index.array.slice()
  for (let i = 0; i < index.count; i += 3) {
    let inside = true
    for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, old[i + k]).applyMatrix4(to); inside &&= Math.abs(v.x) < 5.1 && v.z > 11.9 && v.z < 12.8 && v.y > -1 && v.y < 4 }
    if (inside) index.array[i + 1] = index.array[i + 2] = index.array[i]
  }
  index.needsUpdate = true
  return () => { index.array.set(old); index.needsUpdate = true }
}

/** Cuts a hole with straight edges through every triangle that lies wholly between two planes: across is the axis of the hole's width (0 x, 2 z), hole its corners against the clock in (across, y). */
export function pierce(source: T.BufferGeometry, across: 0 | 2, hole: readonly (readonly [number, number])[], from: number, to: number) {
  type Corner = [number, number, number]
  const { position: p } = source.attributes, index = source.index!, list: number[] = [], fresh: { of: Corner, w: Corner }[] = [], deep = across ? 0 : 2
  const u0 = Math.min(...hole.map(h => h[0])), u1 = Math.max(...hole.map(h => h[0])), v0 = Math.min(...hole.map(h => h[1])), v1 = Math.max(...hole.map(h => h[1]))
  for (let i = 0; i < index.count; i += 3) {
    const of: Corner = [index.getX(i), index.getX(i + 1), index.getX(i + 2)], u = of.map(k => p.getComponent(k, across)), v = of.map(k => p.getY(k)), d = of.map(k => p.getComponent(k, deep))
    if (Math.min(...d) < from || Math.max(...d) > to || Math.max(...u) <= u0 || Math.min(...u) >= u1 || Math.max(...v) <= v0 || Math.min(...v) >= v1) { list.push(...of); continue }
    let piece: Corner[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
    const kept: Corner[][] = []
    for (let k = 0; k < hole.length && piece.length > 2; k++) {
      const [ax, ay] = hole[k], [bx, by] = hole[(k + 1) % hole.length], far = (w: Corner) => (bx - ax) * (w[0] * v[0] + w[1] * v[1] + w[2] * v[2] - ay) - (by - ay) * (w[0] * u[0] + w[1] * u[1] + w[2] * u[2] - ax)
      const inn: Corner[] = [], out: Corner[] = []
      piece.forEach((a, n) => {
        const b = piece[(n + 1) % piece.length], fa = far(a), fb = far(b)
        if (fa >= 0) inn.push(a); if (fa <= 0) out.push(a)
        if (fa * fb < 0) { const t = fa / (fa - fb), m: Corner = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; inn.push(m); out.push(m) }
      })
      if (out.length > 2) kept.push(out)
      piece = inn
    }
    for (const q of kept) { const at = p.count + fresh.length; for (const w of q) fresh.push({ of, w }); for (let n = 1; n < q.length - 1; n++) list.push(at, at + n, at + n + 1) }
  }
  const g = new T.BufferGeometry()
  for (const [name, a] of Object.entries(source.attributes)) {
    const was = a as T.BufferAttribute, size = was.itemSize, Of = was.array.constructor as new (n: number) => T.TypedArray, array = new Of((was.count + fresh.length) * size), next = new T.BufferAttribute(array, size, was.normalized)
    for (let k = 0; k < was.count; k++) for (let c = 0; c < size; c++) next.setComponent(k, c, was.getComponent(k, c))
    const whole = name === 'make'
    fresh.forEach(({ of, w }, n) => { for (let c = 0; c < size; c++) next.setComponent(was.count + n, c, whole ? was.getComponent(of[0], c) : of.reduce((sum, k, m) => sum + w[m] * was.getComponent(k, c), 0)) })
    g.setAttribute(name, next)
  }
  g.setIndex(list)
  g.boundingSphere = source.boundingSphere?.clone() ?? null
  return g
}
/** A slab between four corners (seen from its face, against the clock), so thick away from it. */
function slab(p: Parts, hex: number, corners: readonly Point[], thick: number) {
  const [a, b, c, d] = corners.map(q => new T.Vector3(...q)), n = b.clone().sub(a).cross(d.clone().sub(a)).normalize(), g = new T.BufferGeometry(), at: number[] = [], index: number[] = []
  const quad = (...q: T.Vector3[]) => { const o = at.length / 3; for (const v of q) at.push(v.x, v.y, v.z); index.push(o, o + 1, o + 2, o, o + 2, o + 3) }
  const [e, f, h, i] = [a, b, c, d].map(v => v.clone().addScaledVector(n, -thick))
  quad(a, b, c, d); quad(e, i, h, f); quad(a, e, f, b); quad(b, f, h, c); quad(c, h, i, d); quad(d, i, e, a)
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(at.length / 3 * 2), 2))
  g.setIndex(index)
  fastNormals(g)
  p.add(hex, g)
}
const tone = (hex: number, k: number) => new T.Color(hex).multiplyScalar(k).getHex()
/** The hatch, corner by corner against the clock as one sees it with x to the right. */
const l = hatch.x - hatch.wide / 2, r = hatch.x + hatch.wide / 2
let knee = l
while (hatchTop(knee) < hatch.top - 1e-3) knee += .01
const opening: readonly (readonly [number, number])[] = [[l, hatch.sill], [r, hatch.sill], [r, hatch.top], [knee, hatch.top], ...knee > l + .02 ? [[l, hatchTop(l)] as const] : []]

export class House implements HousePort {
  /** Everything here is in the frame of the house. */
  readonly root = new T.Group()
  readonly yaw: number
  readonly light = new Indoors()
  /** What one stands on, in the frame of the house: boards, the ramp, or the yard. */
  readonly foot: (x: number, z: number) => number
  readonly layer: Layer
  private readonly borrowed: Borrowed
  private readonly near = new T.Group()
  private readonly leaves: [T.Group, T.Group] = [new T.Group(), new T.Group()]
  private readonly shades: [T.Group, T.Group] = [new T.Group(), new T.Group()]
  private readonly pane: T.MeshBasicMaterial
  private readonly bulbs = new T.MeshBasicMaterial({ color: 0xffd9a0 })
  private readonly motes: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private readonly straws: T.InstancedMesh
  private readonly window: Faces
  private readonly inverse = new T.Matrix4()
  private readonly v = new T.Vector3()
  private readonly grass: () => void
  private readonly painted?: () => void
  private readonly free = gpuJob(r => coatTile.bake(r))
  private readonly borrowedThings: Work[] = []
  private opened = 0
  private swing = 0
  private swung = 9
  private time = 0
  /** 1 as always; less while one thing alone is to be seen. */
  dim = 1
  /** The light of the pane in the roof on the last lump, 0 to 1. */
  pool = 0
  /** Straw on the boards, 0 to 1: it comes down from under the roof. */
  strewn = 0
  private drawn = -1

  constructor(private readonly ctx: FieldContext, readonly rich: 0 | 1 | 2) {
    const { root, light } = this, borrowed = this.borrowed = new Borrowed(ctx.root, 'Farms · brekka-sheepFront')
    root.name = 'Moka · the sheep house'
    root.applyMatrix4(borrowed.place)
    ctx.root.add(root)
    root.updateMatrixWorld(true)
    this.inverse.copy(root.matrixWorld).invert()
    light.from.copy(this.inverse)
    if (!borrowed.lod) { let top: T.Object3D = ctx.root; while (top.parent) top = top.parent; const sheet = top.getObjectByName('Brekka · fjárhús'); if (sheet instanceof T.Mesh) this.painted = unpaint(sheet, this.inverse) }
    const m = root.matrixWorld.elements
    this.yaw = Math.atan2(m[8], m[10])
    const yard = (x: number, z: number) => { this.at(x, 0, z, this.v); return ctx.ground(this.v.x, this.v.z) - m[13] }
    this.foot = (x, z) => z < ramp.from ? floor : z < ramp.to && x > ramp.x0 && x < ramp.x1 ? floor + (ramp.drop - floor) * (z - ramp.from) / (ramp.to - ramp.from) : yard(x, z)
    // ---- the valley's own house round it, with its holes
    const shape = farmShape('brekka-sheepFront', 0)
    const w0 = window_.z - window_.wide / 2, w1 = window_.z + window_.wide / 2, w2 = window_.sill, w3 = window_.sill + window_.high
    const shell = shape ? new T.Mesh(pierce(pierce(openGable(shape), 0, opening, 11.9, 12.5), 2, [[w0, w2], [w1, w2], [w1, w3], [w0, w3]], -5.1, -4.5), ownSurface(ctx.light, ctx.winter, borrowed.material)) : this.bare()
    shell.name = 'Moka · walls and roof'
    shell.castShadow = shell.receiveShadow = true
    root.add(shell, this.near)
    const gear = gearPaint()
    this.boards()
    this.walls(w0, w1)
    this.timber(gear)
    this.doors(gear)
    this.shutter(gear)
    this.outside(gear, yard)
    this.glow = this.threshold(yard)
    this.pane = this.panes()
    this.layer = new Layer(muckPaint())
    this.near.add(this.layer.mesh)
    this.hay()
    this.straws = this.strew()
    this.motes = this.dust()
    this.window = new Faces()
    this.near.add(this.window.root)
    for (const o of root.children) if (o !== shell && o.name !== 'Moka · outside' && o.name !== 'Moka · old door') light.dress(o)
    this.near.traverse(o => { if (o instanceof T.Mesh && !(o.material instanceof T.MeshBasicMaterial)) { o.receiveShadow = true; o.castShadow = false } })
    const a = this.at(-1.2, 0, 16.5, new T.Vector3()), b = this.at(-1.6, 0, 7.4, new T.Vector3())
    this.grass = clearGround({ x: a.x, z: a.z, long: 14, wide: 20, yaw: this.yaw, left: 0, edge: 1.5 }, { x: b.x, z: b.z, long: 6.6, wide: 9.6, yaw: this.yaw, left: 0, edge: .25 })
    this.update(0)
  }
  /** The two men, their tools and all that flies: made once for the three beats, and only for a visit that has them. */
  get work() { return this.borrowedThings[0] ??= new Work(this, this.ctx, this.rich) }

  // ---------- what it is made of ----------
  /** The farm did not come down: a plain roof and plain walls round the same room. */
  private bare() {
    const p = new Parts(), { left, right, back, front } = room, e = .35, up = (x: number) => ceiling(x) + .10
    for (const [x0, x1] of [[left - e, 0], [0, -left + e]] as const) slab(p, 0x7d8a90, [[x0, up(x0), front + .3], [x1, up(x1), front + .3], [x1, up(x1), back - .3], [x0, up(x0), back - .3]], .05)
    p.box(lime, [.05, ceiling(right), front - back], [right + .1, ceiling(right) / 2, (front + back) / 2])
    return p.finish(new T.Group(), 'Moka · walls and roof', new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: T.DoubleSide }))
  }
  private boards() {
    const wide = room.right - room.left, long = room.front - room.back, mesh = new T.Mesh(new T.PlaneGeometry(wide, long).rotateX(-Math.PI / 2).translate((room.left + room.right) / 2, floor, (room.back + room.front) / 2), boardPaint())
    mesh.name = 'Moka · boards'
    this.near.add(mesh)
  }
  private walls(wl: number, wr: number) {
    const p = new Parts(), { left, right, back, front } = room, top = window_.sill + window_.high, eave = ceiling(left) + .06
    const wall = (z0: number, z1: number, y0: number, y1: number) => slab(p, lime, [[left + .035, y0, z1], [left + .035, y0, z0], [left + .035, y1, z0], [left + .035, y1, z1]], .05)
    wall(back, wl, 0, eave); wall(wr, front, 0, eave); wall(wl, wr, 0, window_.sill); wall(wl, wr, top, eave)
    // The deep white sill, the sides of the window and its frame.
    slab(p, white, [[left - .16, window_.sill, wl], [left - .16, window_.sill, wr], [left + .05, window_.sill, wr], [left + .05, window_.sill, wl]], .04)
    for (const z of [wl + .012, wr - .012]) p.box(white, [.16, window_.high, .024], [left - .08, window_.sill + window_.high / 2, z])
    p.box(white, [.16, .024, window_.wide], [left - .08, top - .012, window_.z])
    for (const z of [wl + .04, wr - .04]) p.box(white, [.05, window_.high, .06], [left - .10, window_.sill + window_.high / 2, z])
    for (const y of [window_.sill + .04, top - .05]) p.box(white, [.05, .07, window_.wide], [left - .10, y, window_.z])
    // The gable with the door and the hatch.
    const gable = new T.Shape([[left, 0], [-doorway.half - .02, 0], [-doorway.half - .02, doorway.high + .02], [doorway.half + .02, doorway.high + .02], [doorway.half + .02, 0], [right, 0], [right, ceiling(right) + .06], [0, ceiling(0) + .06], [left, eave]].map(([x, y]) => new T.Vector2(x, y)))
    gable.holes.push(new T.Path(opening.map(([x, y]) => new T.Vector2(x, y))))
    p.add(lime, new T.ExtrudeGeometry(gable, { depth: .03, bevelEnabled: false }).translate(0, 0, front))
    // The white frame of the hatch: broad boards inside, and the depth of the wall behind them.
    opening.forEach(([ax, ay], k) => {
      const [bx, by] = opening[(k + 1) % opening.length], a = Math.atan2(by - ay, bx - ax), long = Math.hypot(bx - ax, by - ay), nx = Math.sin(a), ny = -Math.cos(a)
      const lay = (wide: number, thick: number, out: number, z: number, more: number, r: number) => p.add(white, new RoundedBoxGeometry(long + more, wide, thick, 1, r).rotateZ(a).translate((ax + bx) / 2 + nx * out, (ay + by) / 2 + ny * out, z))
      lay(.15, .06, .075, front - .02, .28, .012); lay(.03, .24, .012, front + .10, .02, .004)
    })
    for (const s of [-1, 1]) p.box(beam, [.21, doorway.high + .06, .08], [s * (doorway.half + .035), doorway.high / 2 + .03, front - .02], .02)
    p.box(beam, [2 * doorway.half + .34, .15, .09], [0, doorway.high + .095, front - .02], .025)
    // The far wall and the one behind the manger are planks.
    for (let x = left, k = 0; x < right - .01; k++) {
      const w = Math.min(.225, right - x), mid = x + w / 2
      p.box(tone(k % 3 ? plank : old, .90 + .1 * Math.sin(k * 4.1)), [w - .008, ceiling(mid) + .05, .03 + .008 * (k % 2)], [mid, (ceiling(mid) + .05) / 2, back - .01], .004)
      x += w
    }
    for (let y = .02, k = 0; y < ceiling(right); k++, y += .235) p.box(tone(k % 2 ? plank : old, .90 + .12 * Math.sin(k * 2.7)), [.03 + .008 * (k % 2), .227, front - back], [right + .01, y + .117, (front + back) / 2], .004)
    // The roof boards, with room for the pane.
    const sx0 = skylight.x - skylight.wide / 2, sx1 = skylight.x + skylight.wide / 2, sz0 = skylight.z - skylight.long / 2, sz1 = skylight.z + skylight.long / 2
    const roof = (x0: number, x1: number, z0: number, z1: number) => {
      const n = Math.max(1, Math.round((z1 - z0) / .24))
      for (let k = 0; k < n; k++) { const a = z0 + (z1 - z0) * k / n, b = z0 + (z1 - z0) * (k + 1) / n - .006; slab(p, tone(k % 4 === 1 ? old : plank, .84 + .08 * Math.sin(k * 3.3 + x0)), [[x0, ceiling(x0), a], [x1, ceiling(x1), a], [x1, ceiling(x1), b], [x0, ceiling(x0), b]], .02) }
    }
    roof(left, sx0, back, front); roof(sx1, 0, back, front); roof(sx0, sx1, back, sz0); roof(sx0, sx1, sz1, front); roof(0, right, back, front)
    for (const x of [sx0, sx1]) p.box(tone(plank, .92), [.03, .24, skylight.long + .06], [x, ceiling(x) + .085, skylight.z])
    for (const z of [sz0, sz1]) slab(p, tone(plank, .92), [[sx0, ceiling(sx0) - .03, z], [sx1, ceiling(sx1) - .03, z], [sx1, ceiling(sx1) + .16, z], [sx0, ceiling(sx0) + .16, z]], .03)
    // The threshold.
    p.box(tone(plank, .9), [2 * doorway.half - .02, .15, .30], [0, floor - .072, 12.20], .02)
    p.finish(this.near, 'Moka · inside', wallPaint())
  }
  /** Few and fat, round at the edges, held by wooden pegs. */
  private timber(gear: T.Material) {
    const p = new Parts(), { right, back, front, left } = room
    const lean = (x0: number, x1: number, z: number, deep: number) => {
      const a = Math.atan2(ceiling(x1) - ceiling(x0), x1 - x0), long = Math.hypot(ceiling(x1) - ceiling(x0), x1 - x0)
      p.add(tone(beam, 1.05), new RoundedBoxGeometry(long, deep, .17, 2, .03).rotateZ(a).translate((x0 + x1) / 2, (ceiling(x0) + ceiling(x1)) / 2 - deep / 2 - .005, z))
    }
    for (const z of [4.55, 6.35, 8.02]) { lean(left, 0, z, .125); lean(0, right, z, .125) }
    lean(0, right, 10.4, .125)
    p.box(beam, [.17, .22, front - back], [0, ceiling(0) - .11, (front + back) / 2], .035)
    for (const z of [4.55, 6.35, 8.02, 10.4]) for (const s of [-1, 1]) p.bar(worn, .018, [s * .07, ceiling(0) - .19, z - .115], [s * .07, ceiling(0) - .19, z + .115], 8)
    // ---- the manger along the wall: a trough, and slats that hold the hay
    const mid = (manger.from + manger.to) / 2, len = manger.to - manger.from
    p.box(plank, [.05, .34, len], [manger.x, floor + .17, mid], .015)
    p.box(worn, [.085, .07, len + .06], [manger.x, floor + .36, mid], .03)
    p.box(old, [manger.back - manger.x, .03, len], [(manger.x + manger.back) / 2, floor + .06, mid])
    const posts = 5
    for (let k = 0; k <= posts; k++) { const z = manger.from + len * k / posts; p.box(beam, [.12, 1.25, .12], [manger.x + .03, floor + .60, z], .03); p.bar(worn, .016, [manger.x - .045, floor + .98, z], [manger.x + .11, floor + .98, z], 8) }
    p.box(worn, [.075, .085, len + .1], [manger.x + .02, floor + 1.0, mid], .03)
    for (let k = 0, z = manger.from + .24; z < manger.to - .12; k++, z += .27) if (Math.abs((z - manger.from) / len * posts % 1 - .5) < .42) p.bar(tone(plank, .95 + .1 * Math.sin(k * 5)), .019, [manger.x + .02, floor + .36, z], [manger.x + .02, floor + .98, z], 8)
    p.finish(this.near, 'Moka · timber', gear).castShadow = true
    // ---- the lamps swing from the roof
    lamps.forEach((at, i) => {
      const q = new Parts(), g = this.shades[i], cord = ceiling(at.x) - at.y
      q.bar(dark, .008, [0, 0, 0], [0, -cord + .12, 0], 6)
      q.bar(0x2e4a3c, .235, [0, -cord - .07, 0], [0, -cord + .08, 0], 32, .055)
      q.bar(0x2e4a3c, .055, [0, -cord + .08, 0], [0, -cord + .15, 0], 14, .035)
      q.bar(0xfff3d9, .222, [0, -cord - .072, 0], [0, -cord - .064, 0], 32)
      q.finish(g, 'Moka · lamp', gear).castShadow = true
      const bulb = new T.Mesh(new T.SphereGeometry(.062, 16, 12).translate(0, -cord - .085, 0), this.bulbs)
      bulb.name = 'Moka · bulb'
      g.position.set(at.x, ceiling(at.x), at.z); g.add(bulb)
      this.near.add(g)
    })
  }
  /** Two leaves, teal outside, bare boards inside. They open inwards: outside stand the lorries. */
  private doors(gear: T.Material) {
    this.leaves.forEach((leaf, i) => {
      const s = i ? 1 : -1, d = new Parts()
      for (let k = 0; k < 6; k++) d.box(tone(0x2d7a72, .94 + .08 * Math.sin(k * 2.9 + i)), [.160, 1.90, .022], [-s * (.10 + k * .1765), 0, .014], .004)
      for (let k = 0; k < 6; k++) d.box(tone(lime, .84 + .06 * Math.sin(k * 3.7 + i)), [.160, 1.90, .016], [-s * (.10 + k * .1765), 0, -.006], .002)
      for (const y of [-.66, .66]) d.box(worn, [1.0, .15, .035], [-s * .525, y, -.03], .012)
      d.add(worn, new RoundedBoxGeometry(1.52, .12, .03, 1, .01).rotateZ(-s * .93).translate(-s * .525, 0, -.028))
      d.bar(iron, .016, [-s * .93, -.10, -.075], [-s * .93, .16, -.075], 8)
      d.finish(leaf, 'Moka · leaf of the door', gear).castShadow = true
      leaf.position.set(s * (doorway.half - .035), 1.08, 12.17)
      this.root.add(leaf)
    })
  }
  /** The shutter of the hatch hangs down outside and leads over the rim of the bed; when the work is done it is shut. */
  private shutter(gear: T.Material) {
    const g = new T.Group()
    g.name = 'Moka · old door'
    const down = new Parts(), shut = new Parts()
    slab(down, tone(white, .92), [[l, hatch.sill - .02, 12.20], [l, .70, 12.52], [r, .70, 12.52], [r, hatch.sill - .02, 12.20]], .035)
    down.finish(this.hung[0], 'Moka · shutter', gear)
    const n = 9, w = hatch.wide / n, high = hatch.top - hatch.sill
    for (let k = 0; k < n; k++) shut.box(tone(0x2d7a72, .94 + .08 * Math.sin(k * 2.9)), [w - .010, high - .02, .03], [l + (k + .5) * w, hatch.sill + high / 2, 12.235], .005)
    for (const y of [hatch.sill + .22, hatch.top - .22]) shut.box(iron, [hatch.wide - .2, .07, .02], [hatch.x, y, 12.258], .006)
    shut.finish(this.hung[1], 'Moka · shutter', gear)
    g.traverse(o => { o.receiveShadow = true })
    this.hung[1].visible = false
    g.add(...this.hung)
    this.root.add(g)
  }
  private readonly hung = [new T.Group(), new T.Group()] as const
  /** The ramp, and the two pits: the land is drawn last of all, so a lid that only writes depth keeps it out of them. */
  private outside(gear: T.Material, yard: (x: number, z: number) => number) {
    const g = new T.Group(), o = new Parts()
    g.name = 'Moka · outside'
    const long = ramp.to - ramp.from, tilt = Math.atan2(floor - ramp.drop, long)
    for (let k = 0; k < 9; k++) { const w = (ramp.x1 - ramp.x0) / 9; o.box(tone(plank, .92 + .10 * Math.sin(k * 4.7)), [w - .012, .07, long], [ramp.x0 + (k + .5) * w, (floor + ramp.drop) / 2 - .038, (ramp.from + ramp.to) / 2], .012, tilt) }
    for (const x of [ramp.x0 + .1, ramp.x1 - .1]) o.box(beam, [.14, .16, long - .1], [x, (floor + ramp.drop) / 2 - .15, (ramp.from + ramp.to) / 2], .02, tilt)
    const lid: number[] = [], index: number[] = []
    for (const p of pits) {
      // Lined with planks, a kerb of timber on top.
      const wall = (ax: number, az: number, bx: number, bz: number) => {
        const n = Math.round(Math.hypot(bx - ax, bz - az) / .5)
        for (let k = 0; k < n; k++) {
          const x0 = ax + (bx - ax) * k / n, z0 = az + (bz - az) * k / n, x1 = ax + (bx - ax) * (k + 1) / n, z1 = az + (bz - az) * (k + 1) / n, y0 = Math.min(yard(x0, z0), floor - .05) + .06, y1 = Math.min(yard(x1, z1), floor - .05) + .06
          slab(o, tone(k % 3 ? old : plank, .62 + .08 * Math.sin(k * 3.1)), [[x0, p.y, z0], [x1, p.y, z1], [x1, y1, z1], [x0, y0, z0]], .08)
          o.bar(worn, .055, [x0, y0, z0], [x1, y1, z1], 8)
        }
      }
      wall(p.x0, p.z0, p.x0, p.z1); wall(p.x0, p.z1, p.x1, p.z1); wall(p.x1, p.z1, p.x1, p.z0); wall(p.x1, p.z0, p.x0, p.z0)
      o.box(0x6f675a, [p.x1 - p.x0, .1, p.z1 - p.z0], [(p.x0 + p.x1) / 2, p.y - .05, (p.z0 + p.z1) / 2])
      const nx = Math.ceil((p.x1 - p.x0) / .5), nz = Math.ceil((p.z1 - p.z0) / .5), from = lid.length / 3
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        const x = p.x0 + (p.x1 - p.x0) * i / nx, z = p.z0 + (p.z1 - p.z0) * j / nz
        lid.push(x, yard(x, z) + .05, z)
        if (i && j) { const k = from + i * (nz + 1) + j; index.push(k - nz - 2, k - nz - 1, k - 1, k - 1, k - nz - 1, k) }
      }
    }
    o.finish(g, 'Moka · ramp and pits', gear).castShadow = true
    const cover = new T.BufferGeometry()
    cover.setAttribute('position', new T.Float32BufferAttribute(lid, 3)); cover.setIndex(index)
    const mesh = new T.Mesh(cover, new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide }))
    mesh.name = 'Moka · where no land is'; mesh.renderOrder = 8990; mesh.frustumCulled = false
    // Among what is solid: after all that stands in the pits, before the land.
    mesh.material.depthWrite = true
    g.traverse(x => { x.receiveShadow = true })
    g.add(mesh)
    this.root.add(g)
    this.pits_ = g
  }
  /** When the door opens on the shady side of the house the light of the lamps falls out over the yard. */
  private threshold(yard: (x: number, z: number) => number) {
    const at: number[] = [], uv: number[] = [], index: number[] = [], nx = 8, nz = 14
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const u = i / nx * 2 - 1, v = j / nz, z = 12.28 + 6.2 * v, x = u * (doorway.half + 1.9 * v)
      at.push(x, yard(x, z) + .05, z); uv.push(u, v)
      if (i && j) { const k = i * (nz + 1) + j; index.push(k - nz - 2, k - nz - 1, k - 1, k - 1, k - nz - 1, k) }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(index)
    const mesh = new T.Mesh(g, new T.ShaderMaterial({ name: 'Moka · light on the yard', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { much: { value: 0 } },
      vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 vAt; uniform float much; void main() { float side = 1. - smoothstep(.62 - .35*vAt.y,1.,abs(vAt.x)), far = (1. - smoothstep(.1,1.,vAt.y)); gl_FragColor = vec4(vec3(1.,.62,.26)*side*far*far*much*.55,1.); }' }))
    mesh.name = 'Moka · light on the yard'; mesh.renderOrder = 9400; mesh.visible = false
    this.root.add(mesh)
    return mesh
  }
  private readonly glow: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private indoors = true
  /** Seconds in here. */
  private within = 0
  private far?: T.Object3D
  /** The field of beats 6 and 7 lies a hundred metres away behind the hill and costs as much as all of this: while they are in the house it is not drawn. All of it has been drawn once by then. */
  private away(yes: boolean) {
    const { root } = this.ctx
    this.far ??= root.children.find(o => o.name === 'Moka · field'); if (this.far) this.far.visible = !yes
    // From in here nobody sees what the lorries throw on the yard, and the red one stands behind the doors as long as they are shut.
    if (yes && !this.shaded.length) root.children.find(o => o.name === 'Moka · the two lorries')?.traverse(o => { if (o.castShadow) { o.castShadow = false; this.shaded.push(o) } if (o.name === 'Moka · lorry red') this.red = o })
    // The walls first: what lies behind them, half a valley of grass, is then never painted. And under a roof only the roof itself throws a shadow.
    if (yes && !this.early.length) this.root.traverse(o => {
      const m = o as T.Mesh, kept = m.name === 'Moka · walls and roof' || m.name === 'Moka · ramp and pits'
      if (!m.isMesh) return
      if (m.castShadow && !kept) { m.castShadow = false; this.shaded.push(m) }
      if (!m.renderOrder && ![m.material].flat().some(p => p.transparent)) { m.renderOrder = -5; this.early.push(m) }
    })
    if (!yes) { for (const o of this.shaded) o.castShadow = true; this.shaded.length = 0; for (const o of this.early) o.renderOrder = 0; this.early.length = 0; if (this.red) this.red.visible = true }
  }
  /** The blue one goes down on its springs as it fills, so that over the heap behind the hatch there is still sky: share is how full it is. Metres it has sunk. */
  low = 0
  private blue?: T.Object3D
  private sunk = false
  sag(share: number, dt: number) {
    if (!this.indoors) return
    this.blue ??= this.ctx.root.children.find(o => o.name === 'Moka · the two lorries')?.getObjectByName('Moka · lorry blue')
    const to = .65 * soft(share * 1.1)
    this.low = this.sunk ? this.low + (to - this.low) * (1 - Math.exp(-dt * 3)) : to; this.sunk = true
    if (this.blue) { const { x, y, z } = bays[0]; this.at(x, y - this.low, z, this.blue.position) }
  }
  private readonly shaded: T.Object3D[] = []
  private readonly early: T.Object3D[] = []
  private red?: T.Object3D
  /** Gone as soon as the lorries have left: the sheep come out over solid ground. */
  private pits_?: T.Object3D
  /** The pane in the roof is as bright as the sky, and dusty. The window is only a gleam on glass: the yard is behind it. */
  private panes() {
    const sx0 = skylight.x - skylight.wide / 2, sx1 = skylight.x + skylight.wide / 2, sz0 = skylight.z - skylight.long / 2, sz1 = skylight.z + skylight.long / 2, c = (x: number) => ceiling(x) + .13
    const over = new T.BufferGeometry()
    over.setAttribute('position', new T.Float32BufferAttribute([sx0, c(sx0), sz0, sx1, c(sx1), sz0, sx1, c(sx1), sz1, sx0, c(sx0), sz1], 3))
    over.setIndex([0, 1, 2, 0, 2, 3])
    const paint = new T.MeshBasicMaterial({ color: 0xffffff, fog: false }), sky = new T.Mesh(over, paint)
    sky.name = 'Moka · pane'
    const glass = new T.Mesh(new T.PlaneGeometry(window_.wide, window_.high).rotateY(Math.PI / 2).translate(room.left - .115, window_.sill + window_.high / 2, window_.z), new T.MeshBasicMaterial({ color: 0xcfe0ea, transparent: true, opacity: .13, depthWrite: false, fog: false }))
    glass.name = 'Moka · glass'
    this.near.add(sky, glass)
    return paint
  }
  /** The manger is stuffed, and it sticks out between the slats. */
  private hay() {
    const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: T.DoubleSide })
    paint.name = 'Moka · hay'; paint.color.set(1.5, 1.32, .92)
    const sheaves = [haySheaf(360, 5), haySheaf(360, 23)], len = manger.to - manger.from, n = 8, m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler()
    sheaves.forEach((g, i) => {
      const mesh = new T.InstancedMesh(g, paint, n)
      mesh.name = 'Moka · hay'; mesh.castShadow = true
      for (let k = 0; k < n; k++) { const z = manger.from + len * (2 * k + i + .5) / (2 * n); mesh.setMatrixAt(k, m.compose(new T.Vector3((manger.x + manger.back) / 2 + .02, floor + .47 + .06 * Math.sin(z * 5), z), q.setFromEuler(e.set(0, k % 2 ? Math.PI : 0, .1 * Math.sin(z * 3))), new T.Vector3(.27, .34 + .05 * Math.sin(z * 7), .40))) }
      this.near.add(mesh)
    })
  }
  private readonly lay: { x: number, z: number, yaw: number, roll: number, lag: number, long: number }[] = []
  private strew() {
    const many = 700, roll = dice(99), g = new T.BoxGeometry(1, .006, .011), mesh = new T.InstancedMesh(g, new T.MeshStandardMaterial({ color: 0xe0bc62, roughness: .8 }), many)
    mesh.name = 'Moka · straw'; mesh.frustumCulled = false; mesh.count = 0
    for (let k = 0; k < many; k++) this.lay.push({ x: room.left + .2 + (manger.x - room.left - .35) * roll(), z: 5.7 + 6.2 * roll(), yaw: Math.PI * roll(), roll: roll(), lag: roll(), long: .10 + .16 * roll() })
    this.near.add(mesh)
    return mesh
  }
  private dust() {
    const many = this.rich ? 170 : 80, roll = dice(7), at = new Float32Array(4 * many)
    // Each belongs to one light: the pane, the hatch or the door, and turns only there.
    for (let k = 0; k < many; k++) at.set([roll(), roll(), roll(), k % 5 < 2 ? 0 : k % 5 < 4 ? 1 : 2], 4 * k)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * many), 3)); g.setAttribute('lot', new T.BufferAttribute(at, 4))
    const paint = new T.ShaderMaterial({ name: 'Moka · dust', transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { time: { value: 0 }, open: { value: 0 }, tall: { value: 900 } },
      vertexShader: `attribute vec4 lot; uniform float time, open, tall; varying float vA;
        void main() {
          vec3 q = fract(lot.xyz + vec3(.013,-.021,.009)*time*(.5 + lot.y)), p;
          if (lot.w < .5) p = vec3(-1.51 + (q.x - .5)*1.7,.2 + q.y*2.4,8.6 + (q.z - .5)*1.5);
          else if (lot.w < 1.5) p = vec3(-2.55 + (q.x - .5)*2.3,.5 + q.y*1.6,8.2 + q.z*3.7);
          else p = vec3((q.x - .5)*2.1,.2 + q.y*1.7,7.0 + q.z*5.);
          p += .05*sin(time*vec3(.7,.9,.6) + lot.yzx*40.);
          float edge = smoothstep(0.,.15,q.y)*smoothstep(1.,.85,q.y);
          vA = edge*(lot.w > 1.5 ? open : 1.)*(.35 + .65*sin(time*(.5 + lot.x) + lot.z*30.)*sin(time*(.5 + lot.x) + lot.z*30.));
          vec4 e = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*e;
          gl_PointSize = (.006 + .008*lot.x)*tall/-e.z;
        }`,
      fragmentShader: `varying float vA; void main() { float d = length(gl_PointCoord - .5)*2.; if (d > 1.) discard; gl_FragColor = vec4(vec3(1.,.82,.50)*(1. - d*d)*vA*.42,1.); }` })
    const mesh = new T.Points(g, paint)
    mesh.name = 'Moka · dust'; mesh.frustumCulled = false; mesh.renderOrder = 9500
    this.near.add(mesh)
    return mesh
  }

  // ---------- the port ----------
  at(x: number, y: number, z: number, out = new T.Vector3()) { return out.set(x, y, z).applyMatrix4(this.root.matrixWorld) }
  home(world: T.Vector3, out = new T.Vector3()) { return out.copy(world).applyMatrix4(this.inverse) }
  open(amount: number) { this.opened = clamp(amount) }
  get isOpen() { return this.opened }
  tidy() { this.layer.reset('none'); this.strewn = 1; this.dim = 1; this.pool = 0 }
  inside(yes: boolean) {
    if (this.pits_) this.pits_.visible = yes
    this.hung[0].visible = yes; this.hung[1].visible = !yes
    this.shelter(yes)
    this.motes.visible = this.indoors = yes; this.within = 0; this.sunk = false; this.low = 0
    if (!yes) this.away(false)
    if (!yes) { this.light.count(0); this.faces(0); if (this.borrowedThings[0]) this.borrowedThings[0].away() }
  }
  faces(amount: number) { this.window.up = clamp(amount) }
  get sheep() { return this.window }
  door(out: T.Vector3) { return this.at(0, floor, 12.2, out) }
  /** Something heavy landed: the lamps swing. 1 a shovelful. */
  shake(strength: number) { this.swing = Math.max(this.swing * settle(this.swung, .8, 3), Math.min(1, strength / 2.5)); this.swung = 0 }
  update(dt: number) {
    this.time += dt; this.swung += dt
    if (this.indoors && this.within < 1 && (this.within += dt) >= 1) this.away(true)
    if (this.red && this.indoors) this.red.visible = this.opened > .004
    const a = 1.72 * this.opened, { light } = this
    this.leaves[0].rotation.y = a; this.leaves[1].rotation.y = -a
    light.u.roomOpen.value = Math.min(1, .02 + soft(this.opened))
    light.u.roomDim.value = this.dim; light.u.roomPool.value = this.pool * .95
    this.glow.visible = !this.indoors && this.opened > .02; this.glow.material.uniforms.much.value = soft(this.opened)
    this.pane.color.copy(volumeSky.volumeDome.value).multiplyScalar(1.7)
    this.shades.forEach((g, i) => {
      const s = this.swing * settle(this.swung, .8 + .07 * i, 3.4) * .11 + .004 * Math.sin(this.time * .9 + i * 2), at = lamps[i], cord = ceiling(at.x) - at.y
      g.rotation.set(s, 0, s * .4)
      light.u.roomLamps.value[i].set(at.x + s * .4 * cord, at.y - .12, at.z - s * cord, 1)
    })
    this.motes.material.uniforms.time.value = this.time; this.motes.material.uniforms.open.value = this.opened
    this.window.update(dt)
    this.tossed += dt
    if (this.strewn !== this.drawn || this.tossed < .62 + dt) this.scatter()
  }
  private readonly m = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly e = new T.Euler()
  private readonly one = new T.Vector3(1, 1, 1)
  private tossed = 9
  private toss_ = 0
  /** Somebody landed on the boards: the straw on them jumps. */
  toss(strength = 1) { this.tossed = 0; this.toss_ = strength }
  private scatter() {
    const { straws, lay, strewn: s, m, q, e, one, v } = this
    this.drawn = s
    let n = 0
    if (s > 0) for (const k of lay) {
      const u = clamp(s * 1.6 - k.lag * .6), fall = 1 - u, hop = clamp((this.tossed - .06 * k.lag) / .5), y = floor + .008 + .012 * k.roll + fall * (ceiling(k.x) - .4) + this.toss_ * (.10 + .20 * k.roll) * 4 * hop * (1 - hop)
      if (u <= 0) continue
      const w = fall * 7
      straws.setMatrixAt(n++, m.compose(v.set(k.x + .16 * Math.sin(w + k.yaw) * Math.min(1, fall * 4), y, k.z + .12 * Math.cos(w * 1.3)* Math.min(1, fall * 4)), q.setFromEuler(e.set(k.roll * 6 * fall, k.yaw + fall * 4 * (k.roll - .5), .10 * (k.roll - .5) + 1.1 * Math.sin(w * 1.1) * Math.min(1, fall * 3), 'YXZ')), one.set(k.long, 1, 1)))
    }
    one.set(1, 1, 1)
    straws.count = n
    straws.instanceMatrix.needsUpdate = true
  }
  /** No rain falls inside, and what is left of it out there is far away. */
  private shelter(on: boolean) {
    let top: T.Object3D = this.ctx.root
    while (top.parent) top = top.parent
    top.getObjectByName('Windblown rain')?.traverse(o => { const u = (o as T.Mesh<T.BufferGeometry, T.ShaderMaterial>).material?.uniforms?.shelter as T.IUniform<T.Matrix4> | undefined; if (u) { if (on) u.value.makeScale(1 / 5.4, 1 / 3, 1 / 7).multiply(this.m.makeTranslation(1.2, -1, -5.6)).multiply(this.inverse); else u.value.makeScale(0, 0, 0).setPosition(9, 9, 9) } })
    this.ctx.roof?.(on ? .92 : 0)
  }
  dispose() {
    this.away(false)
    this.shelter(false)
    this.free()
    this.grass()
    for (const w of this.borrowedThings) w.dispose()
    this.window.dispose()
    this.painted?.()
    this.borrowed.back()
    give(this.root)
  }
}
/** Where the sheep wait: before the other house. The gate begins at z = gate and is so wide. */
export const pen = { x0: 4.7, x1: 9.1, z0: 13.0, z1: 16.6, gate: 13.62, wide: 1.45 } as const
