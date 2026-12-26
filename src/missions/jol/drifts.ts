import * as T from 'three'
import { road624 } from '../../road-624'
import { activeGraphics } from '../../graphics'
import { ruts } from './ruts'
import { driftPlan, onHeath, onValley, smooth, valleyWay, heathWay, type DriftSize, type Part, type Spot } from './route'

// Snow that the wind has laid across the whole road: a long easy rise on the
// side he comes from, a round crown, a steeper lee. The car cuts a trench
// through it as wide as itself, and the cut opens with the nose. The rest of
// the drift stays where it lay.

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const lot = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
export const crown: Readonly<Record<DriftSize, number>> = { small: .55, big: .9 }
const lengths: Readonly<Record<DriftSize, number>> = { small: 9, big: 12 }
/** Metres from the middle of the cut: floor, tyre prints, wall, shoulder. */
const cut = [0, .48, .66, .69, .89, .92, 1.03, 1.13, 1.24, 1.36, 1.5, 1.68, 1.95, 2.4] as const
const half = road624.width / 2 + 2
/** Metres from the middle of the car to its nose. */
export const nose = 2.12
const rows = 30

/** The shape of the wind: 0 at the foot, 1 on the crown, 0 behind the lee. */
export const wind = (v: number) => v <= 0 || v >= 1 ? 0 : v < .64 ? smooth(v, -.03, .64) ** 1.12 : (1 - smooth(v, .64, 1.01)) ** 1.15

export interface Drift { readonly part: Part, readonly size: DriftSize, /** Metres along the way: foot, crown and end. */ readonly from: number, readonly s: number, readonly to: number, readonly mesh: T.Mesh, readonly at: Spot, /** How far the nose has come into it. */ gone: number, met: boolean, past: boolean }

const tones = [0xb9c7dd, 0xcbd6e8, 0xdbe4f2, 0xe4ebf6, 0xd6dfee].map(c => new T.Color(c)), packed = new T.Color(0xb4c4dc), pressed = new T.Color(0x9db0cc), tint = new T.Color()

class Lying implements Drift {
  readonly part: Part
  readonly size: DriftSize
  readonly from: number
  readonly s: number
  readonly to: number
  readonly at: Spot
  readonly mesh: T.Mesh
  gone = -1
  met = false
  past = false
  private lane = 0
  private readonly columns: number[]
  private readonly n: number
  private readonly base: Float32Array
  private readonly rise: Float32Array
  private readonly spot: Float32Array
  private readonly position: T.BufferAttribute
  private readonly normal: T.BufferAttribute
  private readonly colour: T.BufferAttribute
  private readonly step: number

  constructor({ part, station, size }: typeof driftPlan[number], private readonly ground: (x: number, z: number) => number, material: T.Material, private readonly seed: number) {
    this.part = part; this.size = size
    const way = part === 'heath' ? heathWay : valleyWay, length = lengths[size], s = this.s = part === 'heath' ? onHeath(station) : onValley(station)
    this.from = s - length * .69; this.to = this.from + length
    this.step = length / rows
    const outer = [half * .62, half * .8, half * .92, half]
    this.columns = [...[...cut, ...outer].reverse().map(u => -u), ...cut.slice(1), ...outer]
    const n = this.n = this.columns.length, size_ = n * (rows + 1)
    this.base = new Float32Array(size_); this.rise = new Float32Array(size_); this.spot = new Float32Array(2 * size_)
    const geometry = new T.BufferGeometry(), dynamic = () => new T.BufferAttribute(new Float32Array(3 * size_), 3).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('position', this.position = dynamic())
    geometry.setAttribute('normal', this.normal = dynamic())
    geometry.setAttribute('color', this.colour = new T.BufferAttribute(new Float32Array(4 * size_), 4).setUsage(T.DynamicDrawUsage))
    const index: number[] = []
    for (let r = 0; r < rows; r++) for (let j = 0; j < n - 1; j++) { const p = r * n + j, q = p + n; index.push(p, p + 1, q, p + 1, q + 1, q) }
    geometry.setIndex(index)
    this.at = way.at(s)
    this.mesh = new T.Mesh(geometry, material)
    this.mesh.name = 'Heim fyrir jól · drift'
    this.mesh.position.set(this.at.x, ground(this.at.x, this.at.z), this.at.z)
    this.mesh.receiveShadow = true
    this.station = station; this.way = way
    this.lay(0)
    this.shape()
    geometry.computeBoundingSphere()
    geometry.boundingSphere!.radius += 1
  }
  private readonly station: number
  private readonly way: typeof heathWay
  private readonly row: Spot = { x: 0, z: 0, yaw: 0 }
  private readonly frame = road624.at(0)

