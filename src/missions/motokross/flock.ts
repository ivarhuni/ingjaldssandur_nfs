import * as T from 'three'
import { coatRow, sheepCoats } from '../../creatures/coats'
import { Herd } from '../../creatures/herd'
import { packOf } from '../../creatures/pack'
import { Beast, Rig, sheepWay } from '../../creatures/rig'
import { spotAt, type Pit } from './course'

// The sheep that watch the race. They stand beside the lane with numbers on their
// backs and graze, and nobody ever comes near them.

const coats = ['white', 'pied', 'black', 'clean', 'brown', 'hooded', 'grey'], home = 158
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))

export class Flock {
  readonly root = new T.Group()
  private readonly list: Beast[] = []
  private readonly herd?: Herd<Beast>
  private readonly cloths?: T.InstancedMesh
  private clock = 0
  private readonly eyes = [new T.Vector3()]
  private readonly m = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly p = new T.Vector3()
  private readonly one = new T.Vector3(1, 1, 1)

  constructor(private readonly pit: Pit) {
    this.root.name = 'Motocross · the sheep'
    const pack = packOf('sheep')
    for (let i = 0; i < 7; i++) {
      spotAt(home + i * 1.9, (i % 3 === 2 ? 1 : -1) * (8.6 + .7 * ((i * 3) % 4)), spot)
      const body = new Beast(spot.x, spot.z, 0, 1.08 + .1 * ((i * 5) % 3), (i * .37 + .11) % 1)
      body.yaw = Math.atan2(spot.fx, spot.fz) + .8 * Math.sin(i * 2.3)
      body.coat = [...coatRow(sheepCoats[coats[i]]), i % 3 ? 0 : 1]
      this.list.push(body)
    }
    if (pack) {
      this.herd = new Herd(pack, new Rig(pack, sheepWay), 8, 'motocross', pack.measure.tall)
      this.herd.beasts.push(...this.list)
      this.root.add(this.herd.root)
      const cloth = this.cloths = new T.InstancedMesh(bib(pack.measure.tall), numbers(), 7)
      cloth.name = 'Numbers for sheep'; cloth.frustumCulled = false; cloth.castShadow = true
      cloth.geometry.setAttribute('nth', new T.InstancedBufferAttribute(new Float32Array([0, 1, 2, 3, 4, 5, 6]), 1))
      this.root.add(cloth)
    }
    this.herd?.update(0, this.eyes, this.floor, true)
  }
  private readonly floor = (x: number, z: number) => this.pit.ground(x, z)

  update(dt: number, eye: T.Vector3) {
    this.clock += dt
    this.list.forEach((b, i) => {
      b.graze = (i + Math.floor(this.clock / 5)) % 3 ? 1 : 0
      b.look = b.graze ? 0 : 1; b.lookX = eye.x; b.lookY = eye.y; b.lookZ = eye.z
    })
    this.eyes[0].copy(eye)
    this.herd?.update(dt, this.eyes, this.floor)
    this.dress()
  }
  private dress() {
    if (!this.cloths) return
    this.list.forEach((b, i) => {
      this.q.setFromEuler(turn.set(b.pitch, b.bodyYaw, b.roll, 'YXZ'))
      this.cloths!.setMatrixAt(i, this.m.compose(this.p.set(b.x, b.y + b.air + b.bob, b.z), this.q, this.one.setScalar(b.size)))
    })
    this.cloths.instanceMatrix.needsUpdate = true
  }
}
const turn = new T.Euler(), spot = { x: 0, z: 0, fx: 0, fz: 0 }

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
