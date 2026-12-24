import * as T from 'three'
import { makeTune } from '../cars'
import { held, keys, sunglasses } from '../cast-props'
import { seats } from '../cutscene-cast'
import { makeView, shotView } from '../cutscene-camera'
import type { MarkPoint, SetBuilder } from '../cutscene-set'
import { allNeon, neon } from '../neon-save'
import { rivalCar } from '../kappalisti'
import { road624 } from '../road-624'
import { stageDress } from '../saga-dress'
import { livingRung } from '../saga-props-a2'
import { hotPot, paleShape, shorePorch, washLine } from '../saga-props-a3'
import { Parts, pivot } from '../story-machinery-parts'
import { makeVehicle } from '../vehicle'
import { duskOver } from './astun-set'
import { rollOut, seatAt, troupe, type Way } from './hall-day-set'
import { marksA3 as marks, roverRail } from './marks-a3'
import { asked } from './snuran'

const smooth=T.MathUtils.smoothstep
const park=(mark:MarkPoint):Way=>({at:()=>mark,speed:()=>0,steer:()=>0})
const rise:Way={
  at(t){
    const {position,forward}=road624.at(8290+(t-2.5)*14)
    return {x:position.x,z:position.z,yaw:Math.atan2(forward.x,-forward.z)}
  },
  speed:()=>14,steer:()=>0,
}

// The insert has hand doubles. Breathing space for the adult actors stays
// intact, even when the ring is nearly as tall as the frame.
function passingKeys(){
  const root=new T.Group(),ring=pivot(root,'Lyklakippa'),metal=new Parts()
  metal.add(0xe1e8ec,new T.TorusGeometry(.048,.006,8,28))
  metal.box(0x1c333b,[.066,.077,.025],[0,-.076,0],.012)
  metal.oval(0x38bc9b,[.018,.018,.01],[0,-.075,.012])
  metal.box(0xf8bd4f,[.022,.095,.013],[0,-.154,0])
  for(let i=0;i<3;i++)metal.box(0xeeb341,[.012,.009,.01],[.013,-.153-.02*i,0])
  metal.finish(ring,'Varadekkið')
  const hands=[-1,1].map(s=>{
    const glove=pivot(root,'Lófi'),p=new Parts(),skin=s>0?0xf5be96:0xe1a47d
    p.bar(s>0?0x227578:0x314a66,.09,[s*.058,0,0],[s*.65,-.05,0],12,.132)
    p.oval(skin,[.12,.047,.098],[0,0,0])
    for(let i=0;i<4;i++)p.oval(skin,[.088-(i===3?.018:0),.022,.022],[-s*.1,.008,(i-1.5)*.043])
    p.oval(skin,[.066,.032,.034],[-s*.009,.03,.08])
    p.finish(glove,'Hönd')
    return glove
  })
  return {root,frame(t:number){
    const reach=smooth(t,23.17,24.05),pass=smooth(t,24.16,24.59),away=smooth(t,24.58,25.74)
    hands[0].position.set(-.67+.57*reach-.32*away,.873-.03*away,.01)
    hands[1].position.set(.121+.38*pass,1.14+.06*pass,0)
    ring.position.set(.005-.056*pass-.32*away,1.117-.171*pass-.03*away,.056)
    ring.rotation.set(-1.46*pass,0,.1*Math.sin(4*t)+.76*pass,'ZXY')
  }}
}

