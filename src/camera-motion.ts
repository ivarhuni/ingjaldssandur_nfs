import * as T from 'three'
import type { Pan } from './show/director'

// What the shutter sees move between two frames: the lens itself, and each
// vehicle near it. Everything else stands still in the world. The picture's
// motion pass (picture.ts) turns this into a blur of the right length and
// direction for every pixel, whatever the camera does.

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
/** last and seen: for each lens, since a driver sees his own cabin whole while the other lens sees his car pressed flat. */
type Tracked = { last: readonly [T.Matrix4, T.Matrix4], seen: [number, number], extent: T.Vector4 }

/** How many vehicles a lens follows on their own. The rest move with the ground. */
export const maxBodies = 10

/** The share of the race lens's exposure that reaches the picture. A child has to read the road. */
export const openShare = .72

const size = new T.Vector3(), centre = new T.Vector3(), box = new T.Box3(), part = new T.Box3()
const inverse = new T.Matrix4(), local = new T.Matrix4(), now = new T.Matrix4()
const eye = new T.Vector3(), aim = new T.Quaternion()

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
  private readonly views = [0, 1].map(() => ({ last: new T.Matrix4(), eye: new T.Vector3(), aim: new T.Quaternion(), seen: -9 }))
  private readonly cars = new WeakMap<T.Object3D, Tracked>()
  private readonly out: Moving[] = [0, 1].map(() => ({ open: 0, past: new T.Matrix4(), bodies: [], own: new T.Vector4() }))
  private readonly pool: MovingBody[][] = [0, 1].map(() => Array.from({ length: maxBodies }, () =>
    ({ inside: new T.Matrix4(), gone: new T.Matrix4(), extent: new T.Vector4() })))
  private frame = 0

  /** Forget the last frame: after a cut, a restart or a pause nothing has moved. */
  reset() { this.frame += 2 }

  /**
   * Call after the world is drawn, when every matrix is up to date. seconds is
   * the exposure, dt the time since this lens drew its last frame.
   */
  measure(lens: 0 | 1, camera: T.PerspectiveCamera, dt: number, seconds: number, bodies: readonly Body[] = []): Moving {
    const view = this.views[lens], out = this.out[lens]
    now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    eye.setFromMatrixPosition(camera.matrixWorld)
    aim.setFromRotationMatrix(camera.matrixWorld)
    // A jump of the lens is a cut, not a movement.
    const cut = view.seen !== this.frame - 1 || eye.distanceTo(view.eye) > Math.max(3, 160 * dt) || Math.abs(aim.dot(view.aim)) < .94
    out.open = cut || dt <= 0 || seconds <= 0 ? 0 : Math.min(1.5, openShare * seconds / dt)
    out.past.multiplyMatrices(view.last, camera.matrixWorld)
    out.bodies.length = 0
    const mine = bodies[lens]
    out.own.set(0, 0, 0, 0)
    if (mine?.root.visible) {
      const { extent } = this.track(mine.root)
      centre.set(0, extent.w - .4, 0).applyMatrix4(mine.root.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
      out.own.set(centre.x, centre.y, centre.z, centre.z < -2 ? Math.max(extent.x, extent.y) : 0)
    }
    if (out.open > 0) for (const { root } of bodies) {
      const car = this.track(root)
      if (car.seen[lens] !== this.frame - 1 || !root.visible || out.bodies.length === maxBodies) continue
      const body = this.pool[lens][out.bodies.length]
      body.inside.copy(root.matrixWorld).invert().multiply(camera.matrixWorld)
      body.gone.multiplyMatrices(view.last, car.last[lens])
      body.extent.copy(car.extent)
      out.bodies.push(body)
    }
    view.last.copy(now)
    view.eye.copy(eye)
    view.aim.copy(aim)
    view.seen = this.frame
    this.note(lens, bodies)
    return out
  }

  /** Where this lens saw them, for its next picture. */
  private note(lens: 0 | 1, bodies: readonly Body[]) {
    for (const { root } of bodies) {
      const car = this.cars.get(root)
      if (!car) continue
      car.last[lens].copy(root.matrixWorld)
      car.seen[lens] = this.frame
    }
  }

  /** A moment that stands still, seen through a shutter that is open for a while. */
  expose(lens: 0 | 1, camera: T.PerspectiveCamera, pan: Pan, bodies: readonly Body[]): Moving {
    const out = this.measure(lens, camera, 0, 0, bodies), { last } = this.views[lens]
    last.multiplyMatrices(camera.projectionMatrix, inverse.copy(pan.was(camera, inverse)).invert())
    out.open = 1
    out.past.multiplyMatrices(last, camera.matrixWorld)
    out.bodies.length = 0
    bodies.forEach(({ root }, i) => {
      if (!root.visible || out.bodies.length === maxBodies || root.position.distanceTo(camera.position) > 120) return
      const body = this.pool[lens][out.bodies.length], by = pan.moves(i, centre).multiplyScalar(-pan.seconds)
      body.inside.copy(root.matrixWorld).invert().multiply(camera.matrixWorld)
      body.gone.makeTranslation(by.x, by.y, by.z).multiply(root.matrixWorld).premultiply(last)
      body.extent.copy(this.track(root).extent)
      out.bodies.push(body)
    })
    return out
  }

  /** A frame behind the loading screen: it runs every pass, measures every vehicle and moves nothing. */
  still(lens: 0 | 1, camera: T.PerspectiveCamera, bodies: readonly Body[] = []): Moving {
    const out = this.measure(lens, camera, 0, 0)
    for (const { root } of bodies) this.track(root)
    this.note(lens, bodies)
    out.open = .5
    out.past.multiplyMatrices(this.views[lens].last, camera.matrixWorld)
    return out
  }

  /** Once per frame, after the last lens: this frame's places become the past. */
  settle() { this.frame++ }

  private track(root: T.Object3D) {
    let car = this.cars.get(root)
    if (!car) this.cars.set(root, car = { last: [new T.Matrix4(), new T.Matrix4()], seen: [-9, -9], extent: measureBody(root) })
    return car
  }
}
