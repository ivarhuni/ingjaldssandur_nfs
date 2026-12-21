import * as T from 'three'
import { silk, waitingCar } from '../aurora-ghost'
import type { SetBuilder } from '../cutscene-set'
import { pipeDistance, windPipes } from '../ghost-pipes'
import { road624 } from '../road-624'
import { stageDress } from '../saga-dress'
import { makeVehicle } from '../vehicle'
import { makeCabin } from './cabin'
import { seatAt, troupe, wheelsAt } from './hall-day-set'
import { marks } from './marks'
import { beyondLine, roadMark } from './marks-a7'
import { Glows, neon } from './night-lights'

export const topSet:SetBuilder=(ctx,scene,own)=>{
  const ground=beyondLine(ctx.ground,0),root=new T.Group(),driver=own??makeVehicle(ctx.car,ctx.tune(ctx.car)),dress=stageDress(driver,4)
  const top=windPipes(ground),ghost=waitingCar(ctx.car,ctx.tune(ctx.car)),sky=silk(),distant=new Glows(42)
  const pedal=()=>{
    const both=ctx.heroPedals?.()
    return both?Math.max(both.aron,both.joi):0
  }
  const line={at:(t:number)=>roadMark(pipeDistance(t,pedal())),speed:(t:number)=>{
    const gas=pedal()
    return t<8?(pipeDistance(t+.001,gas)-pipeDistance(t-.001,gas))*500:0
  },steer:()=>0}
  const cabin=makeCabin([neon.brekka,neon.saebol,neon.alfadalur,neon.warm,neon.strip])
  const cast=troupe({...ctx,ground},scene,{marks,machines:{car:{model:driver,line}},
    hero:(who,t)=>t>=8.52&&t<9.32?seatAt(who,cabin,driver,line.at(t),ground):undefined})
  ctx.root.add(root)
  root.add(cast.root,top.root,cabin.root,sky.mesh,ghost.root,distant.mesh)
  const fleet=Array.from({length:21},(_,i)=>({i,n:distant.add(i%3?neon.warm:neon.tail,.82,.006)}))
  const anchor=ghost.root.position
  return {root,driver,ground,pose:cast.pose,look:cast.look,rides:cast.rides,speed:t=>t>9.2?8:line.speed(t),
    frame(t,dt,shot,taps){
      const inside=!!shot.props?.includes('cabin'),a=line.at(t)
      cast.frame(t,dt,taps,{hide:inside?['car']:[]})
      dress.frame(t)
      const called=top.frame(t)
      if(dt>0&&t<scene.total)ctx.motor?.(dt,line.speed(t),pedal(),false,0,false)
      cabin.root.visible=inside
      if(inside){
        cabin.root.position.set(a.x,wheelsAt(driver,a,ground),a.z)
        cabin.root.rotation.y=Math.PI-a.yaw
        cabin.frame(t)
      }
      ghost.root.visible=called&&t>=7.94&&!inside
      ghost.shine(t,T.MathUtils.smoothstep(t,7.94,8.37),1.13*T.MathUtils.smoothstep(t,9.37,9.84))
      for(const {i,n} of fleet)distant.move(n,road624.at(1650+i*28-t*8).position.addScalar(.6))
      const drop=T.MathUtils.smoothstep(t,7.1,8.26)
      sky.draw(t,1-T.MathUtils.smoothstep(t,8.39,9.1),(u,p,a)=>{
        p.copy(anchor);p.y+=.43+u*42+(1-drop)*31
        p.x+=u*9+Math.sin(6*u+t)*u*7;p.z+=Math.sin(u*3)*14
        a.set(2+10*u,0,1)
      })
    }}
}
