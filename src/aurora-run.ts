import * as T from 'three'
import { auroraCar, liftOff, ribbon, ribbonAt, silk } from './aurora-ghost'
import { CircuitDrift } from './circuit-drift'
import type { Line } from './cutscene'
import { makeView } from './cutscene-camera'
import { Glows } from './cutscenes/night-lights'
import { cupRoster, raceCar, stringLights } from './cutscenes/set-a7-hall'
import { bridge, descentLength, ghostLead, ghostTrail, greetingAt, lowerHairpin } from './descent'
import type { FieldContext } from './field'
import { tr } from './i18n'
import { finishRung } from './kappalisti'
import { LapGhost } from './lap-ghost'
import { RaceClock, racePanel, transmission } from './neon-cup'
import { allNeon, bridgeColors, neon } from './neon-save'
import { Race } from './race'
import { road624 } from './road-624'
import { fitRoadContact } from './road-contact'
import { dippedBeams } from './roam-lights'
import { rollingStart } from './rolling-start'
import type { SagaDrive } from './saga-beats'
import { bridgeReady } from './saga-chapters'
import { stageDress } from './saga-dress'
import type { SceneCueName } from './scene-cues'
import { makeSpray } from './spray'
import { chaseView, framing } from './story-chase'
import type { StoryInput } from './story-controls'
import type { Car, Drive, Racer } from './types'
import { makeVehicle } from './vehicle'

const smooth=T.MathUtils.smoothstep,clamp=T.MathUtils.clamp
const follow:Line={t:.05,cue:'s10-mid-4',who:'arelia',via:'radio',is:'Eltu græna borðann, Aron. Hann sýnir þér veginn.',en:'Follow the green ribbon, Aron. It shows you the road.',hold:3.6}
const light:Line={t:.05,cue:'s10-mid-5',who:'sigurvins',via:'radio',is:'Brúin lýsir! Tíunda ljósið!',en:'The bridge is lit! The tenth light!',hold:2}
const flag:Line={t:.05,cue:'rally-intro-1',who:'betty',via:'radio',is:'Ég er með fánann á Sæbóli. Eruð þið tilbúnir við brúna?',en:'I’ve got the flag here at Sæból. Are you ready by the bridge?',hold:3.14}
const waiting:Line={t:.05,cue:'rally-drive-2',who:'betty',via:'radio',is:'Sjáið þið fánann minn? Hér bíðum við öll eftir ykkur!',en:'Can you see my flag? We’re all here waiting for you!',hold:3.4}
/** What is said on the way down, by the metre. Bettý asks before the bridge, and
 * once more when the green car has said goodbye and the crowd is in sight. */
export const calls:readonly {at:number,line:Line}[]=[{at:123,line:follow},{at:bridge-330,line:flag},{at:bridge-120,line:light},{at:descentLength-380,line:waiting}]

// Speeds are in metres per second. The pass is slowest at the switchbacks.
// Record the steering, lateral placement and lift on each approach once.
const pace=[[0,8],[90,25],[380,30],[1040,22],[1750,30],[2650,24],[3370,31],[lowerHairpin,16],
  [4020,29],[5020,31],[5670,29],[bridge,23],[6675,32],[7680,34],[greetingAt,29],[descentLength,27]]
export function authoredRun(car:Car){
  const film=new LapGhost(road624)
  let segment=1,t=0,was=8
  for(let d=0;d<=descentLength;d+=2){
    while(d>pace[segment][0])segment++
    const [a,v]=pace[segment-1],[b,w]=pace[segment],bend=road624.at(d).curvature
    const speed=Math.min(v+(w-v)*smooth(d,a,b),Math.sqrt(14/Math.max(.001,Math.abs(bend))))
    if(d)t+=4/(speed+was)
    film.recordFrame({car,distance:d,lateral:ribbonAt(d),speed,yaw:clamp(bend*4,-.24,.24),steer:clamp(bend*19,-.85,.85),
      brake:speed<was-.16,boost:false,finished:null},t,d,d===descentLength)
    was=speed
  }
  return film
}

