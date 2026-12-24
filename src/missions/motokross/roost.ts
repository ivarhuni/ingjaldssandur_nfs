import * as T from 'three'
import { AirField } from '../../air-field'
import { Grain } from '../../grains'
import { activeGraphics } from '../../graphics'
import { heaped } from '../../ground-map'
import type { Track } from '../../types'
import { origin, reachU, reachV, shoulder, nearest, type Pit } from './course'
import type { Rig } from './pack'
import type { RideEvent } from './ride'

// What the wheels throw: clods of real earth that fly their arc and lie where they
// fall, dust that hangs in the sun, mud that slaps, and the brook in the face.

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const dry = [0x5d3f27, 0x6e4c30, 0x4a301d, 0x7b5838], soaked = [0x3a2415, 0x2c1b10, 0x4a2f1c, 0x35210f]
const cell = .7
let turn = 1
const lot = () => { turn = (turn * 16807) % 2147483647; return turn / 2147483647 }
const back = new T.Vector3(), side = new T.Vector3()

/** Small things that fall, for every setting: drops of water, big clods, paper. */
export class Bits {
  readonly mesh: T.InstancedMesh
  private readonly p: Float32Array
  private readonly v: Float32Array
  private readonly life: Float32Array
  private readonly size: Float32Array
  private next = 0
  private alive = 0
  private readonly m = new T.Matrix4()
  private readonly q = new T.Quaternion()
  private readonly at = new T.Vector3()
  private readonly way = new T.Vector3()
  private readonly s = new T.Vector3()
  constructor(readonly room: number, material: T.Material, private readonly stretch: number, private readonly ground: (x: number, z: number) => number) {
    this.mesh = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), material, room)
    this.mesh.name = 'Motocross · bits'
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.p = new Float32Array(3 * room); this.v = new Float32Array(3 * room); this.life = new Float32Array(room); this.size = new Float32Array(room)
    for (let i = 0; i < room; i++) this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0))
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number) {
    const i = this.next
    this.next = (i + 1) % this.room
    this.p.set([x, y, z], 3 * i); this.v.set([vx, vy, vz], 3 * i)
    this.life[i] = life; this.size[i] = size
    this.alive = 2
  }
  update(dt: number) {
    if (!this.alive) return
    let any = false
    const { p, v, life, size, m, q, at, way, s } = this
    for (let i = 0; i < this.room; i++) {
      if (life[i] <= 0) continue
      any = true
      life[i] -= dt
      const k = 3 * i
      v[k + 1] -= 9.8 * dt
      p[k] += v[k] * dt; p[k + 1] += v[k + 1] * dt; p[k + 2] += v[k + 2] * dt
      if (v[k + 1] < 0 && p[k + 1] < this.ground(p[k], p[k + 2])) life[i] = 0
      if (life[i] <= 0) { this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0)); continue }
      way.set(v[k], v[k + 1], v[k + 2])
      const fast = way.length()
      q.setFromUnitVectors(up, way.divideScalar(Math.max(.01, fast)))
      const w = size[i] * Math.min(1, life[i] * 5)
      this.mesh.setMatrixAt(i, m.compose(at.set(p[k], p[k + 1], p[k + 2]), q, s.set(w, w * (1 + this.stretch * fast), w)))
    }
    this.mesh.instanceMatrix.needsUpdate = true
    this.alive = any ? 2 : this.alive - 1
  }
}
const up = new T.Vector3(0, 1, 0)

export class Roost {
  readonly root = new T.Group()
  readonly air?: AirField
  private readonly drops: Bits
  private readonly clods: Bits
  private readonly map: Float32Array
  private readonly wide: number
  private readonly deep: number
  private readonly i0: number
  private readonly j0: number
  private readonly over: NonNullable<typeof heaped.over>
  private clock = 0
  /** Metres from the lens to whoever throws. */
  private readonly debt = new Float32Array(12)

