import * as T from 'three'
import { cars, makeTune } from '../cars'
import { kollaProps } from '../cast-props'
import { seats } from '../cutscene-cast'
import type { SetBuilder } from '../cutscene-set'
import type { FieldContext } from '../field'
import { Kolla, kollaAt, track } from '../kolla-ghost'
import { leverModel } from '../neon-lever'
import { neon } from '../neon-save'
import { spindrift, stormExposure, valleyLights } from '../storm-night'
import { Parts, pivot, red, steel, yellow } from '../story-machinery-parts'
import { makeVehicle } from '../vehicle'
import { hallDay, hash, troupe } from './hall-day-set'
import { marksA1 } from './marks-a1'
import { marksA6 } from './marks-a6'
import { Glows, Puffs } from './night-lights'

const marks={...marksA1,...marksA6},smooth=T.MathUtils.smoothstep
export function stormHall(ctx:FieldContext,root:T.Group) {
  const group=pivot(root,'Samkomuhúsið · óveður')
  const hall=hallDay(ctx),lights=valleyLights(ctx,group,false)
  const yard=hall.root.getObjectByName('Hlað · möl')
  if(yard)yard.visible=false
  group.add(hall.root)
  const {x,z}=marks['hall.vane'],height=ctx.ground(x,z)+10.2
  const p=new Parts(),vane=pivot(group,'Veðurhani',x,height,z)
  p.bar(steel,.051,[0,-3.4,0],[0,-.06,0])
  p.oval(yellow,[.123,.123,.123],[0,-.2,0])
  p.finish(vane,'Veðurhani · stöng')
  p.bar(yellow,.032,[-.93,0,0],[.98,0,0])
  for(const s of [-1,1])p.bar(yellow,.041,[.67,s*.17,0],[.99,0,0])
  p.box(red,[.39,.33,.045],[-.68,0,0],.02)
  p.oval(0x213849,[.19,.39,.075],[0,.26,0])
  p.oval(yellow,[.109,.113,.086],[.112,.53,0])
  p.bar(red,.082,[.184,.53,0],[.31,.51,0],5,.002)
  const spin=p.finish(vane,'Veðurhani · ör')
  const wall=new Puffs(210,0x8798ad,'Sandsheiði · hríð')
  group.add(wall.mesh)
  return {height,frame(t:number){
    group.visible=t<13
    lights(t)
    spin.rotation.y=1.14+2.1*t+33*smooth(t,4.56,6.5)
    let n=0
    if(t>=5.7&&t<8)for(let i=0;i<wall.capacity;i++){
      const z=-924+(t-5.7)*52+hash(i)*16
      const x=-858+hash(i+.34)*280
      wall.set(n++,x,ctx.ground(x,z)+hash(i+11)*41,z,11+12*hash(i+4),.51*smooth(t,5.7,6.1))
    }
    wall.commit(n)
  }}
}

const ice=marks['hall.ice']
export const hoofSteps=[10.29,11.23,12.17]
export const tugDistance=(t:number)=>hoofSteps.reduce((d,start)=>d+.332*smooth(t,start-.12,start+.5),0)
export function switchPull(t:number) {
  if(t>=13)return 1
  // The first pull almost frees the iced handle. It springs back,
  // then the later pulls each buy just a little more travel.
  const strain=.24*(smooth(t,.19,.57)-smooth(t,.71,.93))+.11*(smooth(t,.94,1.1)-smooth(t,1.1,1.36))
  return strain+.03*smooth(t,.09,.54)+.032*smooth(t,4.6,5.37)+.044*smooth(t,7.67,9)+.03*tugDistance(t)
}

