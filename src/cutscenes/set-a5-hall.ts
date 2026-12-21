import { fastNormals } from '../fast-normals'
import * as T from 'three'
import { castMaterial } from '../cast-kit'
import { kollaProps } from '../cast-props'
import type { Act as CastAct } from '../cast-acts'
import { cars, makeTune } from '../cars'
import { lineSeconds, sceneActs, sceneLines, shotIndex, type ActorId, type Cutscene, type MarkId } from '../cutscene'
import { emptySeat, partOf } from '../cutscene-cast'
import { place, type Pose } from '../cutscene-camera'
import { railDistance, railSpeed, settle, type MarkPoint, type Rail, type SceneSet, type SetBuilder } from '../cutscene-set'
import { DuvetCover, overFigure, releaseAt } from '../duvet-cover'
import type { FieldContext } from '../field'
import { Shape } from '../ghost-chase'
import { Kolla, kollaAt, track, type KollaAct } from '../kolla-ghost'
import { Shadows } from '../shadows'
import { Parts, pivot, type Point } from '../story-machinery-parts'
import { storyVoiceClips } from '../story-voices'
import { flightTime, funnel, FunnelYard, headlights, meadow, QuadGuide, ramp, sheepTrailer, upRamp } from '../trap-world'
import type { VehicleModel } from '../types'
import { makeVehicle } from '../vehicle'
import { sceneVehicle } from './airstrip-set'
import { dimWorld } from './alfadalur-set'
import { troupe } from './hall-day-set'
import { marksA5 } from './marks-a5'
import { Glows, Puffs } from './night-lights'
import { fogBanks, fogLamps, lampSwitch, noFarShore, sackOfTurnips, tailgate, turnip } from './set-a5-airstrip'

// The yard of Samkomuhúsið at night, for the ends of the two traps. The yard,
// the machines and the trailer are the ones the player has just driven among
// (src/trap-world.ts); here they are lit, and somebody is found out.
const {smoothstep:smooth,lerp,clamp}=T.MathUtils
const hash=(n:number)=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s)}
/** Up over a seconds from `at`, held until `until`, down over b. */
const window=(t:number,at:number,until:number,a=.2,b=.2)=>smooth(t,at,at+a)-smooth(t,until,until+b)
const solid=(glow=0)=>new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:glow})
const marks=marksA5 as Record<string,MarkPoint>
const markOf=(id:string)=>{
  const m=marks[id]
  if(!m)throw new Error('No mark '+id)
  return m
}
const spoken=(scene:Cutscene,who:string):CastAct[]=>sceneLines(scene).filter(l=>l.who===who).map(l=>
  ({do:'talk',t:l.t-.05,dur:lineSeconds(l,cue=>storyVoiceClips[cue]?.duration)-.1}))
const hero=(ctx:FieldContext,root:T.Group,own?:VehicleModel)=>{
  if(own)return own
  const model=makeVehicle(ctx.car,ctx.tune(ctx.car))
  ctx.prepareVehicle?.(model)
  Shadows.prepare(model.root)
  root.add(model.root)
  return model
}

