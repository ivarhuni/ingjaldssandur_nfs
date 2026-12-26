import * as T from 'three'
import type { FieldContext } from '../../field'
import type { Drive, VehicleModel } from '../../types'
import type { MissionField } from '../mission'
import { tr } from '../../i18n'
import { activeGraphics } from '../../graphics'
import { clearGround } from '../../meadow-clear'
import { missionKit, type KitShot } from '../../mission-kit'
import { dressSagaCar } from '../../saga-dress'
import { landAt } from '../../terrain-height'
import { makeVehicle } from '../../vehicle'
import { rideGuide } from '../../way-ride'
import type { WayGoal } from '../../way'
import { Cloth } from './cloth'
import { Lens } from './lens'
import { lines } from './lines'
import { facing, on, type Place } from './line'
import { box, feast, men, Play, start, stop, type Event } from './play'
import { WindSound } from './sound'
import { Things } from './things'
import { closing } from '../../closing'

// „Við keyrum á vindkarlinn.“ Three wind men lie as heaps of cloth on their fans
// in the mown meadow by the hall. Over the red plate, and one of them fills with
// air and stands up; into him, and he folds over the bonnet and springs up
// again. W alone does it all.

export function begin(ctx:FieldContext):MissionField {return new Vindkarl(ctx)}

/** Seconds after a fold until the lens is behind the car again. */
const settled=5.5
/** Away from the car before the helicopter fetches it, metres. */
const lost=300
/** Where the lens stands for the last picture, the small one, the middle one and the big one from left to right behind the car, and what it looks at. */
const still:readonly [number,number,number]=[-650,2.2,-730],gaze={x:-618.3,z:-754.4}
const plateIcon='<svg viewBox="0 0 72 72"><ellipse cx="36" cy="54" rx="27" ry="10" fill="currentColor"/><path d="M36 8v24m-11-9 11 12 11-12" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const hallIcon='<svg viewBox="0 0 72 72"><path d="M6 36 36 12l30 24v26H42V44H30v18H6Z" fill="currentColor"/></svg>'

export class Vindkarl implements MissionField {
  phase:MissionField['phase']='intro'
  get errand() {
    const {step}=this.play
    return step==='plate'?tr('Drive over the red plate','Keyrið yfir rauðu plötuna'):step==='rise'||step==='fold'?tr('Drive into the wind man','Keyrið á vindkarlinn'):tr('Drive to the hall','Keyrið að Samkomuhúsinu')
  }
  readonly parts=men.length
  readonly recovers=true
  readonly play:Play
  private readonly kit
  private readonly cloth:Cloth
  private readonly things:Things
  private readonly lens:Lens
  private readonly car:VehicleModel
  private readonly guide
  private readonly grass:()=>void
  private goal?:WayGoal
  /** The opening waits for the first picture: whoever comes back goes straight to their part. */
  private opened=false
  private t=0
  private reminded=false
  /** What is to be done now, and for how many seconds the players have had it: a film does not count. */
  private task=''
  private since=0
  private hush=1
  /** The last picture: the three of them from the hall. */
  private readonly last={eye:new T.Vector3(),aim:new T.Vector3(),fov:27}
  private readonly tilt=new T.Quaternion()
  private readonly lean=new T.Euler(0,0,0,'YXZ')

  constructor(private readonly ctx:FieldContext) {
    const kit=this.kit=missionKit(ctx),{shader}=activeGraphics()
    kit.words(lines)
    this.play=new Play(landAt(ctx.track),ctx.car,ctx.tune(ctx.car),ctx.ground,what=>this.happened(what))
    this.things=new Things(ctx.ground,this.play.plates)
    this.cloth=new Cloth(shader==='high'?.8:shader==='low'?.38:.55)
    const car=this.car=makeVehicle(ctx.car,ctx.tune(ctx.car));dressSagaCar(ctx.car,car);car.clean=true;ctx.prepareVehicle?.(car)
    ctx.root.add(car.root,this.cloth.root,this.things.root)
    // Mown, and quite bare under the plates and the fan boxes.
    const bare=(at:Place,side:number)=>({x:at.x,z:at.z,long:side,wide:side,left:0,edge:.3})
    this.grass=clearGround({x:-588,z:-773,long:176,wide:160,left:.3,edge:5},...this.play.plates.map(p=>bare(p,3)),...men.map(m=>bare(m,2*(Math.max(.75,box.half*m.size)+box.rim))))
    ctx.stand?.(this.things.solid)
    this.lens=new Lens(this.play)
    this.guide=rideGuide(ctx,'car',{open:true});this.dress(0,none);this.show()
    const y=ctx.ground(still[0],still[2]);this.last.eye.set(still[0],y+still[1],still[2]);this.last.aim.set(gaze.x,y+3.8,gaze.z)
  }
  /** Whoever leaves goes on with the man whose turn it was. */
  get reached() {return this.play.man?this.play.man+1:0}

