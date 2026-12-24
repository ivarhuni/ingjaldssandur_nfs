import * as T from 'three'
import { amp, blastSizes } from './item-core'
import { retain, skin } from './item-models'
import type { FrameView, ItemShow, ShowLayer } from './item-show'
import { baleBomb, fuseLeft } from './item-balebomb'
import { baleFlight, baleSize, homeModel, sparkReach } from './item-home-models'

// How the Heyrúllubomba looks: a fused hay bale on the left roof rail with
// a plunger box on the right while held; in flight today's full-size bale
// rolling down the lane with its fuse spitting sparks at the hub, a ground
// shadow and loose straw behind it; and an L blast in a blizzard of straw.
// The bale bomb sounds as an M boom (item-core boomMoment); the layer emits it.

const radius=blastSizes.balebomb!.radius
// Bales drawn at once per view: four instanced pools, one draw call each,
// hidden while no bale is in flight.
export const balesInFlight=6
interface Flight {roll:T.InstancedMesh; spark:T.InstancedMesh; shadow:T.InstancedMesh; straw:T.InstancedMesh}
const names:Record<keyof Flight,string>={roll:'Bale bombs in flight',spark:'Bale bomb sparks',shadow:'Bale bomb shadows',straw:'Bale bomb straw'}
const newFlight=():Flight=>{
  const parts=baleFlight()
  const pool=(key:keyof Flight)=>{
    const mesh=new T.InstancedMesh(parts[key],skin(),balesInFlight)
    mesh.name=names[key]
    mesh.frustumCulled=false
    mesh.count=0
    mesh.visible=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    return mesh
  }
  return {roll:pool('roll'),spark:pool('spark'),shadow:pool('shadow'),straw:pool('straw')}
}
const flight=(layer:ShowLayer)=>layer.memory('balebomb',newFlight)
// The pools keep each shared paint alive whatever the mounts release.
const leased=new Set<unknown>()

const matrix=new T.Matrix4(), at=new T.Vector3(), turn=new T.Quaternion(), roll=new T.Quaternion()
const size=new T.Vector3(), across=new T.Vector3(1,0,0), up=new T.Vector3(0,1,0), hub=new T.Vector3()
function place(mesh:T.InstancedMesh, scale=1) {
  matrix.compose(at,turn,size.setScalar(scale))
  mesh.setMatrixAt(mesh.count++,matrix)
  mesh.instanceMatrix.needsUpdate=true
  mesh.visible=true
}
function hide(view:FrameView) {
  const pools=flight(view.layer)
  for(const mesh of [pools.roll,pools.spark,pools.shadow,pools.straw]){
    // Hidden pools still link behind the loading screen: the stage's
    // warm-up (warm-scene.ts) reveals and draws every node once.
    mesh.count=0
    mesh.visible=false
  }
}

export const balebombShow:ItemShow = {
  kind:'balebomb',
  icon:`<g transform="rotate(-10 50 50)" stroke-linejoin="round">
    <path d="M36 16H66C102 16 102 92 66 92H36Z" fill="#f2c24a" stroke="#fff6d4" stroke-width="5"/>
    <path d="M38 18H64Q90 18 92 52L52 60Z" fill="#ffe28a"/>
    <path d="M54 72 92 62Q86 89 66 90H40Z" fill="#c98f2a"/>
    <path d="M56 17C88 18 88 90 56 91" stroke="#ff3726" stroke-width="9" fill="none"/>
    <path d="M70 18C100 22 100 86 70 90" stroke="#fffbe5" stroke-width="5" fill="none"/>
    <ellipse cx="36" cy="54" rx="27" ry="37" fill="#a8641a" stroke="#fff6d4" stroke-width="5"/>
    <ellipse cx="36" cy="54" rx="22" ry="32" fill="#f2b136"/>
    <path d="M36 56C43 61 44 42 35 43 22 43 22 72 36 71 59 71 55 28 35 29 8 31 11 84 36 84 61 83 68 39 48 24"
      fill="none" stroke="#8b4a0d" stroke-width="7" stroke-linecap="round"/>
    <path d="M60 17Q62 8 70 6" fill="none" stroke="#0a142c" stroke-width="5" stroke-linecap="round"/>
  </g>
  <path d="M76 2 80 11 90 9 83 16 90 23 80 21 76 30 72 21 62 23 69 16 62 9 72 11Z" fill="#ffed65" stroke="#ff8a22" stroke-width="3"/>
  <circle cx="76" cy="16" r="4" fill="#fff"/>`,
  color:0xffc84a,
  mount:()=>homeModel('balebomb'),
  launch:true,
  attach(layer){
    const paint=skin()
    if(!leased.has(paint)){
      retain(paint)
      leased.add(paint)
    }
    const pools=flight(layer)
    layer.root.add(pools.shadow,pools.straw,pools.roll,pools.spark)
  },
  frame:hide,
  projectile(shot,view){
    const pools=flight(view.layer)
    if(pools.roll.count>=balesInFlight)return
    const k=amp(shot.heat)*(shot.level===2?1.35:1), r=baleSize.radius*k
    // It hops as it bowls and rolls with the road; with Motion off it
    // slides flat and the straw stays down.
    const hop=view.motion ? .3*Math.abs(Math.sin(shot.distance*.3)) : 0
    turn.copy(view.basis)
    at.copy(view.origin).addScaledVector(view.normal,.04)
    place(pools.shadow,(1-.25*hop)*k)
    at.copy(view.origin).addScaledVector(view.normal,r+hop)
    hub.copy(at)
    view.at?.copy(at)
    if(view.motion)turn.multiply(roll.setFromAxisAngle(across,-shot.distance/r))
    place(pools.roll,k)
    // The fuse spark sits on the hub, beyond the cord, spitting faster
    // and growing as the fuse burns down.
    const left=fuseLeft(shot)/baleBomb.fuse, time=view.motion ? view.time : 0
    turn.copy(view.basis).multiply(roll.setFromAxisAngle(across,7*time))
    at.copy(across).applyQuaternion(view.basis).multiplyScalar(sparkReach*k).add(hub)
    place(pools.spark,(.8+.35*Math.abs(Math.sin(23*time)))*(1.6-.6*left)*k)
    if(!view.motion)return
    // Straw flutters off behind the way it rolls.
    const back=shot.speed<0 ? -1 : 1
    turn.copy(view.basis)
    if(back<0)turn.multiply(roll.setFromAxisAngle(up,Math.PI))
    at.set(0,hop*.5,back*((time*2.3)%1)*.5).applyQuaternion(view.basis).add(view.origin)
    place(pools.straw)
  },
  blast(event,view){
    if(event.kind!=='blast')return false
    const o=view.origin
    view.layer.blasts.blast(event.id,'L','straw',o.x,o.y,o.z,event.radius ?? radius,'circuit',view.quiet,event.age,
      view.surface,view.water,view.normal)
    return true
  },
}
