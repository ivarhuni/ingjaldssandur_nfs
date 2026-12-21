import * as T from 'three'
import { build, type ItemModel } from './item-models'
import { rideTime } from './item-ride'
import type { MountFit } from './item-models'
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

// Held, the rocket lies on the roof along the car's centre line, small
// enough to leave the road ahead in view, so the chase lens draws it over
// the car and not floating above the road ahead [design]. A rider's bike
// keeps it in the left case. At ignition it swings down past the left side
// and under the car as the car rises onto it.
export const heldScale = .42
// Metres the held rocket sits behind the roof's centre, so its tail lies
// over the back of the roof and the chase lens sees it on the car.
const heldBack = .45
const hulls=new WeakMap<ItemModel,{hull:T.Mesh,floor:number,middle:number,half:number,length:number}|undefined>()
const hullOf=(model:ItemModel)=>{
  if(!hulls.has(model)){
    const hull=model.root.getObjectByName('Sunburst express') as T.Mesh|undefined
    const geometry=hull?.geometry
    if(geometry && !geometry.boundingBox)geometry.computeBoundingBox()
    const box=geometry?.boundingBox
    hulls.set(model,hull && box ? {hull,floor:box.min.y,middle:(box.min.z+box.max.z)/2,
      half:Math.max(-box.min.x,box.max.x),length:box.max.z-box.min.z} : undefined)
  }
  return hulls.get(model)
}
// The body under the held rocket, once per car: the top under its
// footprint and the half width it swings past. A hand-set fit stands its
// rails on the roof beside the centre line, below a crowned roof, a fin or
// a spoiler, and spreads them narrower than a tractor's wheels. Visible
// parts only, flat decals left out, in the car's own frame while it is not
// riding.
const bodies=new WeakMap<T.Object3D,{top:number,side:number}>()
const part=new T.Box3(), toCar=new T.Matrix4(), partMatrix=new T.Matrix4()
function bodyUnder(root:T.Object3D, fit:MountFit, half:number, z0:number, z1:number) {
  let body=bodies.get(root)
  if(body)return body
  let top=fit.height, side=0
  root.updateWorldMatrix(true,true)
  toCar.copy(root.matrixWorld).invert()
  root.traverse(node=>{
    const mesh=node as T.Mesh
    if(!mesh.isMesh || !mesh.geometry)return
    for(let n:T.Object3D|null=mesh;n && n!==root;n=n.parent)if(!n.visible)return
    const geometry=mesh.geometry
    if(!geometry.boundingBox)geometry.computeBoundingBox()
    part.copy(geometry.boundingBox!).applyMatrix4(partMatrix.multiplyMatrices(toCar,mesh.matrixWorld))
    if(part.max.y-part.min.y<=.05)return
    side=Math.max(side,-part.min.x,part.max.x)
    if(part.max.x<-half || part.min.x>half || part.max.z<z0 || part.min.z>z1)return
    top=Math.max(top,part.max.y)
  })
  body={top,side}
  bodies.set(root,body)
  return body
}
const roofSpot=new T.Vector3(), flyingSpot=new T.Vector3()
// e: 0 on the roof (or in the bike's case), 1 in the flying pose under
// the saddle. Call after the model is animated in its flying pose.
function rack(model:ItemModel, fit:MountFit, root:T.Object3D, time:number, e:number) {
  const found=hullOf(model)
  if(!found)return
  const {hull,floor,middle,half,length}=found
  if(e>=1)return
  flyingSpot.copy(hull.position)
  let roofScale=heldScale, roofTilt=0
  if(fit.rider){
    // The model's own held pose: the left case beside the rider.
    model.animate(time,0)
    roofSpot.copy(hull.position)
    roofScale=hull.scale.x
    roofTilt=hull.rotation.x
    if(e>0)model.animate(time,1)
  }
  const z=fit.z+heldBack, reach=heldScale*length/2
  const body=fit.rider ? undefined : bodyUnder(root,fit,heldScale*half,z-reach,z+reach)
  if(body)roofSpot.set(0,body.top+.02-heldScale*floor,z-heldScale*middle)
  if(e<=0 && !fit.rider){
    hull.position.copy(roofSpot)
    hull.scale.setScalar(heldScale)
    hull.rotation.x=0
    // The rail cradle stays off: the rocket lies on the roof itself.
    if(model.anchors.left)model.anchors.left.visible=false
    return
  }
  if(e<=0)return
  const s=roofScale+(1-roofScale)*e
  hull.position.lerpVectors(roofSpot,flyingSpot,e)
  // Out past the side as on a body-box fit: 0.62 of the half width, 0.42-0.8.
  if(body)hull.position.x-=Math.sin(Math.PI*e)*(T.MathUtils.clamp(body.side*.62,.42,.8)+.6+.72*s)
  hull.scale.setScalar(s)
  hull.rotation.x=roofTilt*(1-e)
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
    if(cone)cone.visible=riding && !view.hidden
    const time=view.motion ? view.time : 0
    if(!riding){
      if(state.held==='ride')rack(model,view.fit,view.root,time,0)
      return
    }
    // Flying: the saddle under the car, the car lifted onto it.
    model.animate(time,1)
    const lift=view.fit.lift ?? model.anchors.saddle?.position.y ?? 1.48
    const up=rideLift(left)
    view.root.translateY(lift*up)
    if(left>rideTime-rideRise)rack(model,view.fit,view.root,time,up)
    if(cone){
      const flicker=view.motion ? .85+.15*Math.sin(view.time*47)+.1*Math.sin(view.time*31) : 1
      cone.scale.set(1,1,flicker*(left>rideTime-.4 ? 1.5 : 1))
    }
  },
}