  constructor(track: Track, private readonly pit: Pit) {
    this.root.name = 'Motocross · roost'
    // The heights of the pit once and for all: the dust asks for tens of thousands of them.
    this.i0 = Math.floor((origin.x + reachV[0]) / cell); this.j0 = Math.floor((origin.z - reachU[1]) / cell)
    this.wide = Math.ceil((reachV[1] - reachV[0]) / cell) + 2; this.deep = Math.ceil((reachU[1] - reachU[0]) / cell) + 2
    this.map = new Float32Array(this.wide * this.deep)
    for (let j = 0; j < this.deep; j++) for (let i = 0; i < this.wide; i++) this.map[j * this.wide + i] = pit.ground((this.i0 + i + .5) * cell, (this.j0 + j + .5) * cell)
    this.over = heaped.over = (x, z, land) => {
      const i = Math.floor(x / cell) - this.i0, j = Math.floor(z / cell) - this.j0
      return i < 0 || j < 0 || i >= this.wide || j >= this.deep ? land(x, z) : this.map[j * this.wide + i]
    }
    const g = activeGraphics()
    if (g.shader === 'high' && g.particles === 'high') {
      this.air = new AirField(track, 'dust', 0xb08a63)
      this.root.add(this.air.root)
    }
    const ground = (x: number, z: number) => this.height(x, z)
    this.drops = new Bits(900, new T.MeshStandardMaterial({ name: 'Drops', color: 0x9fb8c0, roughness: .06, metalness: .0, transparent: true, opacity: .62 }), .11, ground)
    this.clods = new Bits(260, new T.MeshStandardMaterial({ name: 'Clods', color: 0x4a2f1c, roughness: .8 }), .02, ground)
    this.root.add(this.drops.mesh, this.clods.mesh)
    this.clods.mesh.castShadow = true
    this.root.addEventListener('removed', () => this.release())
  }
  height(x: number, z: number) {
    const i = Math.floor(x / cell) - this.i0, j = Math.floor(z / cell) - this.j0
    return i < 0 || j < 0 || i >= this.wide || j >= this.deep ? -1e3 : this.map[j * this.wide + i]
  }
  release() { if (heaped.over === this.over) heaped.over = undefined }

