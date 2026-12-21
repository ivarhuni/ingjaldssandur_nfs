import * as T from 'three'
import { makeTune } from './cars'
import { castMaterial } from './cast-kit'
import { clamp, eased } from './cutscene'
import { blocking, CastFigure, leanOut, perform, seatInCab, seats, steering, type Act as Gesture } from './cutscene-cast'
import { place, type Pose } from './cutscene-camera'
import { settle, type SetBuilder } from './cutscene-set'
import { drawFogIn } from './cutscene-field'
import { goldPlate } from './cutscenes/neon-night-set'
import { makeMotorbike } from './motorbike'
import { Glows, Puffs } from './cutscenes/night-lights'
import { driftLine } from './drift-line'
import type { CardId } from './kappakort'
import { actorOf } from './kappakort-lines'
import { rivalCar, rivalDriver, type Rival } from './kappalisti'
import { withPlate } from './plates'
import { fjaran } from './rival-run'
import { Shadows } from './shadows'
import { makeVehicle } from './vehicle'
import type { VehicleModel } from './types'

// In the middle of the road, +x right, +z ahead. Time stops for the impact,
// then a 2.8 s stunt plays in the remaining 5.6 s of the card.
export function entrance(id:CardId,t:number,grace=false) {
  const age=Math.max(0,t-.4)*.5, u=clamp(age/2.8), sweep=eased(u), pi=Math.PI
  let x=0,z=0,yaw=0,lift=0,steer=0,speed=0
  if(grace) {
    x=id==='gudni'?2.15:id==='mundi'?-2.15:0
    yaw=x*.1
  } else switch(id) {
    case 'gummi':case 'kristjan':
      z=(id==='gummi'?5:10)*(1-(1-u)**2)-4
      if(id==='kristjan')z-=4.3
      lift=(id==='gummi'?.3:.72)*Math.sin(pi*clamp((u-.1)/.65))**2
      speed=(1-u)*(id==='gummi'?3.57:7.14)
      break
    case 'gudni':case 'mundi': {
      // The uproad driver clears the crossing before the second arrives.
      const left=id==='gudni', a=left?1:-1
      const start=left?0:1.16, phase=clamp((age-start)/2.15)
      const travel=eased(phase,'out')
      x=a*(travel*9-5)
      z=travel*9-7.3
      yaw=a*pi/4
      speed=age>start?(1-phase)*18*Math.SQRT2/2.15:0
      break
    }
    case 'siggi':
      x=6*(eased(u,'out')-.67)
      z=2*u-1
      yaw=1.13-1.45*sweep
      steer=-.55; speed=4.1*(1-u)
      break
    case 'halla':case 'halli': {
      const a=2*pi*sweep, radius=id==='halla'?2.75:2.3
      x=radius*(Math.cos(a)-1)
      z=radius*Math.sin(a)
      yaw=-a-.36*Math.sin(u*pi)
      speed=radius*2.24*6*u*(1-u)
      steer=.65
      break
    }
    case 'logi':case 'eyrun':
      z=-6.2*(1-eased(clamp(u*1.55),'out'))
      yaw=(id==='logi'?-1.12:.2)*eased(clamp((u-.22)*2.3))
      speed=7.6*clamp(1-u*1.55);steer=.54
      break
  }
  return {x,z,yaw,lift,steer,speed}
}

const poseAt=(origin:Pose,id:CardId,t:number,grace:boolean)=>{
  const p=entrance(id,t,grace)
  const {x,z}=place(origin,[p.x,0,p.z])
  return {...p,x,z,yaw:origin.yaw+p.yaw}
}

