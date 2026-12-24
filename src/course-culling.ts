import { type Box3, type Camera, Frustum, Matrix4, type Mesh } from 'three'

// The road and terrain tiles share one local space. Reuse the last six
// clip planes only while all inputs match, even across in-place updates.
const projection = new Matrix4(), view = new Matrix4(), model = new Matrix4()
const clip = new Matrix4(), planes = new Frustum()
let coordinates: Camera['coordinateSystem'] | undefined

function localFrustum(camera: Camera, mesh: Mesh) {
  if (coordinates !== camera.coordinateSystem || !projection.equals(camera.projectionMatrix) ||
      !view.equals(camera.matrixWorldInverse) || !model.equals(mesh.matrixWorld)) {
    coordinates = camera.coordinateSystem
    projection.copy(camera.projectionMatrix)
    view.copy(camera.matrixWorldInverse)
    model.copy(mesh.matrixWorld)
    clip.multiplyMatrices(projection, view).multiply(model)
    planes.setFromProjectionMatrix(clip, coordinates)
  }
  return planes
}

/** How a trimmed mesh is divided, for whoever needs a smaller piece of it than a lens does. */
export const courseBoxes = new WeakMap<Mesh, { boxes: readonly Box3[], indicesPerBox: number }>()

// Crop a static indexed draw at its ends only. Keep everything between
// visible boxes, including a second road leg across a switchback. Both
// the bounds and the draw range are in the geometry's local space.
export function trimCourseDraw(mesh: Mesh, boxes: readonly Box3[], indicesPerBox: number) {
  const count = mesh.geometry.index!.count
  courseBoxes.set(mesh, { boxes, indicesPerBox })
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    const frustum = localFrustum(camera, mesh)
    let first = 0, end = boxes.length
    while (first < end && !frustum.intersectsBox(boxes[first])) first++
    while (end > first && !frustum.intersectsBox(boxes[end - 1])) end--
    const start = Math.min(count, first * indicesPerBox)
    mesh.geometry.setDrawRange(start, Math.min(count, end * indicesPerBox) - start)
  }
  // Subsequent cameras and non-rendering users see the complete mesh.
  mesh.onAfterRender = () => mesh.geometry.setDrawRange(0, Infinity)
}
