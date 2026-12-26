import * as T from 'three'
import type { ActName, Stand } from './crash-acts'
import { parapet } from './bridge-parapet'
import { bridge, deckHalfLength } from './descent'
import { road624 } from './road-624'
import { solid, type Solid, type Solids } from './crash-shapes'
import type { Stuff } from './crash-sound'
import { farmSheet, type Level } from './farm-models'
import type { Told } from './farm-things'
import type { FenceTold } from './farm-netting'
import { parcels } from './farm-parcels'

// Goes round the whole valley once, behind the loading card, and writes down
// everything a car can run into: what it is, how it stands, what it weighs and
// what it does about it. Nothing in the valley is only a picture.

export interface Kind {
  stuff: Stuff
  /** Kilograms, or as many as are fun. */ weight: number
  acts: readonly ActName[]
  round?: boolean
  /** Rooted: the car goes round it, not through it. */ mast?: boolean
  /** Metres its solid shape is made smaller on every side. */ slim?: number
  /** Bends aside in its own shader (tree-sway.ts), and holds a car up. */ grows?: boolean
}
/** The catalogue, by the name of the model. */
export const kinds: Readonly<Record<string, Kind>> = {
  tank: { stuff: 'steel', weight: 700, round: true, acts: ['tumble'] },
  trailer: { stuff: 'steel', weight: 700, acts: ['burst', 'tumble'] },
  sacks: { stuff: 'hay', weight: 260, acts: ['burst'] },
  tyres: { stuff: 'rubber', weight: 90, acts: ['burst', 'tumble'] },
  barrel: { stuff: 'tin', weight: 60, round: true, acts: ['tumble'] },
  churns: { stuff: 'tin', weight: 60, acts: ['burst', 'tumble'] },
  kennel: { stuff: 'wood', weight: 45, acts: ['burst', 'tumble'] },
  bicycle: { stuff: 'steel', weight: 15, acts: ['tumble'] },
  ball: { stuff: 'rubber', weight: 1, round: true, acts: ['tumble'] },
  toy: { stuff: 'steel', weight: 4, acts: ['tumble'] },
  barrow: { stuff: 'tin', weight: 25, acts: ['tumble'] },
  tools: { stuff: 'steel', weight: 12, acts: ['burst', 'tumble'] },
  driftwood: { stuff: 'wood', weight: 130, acts: ['burst', 'tumble'] },
  rake: { stuff: 'steel', weight: 320, acts: ['burst'] },
  washing: { stuff: 'cloth', weight: 30, acts: ['rubber'] },
  pole: { stuff: 'wood', weight: 9000, round: true, mast: true, acts: ['rubber'] },
  yardlamp: { stuff: 'steel', weight: 9000, round: true, mast: true, acts: ['rubber'] },
  flagpole: { stuff: 'steel', weight: 9000, round: true, mast: true, acts: ['rubber'] },
  postbox: { stuff: 'paper', weight: 20, round: true, acts: ['tumble', 'rubber'] },
  gate: { stuff: 'steel', weight: 60, acts: ['tumble', 'burst'] },
  post: { stuff: 'wood', weight: 14, round: true, acts: ['rubber', 'tumble'] },
  strainer: { stuff: 'wood', weight: 60, round: true, acts: ['timber', 'rubber'] },
  cairn: { stuff: 'stone', weight: 420, round: true, acts: ['burst'] },
  feeder: { stuff: 'steel', weight: 200, round: true, acts: ['tumble', 'burst'] },
  boat: { stuff: 'wood', weight: 420, acts: ['burst'] },
  bench: { stuff: 'wood', weight: 35, acts: ['burst', 'tumble'] },
  boots: { stuff: 'rubber', weight: 3, acts: ['tumble'] },
  pots: { stuff: 'stone', weight: 8, acts: ['burst'] },
  marker: { stuff: 'wood', weight: 4, round: true, acts: ['rubber'] },
  bale: { stuff: 'hay', weight: 210, acts: ['poof', 'tumble'] },
  tree: { stuff: 'hay', weight: 9000, round: true, acts: ['rubber'] },
  grove: { stuff: 'hay', weight: 9000, round: true, acts: [], grows: true },
  hedge: { stuff: 'hay', weight: 40, acts: ['rubber'] },
  // Beside the road in Free Roam (crash-sites.ts). A pile comes down together (crash-sets.ts).
  roundbale: { stuff: 'hay', weight: 60, acts: ['tumble'] },
  churn: { stuff: 'tin', weight: 30, round: true, acts: ['tumble'] },
  present: { stuff: 'paper', weight: 10, acts: ['tumble'] },
  drum: { stuff: 'tin', weight: 40, round: true, acts: ['tumble'] },
  cone: { stuff: 'rubber', weight: 6, round: true, acts: ['tumble'] },
}

