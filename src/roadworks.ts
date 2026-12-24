import * as T from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive, VehicleModel } from './types'
import { cars, makeTune } from './cars'
import { makeVehicle } from './vehicle'
import { withPlate } from './plates'
import { Shadows } from './shadows'
import { doneStations, holeStations, parkHeading, parkStations, roadMachines, RoadworksPlay, roverSpot, stripStart, verge,
  type PlayEvent } from './roadworks-play'
import { RoadworksSite } from './roadworks-site'
import { makeRoadMachine, type Pose } from './roadworks-machines'
import { WorkBoard, WorldGlyph } from './roadworks-board'
import { CueDirector } from './roadworks-voice'
import { bettyFigure, CabCrew, foreman, type Foreman } from './roadworks-crew'
import type { HornVoice } from './story-horn'
import './roadworks.css'
import { rideGuide } from './way-ride'

export { readRoadworks, roadworksTitle } from './roadworks-play'
export { roadMachineIcon, roadworksResult } from './roadworks-board'

type Spot={station:number,lateral:number,heading:number}
type Mover={from:Spot,to:Spot,t:number,heading:number}
const smooth=T.MathUtils.smoothstep
const clamp=(v:number,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v))
const turn=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const moveSeconds=5.5
// The done-row faces the road; the first machine done takes the far slot.
const doneHeading=1.2
const answerVoices:HornVoice[]=['tractor','car','tractor','car','tractor']
const scale=[523.25,587.33,659.25,783.99,880,1046.5,1174.66,1318.51]

export class Roadworks implements FieldMode {
  readonly play:RoadworksPlay
  readonly voice=new CueDirector()
  private readonly machines
  private readonly site
  private readonly board
  private readonly dial
  private readonly glyph=new WorldGlyph()
  private readonly crew
  private readonly crewMates:Foreman[]
  private readonly betty
  private readonly rover:VehicleModel
  private readonly diesel=cars.find(c=>c.id==='massey-max')
  private readonly dieselTune=this.diesel&&makeTune(this.diesel)
  private readonly frame
  private readonly spots:Spot[]
  private readonly speeds:number[]
  private readonly movers:(Mover|undefined)[]
  private readonly answers=new Array(5).fill(-1)
  private readonly eye=new T.Vector3()
  private readonly aim=new T.Vector3()
  private readonly wantEye=new T.Vector3()
  private readonly wantAim=new T.Vector3()
  private readonly tmp=new T.Vector3()
  private readonly tip=new T.Vector3()
  private shot=''
  private shotTime=0
  private snap=true
  private kick=0
  private kickTime=0
  private rev=0
  private shake=0
  private roverAt=roverSpot.station
  private roverSpeed=0
  private roverTime=-1
  private ended=false
  private time=0

  constructor(private readonly ctx:FieldContext,resume:boolean,_confirm:()=>string){
    this.play=new RoadworksPlay(resume)
    const play=this.play
    this.site=new RoadworksSite(ctx,play)
    this.machines=roadMachines.map(m=>makeRoadMachine(m.kind))
    for(const machine of this.machines) {
      Shadows.prepare(machine.root)
      ctx.root.add(machine.root)
    }
    this.frame=ctx.track.at(play.station)
    this.spots=roadMachines.map((_,i)=>this.restSpot(i))
    this.speeds=roadMachines.map(()=>0)
    this.movers=roadMachines.map(()=>undefined)
    this.crew=new CabCrew(()=>ctx.driverHero?.()??'aron')
    this.crewMates=(['gummi','mummi'] as const).map((who,i)=>{
      const f=foreman(who)
      this.site.point(parkStations[0]+2.4+i*1.6,verge-2.6-i*.9,f.root.position)
      const {forward,right}=ctx.track.at(parkStations[0])
      // Facing the work: down the road and toward it.
      const dx=forward.x*.6+right.x*.8, dz=forward.z*.6+right.z*.8
      f.root.rotation.y=Math.atan2(-dx,-dz)
      ctx.root.add(f.root)
      return f
    })
    // Bettý's Land Rover waits beyond the tape, lamps on, facing the site.
    const rover=cars.find(c=>c.id==='rover')??ctx.car
    this.rover=withPlate('rover','Bettý',()=>makeVehicle(rover,makeTune(rover)))
    ctx.prepareVehicle?.(this.rover)
    Shadows.prepare(this.rover.root)
    this.betty=bettyFigure(this.rover.root)
    ctx.root.add(this.rover.root)
    ctx.root.add(this.glyph.sprite)
    this.board=new WorkBoard(ctx)
    this.dial=rideGuide(ctx,'digger',false)
    if(play.mode==='open')this.voice.open()
    else this.voice.hush()
    this.draw(0,true)
  }
  get phase(){return this.play.phase}
  // The main loop offers this cue to the mixer; Adda Langamma's are on the radio.
  get cueIndex(){return this.voice.index}
  get calling(){return this.voice.calling}
  advance(){if(!this.ended)this.play.advance()}