  /** One frame of everybody's wheels. wet: 0 dust, 1 mud. */
  update(dt: number, rigs: readonly Rig[], eye: T.Vector3, wet: number) {
    this.clock += dt
    const { air } = this, now = this.clock
    air?.begin(now)
    for (const rig of rigs) {
      const r = rig.ride, away = Math.hypot(rig.at.x - eye.x, rig.at.z - eye.z)
      if (away > 90 || r.vs < 1) continue
      back.set(-Math.sin(rig.yaw), 0, Math.cos(rig.yaw)); side.set(Math.cos(rig.yaw), 0, Math.sin(rig.yaw))
      const x = rig.at.x + back.x * .72, z = rig.at.z + back.z * .72, vx = -back.x * r.vs, vz = -back.z * r.vs
      air?.car(rig.at.x, rig.at.z, .35, 1.05, vx, vz)
      if (r.air) continue
      const y = this.pit.height(r.s - .72, r.lat) + .04, bent = Math.abs(r.lean), dig = clamp(r.slip * .8 + bent * 1.1 + (r.burn ? .7 : 0) + .12)
      // The dust that hangs.
      if (air && away < 80) {
        const amount = (.030 + .11 * dig) * (1 - wet) + .012 * wet
        air.puff(x, z, .55 + .35 * dig, vx * .22 + back.x * 1.4, vz * .22 + back.z * 1.4, .9 + 1.6 * dig, .8, amount, .35 + .5 * dig)
      }
      if (away > 46) continue
      // The fan of earth off the back wheel, to the outside of the bend.
      this.debt[rig.index] += dt * (18 + 150 * dig * dig) * (away < 22 ? 1 : .45) * (rig.index ? .7 : 1)
      const out = Math.sign(-r.lean) * bent
      while (this.debt[rig.index] > 1) {
        this.debt[rig.index]--
        const a = lot(), b = lot(), fly = 2.2 + 7.5 * dig * (.35 + .65 * a), wide = (lot() - .5) * 2.4 + out * 6.5 * (.4 + .6 * b), high = .8 + 5.6 * dig * (.3 + .7 * lot())
        const ax = vx * .38 + back.x * fly + side.x * wide, az = vz * .38 + back.z * fly + side.z * wide
        const list = wet > .5 ? soaked : dry, colour = list[Math.floor(lot() * 4)]
        if (air) air.grains.add(lot() < .84 ? Grain.Clod : Grain.Pebble, x + (lot() - .5) * .16, y, z + (lot() - .5) * .16, now, ax, high, az, (.007 + .024 * lot() ** 3) * (1 + .4 * dig), 5 + 9 * lot(), colour, lot(), y)
        if (lot() < (air ? .06 : .5)) this.clods.add(x, y, z, ax, high, az, .008 + .020 * lot() ** 2, 2.6)
      }
    }
    if (air) air.grains.flush()
    this.drops.update(dt)
    this.clods.update(dt)
  }
  /** Take-offs, landings, splashes. */
  event(rig: Rig, e: RideEvent, wet: number) {
    const { air } = this, now = this.clock, r = rig.ride, { x, z } = rig.at, vx = Math.sin(rig.yaw) * r.vs, vz = -Math.cos(rig.yaw) * r.vs
    const burst = (n: number, out: number, high: number, big: number) => {
      const y = this.pit.height(r.s, r.lat) + .05
      for (let i = 0; i < n; i++) {
        const q = lot() * 6.283, w = out * (.3 + .7 * lot()), h = high * (.25 + .75 * lot()), colour = (wet > .5 ? soaked : dry)[Math.floor(lot() * 4)], ax = vx * .45 + Math.cos(q) * w, az = vz * .45 + Math.sin(q) * w
        if (air) air.grains.add(Grain.Clod, x + Math.cos(q) * .3, y, z + Math.sin(q) * .3, now, ax, h, az, (.009 + .030 * lot() ** 3) * big, 6 + 9 * lot(), colour, lot(), y)
        if (lot() < (air ? .10 : .6)) this.clods.add(x, y, z, ax, h, az, (.012 + .024 * lot() ** 2) * big, 2.6)
      }
    }
    if (e.kind === 'land' && e.air > .3) {
      const k = clamp(e.hard / 10)
      burst(Math.round(14 + 70 * k), 2 + 3.4 * k, 1.6 + 4.2 * k, 1 + .6 * k)
      if (air) for (let i = 0; i < 7; i++) { const q = i / 7 * 6.283; air.puff(x + Math.cos(q) * .7, z + Math.sin(q) * .7, .8, vx * .3 + Math.cos(q) * (2 + 3 * k), vz * .3 + Math.sin(q) * (2 + 3 * k), 1.2 + 2 * k, .8, (.10 + .22 * k) * (1 - .8 * wet), .5 + .6 * k) }
    } else if (e.kind === 'leave' && e.jump) burst(16, 1.5, 3.2, 1)
    else if (e.kind === 'fall') burst(80, 4, 5, 1.6)
    else if (e.kind === 'splash') this.splash(rig, clamp(e.speed / 13))
  }
  splash(rig: Rig, k: number) {
    const r = rig.ride, { x, z } = rig.at, vx = Math.sin(rig.yaw) * r.vs, vz = -Math.cos(rig.yaw) * r.vs, y = r.y + .1
    side.set(Math.cos(rig.yaw), 0, Math.sin(rig.yaw))
    for (let i = 0; i < 130 * k; i++) {
      const s = lot() < .5 ? -1 : 1, w = s * (1.2 + 4.8 * lot() ** .6) * k, h = (1.5 + 5.4 * lot()) * k, f = .25 + .7 * lot()
      this.drops.add(x + side.x * s * .3 + (lot() - .5) * .9, y, z + side.z * s * .3 + (lot() - .5) * .9, vx * f + side.x * w, h, vz * f + side.z * w, .007 + .017 * lot() ** 2, 1.6)
    }
    if (this.air) for (const s of [-1, 1]) this.air.puff(x + side.x * s, z + side.z * s, .8, vx * .4 + side.x * s * 3, vz * .4 + side.z * s * 3, 2.4, .6, .05, .8)
  }
  /** Drops off a hose or a wet dog, wherever they are wanted. */
  drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size = .014) { this.drops.add(x, y, z, vx, vy, vz, size, 1.6) }
}
void nearest; void shoulder
