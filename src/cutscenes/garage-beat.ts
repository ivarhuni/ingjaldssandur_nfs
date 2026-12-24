import { fastNormals } from '../fast-normals'
import * as T from 'three'
import { cars, makeTune } from '../cars'
import { held } from '../cast-props'
import type { Act, Cam, Cutscene, Gesture, MarkId, SceneLight, Shot, SiteId, Stamp } from '../cutscene'
import type { MarkPoint, SceneSet, SetBuilder } from '../cutscene-set'
import type { FieldContext } from '../field'
import { allNeon, neon, type NeonPlace } from '../neon-save'
import { lampOrder } from '../saga-car'
import { stageDress } from '../saga-dress'
import { lampSets } from '../saga-lamps'
import { bootWorkshop } from '../saga-props-a2'
import type { SceneBed, SceneCue } from '../scene-cues'
import { Parts, pivot } from '../story-machinery-parts'
import type { StoryId } from '../story-book'
import { makeVehicle } from '../vehicle'
import { withPlate } from '../plates'
import { hash, rollOut, troupe, type Way } from './hall-day-set'
import type { Film } from './index'
import { marksA2 } from './marks-a2'
import { Glows, Puffs } from './night-lights'

// "Bíllinn vaknar" (story.md 2.9): four seconds in which the family car gets its
// next row of lamps. Chapter 3 shows it in the barn at Brekka; in chapters 4 and
// 8 the garage comes to the car, in the boot of Mummi's Legacy. One builder
// makes all three, so they share a rhythm: a door, three clicks, and away.
const smooth=T.MathUtils.smoothstep, clamp=(v:number)=>Math.min(1,Math.max(0,v))
const lampsAt=.72, clicks=[1.2,1.65,2.1] as const, away=2.6, launch=3, handSpeed=6

/** The close pictures a beat can choose from, each on one click of the ratchet. */
export type GarageInsert='sill'|'stripe'|'wheel'|'flank'|'pod'|'bonnet'
export interface GaragePlan {
  id:`${string}-garage`
  /** Rows of six lamps the car has when the beat is over. */
  stage:1|2|3
  title:{is:string,en:string}
  stamp:Stamp
  site:SiteId
  chapter?:StoryId
  world:{light:SceneLight,winter:boolean}
  /** The signs that are lit by now, steady from the first frame. */
  lit:readonly NeonPlace[]
  /** Your marks. bootMarks() works out everything but the car's own. */
  marks:Readonly<Record<string,MarkPoint>>
  /** Names in marks. `car` is where it stands when the engine starts and `away` where the scene leaves it. */
  at:{car:MarkId,away:MarkId,mummi:MarkId,
    /** The barn: the car behind the doors, and where Mummi has rolled the leaf to. */
    inside?:MarkId,rolled?:MarkId,door?:MarkId,
    /** No barn: where the Legacy stands, tail to the lens. */
    legacy?:MarkId}
  line:{cue:string,is:string,en:string,hold:number}
  inserts:readonly [GarageInsert,GarageInsert,GarageInsert]
  /** What Mummi does in the first second. */
  mummi?:Gesture
  /** The lamps again, upside down in wet sand. */
  wet?:boolean
  /** A cap of snow on the Legacy and a slab of it on the bonnet. */
  snow?:boolean
  /** Anything of your own in the picture. */
  dress?(ctx:FieldContext):{root:T.Object3D,frame?(t:number):void,dispose?():void}
}

/** Everything a boot beat needs, from where the car stands. Spread the three into your marks. */
export function bootMarks({x,z,yaw}:MarkPoint) {
  const s=Math.sin(yaw), c=Math.cos(yaw), at=(right:number,ahead:number,turn=0):MarkPoint=>({x:x+right*c+ahead*s,z:z+right*s-ahead*c,yaw:yaw+turn})
  return {legacy:at(-3.15,.35),mummi:at(-4.55,-3.05,2.35),away:at(0,handSpeed*(4-launch)/2)}
}

