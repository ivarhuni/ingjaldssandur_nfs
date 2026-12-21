import * as T from 'three'
import { cars, hasTallCab, makeTune } from './cars'
import { exposedSeat } from './item-core'
import type { ItemModel, MountFit } from './item-models'
import type { Car } from './types'
import { makeVehicle } from './vehicle'

// Where each vehicle carries a weapon mount, in its sprung frame (y up,
// +z to the rear). The rails' feet stand on the highest point of the roof
// under them in every kit, wing and cab, and nothing a rail carries dips
// into the bodywork; the hitch fork meets the tail and the mine on it
// clears the body. The Hvellur's hoop rides on the tow hitch just behind
// the tail, where every lens looks over it to the road and the car ahead.
// Every sill stays open: from the low lens of a boost tunnel the cross-feed
// would hide the car ahead. test/item-mounts.test.ts holds every rule.
const tow=.3
const handSet:Record<Car['id'],MountFit>={
  // The road cars' forks reach .575 m forward from the tail anchor. Leave
  // room for the return of the rear valance under the bumper.
  // Feet on the roof skin, just ahead of the hatch spoiler.
  cx30:{height:1.481, z:.3, halfSpan:.64, tail:[0,tow,2.92], openSill:true, hoop:{y:tow, z:2.57, scale:.9}},
  // Feet on the estate's own roof rails.
  volvo:{height:1.483, z:.16, halfSpan:.64, tail:[0,tow,3.07], openSill:true, hoop:{y:tow, z:2.72, scale:.9}},
  lancer:{height:1.332, z:.1, halfSpan:.64, tail:[0,tow,2.86], openSill:true, hoop:{y:tow, z:2.5, scale:.9}},
  // Feet on the wagon's roof rails.
  legacy01:{height:1.458, z:.16, halfSpan:.64, tail:[0,tow,3.06], openSill:true, hoop:{y:tow, z:2.71, scale:.9}},
  legacy03:{height:1.362, z:.16, halfSpan:.64, tail:[0,tow,3.04], openSill:true, hoop:{y:tow, z:2.69, scale:.9}},
  corolla:{height:1.382, z:.2, halfSpan:.64, tail:[0,tow,2.86], openSill:true, hoop:{y:tow, z:2.51, scale:.9}},
  // Feet on the roof rails, clear of the hatch spoiler.
  cx3:{height:1.47, z:.2, halfSpan:.64, tail:[0,tow,2.86], openSill:true, hoop:{y:tow, z:2.51, scale:.9}},
  // Over the front seats, ahead of the raised rear roof.
  rover:{height:1.959, z:-.2, halfSpan:.64, tail:[0,.45,2.52], openSill:true, hoop:{y:tow, z:2.31, scale:1}},
  // Every Massey: on the cab roof between the post and the rear rail, clear
  // of the stack, beacon and wing.
  massey:{height:2.612, z:.78, halfSpan:.675, tail:[0,.55,2.8], openSill:true, hoop:{y:tow, z:2.55, scale:1}},
  // Feet on the Fjall's roof rails, above its beacon and lamp bar.
  'massey-rally':{height:2.941, z:.7, halfSpan:.675, tail:[0,.55,2.8], openSill:true, hoop:{y:tow, z:2.55, scale:1}},
  'massey-rod':{height:2.187, z:.8, halfSpan:.675, tail:[0,.55,2.8], openSill:true, hoop:{y:tow, z:2.61, scale:1}},
  'massey-super':{height:2.543, z:.8, halfSpan:.675, tail:[0,.55,2.75], openSill:true, hoop:{y:tow, z:2.53, scale:1}},
  // Forward on the cab, so the launcher's bell clears the raised air brake.
  'massey-max':{height:2.346, z:.48, halfSpan:.675, tail:[0,.55,2.85], openSill:true, hoop:{y:tow, z:2.5, scale:1}},
  // Side cases at the rider's hips; their frame crosses over the tail cowl,
  // behind the rider. Cases and hitch bank with the bike (mountCarrier), so
  // at full lean the lowest case still clears the road by 0.1 m.
  motorbike:{height:1.14, z:.2, halfSpan:.81, tail:[0,.55,1.57], rider:true, openSill:true, hoop:{y:.3, z:1.3, scale:.8}},
  // Behind the canopy's crest, ahead of the air brake.
  lundi:{height:1.49, z:.3, halfSpan:.64, tail:[0,.4,2.45], openSill:true, hoop:{y:tow, z:2.11, scale:.9}},
  // Feet on the cab's lamp rack, well ahead of the recovery boom.
  toggi:{height:2.416, z:-.9, halfSpan:.72, tail:[0,.44,2.79], openSill:true, hoop:{y:tow, z:2.48, scale:1}},
}

