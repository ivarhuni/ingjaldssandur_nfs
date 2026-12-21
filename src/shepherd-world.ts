import * as T from 'three'
import { FarmKit } from './farm-kit'
import { makeSheep } from './farm-sheep'
import { ring } from './ear'
import type { FieldContext } from './field'
import { trot } from './story-world-flock'
import { fold, type ShepherdPlay } from './shepherd-play'

const charcoal=0x1b2534, shell=0xff5a15, white=0xf2f5ee, teal=0x11ded5
const sides=[-1,1]
function quad(ctx:FieldContext) {
  const kit=new FarmKit(()=>0,ctx.light)
  const p=kit.world
  // Landing skids, belly camera and a stepped orange battery housing.
  p.box(charcoal,0,0,0,.41,.13,.61)
  p.box(white,0,.073,0,.44,.095,.58)
  p.box(shell,0,.13,.025,.375,.06,.465)
  p.box(shell,0,.055,-.295,.34,.1,.105)
  p.box(charcoal,0,.052,.307,.36,.107,.042)
  p.box(teal,0,.058,.333,.26,.045,.014)
  p.box(charcoal,0,-.11,-.23,.22,.14,.19)
  p.shape('drum',0x60788a,0,-.12,-.335,.152,.05,.152,0,Math.PI/2)
  p.shape('drum',charcoal,0,-.12,-.368,.11,.034,.11,0,Math.PI/2)
  for(let i=0;i<4;i++)p.box(charcoal,0,.162,.112+.035*i,.19,.006,.013)
  for(const x of sides) {
    p.box(white,x*.06,.162,-.073,.04,.01,.18,x*.02)
    p.beam(charcoal,[x*.19,-.227,-.27],[x*.19,-.227,.25],.034)
    for(const z of sides) {
      p.beam(white,[x*.12,-.042,z*.17],[x*.19,-.22,z*.17],.036)
      p.beam(charcoal,[x*.09,.013,z*.12],[x*.43,.025,z*.39],.069,.085)
      p.beam(shell,[x*.23,.062,z*.233],[x*.385,.071,z*.356],.044,.067)
      p.shape('drum',charcoal,x*.43,.051,z*.39,.14,.16,.14)
      p.shape('drum',z===1?shell:teal,x*.43,.11,z*.39,.145,.039,.145)
      p.shape('ring',charcoal,x*.43,.13,z*.39,.637,.637,.155,0,Math.PI/2)
      p.shape('drum',white,x*.43,.162,z*.39,.067,.035,.067)
    }
  }
  const root=kit.finish()
  root.name='Brekka · quadcopter'
  const blades=new T.InstancedMesh(new T.BoxGeometry(.57,.012,.046),
    new T.MeshLambertMaterial({color:0x384151}),4)
  const disks=new T.InstancedMesh(new T.CircleGeometry(.285,28).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0xc8f3ff,transparent:true,opacity:.2,depthWrite:false}),4)
  const matrix=new T.Matrix4()
  function spin(t:number) {
    let i=0
    for(const x of sides)for(const z of sides) {
      matrix.makeRotationY(x*z*t*28+i*2).setPosition(x*.43,.147,z*.39)
      blades.setMatrixAt(i,matrix)
      if(!t)disks.setMatrixAt(i,matrix)
      i++
    }
    blades.instanceMatrix.needsUpdate=true
  }
  spin(0)
  root.add(blades,disks)
  const shade=new T.Mesh(new T.CircleGeometry(.53,18).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x162335,transparent:true,opacity:.34,depthWrite:false}))
  ctx.root.add(root,shade)
  return (play:ShepherdPlay,t:number)=>{
    const {x,z,vx,vz,altitude,yaw}=play.drone
    const y=ctx.ground(x,z)
    root.position.set(x,y+altitude+Math.sin(t*3)*.039,z)
    const lean=ctx.motion===false||play.phase!=='drive'?0:.009
    root.rotation.set((vz*Math.cos(yaw)-vx*Math.sin(yaw))*lean,-yaw,
      -(vx*Math.cos(yaw)+vz*Math.sin(yaw))*lean,'YXZ')
    shade.position.set(x,y+.05,z)
    shade.rotation.set(ctx.ground(x,z-.5)-ctx.ground(x,z+.5),0,ctx.ground(x+.5,z)-ctx.ground(x-.5,z))
    shade.material.opacity=.36-altitude*.014
    if(ctx.motion!==false)spin(t)
    return root.position
  }
}