// The lens looks at the left flank, from between the car and the door.
const close:Readonly<Record<GarageInsert,Cam>>={
  sill:{kind:'insert',on:'car',from:[-1.56,.44,.98],to:[-1.5,.425,.92],aim:[-.975,.33,.6],fov:30,move:'push',ease:'linear'},
  stripe:{kind:'insert',on:'car',from:[-1.85,.66,.32],to:[-1.82,.65,.1],aim:[-.93,.46,-.3],aimTo:[-.93,.47,-.48],fov:30,move:'track',ease:'linear'},
  wheel:{kind:'insert',on:'car',from:[-1.86,.5,1.84],to:[-1.8,.48,1.78],aim:[-.92,.37,1.24],fov:30,move:'push',ease:'linear'},
  flank:{kind:'insert',on:'car',from:[-1.88,.32,1.95],to:[-1.96,.31,1.72],aim:[-.97,.2,-.02],fov:30,move:'track',ease:'linear'},
  pod:{kind:'insert',on:'car',from:[-.85,1.72,1.5],to:[-.75,1.7,1.4],aim:[-.06,1.63,.07],fov:30,move:'push',ease:'linear'},
  bonnet:{kind:'insert',on:'car',from:[-1.75,1.42,3.1],to:[-1.7,1.4,3],aim:[-.1,.8,1.45],fov:30,move:'push',ease:'linear'},
}
// In a barn the front wheel stands in the doorway: there it is the one at the back.
const behind:Cam={kind:'insert',on:'car',from:[-1.95,.44,-2.35],to:[-1.89,.43,-2.25],aim:[-.93,.38,-1.25],fov:30,move:'push',ease:'linear'}

function script(plan:GaragePlan):Cutscene {
  const {at,line}=plan, barn=!!at.door, spot=plan.marks[at.door??at.car], y=0
  const pos=[spot.x,y,spot.z] as const
  const acts:Act[]=barn
    ?[{who:'brodir',at:at.mummi,t:0,dur:.2,do:'pull',toward:at.rolled},{who:'brodir',at:at.rolled!,t:.05,dur:.95,do:'pull',toward:at.door},
      {who:'brodir',at:at.rolled!,t:.95,dur:1,do:'smile',toward:'car'}]
    :[{who:'brodir',at:at.mummi,t:0,dur:.9,do:plan.mummi??'raise',toward:'car'},{who:'brodir',at:at.mummi,t:.6,dur:1.4,do:'smile',toward:'car'}]
  const first:Cam=barn
    ?{kind:'low',on:at.door!,from:[-2.3,.22,5.7],to:[-2.2,.2,5.3],aim:[.15,1.5,-1],fov:40,move:'push',ease:'linear'}
    :{kind:'low',on:'car',from:[-1,.7,-8.1],to:[-1.05,.68,-7.7],aim:[-2.1,1,-1],fov:40,move:'push',ease:'linear'}
  const shot=(i:0|1|2):Shot=>({t0:clicks[i],dur:(clicks[i+1]??away)-clicks[i],cam:barn&&plan.inserts[i]==='wheel'?behind:close[plan.inserts[i]],
    lines:i?[]:[{t:1.3,cue:line.cue,who:'brodir',via:'room',is:line.is,en:line.en,hold:line.hold}],
    cues:[{at:clicks[i],cue:'ratchet',gain:.9},...plan.inserts[i]==='bonnet'?[{at:clicks[i]+.2,cue:'thump',gain:.6} as SceneCue]:[]]})
  return {
    id:plan.id,title:plan.title,stamp:plan.stamp,site:plan.site,world:plan.world,total:4,
    cast:['brodir','car'],
    handoff:{vehicle:'cx30',mark:at.away,speed:handSpeed,liveAt:4},
    shots:[
      {t0:0,dur:1.2,cam:first,acts,cues:[{at:.02,cue:barn?'barn-door':'hatch',pos,gain:.9},{at:lampsAt,cue:'pops',gain:.55}]},
      shot(0),shot(1),shot(2),
      {t0:away,dur:1.4,cam:{kind:'car',on:'car',from:[-2.7,.95,-5],to:[-2,1.15,-5.2],aim:[.2,.8,.7],fov:43,move:'track',ease:'inOut'},
        cues:[{at:away+.04,cue:'start',car:'cx30',gain:.9},{at:launch,cue:'launch',car:'cx30',gain:.8}]},
    ],
  }
}