/** A time warp for ordinary changes of speed. A stop, reset or a much
 * faster car reaches the end of its leash: seek to the boundary and wait.
 * The last and the lower turns are choreographed in distance, not time. */
export class Companion {
  readonly film:LapGhost
  time=0
  rate=1
  distance=6
  lateral=1.53
  constructor(car:Car){
    this.film=authoredRun(car)
    this.time=this.at(this.distance)
  }
  private at(distance:number){return -(this.film.delta(clamp(distance,0,descentLength),0)??0)}
  step(dt:number,p:Pick<Racer,'distance'|'lateral'|'speed'>){
    const d=clamp(p.distance,0,descentLength),gap=this.distance-d
    const side=smooth(d,greetingAt-100,greetingAt),corner=1-smooth(Math.abs(d-lowerHairpin),32,96)
    const link=Math.max(side,corner)
    const target=18+2*Math.sin(.007*d)
    this.rate=clamp(1+(target-gap)*.017,.85,1.15)
    const free=this.time+this.rate*dt
    const station=clamp(free,this.at(d-ghostTrail),this.at(d+ghostLead))
    const clearRoof=6+10*smooth(d,0,58)
    const leading=clamp(station,this.at(d+clearRoof),this.at(d+21))
    const ideal=leading+(this.at(d-2.2*smooth(d,greetingAt+104,greetingAt+208))-leading)*link
    this.time=clamp(ideal,0,this.film.duration!)
    const sample=this.film.sample(this.time)!
    this.distance=sample.distance
    // On the single-lane deck the companion becomes light, with no contact.
    const opposite=side?1:-1
    const wing=(.86+.67*(1-smooth(d,0,26)))*smooth(Math.abs(this.distance-bridge),20,66)
    const beside=clamp(p.lateral+opposite*3.21,-2.56,2.56)
    this.lateral=T.MathUtils.lerp(sample.lateral+wing,beside,link)
  }
}

const answers:SceneCueName[]=['horn-logi','horn-eyrun','horn-tractor','horn-tractor','horn-tractor','horn-siggi',
  'horn-halla','horn-kristjanG','horn','horn-oskar','horn']
export class Greeting {
  age=-1
  reply=-1
  next=0
  get open(){return this.age>=0&&this.age<3&&this.reply<0}
  step(dt:number,d:number,kvitta:boolean,call:(cue:SceneCueName)=>void){
    if(this.age<0&&d>=greetingAt)this.age=0
    if(this.age<0)return
    if(this.open&&kvitta)this.reply=0
    if(this.reply>=0){
      while(this.next<answers.length&&this.reply>=this.next*.22)call(answers[this.next++])
      this.reply+=dt
    }
    this.age+=dt
  }
}

