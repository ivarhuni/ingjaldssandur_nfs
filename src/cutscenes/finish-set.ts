import * as T from 'three'
import { silk } from '../aurora-ghost'
import { Contacts } from '../cast-kit'
import { held } from '../cast-props'
import type { SetBuilder } from '../cutscene-set'
import { descentLength } from '../descent'
import { readLadder } from '../kappalisti'
import { goldStar } from '../kappalisti-board'
import { allNeon, neon } from '../neon-save'
import { stageDress } from '../saga-dress'
import { chalkDrawing, picture } from '../saga-props-a2'
import { logbook, startingFlag } from '../story-cinema-props'
import { makeVehicle } from '../vehicle'
import { hash, sceneBoard, troupe, type Machine } from './hall-day-set'
import { marks } from './marks'
import { beyondLine, roadMark } from './marks-a7'
import { Glows } from './night-lights'
import { colours, cupRoster, kollubillinn, raceCar, stringLights, trophy, valleyFromAbove } from './set-a7-hall'

const smooth=T.MathUtils.smoothstep
const sprint=(t:number,d:number,side:number)=>roadMark(descentLength+(t-d)*9,side)
/** Paper lobbed from behind the cars. Drag limits the fall, each slip
 * spins on its long edge. Sample from age so seeking never rewinds a sim. */
function paperShower(root:T.Group) {
  const n=154
  const paper=new T.InstancedMesh(new T.PlaneGeometry(.052,.104),new T.MeshBasicMaterial({side:T.DoubleSide}),n)
  const spin=new T.Object3D()
  paper.name='Sæból · litpappír'
  paper.frustumCulled=false
  paper.instanceMatrix.setUsage(T.DynamicDrawUsage)
  for(let i=0;i<n;i++)paper.setColorAt(i,new T.Color(colours[i%9]))
  root.add(paper)
  return (t:number,x:number,y:number,z:number)=>{
    paper.visible=t>=0&&t<7.7
    if(!paper.visible)return
    paper.position.set(x,y,z)
    for(let i=0;i<n;i++){
      const age=t-1.9*hash(i+.74),side=i%2?1:-1
      const u=Math.max(0,age),flight=(1-Math.exp(-1.55*u))/1.55,phase=hash(i+.5)*6.28
      const h=.51+(7+5*hash(i+.25))*flight-2.13*(u-flight)+.1*Math.sin(10*u+phase)
      spin.position.set(side*(4-(2.3+4.8*hash(i))*flight)+.38*Math.sin(4*u+phase),h,1.3+hash(i+.3)*1.5-1.7*flight)
      spin.rotation.set(phase+8*u,phase+u*3,phase+Math.sin(5*u+i))
      spin.scale.setScalar(age<0||h<0?0:.68+hash(i+.41)*.66)
      spin.updateMatrix()
      paper.setMatrixAt(i,spin.matrix)
    }
    paper.instanceMatrix.needsUpdate=true
  }
}