  /** Where each corner lies when the cut is to go this far beside the middle. The outline stays the same. */
  lay(lane: number) {
    const { columns, n, base, rise, spot, seed, size, row } = this, height = crown[size]
    this.lane = lane
    for (let r = 0; r <= rows; r++) {
      const s = this.from + r * this.step
      this.way.at(s, row)
      const c = Math.cos(row.yaw), sn = Math.sin(row.yaw), top = road624.at(this.station + s - this.s, this.frame).position.y
      for (let j = 0; j < n; j++) {
        const own = columns[j], u = Math.abs(own) <= 2.41 ? own + lane : own + lane * (half - Math.abs(own)) / (half - 2.4)
        const x = row.x + c * u, z = row.z + sn * u, i = r * n + j
        // The crown wanders, and the wind has left it a little higher here and lower there.
        const bend = .05 * Math.sin(u * .55 + seed * 2.1) + .025 * Math.sin(u * 1.45 + seed)
        // Its foot runs out in tongues along the road, longer here and shorter there, and so does its tail.
        const foot = .12 + .075 * Math.sin(u * 1.05 + seed * 3.3) + .045 * Math.sin(u * 2.6 + seed * 1.9), tail = .07 + .045 * Math.sin(u * 1.3 + seed * 4.1) + .025 * Math.sin(u * 3.1 + seed)
        const w = clamp01((r / rows - foot) / (1 - foot - tail)), v = w + bend * Math.sin(Math.PI * w)
        const edge = 1 - smooth(Math.abs(u), half - 3, half), tall = height * (1 - .22 * (u / half) ** 2 + .13 * Math.sin(u * .8 + seed * 1.7) + .06 * Math.sin(u * 2.1 + s * .7))
        const ripple = .018 * Math.sin(s * 5.2 + u * 1.1 + seed) * smooth(r / rows, .08, .3)
        rise[i] = (wind(v) * tall + ripple * wind(v)) * edge
        const lie = Math.max(this.ground(x, z), Math.abs(u) < road624.width / 2 + .2 ? top : -Infinity)
        // Its hem goes under the snow that lay there before.
        base[i] = lie + (r === 0 || r === rows || j === 0 || j === n - 1 ? -.05 : -.03 + .06 * smooth(rise[i], 0, .05)) - this.mesh.position.y
        spot[2 * i] = x - this.at.x; spot[2 * i + 1] = z - this.at.z
      }
    }
  }
  /** Metres above the road at the row r and column j, now that the nose has come so far. */
  private height(r: number, j: number) {
    const i = r * this.n + j, h = this.rise[i], open = smooth(this.gone - r * this.step, -.1, .55)
    if (open <= 0) return h
    const d = Math.abs(this.columns[j])
    // The floor with its two prints, a wall that leans out as loose snow does, and what was pushed up along its edge.
    const floor = Math.min(h, d > .67 && d < .91 ? .022 : .06), wall = smooth(d, .98, 1.72), lip = .09 * smooth(d, 1.3, 1.72) * (1 - smooth(d, 1.72, 2.4)) * smooth(h, .05, .3)
    return h + (floor + (h - floor) * wall + lip - h) * open
  }
  shape() {
    const { n, position, normal, colour, base, spot, columns, step } = this, h = this.heights ??= new Float32Array(n * (rows + 1))
    for (let r = 0; r <= rows; r++) for (let j = 0; j < n; j++) h[r * n + j] = this.height(r, j)
    const sn = Math.sin(this.at.yaw), c = Math.cos(this.at.yaw)
    for (let r = 0; r <= rows; r++) for (let j = 0; j < n; j++) {
      const i = r * n + j, y = base[i] + h[i]
      position.setXYZ(i, spot[2 * i], y, spot[2 * i + 1])
      const a = Math.max(0, r - 1) * n + j, b = Math.min(rows, r + 1) * n + j, p = r * n + Math.max(0, j - 1), q = r * n + Math.min(n - 1, j + 1)
      const along = (base[b] + h[b] - base[a] - h[a]) / (step * (Math.min(rows, r + 1) - Math.max(0, r - 1))), across = (base[q] + h[q] - base[p] - h[p]) / Math.max(.05, columns[Math.min(n - 1, j + 1)] - columns[Math.max(0, j - 1)])
      // Forward on the way is (sin, -cos), to its right (cos, sin).
      const x = -along * sn - across * c, z = along * c - across * sn, l = 1 / Math.hypot(x, 1, z)
      normal.setXYZ(i, x * l, l, z * l)
      const d = Math.abs(columns[j]), open = smooth(this.gone - r * step, -.1, .55), deep = Math.min(1, this.rise[i] / .3)
      const share = Math.min(3.999, 4 * h[i] / (crown[this.size] * 1.1)), k = Math.floor(share)
      tint.copy(tones[k]).lerp(tones[k + 1], share - k)
      if (d < 1.12) tint.lerp(d > .67 && d < .91 ? pressed : packed, open * deep * (d < 1.05 ? .85 : .4))
      const grain = 1 - .015 * lot(i + this.seed * 31)
      // Where it is thin the road shows through.
      colour.setXYZW(i, tint.r * grain, tint.g * grain, tint.b * grain, smooth(this.rise[i], .003, .075))
    }
    position.needsUpdate = normal.needsUpdate = colour.needsUpdate = true
  }
  private heights?: Float32Array