// Cut two tracks into the snow or wet sand. Sample the same rear axles as
// the car, once per set. Seeking a film changes only the visible index range.
function tyreCircle(root:T.Group,mark:Pose,id:'halli'|'halla',axles:VehicleModel['axles'],ground:(x:number,z:number)=>number) {
  const steps=192,width=(axles.rearTyre?.width??.24)*.45,track=axles.rearTyre?.x??.76
  const vertices:number[]=[],indices:number[]=[]
  for(let i=0;i<=steps;i++) {
    const centre=poseAt(mark,id,.4+5.6*i/steps,false)
    for(const side of [-1,1]) {
      const base=vertices.length/3
      for(const edge of [-1,1]) {
        const {x,z}=place({...centre,y:0},[side*track+width*edge,0,-axles.rear])
        vertices.push(x,ground(x,z)+.034,z)
      }
      if(i)indices.push(base-4,base-3,base,base-3,base+1,base)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setIndex(indices)
  const blue=id==='halli'
  const tyre=new T.Mesh(geo,new T.MeshBasicMaterial({color:blue?0x516889:0x593b2c,
    transparent:true,opacity:blue?.68:.48,side:T.DoubleSide,depthWrite:false}))
  tyre.name=blue?'Kappakort · snjór':'Kappakort · fjara'
  root.add(tyre)
  return (t:number)=>geo.setDrawRange(0,12*Math.floor(steps*clamp((t-.4)/5.6)))
}

function bikeFinish(material:T.Material) {
  const rider=new CastFigure('kristjanG',material)
  const mark={x:0,z:.25,yaw:Math.PI}
  const home=blocking(mark,[],rider)
  const acts:Gesture[]=[steering(mark,.3,1.005,.6),{do:'visor',t:0,arm:'L'},
    {do:'wave',t:.88,dur:2,arm:'L'},{do:'smile',t:.6}]
  const seat={...seats.quad,reach:.01,drop:.54,wide:.24}
  return {root:rider.root,play(t:number) {
    rider.pose(perform(rider,acts,t,{blocking:home,seat}))
  }}
}

export const rivalSet=(id:CardId,grace:boolean,short=false):SetBuilder=>ctx=>{
  const {ground,track}=ctx, root=new T.Group()
  root.name='Kappakort · '+id
  ctx.root.add(root)
  const road=track.at(id==='outline'?90:36)
  const beach=id==='halla'?driftLine(fjaran):undefined
  const {x,z}=beach?beach.at(230,0):road.position
  const mark={x,y:ground(x,z),z,yaw:beach?beach.heading(230):Math.atan2(road.forward.x,-road.forward.z)}
  const material=castMaterial()
  const clear=id==='kristjan'?drawFogIn(ctx.root,grace?85:34):undefined
  const build=(who:Rival)=>{
    const car=rivalCar(who), tune=makeTune(car)
    // The Rally's sealed dark cab has no visible seat or driver to replace.
    if(who==='gummi')tune.cab='retro'
    const rider=who==='kristjan' && grace?bikeFinish(material):undefined
    const model=withPlate(car.id,rivalDriver(who).name,()=>rider?
      makeMotorbike(car,tune,rider.root):makeVehicle(car,tune))
    if(who==='logi')goldPlate(model)
    if(who==='kristjan') {
      const lamp=new Glows(1,'Kappakort · eitt auga')
      lamp.add(0xfff0ce,.58,.023,0,.824,-.95,1.18)
      model.lamps.frame.add(lamp.mesh)
    }
    ctx.prepareVehicle?.(model)
    root.add(model.root)
    const actor=actorOf(who)
    const cab=car.id.startsWith('massey')?seatInCab(model.root,actor,material):undefined
    const window=!cab && who!=='kristjan'?leanOut(model.root,actor,material,
      {side:model.lamps.halfWidth*.98,sill:who==='siggi'?.99:1.02,ahead:.16}):undefined
    const acts:Gesture[]=[
      {do:'smile',t:.2},{do:grace?who==='halla'?'clap':'wave':
        who==='siggi'?'tip':who==='halla'?'shades':who==='eyrun'?'wave':'thumb',
        t:grace?.22:1.86,dur:2.1,arm:'L'},
    ]
    const dust=new Puffs(144,ctx.winter?0xd8f2ff:0xdec7a3,'Kappakort · spray')
    root.add(dust.mesh)
    Shadows.prepare(model.root)
    function frame(t:number,dt:number) {
      const p=poseAt(mark,who,t,grace)
      settle(model,ground,p.x,p.z,p.yaw)
      if(p.lift>0) {
        const pitch=Math.asin(p.lift/(model.axles.rear-model.axles.front))
        model.root.rotation.x+=pitch
        model.root.position.y+=Math.sin(pitch)*model.axles.rear
      }
      model.update(t>.4?dt*.5:0,p.speed,p.steer,p.speed<.3,false,true)
      rider?.play(t)
      cab?.play(t,acts,p.steer)
      window?.play(t,acts,grace?1:eased(clamp((t-1.44)*2.8)))
      let count=0
      if(!grace && t>.4)for(let i=0;i<dust.capacity;i++) {
        const age=(i+.5)/dust.capacity*1.25,born=t-age
        if(born<.4)continue
        const rear=poseAt(mark,who,born,false)
        if(rear.speed<.45)continue
        const side=i%2===0?1:-1, v=Math.sin(i*39.315)
        const at=place({...rear,y:0},[side*(.77+age*(.85+v*.47)),0,-model.axles.rear-age*(.96+v*.7)])
        const y=ground(at.x,at.z)+.09+age*(.43+.22*v)
        dust.set(count++,at.x,y,at.z,.08+age*(.59+v*.22),Math.min(1,rear.speed/3)*(1-age/1.25)*.33)
      }
      dust.commit(count)
    }
    return {model,frame}
  }
  // The frame at the top of the list arrives empty. The road, too.
  const lead=build(id==='outline'?'eyrun':id)
  if(id==='outline')lead.model.root.visible=false
  const second=id==='gudni'?build('mundi'):undefined
  const loop=!grace && (id==='halli'||id==='halla')?tyreCircle(root,mark,id,lead.model.axles,ground):undefined
  const lines=new T.Group()
  lines.position.set(x,mark.y,z)
  lines.rotation.y=-mark.yaw
  root.add(lines)
  if(!grace && id==='halla') {
    const log=new T.Mesh(new T.CylinderGeometry(.105,.155,1.85,9),new T.MeshStandardMaterial({color:0xb38c60}))
    const p=place(mark,[-2.75,0,0])
    log.rotation.z=1.51
    log.position.set(p.x,ground(p.x,p.z)+.15,p.z)
    root.add(log)
  }
  if(!grace && id==='logi') {
    const box=new T.Group()
    box.rotation.y=1.12
    lines.add(box)
    const chalk=new T.MeshBasicMaterial({color:0xfffbe0})
    for(const side of [-1,1])for(const long of [true,false]) {
      const stripe=new T.Mesh(new T.BoxGeometry(long?.075:2.3,.018,long?5.2:.075),chalk)
      stripe.position.set(long?1.17*side:0,.053,long?0:2.6*side)
      box.add(stripe)
    }
  }
  return {
    root,driver:lead.model,ground,dispose:clear,
    pose:(_key,t)=>{
      if(grace || second || id==='outline')return mark
      // Dolly alongside the drift. Keep the horizon steady through the
      // circle, and let the bike grow out of the fog toward the fixed lens.
      const p=entrance(id,short?t*2:t)
      const at=place(mark,[p.x,0,id==='kristjan'?p.z*.43:p.z])
      return {x:at.x,y:ground(at.x,at.z),z:at.z,yaw:mark.yaw}
    },
    rides:()=>false,
    look:(_id,_t,out)=>out.set(x,mark.y+1,z),
    speed:t=>entrance(id,short?t*2:t,grace).speed,
    frame(t,dt) {
      if(id==='outline')return
      if(short){t*=2;dt*=2}
      loop?.(t)
      lead.frame(t,dt)
      second?.frame(t,dt)
    },
  }
}
