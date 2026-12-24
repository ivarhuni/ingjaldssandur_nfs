import { extraRoom, vergeEdge } from './open-verges'
import { groundKinds, roughPlan, type Toy } from './rough-plan'
import type { Track } from './types'

// The shape of the heath: frost mounds, whoops, ditches, turf ramps, hollows, and
// the old turf bank at its outer edge that leans a car back towards the road. It
// is part of the land itself (terrain-height.ts adds it), so the picture, the
// grass, the dust and the wheels all stand on the same ground, on every computer.

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const hash = (x: number, z: number, seed: number) => {
  let h = Math.imul(x, 10941937) ^ Math.imul(z, 7033033) ^ Math.imul(seed, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 13), 374761393)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** The turf bank at the outer edge: how far in from the edge it starts to rise, how high it is, and how far it falls behind. */
export const edgeBank = { foot: 9, height: 2, back: 5 } as const

interface Shape { readonly toy: Toy, readonly x: number, readonly z: number, readonly fx: number, readonly fz: number, readonly reach: number }
interface Rim { readonly x: number, readonly z: number, readonly dx: number, readonly dz: number, readonly long: number, readonly ox: number, readonly oz: number, readonly from: number, readonly to: number }

// Metres to add at u metres along and v metres right of the middle of a thing.
function form(t: Toy, u: number, v: number) {
  const hl = t.length / 2, hw = t.width / 2
  switch (t.kind) {
    case 'whoop': {
      if (Math.abs(u) >= hl || Math.abs(v) >= hw) return 0
      return t.size * .5 * (1 + Math.cos(Math.PI * u / hl)) * smooth(0, 2.6, hw - Math.abs(v))
    }
    case 'ramp': {
      // Rises ever faster to its lip, then breaks off. Grown over: the flanks slope down into the grass.
      const side = smooth(-1.9, .1, hw - Math.abs(v))
      if (u <= -hl || !side) return 0
      const face = u <= hl ? ((u + hl) / t.length) ** 1.55 : 1 - smooth(0, 1.05, u - hl)
      return t.size * face * side
    }
    case 'ditch': {
      const ends = smooth(0, 3.4, hw - Math.abs(v)), a = Math.abs(u)
      if (!ends) return 0
      // The turf that was dug out lies along the near lip and throws a car over by itself.
      const lip = u < 0 ? .42 * smooth(-hl - 4.4, -hl - .3, u) * smooth(hl - .1, hl + .3, a) : .16 * smooth(hl + 1.8, hl + .3, u) * smooth(hl - .1, hl + .3, a)
      return ends * (lip - t.size * smooth(hl, hl - .85, a))
    }
    case 'hollow': {
      const d = (u / hl) ** 2 + (v / hw) ** 2
      return d >= 1 ? 0 : -t.size * (1 - d) ** 2
    }
    case 'hummocks': {
      if (Math.abs(u) >= hl || Math.abs(v) >= hw) return 0
      const pitch = 3.05, i0 = Math.floor(u / pitch), j0 = Math.floor(v / pitch)
      let y = 0
      for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
        const a = hash(i, j, t.id), b = hash(j, i, t.id + 91), c = hash(i + 57, j, t.id + 7)
        const x = (i + .5 + .5 * (a - .5) + .25 * (j & 1)) * pitch, z = (j + .5 + .5 * (b - .5)) * pitch, r = 1.25 + .6 * c
        const d = ((u - x) ** 2 + (v - z) ** 2) / (r * r)
        if (d < 1) y = Math.max(y, (.55 + .45 * a) * (1 - d) ** 1.4)
      }
      return t.size * y * smooth(0, 2.5, Math.min(hl - Math.abs(u), hw - Math.abs(v)))
    }
  }
  return 0
}

const cell = 16
export class RoughGround {
  private readonly shapes = new Map<number, Shape[]>()
  private readonly rims = new Map<number, Rim[]>()
  private readonly key = (i: number, j: number) => i * 8192 + j

