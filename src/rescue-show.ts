import * as T from 'three'
import type { FieldContext } from './field'
import type { Drive, VehicleModel } from './types'
import { heard, type RescueCall, type RescueWay, type RescueWhy } from './rescue-call'
import { RescueCraft } from './rescue-craft'
import { crewNames, RescueCrew } from './rescue-crew'
import { RescueTalk } from './rescue-lines'
import { RescueSpray } from './rescue-spray'
import { aimSearch, lampPower, lampsOff, lampStop } from './vehicle-light'
import { returnLens } from './rescue-race'
import { grasp } from './rescue-grasp'
import { rotorWash } from './rescue-wash'
import { GearPaint, makeWays, onCar, type Beat, type Load, type Phase, type Way } from './rescue-ways'
import { landAt } from './terrain-height'
import { tr } from './i18n'

// The rescue, start to finish. The mode underneath has already put the car
// where it belongs and goes on being drawn; this moves the picture of the car
// and the lens, and nothing else. In: the call. Out: the car on her wheels
// exactly where the mode has her, seen by the mode's own lens.
//
//   plunge  she flies into the river; the rotor is heard before it is seen
//   arrive  TF-LÓA comes over the hill and flares
//   catch   one of the ways (src/rescue-ways.ts)
//   carry   up with water pouring out of her, over the valley
//   drop    let go a metre above the road
//   bye     the players drive; she winks and is gone

const {smoothstep,smootherstep,clamp,lerp}=T.MathUtils
const ease=(x:number,a:number,b:number)=>b>a?smootherstep(x,a,b):x<a?0:1
const turnTo=(from:number,to:number)=>Math.atan2(Math.sin(to-from),Math.cos(to-from))
const up=new T.Vector3(0,1,0)

/** Seconds of each part, the same every time. The road is theirs again after drop. */
export const plan={plunge:.7,arrive:.8,catch:1,carry:2.4,drop:.6,bye:3.6} as const
/** Where each part ends. */
const marks=[plan.plunge,plan.arrive,plan.catch,plan.carry,plan.drop,plan.bye].map((sum=>(s:number)=>sum+=s)(0)) as [number,number,number,number,number,number]
export const untilTheRoad=marks[4]
/** Seconds a line stays on its card. */
const reading=3

type Draw=FieldContext['draw']
interface Shot {at:number, az:number, el:number, dist:number, look:number, fov:number}
interface Land {ground(x:number,z:number):number, surface(x:number,z:number):number}

/** The valley as a rescue sees it: what one lands on, and the water over it. */
export function rescueLand(track:FieldContext['track'],ground:(x:number,z:number)=>number):Land {
  const land=landAt(track)
  return {ground,surface(x,z) {
    const y=ground(x,z), river=land.river(x,z)
    return Math.max(y,river.distance<=river.width+.5?river.y:-9,y<=.05?0:-9)
  }}
}

/** Where a car that runs in at x, z with vx, vz ends up: the wettest place it can reach. */
export function plungeTo(land:Land,x:number,z:number,vx:number,vz:number,out:T.Vector3) {
  const speed=Math.hypot(vx,vz), reach=clamp(speed*.62,3.2,10)
  let best=-Infinity
  const depth=(px:number,pz:number)=>land.surface(px,pz)-land.ground(px,pz)
  const look=(dx:number,dz:number,cost:number)=>{
    for(let i=1;i<=9;i++) {
      const far=1.2+(reach+1.5)*i/9, px=x+dx*far, pz=z+dz*far, deep=depth(px,pz)
      if(deep<.04)continue
      // Deep, not at the very bank, and about as far as she would fly.
      const score=Math.min(1.3,deep)*3-Math.abs(far-reach*.8)*.12-cost
      if(score>best) {best=score;out.set(px,land.surface(px,pz),pz)}
    }
  }
  if(speed>.5)look(vx/speed,vz/speed,0)
  if(best===-Infinity)for(let i=0;i<16;i++) {
    const a=i*Math.PI/8, dx=Math.sin(a), dz=Math.cos(a)
    look(dx,dz,speed>.5?1-(dx*vx+dz*vz)/speed:0)
  }
  return best>-Infinity
}

const bezier=(p:readonly T.Vector3[],u:number,out:T.Vector3)=>{
  const v=1-u
  return out.set(0,0,0).addScaledVector(p[0],v*v*v).addScaledVector(p[1],3*v*v*u).addScaledVector(p[2],3*v*u*u).addScaledVector(p[3],u*u*u)
}
/** Raises the two middle points until the whole way clears the ground by so much. */
export function clearWay(p:readonly T.Vector3[],ground:(x:number,z:number)=>number,by:number) {
  const at=new T.Vector3()
  for(let pass=0;pass<3;pass++) {
    let more=0
    for(let i=1;i<16;i++) {
      const u=i/16
      bezier(p,u,at)
      const short=ground(at.x,at.z)+by*Math.min(1,6*u*(1-u)+.2)-at.y
      if(short>0)more=Math.max(more,short/(3*u*(1-u)))
    }
    if(more<.05)break
    p[1].y+=more
    p[2].y+=more
  }
}

const idle=Object.freeze({steer:0,throttle:0,brake:0,handbrake:false,boost:false,reset:false,item:false}) as unknown as Drive
/** What suits a place best comes first. Whatever has been seen least goes before that. */
const suits:Readonly<Record<Exclude<RescueWhy,'water'>,readonly RescueWay[]>>={
  river:['magnet','net','hook','cup'],
  lake:['net','magnet','hook','cup'],
  sea:['net','hook','magnet','cup'],
  capsized:['cup','magnet','hook'],
  stuck:['cup','magnet','hook'],
  cliff:['magnet','hook','cup'],
  edge:['cup','magnet','hook'],
  call:['hook','magnet','cup'],
}
const seen=new Map<RescueWay,number>()