const box=new T.Box3(), part=new T.Box3()
const inverse=new T.Matrix4(), local=new T.Matrix4()

// The visible body: flat decals such as tyre shadows and hidden effects
// do not count.
export function bodyBox(root:T.Object3D, into=new T.Box3()) {
  root.updateWorldMatrix(true,true)
  inverse.copy(root.matrixWorld).invert()
  into.makeEmpty()
  root.traverse(node=>{
    const mesh=node as T.Mesh
    if(!mesh.isMesh || !mesh.visible)return
    const geometry=mesh.geometry
    if(!geometry.boundingBox)geometry.computeBoundingBox()
    part.copy(geometry.boundingBox!).applyMatrix4(local.multiplyMatrices(inverse,mesh.matrixWorld))
    if(part.max.y-part.min.y>.05)into.union(part)
  })
  return into
}

// A vehicle with no hand-set fit: rails on the roof and a hitch on the
// tail from its body box; an exposed rider takes side cases instead.
export function measureMount(car:Car, root:T.Object3D):MountFit {
  const {min,max}=bodyBox(root,box)
  const top=max.y, halfWidth=Math.max(-min.x,max.x)
  if(exposedSeat(car.id) && !car.id.startsWith('massey')) {
    return {height:top*.25, z:(min.z+max.z)*.5, halfSpan:halfWidth+.34, tail:[0,top*.35,max.z+.5], rider:true}
  }
  return {
    height:top, z:(min.z+max.z)*.5+(max.z-min.z)*.05,
    halfSpan:T.MathUtils.clamp(halfWidth*.62,.42,.8),
    tail:[0,top*.55,max.z+.05],
    openSill:hasTallCab(car) || undefined,
  }
}

// A rider's mounts ride the bike's sprung frame, which banks on the Lean
// pivot through a corner, as real panniers ride the subframe. The hoop on
// the tow hitch stays upright on the road behind the tail.
export function mountCarrier(root:T.Object3D, placement:MountFit) {
  return placement.rider ? root.getObjectByName('Sprung frame') : undefined
}
export const banksWithRider=({anchors}:ItemModel, placement:MountFit)=>
  !!placement.rider && !(anchors.emitter && placement.hoop)
// The carrier's pose in its vehicle's root frame: the identity at rest.
export function carrierPose(root:T.Object3D, carrier:T.Object3D, into:T.Matrix4) {
  into.identity()
  for(let node:T.Object3D|null=carrier;node && node!==root;node=node.parent){
    node.updateMatrix()
    into.premultiply(node.matrix)
  }
  return into
}

const fits=new Map<string,MountFit>()
// One fit per vehicle id, whatever kit, wing or cab it wears.
export function mountFor(id:Car['id'], root?:T.Object3D):MountFit {
  let fit=fits.get(id) ?? handSet[id]
  if(fit)return fit
  const car=cars.find(c=>c.id===id)
  if(!car)throw new Error('No vehicle '+id)
  fit=measureMount(car,root ?? makeVehicle(car,makeTune(car)).root)
  fits.set(id,fit)
  return fit
}
