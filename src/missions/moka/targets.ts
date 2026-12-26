import * as T from 'three'
import { fastNormals } from '../../fast-normals'
import { dispose as give } from '../../scene-assets'
import { makeVehicle } from '../../vehicle'
import { cars, makeTune } from '../../cars'
import type { FieldContext } from '../../field'
import type { VehicleModel } from '../../types'
import { Company, type Act, type Blocking } from '../../cutscene-cast'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { Parts } from '../../story-machinery-parts'
import { bristle, disc, outdoors, squash } from './spread-fan'

// What stands in the field and answers when it is hit, one in each lane: a stone, a white car that somebody has just
// finished polishing, and a neighbour with an umbrella. Each has one joke, and nobody is laughed at: they laugh first.

type Ground = (x: number, z: number) => number
const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v
const soft = (u: number) => { const v = clamp(u); return v * v * (3 - 2 * v) }
/** Out over the goal and back: something that springs open. */
const spring = (t: number, swing = 13, damp = 5) => t <= 0 ? 0 : 1 - Math.exp(-damp * t) * Math.cos(swing * t)
export const places = { stone: { x: 98, z: 13.7 }, car: { x: 103, z: 29.2 }, neighbour: { x: 80, z: 29.4 } } as const
/** Which of them something was thrown at: 0 the stone, 1 the car, 2 the umbrella, 3 the tip of the nose. */
export type Goal = 0 | 1 | 2 | 3

/** A flower head with eight round petals, facing +y, .1 wide per unit. */
const flower = (petal: number, heart: number) => { const p = new Parts(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; p.oval(petal, [.055, .016, .036], [Math.cos(a) * .062, .004 * (k % 2), Math.sin(a) * .062], 0) } p.oval(heart, [.036, .026, .036], [0, .012, 0]); return p }

abstract class Thing {
  readonly root = new T.Group()
  /** Seconds since it was hit, or -1. */
  since = -1
  constructor(public x: number, public z: number, public y: number) { this.root.position.set(x, y, z) }
  /** Stands somewhere else from now on. Only behind the loading card. */
  move(x: number, z: number, ground: Ground) { this.x = x; this.z = z; this.y = ground(x, z); this.root.position.set(x, this.y, z) }
  /** Where a throw at it comes down, in the world. k counts the dollops of the throw. */
  abstract aim(k: number, out: T.Vector3): T.Vector3
  hit() { if (this.since < 0) this.since = 0 }
  reset() { this.since = -1; this.draw(0) }
  abstract draw(dt: number): void
  update(dt: number) { if (this.since >= 0) this.since += dt; this.draw(dt) }
}