  // ---------- films: one flight each, and the car rolls on under it ----------
  /** From the first heap back over the red plate to the car. */
  private opening() {
    const [m]=men,way=facing(m,start),near=on({...m,yaw:way+.4},5.2),far=on({...m,yaw:way+.03},62),half=on({...m,yaw:way},15)
    this.phase='intro'
    this.kit.film([{secs:6,from:{eye:[near.x,1.7,near.z],aim:[m.x,.55,m.z],fov:44},to:{eye:[far.x,4.4,far.z],aim:[half.x,.5,half.z],fov:50},say:'vindkarl-1'}],
      {land:1.8,after:()=>{this.phase='drive'}})
  }
  /** Beside him while he fills with air, from the feet up. */
  private rising() {
    const {play,ctx}=this,m=men[play.man],p=play.plates[play.man],near=4.2+.85*m.size,far=6+1.45*m.size
    const from=(d:number,turn:number,h:number):[number,number,number]=>{const q=on({x:m.x,z:m.z,yaw:p.yaw+Math.PI+turn},d);return [q.x,h,q.z]}
    const base=ctx.ground(m.x,m.z),shot:KitShot={secs:m.fill+.5,join:1,ease:'soft',
      from:{eye:from(near,.62,.7+.07*m.size),aim:()=>({x:m.x,y:base+.16*m.size,z:m.z}),fov:46},to:{eye:from(far,.3,1.1+.14*m.size),aim:()=>({x:m.x,y:base+.5*m.size,z:m.z}),fov:46}}
    this.kit.film([shot],{land:1.5})
  }
  /** By the hall: all three wave. One look, and the blanket has them; the three wave on behind it. */
  private ending() {
    this.phase='outro'
    // All three stand: whoever leaves while they wave has finished it.
    this.kit.won(men.length)
    for(const a of this.play.actors)a.go('wave')
    this.kit.film([{secs:closing,join:1.2,from:{eye:still,aim:()=>this.last.aim,fov:this.last.fov},say:'vindkarl-3'}],{land:0,after:()=>this.won()})
  }
  private won() {
    const {kit,car}=this
    kit.win({summary:tr('Three wind men are waving','Þrír vindkarlar veifa'),score:men.length,machine:car.root,at:feast})
    this.phase='done'
  }

  private happened(what:Event) {
    if(what==='blow')this.rising()
    else if(what==='fold')this.sound?.flap(1)
    else if(what==='end')this.ending()
  }
  private get sound() {return this.ctx.soundKit?.('vindkarlinn',(ctx,out)=>new WindSound(ctx,out))}

  /** 0 is the opening; 1, 2 and 3 begin before each man's plate. */
  skipTo(part:number) {
    this.play.skipTo(part);this.lens.cut();this.reminded=false;this.hush=1;this.opened=true
    if(part<1){this.opening();return}
    this.phase='drive'
  }
  advance() {/* A film is left by holding the pedal. */}

