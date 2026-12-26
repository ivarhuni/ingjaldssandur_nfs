import * as T from 'three'
import { Machined, settle } from '../../machine-parts'
import type { Who } from './stage'

// What the machines of this mission share: springs, one build of a body that both of a pair wear in their own paint, and lamps.

export const clamp = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x
export const smooth = (x: number, a = 0, b = 1) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
/** The paints: blue is Aron Máni's, red Jói Afi's (stage.ts). */
export const paint = [0x2f66c4, 0xc8321f] as const
export const cream = 0xf3e6c8, ink = 0x202833, black = 0x141c26, rubber = 0x131722, zinc = 0x627482, steel = 0xa9bac4, bright = 0xdce8ef, cast = 0x3e4854, dusty = 0xb9ae9e
export const sides = [-1, 1] as const

/** Something heavy on a spring: it runs to where it belongs and swings past. */
export class Sway {
  v = 0
  constructor(public x: number, readonly beat: number, readonly calm: number, readonly least = -Infinity, readonly most = Infinity) {}
  step(goal: number, dt: number) {
    for (let left = Math.min(dt, .1); left > 1e-9; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240)
      this.v += ((goal - this.x) * this.beat * this.beat - 2 * this.calm * this.beat * this.v) * h
      this.x += this.v * h
      if (this.x < this.least) { this.x = this.least; this.v = Math.max(this.v, -.25 * this.v) } else if (this.x > this.most) { this.x = this.most; this.v = Math.min(this.v, -.25 * this.v) }
    }
    return this.x
  }
}

const own = new T.Color(), was = new T.Color(paint[0])
const dust = new T.Color(dusty).multiplyScalar(.8)
/** The same corners in the other one's paint: only the colours are new. low: up to this height the road lies on the paint. */
function painted(g: T.BufferGeometry, who: Who, low: number) {
  const copy = new T.BufferGeometry()
  copy.setIndex(g.index)
  for (const [name, a] of Object.entries(g.attributes)) copy.setAttribute(name, a)
  const above = g.attributes.above, at = g.attributes.position
  if (who || low) {
    const from = g.attributes.color as T.BufferAttribute, to = new T.BufferAttribute(new Float32Array(from.array), 3)
    own.setHex(paint[who]); if (who) { own.r *= .80; own.g *= .5; own.b *= .5 }
    for (let i = 0; i < from.count; i++) {
      // Parts lights a corner a little by its slope, so the paint is known by its mix, not by its strength.
      const k = from.getZ(i) / was.b
      if (k > .5 && Math.abs(from.getX(i) - was.r * k) < 2e-3 && Math.abs(from.getY(i) - was.g * k) < 2e-3) {
        const h = low ? above.getX(i) / low + .10 * Math.sin(at.getX(i) * 5.1 + at.getZ(i) * 3.7) + .06 * Math.sin(at.getZ(i) * 11.3) : 1, d = .62 * (1 - smooth(h, .45, 1))
        to.setXYZ(i, own.r * k * (1 - d) + dust.r * d, own.g * k * (1 - d) + dust.g * d, own.b * k * (1 - d) + dust.b * d)
      }
    }
    copy.setAttribute('color', to)
  }
  copy.boundingBox = g.boundingBox; copy.boundingSphere = g.boundingSphere
  return copy
}