/** Hides one thing in a melted yard, by folding its corners together, and puts it back. */
class Melted {
  private was: (readonly [T.BufferAttribute, number, ArrayLike<number>])[] | undefined
  constructor(private readonly lod: T.LOD, private readonly told: Told) {}
  show(on: boolean) {
    if (on) {
      if (!this.was) return
      for (const [index, first, values] of this.was) { (index.array as Uint16Array).set(values, first); index.addUpdateRange(first, values.length); index.needsUpdate = true }
      this.was = undefined
    } else if (!this.was) {
      this.was = this.told.spans.map(([level, first, count]) => {
        const index = (this.lod.levels[level].object as T.Mesh).geometry.index!, array = index.array as Uint16Array, values = array.slice(first, first + count)
        array.fill(0, first, first + count)
        index.addUpdateRange(first, count)
        index.needsUpdate = true
        return [index, first, values] as const
      })
    }
  }
}

export interface Bounds { low: readonly [number, number, number], high: readonly [number, number, number] }
const known = new Map<string, { all: Bounds, below: Bounds }>()
/** The size of a model, whole and as far up as a car reaches. */
function boundsOf(id: string, groups: readonly string[]) {
  const name = id + groups.join()
  let b = known.get(name)
  if (!b) {
    const box = () => ({ low: [Infinity, Infinity, Infinity] as [number, number, number], high: [-Infinity, -Infinity, -Infinity] as [number, number, number] })
    const all = box(), below = box()
    for (const group of ['', ...groups]) {
      const p = farmSheet(id, 0, group)?.position
      if (p) for (let i = 0; i < p.length; i += 3) for (const [to, takes] of [[all, true], [below, p[i + 1] < 1.35 && p[i + 1] > -.1]] as const) if (takes) for (let k = 0; k < 3; k++) { to.low[k] = Math.min(to.low[k], p[i + k]); to.high[k] = Math.max(to.high[k], p[i + k]) }
    }
    if (!(below.high[0] > below.low[0])) Object.assign(below, all)
    known.set(name, b = { all, below })
  }
  return b
}

const v = new T.Vector3(), e = new T.Vector3()
export interface FenceSpan { fence: Fence, i: number, /** Its corners in the netting. */ first: number, each: number, bands: number, a: { x: number, y: number, z: number }, b: { x: number, y: number, z: number }, solid: Solid, gate?: Stand, down: boolean }
export interface Fence { told: FenceTold, lod: T.LOD, posts: (Stand | undefined)[], spans: FenceSpan[], garden: boolean, original: Float32Array }
export interface Building { id: string, /** What is drawn; none for a house of the plain farms of Low, and for the church. */ lod?: T.LOD, x: number, y: number, z: number, yaw: number, /** Metres to its ridge. */ top: number, solids: Solid[], hits: number, busy: boolean }

export interface Told2 { stands: Stand[], fences: Fence[], buildings: Building[], /** The solid's number tells which of these it is. */ of: (Stand | FenceSpan | Building)[] }

