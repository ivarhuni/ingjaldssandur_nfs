import * as T from 'three'
import { castMaterial, type P } from '../cast-kit'
import { Company, leanOut, partOf, seatInCab, type Act as CastAct, type CastId, type Hire, type Mark, type Seat } from '../cutscene-cast'
import { lineSeconds, sceneActs, sceneLines, type Act, type ActorId, type Cutscene, type MarkId, type Vec3 } from '../cutscene'
import { heroPose, makeHeroes, tappedActs, type HeroId, type HeroPose, type HeroStage } from '../cutscene-actors'
import { place, type Pose } from '../cutscene-camera'
import { railDistance, railSpeed, settle, type MarkPoint, type Rail, type SceneTaps } from '../cutscene-set'
import type { FieldContext } from '../field'
import { FarmKit } from '../farm-kit'
import { parcel } from '../christmas-world-sites'
import { boardArt, chalkboard, familySketch } from '../kappalisti-board'
import type { Ladder } from '../kappalisti'
import { storyVoiceClips } from '../story-voices'
import type { VehicleModel } from '../types'
import type { Cabin } from './cabin'
import { Puffs } from './night-lights'

const smooth=T.MathUtils.smoothstep
export const hash=(n:number)=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s)}
/** Marks turn clockwise from north, people anticlockwise from south. */
/** One line, then a rolling start straight ahead from where it waits. */
export function rollOut(line:Way,rail:Rail):Way {
  const from=line.at(rail.launch), s=Math.sin(from.yaw), c=Math.cos(from.yaw)
  return {
    at(t) {const d=railDistance(rail,t);return t<rail.launch?line.at(t):{x:from.x+d*s,z:from.z-d*c,yaw:from.yaw}},
    speed:t=>t<rail.launch?line.speed(t):railSpeed(rail,t),
    steer:t=>t<rail.launch?line.steer(t):0,
  }
}
export const facing=({x,z,yaw}:MarkPoint):Mark=>({x,z,yaw:Math.PI-yaw})

// ---------- vehicles on a line ----------
export interface Way {at(t:number):MarkPoint, speed(t:number):number, steer(t:number):number}
export type Stop=readonly [t:number,x:number,z:number]
/**
 * A drive through points at given seconds. The nose follows the line, and the
 * speed is its slope, so wheels, dust and engine agree with the picture.
 * Points at the same place are a wait: the nose keeps the way it came.
 */
export function way(stops:readonly Stop[],first?:number):Way {
  const n=stops.length
  const tangent=(i:number,c:1|2)=>{
    if(!i||i===n-1) {
      const [a,b]=i?[stops[n-2],stops[n-1]]:[stops[0],stops[1]]
      return (b[c]-a[c])/(b[0]-a[0])
    }
    const [p,q,r]=[stops[i-1],stops[i],stops[i+1]], left=(q[c]-p[c])/(q[0]-p[0]), right=(r[c]-q[c])/(r[0]-q[0])
    return left*right<=0?0:2*left*right/(left+right)
  }
  const slopes=stops.map((_,i)=>[tangent(i,1),tangent(i,2)] as const)
  const still=(i:number)=>Math.hypot(stops[i+1][1]-stops[i][1],stops[i+1][2]-stops[i][2])<.01
  // It leaves and enters a wait at rest.
  for(let i=0;i+1<n;i++)if(still(i))slopes[i]=slopes[i+1]=[0,0] as const
  const spot=(t:number)=>{
    const time=T.MathUtils.clamp(t,stops[0][0],stops[n-1][0])
    const i=Math.min(n-2,Math.max(0,stops.findIndex((s,k)=>k<n-1&&time<=stops[k+1][0])))
    const a=stops[i], b=stops[i+1], d=b[0]-a[0], u=(time-a[0])/d, v=u*u, w=v*u
    const mix=(c:1|2)=>(2*w-3*v+1)*a[c]+(w-2*v+u)*d*slopes[i][c-1]+(3*v-2*w)*b[c]+(w-v)*d*slopes[i+1][c-1]
    const run=(c:1|2)=>((6*v-6*u)*a[c]+(3*v-4*u+1)*d*slopes[i][c-1]+(6*u-6*v)*b[c]+(3*v-2*u)*d*slopes[i+1][c-1])/d
    const past=t>stops[n-1][0]?t-stops[n-1][0]:0
    return {x:mix(1)+past*slopes[n-1][0],z:mix(2)+past*slopes[n-1][1],vx:run(1),vz:run(2)}
  }
  // Headings are read from a table, so that a wait has the last one before it.
  const step=1/60, from=stops[0][0], count=Math.ceil((stops[n-1][0]-from)/step)+2, turns:number[]=[]
  let last=first
  for(let i=0;i<count;i++) {
    const {vx,vz}=spot(from+i*step)
    if(Math.hypot(vx,vz)>.12) {
      const yaw=Math.atan2(vx,-vz)
      last=last===undefined?yaw:last+Math.atan2(Math.sin(yaw-last),Math.cos(yaw-last))
      if(i&&turns[i-1]===undefined)turns.fill(last,0,i)
    }
    turns[i]=last as number
  }
  const yaw=(t:number)=>{
    const f=T.MathUtils.clamp((t-from)/step,0,count-1), i=Math.min(count-2,Math.floor(f))
    return T.MathUtils.lerp(turns[i],turns[i+1],f-i)
  }
  const speed=(t:number)=>{const {vx,vz}=spot(t);return Math.hypot(vx,vz)}
  return {at(t) {const {x,z}=spot(t);return {x,z,yaw:yaw(t)}},speed,
    steer:t=>T.MathUtils.clamp((yaw(t+.12)-yaw(t-.12))/.24/Math.max(1.5,speed(t))*2.6,-.7,.7)}
}