// The ground at 9000 must finish before we erase the doorway's depth.
// Keep the original order inside the barn, including the lamp and veil.
const doorwayOrder=9005
/** Drawn after the hole in the wall, so that it can stand in it and behind it. */
function late(root:T.Object3D) {
  root.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Sprite||o instanceof T.Points)o.renderOrder+=doorwayOrder+15})
}

/** The barn at Brekka belongs to the world and its doors are shut. This opens
 *  them: a hole for the eye, a room behind it and two leaves that roll. */
function barnDoors(ctx:FieldContext,{x,z,yaw}:MarkPoint) {
  const root=new T.Group(), wide=3.97, high=3.54, leaf=wide/2, run=1.3
  root.name='Hlaðan · opnar dyr'
  root.position.set(x,ctx.ground(x,z),z)
  root.rotation.y=Math.PI-yaw
  // Whatever the world drew in the doorway is as far away as the sky now, so
  // that the room behind it can be drawn afterwards. It asks nobody what stands
  // in front, so all of the beat is drawn after it: see `late`.
  const hole=new T.Mesh(new T.PlaneGeometry(wide,high),new T.ShaderMaterial({depthFunc:T.AlwaysDepth,
    vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'void main(){gl_FragColor=vec4(.018,.016,.02,1.);gl_FragDepth=.99999;}'}))
  hole.name='Dyrnar'
  hole.position.set(0,high/2,.27)
  hole.renderOrder=5
  root.add(hole)

  const room=new Parts(), night=new T.MeshBasicMaterial({vertexColors:true})
  const wall=0x2c2a2e, deep=0x1b1a20, wood=0x3a2a20, ink=0x100f13
  room.box(0x352f2b,[6.2,.06,8.6],[0,.0,-4.5]);room.box(deep,[6.2,.08,8.6],[0,3.8,-4.5])
  for(const s of [-1,1]) {
    room.box(wall,[.1,3.8,8.6],[s*3.05,1.9,-4.5])
    for(let i=0;i<5;i++)room.box(deep,[.14,3.7,.16],[s*2.96,1.9,-.9-i*1.75])
  }
  room.box(wall,[6.2,3.8,.1],[0,1.9,-8.75])
  for(let i=0;i<5;i++)room.box(wood,[6.1,.16,.18],[0,3.62,-.9-i*1.75])
  // A bench along the back with its tools, a ladder and tyres on the wall.
  room.box(wood,[3.6,.09,.7],[-.9,.92,-8.3]);for(const s of [-2.6,-.9,.8])room.box(ink,[.1,.9,.6],[s,.45,-8.3])
  room.box(0x54452f,[2.8,.9,.04],[-1,1.75,-8.66])
  for(let i=0;i<9;i++)room.box(0x8d8576,[.035,.5-.035*i,.03],[-2.2+i*.3,1.85-.01*i,-8.62])
  room.box(0x7a2420,[.6,.42,.4],[.2,1.18,-8.3])
  for(let i=0;i<3;i++)room.add(ink,new T.TorusGeometry(.3,.12,8,20).rotateY(Math.PI/2).translate(-2.88,1.3+i*.68,-3.2-.2*i))
  for(const s of [-.24,.24])room.bar(wood,.035,[-2.86,.05,-5.6+s],[-2.86,3.2,-5.6+s],6)
  for(let i=0;i<8;i++)room.bar(wood,.025,[-2.86,.4+i*.36,-5.84],[-2.86,.4+i*.36,-5.36],6)
  room.finish(root,'Hlaðan · inni',night)
  const lamp=new T.Mesh(new T.SphereGeometry(.07,12,10),new T.MeshBasicMaterial({color:0xffd694,toneMapped:false}))
  lamp.position.set(1.5,2.72,-5.4)
  const glow=new Glows(2,'Hlaðan · pera')
  glow.add(0xffa94a,1.5,0,1.5,2.72,-5.4,.55,.3);glow.add(0xff9238,3.4,0,1.2,1.7,-6.2,.16,0)
  root.add(lamp,glow.mesh)
  glow.mesh.renderOrder=-6

  // Dusk between the lens and the car. It lifts as the lamps come on.
  const veil=new T.Mesh(new T.PlaneGeometry(wide,high),new T.MeshBasicMaterial({color:0x06060c,transparent:true,opacity:.8,depthWrite:false}))
  veil.position.set(0,high/2,.12)
  veil.renderOrder=-5
  root.add(veil)

  const rail=new Parts()
  rail.box(0x515f66,[7,.1,.09],[0,high+.085,.32]);rail.box(0xa9b7ba,[7.04,.03,.16],[0,high+.15,.32])
  rail.finish(root,'Hlaðan · braut',new T.MeshLambertMaterial({vertexColors:true}))
  const leaves=[-1,1].map(side=>{
    const one=pivot(root,'Hurð',side*leaf/2,0,.34), p=new Parts()
    p.box(0x929da4,[leaf-.03,high-.09,.055],[0,high/2,0])
    for(let u=-.86;u<.9;u+=.29)p.box(0x87949b,[.042,high-.11,.05],[u,high/2,.024])
    p.box(0x515f66,[leaf-.04,.15,.035],[0,.14,.036])
    for(const u of [-.68,.68]){p.box(0x515f66,[.085,.33,.05],[u,high-.05,.05]);p.bar(0x26343b,.05,[u,high+.08,.0],[u,high+.08,.07],12)}
    p.box(0x26343b,[.05,.4,.09],[side*.52,1.18,.07]);p.box(0xa9b7ba,[.036,.34,.03],[side*.52,1.18,.125])
    p.finish(one,'Hurð · borð',new T.MeshLambertMaterial({vertexColors:true}))
    return {one,side}
  })
  late(root)
  hole.renderOrder=doorwayOrder
  return {root,run,
    /** open: 0 to 1 for the leaf Mummi rolls; the other one is out of the way already. dark: 0 to 1. */
    frame(open:number,dark:number) {
      for(const {one,side} of leaves)one.position.x=side*(leaf/2+run*(side<0?1:open))
      veil.visible=dark>0
      veil.material.opacity=dark
    }}
}

