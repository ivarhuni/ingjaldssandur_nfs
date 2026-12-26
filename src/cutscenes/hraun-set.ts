import { fastNormals } from '../fast-normals'
import * as T from 'three'
import { cars, makeTune } from '../cars'
import { kollaProps } from '../cast-props'
import type { SetBuilder } from '../cutscene-set'
import { Kolla, kollaAt } from '../kolla-ghost'
import { showHomes } from '../lit-homes'
import { allNeon, neon, neonColor } from '../neon-save'
import { threeWheels, tracks } from '../snow-tracks'
import { spindrift } from '../storm-night'
import { Parts, pivot } from '../story-machinery-parts'
import { makeVehicle } from '../vehicle'
import { hash, troupe } from './hall-day-set'
import { marksA6 as marks } from './marks-a6'
import { Glows, neonSign, pictures, Puffs } from './night-lights'

const smooth=T.MathUtils.smoothstep
export const hraunSet:SetBuilder=(ctx,scene)=>{
  const root=new T.Group(),{ground}=ctx
  ctx.root.add(root)
  const [car,rival]=(['cx30','corolla'] as const).map(id=>{
    const c=cars.find(v=>v.id===id)!
    return makeVehicle(c,makeTune(c))
  })
  const park=(at:keyof typeof marks)=>({at:()=>marks[at],speed:()=>0,steer:()=>0})
  const cast=troupe(ctx,scene,{marks,hire:['gauja','kristjan',{id:'logi',dress:'socks'}],hero:()=>undefined,
    machines:{car:{model:car,line:park('hraun.yard'),dust:false},rival:{model:rival,line:park('hraun.corolla'),dust:false,driver:{id:'halli',seat:'window'}}}})
  root.add(cast.root)
  const lights=allNeon('on')
  lights.bridge=lights.gudnabud='off'
  // The close gate sign replaces the roof sign for this angle.
  const gateLights={...lights,hraun:'off' as const}
  neon.show(gateLights)
  const spot=marks['hraun.gate'],gate=pivot(root,'Hraun · hlið',spot.x,ground(spot.x,spot.z),spot.z)
  const p=new Parts(),colour=neonColor('hraun')
  for(const sign of [-1,1]){
    p.box(0xdbad75,[.19,3.6,.19],[sign*2.39,1.58,0],.031)
    p.bar(0x744433,.083,[sign*2.39,2,0],[sign*1.36,3.18,0])
    for(const y of [.56,1.23])p.box(0xb37849,[6,.15,.14],[sign*5.39,y,0])
  }
  p.box(0x97623c,[5.25,.26,.28],[0,3.21,0],.053)
  p.box(0xf1fbff,[5.39,.11,.34],[0,3.36,0],.051)
  p.finish(gate,'Hraun · timbur')
  const flake=neonSign(pictures.flake,colour,.025,2.55)
  flake.root.scale.setScalar(1.37)
  flake.root.position.set(0,3.08,.29)
  const halo=new Glows(2)
  halo.add(colour,4.1,0,0,3.08,.29,.42,0)
  halo.add(colour,5.4,0,0,.05,1.16,.62,0)
  const violet=new T.PointLight(0x9d39ff,51,7)
  violet.position.set(0,2.28,1.3)
  const castLight=new T.PlaneGeometry(9.6,6.75,24,16).rotateX(-Math.PI/2).translate(0,0,1.26)
  const floor=castLight.attributes.position
  for(let i=0;i<floor.count;i++)floor.setY(i,ground(spot.x+floor.getX(i),spot.z+floor.getZ(i))-gate.position.y+.027)
  const pool=new T.Mesh(castLight,new T.ShaderMaterial({
    depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;
      void main(){float f=1.-smoothstep(.01,.5,length(v-.5));
        gl_FragColor=vec4(.45,.06,.93,.54*f*f);}`,
  }))
  gate.add(flake.root,halo.mesh,violet,pool)
  const slope=marks['hraun.slope'],racer=threeWheels(true),kolla=new Kolla(),kit=kollaProps(kolla,cast.material)
  for(const prop of Object.values(kit))prop.visible=false
  kolla.dress({bells:1})
  const x0=slope.x-5,z=slope.z,x1=x0+10
  // A single ridge of windblown powder. The leading edge curls round
  // the ski, then breaks a little under it as Kolla comes to rest.
  const drift=new T.PlaneGeometry(5.5,5.1,35,28).rotateX(-Math.PI/2)
  const pos=drift.attributes.position
  for(let i=0;i<pos.count;i++){
    const dx=pos.getX(i),dz=pos.getZ(i),x=x1+.94+dx,w=z+dz
    const crest=.58*Math.exp(-((dx+.42*Math.sin(dz*2.4))**2+dz*dz*.63)*.73)
    const fall=(1-smooth(Math.abs(dx),1.1,2.65))*(1-smooth(Math.abs(dz),1.1,2.47))
    const h=(.22+crest+.041*Math.sin(dx*9+dz*4)+.066*hash(i))*fall
    pos.setXYZ(i,x,ground(x,w)-.038+h,w)
  }
  fastNormals(drift)
  const bank=new T.Mesh(drift,new T.MeshLambertMaterial({color:0xe1f4ff}))
  bank.name='Skafl'
  bank.receiveShadow=true
  root.add(bank)
  const start=new Parts()
  start.box(0xb5804e,[3.8,.12,1.46],[0,.08,0],.024)
  start.box(0xe4b67c,[3.7,.04,.055],[0,.16,.63])
  const plank=start.finish(root,'Fjöl')
  plank.position.set(x0+.47,ground(x0,z),z)
  plank.rotation.z=-.08
  const trail=marks['hraun.tracks'],prints=tracks(ground,s=>({x:trail.x,z:trail.z-s,yaw:0}))
  const billow=new Puffs(78,0xf1faff,'Skafl · snjór')
  const fluff=new Parts()
  for(let i=0;i<8;i++)fluff.oval(0xf3fcff,[.105,.073,.091],[hash(i)*.22-.11,hash(i+1)*.085,hash(i+.3)*.18-.09])
  const cap=fluff.finish(root,'Snjóhúfa',new T.MeshLambertMaterial({color:0xf4fbff,emissive:0x607481}))
  root.add(kolla.root,racer,prints.root,billow.mesh)
  const flurries=spindrift(root)
  return {root,driver:car,ground,pose:cast.pose,look:cast.look,rides:cast.rides,speed:()=>0,
    frame(t,dt,shot,taps,eye){
      const test=t>=2.6&&t<7.8,road=t>=7.8&&t<10.4,button=t>=10.4
      gate.visible=t<2.6
      neon.show(gate.visible?gateLights:lights)
      showHomes({hraun:true})
      cast.frame(t,dt,taps,{only:t<2.6?['gauja','car']:test?['kristjan']:road?['rival']:['logi']})
      racer.visible=plank.visible=bank.visible=test
      prints.root.visible=road
      kolla.root.visible=test||button
      const u=smooth(t,3.12,6.71),crash=smooth(t,6.2,6.82),x=x0+10*u
      racer.position.set(x,ground(x,z)+.13*(1-smooth(u,0,.22)),z)
      racer.rotation.z=-.07-.22*u+.31*crash
      racer.rotation.x=.2*u
      for(const wheel of racer.children)if(wheel.name==='Hjól')wheel.rotation.z=-10*u/.265
      const rise=smooth(t,6.52,7.32)
      const pose=kollaAt([{do:'headUp',t:6.48,dur:1.32},{do:'shake',t:10.4,dur:.49}],t,
        {stand:button?{...marks['hraun.drift'],yaw:.37}:{x:x-.14,z,yaw:Math.PI/2}})
      if(!button){pose.lie=1;pose.rise=.43-.21*crash+.38*rise}
      kolla.pose(pose,ground,t)
      kit.snow.visible=t>6.54&&t<10.57
      kit.snow.scale.setScalar(1.37)
      cap.visible=t>=10.57
      const v=smooth(t,10.57,10.92),sock=marks['hraun.socks']
      cap.position.set(slope.x+4.86+1.01*v,ground(sock.x,sock.z)+.145+1.13*(1-v)+.35*Math.sin(v*Math.PI),z+.48-1.16*v)
      cap.rotation.z=v*5
      let n=0
      const age=t-6.24
      if(age>0&&age<1.25)for(let i=0;i<billow.capacity;i++){
        const a=age-hash(i)*.16
        if(a<0)continue
        const px=x1+.44+a*(hash(i+9)-.34)*4
        billow.set(n++,px,ground(px,z)+.36+a*(2+hash(i+.4)*3)-4*a*a,z+.65+a*(hash(i+4)-.5)*3,.17+.51*a,.62*(1-a/1.25))
      }
      billow.commit(n)
      flurries(eye,t,.6)
    },dispose:()=>{neon.show();showHomes()}}
}
