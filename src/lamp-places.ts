import * as T from 'three'
import type { Glow } from './lamp-field'
import { lampLayer } from './yard-kit'

// Lamps that stand in the valley: over a yard, beside a door, along a ramp.
// They are found once, when a valley is built, and lamp-field.ts draws those
// round the lens into its map. Whoever builds something with a lamp on it can
// say so: mesh.userData.glows = [{ x, y, z, reach, colour, power }], in the
// mesh's own metres. The bulbs of the yard kit are found by themselves.

/** The bulbs of one construction, a few metres of them at a time. */
function bulbs(node: T.Mesh, into: Glow[]) {
  const { position, silk, skin } = node.geometry.attributes
  if (!position || !silk || !skin) return
  const cells = new Map<string, { x: number, y: number, z: number, n: number, r: number, g: number, b: number }>()
  const at = new T.Vector3(), colour = new T.Color()
  node.geometry.computeBoundingBox()
  const floor = node.geometry.boundingBox!.min.y
  for (let i = 0; i < position.count; i++) {
    if (skin.getX(i) !== lampLayer) continue
    const r = silk.getX(i), g = silk.getY(i), b = silk.getZ(i)
    // What burns high on a loop lights the loop and not the road under it.
    if (r + g + b < .5 || position.getY(i) - floor > 8) continue
    at.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld)
    const key = Math.floor(at.x / 4) + ' ' + Math.floor(at.z / 4)
    const cell = cells.get(key) ?? { x: 0, y: 0, z: 0, n: 0, r: 0, g: 0, b: 0 }
    cells.set(key, cell)
    cell.x += at.x; cell.y += at.y; cell.z += at.z; cell.n++
    cell.r += r; cell.g += g; cell.b += b
  }
  for (const { x, y, z, n, r, g, b } of cells.values()) {
    const top = Math.max(r, g, b)
    colour.setRGB(r / top, g / top, b / top)
    into.push({ x: x / n, y: y / n, z: z / n, reach: 7, colour: colour.getHex(), power: Math.min(1.5, .35 + n / 90) })
  }
}

export function lampsIn(roots: readonly T.Object3D[]) {
  const found: Glow[] = [], at = new T.Vector3()
  for (const root of roots) {
    root.updateWorldMatrix(true, true)
    root.traverse(node => {
      for (const glow of node.userData.glows as readonly Glow[] | undefined ?? []) {
        at.set(glow.x, glow.y, glow.z).applyMatrix4(node.matrixWorld)
        found.push({ ...glow, x: at.x, y: at.y, z: at.z })
      }
      // The plain copies of a construction hold the same bulbs again.
      if (node instanceof T.Mesh && !(node.parent instanceof T.LOD && node.parent.levels[0].object !== node)) bulbs(node, found)
    })
  }
  return found
}