export const saebolSet:SetBuilder=(ctx,scene,own)=>{
  const {ground}=ctx,end=scene.id==='s04-end',root=new T.Group()
  root.name='Sæbólsvík'
  ctx.root.add(root)
  neon.show({...allNeon('off'),brekka:'on',astun:'on',bales:'on',saebol:end?'on':'off'})
  const pot=hotPot(),wash=washLine(end),insert=passingKeys(),dusk=end?duskOver(ctx):undefined
  const stand=(obj:T.Group,m:MarkPoint)=>{
    root.add(obj);obj.position.set(m.x,ground(m.x,m.z),m.z)
  }
  stand(pot.root,marks['saebol.pot'])
  stand(wash.root,marks['saebol.wash'])
  stand(insert.root,marks['saebol.keys'])
  if(end){
    const porch=shorePorch()
    stand(porch,marks['saebol.stoop'])
    porch.rotation.y=Math.PI-marks['saebol.stoop'].yaw
  }
  const shape=paleShape()
  root.add(shape.root)
  if(dusk)root.add(dusk.mesh)
  const rover=own??makeVehicle(ctx.car,ctx.tune(ctx.car))
  const line=park(marks['saebol.rover']),roverLine=end?line:rollOut(line,roverRail)
  // Both seats sit in the Land Rover's front door windows, on the same
  // axle-height plane as its body even as the yard slopes off to the sea.
  const cabin={seats:{joi:new T.Vector3(.38,1.48,-.035),aron:new T.Vector3(-.36,1.34,-.065)}}
  const prepare=(who:'aron'|'siggi'|'halla')=>{
    const car=rivalCar(who)
    return makeVehicle(car,{...makeTune(car),wing:false,neon:false})
  }
  const cx30=end?undefined:prepare('aron'),dress=cx30&&stageDress(cx30,1)
  const cast=troupe(ctx,scene,{
    marks,hire:['betty',{id:'siggi',legs:false},{id:'halla',legs:false}],
    machines:{
      car:{model:rover,line:roverLine,dust:end?false:{from:28.5,count:62}},
      ...cx30?{
        rival:{model:cx30,line:rise,dust:{from:0,count:70}},
        volvo:{model:prepare('siggi'),line:park(marks['saebol.volvo']),dust:false},
        cx3:{model:prepare('halla'),line:park(marks['saebol.cx3']),dust:false},
      }:{},
    },
    hero(who,t){
      if(end||t<16)return
      if(t<20)return {...marks[who==='aron'?'saebol.aron':'saebol.joi'],stage:{pot:[26,83,46]}}
      if(t<23)return marks[who==='joi'?'saebol.take':'saebol.by-afi']
      if(t>=26)return seatAt(who,cabin,rover,roverLine.at(t),ground)
    },
    tweak(who,pose,t){
      if(end||who!=='joi'||t<29||t>=30.32)return
      // The back of the Rover is opaque. Bring just his two fingers out
      // of the open side window while his weight stays in the driver's seat.
      const w=smooth(t,29,29.28)*(1-smooth(t,29.98,30.32))
      const hand=pose.hands[1]
      hand.curl=[.8,.025,.04,.92,.96]
      hand.layers.push({w,shape:{of:'floor',at:[61,146,1],by:'wrist',fingers:[.35,1,-.08],palm:[-.08,0,-1],
        elbow:[.64,-.96,.4],curl:hand.curl}})
    },
  })
  root.add(cast.root)
  // The player's own car must survive disposal of the opening's scenery.
  if(own)ctx.root.add(own.root)
  const siggi=cast.company.figure('siggi'),halla=cast.company.figure('halla')
  const mug=held.mug(siggi,cast.material),second=held.mug(halla,cast.material,0x46bbba)
  mug.scale.multiplyScalar(1.43)
  second.scale.multiplyScalar(1.43)
  const glasses=sunglasses(halla,cast.material),key=keys(cast.company.figure('betty'),cast.material)
  const stagehand={...cast,ground},cardView=makeView()
  const cards=([6,5] as const).map((rung,i)=>{
    const holder=pivot(root,'Kappakort '+rung),card=livingRung(rung,.96)
    holder.add(card.root)
    return {holder,card,i}
  })
  return {
    root,driver:rover,ground,pose:cast.pose,look:cast.look,rides:cast.rides,speed:roverLine.speed,
    frame(t,dt,shot,taps,eye){
      // What stands in the last film counts from the end of Bettý's question.
      const now=end?Math.max(0,t-asked):t
      const two=!end&&t>=16&&t<20,atPot=end?now>=10:t>=5.5,inside=!end&&t>=23&&t<26
      pot.root.visible=atPot&&!inside
      wash.root.visible=end?now>=3&&now<6.5:t>=5.5&&t<26
      insert.root.visible=inside
      if(inside)insert.frame(t)
      if(atPot)pot.frame(now,end)
      wash.frame(t)
      dusk?.on(now<6.5)
      shape.root.visible=end&&now>=6.5&&now<10
      if(shape.root.visible){
        const x=-966+(now-6.5)*13.2,z=-2720
        shape.root.position.set(x,ground(x,z)+.12+.16*Math.abs(Math.sin(t*8.3)),z)
        shape.root.scale.setScalar(2.41)
        shape.frame(t)
      }
      cast.frame(t,dt,taps,{only:end?(now<3?['betty']:[]):t<5.5?['rival']:two?['aron','joi']:inside?[]:
        ['car','volvo','cx3','joi','aron',...t<11.5||t>=20&&t<23?['betty']:[]]})
      if(atPot&&!two&&!inside){
        for(const id of ['siggi','halla'] as const){
          const part=cast.parts.get(id)!
          const low=end?smooth(now,id==='siggi'?10.23:10.43,10.94):0
          cast.company.play(id,t,part.acts,{blocking:part.blocking,seat:{...seats.pot,height:.395-(id==='siggi'?.354:.317)*low}})
        }
      }
      mug.visible=!end;second.visible=!end&&t>27.6
      glasses.mesh.visible=!end
      glasses.raise(smooth(t,11.6,12.25))
      key.visible=t>=20
      dress?.frame(t)
      for(const {holder,card,i} of cards){
        const age=t-14.6-i
        card.frame(age,1)
        if(!card.root.visible)continue
        const ray=shotView(shot,t,stagehand,cardView).aim.sub(eye).normalize()
        const right=new T.Vector3().crossVectors(ray,T.Object3D.DEFAULT_UP).normalize()
        const up=new T.Vector3().crossVectors(right,ray)
        holder.position.copy(eye).addScaledVector(ray,2.38).addScaledVector(right,two?1.09:-1.09).addScaledVector(up,.43)
        holder.scale.setScalar(.8)
        holder.lookAt(eye)
      }
    },
    dispose(){root.visible=false;dusk?.dispose();neon.show()},
  }
}