// Short braided links meet at the actual grip, both puppets' palms, the
// hitch and the jaw. Recompute them after posing, including on a seek.
function rope(root:T.Group) {
  const cord=new T.CylinderGeometry(.024,.024,1,8)
  const mesh=new T.InstancedMesh(cord,new T.MeshStandardMaterial({color:0xebbb74,roughness:1}),52)
  mesh.frustumCulled=false
  mesh.name='Stóri rofinn · reipi'
  root.add(mesh)
  const v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),q=new T.Quaternion(),m=new T.Matrix4()
  const up=new T.Vector3(0,1,0),scale=new T.Vector3()
  let n=0
  return {
    begin(){n=0},
    span(from:T.Vector3,to:T.Vector3,sag:number){
      a.copy(from)
      for(let i=1;i<=6;i++){
        b.lerpVectors(from,to,i/6)
        b.y-=sag*Math.sin(i*Math.PI/6)
        v.subVectors(b,a)
        scale.set(1,v.length()+.009,1)
        q.setFromUnitVectors(up,v.normalize())
        a.lerp(b,.5)
        m.compose(a,q,scale)
        mesh.setMatrixAt(n++,m)
        a.copy(b)
      }
    },
    finish(){mesh.count=n;mesh.instanceMatrix.needsUpdate=true},
  }
}

