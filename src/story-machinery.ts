import * as T from 'three'
import { makeVehicle } from './vehicle'
import { Parts, pivot, tau, red, dark, rubber, steel, ivory, yellow } from './story-machinery-parts'
import { makeSnowmobile, type DriverHero } from './story-machinery-snowmobile'
import { trailerSacks } from './story-errands'
import { songFrame } from './story-song-art'
import type { SongDisplay } from './story-song'
import type { StoryId } from './story-book'
import type { Car, Tune, VehicleModel } from './types'

export type StoryTool='none'|'mower'|'rake'|'baler'|'wrapper'|'feed'|'haul'|'wood'|'snowmobile'
const equipment:Record<StoryId,StoryTool>={
  sheep:'none',mow:'mower',rake:'rake',bale:'baler',wrap:'wrapper',
  feed:'feed',rubbish:'haul',bonfire:'wood',snowmobile:'snowmobile',rally:'none'
}
export const storyTool=(id:StoryId)=>equipment[id]

const sides=[-1,1]
const blue=0x156e85
type Implement=Exclude<StoryTool,'none'|'snowmobile'>
type Ground=(x:number,z:number)=>number
export type TrailerAxle={pivot:T.Group,x:number,radius:number,width:number}
export type Baler={frame:T.Group,gate:T.Group,roll:T.Mesh}
type Rig=VehicleModel&{
  // Baler and wrapper take normalized work progress, trailers take a count.
  // A motion reset never discards cargo saved at the current checkpoint.
  setLoad:(value:number)=>void
  wrappingTable?:T.Group
  baler?:Baler
  haul?:ReturnType<typeof trailerSacks>
  song?:SongDisplay
  feedAxle?:TrailerAxle
  woodAxle?:TrailerAxle
}

function markers(g:Parts,x:number,y:number,z:number) {
  for(const s of sides) {
    g.box(dark,[.38,.19,.055],[s*x,y,z],.02)
    g.box(red,[.34,.157,.022],[s*x,y,z+.033])
    for(const d of [-.13,0,.13])g.add(ivory,new T.BoxGeometry(.061,.158,.012)
      .rotateZ(.5*s).translate(s*x+d,y,z+.051))
  }
}

function windrower(parent:T.Group,g:Parts) {
  g.bar(red,.097,[-1.04,.73,1.08],[1.04,.73,1.08])
  const drums=sides.map(s=>{
    const x=1.04*s
    g.bar(red,.057,[0,.56,.08],[x,.73,1.08])
    g.bar(steel,.073,[x,.22,1.08],[x,.77,1.08])
    g.add(yellow,new T.TorusGeometry(1.055,.028,6,44).rotateX(Math.PI/2).translate(x,.52,1.08))
    const wheel=new Parts()
    for(let i=0;i<9;i++){
      const angle=i*tau/9, dx=Math.cos(angle),dz=Math.sin(angle)
      wheel.bar(steel,.029,[0,.4,0],[dx*.92,.28,dz*.92],6)
      for(const r of [.74,.86,.96])wheel.bar(yellow,.014,[dx*r,.32,dz*r],[dx*r+.074*dz*s,.055,dz*r-.074*dx*s],5)
    }
    wheel.bar(red,.34,[0,.34,0],[0,.53,0],24,.23)
    wheel.bar(ivory,.135,[0,.53,0],[0,.58,0],16)
    return wheel.finish(pivot(parent,'Rake rotor',x,0,1.08),'Spring tines')
  })
  return (angle:number)=>{drums.forEach((drum,i)=>{drum.rotation.y=angle*sides[i]})}
}

function mower(parent:T.Group,g:Parts) {
  // Curtain around a low deck with rounded skid shoes at both ends.
  g.box(rubber,[4.36,.19,1.02],[0,.19,.77],.08)
  g.box(yellow,[4.4,.23,1.05],[0,.325,.77],.095)
  g.box(red,[4.29,.12,.97],[0,.454,.77],.057)
  g.box(steel,[4.1,.073,.078],[0,.522,.59],.024)
  g.box(ivory,[4.14,.028,.04],[0,.363,1.292])
  for(const s of sides){
    g.bar(red,.054,[0,1,.19],[s*1.66,.52,.88])
    g.bar(steel,.035,[0,.9,.19],[s*1.09,.55,.84])
    g.box(dark,[.17,.055,.84],[s*2.04,.09,.76],.024)
    for(let i=1;i<=4;i++)g.box(red,[.075,.07,.79],[s*.405*i,.516,.78],.024)
  }
  markers(g,1.75,.46,1.294)
  const drive=new Parts()
  drive.bar(steel,.142,[-.43,0,0],[.43,0,0],20)
  for(let i=0;i<6;i++)drive.add(dark,new T.BoxGeometry(.85,.03,.053).translate(0,.135,0).rotateX(i*tau/6))
  const roller=drive.finish(pivot(parent,'Deck roller',0,.6,.87),'Power takeoff')
  return (angle:number)=>{roller.rotation.x=angle}
}