interface Noise {gain:number, pitch?:number, /** Seconds it fades over, for one that would go on. */hold?:number}
/** What is heard while she is caught: where in the catch, the cue of src/scene-cues.ts, how. */
const noises:Readonly<Record<RescueWay,readonly (readonly [number,import('./scene-cues').SceneCueName,Noise])[]>>={
  hook:[[.50,'thunk',{gain:.6,pitch:1.5}],[.54,'thunk',{gain:.6,pitch:1.7}],[.58,'thunk',{gain:.6,pitch:1.6}],[.62,'thunk',{gain:.7,pitch:1.9}]],
  magnet:[[.40,'switch',{gain:1.2}],[.43,'buzz',{gain:1.6,hold:1.2}],[.72,'clatter',{gain:1.2}],[.80,'thunk',{gain:1.1,pitch:.8}],[.90,'clatter',{gain:.9,pitch:1.3}]],
  net:[[.10,'rope',{gain:1.2}],[.36,'rope',{gain:1.4}],[.60,'creak',{gain:1}]],
  cup:[[.36,'launch',{gain:.7,pitch:1.5}],[.44,'pop',{gain:1.6,pitch:.6}],[.60,'creak',{gain:1.1,pitch:.8}],[.74,'pop',{gain:1.8,pitch:.5}]],
}

export class Rescuer {
  readonly root=new T.Group()
  readonly craft:RescueCraft
  readonly crew:RescueCrew
  private readonly spray:RescueSpray
  private readonly ways:Partial<Record<RescueWay,Way>>
  private readonly paint=new GearPaint()
  private readonly land:Land
  private readonly talk=new RescueTalk()
  private readonly card:HTMLElement
  private readonly pools=new WeakMap<T.Object3D,T.Object3D|null>()

  // What is going on.
  private call?:RescueCall
  private why:RescueWhy='call'
  private way!:Way
  private t=0
  private wet=false
  private far=false
  private grip=0
  private shots:Shot[]=[]
  private count=0
  private readonly before={eye:new T.Vector3(),target:new T.Vector3(),fov:58,ready:false}
  private readonly from={at:new T.Vector3(),q:new T.Quaternion(),v:new T.Vector3()}
  private readonly rest=new T.Vector3()
  private readonly to={at:new T.Vector3(),q:new T.Quaternion(),yaw:0}
  private readonly load:Load&{at:T.Vector3,q:T.Quaternion}={at:new T.Vector3(),q:new T.Quaternion(),size:new T.Vector3(2,1.5,4.6),middle:new T.Vector3(),roof:new T.Vector3(0,1.55,.3),screen:new T.Vector3(0,1.1,-.9),face:new T.Vector3(0,.7,-.7)}
  private readonly held={at:new T.Vector3(),q:new T.Quaternion(),rope:0}
  private readonly start=new T.Vector3()
  private readonly hover=new T.Vector3()
  private readonly over=new T.Vector3()
  private readonly out=[0,1,2,3].map(()=>new T.Vector3())
  private readonly back=[0,1,2,3].map(()=>new T.Vector3())
  private readonly leave=[0,1,2,3].map(()=>new T.Vector3())
  private readonly place=new T.Vector3()
  private readonly velocity=new T.Vector3()
  private readonly push=new T.Vector3()
  private readonly last=new T.Vector3()
  private heading=0
  private readonly swing=new T.Vector2()
  private readonly swung=new T.Vector2()
  private readonly hook=new T.Vector3()
  private readonly left=new T.Vector3()
  private readonly focus=new T.Vector3()
  private readonly eye=new T.Vector3()
  private readonly aim=new T.Vector3()
  private raise=0
  private readonly beat:Beat
  private readonly done=new Set<string>()
  private rotor?:import('./rescue-sound').RescueRotor
  private readonly heardAt={distance:0,closing:0,pan:0,load:1,level:0}
  private pour?:import('./scene-sound').HeldCue
  private card0=0
  private item=false

  constructor(private readonly ctx:FieldContext,private readonly show:Draw) {
    const {light,winter,track,hud}=ctx
    heard()
    this.root.name='Rescue | TF-LÓA and her crew'
    this.land=rescueLand(track,ctx.ground)
    const sun=new T.Vector3(.35,.62,-.7)
    this.craft=new RescueCraft({night:light==='aurora',sun,sunny:light==='day'?1:light==='sunset'?.8:.25})
    this.crew=new RescueCrew(this.craft.cabin,this.root)
    // Only the car hangs under her: Garpur is a voice on the radio.
    this.crew.garpur.rig.visible=false
    this.spray=new RescueSpray(light,winter,this.land.surface)
    this.ways=makeWays(this.paint)
    this.root.add(this.craft.root,this.spray.root)
    for(const way of Object.values(this.ways))this.root.add(way.root)
    ctx.root.add(this.root)
    ctx.prepareCraft?.(this.craft.root)
    this.card=document.createElement('div')
    this.card.className='rescue-card'
    this.card.hidden=true
    hud.append(this.card)
    this.beat={phase:'arrive',u:0,t:0,dt:0,held:-1,craft:this.craft,load:this.load,hook:this.hook,floor:0,wet:false,clock:0}
    this.root.visible=false
  }

  /** The helicopter is somewhere in the picture. */
  get busy() {return !!this.call}
  /** The players are waiting for the road. */
  get holds() {return !!this.call&&this.t<marks[4]}
  /** For the picture tool. */
  get state() {return {t:this.t,marks,way:this.call&&this.way.id,why:this.why,phase:this.beat.phase}}

