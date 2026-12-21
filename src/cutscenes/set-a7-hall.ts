import { fastNormals } from '../fast-normals'
import * as T from 'three'
import { Contacts } from '../cast-kit'
import type { FieldContext } from '../field'
import type { NeonSigns } from '../neon-signs'
import { makeTune } from '../cars'
import type { SetBuilder } from '../cutscene-set'
import { Lights } from '../christmas-world-lights'
import { rivalCar, rivalDriver } from '../kappalisti'
import { Kolla, kollaAt } from '../kolla-ghost'
import { allNeon, neon, neonColor } from '../neon-save'
import { withPlate } from '../plates'
import { stageDress } from '../saga-dress'
import { startingFlag } from '../story-cinema-props'
import { Parts, pivot } from '../story-machinery-parts'
import type { VehicleModel } from '../types'
import { makeVehicle } from '../vehicle'
import { makeCabin } from './cabin'
import { hash, rollOut, seatAt, troupe, way, wheelsAt, hallDay, type Machine } from './hall-day-set'
import { marks } from './marks'
import { goldPlate, hall } from './neon-night-set'
import { bokeh, Glows, neon as hues } from './night-lights'

const smooth=T.MathUtils.smoothstep
export const cupRoster=['logi','eyrun','gummi','gudni','mundi','siggi','halla','kristjan','halli','oskar','brodir'] as const
export const colours=Object.values(hues).slice(0,9)

export function raceCar(id:typeof cupRoster[number]) {
  const car=rivalCar(id),model=withPlate(car.id,rivalDriver(id).name,()=>makeVehicle(car,makeTune(car)))
  if(id==='logi')goldPlate(model)
  return model
}

export function stringLights(model:VehicleModel,seed:number) {
  const chain=new Lights(),[w,h,z]=model.lamps.front
  for(let j=0;j<=12;j++){
    const x=(j/6-1)
    chain.bulb(new T.Vector3(w*x,h-.2+.09*x*x,z-.083),colours[(j+seed)%9],.2)
  }
  model.root.add(chain.mesh())
  return chain
}

/** Two prizes, one carried on the nose and one passed up from hand to hand. */
export function trophy(tin=false) {
  const root=new T.Group(),p=new Parts(),gold=tin?0xc1e3ec:0xffbe32,edge=tin?0xf4f7ff:0xfff1af
  p.bar(0x481b20,.13,[0,0,0],[0,.06,0],24,.12)
  p.bar(gold,.085,[0,.06,0],[0,.14,0],20,.026)
  p.bar(gold,.026,[0,.13,0],[0,.2,0])
  p.bar(gold,.06,[0,.19,0],[0,.26,0],24,.131)
  p.bar(gold,.131,[0,.26,0],[0,.43,0],24,.167)
  p.bar(edge,.176,[0,.424,0],[0,.443,0],24)
  p.bar(tin?0x48687a:0xb57116,.16,[0,.443,0],[0,.444,0],24)
  for(const s of [-1,1])p.pipe(edge,.017,[[.15*s,.38,0],[.222*s,.39,0],[.205*s,.32,0],[.12*s,.27,0]])
  p.finish(root,tin?'Tinbikar':'Bikar')
  return root
}

/** A soapbox built out of fence planks. The replacement wheel has its
 * own spindle, so the floor stays level and all four tyres actually turn. */
