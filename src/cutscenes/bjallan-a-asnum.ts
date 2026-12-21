import * as T from 'three'
import type { Cutscene } from '../cutscene'
import type { SceneSet, SetBuilder } from '../cutscene-set'
import { allNeon, neon } from '../neon-save'
import { neonJingle } from '../neon-lever'
import { dressSagaCar } from '../saga-dress'
import type { SceneBed } from '../scene-cues'
import { makeVehicle } from '../vehicle'
import { astunWorkshop, duskOver, inSight, skyline, trottingLights } from './astun-set'
import { troupe, way } from './hall-day-set'
import { marksA2 as marks } from './marks-a2'

// "Bjallan á ásnum", the after-scene of chapter 2: the spanner over Gummi's
// door, and a bell on the ridge that nobody owns up to.
export const bjallan:Cutscene={
  id:'s02-end',
  title:{is:'Bjallan á ásnum',en:'The Bell on the Ridge'},
  stamp:'sun',
  site:'astun',
  world:{light:'aurora',winter:false},
  total:10,
  cast:['aron','joi','gummi','sigurvins','kolla','car'],
  open:0,
  handoff:{vehicle:'cx30',mark:'astun.car',speed:6,liveAt:10},
  shots:[
    // High enough for the spanner to stand on end and wide enough for their feet.
    {t0:0,dur:3.3,out:'dissolve',
      cam:{kind:'wide',on:'astun.door',from:[-2.2,.95,10.4],to:[-2,.95,9.9],aim:[.1,4,-.5],fov:60,move:'push',ease:'linear'},
      acts:[
        {who:'gummi',at:'astun.door',t:.25,dur:2.5,do:'point',toward:'astun.sea'},
        {who:'gummi',at:'astun.door',t:.1,dur:2.9,do:'smile'},
        {who:'aron',at:'astun.aron',t:0,dur:2.6,do:'lookUp',toward:'astun.sign'},
        {who:'joi',at:'astun.joi',t:.1,dur:2.4,do:'glance',toward:'astun.sign'},
      ],
      lines:[{t:.3,cue:'s02-end-1',who:'gummi',via:'room',is:'Nú sést verkstæðið alla leið neðan frá sjó!',en:'Now you can see the workshop all the way from the sea!',hold:2.9}],
      cues:[{at:0,cue:'hum',until:3.4,gain:.4},{at:.1,cue:'ratchet',pos:[-669,30,-1304],gain:.5},{at:2.1,cue:'ratchet',pos:[-669,30,-1304],gain:.4}]},
    // The same frame, and the day is gone.
    {t0:3.3,dur:.5,
      cam:{kind:'wide',on:'astun.door',from:[-2,.95,9.9],aim:[.1,4,-.5],fov:60,move:'hold'},
      cues:[{at:3.3,cue:'wind',until:9.8,gain:.5}]},
    // Three hundred metres up, somebody small is out for a walk.
    {t0:3.8,dur:3.2,
      cam:{kind:'wide',on:'astun.ridge',from:[0,.8,0],aim:[-1.8,3.8,40],aimTo:[2.2,3.4,40],fov:20,move:'pan',ease:'linear'},
      acts:[{who:'kolla',at:'astun.ridge',t:3.8,do:'trot'}],
      lines:[{t:5.4,cue:'s02-end-2',who:'sigurvins',via:'radio',is:'Heyrðuð þið þetta? ...',en:'Did you hear that? ...',hold:1.5}],
      cues:[{at:5,cue:'bell',pos:[-1000,90,-1385],gain:.9}]},
    {t0:7,dur:3,
      cam:{kind:'two',on:'astun.two',from:[.25,1.12,2.5],to:[.22,1.12,2.3],aim:[0,1.14,0],fov:43,move:'push',ease:'linear'},
      acts:[
        {who:'aron',at:'astun.aron.night',t:7,dur:2.6,do:'glance',toward:'astun.crest',face:'oh'},
        {who:'joi',at:'astun.joi.night',t:7.05,dur:.8,do:'glance',toward:'astun.crest'},
        {who:'joi',at:'astun.joi.night',t:7.85,dur:1.6,do:'brows'},
        {who:'joi',at:'astun.joi.night',t:8,dur:1.3,do:'reach',toward:'astun.open'},
        {who:'joi',at:'astun.joi.night',t:8.05,dur:1.5,do:'glance',toward:'aron'},
      ],
      lines:[{t:7.1,cue:'s02-end-3',who:'sigurvins',via:'radio',is:'Æ, nei. Þetta er bara vindurinn.',en:'Ah, no. It is only the wind.',hold:1.8}],
      cues:[{at:8.9,cue:'jingle',notes:neonJingle.astun,gain:.9}]},
  ],
}
export const bjallanBed:SceneBed={name:'night',steps:[{t:0,level:0,wall:900,lag:.01},{t:.2,level:.34,wall:5000,lag:.6},{t:4.7,level:.08,wall:700,lag:.25},{t:7,level:.25,wall:4000,lag:.6},{t:9.7,level:0,wall:2000,lag:.3}]}