  // Where a machine stands when it is not the one working.
  private restSpot(i:number):Spot {
    const play=this.play
    const finished=i<play.step||play.mode==='finale'||play.phase==='done'
    if(finished&&i<doneStations.length)return {station:doneStations[i],lateral:verge,heading:doneHeading}
    return {station:parkStations[i],lateral:verge,heading:roadMachines[i].facing>0?parkHeading:Math.PI+parkHeading}
  }
  private placeMachine(i:number,s:Spot) {
    const {ctx,frame}=this
    ctx.track.at(s.station,frame)
    const {position,forward,right}=frame
    position.addScaledVector(right,s.lateral)
    const c=Math.cos(s.heading),n=Math.sin(s.heading)
    const dx=forward.x*c+right.x*n,dz=forward.z*c+right.z*n
    const {x,z}=position
    const h=ctx.ground(x,z)
    const yaw=Math.atan2(dx,-dz)
    const pitch=Math.atan2(ctx.ground(x+dx*1.85,z+dz*1.85)-ctx.ground(x-dx*1.85,z-dz*1.85),3.7)
    const bank=Math.atan2(ctx.ground(x-dz,z+dx)-ctx.ground(x+dz,z-dx),2)
    const root=this.machines[i].root
    root.position.set(x,h+.02,z)
    root.rotation.set(pitch,-yaw,bank,'YXZ')
  }
  private hear(e:PlayEvent) {
    const {play,ctx,site}=this
    this.voice.hear(e,play)
    site.hear(e,play)
    const kit=ctx.works?.()
    const pan=.3, distance=8
    switch(e.kind) {
      case 'bite':ctx.impact?.('crash',.45,{pan,distance});ctx.townSound?.('solid',.6,pan);this.bump(.05);return
      case 'slam':ctx.impact?.('crash',.7,{pan,distance});ctx.townSound?.('solid',.9,pan);this.bump(.07);return
      case 'shatter':ctx.impact?.('boom',1,{pan,distance});ctx.townSound?.('break',1,pan);this.bump(.1);return
      case 'plant':case 'bed-slam':case 'blade':
        ctx.impact?.('landing',.55,{pan:0,distance});kit?.hit('clank',.8);this.bump(.05);return
      case 'lock':kit?.hit('clank',1);return
      case 'scoop':kit?.hit('suck',.7);return
      case 'fling':kit?.hit('splash',.4+.6*(e.value??1));return
      case 'shake':this.shake=.35;kit?.hit('rattle',.8);return
      case 'shove':ctx.impact?.('landing',.4,{pan:0,distance:6});this.bump(.05);return
      case 'boulder':ctx.townSound?.('topple',.7,pan);ctx.impact?.('landing',.45,{pan,distance});return
      case 'bump':
        ctx.chime?.(scale[e.value??0]);ctx.impact?.('landing',.3,{pan:0,distance:5});this.bump(.04);return
      case 'spot':if(!play.spec.pass)ctx.chime?.([587,698,880][e.spot??0]);return
      case 'machine':ctx.trick?.(e.strong?1:0,.8,0);return
      case 'rev':this.rev=.5;return
      case 'snap':kit?.hit('snap',1);ctx.trick?.(2,.9,0);return
      case 'rover':this.roverTime=0;return
      case 'answer':this.answer(e.value??0);return
      case 'all-answer':for(let i=0;i<5;i++)this.answer(i);return
      case 'sticker':ctx.chime?.(scale[2+(e.value??0)]);kit?.hit('thunk',.6);return
      case 'end':this.finish();return
    }
  }
  private answer(i:number) {
    this.answers[i]=0
    this.ctx.horn?.(answerVoices[i])
  }
  private bump(size:number){this.kick=Math.max(this.kick,size);this.kickTime=0}
  private finish() {
    if(this.ended)return
    this.ended=true
    // UNLOCK: roadworks
    this.ctx.end('',popcount(this.play.gold))
  }