const trailerTyre={x:1.11,radius:.395,width:.25}

function wheels(parent:T.Group,g:Parts,z:number) {
  const {x:halfTrack,radius,width}=trailerTyre
  const tyre=new Parts()
  g.bar(dark,.076,[-halfTrack,radius,z],[halfTrack,radius,z])
  for(const s of sides) {
    const x=halfTrack*s
    tyre.bar(rubber,.38,[x-width/2,0,0],[x+width/2,0,0],28)
    for(let i=0;i<23;i++)tyre.add(0x282930,new T.BoxGeometry(.24,.035,.076).translate(x,.378,0).rotateX(i*tau/23))
    tyre.bar(steel,.218,[x,0,0],[x+.14*s,0,0],24)
    tyre.bar(dark,.153,[x,0,0],[x+.145*s,0,0],22)
    tyre.bar(red,.092,[x,0,0],[x+.156*s,0,0],10)
    for(let i=0;i<6;i++){
      const y=.122*Math.cos(i*tau/6),d=.122*Math.sin(i*tau/6)
      tyre.bar(ivory,.014,[x+.14*s,y,d],[x+.158*s,y,d],6)
    }
    g.profile(dark,.31,x,[[z-.58,.51],[z-.33,.862],[z+.33,.862],[z+.58,.51],[z+.544,.51],
      [z+.31,.821],[z-.31,.821],[z-.544,.51]])
  }
  // The axle follows the drawbar. Only the mesh beneath it spins.
  const axle=pivot(parent,'Trailer axle',0,radius,z)
  return {pivot:axle,tyre:tyre.finish(axle,'Trailer wheels')}
}

function baler(parent:T.Group,g:Parts) {
  g.bar(dark,.747,[-.782,1.276,1.75],[.782,1.276,1.75],32)
  for(let i=0;i<8;i++)g.add(0x52606b,new T.BoxGeometry(1.484,.04,.039)
    .translate(0,0,.75).rotateX(-.121*i).translate(0,1.276,1.75))
  // The striped bottom lip tips down into a short delivery ramp.
  const gate=pivot(parent,'Baler gate',0,.802,2.555)
  const panel=new Parts()
  panel.box(red,[1.48,.44,.21],[0,.22,0],.055)
  panel.box(ivory,[1.46,.13,.043],[0,.263,.11])
  panel.bar(red,.197,[0,.252,.135],[0,.252,.174],3)
  panel.bar(yellow,.138,[0,.252,.174],[0,.252,.195],3)
  panel.finish(gate,'Baler tailboard')
  for(const s of sides) {
    const x=s*.825
    g.profile(red,.145,x,[[.82,.692],[.82,1.48],[1.217,1.94],[1.7,2.105],[2.22,1.94],[2.596,1.47],[2.57,.76]],.047)
    g.bar(ivory,.53,[x,1.38,1.732],[s*.948,1.38,1.732],24)
    g.bar(blue,.414,[s*.95,1.38,1.732],[s*.96,1.38,1.732],24)
    g.bar(steel,.078,[s*.99,1.42,1.19],[s*.99,1,2.414])
    g.bar(red,.11,[s*.99,1.24,1.7],[s*.99,1,2.417])
    g.bar(dark,.04,[s*.73,.36,.57],[s*.732,.8,.949])
  }
  g.box(red,[1.49,.24,.74],[0,2.007,1.733],.086)
  for(let i=0;i<5;i++)g.box(steel,[1.394,.035,.085],[0,.63,.952+i*.371])
  markers(g,.616,.69,2.64)
  const pickup=new Parts()
  pickup.bar(yellow,.206,[-.9,0,0],[.9,0,0],20)
  for(let i=0;i<6;i++)pickup.add(steel,new T.BoxGeometry(1.79,.063,.07).translate(0,.21,0).rotateX(i*tau/6))
  const reel=pickup.finish(pivot(parent,'Grass pickup',0,.292,.54),'Baler reel')
  const roll=bareHay(parent)
  roll.position.set(0,1.587,2.186)
  return {
    press:{frame:parent,gate,roll},
    turn:(angle:number)=>{reel.rotation.x=angle},
    setLoad:(progress:number,motion=true)=>{
      roll.visible=progress>0
      roll.scale.set(1,progress||1,progress||1)
      roll.rotation.x=motion ? -progress*tau*2 : 0
    }
  }
}

