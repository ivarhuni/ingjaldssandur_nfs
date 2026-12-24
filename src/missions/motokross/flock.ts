import * as T from 'three'
import { coatRow, sheepCoats } from '../../creatures/coats'
import { Herd } from '../../creatures/herd'
import { packOf } from '../../creatures/pack'
import { Beast, Rig, sheepWay } from '../../creatures/rig'
import { lapLength, rhythm, spotAt, wrap, type Pit } from './course'
import type { Ride } from './ride'

// The sheep that want to race too. They stand beside the lane with numbers on
// their backs, and when the field comes by they are off: along the edge, over
// the humps, ahead of everybody. They keep to their own side and nobody ever
// comes near them.

const coats = ['white', 'pied', 'black', 'clean', 'brown', 'hooded', 'grey'], home = 158
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * -Math.expm1(-rate * dt)
interface Racer { body: Beast, s: number, lat: number, v: number, own: number, hop: number, up: number, way: number }

export class Flock {
  readonly root = new T.Group()
  readonly list: Racer[] = []
  private readonly herd?: Herd<Beast>
  private readonly cloths?: T.InstancedMesh
  /** 0 they graze, 1 they race, 2 they have had enough. */
  state: 0 | 1 | 2 = 0
  private clock = 0
  private bleats = 0
  private readonly eyes = [new T.Vector3()]
  private readonly m = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly p = new T.Vector3()
  private readonly one = new T.Vector3(1, 1, 1)
  /** Set by whoever has a loudspeaker. */
  voice?: (x: number, z: number) => void

  constructor(private readonly pit: Pit, night: boolean) {
    this.root.name = 'Motocross · the sheep'
    const pack = packOf('sheep')
    for (let i = 0; i < 7; i++) {
      const side = i % 3 === 2 ? 1 : -1, body = new Beast(0, 0, 0, 1.08 + .1 * ((i * 5) % 3), (i * .37 + .11) % 1)
      body.coat = [...coatRow(sheepCoats[coats[i]]), i % 3 ? 0 : 1]
      this.list.push({ body, s: home + i * 1.9, lat: side * (8.6 + .7 * ((i * 3) % 4)), v: 0, own: 1 + .035 * ((i * 3) % 5) / 4, hop: 0, up: 0, way: side })
    }
    if (pack) {
      this.herd = new Herd(pack, new Rig(pack, sheepWay), 8, 'motocross', pack.measure.tall, undefined, night)
      this.herd.beasts.push(...this.list.map(r => r.body))
      this.root.add(this.herd.root)
      const cloth = this.cloths = new T.InstancedMesh(bib(pack.measure.tall), numbers(), 7)
      cloth.name = 'Numbers for sheep'; cloth.frustumCulled = false; cloth.castShadow = true
      cloth.geometry.setAttribute('nth', new T.InstancedBufferAttribute(new Float32Array([0, 1, 2, 3, 4, 5, 6]), 1))
      this.root.add(cloth)
    }
    this.place(0)
    this.herd?.update(0, this.eyes, this.floor, true)
  }
  private readonly floor = (x: number, z: number) => this.pit.ground(x, z)
  /** Where they start, whatever has happened before. */
  graze() {
    this.state = 0
    this.list.forEach((r, i) => { r.s = home + i * 1.9; r.lat = r.way * (8.6 + .7 * ((i * 3) % 4)); r.v = r.hop = r.up = 0 })
  }
  /** Off they go when the riders are this close. */
  go() { if (this.state === 0) { this.state = 1; this.clock = 0; this.list.forEach((r, i) => { r.up = -.12 * i }) } }