  /** The nose stands here. True in the picture in which it touches the snow. */
  drive(front: number, lateral: number) {
    if (this.past) return false
    const into = front - this.from
    if (into > -9 && into < -.6 && Math.abs(lateral - this.lane) > .06) { this.lay(lateral); this.shape() }
    if (into < 0) return false
    // He began beyond it: it lies cut behind him, and nothing flies.
    if (this.gone < 0 && into > this.to - this.from) { this.gone = 99; this.met = this.past = true; this.shape(); return false }
    this.gone = into
    this.shape()
    if (into > this.to - this.from + .8) this.past = true
    if (this.met || into < 1.9) return false
    return this.met = true
  }
  reset() { this.gone = -1; this.met = this.past = false; this.shape() }
}

/** Snow that the wind has worked: small ridges and hollows, worked out per pixel, gone before they are finer than the picture. */
/** lane: what lies flat beside the ground itself, and has to be as pale as the ground makes itself by moonlight. */
function blown(lane = false) {
  const material = new T.MeshLambertMaterial({ vertexColors: true, emissive: 0x0e1420, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  material.customProgramCacheKey = () => lane ? 'jol-lane' : 'jol-drift'
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 snowAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nsnowAt = (modelMatrix * vec4(transformed,1.)).xyz;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 snowAt;
      float snowLot(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q,q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float snowCloth(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(snowLot(i),snowLot(i + vec2(1.,0.)),f.x),mix(snowLot(i + vec2(0.,1.)),snowLot(i + 1.),f.x),f.y); }
      // Long soft ridges across the wind, each finer layer turned against the one before, so that no grid shows.
      float snowLie(vec2 p) {
        const mat2 turn = mat2(.8,.6,-.6,.8);
        float all = .60 * snowCloth(p * vec2(.55,1.25));
        p = turn * p; all += .27 * snowCloth(p * 1.9 + 3.1);
        p = turn * p; return all + .13 * snowCloth(p * 4.7 + 7.7);
      }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      float snowOff = smoothstep(46.,7.,distance(cameraPosition,snowAt)), snowHere = snowLie(snowAt.xz);
      vec2 snowTilt = vec2(snowLie(snowAt.xz + vec2(.12,0.)),snowLie(snowAt.xz + vec2(0.,.12))) - snowHere;
      normal = normalize(normal - mat3(viewMatrix) * vec3(snowTilt.x,0.,snowTilt.y) * 2.1 * snowOff);`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= .955 + .09 * snowLie(snowAt.zx * .8 + 7.);\n// Close by it has a grain, gone before it is finer than the picture.\nvec2 snowStep = fwidth(snowAt.xz);\nfloat snowNear = 1. - smoothstep(.25,.9,(snowStep.x + snowStep.y) * 21.);\ndiffuseColor.rgb *= 1. + snowNear * (.13 * (snowCloth(snowAt.xz * 21.) - .5) + .09 * (snowCloth(snowAt.zx * 47.) - .5) * (1. - smoothstep(.25,.9,(snowStep.x + snowStep.y) * 47.)));\ndiffuseColor.a = smoothstep(.08,.92,diffuseColor.a + .8 * (snowLie(snowAt.xz * 2.1 + 11.) - .5) * (1. - diffuseColor.a));')
    // The moon counts for more, his lamps for what they are.
    if (lane) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= 2.3 / (1. + 1.3 * max(reflectedLight.directDiffuse.r,max(reflectedLight.directDiffuse.g,reflectedLight.directDiffuse.b)));')
  }
  return material
}

export class Drifts {
  readonly root = new T.Group()
  readonly all: readonly Lying[]
  private readonly material = blown()
  private readonly trodden = blown(true)
  private readonly lane: T.Mesh
  constructor(ground: (x: number, z: number) => number) {
    this.root.name = 'Heim fyrir jól · drifts'
    this.all = driftPlan.map((plan, i) => new Lying(plan, ground, this.material, i + 1))
    // Flat on the ground: whatever stands there throws its shadow over them.
    this.trodden.depthWrite = false
    this.lane = ruts(ground, this.trodden)
    // The land beside it is paler than its light alone would make it, blue on High (snow-skin.ts) and greener below. Pressed snow is only a little darker.
    this.lane.onBeforeRender = () => { if (activeGraphics().shader === 'high') this.trodden.emissive.setRGB(.1, .125, .2); else this.trodden.emissive.setRGB(.04, .088, .08) }
    this.root.add(this.lane)
    for (const { mesh } of this.all) this.root.add(mesh)
  }
  /** The one the nose is in now, and whether it has just met it. */
  drive(part: Part, s: number, lateral: number): { drift: Drift, met: boolean } | undefined {
    for (const drift of this.all) {
      if (drift.part !== part || s + nose < drift.from - 10 || drift.past) continue
      const met = drift.drive(s + nose, lateral)
      if (drift.gone >= 0 && !drift.past || met) return { drift, met }
      return
    }
    return
  }
  /** Those behind him are cut, the others lie whole: for a start in the middle. */
  from(part: Part) { for (const d of this.all) if (part === 'valley' && d.part === 'heath') { d.past = d.met = true; d.gone = 99; d.shape() } else d.reset() }
  /** Metres of loose snow on the road here, for the wheels. */
  under(part: Part, s: number) { for (const d of this.all) if (d.part === part && s > d.from && s < d.to) return .06 * smooth(s, d.from, d.from + 1.5) * (1 - smooth(s, d.to - 1.5, d.to)); return 0 }
  dispose() { for (const { mesh } of this.all) mesh.geometry.dispose(); this.lane.geometry.dispose(); this.material.dispose(); this.trodden.dispose() }
}