// Jói removes the wrapping before loading the winter feed trailer.
function bareHay(parent:T.Group,tied=false) {
  const roll=new Parts()
  roll.bar(0xc6892e,.593,[-.663,0,0],[.663,0,0],32)
  for(let i=0;i<43;i++){
    const a=tau*i/43
    roll.add(i%3 ? 0xe4b758 : 0xffda72,new T.BoxGeometry(1.3,.017,.05)
      .translate(0,.597,0).rotateX(a))
  }
  for(const s of sides)for(let i=1;i<7;i++)roll.add(0xf4c759,new T.TorusGeometry(i*.083,.019,6,24)
    .rotateY(Math.PI/2).translate(s*.664,0,0))
  if(tied)for(const s of sides) {
    roll.add(0x945a24,new T.TorusGeometry(.603,.018,5,32).rotateY(Math.PI/2).translate(s*.41,0,0))
    roll.add(0xffe7a9,new T.TorusGeometry(.61,.011,5,32).rotateY(Math.PI/2).translate(s*.393,0,0))
  }
  return roll.finish(parent,'Wound hay',new T.MeshStandardMaterial({vertexColors:true,roughness:.85}))
}

function wrapTable(parent:T.Group,g:Parts) {
  const center=pivot(parent,'Wrapping table',0,1.36,1.75)
  bareHay(center)
  const rings=80,segments=36
  const skin=new T.CylinderGeometry(.625,.625,1.42,segments,rings,true).rotateZ(Math.PI/2)
  // Index rings along X, so the moving edge follows the spool from left to
  // right instead of peeling the film off around the circumference.
  const indices:number[]=[]
  for(let i=0;i<rings;i++)for(let j=0;j<segments;j++) {
    const a=i*(segments+1)+j,b=a+segments+1
    indices.push(a,b,a+1,b,b+1,a+1)
  }
  skin.setIndex(indices)
  const film=new Parts()
  film.add(0xfffcea,skin)
  const sheet=film.finish(center,'Bale film')
  const tape=new Parts()
  tape.add(0x159faa,new T.CylinderGeometry(.63,.63,.086,36,1,true).rotateZ(Math.PI/2))
  const band=tape.finish(center,'Film seal')
  const dispenser=new Parts()
  dispenser.box(blue,[.078,.071,.32],[0,-.456,.766])
  dispenser.box(blue,[.081,.92,.092],[0,0,.894])
  dispenser.bar(steel,.036,[0,-.434,.78],[0,.392,.78])
  dispenser.bar(ivory,.105,[0,-.345,.78],[0,.354,.78],18)
  dispenser.bar(yellow,.109,[0,.354,.78],[0,.387,.78],18)
  const carriage=dispenser.finish(pivot(parent,'Film carriage',0,1.36,1.75),'Film spool')
  g.box(blue,[1.85,.104,.122],[0,.89,2.642])
  for(const s of sides) {
    g.bar(dark,.141,[-.812,.697,1.75+s*.366],[.812,.697,1.75+s*.366],18)
    g.bar(steel,.044,[s*.785,.643,.85],[s*.785,.88,2.655])
    g.bar(red,.062,[s*.82,.647,1.68],[s*.82,1.37,1.75])
    g.bar(steel,.114,[s*.706,1.36,1.75],[s*.884,1.36,1.75],14)
  }
  markers(g,.675,.612,2.691)
  function setLoad(progress:number,motion=true) {
    const f=T.MathUtils.clamp(progress,0,1)
    center.rotation.x=motion?f*tau*2:0
    sheet.geometry.setDrawRange(0,Math.round(f*rings)*segments*6)
    band.visible=f>.52
    carriage.position.x=(f-.5)*1.42
  }
  return {wrappingTable:center,setLoad}
}