  /** What the hands on the wheel do while she hangs in the air: nothing, but a press goes straight back to the road. */
  hands<D extends Drive>(controls:D):D {
    const press=controls as unknown as {item?:boolean,reset?:boolean}, pressed=!!(press.item||press.reset)
    // The press that sent her away is used up: held on, or it would call her straight back.
    if(this.spent&&!pressed)this.spent=false
    if(!this.holds)return this.spent?{...controls,item:false,reset:false}:controls
    // Not nothing at all: she swings the way they steer, the wheels turn, and nitro is nitro in the air too.
    const {wish}=this
    wish.steer=clamp(controls.steer,-1,1);wish.throttle=controls.throttle;wish.boost=controls.boost
    if(this.t>.8&&!this.spent&&(press.reset||press.item&&!this.item)) {this.skip();this.spent=true}
    this.item=!!press.item
    return idle as D
  }
  /** Straight to the road: she stands there and the helicopter is already leaving. */
  skip() {
    if(!this.holds)return
    this.t=marks[4]
    // Nothing of her stays before the lens: no words, and she is small and far on her way.
    this.hush()
    const {leave,over,left}=this
    v.copy(leave[3]).sub(over).setY(0).normalize()
    left.copy(over).addScaledVector(v,46).setY(over.y+14)
    leave[1].copy(over).addScaledVector(v,74).setY(over.y+16)
    this.place.copy(left)
    this.last.copy(left)
    this.velocity.set(0,0,0)
    this.before.ready=false
  }
  private hush() {
    this.card0=0
    this.card.hidden=true
    for(const id of ['blaer','garpur','talia'] as const)this.crew[id].voice=0
  }

  /** False when there is nothing to lift. */
  rescue(call:RescueCall) {
    if(this.holds)return false
    this.call=call
    this.t=0
    this.done.clear()
    this.pending=true
    return true
  }
  private pending=false
  /** What the hands ask for while she hangs. */
  private readonly wish={steer:0,throttle:0,boost:false}
  private rush=1
  private wheels=0
  private spent=false

  private begin(driver:VehicleModel) {
    const call=this.call!, {land,from,rest,to,load}=this
    this.pending=false
    this.wish.steer=this.wish.throttle=0;this.wish.boost=false
    this.rush=1;this.wheels=0
    Object.assign(load,grasp(driver.root))
    to.at.copy(driver.root.position)
    to.q.copy(driver.root.quaternion)
    const {x,z,yaw}=call.from, vx=call.from.vx??0, vz=call.from.vz??0
    const ground=land.ground(x,z)
    // Out at sea she starts on the water, not on its bed.
    from.at.set(x,call.from.y??Math.max(ground+.02,land.surface(x,z)-.6),z)
    from.q.setFromEuler(euler.set(call.from.pitch??0,-yaw,call.from.roll??0,'YXZ'))
    from.v.set(vx,0,vz)
    const watery=call.why==='water'||call.why==='river'||call.why==='lake'||call.why==='sea'
    this.wet=watery&&plungeTo(land,x,z,vx,vz,rest)||!watery&&land.surface(x,z)-ground>.25&&!!rest.set(x,land.surface(x,z),z)
    if(!this.wet)rest.copy(from.at).setY(land.surface(from.at.x,from.at.z)+.02)
    this.why=call.why!=='water'?call.why:rest.y<.3?'sea':landAt(this.ctx.track).river(rest.x,rest.z).distance<60?'river':'lake'
    this.count++
    for(const w of Object.values(this.ways))w.root.visible=false
    const way=this.way=this.ways[call.way??this.choose()]!
    seen.set(way.id,(seen.get(way.id)??0)+1)
    way.fit(load)
    this.beat.wet=this.wet
    way.root.visible=true
    this.grip=marks[1]+plan.catch*way.grip
    this.route()
    this.film()
    this.swing.set(0,0);this.swung.set(0,0)
    this.place.copy(this.start)
    this.last.copy(this.start)
    this.velocity.set(0,0,0);this.push.set(0,0,0)
    this.raise=0
    this.heading=Math.atan2(this.hover.x-this.start.x,this.start.z-this.hover.z)
    this.root.visible=true
    this.spray.reset()
    const {craft,crew}=this
    craft.state.rotor=1;craft.state.gear=0;craft.state.door=1;craft.state.lamp=0;craft.state.pull=1
    crew.settle('blaer');crew.settle('talia')
    this.ctx.hud.toggleAttribute('data-rescue',true)
    if(!this.before.ready) {this.before.eye.copy(from.at).add(v.set(-Math.sin(yaw)*8,3.4,Math.cos(yaw)*8));this.before.target.copy(from.at);this.before.fov=58}
  }

  private choose():RescueWay {
    const order=suits[this.why as keyof typeof suits].filter(w=>this.ways[w]!.fits(this.wet))
    const least=Math.min(...order.map(w=>seen.get(w)??0))
    return order.find(w=>(seen.get(w)??0)===least)??'hook'
  }