/** Big smooth panels in a low sun: the grain of old iron would lie on them like a quilt. */
function even(coat: T.MeshStandardMaterial) {
  const compile = coat.onBeforeCompile, key = coat.customProgramCacheKey()
  coat.customProgramCacheKey = () => key + '-even'
  coat.onBeforeCompile = (shader, renderer) => {
    compile.call(coat, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace('rough + .16 * (mid.g - .5)', 'rough').replace(/\? \.09 : \.30/, '? 0. : .30')
      .replace('shut * (.45 + .55 * mid.r)', 'shut * .66')
  }
  return coat
}

/** One build, worn by everybody of its kind that stands in the world. */
export class Pattern {
  private parts?: Map<string, T.BufferGeometry>
  private users = 0
  /** make puts the assemblies under the group, named; turning: those whose light must not turn with them. finish: once the light is in. dust: how high the road lies on the paint, metres. */
  constructor(private readonly make: (root: T.Group) => void, private readonly turning: readonly string[] = [], private readonly finish?: (parts: Map<string, T.BufferGeometry>) => void, private readonly dust = 0) {}
  take(who: Who) {
    if (!this.parts) {
      const root = new T.Group()
      this.make(root)
      settle(root, this.turning)
      this.parts = new Map()
      let coat: T.Material | undefined
      root.traverse(o => { if (o instanceof T.Mesh) { o.geometry.computeBoundingSphere(); this.parts!.set(o.name, o.geometry); coat = o.material } })
      coat?.dispose()
      this.finish?.(this.parts)
    }
    this.users++
    const parts = this.parts, mine: T.BufferGeometry[] = [], coat = even(new Machined().coat(new T.Group()) as T.MeshStandardMaterial)
    return {
      coat,
      wear: (name: string) => { const g = parts.get(name); if (!g) throw Error('No part ' + name); const p = painted(g, who, this.dust); mine.push(p); return p },
      give: () => { for (const g of mine.splice(0)) g.dispose(); coat.dispose(); if (!--this.users) { for (const g of parts.values()) g.dispose(); this.parts = undefined } },
    }
  }
}
/** More light where the sky does not reach: a closed cab, the hollows between ribs. */
export function brighten(g: T.BufferGeometry | undefined, share: number) {
  const a = g?.attributes.bake as T.BufferAttribute | undefined
  if (a) for (let i = 0; i < a.count; i++) a.setX(i, a.getX(i) + (1 - a.getX(i)) * share)
}
export type Worn = ReturnType<Pattern['take']>

export function hang<M extends T.Material>(parent: T.Object3D, name: string, geometry: T.BufferGeometry, material: M, cast = true) {
  const m = new T.Mesh(geometry, material)
  m.name = name; m.castShadow = cast; m.receiveShadow = true
  parent.add(m)
  return m
}
export const node = (parent: T.Object3D, name: string, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.name = name; g.position.set(x, y, z); parent.add(g); return g }

/** Lenses that glow by themselves: a corner's colour is its light. */
export class Lenses {
  private readonly at: number[] = []
  private readonly colour: number[] = []
  private readonly faces: number[] = []
  /** A domed lens; out is where it looks. Its middle is brighter than its rim. */
  add(at: T.Vector3, out: T.Vector3, r: number, middle: number, rim: number, swell = .25, high = r) {
    const n = 20, first = this.at.length / 3, a = new T.Vector3(), b = new T.Vector3(), p = new T.Vector3(), c = new T.Color()
    a.set(0, 1, 0).cross(out).normalize(); b.crossVectors(out, a)
    for (const [k, hex] of [[0, middle], [.55, middle], [1, rim]] as const) for (let i = 0; i < n; i++) {
      const t = i / n * 2 * Math.PI
      p.copy(at).addScaledVector(a, k * r * Math.cos(t)).addScaledVector(b, k * high * Math.sin(t)).addScaledVector(out, swell * r * (1 - k * k))
      this.at.push(p.x, p.y, p.z); c.setHex(hex); this.colour.push(c.r, c.g, c.b)
    }
    for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { const q = first + j * n + i, s = first + j * n + (i + 1) % n; this.faces.push(q, q + n, s, s, q + n, s + n) }
  }
  finish(parent: T.Object3D, name: string) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.at, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.colour, 3)); g.setIndex(this.faces)
    const m = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, name })
    m.userData.castShadow = false
    return hang(parent, name, g, m, false)
  }
}
const warm = new WeakSet<T.Material>()
/** Light in the cab for whoever sits there: his own colours come up a little by themselves, so that a face reads also with the sun behind it.
 *  Call it once while loading, before the first picture. share .05 to .3. */
export function cabLight(driver: T.Object3D, share = .16) {
  driver.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    for (const m of [o.material].flat() as T.Material[]) {
      if (warm.has(m) || !(m instanceof T.MeshStandardMaterial || m instanceof T.MeshLambertMaterial)) continue
      warm.add(m)
      const before = m.onBeforeCompile, own = Object.hasOwn(m, 'customProgramCacheKey'), was = m.customProgramCacheKey
      m.onBeforeCompile = (shader, renderer) => {
        before.call(m, shader, renderer)
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ' + share.toFixed(3) + ';')
      }
      m.customProgramCacheKey = () => (own ? was.call(m) : before.toString()) + '+cab' + share
      m.needsUpdate = true
    }
  })
}
/** The same part many times over, each where its matrix says. */
export function many(parent: T.Object3D, name: string, geometry: T.BufferGeometry, material: T.Material, count: number, reach: number) {
  const m = new T.InstancedMesh(geometry, material, count)
  m.name = name; m.castShadow = m.receiveShadow = true
  m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), reach)
  parent.add(m)
  return m
}
const place = new T.Matrix4(), press = new T.Matrix4(), turn = new T.Quaternion(), angles = new T.Euler(0, 0, 0, 'YXZ'), none = new T.Vector3(), one = new T.Vector3(1, 1, 1)
/** Stands wheel i at x, z: rolled so far, turned so much, and pressed flat on the ground, 0 to 1. */
export function stand(wheels: T.InstancedMesh, i: number, x: number, z: number, r: number, rolled: number, steer: number, flat: number, soft = .15) {
  turn.setFromEuler(angles.set(-rolled / r, steer, 0))
  place.compose(none, turn, one).premultiply(press.makeScale(1 + soft * 1.1 * Math.max(0, flat), 1 - soft * flat, 1 + soft * .35 * flat)).setPosition(x, r * (1 - soft * flat), z)
  wheels.setMatrixAt(i, place)
  wheels.instanceMatrix.needsUpdate = true
}
