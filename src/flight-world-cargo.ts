import * as T from 'three'
import type { FieldContext } from './field'
import type { FlightPlay } from './flight-play'
import { Parts, dark, ivory, pivot, red, steel, tau, yellow } from './story-machinery-parts'

const up=new T.Vector3(0,1,0)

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

function mailbag(root:T.Group,ctx:FieldContext,play:FlightPlay) {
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
    if(index!==p.target){index=p.target;release.set(p.x,p.y-.5,p.z)}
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

function supplyCrate(root:T.Group) {
  const crate=pivot(root,'Flight · rescue load')
  const parts=new Parts()
  parts.box(0x744629,[2,1.38,1.56],[0,.8,0],.035)
  for(let i=0;i<5;i++){
    const wood=i%2?0xf5b258:0xd38538
    for(const sign of [-1,1]){
      parts.box(wood,[2.07,.238,.081],[0,.28+i*.25,.8*sign])
      parts.box(wood,[.081,.238,1.61],[1.04*sign,.28+i*.25,0])
    }
  }
  for(const s of [-1,1]){
    parts.box(dark,[2.22,.16,.24],[0,.084,.56*s])
    parts.box(0xfc5526,[.18,1.55,1.77],[.74*s,.81,0],.032)
    for(const z of [-.65,.65])parts.bar(yellow,.046,[.75*s,1.58,z],[0,2.77,0])
    parts.box(ivory,[.85,.71,.04],[0,.87,.875*s])
    parts.bar(dark,.061,[-.24,.67,.91*s],[.18,.99,.91*s])
    parts.add(dark,new T.TorusGeometry(.12,.043,6,15,tau*.74).rotateZ(1.5).translate(.18,.99,.91*s))
  }
  parts.add(steel,new T.TorusGeometry(.13,.05,7,12).translate(0,2.83,0))
  return {crate,box:parts.finish(crate,'Flight · farm supplies')}
}

function rescue(root:T.Group,ctx:FieldContext,play:FlightPlay) {
  const {crate,box}=supplyCrate(root)
  const placed=deliveries(root,ctx,play,box)
  const rope=new T.Mesh(new T.CylinderGeometry(.042,.042,1,7),new T.MeshStandardMaterial({color:dark}))
  rope.name='Flight · winch'
  const beam=new T.Mesh(new T.CylinderGeometry(.18,6.6,1,26,1,true),new T.MeshBasicMaterial({
    color:0xffe996,blending:T.AdditiveBlending,opacity:.18,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  }))
  beam.name='Flight · searchlight'
  const pool=new T.Mesh(new T.CircleGeometry(5.9,28).rotateX(-Math.PI/2),new T.MeshBasicMaterial({
    color:0xffde70,blending:T.AdditiveBlending,opacity:.74,transparent:true,depthWrite:false,vertexColors:true,
  }))
  const points=pool.geometry.getAttribute('position')
  const colors=new T.BufferAttribute(new Float32Array(points.count*4),4)
  for(let i=0;i<points.count;i++)colors.setXYZW(i,1,1,1,i?.046:1)
  pool.geometry.setAttribute('color',colors)
  pool.frustumCulled=false
  root.add(rope,beam,pool)
  const top=new T.Vector3(),bottom=new T.Vector3(),dir=new T.Vector3()
  function connect(line:T.Mesh){
    dir.subVectors(top,bottom)
    line.position.copy(bottom).lerp(top,.5)
    line.scale.y=dir.length()
    line.quaternion.setFromUnitVectors(up,dir.normalize())
  }
  return (p:FlightPlay,time:number,craft:T.Group)=>{
    placed()
    const {goal,progress}=p
    const search=goal.action==='search'
    const load=goal.action==='lift',unload=goal.action==='deliver'
    const spot=search?p.goals[p.target+1]:goal
    crate.visible=!!spot&&(search||load||unload||p.cargo)
    rope.visible=p.cargo||load&&progress>0
    beam.visible=pool.visible=search&&progress>0&&!!spot
    if(!crate.visible)return
    top.set(0,.485,-.22).applyQuaternion(craft.quaternion).add(craft.position)
    const moving=load?progress:unload?1-progress:0
    const carry=load||unload&&progress>0?T.MathUtils.smootherstep(moving,0,1):p.cargo?1:0
    const sway=Math.min(1,p.speed/15)*carry
    crate.position.set(T.MathUtils.lerp(spot.x,p.x,carry)+Math.sin(time*1.52)*sway*.55,
      T.MathUtils.lerp(ctx.ground(spot.x,spot.z),p.y-5.4,carry),
      T.MathUtils.lerp(spot.z,p.z,carry)+Math.sin(time*1.14)*sway*.51)
    crate.rotation.set(.06*sway*Math.cos(time*1.14),-p.yaw*carry,.06*sway*Math.sin(time*1.52))
    if(beam.visible){
      const swing=(1-T.MathUtils.smoothstep(progress,.22,.87))*Math.sin(progress*8)*14
      const x=spot.x+swing*Math.cos(p.yaw),z=spot.z+swing*Math.sin(p.yaw)
      bottom.set(x,ctx.ground(x,z)+.23,z)
      pool.position.copy(bottom)
      for(let i=0;i<points.count;i++)points.setY(i,ctx.ground(x+points.getX(i),z+points.getZ(i))+.23-bottom.y)
      points.needsUpdate=true
      connect(beam)
    }else if(rope.visible){
      bottom.copy(crate.position)
      bottom.y+=2.89
      connect(rope)
    }
  }
}

export function flightCargo(ctx:FieldContext,p:FlightPlay,craft:T.Group){
  const root=pivot(ctx.root,'Flight · delivery')
  const target=landingTarget(ctx,root)
  const mail=p.id==='plane'?mailbag(root,ctx,p):undefined
  const lift=p.id==='heli'?rescue(root,ctx,p):undefined
  return (time:number)=>{
    const action=p.goal.action
    target(p,action==='deliver'||action==='lift'||action==='mail')
    mail?.(p)
    lift?.(p,time,craft)
  }
}
