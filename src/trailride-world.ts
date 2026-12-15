import * as T from 'three'
import { FarmKit } from './farm-kit'
import { makeSheep } from './farm-sheep'
import type { FieldContext } from './field'
import { Parts, dark, ivory, red, rubber, steel, yellow } from './story-machinery-parts'
import type { TrailDrive } from './trailride-drive'

const aqua=0x4affec, gold=0xffcf30, ink=0x052337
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
  }else if(play.kind==='sled'){
    parts.add(gold,star(5,.51))
    parts.add(ivory,star(5,.48).scale(.63,.63,.5).translate(0,0,.175))
  }else{
    parts.box(0x208481,[1.68,.48,1.12],[0,-.57,0],.06)
    for(const y of [-.34,-.72])parts.box(aqua,[1.72,.08,1.16],[0,y,0])
    for(const x of [-.65,.65])parts.box(ink,[.08,.55,1.17],[x,-.57,0])
  }
  return parts.finish(root,'Trail · treasure',new T.MeshStandardMaterial({
    vertexColors:true,roughness:.47,metalness:.24,emissive:play.kind==='six'?0x08272b:0x6c4206,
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

// A single shared flight of 3D birds' feet shows the next bends in the grass.
// The field is dotted sparingly, never painted with racing stripes.
function guide(ctx:FieldContext,play:TrailDrive){
  const group=new T.Group(),parts=new Parts()
  for(const s of [-1,1]){
    parts.bar(ink,.164,[0,0,-.53],[s*.77,0,.39],6)
    parts.bar(aqua,.1,[0,.092,-.53],[s*.77,.092,.39],6)
  }
  const marker=parts.finish(group,'Trail · flash',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  const arrows=new T.InstancedMesh(marker.geometry,marker.material,15)
  arrows.name='Trail · waymarks'
  arrows.frustumCulled=false
  arrows.instanceMatrix.setUsage(T.DynamicDrawUsage)
  ctx.root.add(arrows)
  const matrix=new T.Matrix4(),scale=new T.Vector3()
  const {path}=play.route
  const positions=path.map((p,i)=>{
    const q=path[i+1]??p
    return {x:p.x,y:ctx.ground(p.x,p.z)+.33,z:p.z,angle:Math.atan2(p.x-q.x,q.z-p.z)}
  })
  return (time:number)=>{
    let count=0
    const anchor=play.cursor-play.cursor%3
    for(let i=anchor;i<play.next&&count<15;i+=3){
      const p=positions[i]
      const dist=Math.hypot(play.run.x-p.x,play.run.z-p.z)
      if(dist<4||dist>210)continue
      const r=(.72+.26*Math.cos(i*.43-time*4))*(1+.002*dist)
      matrix.makeRotationY(p.angle).setPosition(p.x,p.y,p.z).scale(scale.set(r,1,r))
      arrows.setMatrixAt(count++,matrix)
    }
    arrows.count=count
    arrows.visible=play.phase==='drive'
    arrows.instanceMatrix.needsUpdate=true
  }
}
function flashes(root:T.Group,play:TrailDrive){
  const n=26
  const jewels=new T.InstancedMesh(new T.OctahedronGeometry(.14),new T.MeshBasicMaterial({toneMapped:false}),n)
  jewels.name='Trail · constellation'
  jewels.instanceMatrix.setUsage(T.DynamicDrawUsage)
  jewels.frustumCulled=false
  root.add(jewels)
  const matrix=new T.Matrix4(),s=new T.Vector3(),tint=new T.Color()
  for(let i=0;i<n;i++)jewels.setColorAt(i,tint.setHex([gold,ivory,aqua][i%3]))
  return ()=>{
    const {spark,charged,run}=play
    const pulse=Math.max(spark,Math.min(1,charged/2.8))
    jewels.visible=pulse>0
    if(!jewels.visible)return
    for(let i=0;i<n;i++){
      const a=i*2.4+pulse,r=(1-pulse)*4.5+1.2
      const y=4*pulse*(1-pulse)*(2+i%4)+.6
      matrix.makeRotationY(a).setPosition(run.x+Math.cos(a)*r,y+play.altitude,run.z+Math.sin(a)*r)
        .scale(s.setScalar(pulse*(.6+(i%5)*.25)))
      jewels.setMatrixAt(i,matrix)
    }
    jewels.instanceMatrix.needsUpdate=true
  }
}

export function makeTrailWorld(ctx:FieldContext,play:TrailDrive) {
  const {root,ground}=ctx
  const pointer=guide(ctx,play)
  const particles=new T.Group()
  root.add(particles)
  const flash=flashes(particles,play)
  const group=new T.Group(),beacon=new T.Group()
  const icon=treasure(group,play)
  const cargo=play.kind==='six'?[0,1,2].map(i=>prize(group,i)):[]
  const parts=new Parts()
  parts.add(ink,new T.TorusGeometry(1.38,.153,9,48))
  parts.add(0xffcf38,new T.TorusGeometry(1.38,.093,8,48).translate(0,0,.096))
  parts.finish(group,'Trail · halo',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  const arrow=new Parts()
  for(const s of [-1,1])arrow.bar(aqua,.125,[0,0,0],[s*.74,.56,0])
  arrow.finish(beacon,'Trail · chevron',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  const finish=new Parts()
  for(let i=-3;i<3;i++)for(let j=0;j<3;j++)
    finish.box((i+j)%2?ink:ivory,[.5,.5,.1],[i*.5+.25,j*.5-.5,0])
  const gate=finish.finish(root,'Trail · checkered flag',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  const bolts=new Parts()
  const boltShape=new T.Shape([[-.08,1],[.62,1],[.11,.16],[.54,.16],[-.44,-1],[-.07,-.18],[-.58,-.18]].map(([x,y])=>new T.Vector2(x,y)))
  bolts.add(aqua,new T.ExtrudeGeometry(boltShape,{depth:.08,bevelThickness:.045,bevelSize:.04,bevelSegments:1}))
  bolts.add(ink,new T.TorusGeometry(1.27,.155,7,28))
  bolts.add(aqua,new T.TorusGeometry(1.27,.082,7,28).translate(0,0,.124))
  const bolt=bolts.finish(root,'Trail · helper boost',new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
  root.add(group,beacon)
  const glow=new T.Mesh(new T.TorusGeometry(.94,.024,6,48).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:aqua,toneMapped:false,transparent:true,opacity:.75,depthWrite:false}))
  root.add(glow)
  const clock=new T.Uniform(0)
  const pen=play.kind==='quad'?new FarmKit(ctx.ground,ctx.light,clock).world:undefined
  const flock=pen?makeSheep([0,1,2].map(i=>({
    p:pen.ground(23,7+i*2,Math.PI/2),
    black:i===1,
  })),ctx.light,clock):undefined
  if(flock)root.add(flock)
  return (dt:number)=>{
    const {run,goal,distance,home}=play
    if(ctx.motion!==false)clock.value+=dt
    const time=clock.value
    const y=ground(goal.x,goal.z)
    const angle=Math.atan2(run.x-goal.x,run.z-goal.z)
    group.visible=!home&&distance<300
    group.position.set(goal.x,y+3.3+.25*Math.sin(time*3),goal.z)
    group.rotation.y=angle
    group.scale.setScalar(1+Math.min(distance,130)*.011)
    icon.rotation.z=Math.sin(time*4)*.16
    cargo.forEach((p,i)=>{
      p.visible=i===play.target
      if(!p.visible)return
      // Bring each object in from the ring, over both helmets and into
      // the actual cargo rack, even if the driver approaches in reverse.
      const u=play.winch*play.winch*(3-2*play.winch)
      const bx=run.x-Math.sin(run.yaw)-goal.x,bz=run.z+Math.cos(run.yaw)-goal.z
      const c=Math.cos(angle),s=Math.sin(angle),scale=group.scale.x
      const by=ground(run.x,run.z)+1.17-group.position.y
      p.position.set((c*bx-s*bz)*u/scale,
        .21*(1-u)+Math.sin(Math.PI*u)*1.22+by*u/scale,(s*bx+c*bz)*u/scale)
      p.scale.setScalar(1-.58*u)
      p.rotation.y=time*1.5*(1-u)
    })
    gate.visible=home&&play.phase==='drive'
    gate.position.set(goal.x,y+3.65,goal.z)
    gate.rotation.y=angle
    beacon.visible=play.phase==='drive'&&distance<300
    beacon.rotation.y=angle
    beacon.position.set(goal.x,y+1.18+.09*Math.sin(time*5),goal.z)
    const on=play.bolt
    const index=on>=0?on:play.route.bolts.find(i=>i>=play.cursor && i<play.next&&!play.caught.has(i))
    bolt.visible=index!==undefined&&play.phase==='drive'
    if(index!==undefined){
      const p=play.route.path[index]
      bolt.position.set(p.x,ground(p.x,p.z)+2.7+.18*Math.sin(time*4),p.z)
      const d=Math.hypot(p.x-run.x,p.z-run.z)
      bolt.visible=bolt.visible&&d<150
      bolt.scale.setScalar(on>=0?1.1:.84)
      bolt.rotation.y=Math.atan2(run.x-p.x,run.z-p.z)
    }
    glow.visible=!!play.pulse
    glow.scale.setScalar(2.1+3.5*(1-play.pulse/.42))
    glow.position.set(run.x,ground(run.x,run.z)+.54,run.z)
    pointer(time)
    particles.position.y=ground(run.x,run.z)
    flash()
    if(flock)flock.visible=home&&play.phase==='outro'
  }
}