/** The road under a vehicle at rest, as settle() reads it. */
export function wheelsAt(model:VehicleModel,{x,z,yaw}:MarkPoint,ground:(x:number,z:number)=>number) {
  const dx=Math.sin(yaw), dz=-Math.cos(yaw), front=-model.axles.front, rear=model.axles.rear
  return (ground(x-rear*dx,z-rear*dz)*front+ground(x+front*dx,z+front*dz)*rear)/(front+rear)
}
/** One of the two in his seat of a cabin that stands where the car is. */
export function seatAt(who:HeroId,cabin:Pick<Cabin,'seats'>,model:VehicleModel,at:MarkPoint,ground:(x:number,z:number)=>number):HeroPlace {
  const seat=cabin.seats[who], turn=Math.PI-at.yaw
  return {x:at.x+seat.x*Math.cos(turn)+seat.z*Math.sin(turn),z:at.z-seat.x*Math.sin(turn)+seat.z*Math.cos(turn),
    y:wheelsAt(model,at,ground),yaw:at.yaw,eyes:seat.y,bust:true,stage:{seat:'car',drives:who==='joi'}}
}

/** Dust off the rear wheels, replayed from where each puff was born. */
export function wheelDust(root:T.Group,model:VehicleModel,line:Way,ground:(x:number,z:number)=>number,{count=90,hex=0xd8c3a0,size=1,from=.8,strength=.34}={}) {
  const dust=new Puffs(count,hex,'Cutscene · dust')
  root.add(dust.mesh)
  return (t:number,on=true)=>{
    let n=0
    const life=1.7
    for(let i=0;on&&i<count;i++) {
      // A birth every life/count seconds, at the same moments on every seek.
      const born=(Math.floor(t*count/life)-i)*life/count, age=t-born, v=line.speed(born)
      if(v<from||age<0||age>life)continue
      const k=Math.round(born*count/life), here=line.at(born), side=k%2?1:-1
      const at=place({...here,y:0},[side*(.72+age*(.35+.5*hash(k))),0,-model.axles.rear-age*(.3+.5*hash(k+.3))])
      dust.set(n++,at.x,ground(at.x,at.z)+.08+age*(.35+.4*hash(k+.6)),at.z,size*(.12+age*(.55+.3*hash(k+.8))),strength*Math.min(1,v/3.5)*(1-age/life)*smooth(age,0,.12))
    }
    dust.commit(n)
  }
}

