import * as T from 'three'
import type { Pan } from './show/director'

// What the open shutter of the photo mode sees move: the lens itself, and each
// vehicle near it. Everything else stands still in the world. The picture's
// motion pass (picture.ts) turns this into a blur of the right length and
// direction for every pixel. A race opens no shutter: it is sharp in every frame.

export type MovingBody = { inside: T.Matrix4, gone: T.Matrix4, extent: T.Vector4 }
export type Moving = {
  /** Exposure as a share of the frame time. 0 leaves the frame sharp. */
  open: number
  /** From this frame's view space to the last frame's clip space. */
  past: T.Matrix4
  bodies: MovingBody[]
  /** The middle of the car this lens belongs to, in its view space, and half its size. A size of 0 when it is not in the picture. */
  own: T.Vector4
}
type Body = { root: T.Object3D }

/** How many vehicles a lens follows on their own. The rest move with the ground. */
export const maxBodies = 10

const size = new T.Vector3(), centre = new T.Vector3(), box = new T.Box3(), part = new T.Box3()
const inverse = new T.Matrix4(), local = new T.Matrix4(), last = new T.Matrix4()

/**
 * The space that travels with a vehicle, in its own axes: the body with room
 * around it for mirrors and wings and above it for whatever is mounted on the
 * roof. It starts just off the road, which stays where it is.
 */
export function measureBody(root: T.Object3D) {
  inverse.copy(root.matrixWorld).invert()
  box.makeEmpty()
  root.traverseVisible(node => {
    if (!(node instanceof T.Mesh) || !node.geometry?.attributes.position || node.geometry.attributes.position.count < 60) return
    const { geometry } = node
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    part.copy(geometry.boundingBox!).applyMatrix4(local.multiplyMatrices(inverse, node.matrixWorld))
    // Beams, dust and halos belong to the air around the car.
    part.getSize(size)
    if (size.x < 4 && size.y < 4.6 && size.z < 8) box.union(part)
  })
  if (box.isEmpty()) { box.min.set(-1, 0, -2.3); box.max.set(1, 1.7, 2.3) }
  box.min.y = .05
  box.max.y += 1.5
  box.getSize(size)
  box.getCenter(centre)
  return new T.Vector4(size.x * .5 + .3, size.y * .5, size.z * .5 + .45, centre.y)
}

export class CameraMotion {
  private readonly cars = new WeakMap<T.Object3D, T.Vector4>()
  private readonly out: Moving[] = [0, 1].map(() => ({ open: 0, past: new T.Matrix4(), bodies: [], own: new T.Vector4() }))
  private readonly pool: MovingBody[][] = [0, 1].map(() => Array.from({ length: maxBodies }, () =>
    ({ inside: new T.Matrix4(), gone: new T.Matrix4(), extent: new T.Vector4() })))

  /** Call after the world is drawn, when every matrix is up to date. */
  measure(lens: 0 | 1, camera: T.PerspectiveCamera, bodies: readonly Body[] = []): Moving {
    const out = this.out[lens]
    out.open = 0
    out.bodies.length = 0
    const mine = bodies[lens]
    out.own.set(0, 0, 0, 0)
    if (mine?.root.visible) {
      const extent = this.extent(mine.root)
      centre.set(0, extent.w - .4, 0).applyMatrix4(mine.root.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
      out.own.set(centre.x, centre.y, centre.z, centre.z < -2 ? Math.max(extent.x, extent.y) : 0)
    }
    return out
  }

  /** A moment that stands still, seen through a shutter that is open for a while. */
  expose(lens: 0 | 1, camera: T.PerspectiveCamera, pan: Pan, bodies: readonly Body[]): Moving {
    const out = this.measure(lens, camera, bodies)
    last.multiplyMatrices(camera.projectionMatrix, inverse.copy(pan.was(camera, inverse)).invert())
    out.open = 1
    out.past.multiplyMatrices(last, camera.matrixWorld)
    bodies.forEach(({ root }, i) => {
      if (!root.visible || out.bodies.length === maxBodies || root.position.distanceTo(camera.position) > 120) return
      const body = this.pool[lens][out.bodies.length], by = pan.moves(i, centre).multiplyScalar(-pan.seconds)
      body.inside.copy(root.matrixWorld).invert().multiply(camera.matrixWorld)
      body.gone.makeTranslation(by.x, by.y, by.z).multiply(root.matrixWorld).premultiply(last)
      body.extent.copy(this.extent(root))
      out.bodies.push(body)
    })
    return out
  }

  /** A frame behind the loading screen: it runs every pass, measures every vehicle and moves nothing. */
  still(lens: 0 | 1, camera: T.PerspectiveCamera, bodies: readonly Body[] = []): Moving {
    const out = this.measure(lens, camera)
    for (const { root } of bodies) this.extent(root)
    out.open = .5
    out.past.multiplyMatrices(last.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.matrixWorld)
    return out
  }

  private extent(root: T.Object3D) {
    let extent = this.cars.get(root)
    if (!extent) this.cars.set(root, extent = measureBody(root))
    return extent
  }
}
