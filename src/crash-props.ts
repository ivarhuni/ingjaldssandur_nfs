import * as T from 'three'
import { toyModel } from './toy-models'

// What the piles beside the road are built of (crash-sites.ts): some toys of the
// heath, set on their feet.

export type Colour = readonly [number, number, number]
/** A colour of the painter, as light. */
export const light = (hex: number): Colour => { const c = new T.Color(hex); return [c.r, c.g, c.b] }
/** Seven colours that stand well in a meadow. */
export const rainbow = [0xd8232a, 0xf0721c, 0xf6c21c, 0x3f9c3c, 0x2aa9c9, 0x2b57b8, 0x8a3fa6] as const

/** A toy of the heath, turned, with its foot at nought. */
function footed(name: string, copy: number, turn = 0, sink = 0) {
  const model = toyModel(name)
  if (!model) return
  const g = model.copies[Math.min(copy, model.copies.length - 1)].clone()
  if (turn) g.rotateX(turn)
  g.computeBoundingBox()
  g.translate(0, -g.boundingBox!.min.y - sink, 0)
  g.computeBoundingBox(); g.computeBoundingSphere()
  return g
}
/** Everything the piles are built of, by name. Empty when the toys could not be read. */
export function propShapes(low: boolean) {
  const all = new Map<string, T.BufferGeometry>(), put = (name: string, g?: T.BufferGeometry) => { if (g) all.set(name, g) }, far = low ? 2 : 1
  if (!toyModel('drum')) return all
  put('drum-up', footed('drum', far, -Math.PI / 2)); put('churn-up', footed('churn', far - 1, -Math.PI / 2))
  put('round-bale', footed('bale-a', far)); put('present', footed('gift', 0)); put('cone-up', footed('cone', far - 1, -Math.PI / 2))
  return all
}
