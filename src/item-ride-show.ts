import * as T from 'three'
import { build, type ItemModel } from './item-models'
import { rideTime } from './item-ride'
import type { MountFit } from './item-models'
import { grains, onCar } from './flames'
import { running } from './item-seam'
import type { ItemShow } from './item-show'

// How the Rakettureið looks: a sunburst rocket racked on the roof while
// held; on use the car rides it, lifted onto its saddle, with a flame
// cone out of the tail. Touches and the detach pop in small bursts.

// Seconds the car takes to rise onto the rocket, and to settle at the end.
export const rideRise = .3
const flameColor = 0xffb43c

let flame:{geometry:T.ConeGeometry, material:T.MeshBasicMaterial}|undefined
// One flame cone per car, sharing its geometry and material. Built with
// the mounts, before the warm-up, so no material is made in a race.
function mount():ItemModel {
  const model=build('ride')
  flame??={
    geometry:new T.ConeGeometry(.42,2.6,12,1,true).rotateX(Math.PI/2).translate(0,0,1.3),
    material:new T.MeshBasicMaterial({color:flameColor,transparent:true,opacity:.85,blending:T.AdditiveBlending,
      depthWrite:false,side:T.DoubleSide,toneMapped:false}),
  }
  const cone=new T.Mesh(flame.geometry,flame.material)
  cone.name='Ride flame'
  cone.visible=false
  model.anchors.exhaust?.add(cone)
  return model
}
const cones=new WeakMap<ItemModel,T.Object3D|undefined>()
const coneOf=(model:ItemModel)=>{
  if(!cones.has(model))cones.set(model,model.anchors.exhaust?.getObjectByName('Ride flame'))
  return cones.get(model)
}
const smooth=(u:number)=>{const t=Math.min(1,Math.max(0,u));return t*t*(3-2*t)}

// How far the car stands on the rocket at this point of the ride, 0 to 1.
export const rideLift=(activeLeft:number)=>smooth(Math.min(rideTime-activeLeft,activeLeft)/rideRise)

// Held, the rocket lies in its cradle on the left rail like every other
// machine, and leaves the road ahead free. At ignition it swings down past the
// left side and under the car as the car rises onto it.
const hulls=new WeakMap<ItemModel,T.Object3D|undefined>()
const hullOf=(model:ItemModel)=>{
  if(!hulls.has(model))hulls.set(model,model.root.getObjectByName('Sunburst express'))
  return hulls.get(model)
}
// The half width of the body it swings past, once per car. Visible parts
// only, flat decals left out, in the car's own frame while it is not riding.
const bodies=new WeakMap<T.Object3D,number>()
const part=new T.Box3(), toCar=new T.Matrix4(), partMatrix=new T.Matrix4()
function sideOf(root:T.Object3D) {
  let side=bodies.get(root)
  if(side!==undefined)return side
  side=0
  root.updateWorldMatrix(true,true)
  toCar.copy(root.matrixWorld).invert()
  root.traverse(node=>{
    const mesh=node as T.Mesh
    if(!mesh.isMesh || !mesh.geometry)return
    for(let n:T.Object3D|null=mesh;n && n!==root;n=n.parent)if(!n.visible)return
    const geometry=mesh.geometry
    if(!geometry.boundingBox)geometry.computeBoundingBox()
    part.copy(geometry.boundingBox!).applyMatrix4(partMatrix.multiplyMatrices(toCar,mesh.matrixWorld))
    if(part.max.y-part.min.y>.05)side=Math.max(side!,-part.min.x,part.max.x)
  })
  bodies.set(root,side)
  return side
}
const tail=new T.Vector3(), back=new T.Vector3()
const roofSpot=new T.Vector3(), flyingSpot=new T.Vector3()
// e: 0 in its cradle, 1 under the saddle. Call after the model is animated in
// its flying pose.
function swing(model:ItemModel, fit:MountFit, root:T.Object3D, time:number, e:number) {
  const hull=hullOf(model)
  if(!hull || e>=1)return
  flyingSpot.copy(hull.position)
  model.animate(time,0)
  roofSpot.copy(hull.position)
  const roofScale=hull.scale.x
  if(e<=0)return
  model.animate(time,1)
  const s=roofScale+(1-roofScale)*e
  hull.position.lerpVectors(roofSpot,flyingSpot,e)
  // Out past the widest part of the body, then in under it.
  if(!fit.rider)hull.position.x-=Math.sin(Math.PI*e)*(sideOf(root)-fit.halfSpan*(1-e)+.10+.72*s)
  hull.scale.setScalar(s)
}