export class AuroraRun {
  readonly race:Race
  readonly clock:RaceClock
  readonly friend:Companion
  readonly hello=new Greeting()
  readonly drift=new CircuitDrift()
  bend=-1
  joined=false
  approaching=false
  reveal=-1
  heard=0
  lifts=false
  constructor(ctx:Pick<FieldContext,'car'|'tune'|'driverHero'>){
    this.race=rollingStart(new Race(road624,ctx.car,ctx.tune(ctx.car),false,'rookie',0,true,
      undefined,undefined,false,undefined,ctx.driverHero?.()),8)
    this.clock=new RaceClock(this.race)
    this.friend=new Companion(ctx.car)
  }
  step(dt:number,input:StoryInput,call:(cue:SceneCueName)=>void,say:(line:Line)=>void){
    const race=this.race,p=race.player
    // The family assist already corners safely. A gentle nudge toward the
    // wake while the wheel is centred lets throttle-only riders use the
    // same charged exits as the driver who steers into it.
    const steerTo=road624.at(p.distance+p.speed*.13).curvature
    const clearSpace=.96*(1-smooth(Math.abs(p.distance-lowerHairpin),38,120))-.96*smooth(p.distance,greetingAt-160,greetingAt)
    const correction=.29*(ribbonAt(p.distance+p.speed*.2)+clearSpace-p.lateral)-.1*p.sideSpeed
    const guide=clamp(.022*steerTo*p.speed*p.speed+correction,-.61,.61)
    const aim=Math.abs(input.steer)<.075&&!input.handbrake?{...input,steer:guide}:input
    this.clock.advance(dt,aim,(tick,drive)=>{
      this.friend.step(tick,p)
      const bend=road624.at(p.distance).curvature
      const on=Math.abs(p.lateral-ribbonAt(p.distance))<1.04
      const steer=Math.abs(drive.steer)>.1?drive.steer:p.steer
      this.drift.update(race,tick,{...drive,steer},on?bend:0,false,on?1:0)
    })
    const d=p.distance
    if(d>=calls[this.heard]?.at)say(calls[this.heard++].line)
    if(this.bend<0&&d>=lowerHairpin-15)this.bend=0
    if(this.bend>=0)this.bend+=dt
    this.approaching||=d>=bridge-120
    if(!this.joined&&d>=bridge)this.joined=true
    if(this.reveal<0&&d>=bridge+32)this.reveal=0
    if(this.reveal>=0)this.reveal+=dt
    this.hello.step(dt,d,!!input.kvitta,call)
    if(!this.lifts&&d>=descentLength-17){this.lifts=true;call('ghost-home')}
  }
}

function procession(ctx:FieldContext){
  const fleet=cupRoster.map((id,i)=>{
    const model=raceCar(id),lights=stringLights(model,i)
    ctx.prepareVehicle?.(model)
    ctx.root.add(model.root)
    model.root.visible=false
    return {model,lights,entry:bridge+28+(i<4?i*14:70+(i-4)*192),slot:i}
  })
  return (d:number,t:number,dt:number,speed:number)=>{
    for(const {model,lights,entry,slot} of fleet){
      const q=d-entry
      model.root.visible=q>=0
      if(q<0)continue
      const at=road624.at(d-10-7.9*slot),side=(slot%2?1:-1)*(.95+4.8*(1-smooth(q,0,38)))
      const yaw=Math.atan2(at.forward.x,-at.forward.z)
      model.root.position.copy(at.position).addScaledVector(at.right,side)
      model.root.position.y=ctx.ground(model.root.position.x,model.root.position.z)+.02
      model.root.rotation.set(Math.asin(at.forward.y),-yaw+side*.075*(1-smooth(q,0,38)),0,'YXZ')
      model.update(dt,speed,0,false,false,ctx.motion)
      lights.time.value=t
    }
  }
}

// The normal gas tubes take two seconds to strike. At racing speed the
// axle crosses the entire deck in a fraction of one. A travelling spark
// follows the two cars over the existing nine-colour tubes as they wake.
function crossing(ctx:FieldContext){
  const chase=new Glows(18,'Áin · tíunda ljósið')
  const rail=bridgeColors.map((colour,i)=>{
    const {position,right}=road624.at(bridge+i-4)
    const bulbs=[-1,1].map(side=>{
      const p=position.clone().addScaledVector(right,side*1.92)
      return chase.add(colour,.74,.009,p.x,p.y+(i===0||i===8?.96:1.16),p.z,0,.44)
    })
    return {bulbs,d:bridge+i-4}
  })
  ctx.root.add(chase.mesh)
  return (driver:number,ghost:number)=>{
    chase.mesh.visible=driver>=bridge-120&&driver<bridge+15
    if(chase.mesh.visible)for(const {d,bulbs} of rail){
      const rise=smooth(driver-bridge,-120+5*(d-bridge+4),-100+5*(d-bridge+4))
      const glow=rise*(1.7+1.2*smooth(ghost-d,-11,-1))*(1-smooth(driver-d,4,11))
      for(const bulb of bulbs)chase.dim(bulb,glow)
    }
  }
}

