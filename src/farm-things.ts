import * as T from 'three'
import { asGeometry, farmSheet, hasFarmModel, type Level, type Sheet } from './farm-models'
import { farmsModelled, kitSurface } from './farm-stand'
import { activeGraphics } from './graphics'
import type { FarmKit, Frame } from './farm-kit'
import { drain, type Steps } from './steps'

// What stands about on a farm. Everything in one yard is melted into one mesh
// for each distance, so forty things cost what one does.

export interface Thing {
  p: Frame, id: string
  /** Lies with the ground instead of standing upright. */
  lean?: boolean
  /** Turned back and to the side, radians. */
  rx?: number, rz?: number
  /** Metres made larger: one number, or across, up and along. */
  size?: number | readonly [number, number, number]
  /** Brightness of its paint. */
  tone?: number
  /** Parts besides the plain one: 'clothes', 'snow'. */
  groups?: readonly string[]
}

/** One thing in a melted yard: its place from the middle of the yard, and [which copy, first corner, how many] in the index. */
export interface Told { id: string, at: T.Matrix4, tone: number, groups: readonly string[], spans: [level: number, first: number, count: number][] }

const up = new T.Vector3(0, 1, 0)
/** Where a thing stands, seen from a place in the middle. */
export function seat({ p, lean, rx = 0, rz = 0, size = 1 }: Thing, from: T.Vector3) {
  const turn = new T.Quaternion().setFromEuler(new T.Euler(rx, p.yaw, rz, 'YXZ'))
  if (lean) {
    const { x, z } = p.origin, r = .55, h = p.kit.height
    const n = new T.Vector3(h(x - r, z) - h(x + r, z), 2 * r, h(x, z - r) - h(x, z + r)).normalize()
    turn.premultiply(new T.Quaternion().setFromUnitVectors(up, n))
  }
  const scale = typeof size === 'number' ? new T.Vector3(size, size, size) : new T.Vector3(...size)
  return new T.Matrix4().compose(p.origin.clone().sub(from), turn, scale)
}

/** Many sheets as one, each moved by its matrix. */
export const melt = (parts: Parts) => drain(meltSteps(parts))
type Parts = readonly { sheet: Sheet, at: T.Matrix4, tone?: number }[]
function* meltSteps(parts: Parts): Steps<Sheet> {
  let n = 0, m = 0
  for (const { sheet } of parts) { n += sheet.position.length / 3; m += sheet.index.length }
  const out: Sheet = { position: new Float32Array(3 * n), normal: new Int8Array(4 * n), uv: new Int16Array(2 * n), tint: new Uint8Array(4 * n),
    make: new Uint8Array(4 * n), index: n > 65535 ? new Uint32Array(m) : new Uint16Array(m) }
  const v = new T.Vector3(), flat = new T.Matrix3()
  let first = 0, corner = 0
  for (const { sheet, at, tone = 1 } of parts) {
    const count = sheet.position.length / 3
    flat.getNormalMatrix(at)
    for (let i = 0; i < count; i++) {
      if (!((first + i) & 2047)) yield
      v.fromArray(sheet.position, 3 * i).applyMatrix4(at).toArray(out.position, 3 * (first + i))
      v.set(sheet.normal[4 * i], sheet.normal[4 * i + 1], sheet.normal[4 * i + 2]).applyMatrix3(flat).normalize()
      const k = 4 * (first + i)
      out.normal[k] = Math.round(v.x * 127); out.normal[k + 1] = Math.round(v.y * 127); out.normal[k + 2] = Math.round(v.z * 127)
    }
    out.uv.set(sheet.uv, 2 * first)
    out.tint.set(sheet.tint, 4 * first)
    out.make.set(sheet.make, 4 * first)
    if (tone !== 1) for (let i = first; i < first + count; i++) for (let c = 0; c < 3; c++) out.tint[4 * i + c] = Math.min(255, out.tint[4 * i + c] * tone)
    for (let i = 0; i < sheet.index.length; i++) out.index[corner++] = sheet.index[i] + first
    first += count
  }
  return out
}

/** The things of one yard as a mesh with three distances. */
export function* gathered(kit: FarmKit, name: string, things: readonly Thing[], ranges: readonly [number, number, number]): Steps<T.LOD> {
  const middle = things.reduce((v, t) => v.add(t.p.origin), new T.Vector3()).divideScalar(things.length)
  const lod = new T.LOD(), paint = kitSurface(kit), seats = things.map(t => seat(t, middle))
  lod.name = name
  lod.position.copy(middle)
  let reach = 0
  // Where each thing lies in the melted meshes, so that a car can knock it out of them (crash-stands.ts).
  const told: Told[] = things.map((t, i) => ({ id: t.id, at: seats[i], tone: t.tone ?? 1, groups: t.groups ?? [], spans: [] }))
  lod.userData.things = told
  for (const level of [0, 1, 2] as const) {
    let first = 0
    const parts = things.flatMap((t, i) => ['', ...t.groups ?? []].flatMap(group => {
      const sheet = farmSheet(t.id, level as Level, group)
      if (!sheet) return []
      told[i].spans.push([lod.levels.length, first, sheet.index.length])
      first += sheet.index.length
      return [{ sheet, at: seats[i], tone: t.tone }]
    }))
    if (!parts.length) continue
    const sheet = yield* meltSteps(parts)
    yield
    const mesh = new T.Mesh(asGeometry(sheet), paint)
    mesh.name = name + (level ? ' · copy ' + level : '')
    if (!level) reach = mesh.geometry.boundingSphere!.radius
    lod.addLevel(mesh, level ? reach + ranges[level - 1] : 0, .05)
  }
  lod.addLevel(new T.Object3D(), reach + ranges[2], .05)
  return lod
}

const yards = new WeakMap<FarmKit, Map<string, Thing[]>>()
/** Puts a thing in a yard. False when there is no model of it, and the old one must be built. */
export function stand(yard: string, thing: Thing) {
  if (!farmsModelled() || !hasFarmModel(thing.id)) return false
  const { kit } = thing.p
  let map = yards.get(kit)
  if (!map) {
    const all = map = new Map<string, Thing[]>()
    yards.set(kit, map)
    kit.last(function* () {
      yards.delete(kit)
      const high = activeGraphics().model === 'high'
      for (const [name, things] of all) kit.add(yield* gathered(kit, 'Farms · ' + name, things, high ? [26, 90, 420] : [10, 45, 300]))
    })
  }
  const list = map.get(yard)
  if (list) list.push(thing)
  else map.set(yard, [thing])
  return true
}