export const rideShow:ItemShow = {
  kind:'ride',
  icon:`<g transform="rotate(-22 50 50)" stroke-linejoin="round" stroke-linecap="round">
    <path d="M20 61Q-6 64 3 70Q-6 76 20 79Z" fill="#ff5a14" stroke="#ffc044" stroke-width="4"/>
    <path d="M20 65Q7 70 20 75Z" fill="#fff38e"/>
    <path d="M27 60 15 47H31L42 60ZM27 80 15 93H31L42 80Z" fill="#ff3726" stroke="#fff5d6" stroke-width="3"/>
    <path d="M17 59H66Q89 59 98 70Q89 81 66 81H17Z" fill="#fffbe5" stroke="#fff" stroke-width="4"/>
    <path d="M72 59Q89 60 98 70Q89 80 72 81Z" fill="#ff3726"/>
    <path d="M44 59H54V81H44Z" fill="#ffb21a"/>
    <path d="M17 74H94Q87 81 66 81H17Z" fill="#0a142c" opacity=".22"/>
    <circle cx="63" cy="70" r="5" fill="#37f6ff" stroke="#0a142c" stroke-width="3"/>
    <path d="M30 57V47Q30 43 35 43H43L49 33H62L69 43H73Q77 43 77 47V57Z" fill="#1262d5" stroke="#eaf4ff" stroke-width="4"/>
    <path d="M51 37H60L64 43H47Z" fill="#c9f3ff"/>
    <circle cx="41" cy="58" r="5.5" fill="#0a142c" stroke="#97b9dd" stroke-width="2.5"/>
    <circle cx="67" cy="58" r="5.5" fill="#0a142c" stroke="#97b9dd" stroke-width="2.5"/>
  </g>`,
  color:0xff4b1b,
  mount,
  launch:true,
  // Ignition: a puff at the tail.
  use(event, view) {
    const o=view.origin
    view.layer.blasts.blast(event.id,'S','ride',o.x,o.y,o.z,2,'circuit',view.quiet,event.age,view.surface,view.water,view.normal)
  },
  // A touch or the detach: a small pop with stars.
  blast(event, view) {
    const o=view.origin
    view.layer.blasts.blast(event.id,'S','ride',o.x,o.y,o.z,1.5,'circuit',view.quiet,event.age,view.surface,view.water,view.normal)
    return true
  },
  car(state, view) {
    const model=view.model
    if(!model)return
    const cone=coneOf(model)
    const run=running(state,'ride'), riding=!!run && run.left>0
    // Extra seconds are spent cruising high, between takeoff and landing.
    const left=!run ? 0 : run.left<rideTime-rideRise ? run.left : Math.max(rideTime-rideRise,run.left-(run.level-1)*1.5)
    const {flames,sparks}=view.layer
    if(cone)cone.visible=riding && !view.hidden && !flames
    const time=view.motion ? view.time : 0
    if(!riding){
      return
    }
    // Flying: the saddle under the car, the car lifted onto it.
    model.animate(time,1)
    const lift=view.fit.lift ?? model.anchors.saddle?.position.y ?? 1.48
    const up=rideLift(left)
    view.root.translateY(lift*up)
    if(left>rideTime-rideRise)swing(model,view.fit,view.root,time,up)
    if(flames && !view.hidden && !view.prime && model.anchors.exhaust){
      onCar(model.anchors.exhaust,model.root,view.root,tail)
      back.set(0,0,1).applyQuaternion(view.root.quaternion)
      const surge=left>rideTime-.4 ? 1.4 : 1, beat=view.motion ? 1+.07*Math.sin(view.time*47)+.05*Math.sin(view.time*31) : 1
      // The driver's own flame ends well before their lens.
      flames.burn(tail,back,(view.own ? 2.1 : 3.3)*surge*beat,.40,0xff9a2a,.9,{lot:view.index*7.3})
      const along=(view.speed ?? 0)*-.55
      if(sparks && view.dt)grains(sparks,view.dt,280,tail,back,along+3,along+14,3.4,.5,flameColor,1)
    }
    if(cone){
      const flicker=view.motion ? .85+.15*Math.sin(view.time*47)+.1*Math.sin(view.time*31) : 1
      cone.scale.set(1,1,flicker*(left>rideTime-.4 ? 1.5 : 1))
    }
  },
}
