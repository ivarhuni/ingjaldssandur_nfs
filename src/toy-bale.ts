import * as T from 'three'
import { hayFall } from './hay-fall'
import type { SkyLight } from './sky'
import { ToyBatch } from './toy-batch'
import { Shape, State, ToyBodies } from './toy-bodies'
import { ToyClouds } from './toy-clouds'
import { Fleck, roll, spread, ToyFlecks } from './toy-flecks'
import { hasToys, toyModel } from './toy-models'

// The round bale of this valley, for anybody who wants one: in its film as it
// lies in the heath, any number of them in one draw, light copies in the
// distance, and what comes out when one bursts.
//
//   if (balesReady()) {
//     const bales = new BaleSet(24, light, winter, ground)  // ground(x, z): height of what pieces fall on
//     scene.add(bales.root)
//     bales.set(i, matrix, 'pink', .1, seconds)   // one metre of the matrix is one metre; the axis lies along z
//     bales.burst(x, y, z, vx, vz, 'pink')
//     bales.update(dt, eye)                       // once a frame, never in onBeforeRender
//     bales.reset()                               // with the race
//   }

/** The bale's own size at scale 1: half across and half long. */
export const baleSize = { radius: .675, half: .60 } as const
/** 'tape' is white with a broad yellow band: the bale that bursts at a touch. */
export type Wrap = 'white' | 'green' | 'pink' | 'black' | 'hay' | 'tape'
/** As light, not as paint. Hay has no film and its own colour. */
export const wrapLight: Record<Wrap, readonly [number, number, number]> = {
  white: [.80, .81, .79], green: [.44, .62, .36], pink: [.88, .36, .52], black: [.030, .033, .038], hay: [1, 1, 1], tape: [.80, .81, .79],
}
export const balesReady = () => hasToys() && !!toyModel('bale-a')

export interface Mess { readonly flecks: ToyFlecks, readonly clouds: ToyClouds, readonly low: boolean }
/** Hay in the air: straws that sail, and the golden dust that hangs behind them. */
export function chaff(to: Mess, x: number, y: number, z: number, vx: number, vz: number, floor: number, much = 1, size = 1, dust = 1) {
  // The car that did it wears some of it.
  hayFall.shower(x, z, .75)
  for (let i = 0, k = (to.low ? 30 : 150) * much; i < k; i++) {
    const a = 6.283 * roll(), out = (2 + 6 * roll()) * size, go = .15 + .75 * roll()
    to.flecks.add(Fleck.Straw, x + Math.cos(a) * .5 * size * roll(), y + spread() * .5 * size, z + Math.sin(a) * .5 * size * roll(), vx * go + Math.cos(a) * out, 2 + 7 * roll(), vz * go + Math.sin(a) * out,
      .05 + .11 * roll(), 2.2 + 2.8 * roll(), floor + .03, .62, .46, .22)
  }
  for (let i = 0, k = (to.low ? 7 : 20) * much * dust; i < k; i++) {
    const a = 6.283 * roll(), go = .10 + .5 * roll()
    to.clouds.add(x + Math.cos(a) * .5 * size, y + spread() * .4 * size, z + Math.sin(a) * .5 * size, vx * go + Math.cos(a) * 3.4 * size, .6 + 3 * roll(), vz * go + Math.sin(a) * 3.4 * size,
      (.85 + .8 * roll()) * size, .52, 1.1 + .9 * roll(), .74, .58, .33)
  }
}
/** Rags of the film. */
export function rags(to: Mess, x: number, y: number, z: number, vx: number, vz: number, floor: number, [r, g, b]: readonly [number, number, number], size = 1) {
  for (let i = 0, k = to.low ? 10 : 34; i < k; i++) {
    const a = 6.283 * roll(), go = .2 + .7 * roll()
    to.flecks.add(Fleck.Petal, x + Math.cos(a) * .6 * size, y + spread() * .6 * size, z + Math.sin(a) * .6 * size, vx * go + Math.cos(a) * 5 * roll(), 2 + 6 * roll(), vz * go + Math.sin(a) * 5 * roll(),
      (.07 + .16 * roll() * roll()) * Math.sqrt(size), 2 + 2.4 * roll(), floor + .03, r, g, b)
  }
}

const m = new T.Matrix4()
export class BaleSet {
  readonly root = new T.Group()
  readonly low: boolean
  /** Metres within which the close copy shows, 17 unless told. A wall of many wants less. */
  near?: number
  /** Metres within which the middle copy shows, 62 unless told: 1,080 triangles against 168. */
  middle?: number
  /** How much is left of an armful at a place, 1 to 0: for a wall that somebody drives through, whose straw must not hide his car. */
  left?: (x: number, y: number, z: number) => number
  readonly flecks: ToyFlecks
  readonly clouds: ToyClouds
  private readonly batch: ToyBatch
  private readonly bodies: ToyBodies
  private readonly slots: number[] = []
  private readonly clumps: number[] = []
  private readonly wraps: Wrap[] = []
  private readonly on: Uint8Array
  private readonly at: Float32Array
  private readonly size: Float32Array
  private readonly clock = { value: 0 }

