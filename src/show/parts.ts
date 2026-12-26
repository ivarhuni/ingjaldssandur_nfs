import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { drain, type Steps } from '../steps'

// Small things to build a stage set from, welded into one mesh a material.

export type Part = { geometry: T.BufferGeometry, colour: T.ColorRepresentation }

/** A box with a bevel, turned about its own upright axis. */
export function box(list: Part[], colour: T.ColorRepresentation, w: number, h: number, d: number, x: number, y: number, z: number, r = .016, turn = 0) {
  const geometry = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w * .45, h * .45, d * .45))
  if (turn) geometry.rotateY(turn)
  list.push({ geometry: geometry.translate(x, y, z), colour })
}

/** A round bar between two points. */
export function rod(list: Part[], colour: T.ColorRepresentation, r: number, from: T.Vector3, to: T.Vector3, sides = 14) {
  const way = to.clone().sub(from), geometry = new T.CylinderGeometry(r, r, way.length(), sides)
  geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), way.normalize()))
  list.push({ geometry: geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2), colour })
}

/** All of them as one shape. Each part keeps its colour. */
export function* weldSteps(parts: Part[]): Steps<T.BufferGeometry> {
  const tint = new T.Color(), all: T.BufferGeometry[] = []
  for (const [k, { geometry, colour }] of parts.entries()) {
    if (k % 12 === 11) yield
    const g = geometry.index ? geometry.toNonIndexed() : geometry, n = g.attributes.position.count, colours = new Float32Array(n * 3)
    tint.set(colour)
    for (let i = 0; i < n; i++) tint.toArray(colours, i * 3)
    g.setAttribute('color', new T.BufferAttribute(colours, 3))
    for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(key)) g.deleteAttribute(key)
    all.push(g)
  }
  yield
  return mergeGeometries(all)
}

/** One mesh, one draw. */
export const welded = (parts: Part[], material: T.Material, name: string) => asOne(drain(weldSteps(parts)), material, name)
export function asOne(geometry: T.BufferGeometry, material: T.Material, name: string) {
  const mesh = new T.Mesh(geometry, material)
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