  /** Where she comes from, hangs, flies and leaves. */
  private route() {
    const {land,rest,to,way,start,hover,over,before}=this, hook=.6
    // From behind the hill that the lens already looks at, or the best one there is.
    v.copy(before.target).sub(before.eye).setY(0).normalize()
    let best=-Infinity, bx=0, bz=-1
    for(let i=0;i<20;i++) {
      const a=i*Math.PI/10, dx=Math.sin(a), dz=Math.cos(a)
      let rise=-Infinity
      for(const far of [70,110,150])rise=Math.max(rise,land.surface(rest.x+dx*far,rest.z+dz*far)-rest.y)
      const score=Math.min(rise,46)-.3*Math.max(0,rise-60)+(before.ready?26*(dx*v.x+dz*v.z):0)
      if(score>best) {best=score;bx=dx;bz=dz}
    }
    start.set(rest.x+bx*70,0,rest.z+bz*70)
    hover.set(rest.x,rest.y+way.hang-hook+.25,rest.z)
    start.y=Math.max(land.surface(start.x,start.z)+13,hover.y+10)
    this.aimFor()
    const gap=v.copy(over).sub(hover).setY(0).length(), side=this.count%2?1:-1
    this.far=gap>190
    const {out,back}=this
    if(this.far) {
      v.multiplyScalar(1/gap)
      out[0].copy(hover);out[3].copy(hover).addScaledVector(v,74).add(w.set(-v.z*22*side,30,v.x*22*side))
      out[1].copy(hover).add(w.set(0,9,0));out[2].copy(hover).addScaledVector(v,34).add(w.set(0,24,0))
      back[3].copy(over);back[0].copy(over).addScaledVector(v,-78).add(w.set(-v.z*30*side,34,v.x*30*side))
      back[2].copy(over).add(w.set(0,10,0));back[1].copy(over).addScaledVector(v,-38).add(w.set(-v.z*18*side,24,v.x*18*side))
      clearWay(out,land.surface,way.hang+7);clearWay(back,land.surface,way.hang+7)
    } else {
      // A short way home goes round by the view.
      if(gap<1)v.set(Math.sin(to.yaw),0,-Math.cos(to.yaw))
      else v.multiplyScalar(1/gap)
      const wide=Math.max(0,18-gap*.2)
      out[0].copy(hover);out[3].copy(over)
      out[1].copy(hover).add(w.set(-v.z*wide*side,8,v.x*wide*side)).addScaledVector(v,gap*.18)
      out[2].copy(over).add(w.set(-v.z*wide*side,6,v.x*wide*side)).addScaledVector(v,-gap*.18)
      clearWay(out,land.surface,way.hang+4)
    }
    // Away over a ridge ahead of the players, where they can see her go.
    best=-Infinity
    for(let i=-6;i<=6;i++) {
      const a=to.yaw+i*.16, dx=Math.sin(a), dz=-Math.cos(a), rise=land.surface(over.x+dx*200,over.z+dz*200)-to.at.y
      const score=Math.min(rise,50)-Math.abs(Math.abs(i)-3)*3
      if(score>best) {best=score;bx=dx;bz=dz}
    }
    const {leave}=this
    leave[0].copy(over);leave[1].copy(over).add(w.set(bx*22,1,bz*22));leave[2].copy(over).add(w.set(bx*95,4,bz*95));leave[3].copy(over).add(w.set(bx*250,30,bz*250))
    leave[3].y=Math.max(leave[3].y,land.surface(leave[3].x,leave[3].z)+16)
    clearWay(leave,land.surface,11)
  }
  private aimFor() {
    const {to,over,way}=this
    euler.setFromQuaternion(to.q,'YXZ')
    to.yaw=-euler.y
    over.set(to.at.x,to.at.y+way.release+way.hang-.6,to.at.z)
  }

  /** The lens: where it stands round her, how far it looks up to the machine. */
  private film() {
    const {start,rest,to,before}=this, [plunge,arrive,caught,carried,dropped]=marks
    const inwards=Math.atan2(start.x-rest.x,start.z-rest.z), now=Math.atan2(before.eye.x-rest.x,before.eye.z-rest.z)
    const side=turnTo(inwards+Math.PI,now)>=0?1:-1, az=inwards+Math.PI+side*.42, last=az+turnTo(az,-to.yaw+side*.42)
    this.shots=[{at:0,az,el:.12,dist:10,look:0,fov:60},{at:plunge,az,el:.08,dist:16,look:.3,fov:62},{at:arrive,az,el:.08,dist:22,look:.36,fov:62},
      {at:caught,az:lerp(az,last,.12),el:.08,dist:22,look:.34,fov:62},{at:lerp(caught,carried,.6),az:lerp(az,last,.75),el:.2,dist:19,look:.22,fov:62},{at:carried,az:last,el:.14,dist:10,look:.12,fov:62},{at:dropped,az:last,el:.16,dist:8.5,look:0,fov:59}]
  }

  private cue(name:string,at:number,run:()=>void) {
    if(this.t<at||this.done.has(name))return
    this.done.add(name)
    run()
  }
  /** One line as she comes, on every second rescue. */
  private speak() {
    if(this.count%2===0)return
    // The click of the radio.
    this.ctx.sceneCue?.('key',{gain:.8})
    const line=this.talk.next(this.why,this.way.id), who=document.createElement('b'), words=document.createElement('span')
    this.card.innerHTML=''
    who.textContent=crewNames[line.who]
    words.textContent=tr(line.en,line.is)
    this.card.append(who,words)
    this.card.dataset.who=line.who
    this.card.hidden=false
    this.card0=reading
    this.crew[line.who].voice=.7
    this.crew.cue(line.who,{do:'talk',t:0,dur:1.9})
    this.ctx.say?.(line.id)
  }

  /** In place of the mode's own draw. */
  draw(eye:T.Vector3,target:T.Vector3,fov:number,dt:number,driver?:VehicleModel,speed=0) {
    const call=heard(), {before,show}=this
    if(call&&!this.holds)this.rescue(call)
    const model=driver??this.call?.vehicle
    if(this.pending&&this.call&&(!model||!model.root.parent))this.call=undefined
    if(!this.call||!model) {
      before.eye.copy(eye);before.target.copy(target);before.fov=fov;before.ready=true
      show(eye,target,fov,dt,driver,speed)
      return
    }
    if(this.pending)this.begin(model)
    const root=model.root, {to,load}=this
    to.at.copy(root.position);to.q.copy(root.quaternion)
    this.aimFor()
    const {wish}=this, flown=this.beat.phase==='carry'
    // Whoever holds the nitro is home sooner.
    this.rush+=((flown&&wish.boost?1.8:1)-this.rush)*(1-Math.exp(-dt*5))
    this.t+=dt*this.rush
    this.act(dt)
    const holds=this.holds
    if(holds&&dt>0) {
      this.wheels+=((wish.boost?26:18*wish.throttle)-this.wheels)*(1-Math.exp(-dt*4))
      model.update(dt,this.wheels,wish.steer,false,wish.boost&&this.beat.held>0,this.ctx.motion!==false)
      this.play()
    }
    const pool=this.poolOf(root), drawnPool=pool?.visible
    root.position.copy(load.at);root.quaternion.copy(load.q)
    if(pool&&load.at.y-this.land.ground(load.at.x,load.at.z)>.22)pool.visible=false
    this.lens(eye,target,fov,dt)
    root.updateMatrixWorld()
    // A mission's kit puts a wipe over every cut it was not told about.
    if(this.t<marks[4]+.22)this.ctx.kit?.filming()
    show(this.eye,this.aim,this.fov,dt,driver,holds?this.velocity.length()*.5:speed)
    root.position.copy(to.at);root.quaternion.copy(to.q)
    if(pool)pool.visible=drawnPool!
    if(!holds) {before.eye.copy(eye);before.target.copy(target);before.fov=fov;before.ready=true}
    if(this.t>=marks[5])this.finish()
  }
  /** What the hands do to her while she cannot drive. */
  private play() {
    const {wish,beat,load,rest,t}=this
    if(wish.boost&&beat.held>0&&beat.phase==='carry')this.cue('nitro',0,()=>this.ctx.sceneCue?.('launch',{gain:.8,pitch:1.3}))
    // Afloat the wheels are paddles.
    if(this.wet&&beat.held<0&&t>this.flight+.3&&this.wheels>4)for(const side of [-1,1]) {
      v.set(load.middle.x+side*load.size.x*.46,.35,load.middle.z+load.size.z*.30)
      onCar(load,v,w)
      const s=this.wheels*.16, sin=Math.sin(beat.clock*31+side)
      v.set(0,0,1).applyQuaternion(load.q)
      this.spray.water.toss(w.x,rest.y+.05,w.z,v.x*s*1.6+sin*.5,1.6+s*(.7+.3*sin),v.z*s*1.6-sin*.4,.7,.30,.75,.4)
    }
  }
  private poolOf(root:T.Object3D) {
    let pool=this.pools.get(root)
    if(pool===undefined)this.pools.set(root,pool=root.getObjectByName('Tyre shadows and sill light')??null)
    return pool
  }
  private finish() {
    this.call=undefined
    this.root.visible=false
    rotorWash.value.set(0,0,0,0)
    this.rotor?.stop(.5);this.rotor=undefined
    this.pour?.stop(.2);this.pour=undefined
    this.spray.reset()
  }