function trailer(parent:T.Group,g:Parts,tool:'feed'|'wood'|'haul') {
  const feed=tool==='feed',depth=feed?3.86:2.15
  const front=.925,back=front+depth,mid=(front+back)/2
  const color=feed ? red : blue
  g.box(dark,[1.849,.145,depth],[0,.541,mid],tool==='wood'?0:.028)
  for(let i=-4;i<=4;i++)g.box(i%2?0xb07a44:0xc99053,[.196,.051,depth-.05],[i*.2,.634,mid])
  for(const s of sides) {
    const x=s*.92
    g.box(color,[.115,.227,depth],[x,.597,mid],.018)
    for(let i=0;i<=4;i++){
      const z=front+depth*i/4
      g.box(steel,[.068,feed?.41:.61,.063],[x,feed?.789:.878,z])
      g.box(yellow,[.071,.072,.078],[x,.678,z])
    }
    for(const y of (feed?[.959]:[.776,.93,1.085]))g.box(color,[.077,.119,depth],[x,y,mid],.014)
  }
  for(const z of [front,back]){
    g.box(color,[1.88,.278,.114],[0,.65,z],.02)
    if(!feed)for(const y of [.873,1.036])g.box(color,[1.866,.127,.097],[0,y,z],.013)
  }
  markers(g,.691,.636,back+.058)
  const loads:T.Object3D[]=[]
  if(feed){
    const bale=bareHay(parent,true)
    // Darken the compressed lower stalks so each roll reads separately even
    // against bright snow when the real-time shadow map is off.
    const {position,color}=bale.geometry.attributes
    for(let i=0;i<position.count;i++){
      const k=.36+.64*T.MathUtils.smoothstep(position.getY(i),-.08,.53)
      color.setXYZ(i,color.getX(i)*k,color.getY(i)*k,color.getZ(i)*k)
    }
    for(let i=0;i<3;i++) {
      const roll=i?bale.clone():bale
      roll.name='Winter hay'
      roll.position.set(0,1.265,front+.672+1.257*i)
      roll.rotation.y=(i-1)*.038
      if(i)parent.add(roll)
      loads.push(roll)
    }
  } else for(let i=0;i<(tool==='wood'?2:3);i++){
    const load=new Parts()
    if(tool==='wood'){
      const x=sides[i]*.417
      for(let j=0;j<6;j++){
        const y=.723+.133*j
        const offset=x+.043*Math.sin(j*23+i)
        const z=mid+.075*Math.sin(j*1.8+i)
        load.box(j%2?0xeeb773:0xcb864d,[.737,.129,1.817],[offset,y,z],.012)
        load.box(0xf7d19b,[.727,.117,.007],[offset,y,z+.909])
      }
      for(const side of sides)load.box(dark,[.808,.817,.063],[x,1.056,mid+side*.595],.018)
    } else {
      const s=sides[i%2],x=i===2?0:s*.435,z=front+(i===2?1.526:.631)
      const c=i%2?0x34586a:0x28515e
      load.oval(c,[.424,.476,.436],[x,1.107,z],s*.14)
      load.bar(c,.276,[x,1.422,z],[x-.089*s,1.679,z],10,.093)
      load.bar(yellow,.11,[x-.08*s,1.631,z],[x-.088*s,1.701,z])
      load.bar(c,.09,[x-.09*s,1.701,z],[x-.135*s,1.826,z],7,.146)
    }
    loads.push(load.finish(parent,tool==='haul'?'Tied sack':'Clean timber'))
  }
  return {
    setLoad:(count:number)=>{loads.forEach((load,i)=>{load.visible=i<count})},
    haul:tool==='haul'?trailerSacks(loads):undefined,
  }
}

function contact(parent:T.Group,width:number,length:number,z:number,opacity:number) {
  const plane=new T.PlaneGeometry(width*1.45,length*1.56,12,12)
  const uv=plane.getAttribute('uv')
  const rgba=new T.BufferAttribute(new Float32Array(uv.count*4),4)
  for(let i=0;i<uv.count;i++){
    const d=Math.hypot((uv.getX(i)*2-1)**2,(uv.getY(i)*2-1)**2)
    rgba.setXYZW(i,.02,.03,.045,opacity*(1-T.MathUtils.smoothstep(d,.15,.9)))
  }
  plane.setAttribute('color',rgba)
  const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,toneMapped:false,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2})
  const shadow=new T.Mesh(plane,mat)
  shadow.name='Implement shadow'
  shadow.rotation.x=-Math.PI/2
  shadow.position.set(0,.024,z)
  shadow.renderOrder=-2
  parent.add(shadow)
}