export const finishSet:SetBuilder=(ctx,scene,own)=>{
  const root=new T.Group(),ground=beyondLine(ctx.ground,descentLength),driver=own??makeVehicle(ctx.car,ctx.tune(ctx.car)),lights=stageDress(driver,4)
  ctx.root.add(root)
  neon.show(allNeon('on'),true)
  const porch=marks['saebol.podium'],floor=ground(porch.x,porch.z)
  const machines:Record<string,Machine>={}
  const car=(t:number)=>t<6?sprint(t,.71,-.9):marks['saebol.finish']
  machines.car={model:driver,line:{at:car,speed:t=>t<6?9:0,steer:()=>0}}
  const grid=cupRoster.map((id,i)=>{
    const model=raceCar(id),bulbs=stringLights(model,i)
    const slot=i%2?-1.4:1.4
    machines[id+'-car']={model,dust:false,line:{at(t){
      if(t<6||i>1)return sprint(t,2.71+.39*i,slot)
      return {x:porch.x+(i?-3.09:1.51),z:porch.z+2.86,yaw:i?.22:-.14}
    },speed:t=>t<6?9:0,steer:()=>0}}
    return {name:id+'-car',bulbs}
  })
  const cast=troupe({...ctx,ground},scene,{marks,machines,hire:['sigurvins','betty','arelia','kristjan','logi','eyrun'],
    hero:who=>who==='aron'?marks['saebol.kid']:marks['saebol.afi']})
  const fill=new T.PointLight(0xffd28e,7.8,9,1.53),feet=new Contacts(2)
  fill.position.set(porch.x+1.7,floor+2.61,porch.z-2.49)
  root.add(fill,feet.mesh)
  for(const [i,{x,z}] of [marks['saebol.kid'],marks['saebol.afi']].entries()){
    feet.place(i,x,z,0,i?.94:.71,i?1.09:.84,ground)
  }
  const flag=startingFlag(),cart=kollubillinn(),cup=trophy(),sky=silk(),garland=new Glows(68)
  const valley=valleyFromAbove(ctx,true),confetti=paperShower(root)
  const fade=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{amount:{value:0}},depthTest:false,depthWrite:false,transparent:true,
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'uniform float amount;void main(){gl_FragColor=vec4(0.,0.,0.,amount);}'
  }))
  fade.name='Góða nótt, Sandur'
  fade.renderOrder=100000;fade.frustumCulled=false
  root.add(valley,fade)
  const book=typeof document==='undefined'?undefined:logbook(true)
  held.microphone(cast.company.figure('sigurvins'),cast.material)
  root.add(cast.root,flag.root,cart.root,cup,sky.mesh,garland.mesh)
  if(book){
    const {x,z}=marks['saebol.book']
    book.root.position.set(x,ground(x,z),z)
    book.root.rotation.y=Math.PI
    root.add(book.root)
  }
  // The white outline is printed on the board. Only the new chalk animates.
  const ladder=readLadder()
  const slate=sceneBoard({2:'tick',3:'tick',4:'tick',5:'tick',6:'tick',7:'tick',8:'tick',...ladder,1:undefined})
  const draw=chalkDrawing(.245),star=picture('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="256" height="256">'+goldStar+'</svg>',.175,.175,'Stjarna')
  const {x,z}=marks['saebol.slate']
  slate.root.position.set(x,ground(x,z)+1.22,z)
  slate.root.rotation.y=Math.PI
  draw.mesh.position.set(.355,.819,.03);star.position.set(.696,.819,.03)
  slate.root.add(draw.mesh,star)
  root.add(slate.root)
  for(let i=0;i<64;i++){
    const x=porch.x+(i-32)*.41
    garland.add(colours[i%9],.37,.008,x,floor+2.22+.69*Math.cos(i*.34),porch.z+5.44,.87,.89)
  }
  const v=new T.Vector3(),w=new T.Vector3()
  const hand=(id:'logi'|'kristjan'|'betty',out:T.Vector3)=>cast.company.figure(id).joint('handR').getWorldPosition(out)
  return {root,driver,ground,pose:cast.pose,look:cast.look,rides:cast.rides,speed:t=>t<6?9:0,
    frame(t,dt,_shot,taps){
      const party=t>=18&&t<26,close=t>=6&&t<13,photo=t>=26&&t<30.4
      cast.frame(t,dt,taps,{only:t<6?['car','betty','sigurvins',...grid.map(g=>g.name)]:party?
        ['aron','joi','kristjan','eyrun','logi','logi-car','eyrun-car']:close?['aron','joi','arelia','kristjan']:photo?['aron','joi','arelia']:[]})
      feet.mesh.visible=party||close||photo
      valley.visible=t>=34
      fade.visible=t>=39.51
      fade.material.uniforms.amount.value=smooth(t,39.51,40)
      confetti(t-18.25,porch.x,floor,porch.z)
      lights.frame(t)
      for(const {bulbs} of grid)bulbs.time.value=t
      flag.root.visible=t<6
      if(t<6){
        hand('betty',flag.root.position)
        flag.root.rotation.set(0,.22,.32+1.27*smooth(t,.05,.68))
        flag.pose(t)
      }
      slate.root.visible=t>=13&&t<18
      draw.draw(smooth(t,13.29,16.6))
      star.scale.setScalar(smooth(t,16.72,17.13))
      if(book){book.root.visible=t>=30.4&&t<34;book.turn(true)}
      cart.root.visible=party||t<6
      if(cart.root.visible){
        const at=party?{x:porch.x+3.49,z:porch.z-.79,yaw:-.68}:sprint(t,2.18,.38)
        cart.root.position.set(at.x,ground(at.x,at.z),at.z)
        cart.root.rotation.y=Math.PI-at.yaw
        cart.frame(t+24,party?0:t*9)
        if(party){
          cart.tin.position.copy(cart.root.worldToLocal(hand('kristjan',v))).lerp(w.set(-.16,1.08,.41),smooth(t,20.49,21.87))
          cart.tin.scale.setScalar(.57)
        }else{cart.tin.position.set(0,.71,.93);cart.tin.scale.setScalar(.78)}
      }
      cup.visible=party
      if(party){
        hand('logi',cup.position)
        cast.heroes.aron.hand(0).getWorldPosition(v)
        v.lerp(cast.heroes.aron.hand(1).getWorldPosition(w),smooth(t,19.7,20.26))
        cup.position.lerp(v,smooth(t,18.51,19.47))
        cup.position.lerp(cast.heroes.joi.hand(0).getWorldPosition(w),smooth(t,20.25,21.65))
        cup.position.y-=.075
      }
      sky.draw(t,t<6?1:1-smooth(t,6.79,9.37),(u,p,a)=>{
        const lift=smooth(t,0,2.64)
        if(t<6){
          const pos=sprint(t,.89,1)
          p.set(pos.x+u*4,ground(pos.x,pos.z)+1.23+lift*16+u*12,pos.z+u*14)
        }else p.set(porch.x+.9+Math.sin(5*u+2*t)*.46,floor+1.4+smooth(t,6,9.21)*2+u*4,porch.z+2.31+u)
        a.set(.38+u*.68,0,0)
      })
    },dispose(){neon.show()}}
}