  constructor(readonly count: number, light: SkyLight, winter: boolean, private readonly ground: (x: number, z: number) => number, low = false) {
    this.low = low
    const loose = low ? 16 : 48
    this.batch = new ToyBatch(['bale-a', 'bale-b', 'bale-tape', 'haybale', 'clump-a', 'clump-b'], count + loose, light, winter, false)
    this.bodies = new ToyBodies(loose, ground)
    for (let i = 0; i < count; i++) { this.slots.push(this.batch.take('bale-a')); this.wraps.push('white') }
    for (let i = 0; i < loose; i++) this.clumps.push(this.batch.take('clump-a'))
    this.on = new Uint8Array(count)
    this.at = new Float32Array(3 * count)
    this.size = new Float32Array(count).fill(1)
    this.flecks = new ToyFlecks(low ? 400 : 2000, this.clock)
    this.clouds = new ToyClouds(low ? 30 : 140, this.clock)
    this.root.name = 'Bales'
    this.root.add(this.batch.mesh, this.flecks.mesh, this.clouds.mesh)
  }

  /** squash is how far it goes oval, .2 for a hard knock, and since the seconds since then: it shivers itself calm. */
  set(i: number, matrix: T.Matrix4, wrap: Wrap = 'white', squash = 0, since = 0) {
    const slot = this.slots[i], e = matrix.elements
    if (!this.on[i] || this.wraps[i] !== wrap) {
      const c = wrapLight[wrap]
      this.wraps[i] = wrap
      this.batch.own(slot, c[0], c[1], c[2], 1)
      this.on[i] = 1
      this.batch.show(slot, true)
    }
    this.size[i] = Math.max(1, Math.hypot(e[0], e[1], e[2]))
    this.at[3 * i] = e[12]; this.at[3 * i + 1] = e[13]; this.at[3 * i + 2] = e[14]
    this.batch.set(slot, matrix)
    const a = squash * Math.exp(-3.1 * since)
    this.batch.act(slot, a < .003 ? 0 : a, a < .003 ? 0 : since)
  }
  /** How bright their film is, 1 as the farmer bought it: for a night in which they must not outshine a window. */
  shade(k: number) {
    this.slots.forEach((slot, i) => { const c = wrapLight[this.wraps[i]]; this.batch.own(slot, k * c[0], k * c[1], k * c[2], 1) })
    this.batch.flush()
  }
  hide(i: number) { this.on[i] = 0; this.batch.show(this.slots[i], false) }

  /** It is gone: hay, dust, rags of its film and a dozen armfuls that tumble on. size is its scale, dust how much of the cloud. */
  burst(x: number, y: number, z: number, vx: number, vz: number, wrap: Wrap = 'white', size = 1, dust = 1) {
    const floor = this.ground(x, z)
    chaff(this, x, y, z, vx, vz, floor, Math.min(3, size), size, dust)
    if (wrap !== 'hay') rags(this, x, y, z, vx, vz, floor, wrapLight[wrap], size)
    if (wrap === 'tape') rags(this, x, y, z, vx, vz, floor, [1, .52, .01], size)
    for (let k = 0; k < (this.low ? 4 : 10); k++) {
      const big = k % 2 === 0, r = big ? .24 : .17, i = this.bodies.add({ shape: Shape.Box, hx: r * 1.2, hy: r * .6, hz: r, bounce: .12, grip: .8, drag: .7, roll: 3, weight: .5 }), go = .2 + .55 * roll()
      this.batch.model(this.clumps[i], big ? 'clump-a' : 'clump-b', 0)
      this.batch.show(this.clumps[i], true)
      const a = roll() * 6.28
      this.bodies.place(i, x + spread() * .5 * size, y + spread() * .5 * size, z + spread() * .5 * size, 0, Math.sin(a), 0, Math.cos(a))
      this.bodies.go(i, vx * go + spread() * 4, 3 + 5 * roll(), vz * go + spread() * 4, spread() * 9, spread() * 9, spread() * 9)
    }
  }

  update(dt: number, eye: { x: number, z: number }, other = eye) {
    this.clock.value += dt
    for (let i = 0; i < this.count; i++) if (this.on[i]) {
      const x = this.at[3 * i], z = this.at[3 * i + 2], d = Math.min(Math.hypot(x - eye.x, z - eye.z), Math.hypot(x - other.x, z - other.z))
      this.batch.model(this.slots[i], this.wraps[i] === 'hay' ? 'haybale' : this.wraps[i] === 'tape' ? 'bale-tape' : i % 2 ? 'bale-a' : 'bale-b', d < (this.near ?? 17) * this.size[i] && !this.low ? 0 : d < (this.middle ?? 62) * this.size[i] ? 1 : 2)
    }
    if (dt > 0) this.bodies.step(dt)
    for (let i = 0; i < this.clumps.length; i++) if (this.bodies.state[i] === State.Live) {
      const { bodies, left } = this
      this.batch.set(this.clumps[i], bodies.matrix(i, m, left ? Math.max(.001, left(bodies.x(i), bodies.y(i), bodies.z(i))) : 1) as T.Matrix4)
    }
    this.batch.flush(); this.flecks.flush(); this.clouds.flush()
  }

  reset() {
    this.clock.value = 0
    this.bodies.reset(); this.flecks.reset(); this.clouds.reset()
    for (const slot of this.clumps) this.batch.show(slot, false)
    for (let i = 0; i < this.count; i++) this.hide(i)
  }
}