  constructor(track: Track) {
    for (const toy of roughPlan(track, false).toys) {
      if (!groundKinds.has(toy.kind)) continue
      const { position: p, forward: f, right: r } = track.at(toy.s)
      const flat = Math.hypot(f.x, f.z), c = Math.cos(toy.yaw), s = Math.sin(toy.yaw)
      const fx = (f.x / flat) * c + r.x * s, fz = (f.z / flat) * c + r.z * s
      const shape = { toy, x: p.x + r.x * toy.x, z: p.z + r.z * toy.x, fx, fz, reach: Math.hypot(toy.length / 2 + 4.5, toy.width / 2 + 2) }
      this.put(this.shapes, shape, shape.x - shape.reach, shape.x + shape.reach, shape.z - shape.reach, shape.z + shape.reach)
    }
    const n = Math.floor(track.length / 4), step = track.length / n
    for (const side of [-1, 1] as const) {
      let last: { x: number, z: number, h: number } | undefined
      for (let i = 0; i <= n; i++) {
        const s = i * step, room = extraRoom(track, s, side)
        if (room < 5) { last = undefined; continue }
        const { position: p, right: r } = track.at(s), o = side * vergeEdge(track, s, side)
        const next = { x: p.x + r.x * o, z: p.z + r.z * o, h: smooth(5, 13, room) * (.82 + .18 * Math.sin(s / 23 + side)) }
        if (last) {
          const dx = next.x - last.x, dz = next.z - last.z, long = Math.hypot(dx, dz) || 1
          // Outwards from the road, square to the edge itself.
          const ox = -side * dz / long, oz = side * dx / long
          const rim = { x: last.x, z: last.z, dx: dx / long, dz: dz / long, long, ox, oz, from: last.h, to: next.h }
          const far = edgeBank.foot + 1
          this.put(this.rims, rim, Math.min(last.x, next.x) - far, Math.max(last.x, next.x) + far, Math.min(last.z, next.z) - far, Math.max(last.z, next.z) + far)
        }
        last = next
      }
    }
  }

  private put<T>(into: Map<number, T[]>, thing: T, x0: number, x1: number, z0: number, z1: number) {
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) {
      const k = this.key(i, j), list = into.get(k)
      if (list) list.push(thing)
      else into.set(k, [thing])
    }
  }

  /** Metres the heath stands above (or lies below) the plain land. */
  lift(x: number, z: number) {
    const k = this.key(Math.floor(x / cell), Math.floor(z / cell)), shapes = this.shapes.get(k), rims = this.rims.get(k)
    let y = 0
    if (shapes) for (const { toy, x: cx, z: cz, fx, fz, reach } of shapes) {
      const dx = x - cx, dz = z - cz
      if (dx * dx + dz * dz > reach * reach) continue
      const h = form(toy, dx * fx + dz * fz, -dx * fz + dz * fx)
      if (Math.abs(h) > Math.abs(y)) y = h
    }
    if (rims) {
      let near = Infinity, out = 0, high = 0
      for (const { x: ax, z: az, dx, dz, long, ox, oz, from, to } of rims) {
        const px = x - ax, pz = z - az, t = clamp(px * dx + pz * dz, 0, long)
        const qx = px - dx * t, qz = pz - dz * t, d = qx * qx + qz * qz
        if (d >= near) continue
        near = d; out = qx * ox + qz * oz; high = from + (to - from) * t / long
      }
      const d = Math.sqrt(near)
      // A gentle foot, a steep upper half, a rounded crest just outside the way of a car, a quicker fall behind.
      const bank = out <= 0 ? (1 - Math.min(1, d / edgeBank.foot)) ** 1.6 : 1 - smooth(.6, edgeBank.back, d)
      y += edgeBank.height * high * bank
    }
    return y
  }

  /** Grid the ground needs in the 16 m cell round this point: .5, 1, 2 or nothing special. */
  grid(x: number, z: number) {
    const k = this.key(Math.floor(x / cell), Math.floor(z / cell)), shapes = this.shapes.get(k)
    let fine = this.rims.has(k) ? 2 : Infinity
    if (shapes) for (const { toy } of shapes) fine = Math.min(fine, toy.kind === 'ramp' || toy.kind === 'ditch' ? .5 : toy.kind === 'hollow' ? 2 : 1)
    return fine
  }
}

const grounds = new WeakMap<Track['at'], RoughGround>()
/** The heath of a course that has one. */
export function roughGround(track: Track): RoughGround | undefined {
  if (!track.openSides) return
  let known = grounds.get(track.at)
  if (!known) grounds.set(track.at, known = new RoughGround(track))
  return known
}
