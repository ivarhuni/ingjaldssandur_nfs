import * as T from 'three'
import { standIns } from './creatures/standin'
import { Company, type Act } from './cutscene-cast'
import { FarmKit } from './farm-kit'
import { makeSheep } from './farm-sheep'
import type { FieldContext } from './field'
import { post, rail } from './trailride-bells'
import type { TrailDrive } from './trailride-drive'

// The pen at Brekka beside the end of the way: three sheep in it from the
// first minute, and Langamma at its gate. When the bells are home Kolla, the
// black one, wears hers, and the lens goes from the quad to the two of them.

const timber=0xc9c4b0
const soft=(u:number)=>{const t=Math.max(0,Math.min(1,u));return t*t*t*(t*(6*t-15)+10)}
/** Seconds: from the ride to the side of the quad, and from there to Kolla. */
const aside=1.5,then=3,across=2.4
/** Metres before the last point of the way at which the quad stands still. */
const rest=6.3

export function brekkaPen(ctx:FieldContext,play:TrailDrive) {
  const {ground,light,root}=ctx,{path}=play.route
  const home=path[path.length-1],before=path[path.length-4]
  // Ahead of where the quad stops and to its right; the lens comes from its left.
  const long=Math.hypot(home.x-before.x,home.z-before.z),hx=(home.x-before.x)/long,hz=(home.z-before.z)/long
  const from=(ahead:number,right:number)=>({x:home.x+hx*(ahead-rest)-hz*right,z:home.z+hz*(ahead-rest)+hx*right})
  const pen=from(7.5,5.5),stand=from(3.2,-8.5)
  const way=Math.hypot(stand.x-pen.x,stand.z-pen.z),gx=(stand.x-pen.x)/way,gz=(stand.z-pen.z)/way
  // Out of the gate, and to the right of whoever looks out of it.
  const place=(out:number,right:number)=>({x:pen.x+gx*out-gz*right,z:pen.z+gz*out+gx*right})
  const clock=new T.Uniform(0),kit=new FarmKit(ground,light,clock),facing=Math.atan2(gx,gz)
  const at=(out:number,right:number,turn=0)=>{const {x,z}=place(out,right);return kit.world.ground(x,z,facing+turn)}
  const fence=(...corners:readonly (readonly [number,number])[])=>{
    let last:ReturnType<typeof at>|undefined
    for(const [out,right] of corners) {
      const p=post(at(out,right),1.25,.14)
      if(last)for(const h of [.38,.72,1.06])rail(last,p,h,h,timber,.05)
      last=p
    }
  }
  // The gate stands open on the right.
  fence([2.3,-1.7],[2.3,-2.8],[0,-2.8],[-2.3,-2.8],[-2.3,0],[-2.3,2.8],[0,2.8],[2.3,2.8],[2.3,1.3])
  fence([2.3,1.3],[4,1.9])
  const world=kit.finish()
  world.name='Réttin á Brekku'
  const flock=makeSheep([[1.2,-.55,.12],[-.9,-1.5,.7],[-1,1.35,-.8]].map(([out,right,turn],i)=>({p:at(out,right,turn),black:!i})),light,clock)
  // Kolla has her collar on all the time, and the bell when it is found.
  const cast=standIns(flock as T.InstancedMesh,ground,{coats:['black','white','clean'],collars:[0xb3261a,undefined,undefined],bell:0,night:light==='aurora'})
  const bell=flock.getObjectByName('Creatures · bell')
  const people=new Company(['arelia'],ground),stands=people.path('arelia',{...place(1.55,.75),yaw:facing+.1})
  const acts:Act[]=[{do:'smile',t:0},{do:'wave',t:3.6,dur:2.2}]
  root.add(world,flock,people.root)
  const kolla=place(1.2,-.55),near=place(5.4,.5),mid=from(3.6,1.4),middle=place(1.3,.15)
  const eye=new T.Vector3(),aim=new T.Vector3(),to=new T.Vector3(),look=new T.Vector3()
  const y=(x:number,z:number,h:number)=>ground(x,z)+h
  return {
    /** Where the two of them dance afterwards: beside the quad, the pen behind them. */
    floor:{...from(.4,-4.4),yaw:Math.atan2(hz,hx)},
    update(dt:number) {
      if(ctx.motion!==false)clock.value+=dt
      const over=play.phase==='outro'||play.phase==='done'
      // In the story nobody has found hers yet: it rings on the ridge that night.
      if(bell)bell.visible=over&&!ctx.onTrail
      flock.visible=people.root.visible=Math.hypot(play.run.x-pen.x,play.run.z-pen.z)<280
      if(!flock.visible)return
      cast?.follow(ctx.motion===false?0:dt,play.run.x,play.run.z)
      people.play('arelia',over?play.time:0,over?acts:acts.slice(0,1),{blocking:stands})
    },
    /** The end: from the lens of the ride to the side of the quad with the pen beyond it, then up to Kolla. */
    lens(rideEye:T.Vector3,rideAim:T.Vector3,fov:number) {
      const t=play.time,still=ctx.motion===false
      const u=still?1:soft(t/aside),v=still?t>then?1:0:soft((t-then)/across)
      eye.copy(rideEye).lerp(to.set(stand.x,y(stand.x,stand.z,2.6),stand.z),u)
      aim.copy(rideAim).lerp(look.set(mid.x,y(mid.x,mid.z,.9),mid.z),u)
      eye.lerp(to.set(near.x,y(near.x,near.z,1.5),near.z),v)
      aim.lerp(look.set(middle.x,y(kolla.x,kolla.z,.95),middle.z),v)
      eye.y=Math.max(eye.y,ground(eye.x,eye.z)+1.2)
      rideEye.copy(eye)
      rideAim.copy(aim)
      return T.MathUtils.lerp(T.MathUtils.lerp(fov,55,u),44,v)
    },
  }
}
