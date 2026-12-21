import * as T from 'three'
import { cars, makeTune } from '../cars'
import type { Cutscene } from '../cutscene'
import type { SceneSet, SetBuilder } from '../cutscene-set'
import { seats, steering } from '../cutscene-cast'
import { allNeon, neon } from '../neon-save'
import { turnip } from '../saga-props-a2'
import type { SceneBed } from '../scene-cues'
import { makeTrailVehicle } from '../trail-vehicles'
import { makeVehicle } from '../vehicle'
import { duskOver, trottingLights } from './astun-set'
import { facing, troupe } from './hall-day-set'
import { marksA2 as marks } from './marks-a2'
import { Glows } from './night-lights'
import { farmGate } from './set-a2-brekka'

// "Heyljósin", the after-scene of chapter 3: twelve lights all the way home,
// something that trots behind them, and what it dropped.
const smooth=T.MathUtils.smoothstep, dark=3.6, close=8, dropped=8.12, bite=8.6
export const heyljosin:Cutscene={
  id:'s03-end',
  title:{is:'Heyljósin',en:'The Hay Lights'},
  stamp:'sun',
  site:'brekka',
  world:{light:'aurora',winter:false},
  total:10,
  cast:['kristjan','kolla','car'],
  open:0,
  handoff:{vehicle:'massey',mark:'brekka.lane.car',speed:6,liveAt:10},
  shots:[
    {t0:0,dur:dark,out:'dissolve',
      cam:{kind:'wide',on:'brekka.lane',from:[0,.72,0],to:[0,.72,.28],aim:[-.5,2.1,60],fov:50,move:'push',ease:'linear'},
      acts:[
        {who:'kristjan',at:'brekka.lane.quad',t:.3,dur:1.6,do:'smile',toward:'brekka.lane.bale'},
        {who:'kristjan',at:'brekka.lane.quad',t:1.5,dur:1.8,do:'point',toward:'brekka.lane.bales'},
      ],
      lines:[{t:.4,cue:'s03-end-1',who:'kristjan',via:'room',is:'Heyið er komið í hús. Og ljós alla leið heim!',en:'The hay is in. And lights all the way home!',hold:3}],
      cues:[{at:0,cue:'hum',until:3.7,gain:.4}]},
    {t0:dark,dur:close-dark,
      cam:{kind:'wide',on:'brekka.lane',from:[0,.72,.28],aim:[-.5,2.1,60],fov:50,move:'hold'},
      cues:[{at:dark,cue:'wind',until:9.8,gain:.45},{at:5.6,cue:'bell',pos:[160,41,-20],gain:.9}]},
    {t0:close,dur:2,
      cam:{kind:'low',on:'brekka.lane.bale',from:[1.75,.3,3.35],to:[1.6,.29,3.15],aim:[-.12,.42,.9],fov:36,move:'push',ease:'linear'},
      cues:[{at:dropped+.05,cue:'boots-grass',pitch:1.5,gain:.35},{at:bite,cue:'crunch',gain:1},{at:8.8,cue:'button'}]},
  ],
}
export const heyljosinBed:SceneBed={name:'night',steps:[{t:0,level:0,wall:900,lag:.01},{t:.2,level:.34,wall:5000,lag:.6},{t:5.2,level:.06,wall:700,lag:.3},{t:8.9,level:.3,wall:5000,lag:.2},{t:9.7,level:0,wall:2000,lag:.25}]}

