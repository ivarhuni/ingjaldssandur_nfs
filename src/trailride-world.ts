import * as T from 'three'
import { FarmKit } from './farm-kit'
import { makeSheep } from './farm-sheep'
import { standIns } from './creatures/standin'
import type { FieldContext } from './field'
import { Parts, dark, ivory, red, rubber, steel, yellow } from './story-machinery-parts'
import type { TrailDrive } from './trailride-drive'

const gold=0xffcf30, ink=0x052337
/** Metres from the ground to the middle of what is waiting there, and its size. It hangs or stands still. */
const high={quad:3.3,sled:2}, size={quad:1.2,six:1.5,sled:1.6}
// The wheel and the toolbox stand on the grass, the rope lies in it.
const lies=[.98,.16,.56]
function star(sides:number,inner:number) {
  const shape=new T.Shape()
  for(let i=0;i<sides*2;i++){
    const a=i*Math.PI/sides,r=i%2?inner:1
    const x=Math.sin(a)*r,y=Math.cos(a)*r
    if(i)shape.lineTo(x,y)
    else shape.moveTo(x,y)
  }
  shape.closePath()
  return new T.ExtrudeGeometry(shape,{depth:.13,bevelSize:.065,bevelThickness:.085,bevelSegments:2})
}

function treasure(root:T.Group,play:TrailDrive) {
  const parts=new Parts()
  if(play.kind==='quad'){
    parts.add(yellow,new T.TorusGeometry(.26,.075,7,20).translate(0,.68,0))
    parts.bar(gold,.78,[0,-.52,0],[0,.37,0],32,.5)
    parts.bar(dark,.774,[0,-.5,0],[0,-.386,0],32,.744)
    parts.add(gold,new T.TorusGeometry(.8,.087,8,32).rotateX(-Math.PI/2).translate(0,-.53,0))
    parts.oval(gold,[.51,.28,.51],[0,.36,0])
    parts.oval(yellow,[.2,.22,.2],[0,-.68,0])
  }else{
    parts.add(gold,star(5,.51))
    parts.add(ivory,star(5,.48).scale(.63,.63,.5).translate(0,0,.175))
  }
  return parts.finish(root,'Trail · treasure',new T.MeshStandardMaterial({
    vertexColors:true,roughness:.47,metalness:.24,emissive:0x6c4206,
  }))
}
function prize(root:T.Group,index:number){
  const parts=new Parts()
  if(index===0) {
    parts.add(rubber,new T.TorusGeometry(.48,.174,12,28))
    parts.bar(steel,.32,[0,0,-.14],[0,0,.14],20)
    parts.bar(ink,.244,[0,0,-.16],[0,0,.16],20)
    for(let i=0;i<6;i++){
      const a=Math.PI*i/3
      parts.bar(steel,.052,[0,0,.16],[.3*Math.sin(a),.3*Math.cos(a),.16])
    }
  } else if(index===1) {
    for(let i=0;i<5;i++)parts.add(yellow,new T.TorusGeometry(.22+i*.077,.044,8,26))
    parts.box(red,[.16,.43,.14],[0,.377,.01],.025)
    parts.pipe(yellow,.045,[[.49,-.19,0],[.68,.14,.1],[.76,.03,.18],[.62,-.5,.18]])
  }else{
    parts.box(red,[1.29,.74,.72],[0,0,0],.06)
    parts.box(dark,[1.33,.072,.745],[0,.08,0])
    parts.pipe(ink,.05,[[-.32,.36,0],[-.32,.55,0],[.32,.55,0],[.32,.36,0]])
    for(const x of [-.45,.45])parts.box(steel,[.13,.18,.8],[x,.08,0])
  }
  return parts.finish(root,'Trail · freight')
}

export function makeTrailWorld(ctx:FieldContext,play:TrailDrive) {
  const {root,ground}=ctx
  const group=new T.Group()
  if(play.kind!=='six')treasure(group,play)
  const cargo=play.kind==='six'?[0,1,2].map(i=>prize(group,i)):[]
  if(cargo.length)cargo[1].rotation.x=-Math.PI/2
  root.add(group)
  const clock=new T.Uniform(0)
  const pen=play.kind==='quad'?new FarmKit(ctx.ground,ctx.light,clock).world:undefined
  const flock=pen?makeSheep([0,1,2].map(i=>({
    p:pen.ground(23,7+i*2,Math.PI/2),
    black:i===1,
  })),ctx.light,clock):undefined
  if(flock)root.add(flock)
  const cast=flock&&standIns(flock as T.InstancedMesh,ctx.ground,{coats:['white','black','clean'],night:ctx.light==='aurora'})
  let target=-1,yaw=0
  return (dt:number)=>{
    const {run,goal,distance,home}=play
    if(ctx.motion!==false)clock.value+=dt
    // It faces whoever comes along the way, and stays as it stands.
    if(target!==play.target) {
      target=play.target
      const {path}=play.route,from=path[Math.max(0,play.next-4)]
      yaw=Math.atan2(from.x-goal.x,from.z-goal.z)
    }
    group.visible=!home&&distance<300
    group.position.set(goal.x,ground(goal.x,goal.z)+(play.kind==='six'?lies[play.target]??0:high[play.kind]),goal.z)
    group.rotation.y=yaw
    group.scale.setScalar(size[play.kind])
    cargo.forEach((p,i)=>{
      p.visible=i===play.target
      if(!p.visible)return
      // Bring each object in from the ring, over both helmets and into
      // the actual cargo rack, even if the driver approaches in reverse.
      const u=play.winch*play.winch*(3-2*play.winch)
      const bx=run.x-Math.sin(run.yaw)-goal.x,bz=run.z+Math.cos(run.yaw)-goal.z
      const c=Math.cos(yaw),s=Math.sin(yaw),scale=size[play.kind]
      const by=ground(run.x,run.z)+1.17-group.position.y
      p.position.set((c*bx-s*bz)*u/scale,
        Math.sin(Math.PI*u)*1.22+by*u/scale,(s*bx+c*bz)*u/scale)
      p.scale.setScalar(1-.58*u)
    })
    if(flock)flock.visible=home&&play.phase==='outro'
    cast?.follow(ctx.motion===false?0:dt,run.x,run.z)
  }
}
