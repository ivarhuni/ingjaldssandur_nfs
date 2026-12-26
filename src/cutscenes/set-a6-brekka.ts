import * as T from 'three'
import { cars, makeTune } from '../cars'
import { railDistance, railSpeed, type SetBuilder } from '../cutscene-set'
import { fieldRadio } from '../field-radio'
import { Kolla, kollaAt, track } from '../kolla-ghost'
import { allNeon, neon, neonColor, neonPlaces } from '../neon-save'
import { threeWheels } from '../snow-tracks'
import { answers, relayTime, spindrift, stormExposure, stormFilm } from '../storm-night'
import { makeStoryVehicle } from '../story-machinery'
import { Parts, dark, ivory, pivot, red, steel, yellow } from '../story-machinery-parts'
import { brekkaSet } from './brekka-set'
import { troupe, wornGround } from './hall-day-set'
import { marksA1 } from './marks-a1'
import { marksA6 } from './marks-a6'
import { Glows, Puffs } from './night-lights'
import { stormHall } from './set-a6-hall'

const smooth=T.MathUtils.smoothstep
const marks={...marksA1,...marksA6}
const centre=marks['brekka.trestles']

// Ink, the fold down the middle and seven real glass heads. The three
// outlines are a snowflake, the shelter and the span over the river.
function logbook(parent:T.Group) {
  const root=pivot(parent,'Dagbókin')
  const p=new Parts(),ink=0x36546a
  p.box(0x8a3825,[1.19,.04,.71],[0,0,0],.018)
  for(const s of [-1,1]){
    p.box(0xffedbf,[.564,.03,.67],[s*.289,.022,0],.013)
    p.box(0xa48758,[.504,.006,.009],[s*.29,.04,-.28])
  }
  const glow=new Glows(7)
  const points=neonPlaces.map((id,i)=>{
    const x=(i-4.5)*.111,z=.138*Math.sin(i*1.61-.4)
    p.add(ink,new T.TorusGeometry(.043,.006,5,18).rotateX(Math.PI/2).translate(x,.045,z))
    if(i<7){
      p.oval(neonColor(id),[.038,.023,.038],[x,.05,z])
      glow.add(neonColor(id),.15,0,x,.078,z,.81)
    }
    return [x,.041,z] as [number,number,number]
  })
  p.pipe(ink,.008,points)
  for(const angle of [0,Math.PI/3,2*Math.PI/3]){
    const dx=.059*Math.cos(angle),dz=.059*Math.sin(angle)
    p.bar(ink,.007,[.274-dx,.045,-.16-dz],[.274+dx,.045,-.16+dz])
  }
  p.pipe(ink,.007,[[.34,.044,.188],[.34,.044,.109],[.397,.044,.067],[.454,.044,.109],[.454,.044,.188],[.34,.044,.188]])
  for(const z of [-.12,-.06])p.bar(ink,.008,[.45,.048,z],[.555,.048,z])
  for(const x of [.47,.5,.53])p.bar(ink,.007,[x,.047,-.13],[x,.047,-.05])
  p.finish(root,'Dagbókin · kort')
  root.add(glow.mesh)
  return root
}

