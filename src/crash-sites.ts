import * as T from 'three'
import type { Stand } from './crash-acts'
import { Actor, CrashBatch } from './crash-cast'
import { light, propShapes, rainbow, type Colour } from './crash-props'
import { Pile, type Ensemble } from './crash-sets'
import type { Solids } from './crash-shapes'
import { stand, type Bounds, type Told2 } from './crash-stands'
import type { SkyLight } from './sky'
import type { Track } from './types'

// Beside the road in Free Roam, one every six hundred metres and well off it,
// somebody has piled up something to run into: bales, barrels, milk churns, a few
// cones, and presents in the winter. Each looks for a clear and level place by
// itself, so nothing is ever built into a fence, a house or the river.

export interface Land {
  ground(x: number, z: number): number
  /** Water, or beyond the valley's edge. */ shut(x: number, z: number): boolean
  /** Metres to the middle of the road. */ road(x: number, z: number): number
  /** A farm yard. */ yard(x: number, z: number): boolean
  /** Places where something else has its say. */ keep: readonly { readonly x: number, readonly z: number, readonly r: number }[]
}
export type SiteKind = 'bales' | 'barrels' | 'churns' | 'presents' | 'cones'
export interface Site { kind: SiteKind, x: number, z: number, yaw: number, reach: number, stands: Stand[], slots: number[], shown: boolean }
interface Prop { slot: number, matrix: T.Matrix4, colour: Colour }

/** How long and how wide each of them is, from the side one comes from. */
const room: Record<SiteKind, readonly [long: number, wide: number]> = { bales: [4, 5.4], barrels: [4, 4.6], churns: [4, 4], presents: [4, 4], cones: [5, 4.2] }
/** What comes after what along the road. */
const programme: readonly SiteKind[] = ['bales', 'barrels', 'churns', 'cones', 'presents']
/** Metres from the edge of the road, at the least. */
const aside = 8
const far = 340
/** A pile wants a floor. */
const even = (kind: SiteKind) => kind === 'cones' ? .15 : .06

export class Playgrounds {
  readonly sites: Site[] = []
  private readonly props = new Map<Stand, Prop>()
  private readonly toys?: CrashBatch
  private readonly boxes = new Map<string, T.Box3>()
  private site!: Site
  private frame = 0
  /** Milliseconds it took to find a place for all of them. */ took = 0

  constructor(root: T.Object3D, private readonly told: Told2, private readonly solids: Solids, private readonly land: Land, track: Track, low: boolean, sky: SkyLight, winter: boolean, clock: T.IUniform<number>) {
    const shapes = propShapes(low)
    if (!shapes.size) return
    const began = Date.now()
    for (const [name, g] of shapes) this.boxes.set(name, g.boundingBox!)
    this.toys = new CrashBatch('toy', [...shapes].map(([name, geometry]) => ({ name, geometry })), low ? 120 : 260, sky, winter, clock)
    root.add(this.toys.mesh)
    this.along(track, low ? 900 : 600, winter)
    for (const s of this.sites) for (const slot of s.slots) this.toys.show(slot, s.shown)
    this.took = Date.now() - began
  }

  // ---- Where.
  /** Is there room for something so long and so wide, that begins here and lies this way? How uneven it is, or Infinity. */
  private fits(x: number, z: number, yaw: number, long: number, wide: number, road: number, most = .17) {
    const { land, solids } = this, fx = Math.sin(yaw), fz = -Math.cos(yaw), high: number[] = []
    let worst = 0
    for (let f = -9; f <= long + 9; f += 3) {
      const row: number[] = []
      const cx = x + fx * f, cz = z + fz * f
      if (!solids.clear(cx, cz, wide + 1.4)) return Infinity
      for (const k of land.keep) if (Math.hypot(k.x - cx, k.z - cz) < k.r + wide) return Infinity
      for (const u of [-wide, 0, wide]) {
        const px = x + fx * f - fz * u, pz = z + fz * f + fx * u
        if (land.shut(px, pz) || land.yard(px, pz) || land.road(px, pz) < road) return Infinity
        row.push(land.ground(px, pz))
      }
      // The run-up may be rough, the thing itself not.
      const on = f >= -2 && f <= long + 2
      if (on) worst = Math.max(worst, Math.abs(row[0] - row[2]) / (2 * wide), Math.abs(row[1] - (row[0] + row[2]) / 2) / wide * 2)
      if (high.length && on) worst = Math.max(worst, Math.abs(row[1] - high.at(-1)!) / 3)
      high.push(row[1])
      if (worst > most) return Infinity
    }
    return worst < most ? worst : Infinity
  }
  private along(track: Track, every: number, winter: boolean) {
    const list = programme.filter(kind => winter || kind !== 'presents')
    let turn = 0
    for (let from = 90; from < track.length - 60; from += every) {
      const kind = list[turn++ % list.length], [long, wide] = room[kind]
      let best = Infinity, put: [number, number, number] | undefined
      for (let s = from; s < from + every - 20; s += 14) for (const side of [1, -1]) for (const out of [0, 5, 12, 22]) {
        // One lies with the road, the next against it.
        const { position, forward, right } = track.at(s), off = track.width / 2 + aside + wide + out, yaw = Math.atan2(forward.x, -forward.z) + (turn % 2 ? 0 : Math.PI), x = position.x + right.x * side * off, z = position.z + right.z * side * off
        // Near the road and level is best.
        const less = off * .012 + Math.abs(s - from - every / 2) / every * .1
        if (less > best) continue
        const value = this.fits(x, z, yaw, long, wide, track.width / 2 + aside, even(kind)) + less
        if (value < best) { best = value; put = [x, z, yaw] }
      }
      if (put) this.build(kind, ...put)
    }
  }