export function auroraField(ctx:FieldContext){
  const drive=new AuroraRun(ctx),{race,friend,hello,clock}=drive,p=race.player
  // Clone the dry shell before fitting the family crown and roof lamps.
  const driver=makeVehicle(ctx.car,ctx.tune(ctx.car)),shell=auroraCar(ctx.car,ctx.tune(ctx.car),driver)
  const dress=stageDress(driver,4),spark=crossing(ctx),strip=silk(),spray=makeSpray(road624,ctx.light,ctx.motion,undefined,ctx.winter)
  const convoy=procession(ctx),beam=dippedBeams(ctx,driver),flare=new Glows(2),panel=racePanel(ctx)
  const heads=[-1,1].map(s=>flare.add(0xffebc0,1.9,.001,s*driver.lamps.front[0],driver.lamps.front[1],driver.lamps.front[2]-.06))
  driver.root.add(flare.mesh)
  ctx.prepareVehicle?.(driver)
  ctx.root.add(driver.root,shell.root,strip.mesh,spray.root)
  neon.show({...allNeon('on'),bridge:'off'},true)
  const view=makeView(),camera=framing('rally')
  const horn=ctx.hud.ownerDocument?.createElement('div')
  if(horn){
    horn.style.cssText='position:absolute;left:47%;bottom:16%;width:6%;pointer-events:none'
    horn.innerHTML='<svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="36" fill="#062d39" stroke="#94ffda" stroke-width="3"/><path d="M16 34H28L45 22V58L28 46H16Z M53 31Q63 40 53 49M60 23Q77 40 60 57" stroke="#fffbd0" stroke-width="4" stroke-linejoin="round" fill="none"/></svg>'
    horn.hidden=true;ctx.hud.append(horn)
  }
  for(const cue of [...answers,'ghost-home' as const])ctx.prepareCue?.(cue)
  let done=false,rails=false,striking=false,radio:ReturnType<typeof transmission>|undefined,began=0,bearing=NaN,after=-1
  function finish(won:boolean){
    if(done)return
    done=true
    if(won)finishRung(1,true)
    radio?.stop()
    ctx.end(road624.title)
  }
  function update(dt:number,input:Drive){
    if(done)return
    if(after<0){
      drive.step(dt,input,c=>ctx.sceneCue?.(c),line=>{
        radio?.stop()
        radio=transmission(ctx,[line],line.hold!+.48);began=clock.age
      })
      if(drive.approaching&&!striking){
        striking=true
        neon.show(allNeon('on'),true)
      }
      if(!rails&&p.distance>=bridge){
        rails=true
        if(bridgeReady(neon.lit))neon.light('bridge')
        ctx.neonCue?.('spark','bridge')
      }
      if(clock.skipping>=1){finish(false);return}
      if(p.finished!==null)after=0
    }else if((after+=dt)>=3.1){finish(true);return}
    const d=p.distance,road=road624.at(d),yaw=Math.atan2(road.forward.x,-road.forward.z)
    const at=driver.root.position.copy(road.position).addScaledVector(road.right,p.lateral)
    at.y+=.013
    driver.root.rotation.set(0,-yaw-p.yaw,0,'YXZ')
    driver.update(dt,p.speed,p.steer,p.brake,p.boost,ctx.motion,fitRoadContact(driver.root,road624,road,p))
    dress.frame(clock.age)
    beam({x:at.x,z:at.z,yaw})
    const delta=yaw-bearing
    bearing=!Number.isFinite(bearing)?yaw:bearing+Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*8))
    chaseView({x:at.x,z:at.z,h:at.y,bearing,speed:p.speed,motion:ctx.motion},camera,ctx.ground,view)
    view.eye.y+=.85
    const shift=friend.lateral-friend.film.sample(friend.time)!.lateral
    shell.ghost.update(friend.film,friend.time,dt,d,p.lateral-shift)
    const lead=road624.at(friend.distance)
    shell.root.position.addScaledVector(lead.right,shift)
    const rise=liftOff(d)+Math.max(0,after)
    shell.root.position.y+=rise*rise*1.9
    shell.root.position.addScaledVector(lead.forward,Math.max(0,after)*9)
    shell.root.rotateX(.22*rise)
    const stillHere=1-smooth(rise,3.1,4)
    shell.shine(clock.age+Math.max(0,after),stillHere,.88*stillHere,hello.age)
    ribbon(clock.age,friend.distance,strip,1-smooth(d,greetingAt-115,greetingAt))
    convoy(d,clock.age,dt,p.speed)
    spark(d,friend.distance)
    if(drive.bend>=0&&drive.bend<2&&ctx.motion!==false){
      // Follow the outside shoulder from inside the line of chevrons.
      const facing=road624.at(d+10.5),outside=-Math.sign(road624.at(lowerHairpin).curvature)
      view.eye.copy(facing.position).addScaledVector(facing.right,outside*3.16)
      view.eye.y=Math.max(facing.position.y+.94,ctx.ground(view.eye.x,view.eye.z)+.54)
      view.aim.copy(at).lerp(shell.root.position,.5);view.aim.y+=.65;view.fov=49
    }
    if(drive.reveal>=0&&drive.reveal<2.3&&ctx.motion!==false){
      // Pull the first four pairs of headlamps out of the valley behind
      // us. Hold the nose of the Mazda in the lower third throughout.
      const turns=road624.at(d-13)
      view.eye.copy(at).addScaledVector(road.forward,8.6).addScaledVector(road.right,2.9)
      view.eye.y+=3.28
      view.aim.copy(turns.position);view.aim.y+=.7;view.fov=47
    }
    if(hello.age>=0&&hello.age<2.26){
      const retreat=smooth(hello.age,0,2.26)
      view.eye.copy(shell.root.position).addScaledVector(lead.forward,3.68+.72*retreat).addScaledVector(lead.right,-1.64)
      view.eye.y+=1.49
      view.aim.copy(shell.root.position).addScaledVector(lead.forward,.26).addScaledVector(lead.right,-1.27)
      view.aim.y+=1.05;view.fov=36
    }else if(after>=0){
      // Stay on the seaward side of the gantry. Tilt with the climb so
      // the car clears the crossbar before it fades into the aurora.
      const tilt=smooth(after,.23,1.91)
      view.eye.copy(at).addScaledVector(road.right,-10.6).addScaledVector(road.forward,5.7)
      view.eye.y+=1.64
      view.aim.copy(at).lerp(shell.root.position,.38+.62*tilt);view.aim.y+=.86;view.fov=49-14*tilt
    }
    if(horn){horn.hidden=!hello.open;horn.style.transform='scale('+(1+.12*Math.sin(hello.age*11))+')'}
    for(const n of heads)flare.dim(n,hello.reply>=0&&hello.reply<.72?2.4:0)
    if(after>=0)panel.remove()
    else panel.show(Math.max(0,Math.round(descentLength-d))+' m',clock.skipping)
    spray.update(dt,race,ctx.motion,[driver],[driver],race.impactKind)
    ctx.engine?.(dt,race)
    ctx.draw(view.eye,view.aim,view.fov,dt,driver,p.speed)
    radio?.at(clock.age-began,view.eye)
  }
  return {phase:'drive',drive,update,advance(){if(after>=0)finish(true)},
    dispose(){done=true;radio?.stop();neon.show();panel.remove();horn?.remove()}}
}
export const auroraDrive:SagaDrive={car:'cx30',light:'aurora',winter:true,track:road624,title:()=>tr('Road 624','Vegur 624'),errand:()=>tr('Drive down the road after Brekkuskotta','Keyrið niður veginn á eftir Brekkuskottu'),build:auroraField}