// ---------- everybody in a scene ----------
export interface Machine {
  model:VehicleModel
  line:Way
  /** Somebody at its wheel. 'cab' for a tractor, 'window' for a car. */
  driver?:{id:CastId, seat:'cab'|'window'}
  dust?:Parameters<typeof wheelDust>[4]|false
}
export interface HeroPlace {x:number, z:number, yaw:number, /** Feet above the ground, for a cab or a porch. */ y?:number, stage?:HeroStage, /** Only the upper body, for a seat inside something. */ bust?:boolean, /** Metres his eyes are above y when he sits. */ eyes?:number}
export interface TroupeOptions {
  marks:Readonly<Record<string,MarkPoint>>
  machines?:Readonly<Record<string,Machine>>
  /** Floors above the ground, such as a porch. */
  floor?:(x:number,z:number)=>number
  /** Where the two of them are at t. Left out, they stand on the marks of their acts. */
  hero?:(who:HeroId,t:number)=>HeroPlace|undefined
  hire?:readonly (CastId|Hire)[]
  /** What an act may look at that is neither a person nor a mark. */
  points?:Readonly<Record<string,Vec3>>
  suit?:Parameters<typeof makeHeroes>[0]
  /** Who sits, on what, and where the hands are meanwhile. */
  sits?:Readonly<Partial<Record<CastId,{seat:Seat,hold?:readonly CastAct[]}>>>
  /** A last word on a hero's pose, such as knees that bend to reach the bottom of a board. */
  tweak?:(who:HeroId,pose:HeroPose,t:number)=>void
}

/**
 * The people of one scene, all told what to do by its data: neighbours walk
 * from mark to mark and talk while their line sounds, drivers sit in their own
 * machines and the two heroes act beside them. Pure in t, like a scene.
 */