  private act(dt:number) {
    const {t,beat,craft,load,way,ctx,rest,from,to}=this, [plunge,arrive,caught,carried,dropped,gone]=marks
    const phase:Phase=t<arrive?'arrive':t<caught?'catch':t<carried?'carry':t<dropped?'drop':'bye'
    const since=phase==='arrive'?plunge:phase==='catch'?arrive:phase==='carry'?caught:phase==='drop'?carried:dropped
    beat.phase=phase
    beat.t=t-since
    beat.dt=dt
    beat.u=clamp(beat.t/(phase==='arrive'?plan.arrive:phase==='catch'?plan.catch:phase==='carry'?plan.carry:phase==='drop'?plan.drop:plan.bye),0,1)
    beat.held=phase==='drop'&&beat.t>.12||phase==='bye'?1e3:t-this.grip
    beat.clock+=dt
    this.fly(dt)
    this.hang(dt)
    beat.floor=this.wet&&t<caught+.8?rest.y:this.land.surface(load.at.x,load.at.z)
    way.pose(beat)
    this.people(dt)

    // The wind of the rotor finds water or straw under it.
    const below=this.place.y-this.land.surface(this.place.x,this.place.z), strength=clamp(1.25-below/22,0,1)*smoothstep(t,plunge*.5,arrive)
    const wx=t<caught?rest.x:this.place.x, wz=t<caught?rest.z:this.place.z, wy=this.land.surface(wx,wz)
    this.spray.under(wx,wy,wz,strength*(phase==='bye'?1-beat.u*2:1),wy-this.land.ground(wx,wz)>.05,dt)
    rotorWash.value.set(this.place.x,this.place.z,1.25*strength*(phase==='bye'?Math.max(0,1-beat.u*2):1),17)
    // Water leaves her by every door.
    if(this.wet&&beat.held>0&&beat.held<2.4) {
      const much=Math.exp(-beat.held*1.15)*smoothstep(beat.held,0,.12)
      for(let i=0;i<4;i++) {
        v.set(load.middle.x+(i%2?1:-1)*load.size.x*.47,.34,load.middle.z+(i<2?-.20:.17)*load.size.z)
        this.spray.pour(onCar(load,v,w),rest.y,this.velocity.x*.8,this.velocity.z*.8,much,dt)
      }
    }

    // The lamp finds her before the machine does, and winks when it leaves.
    const wink=phase==='bye'&&(beat.t>.95&&beat.t<1.12||beat.t>1.28&&beat.t<1.5), seen=smoothstep(t,plunge*.55,plunge*.9)
    const shine=phase==='bye'?wink?1:0:seen*(1-.55*smoothstep(t,caught,caught+.6))
    craft.state.lamp+=(shine-craft.state.lamp)*(1-Math.exp(-dt*(phase==='bye'?30:9)))
    craft.state.eye=load.at
    craft.update(dt)
    craft.root.updateMatrixWorld()
    craft.lampAt.getWorldPosition(v)
    // After dark it is the one lamp of the valley until she stands: the car's own would burn at the mark she comes back to.
    if(phase!=='bye'&&lampPower[ctx.light]) {
      if(craft.state.lamp>.02)aimSearch(v,load.at,craft.state.lamp,0,9*lampStop())
      else lampsOff()
    }

    // What is heard, and when.
    const near=this.place.distanceTo(this.eye), loud=smoothstep(t,.1,plunge)*(phase==='bye'?1-.9*beat.u:1)
    if(t>.08) {
      const at=this.heardAt
      at.closing=at.distance&&dt>0?(at.distance-near)/dt:0
      at.distance=near
      v.copy(this.aim).sub(this.eye);w.copy(this.place).sub(this.eye)
      at.pan=(w.x*-v.z+w.z*v.x)/Math.max(1,Math.hypot(w.x,w.z)*Math.hypot(v.x,v.z))
      at.load=craft.state.pull
      at.level=loud
      this.rotor=ctx.rescueRotor?.()
      this.rotor?.update(dt,at)
    }
    if(this.wet) {
      this.cue('splash',this.flight,()=>{
        ctx.impact?.('landing',.95,{pan:0,distance:9,material:'water'})
        this.spray.plunge(rest.x,rest.y,rest.z,from.v.x*.3,from.v.z*.3,clamp(.62+from.v.length()*.02,.62,1.1))
      })
    }
    this.cue('come',plunge+.10,()=>this.speak())
    this.cue('gust',lerp(plunge,arrive,.6),()=>{ctx.sceneCue?.('gust',{gain:.8,until:undefined} as object)?.stop(2.2)})
    this.cue('winch',lerp(plunge,arrive,.5),()=>ctx.sceneCue?.('ratchet',{gain:.7,distance:9}))
    // Every way has a sound of its own.
    for(const [at,name,shape] of noises[way.id])this.cue('noise '+at+name,arrive+plan.catch*at,()=>{
      const {hold:fade,...as}=shape, held=ctx.sceneCue?.(name,{distance:7,...as})
      if(fade)held?.stop(fade)
    })
    this.cue('held',this.grip,()=>{
      ctx.sceneCue?.('thunk',{gain:1.5,distance:6});ctx.sceneCue?.('creak',{gain:.9,distance:7})
    })
    this.cue('pour',this.grip+.12,()=>{if(this.wet)this.pour=ctx.sceneCue?.('pour',{gain:1.4,distance:7})})
    this.cue('touch',carried+this.fall,()=>{
      ctx.impact?.('landing',.55,{pan:0,distance:7})
      this.spray.touch(to.at.x,to.at.y,to.at.z,1)
    })
    this.cue('road',dropped,()=>{
      ctx.hud.toggleAttribute('data-rescue',false)
      this.call?.then?.()
    })
    if(this.card0>0&&(this.card0-=dt)<=0)this.hush()
    this.spray.update(dt)
    if(gone-t<.02)this.root.visible=false
  }
  /** When she reaches the water, and how long she falls onto the road. */
  private get flight() {return this.wet?clamp(v.copy(this.rest).sub(this.from.at).setY(0).length()/Math.max(7,this.from.v.length()),.22,.52):0}
  private get fall() {return .12+Math.sqrt(this.way.release/7.4)}