function woodwork(parent:T.Group) {
  const p=new Parts(),beam=0x84452c,linseed=0xb97244
  for(let i=0;i<35;i++)p.box(i%3?0x754b39:0x876047,[.353,.17,11.8],[(i-17)*.36,-.092,1.77])
  for(const s of [-1,1]){
    for(let i=0;i<10;i++)p.box(i%2?0x643f34:0x765142,[.338,4.8,.17],[s*(2.75+i*.34),2.38,-4])
    for(let i=0;i<15;i++)p.box(i%3?0x583b34:0x764e36,[.22,.321,12],[s*5.95,.16+i*.33,1.78])
    for(const z of [-3.75,-.98,1.79,4.56]){
      p.box(beam,[.23,4.72,.23],[s*5.48,2.36,z])
      p.bar(linseed,.11,[s*5.55,2.34,z],[s*3.16,4.5,z])
      p.box(linseed,[10.94,.23,.24],[0,4.49,z])
    }
    p.box(linseed,[.19,4.38,.38],[s*2.54,2.19,-3.85])
    p.box(beam,[.18,3.8,.15],[s*2.37,1.9,-3.98])
    for(let j=0;j<3;j++){
      p.box(0xbd8547,[2.43,.65,1.15],[s*4.06,.39+j*.69,-2.84],.1)
      for(const side of [-1,1])p.box(0x61442b,[.031,.691,1.172],[s*4.06+side*.52,.39+j*.69,-2.84])
    }
  }
  p.box(beam,[5.16,.31,.3],[0,3.52,-3.84])
  p.box(0x3e3041,[12,.28,13],[0,4.75,.8])
  p.box(0xb9d4ed,[70,.21,47],[0,-.12,-27.5])
  for(let n=0;n<42;n++){
    p.oval(0xbfd9f3,[2.3,.62+n%3*.35,1.36],[(n-21)*1.58,-.04,-23-.47*Math.sin(n*2)])
  }
  // The strip of blue moonlight connects the doorway to the child.
  p.finish(parent,'Brekka · sperrur og súlur')
  const blue=new T.Mesh(new T.PlaneGeometry(4.6,8),new T.MeshBasicMaterial({color:0x83bef9,opacity:.16,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  blue.rotation.x=-Math.PI/2
  blue.position.set(0,.002,-.23)
  parent.add(blue)

  const desk=pivot(parent,'Vinnubekkur',0,0,-1.8)
  for(const s of [-1,1])for(const side of [-1,1])p.box(beam,[.09,.76,.09],[s*1.5,.38,side*.43])
  p.box(linseed,[3.4,.118,1.16],[0,.72,0],.026)
  p.box(beam,[3.42,.054,.079],[0,.74,.58],.011)
  for(let i=0;i<8;i++)p.bar(steel,.022,[1.03+i*.05,.805,-.17],[.99+i*.05,.805,.12])
  p.finish(desk,'Bekkur · verkfæri')
  const handset=fieldRadio()
  handset.position.set(.74,.905,.14)
  handset.rotation.set(-.18,-.19,0)
  handset.scale.setScalar(.015)
  desk.add(handset)
  const lamp=pivot(desk,'Olíulampi',-1.27,.788,-.11)
  p.bar(0x385057,.129,[0,0,0],[0,.095,0],18)
  p.bar(0x386664,.078,[0,.36,0],[0,.43,0],16)
  p.pipe(steel,.014,[[-.12,.04,0],[-.135,.33,0],[0,.51,0],[.135,.33,0],[.12,.04,0]])
  p.finish(lamp,'Olíulampi · grind')
  const glass=new T.Mesh(new T.SphereGeometry(.087,14,9),new T.MeshBasicMaterial({color:0xffde94}))
  glass.scale.y=1.72
  glass.position.y=.222
  const point=new T.PointLight(0xffa343,5.7,5.7),glow=new Glows(1)
  point.position.set(0,.29,.17)
  glow.add(0xffae4a,.91,0,0,.23,.08,.94)
  lamp.add(glass,point,glow.mesh)
  const seat=pivot(parent,'Hálmbaggi',.72,.19,-.1)
  p.box(0xe1af5b,[.97,.373,.62],[0,0,0],.081)
  for(const x of [-.29,.29])p.box(0x9b773b,[.028,.38,.644],[x,0,0],.013)
  p.finish(seat,'Hálmur')
  const torch=pivot(seat,'Vasaljós',0,.328,.363)
  p.bar(dark,.037,[-.137,0,0],[.11,0,0])
  p.bar(yellow,.055,[.074,0,0],[.16,0,0])
  p.bar(steel,.049,[.16,0,0],[.171,0,0])
  p.finish(torch,'Vasaljós · slökkt')
  torch.rotation.z=-.27
  return {desk,seat,point,book:logbook(parent)}
}

// The winter equipment is dressed on the very tractor seen at the cut.
function attachment(parent:T.Group,blade:boolean) {
  const p=new Parts()
  for(const side of [-1,1])p.bar(red,.06,[side*.43,.59,-.35],[side*.68,.31,-2.05])
  if(blade){
    for(let i=0;i<8;i++){
      const a=(i-3.5)*.15
      p.box(i===0?steel:0xec7626,[3.46,.142,.109],[0,.59+.86*Math.sin(a),-2.98+.86*Math.cos(a)],.021,-a)
    }
    for(const x of [-1.61,1.61]){
      p.bar(yellow,.027,[x,.63,-2.18],[x,1.48,-2.18])
      p.box(red,[.21,.14,.053],[x,1.46,-2.18])
    }
  } else {
    p.bar(0xe6c280,.65,[-.74,.94,-2.1],[.74,.94,-2.1],25)
    for(const x of [-.42,.42])p.add(0xaf8042,new T.TorusGeometry(.648,.024,5,24).rotateY(Math.PI/2).translate(x,.94,-2.1))
  }
  p.finish(parent,blade?'Rauður · tönn':'Kolla · hey')
}

export const winterBrekka:SetBuilder=(ctx,scene)=>{
  const storm=scene.id==='s09-open',root=new T.Group(),{ground}=ctx
  if(storm)stormFilm.watched=0
  ctx.root.add(root)
  const home=brekkaSet(ctx)
  root.add(home.root)
  const autumn=storm?undefined:wornGround(ctx,[-42,-70,39,21],()=>1,{hex:0xcc9947,dark:0x76492e,cell:1.2})
  if(autumn)root.add(autumn)
  const town=storm?stormHall(ctx,root):undefined
  const signs=allNeon('off')
  if(!storm)for(const id of neonPlaces.slice(0,7))signs[id]='on'
  // A cutaway directly over the surveyed barn. The roof and its opaque
  // exterior stay in the world below, outside the interior cameras.
  const level=ground(centre.x,centre.z)+12
  const room=pivot(root,'Brekka · inni',centre.x,level,centre.z)
  const kit=woodwork(room),racer=threeWheels(),kolla=new Kolla()
  kolla.dress({bells:1})
  room.add(racer,kolla.root)
  const approaching=track([[.72,-3.97],[.35,-1.6],[-.04,.13],[.48,.73]])
  const answer=storm?answers(ctx,room):undefined,expose=stormExposure(ctx)
  // Keep the driving sky beneath the cloud bank. Break the cloud on the
  // outward crane, so the chase view has the very same sky as the mission.
  const sky=new T.Mesh(new T.SphereGeometry(570,28,14),new T.MeshBasicMaterial({
    side:T.BackSide,color:storm?0x102540:0xb5745b,transparent:true,depthWrite:false,fog:false,
  }))
  sky.renderOrder=-10
  root.add(sky)
  const snowCar=new Parts()
  snowCar.oval(0xc7dcee,[2.49,.95,1.11],[-.44,.42,-9])
  snowCar.oval(0xc7dcee,[1.39,.86,1.14],[-.45,1.06,-9])
  const buried=snowCar.finish(room,'Bíll undir snjó')
  const flurries=spindrift(root),front=new Puffs(136,0xc5d7f0,'Brekka · hríð')
  root.add(front.mesh)
  const spec=cars.find(c=>c.id==='massey')!,driver=makeStoryVehicle(spec,makeTune(spec),storm?'none':'feed',ground)
  attachment(driver.root,storm)
  const end=marks[storm?'brekka.blade':'brekka.start']
  const rail={launch:scene.total-1.6,at:scene.total,jump:5,speed:6}
  const line={at(t:number){
    const d=railDistance(rail,t)-railDistance(rail,scene.total)
    return {x:end.x+d*Math.sin(end.yaw),z:end.z-d*Math.cos(end.yaw),yaw:end.yaw}
  },speed:(t:number)=>railSpeed(rail,t),steer:()=>0}
  const cast=troupe(ctx,scene,{marks,suit:'feed',floor:()=>level,
    machines:{car:{model:driver,line,dust:false}},hire:storm?['arelia']:['kristjan'],
    tweak(who,pose,t){
      if(!storm||t<18||t>28.91)return
      if(who==='joi'){pose.face='closed';pose.pitch=.19;return}
      const low=1-smooth(t,28.36,28.91)
      pose.pitch=pose.pitch*(1-low)+.41*low
      pose.eyePitch=pose.eyePitch*(1-low)+.12*low
      pose.lean+=.14*low
      pose.brows=[-.26*low,-.26*low]
      if(t<28.45)pose.face='closed'
    },
    hero(who,t){
      if(!storm)return marks[t<20.5?'brekka.call':who==='aron'?'brekka.hat.aron':'brekka.hat.joi']
      if(who==='joi')return marks['brekka.threshold']
      return {...marks[t<29.34?'brekka.bale':'brekka.captain'],stage:{seat:37}}
    }})
  root.add(cast.root)
  if(storm){
    // The normal character shader adds a fill to every face. Leave Afi
    // in silhouette against the snow and give Aron only the barn light.
    const shadow=new T.MeshLambertMaterial({color:0x1e304c,emissive:0x070e1a,side:T.DoubleSide})
    const blue=new T.MeshLambertMaterial({color:0xc2d5fa,vertexColors:true,emissive:0x030612,side:T.DoubleSide})
    for(const who of ['aron','joi'] as const)cast.heroes[who].rig.traverse(mesh=>{
      if(mesh instanceof T.Mesh&&mesh.material.vertexColors&&!mesh.material.transparent)
        mesh.material=who==='joi'?shadow:blue
    })
  }
  const flash=new T.PointLight(0xffedb6,4,5)
  flash.position.set(0,.05,.11)
  cast.heroes.aron.lens.add(flash)
  const moon=new T.PointLight(0x91bcf0,12,8)
  moon.position.set(.84,2.58,-2.6)
  room.add(moon)
  const inside=(id:string)=>id==='brekka.trestles'||id==='brekka.bale'||id==='brekka.captain'
  return {root,driver,ground,speed:line.speed,
    pose(id,t){
      if(id==='hall.vane')return {...marks[id],y:town!.height}
      if(id==='hall.blackout'||id==='brekka.house'){
        const mark=marks[id]
        return {...mark,y:ground(mark.x,mark.z)}
      }
      return cast.pose(id,t)
    },
    look:cast.look,rides:id=>id==='hall.vane'||inside(id)||cast.rides(id),
    frame(t,dt,shot,taps,eye) {
      if(storm&&dt>0)stormFilm.watched=t
      const indoor=inside(shot.cam.on)
      room.visible=indoor
      const clear=storm?smooth(t,39.5,41.96):smooth(t,4.5,5.1)
      const dark=storm?.86*smooth(t,4.5,10)+.13*smooth(t,12.5,13.2)-.08*smooth(t,29.1,29.44):.48
      expose(dark*(1-clear),storm&&t>=relayTime('hall',false))
      sky.visible=!indoor&&clear<1
      sky.position.copy(eye)
      sky.material.opacity=(1-clear)*(storm?.78+.2*smooth(t,4.5,8):.29)
      home.root.visible=!indoor&&(!storm||t>13)
      home.frame(t,storm?0:1)
      if(autumn){
        autumn.visible=t<4
        autumn.material.opacity=1-smooth(t,.2,4)
      }
      if(storm)town!.frame(t)
      else neon.show(signs)
      const call=storm?t<18:t>=11&&t<20.5
      kit.desk.visible=call||!storm
      kit.book.visible=storm?!call:t>=16&&t<20.5
      kit.book.position.set(storm?1.44:.06,storm?.065:.79,storm?.6:-1.81)
      kit.book.scale.setScalar(storm?.72:1)
      kit.seat.visible=storm&&!call&&t<29.34
      kit.point.intensity=(storm?6.7:8)+.28*Math.sin(t*17)
      // Soft snow bounce on the near side of the face. The doorway
      // stays unlit, and the answering cars take over on the reverse.
      const low=storm&&t>=18&&t<29.34
      if(low)moon.position.set(1.84,1.96,1.54)
      else moon.position.set(.84,2.58,-2.6)
      moon.color.setHex(low?0xbcd6ff:0x91bcf0)
      moon.intensity=storm?t<18?4.5:low?4.1:5.7:19
      flash.visible=storm&&t>29.79&&t<36
      buried.visible=storm&&t<29.34
      racer.visible=storm?t>=18&&t<29.34:t<11
      racer.position.set(storm?-1.68:-.21,.56,storm?.09:0)
      kolla.root.visible=storm?t>=22&&t<28:t>=5&&t<11
      if(kolla.root.visible){
        const pose=storm?kollaAt([{do:'lieDown',t:23.9,dur:5}],t,
          {track:approaching,distance:u=>approaching.length*smooth(u,22,24.04)}):
          kollaAt([{do:'headUp',t:6.1,dur:4.6}],t,{stand:{x:1.19,z:.65,yaw:-Math.PI/2}})
        if(!storm)pose.rise=-.093
        kolla.pose(pose,undefined,t)
      }
      if(storm)answer!(t)
      const only=storm?t<13?[]:t<18?['arelia']:t<28?['aron','joi']:t<39.5?['aron']:['car']:
        t<5?[]:t<9?['kristjan']:t<11?[]:t<16?['aron']:t<20.5?[]:t<22?['aron','joi']:['car']
      cast.frame(t,dt,taps,{only})
      flurries(eye,t,storm?t<13||t>=29.34?1.4:0:indoor?0:smooth(t,.12,4))
      let n=0
      if(!storm&&t<5)for(let i=0;i<front.capacity;i++){
        const u=smooth(t,0,4),x=-40+u*52+5*Math.sin(i*4.56)
        front.set(n++,x,ground(x,-18)+1+i%6*1.92,-48+(i*13.47)%60,5.5+i%5,(.12+u*.2)*(1-smooth(t,3.29,4.69)))
      }
      front.commit(n)
    },
    dispose(){expose(0);neon.show()},
  }
}