export const bjallanSet:SetBuilder=(ctx,scene,own):SceneSet=>{
  const root=new T.Group(), {ground}=ctx
  root.name='Cutscene · Bjallan á ásnum'
  ctx.root.add(root)
  neon.show({...allNeon('off'),brekka:'on',astun:'on'})
  const shop=astunWorkshop(ctx), dusk=duskOver(ctx)
  root.add(shop.root,dusk.mesh)
  const saga=own??makeVehicle(ctx.car,ctx.tune(ctx.car))
  if(!own)dressSagaCar(ctx.car,saga)
  const {x,z,yaw}=marks['astun.car']
  const parked=way([[-1,x-Math.sin(yaw),z+Math.cos(yaw)],[0,x,z],[scene.total,x,z]],yaw)
  const eye=marks['astun.ridge'], up=ground(eye.x,eye.z)+.8
  const crest=skyline(ground,{x:eye.x,y:up,z:eye.z},eye.yaw*180/Math.PI-14,eye.yaw*180/Math.PI+16,24)
  // No fold of the ridge swallows her on the way.
  const kolla=trottingLights(inSight(ground,{x:eye.x,y:up,z:eye.z}),crest,{count:8,size:1.1,gap:.85,far:1.5,lift:-.1})
  root.add(kolla.mesh)
  const seen=crest[12], sea=shop.at(-60,2,24)
  const cast=troupe(ctx,scene,{marks,hire:['gummi'],machines:{car:{model:saga,line:parked,dust:false}},
    points:{'astun.sign':shop.sign.toArray() as [number,number,number],'astun.sea':[sea.x,sea.y,sea.z],'astun.crest':[seen.x,ground(seen.x,seen.z)+4,seen.z],
      // An open hand, out from his side: who knows?
      'astun.open':[-660.42,ground(-660.42,-1299.77)+1.3,-1299.77]},
    hero:(who,t)=>({...marks[t<7?who==='aron'?'astun.aron':'astun.joi':who==='aron'?'astun.aron.night':'astun.joi.night'],stage:{apart:78}})})
  root.add(cast.root)
  return {
    root,driver:saga,ground,
    pose:(id,t)=>cast.pose(id,t),
    look:(id,t,out)=>id==='kolla'?out.set(seen.x,ground(seen.x,seen.z)+.7,seen.z):cast.look(id,t,out),
    rides:id=>cast.rides(id),
    speed:()=>0,
    frame(t,dt,_shot,taps) {
      const night=t>=3.3
      dusk.on(!night)
      shop.frame(t,Number(night))
      kolla.mesh.visible=t>=3.8&&t<7
      // In from the left, and past the middle when the bell rings.
      kolla.frame(t,kolla.length*(.16+.23*(t-3.8)),1)
      cast.frame(t,dt,taps,{hide:t>=3.8&&t<7?['aron','joi','gummi']:t>=7?['gummi']:[]})
    },
    dispose() {dusk.dispose();neon.show()},
  }
}
