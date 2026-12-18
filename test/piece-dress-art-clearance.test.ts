import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars } from '../src/cars'
import { runwayFraction } from '../src/airstrip'
import { courseTrack } from '../src/course-rules'
import { courseGenerations } from '../src/family-circuits'
import { makeDressArt } from '../src/piece-dress-art'
import type { SceneState } from '../src/replay'
import type { ArtContext, PieceArt, PieceSpec } from '../src/set-piece'
import type { Track } from '../src/types'

// Every dress tunnel and run keeps solid art out of the space a whole
// vehicle can reach. The limit is the verge, half the road width plus
// 1.19 m, which the race keeps the vehicle's outer side inside
// (src/race.ts:130-133). The sweep tests each 1 m slab of the corridor,
// 0.2-4.6 m above the road, against every triangle of both batches with a
// separating-axis test, so it misses neither thin bars nor wheels between
// samples, and is indifferent to which side a face points.
const floor = .2, ceiling = 4.6, slab = .5
const pieces = Object.values(courseGenerations).flatMap(({v5}) => v5 ? v5.pieces
  .filter(spec => spec.kind === 'dress' && (spec.profile === 'tunnel' || spec.profile === 'run'))
  .map(spec => ({track: courseTrack(v5), spec})) : [])
const day: ArtContext = {light: 'day', winter: false, prizes: 'none'}
const aurora: ArtContext = {light: 'aurora', winter: false, prizes: 'none'}

const scene = (distance: number, time: number, other: number) => {
  const player = {distance, car: cars[0]}
  return {player, time, racers: [player, {distance: other}]} as SceneState
}

// The fixed batch never moves, so the driven sweeps test the moving one.
function batches(art: PieceArt, moving = false) {
  const found: T.Mesh[] = []
  art.root.traverse(node => { if (node instanceof T.Mesh) found.push(node) })
  return found
    .filter(mesh => !moving || (mesh.geometry.attributes.position as T.BufferAttribute).usage === T.DynamicDrawUsage)
    .map(mesh => ({index: mesh.geometry.index!.array, position: mesh.geometry.attributes.position.array as Float32Array}))
}

function snapshot(art: PieceArt) {
  return batches(art).map(b => Array.from(b.position).join()).join('|')
}

// Akenine-Möller's triangle and box overlap test, box centred at the origin.
const u = [0, 0, 0], v = [0, 0, 0], w = [0, 0, 0]
function overlaps(h: readonly number[]) {
  const e = [[v[0]-u[0], v[1]-u[1], v[2]-u[2]], [w[0]-v[0], w[1]-v[1], w[2]-v[2]], [u[0]-w[0], u[1]-w[1], u[2]-w[2]]]
  for (let a = 0; a < 3; a++) {
    if (Math.min(u[a], v[a], w[a]) > h[a] || Math.max(u[a], v[a], w[a]) < -h[a]) return false
  }
  for (const edge of e) for (let a = 0; a < 3; a++) {
    // Axis: unit vector a crossed with the edge.
    const b = (a + 1) % 3, c = (a + 2) % 3
    const axis = [0, 0, 0]
    axis[b] = -edge[c]
    axis[c] = edge[b]
    const p = (q: number[]) => q[0]*axis[0] + q[1]*axis[1] + q[2]*axis[2]
    const r = h[0]*Math.abs(axis[0]) + h[1]*Math.abs(axis[1]) + h[2]*Math.abs(axis[2])
    const pu = p(u), pv = p(v), pw = p(w)
    if (Math.min(pu, pv, pw) > r || Math.max(pu, pv, pw) < -r) return false
  }
  const [a, b] = e
  const n = [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
  // A cut scaled to nothing leaves no surface to drive into.
  if (n[0]*n[0] + n[1]*n[1] + n[2]*n[2] < 1e-12) return false
  const d = n[0]*u[0] + n[1]*u[1] + n[2]*u[2]
  const r = h[0]*Math.abs(n[0]) + h[1]*Math.abs(n[1]) + h[2]*Math.abs(n[2])
  return Math.abs(d) <= r
}

class Corridor {
  readonly hits: string[] = []
  private readonly reach: number
  constructor(private track: Track, private spec: PieceSpec) {
    this.reach = track.width / 2 + 1.19
  }

  // Test the slab whose centre is s metres into the piece.
  sweep(art: PieceArt, s: number, label: string, moving = false) {
    const f = this.track.at(this.spec.start + s)
    assert.equal(runwayFraction(this.track, this.spec.start + s), 0, 'the verge widens on the runway')
    const R = f.right, flat = Math.hypot(f.forward.x, f.forward.z)
    const Fx = f.forward.x / flat, Fz = f.forward.z / flat, grade = f.forward.y / flat
    const P = f.position, reach = this.reach
    const half = [reach, (ceiling - floor) / 2, slab], lift = (ceiling + floor) / 2
    // Local frame: right, height above the graded road, along the road.
    const local = (q: number[], array: ArrayLike<number>, i: number) => {
      const dx = array[i] - P.x, dz = array[i+2] - P.z
      const along = dx*Fx + dz*Fz
      q[0] = dx*R.x + dz*R.z
      q[1] = array[i+1] - P.y - grade*along - lift
      q[2] = along
    }
    const bound = reach + 1 + slab
    for (const {index, position} of batches(art, moving)) {
      for (let t = 0; t < index.length; t += 3) {
        const a = index[t]*3, b = index[t+1]*3, c = index[t+2]*3
        // Cheap reject in plan before the exact test.
        const ax = position[a]-P.x, az = position[a+2]-P.z
        const bx = position[b]-P.x, bz = position[b+2]-P.z
        const cx = position[c]-P.x, cz = position[c+2]-P.z
        if (Math.min(ax, bx, cx) > bound || Math.max(ax, bx, cx) < -bound ||
          Math.min(az, bz, cz) > bound || Math.max(az, bz, cz) < -bound) continue
        local(u, position, a)
        local(v, position, b)
        local(w, position, c)
        if (overlaps(half)) {
          this.hits.push(`${this.spec.id} ${label} s ${s} lowest ${(Math.min(u[1], v[1], w[1]) + lift).toFixed(2)} m, lateral ${Math.min(Math.abs(u[0]), Math.abs(v[0]), Math.abs(w[0])).toFixed(2)} m`)
          return
        }
      }
    }
  }
}

for (const {track, spec} of pieces) test(`${spec.id} keeps the vehicle corridor clear in its driven shape`, () => {
  const corridor = new Corridor(track, spec)
  const builds = [day, aurora].map(ctx => ({ctx, art: makeDressArt(track, [spec], ctx)}))
  // The light only changes the build, never the motion. Sweep a second
  // light only when it builds different geometry.
  const lights = snapshot(builds[0].art) === snapshot(builds[1].art) ? builds.slice(0, 1) : builds
  for (const {ctx, art} of lights) {
    for (let s = -6; s <= spec.span + 6; s += 1) corridor.sweep(art, s, ctx.light + ' Motion off')
    for (const lap of [0, 1]) for (const lead of [0, 25]) for (let s = -6; s <= spec.span + 6; s += 1) {
      const d = track.length * lap + spec.start + s
      art.update(1/60, scene(d, 15 + s/40, d + lead), true)
      corridor.sweep(art, s, `${ctx.light} lap ${lap + 1} lead ${lead}`, true)
    }
  }
  assert.deepEqual(corridor.hits.slice(0, 12), [], corridor.hits.length + ' slabs blocked')
})