export function stand(all: Told2, solids: Solids, name: string, matrix: T.Matrix4, box: { all: Bounds, below: Bounds }, tone: number, scenery: (shown: boolean) => void, shapes: readonly string[]): Stand {
  const kind = kinds[name], { elements: m } = matrix, sx = Math.hypot(m[0], m[1], m[2]), sy = Math.hypot(m[4], m[5], m[6]), sz = Math.hypot(m[8], m[9], m[10]), yaw = Math.atan2(-m[2], m[0])
  const { low, high } = box.below, x0 = (low[0] + high[0]) / 2, z0 = (low[2] + high[2]) / 2
  v.set(x0, 0, z0).applyMatrix4(matrix)
  const hx = Math.max(.05, (high[0] - low[0]) / 2 * sx), hz = Math.max(.05, (high[2] - low[2]) / 2 * sz), y = m[13], id = all.of.length
  const s: Stand = {
    id, name, matrix, x: m[12], y, z: m[14], yaw, high: Math.max(.2, box.all.high[1] * sy), wide: Math.max(.1, Math.hypot(hx, hz) * .8), tone, stuff: kind.stuff, weight: kind.weight, acts: kind.acts,
    solid: solids.add(solid(id, v.x, v.z, yaw, kind.round ? Math.max(hx, hz) : hx, hz, y + Math.max(-.2, box.all.low[1] * sy), y + Math.max(.2, box.all.high[1] * sy), kind.round)),
    shapes, scenery, busy: false, hits: 0,
  }
  all.stands.push(s)
  all.of.push(s)
  return s
}

/** Writes one instance and tells the card about that one alone. */
export function put(mesh: T.InstancedMesh, i: number, matrix: T.Matrix4) {
  matrix.toArray(mesh.instanceMatrix.array, i * 16)
  mesh.instanceMatrix.addUpdateRange(i * 16, 16)
  mesh.instanceMatrix.needsUpdate = true
}

const lone = (hx: number, hy: number, hz: number, y = 0): { all: Bounds, below: Bounds } => { const b: Bounds = { low: [-hx, y, -hz], high: [hx, y + hy, hz] }; return { all: b, below: b } }

/** Everything that stands in a scene. Its world matrices must be right. */
export function inventory(scene: T.Object3D, solids: Solids): Told2 {
  const all: Told2 = { stands: [], fences: [], buildings: [], of: [] }
  scene.traverse(o => {
    const { things, fence, model, rolls, standing, trees } = o.userData as { things?: Told[], fence?: FenceTold, model?: string, rolls?: unknown, standing?: unknown, trees?: readonly { x: number, y: number, z: number, foot: number, high: number }[] }
    for (const { x, y, z, foot, high } of trees ?? []) stand(all, solids, 'grove', new T.Matrix4().makeTranslation(x, y, z), lone(foot, high, foot), 1, () => {}, [])
    if (things) {
      const lod = o as T.LOD, mine = things.map(t => {
        if (!kinds[t.id]) return
        const melted = new Melted(lod, t)
        return stand(all, solids, t.id, new T.Matrix4().multiplyMatrices(lod.matrixWorld, t.at), boundsOf(t.id, t.groups), t.tone, shown => melted.show(shown), [t.id + t.groups.map(g => '+' + g).join('')])
      })
      if (fence) {
        const f: Fence = { told: fence, lod, posts: [], spans: [], garden: fence.garden, original: new Float32Array(fence.net.getAttribute('position').array) }
        const gates: (Stand | undefined)[] = [], hung = fence.posts.filter((p, i) => i && !p.gate).length, bands = fence.garden ? 1 : 2, each = f.original.length / 3 / Math.max(1, hung) / bands
        let first = 0
        fence.owner.forEach((k, i) => { const s = mine[i]; if (!s) return; if (s.name === 'gate') gates[k] = s; else f.posts[k] ??= s })
        fence.posts.forEach((b, i) => {
          if (!i) return
          const a = fence.posts[i - 1], long = Math.hypot(b.x - a.x, b.z - a.z)
          // The gate is a thing of its own; between other posts hangs the netting.
          if (b.gate) return
          const id = all.of.length, high = fence.garden ? .56 : 1.1
          const span: FenceSpan = { fence: f, i, first, each, bands, a, b, down: false, solid: solids.add(solid(id, (a.x + b.x) / 2, (a.z + b.z) / 2, Math.atan2(-(b.z - a.z), b.x - a.x), long / 2 - .1, .05, Math.min(a.y, b.y), Math.max(a.y, b.y) + high)) }
          first += each * bands
          f.spans.push(span)
          all.of.push(span)
        })
        all.fences.push(f)
      }
    } else if (model) {
      const lod = o as T.LOD
      v.setFromMatrixPosition(lod.matrixWorld)
      const m = lod.matrixWorld.elements, yaw = Math.atan2(-m[2], m[0])
      const top = boundsOf(model, []).all.high[1], b: Building = { id: model, lod, x: v.x, y: v.y, z: v.z, yaw, top, solids: [], hits: 0, busy: false }, id = all.of.length
      all.of.push(b)
      for (const [x, z, hx, hz] of footprint(model)) {
        e.set(x, 0, z).applyMatrix4(lod.matrixWorld)
        b.solids.push(solids.add(solid(id, e.x, e.z, yaw, hx, hz, v.y - 3, v.y + top)))
      }
      all.buildings.push(b)
    } else if (rolls && (o as T.InstancedMesh).isInstancedMesh) {
      // The plain bales below High (farm-bales.ts). On High they fly and burst by themselves (field-bales.ts).
      const mesh = o as T.InstancedMesh
      mesh.frustumCulled = false
      for (let i = 0; i < mesh.count; i++) {
        const at = new T.Matrix4(); mesh.getMatrixAt(i, at)
        at.premultiply(mesh.matrixWorld)
        instanced(all, solids, 'bale', mesh, i, at, lone(.62, 1.2, .6, -.03))
      }
    } else if (standing && o.name === 'Road markers') {
      const mesh = o as T.InstancedMesh
      mesh.frustumCulled = false
      for (let i = 0; i < mesh.count; i++) {
        const at = new T.Matrix4(); mesh.getMatrixAt(i, at)
        at.premultiply(mesh.matrixWorld)
        instanced(all, solids, 'marker', mesh, i, at, lone(.05, 1.1, .05))
      }
    } else if (o.name === 'Farms · Hraun shelterbelt' || o.name === 'Sæból | garden hedge') {
      const mesh = o as T.InstancedMesh, hedge = o.name !== 'Farms · Hraun shelterbelt'
      mesh.frustumCulled = false
      for (let i = 0; i < mesh.count; i++) {
        const at = new T.Matrix4(); mesh.getMatrixAt(i, at)
        at.premultiply(mesh.matrixWorld)
        const r = hedge ? .28 : .05
        instanced(all, solids, hedge ? 'hedge' : 'tree', mesh, i, at, lone(r, .95, r))
      }
    }
  })
  return all
}