/** Scene, set and bed for one garage beat, ready for your films list. */
export function garageBeat(plan:GaragePlan):Film {
  const scene=script(plan), {marks,at}=plan
  const set:SetBuilder=(ctx):SceneSet=>{
    const root=new T.Group(), {ground}=ctx
    root.name='Cutscene · Bíllinn vaknar '+plan.stage
    ctx.root.add(root)
    neon.show({...allNeon('off'),...Object.fromEntries(plan.lit.map(id=>[id,'on']))})
    // Always this beat's own car: it shows the stage of the story, whatever the album says.
    const family=cars.find(({id})=>id==='cx30')!
    const saga=makeVehicle(family,ctx.tune(family)), dress=stageDress(saga,plan.stage)
    const hidden=at.inside&&marks[at.inside], stand=marks[at.car], wheelClick=clicks[plan.inserts.indexOf('wheel')]
    const waits=(m:MarkPoint):Way=>({at:()=>m,speed:()=>0,steer:t=>wheelClick&&t<away?.5*smooth(t,wheelClick,wheelClick+.16):0})
    const roll=rollOut(waits(stand),{launch,at:4,speed:handSpeed,jump:handSpeed*1.3/(4-launch)})
    const line:Way=hidden?{at:t=>t<away?hidden:roll.at(t),speed:t=>t<away?0:roll.speed(t),steer:t=>t<away?waits(hidden).steer(t):0}
      :{...roll,steer:t=>t<away?waits(stand).steer(t):0}

    const barn=at.door?barnDoors(ctx,marks[at.door]):undefined
    if(barn) {
      root.add(barn.root)
    }
    const legacyCar=cars.find(({id})=>id==='legacy03')!
    const legacy=at.legacy?withPlate('legacy03','Mummi',()=>makeVehicle(legacyCar,makeTune(legacyCar))):undefined, shop=legacy&&bootWorkshop(legacy,plan.snow)
    const cast=troupe(ctx,scene,{marks,hire:['brodir'],machines:{
      car:{model:saga,line,dust:{count:70,size:1.1,from:.4,strength:plan.snow?.5:.36,hex:plan.snow?0xf1f6ff:0xd8c3a0}},
      ...legacy&&at.legacy?{legacy:{model:legacy,line:waits(marks[at.legacy]),dust:false as const}}:{},
    }})
    root.add(cast.root)
    if(barn)late(cast.root)
    if(!barn&&!plan.mummi)held.wrench(cast.company.figure('brodir'),cast.material)
    const walked=(t:number)=>{
      if(!barn||!at.door)return 0
      const from=cast.pose('brodir',0), now=cast.pose('brodir',t), yaw=Math.PI-marks[at.door].yaw
      return clamp(((now.x-from.x)*Math.cos(yaw)-(now.z-from.z)*Math.sin(yaw))/barn.run)
    }
    // Light over the tools, a breath of exhaust, the lamps in the wet sand and
    // snow that has had enough of the bonnet.
    const extras=new Glows(16,'Bíllinn vaknar · ljós'), p=new T.Vector3()
    const tint=(i:number)=>lampSets.find(([,jobs])=>(jobs as readonly string[]).includes(lampOrder[i]))![0]
    const bench=extras.add(0xffbe6a,1.15,0,0,-90,0,.5,.1), pool=extras.add(0xff9c3e,2.1,0,0,-90,0,.24,0)
    const mirror=Array.from({length:12},(_,i)=>extras.add(tint(i),.12,0,0,-90,0,.5,.6))
    root.add(extras.mesh)
    const breath=new Puffs(26,plan.snow?0xeaf0f8:0xb9b2b4,'Bíllinn vaknar · útblástur')
    root.add(breath.mesh)
    const slab=plan.snow?new T.Mesh(new T.BoxGeometry(1.38,.09,.98,8,1,8),new T.MeshLambertMaterial({color:0xf5f9ff})):undefined
    if(slab) {
      const a=slab.geometry.attributes.position
      for(let i=0;i<a.count;i++)if(a.getY(i)>0)a.setY(i,.045+.03*hash(i)-.035*smooth(Math.hypot(a.getX(i)/.69,a.getZ(i)/.49),.75,1.3))
      fastNormals(slab.geometry)
      saga.lamps.frame.add(slab)
    }
    const own=plan.dress?.(ctx)
    if(own)root.add(own.root)
    const shut=(id:GarageInsert)=>clicks[plan.inserts.indexOf(id)]
    const flankAt=shut('flank'), slideAt=shut('bonnet')

    return {
      root,driver:saga,ground,
      pose:(id,t)=>cast.pose(id,t),look:(id,t,out)=>cast.look(id,t,out),rides:id=>cast.rides(id),
      speed:t=>line.speed(t),
      frame(t,dt,_shot,taps) {
        const rows=6*plan.stage, before=rows-6
        // One row after another, one lamp after the next; then a flare on every click.
        let count=t<lampsAt?before:Math.min(rows,before+1+Math.floor((t-lampsAt)/.075))
        if(flankAt&&t>=flankAt&&t<flankAt+.45)count=Math.min(rows,1+Math.floor((t-flankAt)/.34*rows))
        const click=[...clicks].reverse().find(c=>t>=c)
        dress.frame(t*1.9,t<away&&click!==undefined?1+.7*Math.exp(-7*(t-click)):1,count)
        cast.frame(t,dt,taps,{hide:t>=clicks[0]&&t<away?['brodir']:barn&&t>=away?['brodir']:[]})
        barn?.frame(walked(t),t<clicks[0]?.82-.5*smooth(t,lampsAt,1.1):0)
        if(slab) {
          const u=slideAt?clamp((t-slideAt-.06)/.42):0, d=1.25*u*u
          slab.visible=u<1&&t<away
          slab.position.set(.05*u,.985-.2*d-.55*Math.max(0,d-.55),-1.38-d)
          slab.rotation.set(-.12-.9*Math.max(0,d-.5),0,.05*u)
        }
        if(shop&&legacy) {
          const k=smooth(t,.06,.62)
          shop.open(k)
          p.copy(shop.glow).applyMatrix4(legacy.root.matrixWorld)
          legacy.root.updateMatrixWorld()
          extras.move(bench,p);extras.move(pool,p)
          extras.dim(bench,.5*k);extras.dim(pool,.24*k)
        }
        const show=plan.wet&&flankAt!==undefined&&t>=flankAt&&t<away
        saga.root.updateMatrixWorld()
        mirror.forEach((id,i)=>{
          // The same lamp as far under the sand as it is above it.
          p.set(-1,-.33,.025+(i-5.5)*.143).applyMatrix4(saga.root.matrixWorld)
          if(show)extras.move(id,p)
          extras.dim(id,show&&i<count?.5:0)
        })
        let n=0
        for(let i=0;i<breath.capacity;i++) {
          const born=away+.12+i*.028, age=t-born
          if(age<0||age>.9)continue
          const here=line.at(born), s=Math.sin(here.yaw), c=Math.cos(here.yaw), back=2.25+age*1.5, side=.5+.16*(hash(i)-.5)
          const x=here.x-s*back+c*side, z=here.z+c*back+s*side
          breath.set(n++,x,ground(x,z)+.26+age*(.3+.3*hash(i+.4)),z,.1+age*(.42+.3*hash(i+.7)),.3*(1-age/.9))
        }
        breath.commit(n)
        own?.frame?.(t)
      },
      dispose() {own?.dispose?.();neon.show()},
    }
  }
  const bed:SceneBed={name:'spring',steps:[{t:0,level:.12,wall:420,lag:.01},{t:lampsAt,level:.5,wall:6000,lag:.35},{t:launch,level:.75,wall:14000,lag:.3},{t:3.8,level:0,wall:14000,lag:.2}]}
  return {scene,set,bed,room:at.door?'barn':'valley',...(plan.chapter?{chapter:plan.chapter}:{})}
}

/** Stage 1, the barn at Brekka with the sun going down behind it. */
export const bilinnVaknar=garageBeat({
  id:'s03-garage',stage:1,
  title:{is:'Bíllinn vaknar',en:'The Car Wakes Up'},
  stamp:'sun',site:'brekka',chapter:'mow',
  world:{light:'sunset',winter:false},
  lit:['brekka','astun'],
  marks:marksA2,
  at:{door:'brekka.garage.door',inside:'brekka.garage.car',car:'brekka.garage.out',away:'brekka.garage.away',mummi:'brekka.garage.leaf',rolled:'brekka.garage.rolled'},
  line:{cue:'s03-garage-1',is:'Sjáðu, Aron, bíllinn er að vakna!',en:'Look, Aron! The car is waking up!',hold:2},
  inserts:['sill','stripe','wheel'],
})