function paddock(ctx:FieldContext,play:ShepherdPlay) {
  const clock=new T.Uniform(0)
  const kit=new FarmKit(ctx.ground,ctx.light,clock)
  const yard=kit.world.ground(fold.x,fold.z)
  // A U of pale timber with cyan-topped gateposts and open swing gates.
  const gates:T.Group[]=[]
  const run=[...Array.from({length:7},(_,i)=>[-i*2,-6]),
    ...Array.from({length:6},(_,i)=>[-12,-4+i*2]),
    ...Array.from({length:6},(_,i)=>[-10+i*2,6])]
  for(let i=0;i<run.length;i++) {
    const [x,z]=run[i]
    const p=yard.ground(x,z)
    p.shape('post',0xb48b63,0,.67,0,.16,1.45,.16)
    p.box(white,0,1.31,0,.19,.15,.19)
    if(i) {
      const [a,b]=run[i-1],prev=yard.ground(a,b)
      for(const y of [.42,.94])
        p.beam(0xe6c290,[0,y,0],[a-x,y+prev.origin.y-p.origin.y,b-z],.126,.083)
    }
    if(x)continue
    p.box(0x147676,0,1.72,0,.17,1.26,.17)
    p.box(teal,0,2.19,0,.18,.25,.18)
    p.box(0xfbbc36,0,2,Math.sign(z)*.64,.066,.53,1.2)
    p.box(white,0,2,Math.sign(z)*.42,.071,.534,.15)
    const leaf=new FarmKit(()=>0,ctx.light)
    const gate=leaf.world
    gate.box(0x227879,5.91,.68,0,.15,1.32,.15)
    gate.box(0x227879,3,.78,0,.09,1,.09)
    for(const y of [.32,.85,1.25])gate.box(0xd4dedc,3,y,0,5.92,.075,.075)
    gate.beam(0xd4dedc,[0,.3,0],[3,1.25,0],.075)
    gate.beam(0xd4dedc,[3,1.25,0],[5.9,.3,0],.075)
    const hinge=leaf.finish()
    hinge.position.copy(p.origin)
    gates.push(hinge)
    ctx.root.add(hinge)
  }
  const yardMesh=kit.finish()
  yardMesh.name='Brekka · open sheepfold'
  const animals=play.flock.map(({x,z,black})=>({p:kit.world.ground(x,z),black}))
  const fleece=makeSheep(animals,ctx.light,clock) as T.InstancedMesh<T.BufferGeometry,T.MeshLambertMaterial>
  const stride=new T.InstancedBufferAttribute(new Float32Array(animals.length*2),2)
  fleece.geometry.setAttribute('stride',stride)
  trot(fleece.material)
  trot(fleece.customDepthMaterial!)
  const shadows=new T.InstancedMesh(new T.CircleGeometry(1,12).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x211628,transparent:true,opacity:.26,depthWrite:false}),animals.length)
  for(const mesh of [fleece,shadows]) {
    mesh.frustumCulled=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  ctx.root.add(yardMesh,fleece,shadows)
  const m=new T.Matrix4(),scale=new T.Vector3()
  let closed=0
  return (time:number,dt:number)=>{
    clock.value=time
    if(play.phase==='outro')closed=ctx.motion===false?1:Math.min(1,closed+dt*.72)
    const swing=T.MathUtils.lerp(-.53,Math.PI/2,closed*closed*(3-2*closed))
    gates.forEach((gate,i)=>{
      const yaw=swing*sides[i]
      const {x,y,z}=gate.position
      const end=ctx.ground(x+6*Math.cos(yaw),z-6*Math.sin(yaw))
      gate.rotation.set(0,yaw,Math.atan2(end-y,6),'YXZ')
    })
    for(let i=0;i<animals.length;i++) {
      const {x,z,yaw,vx,vz,cycle,black,group,safe}=play.flock[i]
      const c=Math.cos(yaw)*.5,s=Math.sin(yaw)*.5,y=ctx.ground(x,z)
      // The black ewe of the group that is being looked for wears the bell.
      if(black&&!safe&&group===play.round)ring('kolla',x,y,z,Math.hypot(vx,vz))
      m.makeRotationY(yaw).setPosition(x,y,z)
      m.elements[1]=ctx.ground(x+c,z-s)-ctx.ground(x-c,z+s)
      m.elements[9]=ctx.ground(x+s,z+c)-ctx.ground(x-s,z-c)
      m.scale(scale.setScalar(i%3===1?1:1.18))
      fleece.setMatrixAt(i,m)
      m.scale(scale.set(.5,1,.79)).setPosition(x,y+.043,z)
      shadows.setMatrixAt(i,m)
      if(ctx.motion!==false)stride.setXY(i,cycle,Math.min(1,Math.hypot(vx,vz)*.64))
    }
    stride.needsUpdate=fleece.instanceMatrix.needsUpdate=shadows.instanceMatrix.needsUpdate=true
  }
}