  /** The machine along its way. Its attitude is what its own acceleration asks for. */
  private fly(dt:number) {
    const {t,beat,place,last,velocity,push,craft,hover,start,over,shots}=this, [plunge,arrive]=marks, {phase,clock}=beat
    let cut=false
    if(phase==='arrive') {
      // Fast over the ridge, then stood on her tail.
      const begin=plunge*.42, u=clamp((t-begin)/(arrive-begin),0,1), left=(1-u)**2.05
      place.lerpVectors(hover,start,left)
      place.y+=5*Math.sin(Math.PI*u)*(1-u)
      const clear=this.land.surface(place.x,place.z)+lerp(this.way.hang-1,10,clamp(left*2,0,1))
      place.y=Math.max(place.y,clear)
      craft.root.visible=t>=begin
    } else if(phase==='catch')place.copy(hover)
    else if(phase==='carry') {
      const u=beat.u
      if(!this.far) {
        const p=this.out
        p[3].copy(over)
        bezier(p,smootherstep(u,0,.95),place)
      } else if(u<.5)bezier(this.out,(u*2)**1.9,place)
      else {
        if(!this.done.has('cut')) {this.done.add('cut');cut=true}
        this.back[3].copy(over)
        bezier(this.back,1-(1-(u-.5)*2)**2,place)
      }
    } else if(phase==='drop')place.copy(over)
    else {
      const u=beat.u
      this.leave[0].copy(this.left)
      bezier(this.leave,u*(.22+.78*u),place)
    }
    if(phase!=='bye')this.left.copy(place)
    if(phase==='drop') {const u=beat.t;place.y+=.5*smoothstep(u,.12,.6);this.left.copy(place)}
    // Air is never still.
    const calm=phase==='drop'||phase==='carry'&&beat.u>.8?.35:1
    place.x+=.16*calm*Math.sin(clock*1.7);place.y+=.12*calm*Math.sin(clock*2.3+1);place.z+=.16*calm*Math.cos(clock*1.4)
    if(cut) {last.copy(place).addScaledVector(velocity,-dt);this.swing.multiplyScalar(.4);this.raise=0}
    if(dt>0) {
      v.copy(place).sub(last).divideScalar(dt)
      if(v.lengthSq()>32400)v.setLength(180)
      w.copy(v).sub(velocity).divideScalar(dt)
      if(w.lengthSq()>3600)w.setLength(60)
      push.lerp(w,1-Math.exp(-dt*5))
      velocity.copy(v)
    }
    last.copy(place)
    // Beside the lens she shows her open door and her name; under way she looks where she goes.
    const shot=shots[Math.min(3,shots.length-1)], show=Math.PI/2-shot.az-.42, quick=Math.hypot(velocity.x,velocity.z)
    const course=Math.atan2(velocity.x,-velocity.z), wish=phase==='arrive'?lerp(0,1,smoothstep(beat.u,.35,.95)):phase==='catch'?1:0
    let want=this.heading
    if(phase==='arrive')want=course+turnTo(course,show)*wish
    else if(phase==='catch')want=show
    else if(phase==='carry')want=quick>5?course+turnTo(course,this.to.yaw)*smoothstep(beat.u,.62,.95):this.heading
    else if(phase==='drop')want=this.to.yaw
    else want=quick>7?course:this.heading
    this.heading+=turnTo(this.heading,want)*(1-Math.exp(-dt*(phase==='carry'?2.6:4.2)))
    const sin=Math.sin(this.heading), cos=Math.cos(this.heading), ahead=push.x*sin-push.z*cos, right=push.x*cos+push.z*sin, along=velocity.x*sin-velocity.z*cos
    const pitch=clamp(-ahead*.036-along*.0026,-.40,.38)+.018*Math.sin(clock*1.3), roll=clamp(-right*.042,-.44,.44)+.02*Math.sin(clock*1.1+2)
    const {root}=craft, k=1-Math.exp(-dt*7)
    root.position.copy(place)
    root.rotation.set(lerp(root.rotation.x,pitch,k),-this.heading,lerp(root.rotation.z,roll,k),'YXZ')
    craft.tilt((pitch-root.rotation.x)*.8,(roll-root.rotation.z)*.8)
    craft.state.pull=clamp(1+push.y*.05+(phase==='carry'?.25:0),.5,1.7)
    craft.state.gear=phase==='drop'?1:0
    root.updateMatrixWorld()
    craft.spot(craft.hook,this.hook)
  }

