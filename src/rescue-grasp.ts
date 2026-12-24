import * as T from 'three'
import type { Load } from './rescue-ways'

// Where a vehicle can be taken hold of: its box, its roof, its front glass.
// Looked up once for each model and remembered with it.

const known=new WeakMap<T.Object3D,Omit<Load,'at'|'q'>>()
/** What stands on the wheels, without lights and shadows on the ground. All of it in the model's own frame. */
export function grasp(root:T.Object3D):Omit<Load,'at'|'q'> {
  let load=known.get(root)
  if(load)return load
  root.updateMatrixWorld(true)
  const inverse=new T.Matrix4().copy(root.matrixWorld).invert(), box=new T.Box3(), one=new T.Box3(), m=new T.Matrix4(), solid:T.Mesh[]=[]
  root.traverseVisible(o=>{
    if(!(o instanceof T.Mesh)||/shadow|light|beam|glow|flare|Tyre shadows/i.test(o.name))return
    const material=Array.isArray(o.material)?o.material[0]:o.material as T.Material
    if(!material||material.blending!==T.NormalBlending)return
    o.geometry.computeBoundingBox()
    if(!o.geometry.boundingBox)return
    one.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inverse,o.matrixWorld))
    if(one.max.y<.06||one.max.x-one.min.x>6)return
    box.union(one)
    solid.push(o)
  })
  if(box.isEmpty())box.set(new T.Vector3(-.95,0,-2.2),new T.Vector3(.95,1.55,2.2))
  const size=box.getSize(new T.Vector3()), middle=box.getCenter(new T.Vector3())
  const ray=new T.Raycaster(), cast=(o:T.Vector3,way:T.Vector3,otherwise:T.Vector3)=>{
    ray.set(o.clone().applyMatrix4(root.matrixWorld),way.clone().transformDirection(root.matrixWorld))
    const hit=ray.intersectObjects(solid,false)[0]
    return {at:hit?hit.point.clone().applyMatrix4(inverse):otherwise,face:hit?.normal?.clone().transformDirection(m.multiplyMatrices(inverse,hit.object.matrixWorld))??way.clone().negate()}
  }
  const roof=cast(new T.Vector3(middle.x,box.max.y+1,middle.z+.25),new T.Vector3(0,-1,0),new T.Vector3(middle.x,box.max.y,middle.z+.25)).at
  const front=cast(new T.Vector3(middle.x+.18,Math.min(roof.y-.18,box.max.y*.80),box.min.z-1),new T.Vector3(0,0,1),new T.Vector3(middle.x,size.y*.7,middle.z-size.z*.2))
  load={size,middle,roof,screen:front.at,face:front.face.z>0?front.face.negate():front.face}
  known.set(root,load)
  return load
}