  update(dt:number,input:Drive) {
    const {play,kit,ctx,lens}=this,pair=ctx.pedals?.()
    this.t+=dt
    if(!this.opened){this.opened=true;this.opening()}
    if(input.reset)this.fetch('call')
    play.update(dt,input,!kit.playing,pair?.[1]??false)
    if(play.ride.run.recovered)play.back()
    const m=men[play.man]
    if(Math.hypot(play.ride.x-m.x,play.ride.z-m.z)>lost)this.fetch('edge')
    this.help(dt,!!pair)
    lens.update(dt)
    this.dress(dt,input);this.show()
    if(play.step!=='end')kit.steps(play.step==='home'?men.length:play.man,men.length)
    const {eye,aim,fov}=this.phase==='outro'||this.phase==='done'?this.last:lens
    ctx.draw(eye,aim,fov,dt,this.car,play.ride.speed)
  }
  /** TF-LÓA puts the car back on the line. */
  private fetch(why:'call'|'edge') {
    const {play,car}=this,{x,z,yaw,speed}=play.ride,from={x,z,yaw,vx:Math.sin(yaw)*speed,vz:-Math.cos(yaw)*speed}
    play.back();this.lens.cut()
    this.ctx.rescue?.({why,from,vehicle:car})
  }
  /** The key at the beginning of a step and for whoever waits, and then the line once more. */
  private help(dt:number,pair:boolean) {
    const {play,kit}=this,{step,idle,man}=play,{guide}=kit,task=step+man
    if(this.task!==task){this.task=task;this.since=0}
    if(!kit.playing||step==='rise'||step==='end'){guide.clear();return}
    // First the lens is behind the car again: under the sign lies neither the car nor cloth.
    if(play.folded<settled&&idle<=6){guide.clear();return}
    const t=this.since;this.since+=dt
    if(idle<1)this.reminded=false
    if(idle>12&&!this.reminded&&!play.alone&&step!=='home'){this.reminded=true;kit.say(step==='plate'?'vindkarl-1':'vindkarl-2')}
    if(idle>6)guide.step('wait',{key:'throttle',press:'hold',seat:pair?'driver':undefined,waited:true,after:[0,99]})
    else if(t<3)guide.step(task,{key:'throttle',press:'hold',seat:pair?'driver':undefined,after:[99,99]})
    else if(pair&&t<6&&(step==='fold'||step==='plate'&&!man))guide.step('fan'+man,{key:'throttle',press:'hold',seat:'helper',after:[99,99]})
    else guide.clear()
  }

  private dress(dt:number,input:Drive) {
    const {car,ctx,play}=this,{ride,step}=play,r=car.root,playing=this.kit.playing
    r.position.set(ride.x,ride.y+.02+ride.sag,ride.z)
    r.rotation.set(0,-ride.yaw,0,'YXZ');r.quaternion.multiply(this.tilt.setFromEuler(this.lean.set(ride.pitch-ride.sag*.25,0,ride.roll)))
    car.update(dt,ride.speed,ride.run.steer,ride.run.braking,false)
    this.things.update(dt,i=>i<play.man||i===play.man&&step!=='plate')
    if(dt<=0)return
    ctx.motor?.(dt,ride.speed,playing?play.alone?.5:input.throttle:0,false,0,false,undefined,undefined,{x:ride.x,z:ride.z,airborne:false})
    this.guide.update(dt,{x:ride.x,z:ride.z,yaw:ride.yaw,speed:ride.speed,steer:ride.run.steer,pitch:ride.pitch,roll:ride.roll,recovered:ride.run.recovered},this.to(),playing&&step!=='rise'&&step!=='end')
    // The fans: the nearer the louder, under the engine, and gone with the celebration.
    this.hush+=((this.kit.winning?0:1)-this.hush)*Math.min(1,dt*.8)
    const ear=ctx.lens?.().position??this.lens.eye;let fans=0
    play.actors.forEach((a,i)=>{fans+=(a.mood==='heap'?.7*a.extra:1)*(.5+.03*men[i].size)/(1+(Math.hypot(ear.x-men[i].x,ear.z-men[i].z)/16)**2)})
    this.sound?.fans(Math.min(1,fans)*this.hush)
  }
  /** Where the yellow line goes. The light with the picture stands over a plate and at the hall; a man is seen as he is. */
  private to() {
    const {leg,step}=this.play
    if(this.goal?.along!==leg.points)this.goal={...leg.goal,along:leg.points,radius:3,ring:step!=='fold',beacon:step!=='fold',picture:step==='plate'?plateIcon:step==='home'?hallIcon:undefined}
    return this.goal
  }
  private show() {
    const {cloth,play,ctx}=this
    play.actors.forEach((a,i)=>{const x=a.body.at[0]*a.size,z=a.body.at[2]*a.size,r=1+.3*a.size;cloth.show(i,a,ctx.ground(x,z),(ctx.ground(x+r,z)-ctx.ground(x-r,z))/2/r,(ctx.ground(x,z+r)-ctx.ground(x,z-r))/2/r)})
    cloth.flush(this.t)
  }
  dispose() {
    this.grass();this.guide.dispose();this.cloth.dispose();this.things.dispose()
    // The car stays: the stage frees what still hangs in the scene.
    for(const o of [this.cloth.root,this.things.root])o.removeFromParent()
  }
}
const none:Drive={throttle:0,brake:0,clutch:0,steer:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