  update(dt:number,input:Drive){
    if(this.ended)return
    const {play,board}=this
    // While Adda Langamma is on the radio, Kvitta answers her instead of honking.
    const kvitta=!!(input as Drive&{kvitta?:boolean}).kvitta&&!this.voice.calling
    const controls=board.controls(input)
    // Remember where each machine stood, for the drive to the done-row.
    const before=play.step
    this.spots[before]=this.current()
    play.update(dt,{throttle:controls.throttle,steer:controls.steer,press:controls.press,held:controls.held,kvitta})
    if(kvitta)this.voice.horn()
    for(const e of play.events) {
      if(e.kind==='machine'&&e.step<doneStations.length) {
        const i=e.step
        this.movers[i]={from:{...this.spots[i]},to:{station:doneStations[i],lateral:verge,heading:doneHeading},t:0,heading:this.spots[i].heading}
      }
      this.hear(e)
    }
    const busy=play.work>0&&play.work<1||play.charging||play.pouring>=0&&play.pouring<1
    this.voice.update(dt,busy,play.wants!=='none')
    this.draw(dt,false,controls.throttle)
  }
  private current():Spot {
    const play=this.play
    if(play.finale)return {station:play.finale.station,lateral:0,heading:0}
    return {station:play.station,lateral:play.lateral,heading:play.heading}
  }