  update(dt: number, hero: Ride, eye: T.Vector3) {
    this.clock += dt
    if (this.state === 1 && this.clock > 12.5) this.state = 2
    let bleat = false
    for (const [i, r] of this.list.entries()) {
      const b = r.body
      if (this.state === 1 && this.clock > .16 * i) {
        // Always a nose ahead, whoever chases them.
        const gap = wrap(r.s - hero.s + lapLength / 2) - lapLength / 2, want = Math.min(17.5, hero.vs * r.own + clamp((7 + 1.6 * i - gap) * .8, -4, 6))
        r.v = ease(r.v, Math.max(5, want), 2.6, dt)
        r.lat = ease(r.lat, r.way * (6.75 + .22 * (i % 3)), 2.4, dt)
      } else if (this.state === 2) { r.v = ease(r.v, 0, .9, dt); r.lat = ease(r.lat, r.way * (10.5 + (i % 4)), .8, dt) }
      const ground = r.v > 4 && (wrap(r.s - rhythm[0] + 4) < rhythm[1] - rhythm[0] + 8 || (i * 13 + Math.floor(this.clock * 1.4)) % 5 === 0)
      if (r.hop <= 0 && r.up <= 0 && ground) { r.hop = 3.1 + .5 * (i % 3); if ((i + Math.floor(this.clock)) % 3 === 0) bleat = true }
      if (r.hop || r.up > 0) { r.up += r.hop * dt; r.hop -= 9.8 * dt; if (r.up <= 0) { r.up = 0; r.hop = 0; b.bounce = 2 } }
      else if (r.up < 0) r.up = Math.min(0, r.up + dt)
      r.s = wrap(r.s + r.v * dt)
      b.graze = this.state === 0 && (i + Math.floor(this.clock / 5)) % 3 ? 1 : 0
      b.alarm = this.state === 1 ? 1 : 0; b.perk = this.state === 1 ? 1 : .4
      b.air = Math.max(0, r.up); b.tuck = clamp(r.up * 1.6)
      b.look = this.state === 0 && !b.graze ? 1 : 0; b.lookX = eye.x; b.lookY = eye.y; b.lookZ = eye.z
    }
    this.place(dt)
    this.eyes[0].copy(eye)
    this.herd?.update(dt, this.eyes, this.floor)
    this.dress()
    this.bleats -= dt
    if (bleat && this.bleats <= 0) { this.bleats = .7; const b = this.list[Math.floor(this.clock * 3) % 7].body; this.voice?.(b.x, b.z) }
  }
  private readonly spot = { x: 0, z: 0, fx: 0, fz: 0 }
  private place(dt: number) {
    const { spot } = this
    for (const [i, r] of this.list.entries()) {
      const b = r.body, x = b.x, z = b.z
      spotAt(r.s, r.lat, spot)
      b.x = spot.x; b.z = spot.z
      b.vx = dt > 0 && r.v > .2 ? (b.x - x) / dt : 0; b.vz = dt > 0 && r.v > .2 ? (b.z - z) / dt : 0
      if (dt > 0 && r.v > .4) { const want = Math.atan2(b.vx, b.vz), d = ((want - b.yaw) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI; b.yaw += d * Math.min(1, dt * 9) }
      else if (dt === 0) b.yaw = Math.atan2(spot.fx, spot.fz) + .8 * Math.sin(i * 2.3)
    }
  }
  private dress() {
    if (!this.cloths) return
    this.list.forEach(({ body: b }, i) => {
      this.q.setFromEuler(turn.set(b.pitch, b.bodyYaw, b.roll, 'YXZ'))
      this.cloths!.setMatrixAt(i, this.m.compose(this.p.set(b.x, b.y + b.air + b.bob, b.z), this.q, this.one.setScalar(b.size)))
    })
    this.cloths.instanceMatrix.needsUpdate = true
  }
}
const turn = new T.Euler()

/** A cloth over the back, down both sides. */
function bib(tall: number) {
  const g = new T.PlaneGeometry(1, 1, 18, 3), p = g.attributes.position, uv = g.attributes.uv, k = tall
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) * 3.5, z = p.getY(i), w = .285 + .012 * Math.sin(a * 5 + z * 7)
    p.setXYZ(i, Math.sin(a) * w * k, (.70 + Math.cos(a) * .245 + (Math.abs(a) > 1.45 ? -.04 : 0)) * k, (z * .40 - .02) * k)
    // The number twice, one on each flank, upright.
    const side = a < 0 ? 0 : 1, down = clamp((Math.abs(a) - .15) / 1.6)
    uv.setXY(i, side ? .5 - uv.getY(i) * .5 : .5 + uv.getY(i) * .5, 1 - down)
  }
  const n = g.attributes.normal
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) - .70 * k, l = Math.hypot(x, y) || 1; n.setXYZ(i, x / l, y / l, 0) }
  return g
}
function numbers() {
  const material = new T.MeshStandardMaterial({ name: 'Numbers for sheep', roughness: .8, side: T.DoubleSide })
  if (typeof document === 'undefined') return material
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, w = 128, paints = ['#ff4c25', '#17305c', '#ffc61a', '#0b7a8c', '#d8231f', '#5b2a86', '#1f8a3b']
  canvas.width = 7 * w; canvas.height = w
  paints.forEach((paint, i) => {
    c.fillStyle = paint; c.fillRect(i * w, 0, w, w)
    c.fillStyle = '#f7fafc'
    for (const k of [0, 1]) { c.beginPath(); c.arc(i * w + w * (.25 + .5 * k), w * .56, w * .21, 0, 7); c.fill() }
    c.fillStyle = '#061120'; c.font = 'italic 900 44px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'
    for (const k of [0, 1]) c.fillText(String(i + 1), i * w + w * (.25 + .5 * k), w * .585)
  })
  const map = material.map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float nth;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((vMapUv.x + nth)/7.,vMapUv.y);')
  }
  material.customProgramCacheKey = () => 'numbers for sheep'
  return material
}