function hitch(model:VehicleModel,tool:Implement,ground?:Ground) {
  const trailerRig=tool==='wood'||tool==='feed'||tool==='haul'
  const wide=tool==='rake'||tool==='mower'
  const z=tool==='wood'?2.502:tool==='haul'?2.025:2.11
  const coupling=tool==='wood'?.324:tool==='haul'?.43:.578
  const beam=new Parts()
  beam.bar(dark,.069,[0,coupling,z-.473],[0,coupling,z])
  beam.oval(steel,[.102,.101,.106],[0,coupling,z])
  beam.finish(model.root,'Tow pin')
  const arm=pivot(model.root,'Drawbar',0,coupling,z)
  const parent=pivot(arm,'Farm implement',0,-coupling)
  const g=new Parts()
  for(const s of sides){
    g.bar(dark,.058,[0,coupling,0],[s*(wide?.44:.69),.524,wide?.616:1.044])
    if(wide)g.bar(red,.052,[s*.275,.54,-.083],[0,.975,.187])
  }
  if(wide)g.bar(steel,.057,[0,.93,-.255],[0,.984,.24])
  else g.box(blue,[1.772,.139,tool==='feed'?3.85:2.118],[0,.52,tool==='feed'?2.852:1.802],tool==='wood'?0:.036)
  const axle=tool==='feed'?3.002:trailerRig?2.112:1.755
  const wheelset=wide ? undefined : wheels(parent,g,axle)
  const tyre=wheelset?.tyre
  let turn:((a:number)=>void)|undefined
  let setLoad:((value:number,motion:boolean)=>void)|undefined
  let wrappingTable:T.Group|undefined
  let press:Baler|undefined
  let haul:Rig['haul']
  if(trailerRig)({setLoad,haul}=trailer(parent,g,tool))
  else if(tool==='wrapper')({wrappingTable,setLoad}=wrapTable(parent,g))
  else if(tool==='mower')turn=mower(parent,g)
  else if(tool==='rake')turn=windrower(parent,g)
  else ({turn,setLoad,press}=baler(parent,g))
  setLoad?.(0,true)
  // The wood trailer trades the bevels under the deck for the song string.
  const song=tool==='wood'?songFrame(parent,g):undefined
  if(!song)g.finish(parent,'Equipment frame')
  if(!wide)contact(parent,2.36,tool==='feed'?3.86:2.16,axle,.49)
  const point=new T.Vector3()
  let travel=0,angle=0,animate=true,load=0
  const reset=model.resetMotion,update=model.update
  model.resetMotion=()=>{
    reset?.()
    travel=angle=0
    arm.rotation.set(0,0,0)
    turn?.(0)
    if(tyre)tyre.rotation.x=0
  }
  model.update=(dt,speed,steer,brake,boost,motion=true,twist,rpm)=>{
    update(dt,speed,steer,brake,boost,motion,twist,rpm)
    if(animate!==motion){animate=motion;setLoad?.(load,animate)}
    if(!motion){
      angle=0
      turn?.(0)
    } else if(dt>0){
      angle=(angle+Math.min(10,Math.abs(speed)*1.34)*dt)%tau
      turn?.(angle)
    }
    if(!tyre)return
    travel=(travel-speed*dt/trailerTyre.radius)%tau
    tyre.rotation.x=travel
    const yaw=steer*Math.min(.36,Math.abs(speed)*.056)*Math.sign(speed)
    if(!motion)arm.rotation.y=0
    else if(dt>0)arm.rotation.y+=(yaw-arm.rotation.y)*-Math.expm1(-dt*Math.min(5,Math.abs(speed)*1.4))
    if(ground) {
      // Resolve the second contact plane at the towed axle, pivoting at the pin.
      point.set(Math.sin(arm.rotation.y)*axle,0,z+Math.cos(arm.rotation.y)*axle)
        .applyQuaternion(model.root.quaternion).add(model.root.position)
      arm.rotation.order='YXZ'
      arm.rotation.x=T.MathUtils.clamp(Math.atan2(point.y-.023-ground(point.x,point.z),axle),-.33,.33)
    }
  }
  function loadTool(value:number) {
    if(value===load)return
    load=value
    // A parked demonstration can turn the tines independently of travel.
    if(tool==='rake')turn?.(value*tau)
    setLoad?.(value,animate)
  }
  const rig={wrappingTable,baler:press,haul,song,setLoad:loadTool}
  if(!wheelset || (tool!=='feed' && tool!=='wood'))return rig
  const contactAxle={pivot:wheelset.pivot,...trailerTyre}
  return tool==='feed' ? {...rig,feedAxle:contactAxle} : {...rig,woodAxle:contactAxle}
}

export function makeStoryVehicle(car:Car,tune:Tune,tool:StoryTool,ground?:Ground,driverHero?:DriverHero):Rig {
  const model=tool==='snowmobile' ? makeSnowmobile(tune,ground,driverHero) : makeVehicle(car,tune)
  const rig=tool==='none'||tool==='snowmobile' ? {setLoad:()=>{}} : hitch(model,tool,ground)
  return Object.assign(model,rig)
}