  private draw(real:number,first=false,throttle=0) {
    const {play,ctx,site}=this
    const dt=real*play.timeScale
    this.time+=dt
    const step=play.step, finale=!!play.finale
    // The fleet: one at work, the rest parked, driving to or standing in the done-row.
    for(let i=0;i<this.machines.length;i++) {
      const m=this.machines[i]
      let s:Spot, speed=0
      const pose:Partial<Pose>={}
      if(i===step&&(!finale||i===5)) {
        s=this.current()
        speed=finale?play.finale!.speed:play.speed
        pose.active=true
        this.workPose(pose)
      } else if(this.movers[i]) {
        const mv=this.movers[i]!
        mv.t+=dt
        const u=clamp(mv.t/moveSeconds)
        const ls=smooth(u,0,.45),ss=smooth(u,.12,.9)
        const station=mv.from.station+(mv.to.station-mv.from.station)*ss
        const lateral=mv.from.lateral+(mv.to.lateral-mv.from.lateral)*ls
        const prev=this.spots[i]
        const ds=station-prev.station,dl=lateral-prev.lateral
        if(Math.hypot(ds,dl)>1e-4)mv.heading+=turn(Math.atan2(dl,ds)-mv.heading)*(1-Math.exp(-dt*5))
        const settle=smooth(u,.82,1)
        s={station,lateral,heading:mv.heading+turn(mv.to.heading-mv.heading)*settle}
        speed=dt>0?Math.hypot(ds,dl)/dt:0
        pose.active=u<1
        if(u>=1)this.movers[i]=undefined
      } else s=this.restSpot(i)
      if(this.answers[i]>=0) {
        this.answers[i]+=dt
        pose.answer=this.answers[i]/1.4
        pose.active=true
        if(this.answers[i]>1.4)this.answers[i]=-1
      }
      if(i!==step||finale&&i!==5)this.spots[i]=s
      this.placeMachine(i,s)
      this.speeds[i]=speed
      const work=i===step?this.toolWork():0
      m.update(dt,speed,i===step?play.steer:0,work,i===step?play.load:1,pose)
    }
    // The heroes ride in the working machine's cab.
    const working=this.machines[finale?5:step]
    if(working.cab)this.crew.board(working.cab)
    const facing=play.spec.facing
    this.crew.update(dt,facing<0?.9:play.mode==='tool'?.25:0)
    for(const [i,f] of this.crewMates.entries()) {
      const speaking=this.voice.cue?.speaker===(i?'brodir':'gummi')
      f.update(dt,speaking?1:0)
    }
    this.betty.update(this.time,this.roverTime>=0?1:0)
    this.roverDrive(dt)
    site.update(dt,play)
    site.flow(dt,play,this.tailPoint())
    // The button over the tool whenever the button is what is wanted.
    const wants=play.wants
    const at=wants==='tool'||wants==='hold'?site.point(play.tool,play.lateral,this.tmp,play.kind==='hauler'||play.kind==='truck'?2.6:4.2):undefined
    this.glyph.update(dt,ctx.hint?.('item')||'V',at,wants==='hold')
    this.board.update(play,this.voice,dt)
    const here=this.current()
    this.dial.update(real,{x:here.station,z:here.lateral,yaw:here.heading,speed:play.finale?play.finale.speed:play.speed,steer:play.steer,
      impact:this.kick*8},undefined,play.phase==='drive'&&play.mode!=='open'&&play.mode!=='hero')
    this.sound(real,throttle)
    this.camera(real,first)
  }
  // The rig's own cycle for the stroke under way.
  private toolWork() {
    const play=this.play
    if(play.kind==='wheeled') {
      if(play.charging)return .475*play.charge
      return play.work>0?.475+.525*play.work:0
    }
    if(play.kind==='tracked'&&play.spot===1)return 0
    return play.work
  }
  private workPose(pose:Partial<Pose>) {
    const play=this.play
    switch(play.kind) {
      case 'tracked':if(play.spot===1&&play.work>0)pose.slam=play.work;break
      case 'wheeled':
        pose.legs=play.legs
        pose.fill=play.spot===2?1+.5*Math.max(play.charge,play.work>0?1:0):1
        break
      case 'hauler':pose.tilt=play.tilt;pose.reverse=play.speed>.05;break
      case 'truck':
        pose.tilt=play.tilt
        this.shake=Math.max(0,this.shake-1/60)
        pose.shake=this.shake>0?1:0
        break
      case 'dozer':pose.blade=play.blade;break
      case 'roller':pose.shake=play.vibro?1:0;break
    }
  }
  // Where stone or gravel leaves the bed.
  private tailPoint() {
    const play=this.play
    if(play.kind!=='hauler'&&play.kind!=='truck')return
    return this.site.point(play.tool,play.lateral,this.tip,1.1)
  }
  private roverDrive(dt:number) {
    const {rover}=this
    if(this.roverTime>=0) {
      this.roverTime+=dt
      // Over the new gravel, stopping short of the trestle behind the park.
      this.roverSpeed=Math.min(7,this.roverSpeed+3*dt,Math.sqrt(2*3*Math.max(0,this.roverAt-6322)))
      this.roverAt-=this.roverSpeed*dt
      if(this.roverTime>.3&&this.roverTime-dt<=.3||this.roverTime>.8&&this.roverTime-dt<=.8)this.ctx.horn?.('rover')
    }
    const station=this.roverAt
    this.ctx.track.at(station,this.frame)
    const {position,forward,right}=this.frame
    position.addScaledVector(right,roverSpot.lateral)
    position.y=this.ctx.ground(position.x,position.z)
    rover.root.position.copy(position)
    // Facing the site: back down the road.
    rover.root.rotation.set(0,Math.atan2(forward.x,forward.z),0)
    rover.lamps.emission.y=1
    rover.update(dt,this.roverSpeed,0,false,false)
  }
  private sound(dt:number,throttle:number) {
    const {play,ctx}=this
    const finale=!!play.finale
    this.rev=Math.max(0,this.rev-dt)
    const working=play.work>0&&play.work<1||play.charging||play.pouring>=0&&play.pouring<1||play.kind==='truck'&&play.tilt>0&&play.tilt<1&&play.mode==='tool'
    const speed=finale?play.finale!.speed:play.speed
    const power=this.rev>0?1:working?.68:Math.max(.25,throttle)
    const car=this.diesel
    ctx.motor?.(dt,speed,play.phase==='drive'?power:0,false,0,false,car,this.dieselTune)
    const kit=ctx.works?.()
    kit?.update(dt,{speed,tracked:play.kind==='tracked'||play.kind==='dozer',
      whine:working?.4+.6*Math.max(play.work,play.charge,play.tilt):0,
      stone:play.kind==='hauler'&&play.pouring>=0&&play.pouring<1?1:0,
      gravel:play.kind==='truck'&&play.mode==='pass'?clamp(speed/3):0,
      hum:play.kind==='roller'&&play.vibro?1:0})
  }

