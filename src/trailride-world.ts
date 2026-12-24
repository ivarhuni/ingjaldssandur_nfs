import * as T from 'three'
import type { FieldContext } from './field'
import { Parts, dark, ivory, red, rubber, steel, yellow } from './story-machinery-parts'
import { gummiAtHome } from './trailride-gummi'
import type { TrailDrive } from './trailride-drive'

const gold=0xffcf30, ink=0x052337
/** Metres from the ground to the middle of what is waiting there, and its size. It hangs or stands still. */
const high=2, size={quad:1,six:1.5,sled:1.6}
// The wheel and the toolbox stand on the grass, the rope lies in it.
const lies=[.98,.34,.56]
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

function treasure(root:T.Group) {
  const parts=new Parts()
  parts.add(gold,star(5,.51))
  parts.add(ivory,star(5,.48).scale(.63,.63,.5).translate(0,0,.175))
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

export function makeTrailWorld(ctx:FieldContext,play:TrailDrive,machine:T.Object3D) {
  const {root,ground}=ctx
  const gummi=play.kind==='six'?gummiAtHome(ctx,play,machine):undefined
  const group=new T.Group()
  if(play.kind==='sled')treasure(group)
  const cargo=play.kind==='six'?[0,1,2].map(i=>prize(group,i)):[]
  if(cargo.length)cargo[1].rotation.x=-Math.PI/2
  root.add(group)
  let target=-1,yaw=0
  return (dt:number)=>{
    const {run,goal,distance,home}=play
    gummi?.(dt)
    // It faces whoever comes along the way, and stays as it stands.
    if(target!==play.target) {
      target=play.target
      const {path}=play.route,from=path[Math.max(0,play.next-4)]
      yaw=Math.atan2(from.x-goal.x,from.z-goal.z)
    }
    group.visible=play.kind!=='quad'&&!home&&distance<300
    group.position.set(goal.x,ground(goal.x,goal.z)+(play.kind==='six'?lies[play.target]??0:high),goal.z)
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
        Math.sin(Math.PI*u)*1.7+by*u/scale,(s*bx+c*bz)*u/scale)
      p.scale.setScalar(1-.58*u)
    })
  }
}
