import * as T from 'three'
import { quietFlock } from '../item-quiet'
import { raceStunts } from '../race-stunts'
import { roughPlan } from '../rough-plan'
import { coursePieces } from '../set-piece-director'
import type { terrainFor } from '../terrain-height'
import type { Track } from '../types'
import { coatRow, sheepCoat } from './coats'
import { lots, type Home, type Land } from './flock'

// Where the flocks of a course keep. The few that the farms put out stay where
// they are, since photographs and the quiet zones count on them. Others graze
// further in, never on the road and never close beside it.

export type Terrain = ReturnType<typeof terrainFor>
export interface FoldPlan { homes: Home[]; seed: number }

/** Metres of empty grass between the road's edge and the nearest sheep that this puts out. */
export const verge = 6

// The painted grass of winter and of the lower graphics steps: tall, but nothing to walk round.
const cards = new Set(['Sedge and meadow grasses', 'Fescue on cut banks'])
/** Everything that stands on the ground, in squares of four metres. */
export class Obstacles {
  private readonly taken = new Set<number>()
  private key(x: number, z: number) { return Math.floor(x / 4) * 65536 + Math.floor(z / 4) }
  constructor(roots: readonly T.Object3D[] = [], land?: Pick<Terrain, 'height'>) {
    const at = new T.Matrix4(), box = new T.Box3(), part = new T.Box3()
    for (const root of roots) {
      root.updateMatrixWorld()
      root.traverse(o => {
        if (!(o instanceof T.Mesh) || o.name === quietFlock || cards.has(o.name) || !o.geometry?.attributes.position) return
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
        const own = o.geometry.boundingBox!
        if (o instanceof T.InstancedMesh) {
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, at)
            box.copy(own).applyMatrix4(at.premultiply(o.matrixWorld))
            this.add(box, land)
          }
        } else {
          part.copy(own).applyMatrix4(o.matrixWorld)
          // The ground itself, the road, and all that is one mesh for the whole valley.
          if (part.max.x - part.min.x < 26 && part.max.z - part.min.z < 26) this.add(part, land)
        }
      })
    }
  }
  private add(box: T.Box3, land?: Pick<Terrain, 'height'>) {
    const x = (box.min.x + box.max.x) / 2, z = (box.min.z + box.max.z) / 2
    if (!Number.isFinite(x + z) || box.max.y - box.min.y < .45 || box.max.x - box.min.x > 70) return
    // A tuft is no obstacle, and neither is a kite.
    if (land && (box.max.y < land.height(x, z) + .5 || box.min.y > land.height(x, z) + 3)) return
    for (let a = box.min.x - .6; a <= box.max.x + 4.6; a += 4) for (let b = box.min.z - .6; b <= box.max.z + 4.6; b += 4)
      this.taken.add(this.key(Math.min(a, box.max.x + .6), Math.min(b, box.max.z + .6)))
  }
  /** What a car plays with in the grass: gates, bales, mud, ditches. Nobody grazes on it. */
  toys(track: Track, winter: boolean) {
    for (const t of roughPlan(track, winter).toys) {
      if (t.kind === 'shoe' || t.kind === 'flowers' || t.kind === 'hollow') continue
      const { position: p, forward: f, right: r } = track.at(t.s), flat = Math.hypot(f.x, f.z) || 1, c = Math.cos(t.yaw), s = Math.sin(t.yaw)
      const fx = f.x / flat * c + r.x * s, fz = f.z / flat * c + r.z * s, x = p.x + r.x * t.x, z = p.z + r.z * t.x, hl = t.length / 2 + .8, hw = t.width / 2 + .8
      for (let u = -hl; ; u = Math.min(hl, u + 3)) {
        for (let v = -hw; ; v = Math.min(hw, v + 3)) {
          this.taken.add(this.key(x + fx * u - fz * v, z + fz * u + fx * v))
          if (v >= hw) break
        }
        if (u >= hl) break
      }
    }
    return this
  }
  at(x: number, z: number) { return this.taken.has(this.key(x, z)) }
  get size() { return this.taken.size }
}

export function pastureLand(terrain: Terrain, footing: Land['height'], obstacles = new Obstacles()): Land {
  return {
    height: footing,
    roadEdge: (x, z) => terrain.roadEdge(x, z),
    open(x, z) {
      if (terrain.roadEdge(x, z) < 2 || obstacles.at(x, z) || terrain.inYard(x, z, 2)) return false
      const y = terrain.height(x, z)
      if (y < .8 || terrain.wet(x, z, y)) return false
      return Math.hypot(terrain.height(x + 1.5, z) - y, terrain.height(x, z + 1.5) - y) < .62
    },
  }
}

