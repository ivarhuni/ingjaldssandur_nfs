import * as T from 'three'
import { build, type ItemModel, type ModelKind } from './item-models'
import { defenceFx } from './item-defence-fx'
import { amp, heatColors } from './item-core'
import { armed, flightLeft, mineTime, triggerOf } from './item-mine'
import type { FrameView, ItemShow, ShotView } from './item-show'
import type { ItemShot } from './race-items'

// Many copies of one item model, one InstancedMesh per part, built once at
// attach (the warm-up contract): warmScene reveals the empty pools, so each
// frame simply starts empty.
export class InstancedModel {
  private readonly meshes:T.InstancedMesh[]=[]
  private readonly locals:T.Matrix4[]=[]
  private readonly matrix=new T.Matrix4()
  private readonly stretch=new T.Matrix4()
  private count=0
  constructor(kind:ModelKind|(()=>ItemModel), private readonly capacity:number, name:string, parent:T.Object3D, shadow=false) {
    const model=typeof kind==='function' ? kind() : build(kind)
    model.root.updateMatrixWorld(true)
    for(const part of model.parts){
      const mesh=new T.InstancedMesh(part.geometry,part.material,capacity)
      mesh.name=name+' · '+part.name
      mesh.castShadow=shadow
      mesh.frustumCulled=false
      mesh.count=0
      mesh.visible=false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      parent.add(mesh)
      this.meshes.push(mesh)
      this.locals.push(part.matrixWorld.clone())
    }
  }
  reset() {
    this.count=0
    for(const mesh of this.meshes){mesh.count=0;mesh.visible=false}
  }
  // grow scales one part (by index) along its own height, for a lamp's pulse.
  add(at:T.Matrix4, part=-1, grow=1) {
    if(this.count>=this.capacity)return
    for(let i=0;i<this.meshes.length;i++){
      const mesh=this.meshes[i]
      this.matrix.multiplyMatrices(at,this.locals[i])
      if(i===part)this.matrix.multiply(this.stretch.makeScale(1,grow,1))
      mesh.setMatrixAt(this.count,this.matrix)
      mesh.count=this.count+1
      mesh.visible=true
      mesh.instanceMatrix.needsUpdate=true
    }
    this.count++
  }
}

const scenes=new WeakMap<object,InstancedModel>()
const at=new T.Matrix4(), turn=new T.Quaternion(), spin=new T.Quaternion(), place=new T.Vector3(), size=new T.Vector3(), axis=new T.Vector3(0,1,0), tumble=new T.Vector3(1,0,0)

const red=0xff3726
// A ring is the ground pool's crown pressed flat: no wall.
const flat=1e-3
const icon=`<path d="M50 9 57 24 73 15 70 32 89 32 78 46 93 56 75 61 80 79 63 74 55 91 47 75 30 83 32 66 13 63 25 50 10 38 29 35 25 17 42 24Z"
    fill="#ffb21a" stroke="#fff6d4" stroke-width="4" stroke-linejoin="round"/>
  <circle cx="51" cy="54" r="27" fill="#0a142c" stroke="#fff6d4" stroke-width="4"/>
  <path d="M30 47Q37 30 55 29" fill="none" stroke="#364c70" stroke-width="7" stroke-linecap="round"/>
  <path d="M27 61H75" stroke="#ffb21a" stroke-width="6"/>
  <circle cx="51" cy="39" r="10" fill="#ff3726" stroke="#fffbe5" stroke-width="3"/>
  <circle cx="48" cy="36" r="3.5" fill="#fffbe5"/>`

// Tundurdufl on the road: the lob spins along the parcel's arc, a landed
// mine blinks faster while it arms and sits in a red hazard ring, and a
// fizzling mine shrinks away. The blast is the kit's L boom.
export const mineShow:ItemShow={
  kind:'mine', icon, color:red, mount:'mine', launch:true,
  attach(layer) {
    // The road's mines live in this layer's own scene node; the hazard
    // rings share the I6 ground pool.
    scenes.set(layer,new InstancedModel('mineDrop',16,'Tundurdufl',layer.root))
    defenceFx(layer)
  },
  frame(view:FrameView) {
    scenes.get(view.layer)?.reset()
    defenceFx(view.layer).begin()
  },
  projectile(shot:ItemShot, view:ShotView) {
    const mines=scenes.get(view.layer)
    if(!mines)return
    const flying=shot.speed>0
    const f=flying ? 1-flightLeft(shot)/mineTime.cast : 1
    const lift=flying ? 10*f*(1-f) : 0
    const fade=shot.life<=mineTime.fizzle ? Math.max(0,shot.life/mineTime.fizzle) : 1
    turn.copy(view.basis)
    if(flying && view.motion)turn.multiply(spin.setFromAxisAngle(axis,f*Math.PI*4))
    place.copy(view.origin).addScaledVector(view.normal,lift)
    view.at?.copy(place).addScaledVector(view.normal,.45)
    // It tumbles through the air, and its three legs take the landing: down, up, and still.
    const landed=mineTime.life-shot.life, sink=flying || !view.motion ? 0 : .42*Math.exp(-landed*7.5)*Math.cos(landed*27)
    if(flying && view.motion)turn.multiply(spin.setFromAxisAngle(tumble,.5*Math.sin(f*Math.PI)))
    const large=1.35*fade*amp(shot.heat)
    at.compose(place,turn,size.set(large*(1+.35*sink),large*(1-sink),large*(1+.35*sink)))
    // The lamp blinks once a second when armed, four times while arming.
    const rate=flying ? 0 : armed(shot) ? 1 : 4
    const blink=view.motion ? .5+.5*Math.cos(2*Math.PI*rate*landed) : 1
    mines.add(at,1,1+.6*blink)
    if(!flying && fade>0){
      at.compose(place.copy(view.origin).addScaledVector(view.normal,.06),view.basis,size.set(triggerOf(shot),flat,triggerOf(shot)))
      defenceFx(view.layer).ring('hazard',at,red,(armed(shot) ? .55+.45*blink : .25)*fade)
      // A hot one wears a second ring inside, in the colour of its flames.
      if(shot.heat){
        at.compose(place,view.basis,size.set(triggerOf(shot)*.8,flat,triggerOf(shot)*.8))
        defenceFx(view.layer).ring('hazard',at,heatColors[shot.heat],.9*fade)
      }
    }
  },
}