/** Something that is one of many in one mesh: it plays its own part, and needs no double. */
export const instances = new WeakMap<Stand, { mesh: T.InstancedMesh, i: number, inverse: T.Matrix4 }>()
function instanced(all: Told2, solids: Solids, name: string, mesh: T.InstancedMesh, i: number, at: T.Matrix4, box: { all: Bounds, below: Bounds }) {
  const s = stand(all, solids, name, at, box, 1, () => {}, [])
  const own = new T.Matrix4(); mesh.getMatrixAt(i, own)
  instances.set(s, { mesh, i, inverse: new T.Matrix4().copy(mesh.matrixWorld).invert() })
  s.scenery = shown => { if (shown) put(mesh, i, own) }
  return s
}

/** The houses that are no models: all of them in Low, and the church. They only throw a car back. */
export function plainHouses(all: Told2, solids: Solids, track: { lat: number, lon: number }, ground: (x: number, z: number) => number) {
  for (const [type, lat, lon, bearing, w, d, , dx = 0, dz = 0] of parcels) {
    if (type === 'cellar' || type === 'walls' || type === 'footing') continue
    const yaw = (180 - bearing) * Math.PI / 180, c = Math.cos(yaw), s = Math.sin(yaw), x = (lon - track.lon) * 45400 + c * dx + s * dz, z = (track.lat - lat) * 111500 - s * dx + c * dz
    if (all.buildings.some(b => Math.hypot(b.x - x, b.z - z) < 4)) continue
    const id = all.of.length, y = ground(x, z), b: Building = { id: type, x, y, z, yaw, top: type === 'church' ? 9 : 5, solids: [solids.add(solid(id, x, z, yaw, w / 2, d / 2, y - 3, y + 6))], hits: 0, busy: false }
    all.of.push(b)
    all.buildings.push(b)
  }
}