// ---------------------------------------------------------------- plan A
/** Metres along its way: out from behind Guðni, past the parcel, a stop at the bale, and on in front of the hall. */
const stroll=track([[-699.6,-771.2],[-699.9,-767],[-699.9,-763.6],[-699.75,-761.35],[-701,-759.3],[-701.5,-756.8],[-701.2,-752.5],[-700.6,-746]]), bale=9.75
const strolled=(t:number)=>{
  const u=clamp((t-1.75)/2.65,0,1), on=Math.max(0,t-4.95)
  return bale*(1-(1-u)**1.4)+(on<.4?on*on*4.4:.704+(on-.4)*3.52)
}
export const planASet:SetBuilder=(ctx,scene,own):SceneSet=>{
  const {ground}=ctx, root=new T.Group(), acts=sceneActs(scene), lines=sceneLines(scene)
  root.name='Cutscene · '+scene.id
  ctx.root.add(root)
  const yard=new FunnelYard(ctx), driver=hero(ctx,root,own), ghost=new Shape(root,ground), car={...funnel.lane.at(funnel.lane.length)}
  const parked={x:car.x,z:car.z,yaw:Math.PI-car.yaw}
  // The lamps of the car they are sitting in, on the one they caught.
  const lamp=new T.PointLight(0xffe2b4,26,17,1.35), [inX,inZ]=funnel.logi
  lamp.position.set(inX+4.6,ground(inX,inZ)+3.3,inZ+1.2)
  root.add(lamp)
  const [lx,lz]=funnel.larder, bitten=new T.Group(), p=new Parts(), v=new T.Vector3()
  turnip(p,[0,0,0],.17,[.3,.2,.9])
  p.finish(bitten,'Rófa í kjafti',solid(0x3a2c2c))
  root.add(bitten)
  // The film's clock on the yard's: the horn was twelve seconds ago, the banner has just let go.
  const horn=12, let_go=.2, seat=yard.drivers.map(({root:r})=>r.position.clone())
  const theirs=(['gudni','mundi'] as const).map((who,n):CastAct[]=>{
    const {model}=yard.masseys[n], cab=yard.drivers[n]
    const part=partOf(who,acts,cab.figure,()=>({x:0,z:0,yaw:Math.PI}),target=>{
      const m=markOf(target)
      model.root.updateMatrixWorld()
      const {x,y,z}=model.root.worldToLocal(v.set(m.x,ground(m.x,m.z)+1.5,m.z))
      return [x,y-seat[n].y,z]
    })
    return [...part?.acts??[],...spoken(scene,who)].map(a=>({...a,t:a.t+horn}))
  })
  const his=acts.filter(a=>a.who==='logi').map(a=>({do:a.do,t:a.t+horn,dur:a.dur,arm:'R'}) as CastAct)
  const state=(t:number)=>({time:40+t,rolled:[0,0,0],roll:2.5,called:horn+t,thrown:flightTime+.12+let_go+t,car,film:{logi:his,drivers:theirs,left:t<took?3:2}}), took=4.62
  // Where everybody drives to is worked out from where they stand, so stand first.
  yard.frame(0,state(0))
  const out=acts.find(a=>a.who==='mundi'&&a.do==='lean')
  return {
    root,driver,ground,rides:()=>false,speed:()=>0,
    pose(id,t) {
      if(id==='car')return {...parked,y:ground(parked.x,parked.z)}
      if(id==='kolla') {const k=stroll.at(strolled(t));return {x:k.x,z:k.z,yaw:Math.PI-k.yaw,y:ground(k.x,k.z)}}
      const m=markOf(marks[id]?id:acts.find(a=>a.who===id)!.at)
      return {...m,y:ground(m.x,m.z)}
    },
    look(id,t,out) {const {x,y,z}=this.pose(id,t);return out.set(x,y+(id==='kolla'?.9:1.4),z)},
    frame(t,dt) {
      settle(driver,ground,parked.x,parked.z,parked.yaw)
      driver.update(dt,0,0,false,false,true)
      yard.frame(dt,state(t))
      // Out of the cab on the side where the parcel is.
      const k=out?window(t,out.t,out.t+(out.dur??1),.5,.5):0, cab=yard.drivers[1].root
      cab.position.copy(seat[1]).add(v.set(-.5*k,-.02*k,-.12*k))
      cab.rotation.z=.36*k
      const s=strolled(t), pace=(strolled(t+.02)-strolled(t-.02))/.04
      ghost.frame(t,stroll,s,pace,1,undefined,[{do:'headUp',t:4.25,dur:.5},{do:'look',t:4.1,dur:.8,toward:[lx,ground(lx,lz)+1.55,lz]}])
      bitten.visible=t>=took
      if(bitten.visible) {
        ghost.kolla.root.updateMatrixWorld()
        bitten.position.copy(ghost.kolla.nose).add(v.set(0,-.02,.2)).applyMatrix4(ghost.kolla.root.matrixWorld)
        bitten.rotation.set(0,ghost.kolla.root.rotation.y+.6,0)
      }
    },
  }
}