/** Every sheep the farms put out, from the scene. */
export function posted(root: T.Object3D) {
  const out: { x: number; z: number; yaw: number }[] = [], at = new T.Matrix4()
  root.updateMatrixWorld(true)
  root.traverse(o => {
    if (o.name !== quietFlock || !(o instanceof T.InstancedMesh)) return
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, at)
      const e = at.premultiply(o.matrixWorld).elements
      out.push({ x: e[12], z: e[14], yaw: Math.atan2(e[8], e[10]) })
    }
  })
  return out
}

function ewe(x: number, z: number, yaw: number, random: () => number, ram = false): Home {
  // Most ewes of the breed carry horns, the rest are polled.
  const coat = [...coatRow(sheepCoat(random())), ram ? 2 : random() < .62 ? 1 : 0]
  return { x, z, yaw, size: ram ? 1.32 : 1.1 + .16 * random(), coat }
}
function lambOf(homes: Home[], mother: number, random: () => number) {
  const m = homes[mother], a = 2 * Math.PI * random()
  // A lamb is often another colour than its mother.
  const coat = random() < .55 ? [...m.coat.length ? Array.from(m.coat) : [], 0] : [...coatRow(sheepCoat(random())), 0]
  coat[16] = 0
  homes.push({ x: m.x + Math.sin(a) * 1.2, z: m.z + Math.cos(a) * 1.2, yaw: 2 * Math.PI * random(), size: .6 + .14 * random(), coat: coat.slice(0, 17), lamb: true, mother })
}

// They go about as a ewe with her lambs, two as often as one.
function family(homes: Home[], random: () => number) {
  for (let k = 0, n = homes.length; k < n; k++) for (let twins = [0, 1, 1, 2, 2][Math.floor(random() * 5)]; twins > 0; twins--) lambOf(homes, k, random)
}

export interface Wish { more: boolean; lambs: boolean }

export function foldsOf(track: Track, terrain: Terrain, land: Land, farm: T.Object3D | undefined, wish: Wish): FoldPlan[] {
  const folds: FoldPlan[] = [], random = lots(track.seed * 31 + 7)
  const single = farm ? posted(farm) : [], seen = new Set<number>()
  single.forEach((_, i) => {
    if (seen.has(i)) return
    const group = [i]
    seen.add(i)
    for (let k = 0; k < group.length; k++) single.forEach((o, j) => {
      if (!seen.has(j) && Math.hypot(o.x - single[group[k]].x, o.z - single[group[k]].z) < 24) { seen.add(j); group.push(j) }
    })
    const homes = group.map((j, k) => ewe(single[j].x, single[j].z, single[j].yaw, random, k === 3))
    if (wish.lambs) family(homes, random)
    folds.push({ homes, seed: Math.floor(random() * 1e6) })
  })
  const far = (x: number, z: number, metres: number) => folds.every(f => f.homes.every(h => Math.hypot(h.x - x, h.z - z) > metres))
  if (wish.more) {
    const n = Math.round(track.length / 270)
    for (let i = 0; i < n; i++) for (let tries = 0; tries < 14; tries++) {
      const d = (i + random()) * track.length / n, side = random() < .5 ? -1 : 1, { position, right } = track.at(d)
      const off = side * (track.width / 2 + 9 + 42 * random() ** 1.9), cx = position.x + right.x * off, cz = position.z + right.z * off
      if (!land.open(cx, cz) || !far(cx, cz, 55)) continue
      const homes: Home[] = [], count = 3 + Math.floor(random() * 4), yaw = random() * 6.28
      for (let k = 0; k < count * 6 && homes.length < count; k++) {
        const a = random() * 6.28, r = 1.5 + 8.5 * Math.sqrt(random()), x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r
        if (!land.open(x, z) || land.roadEdge(x, z) < verge + 1.5 || homes.some(h => Math.hypot(h.x - x, h.z - z) < 3.4)) continue
        // Sheep on a hillside mostly face the same way.
        homes.push(ewe(x, z, yaw + (random() - .5) * 2.6, random, !homes.length && random() < .3))
      }
      if (homes.length < 3) continue
      if (wish.lambs) family(homes, random)
      folds.push({ homes, seed: Math.floor(random() * 1e6) })
      break
    }
  }
  return folds
}

/** Whether a place along the course is plain road: no ramp, loop, ford or fork near it, nor the start. */
export function featureless(track: Track) {
  const busy = [...coursePieces(track).map(p => [p.start - 40, p.start + p.span + 25]), ...raceStunts(track).forks.map(f => [f.start - 20, f.end + 20])]
  return (d: number) => d > 130 && d < track.length - 60 && busy.every(([from, to]) => d < from || d > to)
}