export function kollubillinn() {
  const root=new T.Group(),wood=new Parts(),tyres:T.Group[]=[]
  for(let j=-3;j<=3;j++)wood.box(j%2?0xab602b:0xe29f4d,[.165,.09,1.92],[j*.17,.44,0],.014)
  const chain=new Lights()
  for(const s of [-1,1]){
    for(const z of [-.81,.81])wood.box(0x74372a,[.07,.4,.08],[s*.56,.59,z],.01)
    wood.box(0xb8261e,[.08,.16,1.94],[s*.57,.69,0],.016)
    wood.box(0xffecb1,[.09,.028,1.93],[s*.57,.73,0])
    for(let i=0;i<11;i++)chain.bulb(new T.Vector3(.62*s,.68-.05*Math.sin(i*.94),i*.18-.9),colours[i%9],.18)
    for(const z of [-.6,.57]){
      const r=s>0&&z<0?.42:.275
      const wheel=pivot(root,'Hjól',s*.73,r,z),w=new Parts()
      w.bar(0x17202c,r,[-.094,0,0],[.094,0,0],28)
      w.bar(r>.3?0xffc838:0xf6e6cb,r*.68,[-.098,0,0],[.098,0,0],22)
      w.bar(0xb92518,.069,[-.113,0,0],[.113,0,0])
      for(let k=0;k<6;k++)w.bar(0x374757,.023,[-.106,r*.43*Math.sin(k*1.047),r*.43*Math.cos(k*1.047)],[.106,r*.43*Math.sin(k*1.047),r*.43*Math.cos(k*1.047)])
      w.finish(wheel,'Hjólbarði')
      tyres.push(wheel)
    }
  }
  wood.box(0xd03b2c,[1.18,.27,.085],[0,.58,.93],.02)
  wood.finish(root,'Kollubíllinn')
  const shadow=new Contacts(5)
  root.add(shadow.mesh)
  const level=()=>0
  shadow.place(0,0,0,0,2.31,3.18,level)
  tyres.forEach(({position:{x,z}},i)=>shadow.place(i+1,x,z,0,.46,.7,level))
  const tin=trophy(true),mom=new Kolla(undefined,.86),baby=new Kolla(undefined,.46)
  tin.position.set(0,.71,.93)
  tin.scale.setScalar(.78)
  mom.dress({lights:true,bells:1})
  root.add(tin,chain.mesh(),mom.root,baby.root)
  return {root,tin,frame(t:number,distance:number,boarding=false){
    const enter=boarding?smooth(t,12.52,13.42):1
    chain.time.value=t
    for(const tyre of tyres)tyre.rotation.x=distance/tyre.position.y
    const x=-.16-1.24*(1-enter)
    mom.pose(kollaAt([{do:'hop',t:12.52},{do:'baa',t:33.6}],t,{stand:{x,z:-.1,yaw:.07}}),()=>.493*enter,t)
    baby.pose(kollaAt([{do:'headUp',t:11.8}],t,{stand:{x:.29,z:.08,yaw:-.15}}),()=>.493,t)
  }}
}