// ---------------------------------------------------------------- last winter
/** The long wall of Samkomuhúsið in December: a string of lights, a plug, and a sheep on her way past. +z out of the wall. */
function lastWinter() {
  const root=new T.Group(), wall=new Parts(), snow=new Parts(), glows=new Glows(22,'Í fyrravetur · ljós'), flakes=new Puffs(70,0xeaf4ff,'Í fyrravetur · snjór')
  root.name='Í fyrravetur'
  for(let i=0;i<34;i++)wall.box(i%2?0xe9e0cd:0xddd3bd,[.298,2.9,.06],[-5+.3*i,1.35,-.03+.012*(i%2)],.008)
  wall.box(0xa8242c,[10.4,.24,.2],[0,2.72,.04],.02)
  wall.box(0x6d1b20,[10.6,.12,.62],[0,2.86,.2],.02)
  wall.box(0x7d8894,[10.3,.34,.12],[0,.06,.02],.02)
  // One window with somebody's warm evening in it.
  const [wx,wy]=[1.95,1.62]
  for(const s of [-1,1]) {wall.box(0xa8242c,[.1,1.02,.08],[wx+s*.5,wy,.05],.01);wall.box(0xa8242c,[1.1,.1,.08],[wx,wy+s*.5,.05],.01)}
  wall.box(0xa8242c,[.05,.92,.06],[wx,wy,.06],.005);wall.box(0xa8242c,[.92,.05,.06],[wx,wy,.06],.005)
  snow.oval(0xf4f9ff,[.6,.07,.1],[wx,wy-.44,.1])
  // Its socket, in a box of its own with a lid.
  const socket=[-1.55,.98] as const
  wall.box(0xf6f8fa,[.3,.36,.07],[socket[0],socket[1],.05],.03)
  wall.oval(0x2a3440,[.1,.1,.03],[socket[0],socket[1],.085])
  for(const s of [-1,1])wall.oval(0x05070a,[.018,.022,.02],[socket[0]+s*.036,socket[1],.108])
  // Snow on the roof, along the wall and over the yard.
  for(let i=0;i<22;i++)snow.oval(0xf1f7ff,[.42+.2*hash(i),.13+.07*hash(i+.3),.4],[-5.1+i*.49,2.98,.2])
  for(let i=0;i<26;i++)snow.oval(0xdfeafa,[.5+.3*hash(i+.1),.12+.16*hash(i+.6),.34],[-5+i*.41,.02,.26+.1*hash(i+.8)])
  for(let i=0;i<30;i++)snow.add(0xd9efff,new T.ConeGeometry(.022+.014*hash(i),.12+.22*hash(i+.4),6).rotateX(Math.PI).translate(-4.9+i*.34,2.73-.06*hash(i+.4),.47))
  const yard=new T.PlaneGeometry(18,12,48,30).rotateX(-Math.PI/2), at=yard.attributes.position
  for(let i=0;i<at.count;i++) {const x=at.getX(i), z=at.getZ(i);at.setY(i,.05*Math.sin(x*1.1+z*.7)+.035*Math.sin(x*2.3-z*1.9))}
  fastNormals(yard)
  snow.add(0xd2e2f6,yard.translate(0,0,5.6))
  wall.finish(root,'Í fyrravetur · veggur',solid(0x0b0c10))
  snow.finish(root,'Í fyrravetur · snjór',solid(0x141c2a))
  const night=new T.Mesh(new T.PlaneGeometry(26,9).translate(0,4,-1.6),new T.MeshBasicMaterial({color:0x0a1530,fog:false}))
  night.name='Í fyrravetur · himinn'
  const pane=new T.Mesh(new T.PlaneGeometry(.92,.92).translate(wx,wy,.045),new T.MeshBasicMaterial({color:0xffc774,fog:false}))
  root.add(night,pane,glows.mesh,flakes.mesh)
  // Hooks under the eave, a sag between each pair, and fifteen bulbs.
  const hooks=[-3.3,-2.1,-.9,.3,1.5,2.7,3.9], hues=[0xffb52e,0xff4b3a,0x54e08a,0x5fc4ff,0xff8bd0], line=(x:number)=>{
    const i=clamp(hooks.findIndex(h=>h>x)-1,0,hooks.length-2), u=(x-hooks[i])/1.2
    return 2.55-.62*u*(1-u)
  }
  const cable=new Parts(), cord=0x16301f
  cable.pipe(cord,.014,[[socket[0]-.16,socket[1]+.1,.09],[-2.4,1.3,.1],[-3.0,2.1,.1],[-3.3,2.55,.12]],20)
  cable.pipe(cord,.014,Array.from({length:49},(_,i)=>{const x=-3.3+i*.15;return [x,line(x),.13] as Point}),96)
  cable.finish(root,'Í fyrravetur · sería',solid())
  const bulbs=Array.from({length:16},(_,i)=>{
    const x=-3.05+i*.45, y=line(x)-.07, hex=hues[i%5], mesh=new T.Mesh(new T.SphereGeometry(.052,10,8),new T.MeshBasicMaterial({color:hex,toneMapped:false}))
    mesh.position.set(x,y,.14)
    root.add(mesh)
    return {x,hex,mesh,on:glows.add(hex,.4,.012,x,y,.2,1,.35),wash:0}
  })
  const spill=[-2,.6,3].map((x,i)=>glows.add(hues[i],2.3,0,x,2,.3,.16,0))
  // The cord from the plug to her foot, and the plug itself, as fat as a carrot.
  const points=Array.from({length:18},()=>new T.Vector3()), trail=new T.InstancedMesh(new T.CylinderGeometry(.014,.014,1,5).translate(0,.5,0),new T.MeshLambertMaterial({color:0x214a30,emissive:0x0c1c12}),17)
  trail.frustumCulled=false
  const plug=new T.Group(), body=new Parts()
  body.bar(0xff7a1a,.06,[0,0,.03],[0,0,.16],12,.045)
  body.bar(0xffa04d,.066,[0,0,.05],[0,0,.075],12)
  for(const s of [-1,1])body.bar(0xd9dee3,.011,[s*.03,0,.03],[s*.03,0,-.045],6)
  body.finish(plug,'Klóin',solid(0x4a1f04))
  const spark=glows.add(0xbfe8ff,.9,0,socket[0],socket[1],.16,0,1)
  root.add(trail,plug)
  const up=new T.Vector3(0,1,0), d=new T.Vector3(), m=new T.Matrix4(), q=new T.Quaternion(), one=new T.Vector3()
  const start=22, pulled=23.03
  return {root,pulled,
    /** hoof: her hind foot, in the room's own metres. */
    frame(t:number,hoof:T.Vector3) {
      const u=t-start, gone=t-pulled
      bulbs.forEach(({hex,mesh,on},i)=>{
        const level=gone>.012*i?0:1-.5*window(t,pulled-.12,pulled-.07,.03,.03)
        ;(mesh.material as T.MeshBasicMaterial).color.setHex(level?hex:0x20262e).multiplyScalar(level||1)
        glows.dim(on,.95*level)
      })
      for(const i of spill)glows.dim(i,gone>.05?0:.16)
      ;(pane.material as T.MeshBasicMaterial).color.setHex(gone>.16?0x101a2c:0xffc774)
      glows.dim(spark,gone>0?1.2*Math.exp(-gone*13):0)
      // Slack, then none, then it comes too.
      const off=clamp(gone/.75,0,1), from=d.set(socket[0]+off*1.15,Math.max(.07,socket[1]+.55*4*off*(1-off)*.7-socket[1]*off**1.7),.17+off*.62)
      plug.position.copy(from)
      plug.rotation.set(gone>0?-.3-off*2.2:0,gone>0?1.1*off:0,gone>0?off*3:0)
      const slack=.5*(1-smooth(u,.35,.98))+(gone>0?.22*off:0)
      points.forEach((p,i)=>{
        const k=i/17
        p.lerpVectors(from,hoof,k)
        p.y=Math.max(.05,p.y-slack*4*k*(1-k)*1.3+.02*Math.sin(k*20)*slack)
        p.z+=.3*slack*Math.sin(Math.PI*k)
      })
      for(let i=0;i<17;i++) {
        const l=one.subVectors(points[i+1],points[i]).length()
        q.setFromUnitVectors(up,one.divideScalar(l||1))
        trail.setMatrixAt(i,m.compose(points[i],q,new T.Vector3(1,l*1.04,1)))
      }
      trail.instanceMatrix.needsUpdate=true
      for(let i=0;i<70;i++) {
        const y=3.6-((hash(i)*3.8+t*.42)%3.8), x=-4.4+8.8*hash(i+.3)+.2*Math.sin(t*.9+i)
        flakes.set(i,x,y,.7+4.4*hash(i+.7),.018+.02*hash(i+.5),.75)
      }
      flakes.commit()
    }}
}