export function troupe(ctx:FieldContext,scene:Cutscene,options:TroupeOptions) {
  const {marks,machines={},points={}}=options
  const floor=options.floor??ctx.ground
  const root=new T.Group()
  root.name='Cutscene · '+scene.id
  const acts=sceneActs(scene), lines=sceneLines(scene), material=castMaterial()
  const mark=(id:string)=>{
    const m=marks[id]
    if(!m)throw new Error('No mark '+id)
    return m
  }
  const drivers=new Map<string,string>()
  for(const [name,{driver}] of Object.entries(machines))if(driver)drivers.set(driver.id,name)
  const hire=options.hire??[...new Set(acts.map(a=>a.who))].filter(id=>!drivers.has(id)&&!['aron','joi','kolla','car','rival','grid'].includes(id)&&!(id in machines)) as CastId[]
  const company=new Company(hire,floor)
  root.add(company.root)
  const heroes=makeHeroes(options.suit??'rally')
  heroes.root.visible=true
  root.add(heroes.root)
  const own=(who:HeroId)=>acts.filter(a=>a.who===who)
  const heroAt=(who:HeroId,t:number):HeroPlace|undefined=>{
    if(options.hero)return options.hero(who,t)
    const list=own(who)
    if(!list.length)return
    const act=[...list].reverse().find(a=>a.t<=t+1e-6)??list[0]
    return mark(act.at)
  }

  // Heads and hands need to know where everybody else is.
  const q=new T.Vector3()
  const headOf=(who:HeroId,t:number,out:T.Vector3)=>{
    const at=heroAt(who,t)??{x:0,z:0,yaw:0}
    const base=at.y??floor(at.x,at.z)
    return out.set(at.x,base+(at.eyes??heroes[who].eyeHeight),at.z)
  }
  const tall=(id:string)=>hire.some(h=>(typeof h==='string'?h:h.id)===id)?company.figure(id as CastId).height*.91:1.5
  const parts=new Map<string,ReturnType<typeof partOf>>()
  const lookAt=(id:string,t:number,out:T.Vector3):T.Vector3=>{
    if(id in points)return out.set(...points[id])
    if(id==='aron'||id==='joi')return headOf(id,t,out)
    const machine=machines[id]??machines[drivers.get(id)??'']
    if(machine) {
      const at=machine.line.at(t)
      return place({...at,y:ctx.ground(at.x,at.z)},[0,drivers.has(id)?1.75:.9,drivers.has(id)?-.4:.6],out)
    }
    const walk=parts.get(id)?.blocking.at(t)
    if(walk)return out.set(walk.x,floor(walk.x,walk.z)+tall(id),walk.z)
    const m=marks[id]
    if(!m)throw new Error('Nobody and nowhere: '+id)
    return out.set(m.x,floor(m.x,m.z)+1.5,m.z)
  }
  const spoken=(id:string):CastAct[]=>lines.filter(l=>l.who===id&&l.via!=='over').map(l=>
    ({do:'talk',t:l.t-.05,dur:lineSeconds(l,cue=>storyVoiceClips[cue]?.duration)-.1}))
  for(const id of company.ids)
    parts.set(id,partOf(id,acts,company.figure(id),name=>facing(mark(name)),(target,t)=>{
      // They measure heights from under their own feet.
      const stand=mark(acts.find(a=>a.who===id&&a.t===t&&a.toward===target)!.at), {x,y,z}=lookAt(target,t,q)
      return [x,y-floor(stand.x,stand.z),z]
    }))

  const seated=Object.entries(machines).map(([name,machine])=>{
    const {model,driver}=machine
    ctx.prepareVehicle?.(model)
    root.add(model.root)
    const cab=driver?.seat==='cab'?seatInCab(model.root,driver.id,material):undefined
    const window=driver?.seat==='window'?leanOut(model.root,driver.id,material,{side:model.lamps.halfWidth*.98,sill:1.02,ahead:.16}):undefined
    // A driver's own frame is the machine's: x to its right, -z ahead, y from the seat.
    const aim=(target:string,t:number):P=>{
      const at=machine.line.at(t), to=lookAt(target,t,q), dx=to.x-at.x, dz=to.z-at.z, s=Math.sin(at.yaw), c=Math.cos(at.yaw)
      return [dx*c+dz*s,to.y-ctx.ground(at.x,at.z)-((cab??window)?.root.position.y??0),dz*c-dx*s]
    }
    const played=driver?partOf(driver.id,acts,(cab??window)!.figure,()=>({x:0,z:0,yaw:Math.PI}),aim):undefined
    const talk=driver?spoken(driver.id):[]
    const dust=machine.dust===false?undefined:wheelDust(root,model,machine.line,ctx.ground,machine.dust)
    return {name,machine,model,cab,window,acts:[...(played?.acts??[]),...talk],dust}
  })

  const pose=(id:MarkId|ActorId|string,t:number):Pose=>{
    const machine=machines[id]
    if(machine) {
      const at=machine.line.at(t)
      return {...at,y:ctx.ground(at.x,at.z)}
    }
    if(id==='aron'||id==='joi') {
      const at:HeroPlace=heroAt(id,t)??mark(own(id)[0].at)
      return {x:at.x,z:at.z,yaw:at.yaw,y:at.y??floor(at.x,at.z)}
    }
    const walk=parts.get(id)?.blocking.at(t)
    if(walk)return {x:walk.x,z:walk.z,yaw:Math.PI-walk.yaw,y:floor(walk.x,walk.z)}
    const m=mark(id)
    return {...m,y:floor(m.x,m.z)}
  }

  return {root,material,company,heroes,acts,parts,machines:seated,pose,look:lookAt,mark,
    rides:(id:string)=>id in machines,
    /** `only` leaves the rest of the cast out of the picture. */
    frame(t:number,dt:number,taps:SceneTaps,{hide=[] as readonly string[],only}:{hide?:readonly string[],only?:readonly string[]}={}) {
      const seen=(id:string)=>!hide.includes(id)&&(!only||only.includes(id))
      for(const id of company.ids) {
        const part=parts.get(id)
        if(!part||!seen(id)){company.exit(id);continue}
        const sits=options.sits?.[id]
        company.play(id,t,[...sits?.hold??[],...part.acts,...spoken(id)],{blocking:part.blocking,seat:sits?.seat})
      }
      for(const {name,machine:{line},model,cab,window,acts:driving,dust} of seated) {
        const at=line.at(t), speed=line.speed(t), steer=line.steer(t)
        model.root.visible=seen(name)
        settle(model,ctx.ground,at.x,at.z,at.yaw)
        model.update(dt,speed,-steer,speed<.2,false,true)
        cab?.play(t,driving,steer*1.4)
        window?.play(t,driving)
        dust?.(t,seen(name))
      }
      const played=tappedActs(acts,taps.history??{})
      let visible=false
      for(const who of ['aron','joi'] as const) {
        const hero=heroes[who], at=seen(who)?heroAt(who,t):undefined
        hero.rig.visible=!!at
        if(!at)continue
        visible=true
        const base=at.y??floor(at.x,at.z), yaw=Math.PI-at.yaw
        hero.rig.position.set(at.x,at.eyes===undefined?base:base+at.eyes-hero.eyeHeight,at.z)
        hero.rig.rotation.y=yaw
        hero.bust(!!at.bust)
        const eye=headOf(who,t,new T.Vector3())
        const pose=heroPose(who,played,t,(act:Act)=>{
          if(!act.toward)return
          const to=lookAt(act.toward,t,q).sub(eye).applyAxisAngle(T.Object3D.DEFAULT_UP,-yaw)
          return {yaw:Math.atan2(to.x,to.z),pitch:-Math.atan2(to.y,Math.hypot(to.x,to.z))}
        },taps[who],at.stage)
        options.tweak?.(who,pose,t)
        hero.apply(pose)
      }
      heroes.root.visible=visible
    }}
}
export type Troupe=ReturnType<typeof troupe>