/** Grey basalt with grains and hair cracks, and lichen in small round patches that have a clear edge, yellow and nearly white. */
function lichen() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .92, name: 'Moka · rock' })
  m.customProgramCacheKey = () => 'Moka · rock'
  m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vRock;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = position;')
    s.fragmentShader = `varying vec3 vRock;
      vec3 rockHash(vec3 p) { return fract(sin(vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))))*43758.5453); }
      float rockNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
        return mix(mix(mix(rockHash(i).x,rockHash(i + vec3(1,0,0)).x,f.x),mix(rockHash(i + vec3(0,1,0)).x,rockHash(i + vec3(1,1,0)).x,f.x),f.y),mix(mix(rockHash(i + vec3(0,0,1)).x,rockHash(i + vec3(1,0,1)).x,f.x),mix(rockHash(i + vec3(0,1,1)).x,rockHash(i + vec3(1,1,1)).x,f.x),f.y),f.z); }
      // Nearest patch: how far inside it, and which one.
      vec2 rockPatch(vec3 p) { vec3 i = floor(p); float best = -9., lot = 0.; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 c = i + vec3(x,y,z), h = rockHash(c); float d = .16 + .34*h.x*h.y - distance(p,c + h*.8 + .1); if (d > best) { best = d; lot = h.z; } } return vec2(best,lot); }
    ` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 p = vRock; float grain = rockNoise(p*46.), mid = rockNoise(p*11.), crack = smoothstep(.0,.05,abs(rockNoise(p*3.7) - .5));
        diffuseColor.rgb *= (.62 + .55*grain)*(.80 + .35*mid)*mix(.45,1.,crack);
        vec2 l = rockPatch(p*2.9 + .10*(rockNoise(p*24.) - .5)); float on = smoothstep(.0,.018,l.x), rim = 1. - smoothstep(.02,.07,l.x);
        vec3 tone = l.y > .55 ? vec3(.60,.62,.54) : vec3(.56,.36,.05);
        if (l.y > .25) diffuseColor.rgb = mix(diffuseColor.rgb,tone*(.72 + .40*grain)*(1. + .28*rim),on*.94); }`)
  }
  return m
}
/** A grey boulder. It becomes a cake in two storeys, and a dandelion lights up on it. */
class Stone extends Thing {
  private readonly layers: T.Mesh[] = []
  private readonly candle = new T.Group()
  private readonly glow: T.MeshStandardMaterial
  readonly rock: T.Material
  constructor(at: { x: number, z: number }, ground: Ground, muck: T.Material) {
    super(at.x, at.z, ground(at.x, at.z))
    const raw = new T.IcosahedronGeometry(1, 14); raw.deleteAttribute('uv'); raw.deleteAttribute('normal')
    const g = mergeVertices(raw, 1e-4), p = g.getAttribute('position'), c = new Float32Array(p.count * 3), v = new T.Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const n = .5 * Math.sin(v.x * 3.1 + 1) * Math.sin(v.z * 2.7) + .3 * Math.sin(v.y * 6 + v.x * 5) + .2 * Math.sin(v.z * 11 + v.y * 7), ridge = Math.abs(Math.sin(v.x * 4.3 + 1.7 * Math.sin(v.y * 3.1 + v.z * 2))) ** .35, r = 1 + .06 * n - .055 * (1 - ridge) + .008 * Math.sin(v.x * 41 + v.z * 17) * Math.sin(v.y * 37 - v.z * 29)
      // Broad and flat on top: a stone that was a table all along.
      p.setXYZ(i, v.x * 1.10 * r, Math.min(v.y, .52 + .02 * n) * .92 * r, v.z * 1.02 * r)
      const k = (.30 + .08 * n) * (.45 + .55 * ridge)
      c.set([k * 1.05, k, k * .93], i * 3)
    }
    g.setAttribute('color', new T.BufferAttribute(c, 3)); fastNormals(g)
    const rock = new T.Mesh(g, this.rock = lichen()); rock.position.y = .28; rock.castShadow = rock.receiveShadow = true; rock.name = 'Moka · stone'; this.root.add(rock)
    // Each storey is a thick round with icing that runs down its side in tongues.
    const tier = (wide: number, high: number, seed: number) => {
      const t = new T.CylinderGeometry(wide, wide * 1.04, high, 56, 10), q = t.getAttribute('position')
      for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z), torn = 1 + .022 * Math.sin(a * 13 + y * 17) * Math.sin(y * 23 + a * 5) + .014 * Math.sin(a * 29 + y * 31), top = y / high + .5, edge = clamp((r / wide - .80) / .2), tongue = .5 + .5 * Math.sin(a * 7 + seed) * Math.sin(a * 3 + seed * 2)
        const bulge = 1 + .07 * Math.sin(top * Math.PI) + .055 * Math.sin(a * 5 + seed) * (1 - top * .5); q.setXYZ(i, x * bulge * torn, y - (top > .95 ? .10 * edge * edge : 0) - (top < .3 ? (.3 - top) * .55 * tongue : 0) + (top > .95 ? .02 * Math.sin(a * 4 + r * 9) : 0), z * bulge * torn) }
      fastNormals(t)
      const m = new T.Mesh(bristle(t, (x, y, z) => { const a = Math.atan2(z, x); return .42 * Math.max(0, Math.sin(a * 5 + seed + y * 6) * Math.sin(a * 9 - y * 4)) + (y < -high * .4 ? .35 : 0) }, 46, [.08, .24], .009, seed * 7 + 3), muck); m.castShadow = m.receiveShadow = true; m.name = 'Moka · cake'; this.layers.push(m); this.root.add(m); return m
    }
    tier(1.12, .46, 1).position.y = .97; tier(.74, .44, 2.6).position.y = 1.41
    this.glow = new T.MeshStandardMaterial({ color: '#ffce1a', roughness: .8, emissive: '#ff9d00', emissiveIntensity: 0, name: 'Moka · dandelion' })
    const stem = new T.Mesh(new T.CylinderGeometry(.022, .03, .5, 8).translate(0, .25, 0), new T.MeshStandardMaterial({ color: '#5f9a2c', roughness: .8 })), rays = new T.BufferGeometry(), pts: number[] = []
    for (let k = 0; k < 150; k++) { const y = 1 - (k + .5) / 150 * 1.25, a = k * 2.39996, r = Math.sqrt(Math.max(0, 1 - y * y)), dx = Math.cos(a) * r, dz = Math.sin(a) * r, sx = -Math.sin(a) * .018, sz = Math.cos(a) * .018; pts.push(-sx, 0, -sz, sx, 0, sz, dx * .19 + sx * 1.4, y * .12 + .02, dz * .19 + sz * 1.4, -sx, 0, -sz, dx * .19 + sx * 1.4, y * .12 + .02, dz * .19 + sz * 1.4, dx * .19 - sx * 1.4, y * .12 + .02, dz * .19 - sz * 1.4) }
    rays.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); fastNormals(rays)
    this.glow.side = T.DoubleSide
    const head = new T.Mesh(rays, this.glow); head.position.y = .52; head.scale.setScalar(1.25)
    this.candle.add(stem, head); this.candle.position.y = 1.60; this.root.add(this.candle)
    this.draw()
  }
  aim(k: number, out: T.Vector3) { const a = k * 2.4, r = k ? .55 : 0; return out.set(this.x + r * Math.cos(a), this.y + .9, this.z + r * Math.sin(a)) }
  draw() {
    const t = this.since
    this.layers.forEach((m, k) => { const u = t - .62 * k; m.visible = t >= 0 && u >= 0; const h = squash(Math.max(0, u)), w = Math.min(1.3, 1 / Math.sqrt(h)); m.scale.set(w, h, w); m.position.y = (k ? 1.20 : .74) + (k ? .22 : .23) * h - (k && u < .9 ? .06 * Math.max(0, 1 - squash(Math.max(0, t))) : 0) })
    const u = spring(t - 1.75, 11, 4.5)
    this.candle.visible = u > .01; this.candle.scale.set(1, Math.max(.001, u), 1)
    this.glow.emissiveIntensity = t < 2.0 ? 0 : .55 * soft((t - 2.0) / .3) * (1 + .18 * Math.sin(t * 5))
  }
}

/** Where on the car he rubs his window: metres from its middle and over the ground. */
const rubbed = { x: -.12, y: 1.12 } as const
/** How wide the round window is, from its middle. */
const pane = .27
/** The pats on the car: where (its side is z -.9) and how wide. The last one is the dome on the roof. */
const pats = [
  [-1.72, .84, -.90, .60], [-1.22, .60, -.91, .52], [-1.02, 1.06, -.84, .70], [-.58, .80, -.92, .66], [-.12, 1.12, -.82, .84], [-.06, .58, -.92, .48], [.46, 1.06, -.84, .66], [.56, .66, -.92, .58], [1.10, .98, -.88, .74], [1.46, .60, -.91, .50], [1.92, .84, -.88, .52],
  [-1.55, .93, -.20, .70], [-1.25, .95, .34, .50], [-.55, 1.47, -.18, .60], [.98, 1.46, .16, .62], [.25, 1.46, .02, .80],
] as const
/** The pat with the window in it. */
const windowed = 4
/** How the paint of a car runs: every four centimetres how far out its near side is, and how high its top. What lies on it is laid along these and stands off nowhere. */
class Skin {
  private static readonly step = .04
  private readonly nx = 140
  private readonly ny = 48
  private readonly nz = 52
  private readonly side = new Float32Array(this.nx * this.ny).fill(NaN)
  private readonly top = new Float32Array(this.nx * this.nz).fill(NaN)
  /** root: the car. from: the group whose metres are meant, x along the car, y up, z away from the lens. */
  constructor(root: T.Object3D, from: T.Object3D) {
    const { step } = Skin, { nx, ny, nz, side, top } = this, home = from.matrixWorld.clone().invert(), m = new T.Matrix4(), p = [new T.Vector3(), new T.Vector3(), new T.Vector3()]
    root.traverseVisible(o => {
      const mesh = o as T.Mesh, at = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
      if (!at || (mesh as T.InstancedMesh).isInstancedMesh || small.includes(mesh.name || mesh.parent?.name || '')) return
      const index = mesh.geometry.index, n = index ? index.count : at.count
      m.multiplyMatrices(home, mesh.matrixWorld)
      for (let i = 0; i + 2 < n; i += 3) {
        for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(at, index ? index.getX(i + k) : i + k).applyMatrix4(m)
        // Its own three corners and as many places between them as it is large.
        const [a, b, c] = p, many = Math.min(60, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / step * 1.3))
        for (let u = 0; u <= many; u++) for (let v = 0; v <= many - u; v++) {
          const g = u / many, h = v / many, f = 1 - g - h, x = a.x * f + b.x * g + c.x * h, y = a.y * f + b.y * g + c.y * h, z = a.z * f + b.z * g + c.z * h, i0 = Math.round(x / step) + nx / 2, j0 = Math.round(y / step), k0 = Math.round(z / step) + nz / 2
          if (i0 < 0 || i0 >= nx) continue
          // The mirror sticks out through what lies there.
          if (j0 >= 0 && j0 < ny && z < -.35 && z > -.97) { const o = j0 * nx + i0; if (!(side[o] < z)) side[o] = z }
          if (k0 >= 0 && k0 < nz && y > .5) { const o = k0 * nx + i0; if (!(top[o] > y)) top[o] = y }
        }
      }
    })
  }
  private near(of: Float32Array, i: number, j: number, rows: number, else_: number) {
    // The mean of what is known round here: muck fills a gap, it does not follow it.
    let sum = 0, n = 0
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= this.nx || y >= rows) continue; const v = of[y * this.nx + x]; if (v === v) { sum += v; n++ } }
    return n ? sum / n : else_
  }
  /** The outermost paint within one step: over a rounded edge the mean lies under it. */
  private peak(of: Float32Array, i: number, j: number, rows: number, sign: number, else_: number) {
    let best = else_
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= this.nx || y >= rows) continue; const v = of[y * this.nx + x]; if (v * sign > best * sign) best = v }
    return best
  }
  outmost(x: number, y: number, else_: number) { return this.peak(this.side, Math.round(x / Skin.step) + this.nx / 2, Math.round(y / Skin.step), this.ny, -1, else_) }
  highest(x: number, z: number, else_: number) { return this.peak(this.top, Math.round(x / Skin.step) + this.nx / 2, Math.round(z / Skin.step) + this.nz / 2, this.nz, 1, else_) }
  out(x: number, y: number, else_: number) { return this.near(this.side, Math.round(x / Skin.step) + this.nx / 2, Math.round(y / Skin.step), this.ny, else_) }
  high(x: number, z: number, else_: number) { return this.near(this.top, Math.round(x / Skin.step) + this.nx / 2, Math.round(z / Skin.step) + this.nz / 2, this.nz, else_) }
}
/** The small bright parts of a vehicle: heavy to draw, and their shadows lie inside the shadow of the rest. */
const small = ['Wheel and hub', 'Calliper', 'Recesses', 'Swept spokes', 'Polished alloy', 'Polished steel', 'Clear-coated carbon', 'Dish']
/** Takes those shadows away and says which parts they are. */
export function lighter(root: T.Object3D) {
  const list: T.Mesh[] = []
  root.traverse(o => { const m = o as T.Mesh; if (m.isMesh && small.includes(m.name || m.parent?.name || '')) { m.castShadow = false; if (m.visible) list.push(m) } })
  return list
}
/** The white car, and the man who has just finished it. */
class Polished extends Thing {
  readonly car: VehicleModel
  /** Parts nobody can see from the other end of the field. */
  private readonly fine: T.Mesh[]
  private whole = true
  private readonly body = new T.Group()
  private readonly blobs: T.Mesh[] = []
  /** What lies on the car rocks with it. */
  private readonly on = new T.Group()
  private readonly hole = new T.Uniform(0)
  /** Seconds since the window was shut again with one more dollop, or -1. */
  shut = -1
  private readonly cloth: T.Mesh
  private away: Blocking
  private readonly at = new T.Uniform(new T.Vector3())
  private clock = 0
  /** Seconds since the tractor came into sight of him, or -1: he steps back and looks at his work. */
  proud = -1
  private readonly door = new T.Vector3()
  constructor(at: { x: number, z: number }, ground: Ground, ctx: FieldContext, muck: T.Material, private readonly cast: Company) {
    super(at.x, at.z, ground(at.x, at.z))
    const white = { ...cars.find(c => c.id === 'volvo')!, paint: '#f7f5ee', accent: '#f7f5ee' }
    this.car = makeVehicle(white, { ...makeTune(white), paint: '#f7f5ee', accent: '#cfd4d8', wing: false, neon: false })
    this.car.clean = true
    // Plain white, and nobody sits in it: he stands beside it.
    this.car.root.traverse(o => { const m = (o as T.Mesh).material; for (const x of [m].flat() as T.MeshStandardMaterial[]) if (x?.name === 'Motorsport wrap') { x.map?.dispose(); x.map = null; x.color.set('#fbf9f2'); x.roughness = .14; x.metalness = 0 } else if (x?.name === 'Lettering') x.visible = false })
    const driver = this.car.root.getObjectByName('Driver and steering wheel'); if (driver) driver.visible = false
    this.fine = lighter(this.car.root)
    ctx.prepareVehicle?.(this.car)
    // Its left side (-x) looks north, at the lens; its nose west.
    this.body.rotation.y = Math.PI / 2; this.body.rotation.order = 'YXZ'
    this.on.rotation.y = -Math.PI / 2; this.body.add(this.car.root, this.on); this.root.add(this.body)
    // Pats with plump rims all over its side, one beside and over another, three on the bonnet and the roof, and a low dome on top.
    const paint = muck.clone(), before = muck.onBeforeCompile, key = muck.customProgramCacheKey
    paint.side = T.DoubleSide
    paint.onBeforeCompile = (s, r) => {
      before.call(muck, s, r)
      s.uniforms.mokaHole = this.hole; s.uniforms.mokaAt = this.at
      s.vertexShader = 'varying vec3 vBlot; uniform vec3 mokaAt;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvBlot = (modelMatrix*vec4(transformed,1.)).xyz - mokaAt;')
      s.fragmentShader = 'varying vec3 vBlot; uniform float mokaHole;\n' + s.fragmentShader.replace('void main() {', `void main() {\nif (vBlot.z < -.30 && distance(vBlot.xy,vec2(${rubbed.x},${rubbed.y})) < mokaHole) discard;`)
    }
    paint.customProgramCacheKey = () => key.call(muck) + '/pelted'
    const shapes = [5, 8, 13].map(n => bristle(disc(9, 36, n), (x, _y, z) => { const a = Math.atan2(z, x), r = Math.hypot(x, z); return .5 * Math.exp(-(((r * 2 - .52) / .16) ** 2)) + .34 * Math.max(0, Math.sin(a * 7 + n) * Math.sin(r * 26 + a * 2)) + (r > .485 ? .5 : 0) }, 16, [.10, .26], .010, n))
    this.root.updateMatrixWorld(true)
    const skin = new Skin(this.car.root, this.on)
    pats.forEach(([px, py, pz, wide], k) => {
      const side = pz < -.5, thick = side ? k === windowed ? .085 : .07 : k === pats.length - 1 ? .24 : .10, g = shapes[k % 3].clone(), p = g.getAttribute('position'), c = Math.cos(k * 1.7), s = Math.sin(k * 1.7)
      // Where the side ends the muck goes on over the edge onto the roof.
      const edge = (x: number) => skin.high(x, -.56, 1.4) - .05, base = side ? skin.out(px, py, pz) : skin.high(px, pz, py)
      for (let i = 0; i < p.count; i++) {
        const u = (p.getX(i) * c - p.getZ(i) * s) * wide, v = (p.getX(i) * s + p.getZ(i) * c) * wide, out = (p.getY(i) + .02) * thick
        if (side) {
          const x = px + u, y = py + v, e = edge(x), over = Math.max(0, y - e), lies = Math.min(1, over * 12), mean = skin.out(x, Math.min(y, e), pz), z = mean + (skin.outmost(x, Math.min(y, e), mean) - mean) * soft((y - e + .16) / .12) + over
          p.setXYZ(i, u, (lies ? e + (skin.highest(x, z, e) - e) * lies : y) - py + out * lies, z - base - out * (1 - lies * .7) - .015 * lies * (1 - lies) * 4)
        }
        else p.setXYZ(i, u, skin.high(px + u, pz + v, py) - base + out, v)
      }
      fastNormals(g)
      const m = new T.Mesh(g, side ? paint : muck); m.castShadow = m.receiveShadow = true; m.name = 'Moka · pat'; m.position.set(px, py, base - .004 * (k % 3)); if (!side) m.position.set(px, base, pz)
      this.blobs.push(m); this.on.add(m)
    })
    for (const g of shapes) g.dispose()
    this.cloth = new T.Mesh(new T.PlaneGeometry(.30, .26, 6, 5), new T.MeshStandardMaterial({ color: '#ffe27a', roughness: .9, side: T.DoubleSide }))
    this.cloth.name = 'Moka · cloth'
    const c = this.cloth.geometry.getAttribute('position'); for (let i = 0; i < c.count; i++) c.setZ(i, .02 * Math.sin(c.getX(i) * 30) * Math.cos(c.getY(i) * 26)); fastNormals(this.cloth.geometry)
    cast.figure('siggi').joint('handR').add(this.cloth); this.cloth.position.set(0, -.13, .02)
    this.away = this.paths()
    this.draw()
  }
  private paths() {
    this.door.set(this.x + rubbed.x, this.y + rubbed.y, this.z - .94); this.at.value.set(this.x, this.y, this.z)
    this.start = this.back = undefined
    return this.away = this.cast.path('siggi', { x: this.x + .72, z: this.z - 1.46, yaw: -.42 }, [{ t: 0, to: [this.x + 1.9, this.z - 2.5], speed: 1.9, face: -.62 }, { t: 3.9, to: [this.x + .72, this.z - 1.46], speed: 2.2, face: -.42 }])
  }
  move(x: number, z: number, ground: Ground) { super.move(x, z, ground); this.paths(); this.draw() }
  aim(k: number, out: T.Vector3) { return out.set(this.x - .3 + .75 * (k % 5 - 2) * .6, this.y + 1.1 + .3 * (k % 2), this.z - .9) }
  reset() { this.proud = this.shut = -1; super.reset() }
  /** The window is clear, he has looked through it and turns round to be admired. */
  get clear() { return this.since > 4.0 && this.shut < 0 }
  /** Its middle, for one more dollop. */
  pane(out: T.Vector3) { return out.set(this.x + rubbed.x, this.y + rubbed.y, this.z - .84) }
  slam() { if (this.shut < 0) this.shut = 0 }
  seenFrom(eye: T.Vector3) { const near = !eye.x || Math.hypot(eye.x - this.x, eye.y - this.y, eye.z - this.z) < 32; if (near !== this.whole) { this.whole = near; for (const m of this.fine) m.visible = near } }
  /** 0 not yet, up to 1: how far the round window is. */
  get round() { return soft((this.since - 2.1) / 1.4) }
  update(dt: number) { this.clock += dt; if (this.proud >= 0) this.proud += dt; if (this.shut >= 0) this.shut += dt; super.update(dt); this.car.update(dt, 0, 0, false, false) }
  draw() {
    const { since: t, proud, shut, x, y, z, cast, door } = this, on = t >= 0
    // It rocks on its springs away from the blow, and back; and a little once more.
    const rock = (n: number, a: number) => n < 0 ? 0 : a * Math.exp(-2.6 * n) * Math.sin(n * 10.5)
    this.body.rotation.z = -rock(t, .085) - rock(shut, .035)
    this.body.position.y = on ? -.07 * Math.exp(-3 * t) * Math.sin(t * 13) : 0
    // They land one after another within a third of a second, each flat first and then plump.
    this.blobs.forEach((m, k) => {
      const lid = k === windowed && shut >= 0, u = lid ? shut : t - .35 * ((k * .618) % 1); m.visible = on && u > 0
      if (!m.visible) return
      const h = squash(u), w = (lid ? 1.08 : 1) / Math.sqrt(h)
      if (pats[k][2] < -.5) m.scale.set(w, w, lid ? h * 1.5 : h); else m.scale.set(w, h, w)
    })
    // The rubbed window grows in circles, not all at once.
    const rub = this.round; this.hole.value = on && shut < 0 ? pane * rub : 0
    const acts: Act[] = [], p = proud >= 0 ? proud : 0
    if (proud < 0) { acts.push({ do: 'polish', t: -1, toward: [door.x + .25 * Math.sin(this.clock * .5), door.y, door.z + .05] }); cast.play('siggi', this.clock, acts, { blocking: this.path0() }); return }
    acts.push({ do: 'look', t: 0, dur: 3.8, toward: [x, y + 1, z - .9] }, { do: 'smile', t: .9, dur: Math.max(.3, 40) })
    const hit = on ? p - t : 1e3
    if (!on) acts.push({ do: 'hips', t: 1.1, dur: 30 })
    if (on) {
      acts.push({ do: 'gasp', t: hit + .10, dur: .75 }, { do: 'look', t: hit + 1.0, dur: .5, toward: [x + 1.7, y + .7, z - 2.7] })
      if (t > 1.8) acts.push({ do: 'polish', t: hit + 1.85, dur: 1.8, toward: [door.x, door.y, door.z] })
      // Through it he looks into his car, and then round at the lens: clean.
      if (t > 3.6) acts.push({ do: 'look', t: hit + 3.65, dur: .7, toward: [door.x, door.y - .05, door.z] })
      const lens: [number, number, number] = [x - 2.2, y + 1.8, z - 9]
      if (shut < 0) { if (t > 4.4) acts.push({ do: 'look', t: hit + 4.4, dur: 9, toward: lens }) }
      else { const s = p - shut; acts.push({ do: 'gasp', t: s + .06, dur: .6 }, { do: 'look', t: s + .08, dur: .75, toward: [door.x, door.y, door.z] }, { do: 'look', t: s + .9, dur: 6, toward: lens }, { do: 'laugh', t: s + .95, dur: 2.6 }) }
    }
    cast.play('siggi', on ? p : Math.min(p, 3.8), acts, { blocking: on ? this.walkBack(hit + 1.45, shut < 0 ? undefined : p - shut + .5) : this.away })
  }
  private start?: Blocking
  private path0() { return this.start ??= this.cast.path('siggi', { x: this.x + .72, z: this.z - 1.46, yaw: -.42 }) }
  private back?: { at: number, off?: number, way: Blocking }
  /** Back to the window; and off: from when on he steps aside and turns to the lens. */
  private walkBack(at: number, off?: number) {
    if (this.back && Math.abs(this.back.at - at) < .2 && (this.back.off === undefined) === (off === undefined)) return this.back.way
    this.back = { at, off, way: this.cast.path('siggi', { x: this.x + .72, z: this.z - 1.46, yaw: -.42 }, [{ t: 0, to: [this.x + 1.9, this.z - 2.5], speed: 1.9, face: -.62 }, { t: at, to: [this.x + .72, this.z - 1.46], speed: 2.6, face: -.42 }, ...off === undefined ? [] : [{ t: off, to: [this.x + .98, this.z - 1.62] as [number, number], speed: 1.4, face: Math.PI - .15 }]]) }
    return this.back.way
  }
}

const gores = 8
/** How high the open canopy is so far from its stick. */
const dome = (r: number) => .98 - .42 * (Math.asin(Math.min(1, r / 1.02 * Math.sin(1.25))) / 1.25) ** 2
/** He comes for a stroll with his umbrella on his arm. It keeps out everything but the last one. */
class Neighbour extends Thing {
  private readonly umbrella = new T.Group()
  private readonly canopy: T.Mesh
  private readonly rest: Float32Array
  private readonly blobs: T.Mesh[] = []
  private readonly drop: T.Mesh
  /** Seconds since he set out, or -1. */
  walked = -1
  /** Seconds since he opened it, or -1; and since the last one sits on his nose. */
  open = -1
  nosed = -1
  /** Seconds since he thinks that it is over and holds it aside, or -1. */
  peeks = -1
  /** Seconds since a flower came up on his nose, or -1. */
  bloomed = -1
  private readonly bud = new T.Group()
  private readonly way: Blocking
  private readonly v = new T.Vector3()
  private readonly face = new T.Vector3()
  constructor(at: { x: number, z: number }, ground: Ground, plain: T.Material, muck: T.Material, private readonly cast: Company) {
    super(at.x, at.z, ground(at.x, at.z))
    this.root.position.set(0, 0, 0)
    const p = new Parts()
    p.bar(0x8a5a30, .013, [0, -.12, 0], [0, .98, 0], 8); p.pipe(0x8a5a30, .017, [[0, -.10, 0], [0, -.18, .005], [0, -.23, .05], [0, -.20, .10], [0, -.15, .105]]); p.bar(0xd8d2c0, .010, [0, .98, 0], [0, 1.09, 0], 8, .004)
    p.finish(this.umbrella, 'Moka · stick', plain).castShadow = true
    // Eight gores between eight ribs, yellow and white in turn, scalloped at the rim.
    const at2: number[] = [], tone: number[] = [], index: number[] = [], rings = 7, per = 5, gold = new T.Color(0xffc91f), pale = new T.Color(0xfffaf0)
    for (let g = 0; g < gores; g++) for (let i = 0; i <= per; i++) for (let r = 0; r <= rings; r++) {
      const w = i / per, a = (g + w) / gores * Math.PI * 2, u = r / rings, sag = Math.sin(w * Math.PI), R = 1.02 * Math.sin(u * 1.25) / Math.sin(1.25) * (1 - .07 * sag * u), c = g % 2 ? pale : gold
      at2.push(Math.cos(a) * R, .98 - .42 * u * u - .035 * sag * u + .06 * sag * u ** 4, Math.sin(a) * R); tone.push(c.r, c.g, c.b)
      if (i < per && r < rings) { const o = (g * (per + 1) + i) * (rings + 1) + r; index.push(o, o + rings + 1, o + 1, o + 1, o + rings + 1, o + rings + 2) }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at2, 3)); g.setAttribute('color', new T.Float32BufferAttribute(tone, 3)); g.setIndex(index); fastNormals(g)
    this.rest = Float32Array.from(at2)
    this.canopy = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: T.DoubleSide, name: 'Moka · umbrella' })); this.canopy.castShadow = true; this.canopy.name = 'Moka · umbrella'; this.umbrella.add(this.canopy)
    // One cap: the first is a broad one on the very top, and each next one lies beside and over the others, from the middle outwards. Each is bent over the canopy.
    for (let k = 0; k < 20; k++) {
      const a = k * 2.4 + .5 * Math.sin(k * 5.1), r = k ? .13 * Math.sqrt(k) + .10 * ((k * .381) % 1) : 0, wide = k ? .40 + .14 * ((k * .618) % 1) : 1.0, x = Math.cos(a) * r, z = Math.sin(a) * r, g = disc(6, k ? 20 : 34, k + 1), q = g.getAttribute('position')
      for (let i = 0; i < q.count; i++) { const u = q.getX(i) * wide, v = q.getZ(i) * wide; q.setXYZ(i, u, dome(Math.hypot(x + u, z + v)) - dome(r) + (q.getY(i) + .06) * (k ? .085 : .11), v) }
      fastNormals(g)
      const m = new T.Mesh(g, muck); m.castShadow = true; m.name = 'Moka · on the umbrella'; m.position.set(x, dome(r), z); this.blobs.push(m); this.umbrella.add(m)
    }
    this.root.add(this.umbrella)
    this.drop = new T.Mesh(new T.SphereGeometry(1, 20, 14), muck); this.drop.name = 'Moka · the last dollop'
    const q = this.drop.geometry.getAttribute('position'); for (let i = 0; i < q.count; i++) { const y = q.getY(i); q.setXYZ(i, q.getX(i) * (1 - .22 * y), y * (y > 0 ? 1.18 : .86), q.getZ(i) * (1 - .22 * y)) } fastNormals(this.drop.geometry)
    this.root.add(this.drop)
    // The same mayweed as in the field, only smaller.
    const stalk = new Parts(); stalk.bar(0x4f8a22, .0055, [0, 0, 0], [.050, .075, .020], 6); stalk.bar(0x4f8a22, .0052, [.050, .075, .020], [.122, .165, .030], 6); stalk.oval(0x5f9a2c, [.026, .005, .011], [.072, .078, .020]); stalk.finish(this.bud, 'Moka · stem', plain); const head = new T.Group(); flower(0xfffaf0, 0xffbe14).finish(head, 'Moka · flower on the nose', plain); head.position.set(.124, .168, .032); head.rotation.set(1.05, 0, -.30); head.scale.setScalar(1.0); this.bud.add(head); this.root.add(this.bud)
    this.way = cast.path('gudni', { x: at.x - 17, z: at.z - 3, yaw: Math.PI / 2 }, [{ t: 0, to: [at.x, at.z], speed: 1.55, face: Math.PI - .35 }])
    this.draw()
  }
  /** The tip of his nose in the world, as he stood in the last picture. */
  nose(out: T.Vector3) { const { cast } = this, f = cast.figure('gudni'), j = f.joint('head'); j.updateWorldMatrix(true, false); return j.localToWorld(out.set(0, .075, .148)) }
  aim(k: number, out: T.Vector3) { const a = k * 2.4, r = k ? .3 + .5 * (k % 4) / 3 : 0; return out.set(this.x + r * Math.cos(a), this.y + 2.45 - .3 * r, this.z - .30 + r * Math.sin(a)) }
  private hits = 0
  /** One more on the canopy. */
  drum() { if (this.hits < this.blobs.length) this.landed[this.hits++] = this.clock }
  private readonly landed: number[] = []
  private clock = 0
  reset() { this.walked = this.open = this.nosed = this.peeks = this.bloomed = -1; this.hits = 0; this.landed.length = 0; super.reset() }
  /** He stands there already, in the picture that begins later. */
  settle() { this.walked = 60; this.open = 30; this.nosed = this.peeks = this.bloomed = 20; this.hits = this.blobs.length; for (let k = 0; k < this.hits; k++) this.landed[k] = -9; this.draw() }
  update(dt: number) { this.clock += dt; if (this.walked >= 0) this.walked += dt; if (this.open >= 0) this.open += dt; if (this.nosed >= 0) this.nosed += dt; if (this.peeks >= 0) this.peeks += dt; if (this.bloomed >= 0) this.bloomed += dt; super.update(dt) }
  draw() {
    const { cast, way, umbrella, v, walked: t, open, nosed, x, y, z } = this
    if (t < 0) { cast.exit('gudni'); this.umbrella.visible = this.drop.visible = this.bud.visible = false; return }
    const o = open < 0 ? 0 : spring(open, 15, 6.5), away = this.peeks < 0 ? 0 : soft(this.peeks / .7), acts: Act[] = [], lens: [number, number, number] = [x - .3, y + 1.8, z - 6], up = open < 0 ? 0 : soft(open / .16)
    // In front of him while he walks, over his head when it counts, out to the side when he thinks it is over.
    const place = way.at(t), c = Math.cos(place.yaw), s = Math.sin(place.yaw), local = (a: number, b: number, h: number): [number, number, number] => [place.x + a * c + b * s, y + h, place.z - a * s + b * c]
    const grip = v.set(-.20 * (1 - up) - (.10 + .50 * away) * up, .95 + .42 * up - .10 * away, .28 * (1 - up) + .26 * up), hand = local(grip.x, grip.z, grip.y), hand2 = local(grip.x + .02, grip.z, grip.y - .10)
    acts.push({ do: 'hold', t: -5, at: up > .5 && away < .5 ? { R: hand, L: hand2 } : { R: hand } })
    if (open < 0) acts.push({ do: 'smile', t: 0 }, { do: 'look', t: Math.max(0, way.end - 1), toward: [x - 8, y + 2, z - 6] })
    else if (this.peeks < 0) acts.push({ do: 'worry', t: t - open, dur: 40, amount: .6 }, { do: 'look', t: t - open, dur: 40, toward: [x + .1, y + 2.6, z - .6] })
    else if (nosed < 0) acts.push({ do: 'look', t: t - this.peeks + .2, dur: 40, toward: lens }, { do: 'smile', t: t - this.peeks + .35, dur: 40 })
    else {
      const n = t - nosed
      acts.push({ do: 'look', t: n - 2, toward: lens }, { do: 'talk', t: n + .72, dur: 1.5 })
      if (nosed > 3.0) acts.push({ do: 'smile', t: n + 3 }, { do: 'laugh', t: n + 3.05, dur: 2.7 })
    }
    cast.play('gudni', t, acts, { blocking: way, tweak: p => {
      if (nosed >= 0 && nosed < 3.05) {
        // Both eyes go to the tip of his nose, and stay there, also when something comes up on it. Nothing else moves.
        const u = clamp(nosed / .10) * (1 - clamp((nosed - 2.9) / .15)), wonder = this.bloomed < 0 ? 0 : Math.exp(-2.2 * this.bloomed)
        p.gaze.x *= 1 - u; p.gaze.y += (-.95 - p.gaze.y) * u; p.look.yaw *= 1 - .2 * u; p.look.pitch += .10 * u; p.brow.rise += (.9 + .5 * wonder) * u; p.blink *= 1 - u; if (nosed < .7) { p.mouth = 'rest'; p.voice = 0 }
      }
    } })
    umbrella.visible = true
    const shake = open >= 0 && nosed < 0 && this.hits ? .035 * Math.exp(-6 * (this.clock - this.landed[this.hits - 1])) * Math.sin(this.clock * 60) : 0
    umbrella.position.set(hand[0], hand[1] + shake, hand[2])
    // Closed it hangs from his hand, point down; open it leans a little to the wagon.
    umbrella.rotation.set(0, place.yaw, 0, 'YXZ'); umbrella.rotateZ((1 - up) * 2.95 + .10 * up + .62 * away); umbrella.rotateX(-.10 * up)
    const p = this.canopy.geometry.getAttribute('position')
    if (Math.abs(this.drawn - o) > 1e-4) {
      this.drawn = o
      const w = .055 + .945 * o
      for (let i = 0; i < p.count; i++) { const r0 = Math.hypot(this.rest[i * 3], this.rest[i * 3 + 2]), y0 = this.rest[i * 3 + 1]; p.setXYZ(i, this.rest[i * 3] * w, y0 * o + (1 - o) * (.98 - .74 * r0), this.rest[i * 3 + 2] * w) }
      p.needsUpdate = true; fastNormals(this.canopy.geometry)
    }
    this.blobs.forEach((m, k) => {
      const u = this.clock - (this.landed[k] ?? 1e9); m.visible = u >= 0 && open >= 0
      if (!m.visible) return
      const h = squash(u), w = Math.min(1.15, 1 / Math.sqrt(h)); m.scale.set(w, h, w)
    })
    this.drop.visible = nosed >= 0
    if (nosed >= 0) { this.nose(this.face); const h = squash(nosed); this.drop.position.copy(this.face); this.drop.rotation.y = place.yaw; this.drop.scale.set(.050 / Math.sqrt(h), .050 * h, .050 / Math.sqrt(h)); this.bud.position.copy(this.face); this.bud.position.y += .040; this.bud.rotation.set(0, place.yaw, 0) }
    const grown = this.bloomed < 0 ? 0 : spring(this.bloomed, 14, 5)
    this.bud.visible = grown > .01; this.bud.scale.setScalar(Math.max(.001, grown)); this.bud.rotation.z = this.bloomed < 0 ? 0 : .25 * Math.exp(-2.5 * this.bloomed) * Math.sin(this.bloomed * 11)
  }
  private drawn = -1
}

export class Targets {
  readonly root = new T.Group()
  readonly stone: Stone
  readonly polished: Polished
  readonly neighbour: Neighbour
  readonly all: readonly Thing[]
  private readonly cast: Company
  private readonly plain = new T.MeshStandardMaterial({ vertexColors: true, roughness: .85, name: 'Moka · things in the field' })
  constructor(ctx: FieldContext, muck: T.Material) {
    this.root.name = 'Moka · things in the field'
    this.cast = new Company(['siggi', 'gudni'], ctx.ground)
    muck = outdoors(muck)
    this.stone = new Stone(places.stone, ctx.ground, muck)
    this.polished = new Polished(places.car, ctx.ground, ctx, muck, this.cast); this.neighbour = new Neighbour(places.neighbour, ctx.ground, this.plain, muck, this.cast)
    this.all = [this.stone, this.polished, this.neighbour]
    this.root.add(...this.all.map(t => t.root), this.cast.root)
  }
  /** The stone in the first lane and the car in the second, or the other way round: every second visit. Only behind the loading card. */
  arrange(turned: boolean, ground: Ground) {
    const { stone: s, car: c } = places, lane = 22 / 1.5
    this.stone.move(s.x, s.z + (turned ? lane : 0), ground); this.polished.move(c.x, c.z - (turned ? lane : 0), ground)
  }
  reset() { for (const t of this.all) t.reset() }
  /** As it all stands when the field is done. */
  settle() { for (const t of this.all.slice(0, 2)) { t.since = 30; t.draw(0) } this.polished.proud = 34; this.neighbour.settle() }
  update(dt: number, eye?: T.Vector3) { for (const t of this.all) t.update(dt); if (eye) this.polished.seenFrom(eye) }
  /** What comes down here would hide a joke. */
  near(x: number, z: number, more = 0) { return Math.hypot(x - this.stone.x, z - this.stone.z) < 2 + more || Math.abs(x - this.polished.x) < 3.4 + more && Math.abs(z - this.polished.z + .3) < 2 + more || this.neighbour.walked >= 0 && Math.hypot(x - places.neighbour.x, z - places.neighbour.z) < 1.6 + more }
  dispose() { give(this.root) }
}