// ---------------------------------------------------------------- the boot
/** The CX-30 on the night of the watch, its lid a hand open, and somebody at home. */
function stowaway(ctx:FieldContext) {
  const car=cars.find(c=>c.id==='cx30')!, model=makeVehicle(car,{...makeTune(car),wing:false,neon:false}), gate=tailgate(model), load=sackOfTurnips()
  ctx.prepareVehicle?.(model)
  Shadows.prepare(model.root)
  const dim=lampSwitch(model), {boot}=gate
  load.root.position.set(.3,.6,1.82)
  load.roll.rotation.set(.62,0,.3)
  load.spare.position.set(-.56,.09,.3)
  boot.add(load.root)
  const more=new Parts(), dark=new Parts(), lit=solid(0x59371a)
  for(const [x,y,z,r,ax,az] of [[-.42,.72,1.98,.09,-.6,.5],[-.24,.7,2.06,.075,.3,.8],[-.03,.71,2.03,.085,-.2,.5],[.08,.7,1.86,.08,.4,.2],[-.5,.7,1.76,.08,-.5,.2]] as const)turnip(more,[x,y,z],r,[ax,1,az])
  for(let i=0;i<34;i++) {
    const x=-.55+1.1*hash(i), z=1.72+.36*hash(i+.4), a=hash(i+.7)*6.28
    more.bar([0xe8c766,0xcfa648,0xf3da8c][i%3],.006,[x,.635+.05*hash(i+.2),z],[x+.13*Math.cos(a),.65+.09*hash(i+.9),z+.13*Math.sin(a)],4,.003)
  }
  more.finish(boot,'Rófur og hey',lit)
  // Black wool in a black boot: two eyes, and the lights she had on already.
  dark.oval(0x2c2628,[.2,.19,.17],[-.17,.94,1.62])
  for(let i=0;i<9;i++)dark.oval([0x463d40,0x635553,0x3a3134][i%3],[.075,.06,.07],[-.17+.2*(hash(i)-.5)*1.5,1.08+.05*hash(i+.4),1.66+.06*hash(i+.7)])
  for(const s of [-1,1])dark.oval(0x352e32,[.1,.035,.04],[-.17+s*.24,1.0,1.63],s*-.2)
  dark.finish(boot,'Svört ull',solid(0x120d0c))
  const eyes=new T.Group(), amber=new T.MeshBasicMaterial({color:0xffab2e,toneMapped:false}), black=new T.MeshBasicMaterial({color:0x080506})
  for(const s of [-1,1]) {
    const eye=new T.Group(), ball=new T.Mesh(new T.SphereGeometry(1,16,12).scale(.052,.05,.02),amber), slit=new T.Mesh(new T.SphereGeometry(1,12,8).scale(.031,.012,.012),black), shine=new T.Mesh(new T.SphereGeometry(.009,8,6),new T.MeshBasicMaterial({color:0xffffff}))
    slit.position.z=.016
    shine.position.set(-.014,.018,.022)
    eye.add(ball,slit,shine)
    eye.position.set(s*.078,0,0)
    eyes.add(eye)
  }
  eyes.position.set(-.17,.955,1.8)
  boot.add(eyes)
  const glows=new Glows(10,'Skottið · ljós'), lamps=[[-.36,1.02,1.72,0xffd54a],[.0,1.03,1.74,0x54e08a],[-.28,.86,1.82,0xff6a5a]] as const
  const bulbs=lamps.map(([, , ,hex])=>glows.add(hex,.12,.004,0,0,0,0,.4)), gold=glows.add(0xffb765,.8,0,0,0,0,0,0)
  const puff=new Puffs(18,0xe8d6a0,'Skottið · hey'), p=new T.Vector3()
  const root=new T.Group()
  root.name='Skottið í fyrrinótt'
  root.add(model.root,glows.mesh,puff.mesh)
  const start=20, hop=start+.98
  return {root,model,
    frame(t:number,dt:number,ground:FieldContext['ground'],{x,z,yaw}:MarkPoint) {
      settle(model,ground,x,z,yaw)
      model.update(dt,0,0,false,false,true)
      dim(0,.02)
      const age=t-hop, kick=age>0?Math.exp(-age*6)*Math.abs(Math.sin(age*17)):0
      gate.open(.5+.24*kick)
      // Left, right, and then wide: who, me?
      const wide=1+.28*window(t,hop+.02,hop+.4,.05,.2), blink=1-.95*(window(t,start+.45,start+.52,.05,.06)+window(t,hop+.62,hop+.68,.05,.06))
      eyes.scale.set(wide,wide*Math.max(.05,blink),1)
      eyes.position.x=-.17+.012*Math.sin((t-start)*5)*(1-smooth(t,hop-.2,hop))
      eyes.position.y=.955+.03*kick
      load.roll.position.y=.05*kick
      load.spare.position.y=.09+.09*kick
      model.root.updateMatrixWorld()
      lamps.forEach(([a,b,c],i)=>{glows.move(bulbs[i],p.set(a,b+.03*kick,c).applyMatrix4(boot.matrixWorld));glows.dim(bulbs[i],.9+.1*Math.sin(t*6+i))})
      glows.move(gold,p.set(-.05,.9,1.9).applyMatrix4(boot.matrixWorld))
      glows.dim(gold,.4)
      for(let i=0;i<18;i++) {
        const a=clamp(age/.9,0,1), s=(hash(i)-.5)*1.1
        p.set(s*(1+a),.86+.4*hash(i+.3)*a-.5*a*a,2.2+.75*hash(i+.6)*Math.sqrt(a)).applyMatrix4(boot.matrixWorld)
        puff.set(i,p.x,p.y,p.z,.03+.1*a*hash(i+.8),age>0?.42*(1-a):0)
      }
      puff.commit()
    }}
}