  /** The car: in the water, on the hook, on the road. */
  private hang(dt:number) {
    const {t,beat,load,rest,from,to,way,held,hook,swing,swung,push}=this, [,arrive,,carried]=marks, {phase,clock}=beat
    if(phase==='bye') {this.settleDown(load,t-carried);return}
    if(phase==='drop') {
      this.settleDown(load,beat.t)
      return
    }
    if(beat.held<0||t<arrive) {
      // Afloat, or where she got stuck: rocked by the water and then by the wind from above.
      const air=this.flight, fresh=t-air, wind=smoothstep(t,marks[0],arrive)
      if(this.wet) {
        const deep=.60*clamp((rest.y-this.land.ground(rest.x,rest.z))/.9,.35,1)
        if(fresh<0) {
          const k=t/air
          load.at.lerpVectors(from.at,rest,k)
          load.at.y=lerp(from.at.y,rest.y-deep,k*k)+1.5*k*(1-k)*Math.min(1.3,from.v.length()*.08+.3)
          load.q.copy(from.q).multiply(q.setFromEuler(euler.set(-.30*k*k+.12*k,0,.10*k)))
        } else {
          const dip=Math.exp(-2.1*fresh), bob=-dip*.62*Math.sin(Math.min(fresh,.5)*Math.PI*1.7)*Math.cos(4.4*fresh)
          load.at.set(rest.x+.3*(1-dip)*from.v.x*.05,rest.y-deep+bob+.055*Math.sin(clock*2.1)+.04*wind*Math.sin(clock*7.1),rest.z+.3*(1-dip)*from.v.z*.05)
          load.q.copy(from.q).multiply(q.setFromEuler(euler.set(-.18*dip*Math.cos(5*fresh)+.035*Math.sin(clock*1.6)+.02*wind*Math.sin(clock*8.3),.10*(1-dip)*Math.sin(clock*.5),.10*dip*Math.sin(5.6*fresh)+.05*Math.sin(clock*1.9)+.025*wind*Math.sin(clock*9.7))))
        }
      } else {
        load.at.copy(rest).setY(from.at.y)
        load.q.copy(from.q).multiply(q.setFromEuler(euler.set(.016*wind*Math.sin(clock*8.3),0,.024*wind*Math.sin(clock*9.7))))
      }
      held.at.copy(load.at);held.q.copy(load.q)
      held.rope=hook.y-load.at.y
      this.focus.copy(load.at)
      return
    }
    // A pendulum under the hook, pushed by whatever the machine does.
    const s=beat.held, rope=lerp(held.rope,way.hang,phase==='catch'?0:smootherstep(beat.t,0,1.1)), stiff=9.8/Math.max(4,rope)
    // The players pull at the rope: sideways as the lens sees it, and forwards with the nitro.
    const {eye,aim,wish}=this, fx=aim.x-eye.x, fz=aim.z-eye.z, far=Math.max(.1,Math.hypot(fx,fz)), hand=phase==='carry'?wish.steer*15*(1-ease(beat.u,.60,.84))/far:0
    const jet=phase==='carry'&&wish.boost?9*(1-ease(beat.u,.60,.84)):0, px=-fz*hand+Math.sin(this.heading)*jet, pz=fx*hand-Math.cos(this.heading)*jet
    for(let left=dt;left>0;left-=1/120) {
      const h=Math.min(left,1/120)
      swung.x+=(px-stiff*swing.x-1.1*swung.x-push.x*.55*way.sway)*h;swung.y+=(pz-stiff*swing.y-1.1*swung.y-push.z*.55*way.sway)*h
      swing.x+=swung.x*h;swing.y+=swung.y*h
    }
    const most=rope*(hand||jet?.66:.46), size=swing.length()
    if(size>most) {swing.multiplyScalar(most/size);swung.multiplyScalar(.92)}
    const home=phase==='carry'?ease(beat.u,.70,.985):0, leap=way.leap(s)
    const drop=Math.sqrt(Math.max(1,rope*rope-swing.lengthSq()))
    v.set(hook.x+swing.x,hook.y-drop,hook.z+swing.y)
    // Held where she floats: the last half metre is made up as the rope comes tight.
    const tight=phase==='catch'?0:smootherstep(beat.t,0,.7)
    load.at.lerpVectors(held.at,v,tight)
    if(way.id==='magnet'&&phase==='catch')load.at.y=held.at.y+Math.max(0,hook.y-way.hang-held.at.y)*leap
    // The lens holds on to the rope more than to her, so that a swing is seen.
    this.focus.copy(load.at).addScaledVector(axis.set(swing.x,0,swing.y),-.42*Math.min(1,tight)*(1-home))
    axis.set(0,0,1)
    w.copy(to.at).setY(to.at.y+way.release)
    load.at.lerp(w,home)
    // She hangs along the rope, turned the way they fly, and comes level over the road.
    const lean=q.setFromUnitVectors(up,w.set(-swing.x,drop,-swing.y).normalize())
    const spin=.16*way.sway*Math.sin(s*1.9)*Math.exp(-s*.25)
    euler.setFromQuaternion(held.q,'YXZ')
    const yaw=-euler.y+turnTo(-euler.y,this.heading)*smootherstep(s,.3,2.2)
    turn.setFromEuler(euler.set(way.pitch,-(yaw+spin),way.roll,'YXZ')).premultiply(lean)
    load.q.copy(held.q).slerp(turn,smootherstep(s,.05,.95)).slerp(to.q,home)
  }
  /** Falls the last metre, bounces on her springs, stands. s counts from the drop. */
  private settleDown(load:Load,s:number) {
    const {to,way}=this, fall=this.fall, after=s-fall
    load.at.copy(to.at);load.q.copy(to.q)
    if(after<0)load.at.y+=Math.max(0,way.release-7.4*Math.max(0,s-.12)**2)
    else if(after<.95) {
      const live=Math.exp(-4.6*after)*(1-smoothstep(after,.7,.95))
      load.at.y+=live*.20*Math.abs(Math.sin(after*9.2))
      load.q.multiply(q.setFromEuler(euler.set(.055*live*Math.sin(after*15),0,.05*live*Math.sin(after*12+.6))))
    }
    this.focus.copy(to.at)
  }