// Project each segment onto its own ground sample rather than letting
// a flat circle disappear into the cut bank as the formation moves.
function beacon(ctx:FieldContext) {
  const segments=40
  const mesh=new T.Mesh(new T.RingGeometry(.91,1,segments),
    new T.MeshBasicMaterial({color:teal,side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false}))
  mesh.frustumCulled=false
  const points=mesh.geometry.getAttribute('position')
  ctx.root.add(mesh)
  return (x:number,z:number,r:number,opacity:number,color:number)=>{
    mesh.visible=opacity>0
    if(!mesh.visible)return
    mesh.material.opacity=opacity
    mesh.material.color.setHex(color)
    for(let i=0;i<=segments;i++) {
      const a=i*Math.PI*2/segments
      const dx=r*Math.sin(a),dz=r*Math.cos(a)
      const h=ctx.ground(x+dx,z+dz)+.115
      points.setXYZ(i,x+dx*.91,h,z+dz*.91)
      points.setXYZ(i+segments+1,x+dx,h,z+dz)
    }
    points.needsUpdate=true
  }
}

export function shepherdWorld(ctx:FieldContext,play:ShepherdPlay) {
  const drone=quad(ctx),animals=paddock(ctx,play),goal=beacon(ctx),pulse=beacon(ctx)
  const arrow=new T.Mesh(new T.ConeGeometry(.58,1.13,6),
    new T.MeshBasicMaterial({color:0xffd043,toneMapped:false}))
  arrow.rotation.z=Math.PI
  ctx.root.add(arrow)
  const eye=new T.Vector3(),aim=new T.Vector3()
  let time=0,bearing=play.drone.yaw
  return (dt:number)=>{
    const {drone:d,target,phase}=play
    const motion=ctx.motion!==false
    if(motion)time+=dt
    const p=drone(play,time)
    animals(time,dt)
    const driving=phase==='drive'
    const guide=driving&&!play.free
    const herding=play.herding
    const point=herding?fold:target
    const range=Math.hypot(d.x-point.x,d.z-point.z)
    const show=guide&&(!herding||d.x>fold.x+11)
    goal(point.x,point.z,herding?4:play.found?2.4:5,show?.88:0,herding?0xffda56:teal)
    arrow.visible=show && range>8
    arrow.scale.setScalar(Math.min(4,1+Math.max(0,range-14)*.03))
    arrow.position.set(point.x,ctx.ground(point.x,point.z)+2.6+arrow.scale.x+Math.sin(time*3)*.26,point.z)
    pulse(d.x,d.z,motion?2+(1-play.pulse)*13:3.5,driving?play.pulse*.78:0,0xffe383)
    if(phase==='intro') {
      eye.set(p.x+4.1,p.y+1.25,p.z+1.85)
      aim.set(20,p.y-4.6,6)
      ctx.draw(eye,aim,51,dt)
      return
    }
    if(phase==='outro') {
      eye.set(fold.x+8,ctx.ground(fold.x,fold.z)+12,fold.z+14)
      aim.set(fold.x-3,ctx.ground(fold.x,fold.z)-.45,fold.z-.9)
      ctx.draw(eye,aim,49,dt)
      return
    }
    const look=d.yaw
    bearing+=Math.atan2(Math.sin(look-bearing),Math.cos(look-bearing))*(dt&&motion?-Math.expm1(-dt*9):1)
    const dx=Math.sin(bearing),dz=-Math.cos(bearing)
    const height=d.altitude
    const back=5.15,rise=2.42+height*.2
    const ex=p.x-dx*back,ez=p.z-dz*back
    eye.set(ex,Math.max(p.y+rise,ctx.ground(ex,ez)+3),ez)
    const lead=11.5+height*.7
    const ax=p.x+lead*dx,az=p.z+lead*dz
    aim.set(ax,p.y-height+1.65,az)
    ctx.draw(eye,aim,56,dt)
  }
}