export const heyljosinSet:SetBuilder=(ctx,scene,own):SceneSet=>{
  const root=new T.Group(), {ground}=ctx
  root.name='Cutscene · Heyljósin'
  ctx.root.add(root)
  neon.show({...allNeon('off'),brekka:'on',astun:'on',bales:'on'})
  const dusk=duskOver(ctx)
  root.add(dusk.mesh)

  const massey=cars.find(({id})=>id==='massey')!, tractor=own??makeVehicle(massey,ctx.tune(massey))
  const still=(m:{x:number,z:number,yaw:number})=>({at:()=>m,speed:()=>0,steer:()=>0})
  const quad=makeTrailVehicle('quad',massey,makeTune(massey),ground,()=>'joi')
  // The two helmets that ride it in the mission stay at home; langafi has it.
  const saddle=quad.root.getObjectByName('Tandem saddle')
  for(const part of saddle?.children??[])if(!(part instanceof T.Mesh))part.visible=false
  const stand=marks['brekka.lane.quad'], c=Math.cos(stand.yaw), s=Math.sin(stand.yaw)
  const cast=troupe(ctx,scene,{marks,hire:['kristjan'],
    machines:{car:{model:tractor,line:still(marks['brekka.lane.car']),dust:false},
      quad:{model:quad,line:still({x:stand.x+.14*s,z:stand.z-.14*c,yaw:stand.yaw}),dust:false}},
    points:{'brekka.lane.bales':[186.66,ground(186.66,-20.95)+4,-20.95]},
    sits:{kristjan:{seat:seats.quad,hold:[steering(facing(stand),.35,1.26,.72)]}}})
  root.add(cast.root,farmGate(ground,marks['brekka.lane.gate'],2.75))

  const walk=trottingLights(ground,[{x:176,z:-10.5},{x:166,z:-16},{x:157,z:-23.5},{x:147,z:-33}],{count:11,size:1.05,gap:.36,far:1.4})
  root.add(walk.mesh)

  // What she was carrying. It comes round the end of the bale and tips over.
  const roll=marks['brekka.lane.bale'], from=[-1.32,.1] as const, to=[-.02,1.72] as const, long=Math.hypot(to[0]-from[0],to[1]-from[1])
  const prize=turnip(1.55,true), holder=new T.Group(), radius=.17
  holder.add(prize)
  root.add(holder)
  const rc=Math.cos(roll.yaw), rs=Math.sin(roll.yaw), spot=(right:number,ahead:number)=>({x:roll.x+right*rc+ahead*rs,z:roll.z+right*rs-ahead*rc})
  const a=spot(...from), b=spot(...to), axis=new T.Vector3(b.z-a.z,0,-(b.x-a.x)).normalize(), spin=new T.Quaternion(), wobble=new T.Quaternion()
  // It comes to rest with its leaves to the left and the bitten shoulder to the lens.
  const frameOf=(ahead:T.Vector3,up:T.Vector3)=>{const e=ahead.clone().normalize(), n=up.clone().addScaledVector(e,-up.dot(e)).normalize();return new T.Matrix4().makeBasis(e,n,new T.Vector3().crossVectors(e,n))}
  const world=(right:number,up:number,ahead:number)=>new T.Vector3(right*rc+ahead*rs,up,right*rs-ahead*rc)
  const rest=new T.Quaternion().setFromRotationMatrix(frameOf(world(1.62,.45,1.43),world(-1,.72,.9)).multiply(frameOf(new T.Vector3(.5,.24,.83),new T.Vector3(0,1,0)).transpose()))
  // Lit by the bales around it, so the cream of it carries in the dark.
  prize.traverse(o=>{if(o instanceof T.Mesh&&o.material instanceof T.MeshLambertMaterial){o.material.color.setScalar(1.35);o.material.emissive.setHex(0x4a3420)}})
  const shine=new Glows(3,'Heyljósin · á bak við'), behind=spot(-1.25,-.7)
  for(const [i,hex] of [0xfff1c9,0xdff4ff,0xffe0a8].entries())shine.add(hex,.5-.1*i,0,behind.x+.12*i,ground(behind.x,behind.z)+.5+.16*i,behind.z+.05*i,0,.5)
  root.add(shine.mesh)
  const contact=new T.Mesh(new T.CircleGeometry(.2,20).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x05070c,transparent:true,opacity:.5,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}))
  root.add(contact)

  return {
    root,driver:tractor,ground,
    pose:(id,t)=>cast.pose(id,t),
    look(id,t,out) {
      if(id==='kolla')return out.set(160,ground(160,-20)+.8,-20)
      return cast.look(id,t,out)
    },
    rides:id=>cast.rides(id),
    speed:()=>0,
    frame(t,dt,_shot,taps) {
      dusk.on(t<dark)
      cast.frame(t,dt,taps,{hide:['car',...t<dark?[]:['kristjan','quad']]})
      walk.mesh.visible=t>=dark&&t<close
      walk.frame(t,1.5+(walk.length-3)*Math.max(0,(t-4.05)/(close-4.05)),smooth(t,4.05,4.35))
      const near=t>=close-.05
      holder.visible=contact.visible=shine.mesh.visible=near
      if(!near)return
      const u=Math.min(1,Math.max(0,(t-dropped)/.82)), go=1-(1-u)**2.1, d=long*go, age=t-dropped-.82
      const x=a.x+(b.x-a.x)*go, z=a.z+(b.z-a.z)*go, y=ground(x,z)
      holder.position.set(x,y+radius+.035,z)
      contact.position.set(x,y+.055,z)
      // It rolls into the way it will lie, then rocks on its own round belly.
      spin.setFromAxisAngle(axis,-(long-d)/radius)
      wobble.setFromAxisAngle(axis,age>0?.42*Math.exp(-4.2*age)*Math.sin(age*15):0)
      holder.quaternion.copy(wobble).multiply(spin).multiply(rest)
      const away=1-smooth(t,bite+.25,bite+.9)
      for(let i=0;i<3;i++)shine.dim(i,.7*away*(.75+.25*Math.sin(t*6+i*2)))
    },
    dispose() {dusk.dispose();neon.show()},
  }
}
