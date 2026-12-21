import * as T from 'three'
import type { FieldContext } from './field'
import type { FlightPlay } from './flight-play'
import { Parts, dark, ivory, pivot, red, steel, tau } from './story-machinery-parts'

// Follow the actual relief under the marker. The yard slopes are steep
// enough to swallow a flat landing circle even at the smaller farms.
function landingTarget(ctx:FieldContext,root:T.Group) {
  const geometry=new T.RingGeometry(4.8,5.6,48).rotateX(-Math.PI/2)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0xffe460,toneMapped:false,side:T.DoubleSide}))
  mesh.name='Flight · delivery zone'
  root.add(mesh)
  const parts=new Parts()
  parts.bar(steel,.09,[0,0,0],[0,7.75,0])
  parts.box(red,[3.47,1.96,.061],[1.76,6.67,0])
  parts.box(ivory,[2.28,1.32,.084],[1.76,6.67,0])
  for(const s of [-1,1])for(const z of [-.056,.056])
    parts.bar(red,.086,[1.76+s*1.14,7.32,z],[1.76,6.53,z])
  const flag=parts.finish(root,'Flight · mail pennant')
  let at=-1
  return (p:FlightPlay,show:boolean)=>{
    mesh.visible=show
    flag.visible=show&&p.goal.action==='mail'
    if(!show||at===p.target)return
    at=p.target
    const {x,z}=p.goal
    mesh.position.set(x,0,z)
    if(flag.visible) {
      const dx=7*Math.cos(p.goal.yaw),dz=7*Math.sin(p.goal.yaw)
      flag.position.set(x+dx,ctx.ground(x+dx,z+dz),z+dz)
      flag.rotation.y=-p.goal.yaw-.58
    }
    const a=geometry.getAttribute('position')
    for(let i=0;i<a.count;i++)a.setY(i,ctx.ground(x+a.getX(i),z+a.getZ(i))+.24)
    a.needsUpdate=true
    geometry.computeBoundingSphere()
  }
}

// The same parcel stays where it landed when the live animation moves
// on. Re-entering a saved flight restores the scene without replaying it.
function deliveries(root:T.Group,ctx:FieldContext,p:FlightPlay,model:T.Mesh) {
  const parked=p.goals.flatMap((goal,index)=>{
    if(goal.action!=='deliver'&&goal.action!=='mail')return []
    const copy=model.clone()
    copy.name='Flight · delivered '+index
    copy.position.set(goal.x,ctx.ground(goal.x,goal.z),goal.z)
    copy.rotation.y=goal.action==='mail'?-goal.yaw+Math.PI/2:0
    root.add(copy)
    return [{copy,index}]
  })
  return ()=>{
    for(const {copy,index} of parked)copy.visible=p.target>index
  }
}

function mailbag(root:T.Group,ctx:FieldContext,play:FlightPlay,craft?:T.Group) {
  const parcel=pivot(root,'Flight · airmail')
  const parts=new Parts()
  parts.box(red,[2.3,1.76,1.28],[0,.88,0],.22)
  parts.box(0x9d1225,[2.35,.16,1.32],[0,1.49,0],.05)
  for(const x of [-.99,.99])parts.box(dark,[.16,1.76,1.32],[x,.9,0],.03)
  for(const side of [-1,1]){
    parts.box(ivory,[1.48,.88,.04],[0,.81,.661*side])
    for(const x of [-.74,.74])parts.bar(red,.052,[0,.64,.692*side],[x,1.22,.692*side])
  }
  const placed=deliveries(root,ctx,play,parts.finish(parcel,'Flight · mail satchel'))
  const canopy=pivot(parcel,'Flight · parachute',0,1.56,0)
  for(let i=0;i<12;i++){
    const a=i*tau/12
    const shell=new T.SphereGeometry(1,4,8,a,tau/12,0,Math.PI*.48)
      .scale(3.8,2.68,3.8).translate(0,4.25,0)
    parts.add(i%2?0xff332b:ivory,shell)
    parts.bar(ivory,.032,[0,0,0],[-3.78*Math.cos(a),4.42,3.78*Math.sin(a)],5)
  }
  parts.finish(canopy,'Flight · parachute panels',new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.9,emissive:0x33120e,
  }))
  const release=new T.Vector3()
  let index=-1
  return (p:FlightPlay)=>{
    placed()
    const t=p.progress
    parcel.visible=p.goal.action==='mail' && t>0
    if(!parcel.visible){index=-1;return}
    const {x,z}=p.goal
    if(index!==p.target){
      index=p.target
      release.set(p.x,p.y-.5,p.z)
      // The Spitfire drops it from under its pod: the parcel is 1.76 tall, .10 clear.
      const pod=craft?.getObjectByName('hook:mail_pod_release')
      if(pod)pod.getWorldPosition(release).y-=1.76+.1
    }
    const span=T.MathUtils.smoothstep(t,.025,.29)
    const sweep=Math.sin(t*Math.PI)
    const fall=t*t*(2-t)
    parcel.position.set(T.MathUtils.lerp(release.x,x,t)+sweep*Math.sin(t*tau)*2.6,
      T.MathUtils.lerp(release.y,ctx.ground(x,z),fall),T.MathUtils.lerp(release.z,z,t)+sweep*1.55)
    parcel.rotation.set(sweep*.18*Math.sin(t*13),-p.yaw+Math.PI*.5,sweep*Math.sin(t*11)*.19)
    canopy.scale.setScalar(Math.max(.001,span))
    canopy.rotation.z=-parcel.rotation.z*.46
  }
}

export function flightCargo(ctx:FieldContext,p:FlightPlay,craft:T.Group){
  const root=pivot(ctx.root,'Flight · delivery')
  const target=landingTarget(ctx,root)
  const mail=p.id==='plane'?mailbag(root,ctx,p,craft):undefined
  return (time:number)=>{
    const action=p.goal.action
    target(p,action==='deliver'||action==='lift'||action==='mail')
    mail?.(p)
  }
}