  private people(dt:number) {
    const {crew}=this, [plunge,arrive,caught,,dropped]=marks
    this.cue('sum',lerp(plunge,arrive,.8),()=>crew.cue('talia',{do:'point',t:0,dur:.5,arm:'R'},{do:'point',t:.8,dur:.4,arm:'L'},{do:'nod',t:1.3,dur:.6}))
    this.cue('laughs',caught+.5,()=>crew.cue('talia',{do:'laugh',t:0,dur:1.4},{do:'wave',t:1.5,dur:1.8,arm:'L'}))
    this.cue('coffee',caught+.2,()=>crew.cue('blaer',{do:'toast',t:0,dur:2.4,arm:'R'}))
    this.cue('farewell',dropped,()=>crew.cue('talia',{do:'wave',t:0,dur:3,arm:'L'}))
    crew.update(dt)
  }

  private fov=60
  private lens(eye:T.Vector3,target:T.Vector3,fov:number,dt:number) {
    const {t,shots,focus,before,land,craft,load}=this, [plunge,,,carried,dropped]=marks
    let i=0
    while(i<shots.length-2&&t>shots[i+1].at)i++
    const a=shots[i], b=shots[i+1], k=smoothstep(t,a.at,b.at), az=lerp(a.az,b.az,k), dist=lerp(a.dist,b.dist,k), look=lerp(a.look,b.look,k)
    let el=lerp(a.el,b.el,k)
    const y0=focus.y+load.size.y*.55, own=this.eye, aim=this.aim
    const set=(el:number)=>own.set(focus.x+Math.sin(az)*Math.cos(el)*dist,y0+Math.sin(el)*dist,focus.z+Math.cos(az)*Math.cos(el)*dist)
    // Over whatever stands between, never under the river.
    set(el)
    let short=land.surface(own.x,own.z)+.75-own.y
    for(let j=1;j<4;j++) {
      const s=j/4, x=lerp(focus.x,own.x,s), z=lerp(focus.z,own.z,s)
      short=Math.max(short,(land.surface(x,z)+.35-lerp(y0,own.y,s))/s)
    }
    this.raise=Math.max(short,this.raise+(Math.max(0,short)-this.raise)*(1-Math.exp(-dt*2.5)))
    own.y+=Math.max(0,this.raise)
    // Between her and the machine that comes for her.
    v.set(focus.x,y0,focus.z).sub(own)
    const far=v.length()
    v.multiplyScalar(1/far)
    w.copy(craft.root.position).setY(craft.root.position.y+2.4).sub(own).normalize()
    v.lerp(w,craft.root.visible?look:0).normalize()
    aim.copy(own).addScaledVector(v,far)
    this.fov=lerp(a.fov,b.fov,k)
    // In from the mode's own picture, and out to it: never a jump.
    const into=1-smootherstep(t,0,Math.min(1.05,plunge+.25)), back=smootherstep(t,carried-.05,dropped+.22)
    if(into>0&&before.ready) {own.lerp(before.eye,into);aim.lerp(before.target,into);this.fov=lerp(this.fov,before.fov,into)}
    if(back>0) {own.lerp(eye,back);aim.lerp(target,back);this.fov=lerp(this.fov,fov,back)}
    // A straight line between two lenses may run through a river bank.
    if(back<1)own.y=Math.max(own.y,lerp(land.surface(own.x,own.z)+.7,own.y,smoothstep(back,.8,1)))
    // The ground shakes a little under the rotor and when she lands.
    const thump=t>carried+this.fall?Math.exp(-7*(t-carried-this.fall))*.10*(1-back*.5):0, rumble=.012*clamp(1.4-own.distanceTo(craft.root.position)/26,0,1)*(1-back)
    own.y+=thump*Math.sin(t*61)+rumble*Math.sin(t*47)
    own.x+=rumble*Math.sin(t*53)
  }

  /** Everything once in front of the loading card, so nothing links later. */
  dispose() {
    rotorWash.value.set(0,0,0,0)
    this.rotor?.stop(.1)
    this.pour?.stop(.1)
    // Whoever leaves in the middle of it takes the instruments of the next game along otherwise.
    this.ctx.hud.toggleAttribute('data-rescue',false)
    this.card.remove()
  }
}
const v=new T.Vector3(), w=new T.Vector3(), q=new T.Quaternion(), turn=new T.Quaternion(), euler=new T.Euler(), axis=new T.Vector3(0,0,1)

/**
 * Puts the coast guard behind a field's lens. Call it before the mode is built,
 * because a mode keeps the draw it was given. arm() builds the machine and her
 * crew, once the mode is known to drive, before the field is prepared.
 */
export function standBy(ctx:FieldContext) {
  const show=ctx.draw
  let rescuer:Rescuer|undefined, quick:FieldContext['draw']|undefined
  ctx.draw=(...args)=>rescuer?rescuer.draw(...args):(quick??show)(...args)
  ctx.rescue=call=>rescuer?.rescue(call)??false
  // The picture tool looks behind the curtain here.
  Object.assign(ctx.rescue,{show:()=>rescuer})
  ctx.rescuing=()=>!!rescuer?.holds
  return {
    arm() {rescuer??=new Rescuer(ctx,show)},
    /** An excursion of the story is never held up: only the quick way back. */
    quick() {quick??=returnLens(ctx,show)},
    hands:<D extends Drive>(controls:D)=>rescuer?rescuer.hands(controls):controls,
    dispose() {rescuer?.dispose();rescuer=undefined},
  }
}
export type Watch=ReturnType<typeof standBy>