// ---------- the hall by day ----------
/** The board on the porch, drawn for a scene. `family` false leaves the last line empty, for whoever draws it. */
export function sceneBoard(marks:Ladder={},family=true) {
  const board=chalkboard(marks)
  if(!family&&typeof Image!=='undefined') {
    const slate=board.root.children[0] as T.Mesh, was=slate.material as T.Material
    const own=new T.MeshBasicMaterial({color:0x183631})
    slate.material=own
    was.dispose()
    new T.TextureLoader().load('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(boardArt(marks).replace(familySketch,'')),texture=>{
      texture.colorSpace=T.SRGBColorSpace
      own.map=texture
      own.color.set(0xffffff)
      own.needsUpdate=true
    })
  }
  return board
}

export interface HallDay {
  root:T.Group
  /** The Racers' List beside the door. Local +z comes out of the wall. */
  board:ReturnType<typeof chalkboard>
  /** A point on the slate, in the 700 by 840 of its drawing, lift metres off it. */
  slate(u:number,v:number,lift?:number):T.Vector3
  /** Metres on the slate for one unit of its drawing. */
  readonly unit:number
  /** The hall's own frame: x along the gable to the right of somebody who faces it, y above the floor, z out of the front wall. */
  at(x:number,y:number,z:number):T.Vector3
  /** Height to stand at: the porch near the wall, the ground everywhere else. */
  floor(x:number,z:number):number
}
/**
 * Ground worn bare by wheels: gravel that follows the terrain and thins out
 * into the grass. `bare` says how worn a place is, 0 to 1.
 */
export function wornGround(ctx:Pick<FieldContext,'ground'>,[x0,z0,x1,z1]:readonly [number,number,number,number],bare:(x:number,z:number)=>number,
  {hex=0x8d8272,dark=0x5e5548,cell=.7}:{hex?:number,dark?:number,cell?:number}={}) {
  const nx=Math.ceil((x1-x0)/cell), nz=Math.ceil((z1-z0)/cell), v:number[]=[], colour:number[]=[], normal:number[]=[], index:number[]=[]
  const a=new T.Color(hex), b=new T.Color(dark), c=new T.Color(), up=new T.Vector3()
  const cloud=(x:number,z:number)=>.5+.25*Math.sin(x*1.7+2*Math.sin(z*.9))+.25*Math.sin(z*2.3+1.6*Math.sin(x*1.1))
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++) {
    const x=x0+(x1-x0)*i/nx, z=z0+(z1-z0)*j/nz, noise=cloud(x,z)*.7+hash(i*3.1+j*7.7)*.3
    v.push(x,ctx.ground(x,z)+.028,z)
    c.lerpColors(b,a,.25+.75*noise)
    colour.push(c.r,c.g,c.b,smooth(bare(x,z)+.34*(noise-.5),.1,.72))
    up.set(ctx.ground(x-.5,z)-ctx.ground(x+.5,z),1,ctx.ground(x,z-.5)-ctx.ground(x,z+.5)).normalize()
    normal.push(up.x,up.y,up.z)
    if(i&&j) {const k=j*(nx+1)+i;index.push(k-nx-2,k-1,k,k,k-nx-1,k-nx-2)}
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colour,4))
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  g.setIndex(index)
  const mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
  mesh.name='Hlað · möl'
  mesh.receiveShadow=true
  mesh.renderOrder=-2
  return mesh
}

