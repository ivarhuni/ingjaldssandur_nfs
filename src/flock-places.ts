import * as T from 'three'
import { quietFlock } from './item-quiet'

// Where the sheep of the scene stand, x and z of one after the other, so that a
// bleat comes from a sheep one can see.
export function flockPlaces(root: T.Object3D) {
  const places: number[] = [], at = new T.Matrix4()
  root.updateMatrixWorld(true)
  root.traverse(o => {
    if (o.name !== quietFlock || !(o instanceof T.InstancedMesh)) return
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, at)
      at.premultiply(o.matrixWorld)
      places.push(at.elements[12], at.elements[14])
    }
  })
  return places
}