/** The two parapets of the bridge over Áin. They reach down to the river, so that nobody comes up under them from the side. */
export function bridgeWalls(all: Told2, solids: Solids) {
  const { position: p, right: r } = road624.at(bridge), yaw = Math.atan2(-r.z, r.x), id = all.of.length
  const b: Building = { id: 'bridge', x: p.x, y: p.y, z: p.z, yaw, top: parapet.high, solids: [], hits: 0, busy: false }
  for (const side of [-1, 1]) {
    const x = side * (parapet.inner + parapet.thick / 2)
    b.solids.push(solids.add(solid(id, p.x + r.x * x, p.z + r.z * x, yaw, parapet.thick / 2, deckHalfLength, p.y - 9, p.y + parapet.high)))
  }
  all.of.push(b)
  all.buildings.push(b)
  return b
}

const plans = new Map<string, [x: number, z: number, hx: number, hz: number][]>()
const cell = .25
/** The true outline of a building where a car meets it, as a few oblongs: x, z of the middle and half sizes. */
export function footprint(id: string) {
  let plan = plans.get(id)
  if (plan) return plan
  const sheet = farmSheet(id, 1 as Level) ?? farmSheet(id, 0)
  plans.set(id, plan = [])
  if (!sheet) return plan
  const { position: p, index } = sheet
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]) }
  const w = Math.ceil((x1 - x0) / cell) + 3, d = Math.ceil((z1 - z0) / cell) + 3, grid = new Uint8Array(w * d)
  x0 -= cell; z0 -= cell
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2]
    if (Math.max(p[a + 1], p[b + 1], p[c + 1]) < .55 || Math.min(p[a + 1], p[b + 1], p[c + 1]) > 1.5) continue
    const n = Math.min(80, 1 + Math.ceil(Math.max(Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]), Math.hypot(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2])) / .2))
    for (let s = 0; s <= n; s++) for (let t = 0; t <= n - s; t++) {
      const u = s / n, k = t / n, y = p[a + 1] + (p[b + 1] - p[a + 1]) * u + (p[c + 1] - p[a + 1]) * k
      if (y < .5 || y > 1.5) continue
      const x = p[a] + (p[b] - p[a]) * u + (p[c] - p[a]) * k, z = p[a + 2] + (p[b + 2] - p[a + 2]) * u + (p[c + 2] - p[a + 2]) * k
      grid[Math.floor((x - x0) / cell) + w * Math.floor((z - z0) / cell)] = 1
    }
  }
  // What one cannot reach from outside is the house.
  const line = [0]
  grid[0] = 2
  while (line.length) {
    const at = line.pop()!, i = at % w, j = (at - i) / w
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (a >= 0 && b >= 0 && a < w && b < d && !grid[a + w * b]) { grid[a + w * b] = 2; line.push(a + w * b) }
  }
  let left = 0
  for (let i = 0; i < grid.length; i++) { grid[i] = grid[i] === 2 ? 0 : 1; left += grid[i] }
  const whole = left
  // Two halves of one sheep house, each open towards the other.
  if (id.startsWith('brekka-sheep')) { plan.push([x0 + w * cell / 2, z0 + d * cell / 2, (w / 2 - 1.5) * cell, (d / 2 - 1.5) * cell]); return plan }
  // The largest oblong of what is left, again and again.
  const height = new Int32Array(w)
  while (plan.length < 9 && left > whole * .02) {
    let best = 0, box: [number, number, number, number] | undefined
    height.fill(0)
    for (let j = 0; j < d; j++) {
      for (let i = 0; i < w; i++) height[i] = grid[i + w * j] ? height[i] + 1 : 0
      const stack: number[] = []
      for (let i = 0; i <= w; i++) {
        const h = i < w ? height[i] : 0
        while (stack.length && height[stack.at(-1)!] >= h) {
          const top = height[stack.pop()!], from = stack.length ? stack.at(-1)! + 1 : 0
          if (top * (i - from) > best) { best = top * (i - from); box = [from, j - top + 1, i, j + 1] }
        }
        stack.push(i)
      }
    }
    if (!box || best < 4) break
    const [a, b, c, e_] = box
    for (let j = b; j < e_; j++) for (let i = a; i < c; i++) grid[i + w * j] = 0
    left -= best
    plan.push([x0 + (a + c) / 2 * cell, z0 + (b + e_) / 2 * cell, Math.max(.1, (c - a) / 2 * cell - cell * .3), Math.max(.1, (e_ - b) / 2 * cell - cell * .3)])
  }
  return plan
}