export const boardAt={x:2.05,y:1.18,scale:.81} as const

/**
 * Samkomuhúsið on a bright day: the porch, the Racers' List in its place by
 * the door and the yard in front. The building and the unlit letters on its
 * ridge belong to the world. Add root to your set. Pass the ladder to show
 * ticks and stars, and family:false for the morning before Aron drew them.
 */
export function hallDay(ctx:FieldContext,{marks={},family=true}:{marks?:Ladder,family?:boolean}={}):HallDay {
  const root=new T.Group()
  root.name='Samkomuhúsið · hlað'
  const kit=new FarmKit(ctx.ground,ctx.light), {p,w,d}=parcel(kit,ctx,'vonarland')
  const front=p.at(0,0,d/2), wood=0x9c7a55, dark=0x6d5239, deep=1.75
  // A deck of planks the whole width of the gable, on short posts where the
  // yard falls away, with one broad step down.
  const top=.02
  for(let i=0;i<9;i++)front.box(i%3===1?0x8c6b48:i%2?wood:0xa88760,0,top-.03,.12+i*.195,w+.5,.06,.182)
  front.box(dark,0,top-.16,deep+.06,w+.52,.2,.05)
  for(const x of [-w/2-.1,-w/4,0,w/4,w/2+.1])front.box(dark,x,top-.45,deep-.06,.12,.8,.12)
  for(const s of [-1,1])front.box(dark,s*(w/2+.23),top-.3,deep/2,.05,.5,deep)
  // Two milk churns and a bench: somebody has been waiting for the list.
  const churn=(x:number,z:number,k:number)=>{
    front.shape('drum',0xb4bdc4,x,.28*k,z,.34*k,.5*k,.34*k)
    front.shape('drum',0x99a4ad,x,.57*k,z,.24*k,.14*k,.24*k)
    front.shape('drum',0xc8d0d5,x,.67*k,z,.29*k,.07*k,.29*k)
  }
  churn(-2.72,.42,1);churn(-2.35,.36,.88)
  // A lamp on an iron arm over the board, unlit by day.
  front.beam(0x27343d,[boardAt.x,2.42,.02],[boardAt.x,2.5,.4],.035)
  front.shape('drum',0x27343d,boardAt.x,2.45,.42,.3,.1,.3)
  root.add(kit.finish())
  // The lane ends in a forecourt that a grid of cars has worn into the grass.
  root.add(wornGround(ctx,[-703,-774,-682,-744],(x,z)=>{
    const yard=1-Math.hypot((x+693.5)/9.6,(z+758.5)/13.5), lane=1-Math.abs(z+769)/3.4
    return Math.max(yard*2.2,x>-694?lane*1.6:lane*1.6-(-694-x)*.25)
  }))
  const board=sceneBoard(marks,family)
  const at=(x:number,y:number,z:number)=>front.point(x,y,z)
  board.root.position.copy(at(boardAt.x,boardAt.y,.115))
  board.root.rotation.y=p.yaw
  board.root.scale.setScalar(boardAt.scale)
  root.add(board.root)
  const unit=1.6*boardAt.scale/700, high=1.92*boardAt.scale/840
  const c=Math.cos(p.yaw), s=Math.sin(p.yaw)
  return {root,board,unit,at,
    slate:(u,v,lift=.03)=>at(boardAt.x+(u-350)*unit,boardAt.y+(420-v)*high,.115+lift),
    floor(x,z) {
      const dx=x-front.origin.x, dz=z-front.origin.z, lx=c*dx-s*dz, lz=s*dx+c*dz
      return Math.abs(lx)<w/2+.3&&lz>-.4&&lz<deep+.09?Math.max(front.origin.y+top,ctx.ground(x,z)):ctx.ground(x,z)
    }}
}