export const hallFinal:SetBuilder=(ctx,scene,own)=>{
  const root=new T.Group(),{ground}=ctx,glows=new Glows(128)
  ctx.root.add(root)
  neon.show({...allNeon('on'),bridge:'off'})
  const house=hall(ctx,glows),deck=hallDay(ctx),cart=kollubillinn(),flag=startingFlag()
  const driver=own??makeVehicle(ctx.car,ctx.tune(ctx.car)),dress=stageDress(driver,3)
  const cabin=makeCabin([hues.warm,hues.hall,hues.warm,hues.saebol,hues.brekka])
  root.add(house.root,deck.root,cart.root,flag.root,cabin.root,glows.mesh)
  const valley=valleyFromAbove(ctx,false)
  const reflections=bokeh(Array.from({length:39},(_,i)=>({x:(hash(i)-.5)*15,y:1.3+2.25*hash(i+.2),
    z:-7-6*hash(i+.4),size:.2+.21*hash(i+.6),hex:colours[i%9]})))
  const seatLight=new T.PointLight(0xffd194,0,3.2,1.7)
  root.add(valley,seatLight)
  cabin.root.add(reflections.mesh)
  const east=Math.PI/2
  const line=rollOut(way([[0,-697.5,-769],[31,-697.5,-769],[37,-689,-768.9],[39.5,-689,-768.9]],east),{launch:39.5,at:42.7,speed:8,jump:10})
  const machines:Record<string,Machine>={car:{model:driver,line}}
  const slots=['lancer','saga','massey-rod','massey','legacy01','volvo','cx3','toggi','corolla','massey-super','legacy03'] as const
  const grid=cupRoster.map((id,i)=>{
    const model=raceCar(id),bulbs=stringLights(model,i)
    const {x,z}=marks[`hall.grid.${slots[i]}`]
    const movement=rollOut(way([[0,x,z],[33,x,z]],east),{launch:33.57+.12*i,at:37,speed:3.1,jump:1.72})
    // Back into the front row at walking speed. The driver's side of
    // the red Mazda stays in the free half of the matching camera.
    const reverse=(t:number)=>4.8*(1-smooth(t,17.43,20.11))
    const run={...movement,speed:(t:number)=>id==='eyrun'&&t<21.5?(reverse(t+.01)-reverse(t-.01))*50:movement.speed(t),at(t:number){
      if(id!=='eyrun')return movement.at(t)
      const p=movement.at(t)
      return t<21.5?{...p,x:p.x+reverse(t),z:p.z+1.46}:{...p,x:p.x+9,z:p.z-4.7}
    }}
    const name='grid-'+id
    machines[name]={model,line:run,driver:id==='eyrun'||id==='logi'?{id,seat:'window'}:undefined,dust:false}
    const [w,h,f]=model.lamps.front
    const lamps=[-1,1].map(s=>({anchor:new T.Vector3(s*w,h,f-.05),n:glows.add(0xffedbf,.7,.002)}))
    return {model,lamps,bulbs,name,id}
  })
  const bale=marks['hall.bale'],base=ground(bale.x,bale.z)
  const cast=troupe(ctx,scene,{marks,machines,hire:['arelia','brodir','kristjan','gauja'],
    floor:(x,z)=>deck.floor(x,z)+(Math.hypot(x-marks['hall.ladder'].x,z-marks['hall.ladder'].z)<.2?3.25:0),
    hero(who,t){
      if(t>=37&&t<39.5)return seatAt(who,cabin,driver,line.at(t),ground)
      if(who==='aron'&&t>=21.5&&t<33)return {...bale,y:base+.57}
    }})
  root.add(cast.root)
  // A reflected headlight on Aron's face. Behind him, the very first
  // hint of green hangs above the ridge, before the night sky opens.
  const bounce=new T.PointLight(0xffda99,0,4.7,1.45)
  bounce.position.set(bale.x+1.93,base+1.55,bale.z-.86)
  const green=new T.Mesh(new T.PlaneGeometry(128,33),new T.ShaderMaterial({
    uniforms:{seconds:{value:0}},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 at;uniform float seconds;
      void main(){
        float x=at.x, y=at.y-.28-.08*sin(11.*x+seconds*.42)-.041*sin(21.*x-seconds*.27);
        float wash=smoothstep(-.11,.04,y)*(1.-smoothstep(.04,.47,y));
        float strands=.84+.12*sin(177.*x+4.*y+seconds)+.04*cos(259.*x+seconds);
        gl_FragColor=vec4(.03,.93,.58, .39*strands*wash*sin(3.14159*x)*smoothstep(27.5,29.8,seconds));
      }`
  }))
  green.rotation.y=east
  green.position.set(bale.x-63,base+41,bale.z)
  root.add(green,bounce)
  const p=new Parts(),hay=pivot(root,'Heybaggi',bale.x,base,bale.z)
  p.box(0xc9984d,[.78,.57,1.19],[0,.285,0],.09)
  for(const z of [-.32,.32])p.box(0x8c5623,[.79,.58,.031],[0,.285,z],.012)
  p.finish(hay,'Hey')
  const ladder=new Parts(),foot=marks['hall.ladder']
  for(const s of [-1,1])ladder.bar(0x99532a,.038,[0,0,s*.3],[-.24,4.68,s*.3])
  for(let j=0;j<13;j++)ladder.bar(0xf1cd97,.029,[-j*.018,j*.36,-.3],[-j*.018,j*.36,.3])
  ladder.finish(pivot(root,'Stigi',foot.x,deck.floor(foot.x,foot.z),foot.z),'Þrep')
  const cover=new Parts(),post=pivot(root,'Lok')
  post.position.copy(deck.at(2.72,1.94,.76))
  for(const z of [-.48,.48])cover.box(0x955424,[.47,1.72,.08],[0,0,z])
  for(const y of [-.8,.8])cover.box(0xb86a2b,[.47,.08,.91],[0,y,0])
  for(const s of [-.43,.43])for(const y of [-.74,.74])cover.oval(0x32291e,[.015,.05,.05],[.24,y,s])
  cover.finish(post,'Lok yfir tenglinum')
  const cloth=new T.PlaneGeometry(3.98,2.9,32,24)
  const sheet=new T.Mesh(cloth,new T.MeshStandardMaterial({color:0x247987,roughness:.85,side:T.DoubleSide}))
  root.add(sheet)
  const v=cloth.attributes.position,rest=v.clone(),world=new T.Vector3(),at=marks['hall.cart']
  return {root,driver,ground,pose:cast.pose,look:cast.look,rides:cast.rides,speed:line.speed,
    frame(t,dt,shot,taps){
      const seated=!!shot.props?.includes('cabin'),reveal=t>=8.5&&t<15,rolling=t>=33&&t<37
      const visible=t<8.5?['brodir','kristjan','arelia']:reveal||rolling?['kristjan','arelia']:t<21.5?['arelia']:t<27.5?['gauja','aron']:['aron','joi']
      cast.frame(t,dt,taps,{only:[...visible,...seated?[]:['car',...grid.map(g=>g.name)]]})
      // Window actors lean into view only for the tracking shot. Keep
      // the two drivers on their seats while the crowd has the lens.
      for(const {window} of cast.machines)if(window)window.root.visible=t>=15&&t<21.5
      if(t>=15&&t<21.5){
        const rail=marks['hall.a7.rail']
        cast.company.figure('arelia').root.position.set(rail.x,ground(rail.x,rail.z),rail.z)
      }
      valley.visible=t<4
      green.visible=t>=27.5&&t<33
      green.material.uniforms.seconds.value=t
      bounce.intensity=green.visible?6.3:0
      house.frame(Math.min(5.6,t),1,t<4)
      dress.frame(t)
      for(const {model,bulbs,id,lamps} of grid){
        if(t>=39.5&&id!=='logi'&&id!=='eyrun')model.root.visible=false
        bulbs.time.value=t
        model.root.updateMatrixWorld(true)
        const flash=id==='eyrun'&&((t>19.55&&t<19.79)||(t>19.93&&t<20.18))
        for(const {anchor,n} of lamps){
          glows.move(n,world.copy(anchor).applyMatrix4(model.root.matrixWorld))
          glows.dim(n,seated||!model.root.visible?0:flash?3:t>17?.95:.28)
        }
      }
      const distance=8.6*smooth(t,32.8,37.7)
      cart.root.visible=reveal||rolling||t<8.5
      cart.root.rotation.y=east
      cart.root.position.set(at.x+distance,ground(at.x+distance,at.z),at.z)
      cart.frame(t,distance,true)
      if(rolling)cast.company.figure('kristjan').root.position.set(at.x+distance-1.29,ground(at.x+distance-1.29,at.z),at.z)
      sheet.visible=t<11
      if(sheet.visible){
        sheet.position.copy(cart.root.position)
        const u=smooth(t,8.7,10.97)
        for(let i=0;i<v.count;i++){
          const x=rest.getX(i),z=rest.getY(i),fold=Math.max(0,Math.abs(x)-1)+Math.max(0,Math.abs(z)-.86)
          v.setXYZ(i,T.MathUtils.clamp(x,-1.15,1.18)*(1-.8*u)-u*2.1,(1.46-fold*.84+.05*Math.sin(13*z+2*x)+.14*Math.sin(u*Math.PI))*(1-u*u),z+.045*Math.sin(12*x+t))
        }
        v.needsUpdate=true
        fastNormals(cloth)
      }
      hay.visible=t>=21.5&&t<33
      flag.root.visible=hay.visible
      if(hay.visible){
        const hand=cast.heroes.aron.hand(t>=27.5?1:0).getWorldPosition(world)
        cast.company.figure('gauja').joint('handR').getWorldPosition(flag.root.position)
        flag.root.position.lerp(hand,smooth(t,25.6,26.85))
        flag.root.rotation.set(0,east,t<27.5?.62:-.94-.84*smooth(t,31.8,32.2))
        flag.root.scale.setScalar(t<27.5?.68:.56)
        flag.pose(t)
      }
      cabin.root.visible=seated
      seatLight.intensity=seated?1.26:0
      reflections.frame(t)
      if(seated){
        const a=line.at(t)
        cabin.root.position.set(a.x,wheelsAt(driver,a,ground),a.z)
        cabin.root.rotation.y=Math.PI-a.yaw
        seatLight.position.copy(cabin.root.position).add(world.set(.93,1.31,-.3))
        cabin.frame(t)
      }
    },dispose(){house.dispose();neon.show()}}
}

/** The individual lights stand on the surveyed farms, including the long
 * bridge. The drone sees a pool in the haze where the glass is too small
 * to resolve. The map and its permanent lamp levels remain untouched. */
export function valleyFromAbove(ctx:FieldContext,all:boolean){
  const distant=new Glows(48,'Sandur · fjarlæg ljós')
  ctx.root.parent?.traverse(o=>{
    const signs=o.userData.neon as NeonSigns|undefined
    if(!signs?.mounted)return
    for(const [id,{site}] of signs.mounted){
      if(id==='bridge'&&!all)continue
      const {x,y,z}=site,c=neonColor(id)
      distant.add(c,4,.018,x,y+1.7,z,1.17,.58)
      distant.add(c,13,.053,x,y+1.7,z,.44,0)
    }
  })
  return distant.mesh
}