  // Cameras: the opening crane, the drive camera on the left of the road,
  // push-ins at the tool, the handover hero shot and the finisher.
  private camera(dt:number,first:boolean) {
    const {play,ctx,site,wantEye:eye,wantAim:aim}=this
    const beat=play.finale?.beat
    let shot:string=play.mode, rate=2.2, fov=48
    const me=this.current()
    const at=site.point(me.station,me.lateral,this.tmp)
    if(play.mode==='open') {
      // From 14 m up behind the park down onto the six, settling by 8 s.
      const u=smooth(play.modeTime,2.5,8)
      site.point(parkStations[5]-12,verge-6,eye,14)
      aim.copy(site.point(parkStations[0]+6,-1,this.tip,0))
      const driveEye=site.point(me.station-7,me.lateral-5.5,this.tip,3.8)
      eye.lerp(driveEye,u)
      aim.lerp(at.clone().setY(at.y+1.2),u)
      rate=1.6
    } else if(play.mode==='hero') {
      // A 0.4 s whip-pan up the road to the next machine, then a low hero
      // shot from 7 m off its front quarter on a 40 degree lens.
      // From the road side, ahead of the park, whichever way it faces.
      const s=this.spots[play.step]=this.current()
      site.point(s.station+4.2,s.lateral+6,eye,1.2)
      site.point(s.station,s.lateral,aim,1.6)
      fov=40
      rate=this.shotTime<.4?14:3
      shot='hero'+play.step
    } else if(play.mode==='tool'||play.mode==='pass') {
      const k=play.kind, tool=play.tool, lat=play.lateral
      if(k==='tracked'||k==='wheeled') {
        // The bucket from the left front quarter, the boulder from lower.
        site.point(tool+3.2,lat-6.2,eye,play.spot===1?2.6:3.4)
        site.point(tool,lat+.8,aim,1)
      } else if(k==='hauler') {
        // From behind the tail, past it to the hole.
        site.point(tool+6.2,lat-3.4,eye,2.4)
        site.point(tool-1.5,lat,aim,1.3)
      } else if(k==='truck') {
        // Low behind the tailboard.
        site.point(tool-5.5,lat-2.4,eye,2)
        site.point(tool+2.5,lat,aim,1.2)
      } else {
        // Blade and drum from the low front quarter.
        site.point(tool+5.5,lat-4,eye,1.8)
        site.point(tool-.5,lat,aim,.8)
      }
      rate=play.mode==='tool'?1/.8:2.6
      fov=46
    } else if(play.mode==='finale'||play.phase==='done') {
      if(beat==='F0'||beat==='F1') {
        // Low through the tape at the roller.
        site.point(6411,-1.6,eye,1.4)
        site.point(me.station,0,aim,1.3)
        rate=2.4;fov=44
      } else if(beat==='F2') {
        // The horn party: the row in depth from the right of the road.
        site.point(6398,4.4,eye,2.3)
        site.point(6416,verge,aim,1.5)
        rate=1.8;fov=46
      } else {
        // The crane to 35 m, turning right across Áin to Brekka.
        const u=smooth(play.finale?.beatTime??5,0,4.5)
        site.point(6398,4.4,eye,2.3).lerp(site.point(6372,-14,this.tip,35),u)
        const toward=site.point(6340,140,this.tip,8)
        aim.copy(site.point(6416,verge,new T.Vector3(),1.5)).lerp(toward,u)
        rate=2;fov=50
      }
      shot='finale'+beat
    } else {
      // Driving a leg: 9 m back, 3.8 m up, on the left of the road.
      const back=play.spec.facing<0?-1:1
      const lead=play.spec.ahead*play.spec.facing
      site.point(me.station-7.2*back+lead*.3,me.lateral-5.4,eye,3.8)
      site.point(me.station+lead*.6+3*back,me.lateral,aim,1.2)
      rate=2
    }
    if(shot!==this.shot){this.shot=shot;this.shotTime=0}
    this.shotTime+=dt
    if(first||this.snap){this.eye.copy(eye);this.aim.copy(aim);this.snap=false}
    else {
      const k=1-Math.exp(-dt*rate)
      this.eye.lerp(eye,k)
      this.aim.lerp(aim,k)
    }
    // Keep the lens above the ground.
    this.eye.y=Math.max(this.eye.y,ctx.ground(this.eye.x,this.eye.z)+.9)
    this.kickTime+=dt
    const kick=this.kick*Math.exp(-this.kickTime/.08)*Math.sin(this.kickTime*70)
    if(this.kickTime>.25)this.kick=0
    this.tmp.copy(this.eye).setY(this.eye.y+kick)
    ctx.draw(this.tmp,this.aim,fov,dt,undefined,play.speed)
  }
  dispose(){
    this.ended=true
    this.ctx.works?.()?.silence()
    this.board.dispose()
    this.dial.dispose()
    this.site.dispose()
    // Stage.stop retires every rig and its shared materials with the field.
    for(const model of this.machines)model.root.visible=false
    this.rover.root.visible=false
  }
}
const popcount=(n:number)=>n.toString(2).replaceAll('0','').length
void holeStations;void stripStart