export const switchSet:SetBuilder=(ctx,scene)=>{
  const root=new T.Group(),{ground}=ctx
  ctx.root.add(root)
  const hall=hallDay(ctx),switchgear=leverModel('great'),height=hall.floor(ice.x,ice.z)
  const board=pivot(root,'Stóri rofinn · veggur',ice.x,height,ice.z)
  board.rotation.y=Math.PI/2
  board.add(switchgear.root)
  switchgear.root.getObjectByName('Stóri rofinn · rope')!.visible=false
  root.add(hall.root)
  const crystal=new Parts()
  for(let i=0;i<26;i++){
    const x=-.56+hash(i+.2)*.98,y=1.39+hash(i+2)*.12,d=.14+.27*hash(i)
    crystal.bar(i%2?0xb7e5ff:0xe8fcff,.047,[x,y,.08],[x,y-d,.143],6,.003)
  }
  const frost=crystal.finish(board,'Klaki')
  crystal.pipe(0x2d5581,.014,[[-.41,1.46,.147],[-.32,1.37,.16],[-.37,1.28,.168],[-.18,1.16,.182]])
  const crack=crystal.finish(board,'Sprunga')
  const beams=new Glows(5)
  for(let i=0;i<4;i++)beams.add(0xffe9ac,1.72,0,ice.x+3.5+i*1.21,height+1,ice.z+5.3,.94)
  beams.add(0xf33247,3.39,0,ice.x+.26,height+1,ice.z,.22,0)
  root.add(beams.mesh)
  const expose=stormExposure(ctx)
  const yard=hall.root.getObjectByName('Hlað · möl')
  if(yard)yard.visible=false
  const warm=new T.PointLight(0xffbb70,15,9)
  warm.position.set(ice.x+2,height+2.6,ice.z-2.6)
  root.add(warm)
  const spec=cars.find(c=>c.id==='massey-super')!,driver=makeVehicle(spec,makeTune(spec))
  const line={at(t:number){
    const stop=marks['hall.hitch']
    return {...stop,x:stop.x+4.1*(1-smooth(t,6,7.38)),z:stop.z+.5*smooth(t,7.88,8.95)}
  },speed:(t:number)=>t<6?0:t<7.41?-2.9:t<9.48?7.2:0,steer:()=>0}
  const cast=troupe(ctx,scene,{marks,floor:hall.floor,suit:'feed',hire:['logi'],
    machines:{car:{model:driver,line,driver:{id:'oskar',seat:'cab'},dust:false}},
    hero:(who,t)=>{
      const child=who==='aron',at=marks[child?'hall.rope.aron':'hall.rope.joi']
      return {...at,yaw:t<17?at.yaw:-.26,stage:{seat:3,handle:{at:[child?13:-24,child?77:91,child?26:41],kind:'rope'}}}
    }})
  const ewe=new Kolla(),kit=kollaProps(ewe,cast.material)
  for(const prop of Object.values(kit))prop.visible=false
  const lead=kit.rope.getObjectByName('Rope · lead')!
  root.add(ewe.root,cast.root)
  const backing=track([[ice.x+4.98,ice.z-.94],[ice.x+5.99,ice.z-1.28]],true)
  const cord=rope(root),wave=valleyLights(ctx,root,true),snow=spindrift(root)
  const grip=new T.Vector3(),joint=new T.Vector3(),first=new T.Vector3(),second=new T.Vector3(),tail=new T.Vector3()
  const third=new T.Vector3(),sleeve=cast.company.figure('logi').joint('handL')
  const actor=marks['hall.rope.logi'],logi=cast.company.path('logi',{x:actor.x,z:actor.z,yaw:-Math.PI/2})
  const spray=new Puffs(48,0xe7f5ff,'Ís · spól')
  root.add(spray.mesh)
  return {root,driver,ground,pose:cast.pose,rides:cast.rides,look:cast.look,speed:()=>0,
    frame(t,dt,shot,taps,eye) {
      const thrown=t>=13,back=t>=17,wide=t>=6&&t<9.5||back
      const pull=switchPull(t)
      wave(t)
      expose(.67*(1-smooth(t,13,15.9)),!thrown)
      warm.intensity=thrown?18:8.1
      warm.color.setHex(thrown?0xff825e:0xffd496)
      switchgear.set(pull,t<13?t:0)
      frost.visible=!thrown
      crack.visible=t>=5.08&&!thrown
      cast.frame(t,dt,taps,{hide:[...wide?[]:['car'],...t<2?['aron','joi']:[],...t<4?['logi']:[]]})
      if(t>=4)cast.company.play('logi',t,[{do:'pull',t:4,dur:9}],{blocking:logi,seat:t>=17.61?seats.snow:undefined})
      ewe.root.visible=t>=9.5
      kit.rope.visible=t>9.84
      const step=kollaAt([{do:'tug',t:9.81,dur:3.25},{do:'sit',t:18.15,dur:3}],t,
        {track:backing,distance:tugDistance})
      ewe.pose(step,hall.floor,t)
      const hold=switchgear.grip(pull)
      grip.set(hold.x,hold.y,hold.z).applyAxisAngle(T.Object3D.DEFAULT_UP,Math.PI/2).add(board.position)
      // Until the hitch takes the weight the free end drags on the ice.
      const tension=smooth(t,7.23,7.54)*(1-smooth(t,9.4,9.5))
      const lift=t>=9.84?.51*smooth(t,9.84,10.28)*(1-smooth(t,12.96,13.21)):.76*tension
      joint.set(ice.x+3.94,hall.floor(ice.x+3.94,ice.z)+.053+lift,ice.z)
      first.set(ice.x+1.28,height+.79,ice.z)
      second.set(ice.x+1.68,height+.88,ice.z)
      if(t>=2&&!thrown){
        cast.heroes.aron.hand(0).getWorldPosition(first)
        cast.heroes.joi.hand(0).getWorldPosition(second)
      }
      cord.begin()
      if(!thrown){
        cord.span(grip,first,.038)
        cord.span(first,second,.007)
        if(t>=4){
          sleeve.getWorldPosition(third)
          cord.span(second,third,.036)
          cord.span(third,joint,.036)
        }else cord.span(second,joint,.164)
      } else cord.span(grip,joint,.19)
      if(wide&&t>7.23&&!thrown){
        const at=line.at(t)
        tail.set(at.x-driver.axles.rear-.57,ground(at.x,at.z)+.51,at.z)
        cord.span(joint,tail,.086)
      }
      if(t>9.84||!wide||t<7.23){
        if(t>9.84)lead.getWorldPosition(tail)
        else tail.set(ice.x+4.4,hall.floor(ice.x+4.4,ice.z)+.05,ice.z-.51)
        cord.span(joint,tail,t>9.84?.045:.003)
      }
      cord.finish()
      let n=0
      if(t>7.54&&t<9.5)for(let i=0;i<spray.capacity;i++){
        const at=line.at(t),age=(t+hash(i)*.8)%.8,x=at.x-1-age*2
        spray.set(n++,x,ground(x,at.z)+.13+age*.6,at.z+(i%2?1:-1)*.81,.071+age*.48,.5*(1-age/.8))
      }
      spray.commit(n)
      snow(eye,t,t>=13&&t<17?.26:.96)
    },dispose(){expose(0);neon.show()}}
}