  // ---- What.
  private begin(kind: SiteKind, x: number, z: number, yaw: number, reach: number) {
    this.sites.push(this.site = { kind, x, z, yaw, reach, stands: [], slots: [], shown: false })
    return this.site
  }
  /** One thing, so far on and so far to the right, so high above the ground. */
  private prop(kind: string, shape: string, on: number, right: number, size = 1, { up = 0, turn = 0, colour = white, box, ground }: { up?: number, turn?: number, colour?: Colour, box?: Bounds, ground?: number } = {}): Stand | undefined {
    const { site, toys, land } = this, fx = Math.sin(site.yaw), fz = -Math.cos(site.yaw), x = site.x + fx * on - fz * right, z = site.z + fz * on + fx * right, b = this.boxes.get(shape)
    const slot = b ? toys!.take(shape) : -1
    if (!b || slot < 0) return
    // Its own z looks back at whoever comes.
    const matrix = new T.Matrix4().makeRotationY(-site.yaw + turn).scale(v.setScalar(size)).setPosition(x, (ground ?? land.ground(x, z)) + up, z), all: Bounds = { low: b.min.toArray(), high: b.max.toArray() }, own: Prop = { slot, matrix, colour }
    const o = stand(this.told, this.solids, kind, matrix, { all, below: box ?? all }, 1, shown => { if (shown) this.still(own); else toys!.set(slot, nowhere) }, [shape])
    this.props.set(o, own)
    site.stands.push(o); site.slots.push(slot)
    this.still(own)
    return o
  }
  private still({ slot, matrix, colour }: Prop) {
    this.toys!.set(slot, matrix); this.toys!.settle(slot); this.toys!.tell(slot, 4, colour[0], colour[1], colour[2], 0)
  }
  private together<E extends Ensemble>(set: E) { for (const o of set.stands) o.set = set; return set }

  private build(kind: SiteKind, x: number, z: number, yaw: number) {
    this.begin(kind, x, z, yaw, room[kind][0] / 2 + 10)
    if (kind === 'cones') for (const [on, right] of [[0, 0], [2.3, 1.7], [2.3, -1.7], [4.6, 0], [4.6, 3.4], [4.6, -3.4]]) this.prop('cone', 'cone-up', on, right, 2.1)
    else this.pile(kind, 0)
  }
  private pile(kind: 'bales' | 'barrels' | 'churns' | 'presents', on: number) {
    const list: Stand[] = [], add = (o?: Stand) => { if (o) list.push(o) }, { site, land } = this, fx = Math.sin(site.yaw), fz = -Math.cos(site.yaw)
    // The whole pile stands on one level, that of its middle.
    const base = land.ground(site.x + fx * on, site.z + fz * on)
    if (kind === 'bales') { const r = .685; for (let j = 0, k = 0; j < 5; j++) for (let i = 0; i < 5 - j; i++, k++) add(this.prop('roundbale', 'round-bale', on, (i - (4 - j) / 2) * 2.02 * r, 1, { up: j * 1.74 * r - .05, ground: base, colour: light(rainbow[j]) })) }
    else if (kind === 'barrels') for (let j = 0; j < 4; j++) for (let i = 0; i < 4 - j; i++) add(this.prop('drum', 'drum-up', on, (i - (3 - j) / 2) * 1.02, 1.5, { up: j * 1.36 - .04, ground: base, colour: light(rainbow[(i + j * 2) % 7]) }))
    else if (kind === 'churns') for (let j = 0; j < 4; j++) for (let i = 0; i < 4 - j; i++) for (let l = 0; l < (j < 2 ? 2 : 1); l++) add(this.prop('churn', 'churn-up', on + l * .95 + j * .3, (i - (3 - j) / 2) * .95, 1.7, { up: j * 1.37 - .04, ground: base }))
    else for (let j = 0; j < 3; j++) for (let i = 0; i < 3 - j; i++) for (let l = 0; l < (j < 2 ? 2 : 1); l++) add(this.prop('present', 'present', on + l * 1.5, (i - (2 - j) / 2) * 1.5, 2.5, { up: j * 1.42 - .05, ground: base, turn: (i * 7 + j * 3 + l * 5) % 5 * .13, colour: light([0xffffff, 0xffd24a, 0x9fe07a, 0x8fd0ff, 0xff9ad0][(i + 2 * j + 3 * l) % 5]) }))
    return list.length ? this.together(new Pile(list, { noise: kind === 'barrels' ? 'tin' : kind === 'churns' ? 'bell' : kind === 'presents' ? 'pop' : 'tok', drum: kind === 'bales', bounce: kind === 'bales' ? .5 : .4, party: kind === 'presents' })) : undefined
  }

  // ---- For the world.
  has(o: Stand) { return this.props.has(o) }
  /** The thing itself: it needs no double. */
  whole(o: Stand) {
    const { slot, matrix, colour } = this.props.get(o)!, a = new Actor(this.toys!, [slot], matrix, o.x, o.y, o.z)
    a.colour = colour; a.tall = o.high; a.wide = o.wide
    return a
  }
  /** What is far away is not drawn, and only what is near throws a shadow. */
  update(x: number, z: number) {
    if (this.frame++ % 12) return
    let near = Infinity
    for (const s of this.sites) {
      const d = Math.hypot(s.x - x, s.z - z) - s.reach, on = d < far
      near = Math.min(near, d)
      if (on !== s.shown) { s.shown = on; for (const slot of s.slots) this.toys!.show(slot, on) }
    }
    if (this.toys) this.toys.shade = near < 130
  }
  flush() { this.toys?.flush() }
  dispose() { this.toys?.dispose() }
}
const white: Colour = [1, 1, 1], v = new T.Vector3(), nowhere = new T.Matrix4().makeScale(0, 0, 0)