// ---------------------------------------------------------------- the ring
/** For each shot: where a soft lamp stands beside the lens, in the trailer's frame, how strong and what colour. */
const keys:readonly (readonly [x:number,y:number,z:number,power:number,hex:number])[]=[
  [-2.6,3.4,-6.5,7,0xb9d2ff],[.9,2.3,-.2,7,0xffe0bd],[1.7,1.75,-.6,4.2,0xffe2c4],[1.6,1.7,-2.2,3.2,0xcfe0ff],[1.2,3.2,-7,9,0xc6dbff],
  [1.5,1.7,-.7,5.2,0xffe9cf],[0,0,0,0,0xffffff],[0,0,0,0,0xffffff],[-4.6,2.3,1.1,8,0xffe6cb],[0,0,0,15,0xffe0bd],[0,0,0,0,0xffffff],
]
export const ertuSet:SetBuilder=(ctx,scene,own):SceneSet=>{
  const root=new T.Group(), land=ctx.ground, up=upRamp(land), acts=sceneActs(scene), glows=new Glows(46,'Hver ertu · ljós')
  root.name='Cutscene · '+scene.id
  ctx.root.add(root)
  const cutTo=(i:number)=>scene.shots[i].t0, sound=scene.shots.flatMap(s=>s.cues??[]).find(c=>c.cue==='reed')!.at
  // The place under the grass where it is still last winter.
  const wall=markOf('hall.veggur'), deep=land(wall.x,wall.z)-16
  const ground=(x:number,z:number)=>Math.hypot(x-wall.x,z-wall.z)<12?deep:up(x,z)

  // ---------- what stands round it ----------
  const trailer=sheepTrailer(), tail=land(ramp.x,ramp.top), middle=markOf('hall.kerra')
  trailer.root.position.set(ramp.x,tail,ramp.top)
  root.add(trailer.root)
  // The jockey wheel it leans on since the Land Rover left it.
  const foot=new Parts()
  foot.bar(0x8b98a3,.035,[.16,0,-5.5],[.16,.62,-5.5],8)
  foot.finish(trailer.root,'Bettý · stoð undir beisli',solid())
  const lantern=new T.PointLight(0xffc66e,17,15,1.5), key=new T.PointLight(0xffffff,0,16,1.35), beam=new T.PointLight(0xffe2ae,0,13,1.4)
  root.add(lantern,key,beam)
  const saga=hero(ctx,root,own), stock=(id:string)=>{
    const car=cars.find(c=>c.id===id)!, model=makeVehicle(car,{...makeTune(car),wing:false,neon:false})
    ctx.prepareVehicle?.(model)
    return model
  }
  const standing=([['hall.kerra.massey',stock('massey'),.4],['hall.kerra.rod',stock('massey-rod'),.8],['hall.kerra.lancer',sceneVehicle(ctx,'lancer'),1.2],
    ['hall.kerra.rover',stock('rover'),1.6],['hall.kerra.bill',saga,2]] as const).map(([mark,model,on])=>{
    if(model!==saga) {emptySeat(model.root);Shadows.prepare(model.root);root.add(model.root);const m=markOf(mark);settle(model,land,m.x,m.z,m.yaw)}
    const cones=fogLamps(model), [x,y,z]=model.lamps.front
    model.root.add(cones.root)
    return {model,on,cones,lamps:headlights(glows,x,y,z)}
  })
  const banks=fogBanks(land,{x:-688,z:-756},30,30), shine=glows.add(0xffc66e,1.5,.012,ramp.x,tail+2.21,ramp.top-.35,.85,.45)
  const inside=glows.add(0xffd9a0,2.6,0,ramp.x,tail+1.5,ramp.top-.6,.3,0)
  root.add(glows.mesh,banks.mesh)

  // ---------- who it is ----------
  const kolla=new Kolla(), cover=new DuvetCover(), props=kollaProps(kolla,castMaterial()), stand=(({x,z,yaw}:MarkPoint)=>({x,z,yaw:Math.PI-yaw}))(markOf('hall.kerra.kolla'))
  Shadows.prepare(kolla.root)
  for(const o of [props.hay,props.rope,props.snow,props.cup])o.visible=false
  root.add(kolla.root,cover.mesh)
  const wisps=[0xffd54a,0x54e08a,0xff6a5a].map((hex,i)=>({off:[(i-1)*.4,.8+.16*(i%2)] as const,i:glows.add(hex,.8,.01,0,0,0,0,.5)})), wool=glows.add(0xf4f2ff,1.5,0,0,0,0,0,0)
  const face:[number,number,number]=[stand.x,up(stand.x,stand.z)+1,stand.z+.62]
  const people=troupe(ctx,scene,{marks,hire:['arelia','betty','una',{id:'logi',dress:'socks'}],floor:up,suit:'rally',points:{kolla:face,logi:[markOf('hall.kerra.logi').x,land(-683.9,-755.8)+1.7,markOf('hall.kerra.logi').z],car:[markOf('hall.kerra.bill').x,land(-680.6,-751.2)+1,markOf('hall.kerra.bill').z]}})
  root.add(people.root)
  const nobody:readonly string[]=[], seen:readonly (readonly string[])[]=[['arelia','betty','una','logi','aron','joi'],['arelia','aron'],['arelia','aron','joi'],['aron'],
    ['arelia','betty','una','logi','aron','joi'],['logi'],nobody,nobody,['betty','una','aron','joi'],nobody,nobody]
  const straw=new Puffs(26,0xf0d88e,'Hver ertu · strá')
  root.add(straw.mesh)

  // ---------- two memories, and somebody on a quad ----------
  const before=stowaway(ctx), winter=lastWinter(), past=markOf('hall.skott')
  before.root.visible=winter.root.visible=false
  winter.root.position.set(wall.x,deep,wall.z)
  root.add(before.root,winter.root)
  const wander=track([[wall.x-.55,wall.z+1.05],[wall.x+.7,wall.z+1.3],[wall.x+2.6,wall.z+2]])
  const guide=new QuadGuide(ctx), home=meadow.lane.at(10), turn=track([[-668.4,-731],[-668.4,-736.6],[-667.7,-739.3],[-666.05,-740.5],[-664.4,-739.8],[home.x-.05,home.z],[home.x,home.z+8]])
  let round=0
  for(let s=8;s<turn.length;s+=.05)if(turn.at(s).z>home.z&&s>12){round=s;break}
  const came=scene.shots.length-2, comes=(t:number)=>lerp(3.4,round,1-(1-clamp((t-cutTo(came))/(scene.total-cutTo(came)),0,1))**1.5)
  const run=track([[-661.7,-744.2],[-662,-742.4],[-662.1,-740.8],[home.x+1.75,home.z-1.4],[home.x+1.8,home.z+6]]), after=acts.find(a=>a.who==='kolla'&&a.do==='trot'&&a.t>cutTo(came))?.t??cutTo(came)
  let ends=0
  for(let s=1;s<run.length;s+=.05)if(run.at(s).z>home.z-1.4){ends=s;break}
  const ran=(t:number)=>{const u=clamp((t-after)/(scene.total-after),0,1);return ends*(1-(1-u)**1.35)}
  const engi=markOf('hall.engi'), rail:Rail={launch:acts.find(a=>a.who==='car'&&a.do==='launch')!.t,at:scene.handoff.liveAt,speed:scene.handoff.speed,jump:5.4}, whole=railDistance(rail,scene.total)
  const carAt=(t:number):Pose=>{
    if(t<cutTo(came)) {const m=markOf('hall.kerra.bill');return {...m,y:land(m.x,m.z)}}
    const s=railDistance(rail,t)-whole, x=engi.x+s*Math.sin(engi.yaw), z=engi.z-s*Math.cos(engi.yaw)
    return {x,z,yaw:engi.yaw,y:land(x,z)}
  }
  const undim=dimWorld(ctx,.7,[lantern,key,beam]), shore=noFarShore(ctx.root), v=new T.Vector3(), w=new T.Vector3()
  const kollaActs:readonly KollaAct[]=[{do:'headUp',t:-3,dur:8.8,amount:.7},{do:'look',t:6.4,dur:4.4,toward:[-688.1,up(-688.1,-759.3)+1.05,-759.3]},{do:'shake',t:12.95,dur:.55},{do:'chew',t:14.4,dur:2.3},
    {do:'look',t:15.8,dur:4.4,toward:[-686.7,up(-686.7,-758.2)+1.2,-758.2]},{do:'baa',t:17,dur:.8},{do:'chew',t:18.1,dur:2.4},{do:'look',t:23.8,dur:4.9,toward:[-691,land(-691,-758.4)+1.2,-758.4]},{do:'chew',t:23.7,dur:2.7},{do:'headUp',t:26.7,dur:.9},{do:'chew',t:27.6}]

  return {
    root,driver:saga,ground,rides:id=>id==='car',
    speed:t=>t<cutTo(came)?0:railSpeed(rail,t),
    pose(id:MarkId|ActorId,t) {
      if(id==='car')return carAt(t)
      if(marks[id])return {...markOf(id),y:ground(markOf(id).x,markOf(id).z)}
      if(id==='kolla')return {...markOf('hall.kerra.kolla'),y:up(stand.x,stand.z)}
      return people.pose(id,t)
    },
    look(id,t,out) {return id==='car'?place(carAt(t),[0,.8,0],out):people.look(id,t,out)},
    frame(t,dt,shot,taps,eye) {
      const i=shotIndex(scene,t), boot=!!shot.props?.includes('boot'), december=!!shot.props?.includes('winter'), last=i>=came, here=!boot&&!december&&!last
      // ---------- lamps ----------
      const sway=.16*Math.sin(t*2.3)*Math.exp(-Math.max(0,t)*.12)+.05*Math.sin(t*1.1)
      trailer.lantern.rotation.set(.3*sway,0,sway)
      trailer.root.visible=!december&&!boot
      const flicker=.94+.06*Math.sin(t*7.3)*Math.sin(t*2.9)
      const [kx,ky,kz,power,hex]=keys[i]
      if(boot) {
        lantern.position.copy(place({...past,y:land(past.x,past.z)},[.35,1.35,-2.6],v));lantern.intensity=1.5
        key.position.copy(place({...past,y:land(past.x,past.z)},[1.6,2.2,-4.4],v));key.color.setHex(0xb9d2ff);key.intensity=2.4
        beam.intensity=0
      } else if(december) {
        const gone=t>=winter.pulled+.1
        lantern.position.set(wall.x+.2,deep+2.5,wall.z+1.9);lantern.intensity=gone?0:7
        key.position.set(wall.x-2.6,deep+4.2,wall.z+6);key.color.setHex(0x9fc0ff);key.intensity=gone?7:9
        beam.intensity=0
      } else {
        lantern.position.set(ramp.x+.35*sway,tail+1.95,ramp.top+.25);lantern.intensity=(i===0||i===4?10:8)*flicker*(last?.6:1)
        key.color.setHex(hex);key.intensity=power
        if(i===came)place({...engi,y:land(engi.x,engi.z)},[-1.6,2.6,4.4],key.position)
        else place({...middle,y:land(middle.x,middle.z)},[kx,ky,kz],key.position)
        // What the ring of lamps throws on whoever stands in the middle of it.
        beam.position.set(-688.2,tail+1.25,-754.6)
        beam.intensity=last?0:i===0?10*smooth(t,.4,2.1):i===8?5:10
      }
      for(const {model,on,cones,lamps} of standing) {
        const own=model===saga, level=boot||december?0:last&&!own?.4:own&&last?1:smooth(t,on,on+.12)
        if(!own)model.root.visible=here||last
        model.update(dt,own&&last?railSpeed(rail,t):0,0,false,false,level>.02)
        cones.frame((own&&last?.5:.42)*level*Number(!boot&&!december),t)
        lamps(model.root,.85*level)
      }
      const at=carAt(t)
      settle(saga,land,at.x,at.z,at.yaw)
      emptySeat(saga.root,last?0:1)
      saga.root.visible=!boot&&!december
      glows.dim(shine,here?.85*flicker:0)
      glows.dim(inside,here?.3*flicker:0)
      banks.frame(t,eye,december?0:boot?.8:1)

      // ---------- the people ----------
      people.frame(t,dt,taps,{only:seen[i]})
      const logi=people.company.figure('logi')

      // ---------- the sheep ----------
      const u=t-sound, bare=smooth(u,2.4,3.1)
      if(december) {
        const walked=.2+(t-22)*1.18, k=kollaAt([{do:'headUp',t:20,dur:9,amount:.6}],t,{track:wander,distance:q=>.2+Math.max(0,q-22)*1.18,gait:'walk'})
        kolla.dress({lights:false,bells:1})
        kolla.root.visible=walked>0
        kolla.pose(k,ground,t)
        winter.frame(t,w.set(k.feet[3].x-wall.x,.07+k.feet[3].lift,k.feet[3].z-wall.z))
      } else {
        kolla.root.visible=!boot
        kolla.dress({lights:true,bells:5,glow:lerp(1,1.15,bare)})
        const k=last?kollaAt([],t,{track:run,distance:ran}):kollaAt(kollaActs,t,{stand,covered:bare<.5})
        if(last&&!k.swing)k.swing=0
        kolla.pose(k,ground,t)
      }
      props.turnip.visible=!december&&(t>=14.4||t>=cutTo(8))
      before.root.visible=boot
      winter.root.visible=december
      if(boot)before.frame(t,dt,land,past)

      // ---------- the sheet ----------
      const worn=t<cutTo(5)+.01||i===5
      cover.mesh.visible=here&&worn
      if(cover.mesh.visible) {
        const {position}=logi.root
        // It comes down a little faster than cloth does, so there is time left to be a ghost in it.
        const hurry=.7*smooth(u,4.2,6), {shape,glow,eyes}=releaseAt(kolla,{t:sound-hurry,on:[position.x,position.y,position.z],height:logi.height,figure:logi},t)
        // Out from under the roof of the trailer before it is as high as that.
        const clear=.95*smooth(u,1.6,3)*(1-smooth(u,4,5.6))
        cover.drape(u+hurry>7.2?overFigure(logi,t):(x,z,out)=>{shape(x,z,out);out.z+=clear},{glow:1.9*glow,eyes:.45*eyes,t})
      }
      const covered=here&&t<cutTo(5)?1-smooth(u,1.8,2.6):0
      for(const {i:n,off:[along,high]} of wisps) {
        glows.move(n,v.set(stand.x+along*.6,up(stand.x,stand.z)+high,stand.z+.25+along*.3))
        glows.dim(n,.6*covered*(.85+.15*Math.sin(t*5+n)))
      }
      glows.move(wool,v.set(stand.x,up(stand.x,stand.z)+.8,stand.z+.2))
      glows.dim(wool,.34*covered)
      // Straw that went up with it.
      for(let n=0;n<26;n++) {
        const age=u-2-.7*hash(n), k=clamp(age/2.2,0,1), a=hash(n+.4)*6.28, r=.3+1.1*hash(n+.2)*Math.sqrt(k)
        straw.set(n,stand.x+r*Math.cos(a),up(stand.x,stand.z)+.3+2.6*k*hash(n+.7)-1.5*k*k,stand.z+.3+r*Math.sin(a),.018+.02*hash(n+.9),here&&age>0?.9*(1-k):0)
      }
      straw.commit()

      // ---------- somebody who has known for weeks ----------
      const s=comes(t), wave=acts.find(a=>a.who==='kristjan')!.t
      guide.frame(t,dt,turn,s,(comes(t+.02)-comes(t-.02))/.04,t<wave?9:t-wave,{shown:last,acts:spoken(scene,'kristjan'),back:[engi.x-.4,1.35,engi.z]})
    },
    dispose() {undim();shore()},
  }
}