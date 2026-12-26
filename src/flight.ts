import { MathUtils } from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { FlightPlay } from './flight-play'
import { landing, runway, type FlightId } from './flight-routes'
import { flightCue, flightPanel } from './flight-hud'
import { FlightCraft } from './flight-craft'
import { makeFlightWorld } from './flight-world'
import { FlightCamera } from './flight-world-camera'
import { plateNames } from './plates'
import { Shadows } from './shadows'
import { FlightVoice } from './flight-voice'
import { flightSummary, heliCues } from './flight-heli-cues'
import { storyVoiceClips } from './story-voices'
import { flightCrash } from './flight-crash'
import { tidy } from './meadow-tidy'
import { headlightsOff } from './vehicle-light'
import { rideGuide } from './way-ride'
import { farewell } from './closing'

/** The one switch of crashing on purpose: false takes the button and all of it out of the flights. */
const crashing=true

export class Flight implements FieldMode {
  readonly play:FlightPlay
  private readonly model:FlightCraft
  private readonly camera=new FlightCamera()
  private readonly hud
  private readonly world
  private readonly guide
  private time=0
  private ended=false
  private readonly follow
  // The heli's cue director (spec heli 9) and the wall clock of the last update.
  readonly voice?:FlightVoice
  private stepped=0
  /** Seconds left of a bag's fall and the way back behind the plane, or of a landing: plain cuts, no curtain of the kit's over them. */
  private dropping=0
  /** The helicopter comes home to short grass, the others to a bare strip: no tussock and no bush stands between the lens and the family at the end. */
  private readonly lawn:readonly (()=>void)[]
  /** Hold the button above the dial: five crashes, four ways out (src/flight-crash.ts). */
  readonly crash

  constructor(private readonly ctx:FieldContext,resume:boolean,readonly kind:FlightId){
    this.play=new FlightPlay(kind,ctx.ground,resume,ctx.chime)
    if(kind==='heli') {
      this.voice=new FlightVoice(heliCues,id=>storyVoiceClips[id]?.duration)
      if(resume && this.play.phase==='drive')this.voice.repeat()
    }
    this.model=new FlightCraft(kind,ctx.driverHero?.()??'aron',plateNames[ctx.car.id])
    ctx.root.add(this.model.root)
    const home=this.play.goals.at(-1)!
    this.lawn=kind==='heli'?[tidy.keep(home.x,home.z,34)]:[0,1,2,3,4,5,6,7].map(i=>{const {x,z}=runway.at(landing.touch+i*12);return tidy.keep(x,z,11,0)})
    Shadows.prepare(this.model.root)
    this.follow=ctx.prepareCraft?.(this.model.root)
    this.world=makeFlightWorld(ctx,this.play,this.model.root)
    this.hud=flightPanel(ctx,this.play,this.voice)
    // The dial alone: the rings show the way.
    this.guide=rideGuide(ctx,kind==='heli'?'heli':'plane',false)
    const {play,model}=this
    this.crash=flightCrash(ctx,{craft:model.root,kind,get x(){return play.x},get y(){return play.y},get z(){return play.z},get yaw(){return play.yaw},
      get pitch(){return play.pitch},get bank(){return play.bank},get speed(){return play.speed},get height(){return play.height}})
    this.draw(0)
  }
  get phase(){return this.play.phase}
  /** The story borrows the flight for a scene of its own (ghost-clues.ts), and a crash is one as well. */
  private lent=false
  get sagaBusy(){return this.lent||this.crash.busy}
  set sagaBusy(busy:boolean){this.lent=busy}
  get score(){return this.play.score}
  get hostIndex(){
    const {voice,play}=this
    if(!voice || play.phase==='intro')return play.hostIndex??0
    if(play.phase==='outro')return 0
    return voice.index
  }
  get hasFollowingLine(){return this.play.hasFollowingLine}

  private draw(dt:number){
    const {ctx,model,play,camera}=this
    this.time+=dt
    const {action}=play.goal
    this.dropping=action==='approach'||action==='land'||action==='mail'&&(play.canAct||play.queued||play.progress>0)?.6:Math.max(0,this.dropping-dt)
    if(this.dropping)ctx.kit?.filming()
    model.root.position.set(play.x,play.y,play.z)
    model.root.rotation.set(play.pitch,-play.yaw,-play.bank,'YXZ')
    const cues=model.update(this.time,play.speed,MathUtils.smoothstep(play.height,0,2),ctx.driverHero?.()??'aron',play)
    for(const cue of cues??[])ctx.flightCue?.(cue)
    this.follow?.(play.x,play.z)
    this.world(this.time,dt)
    camera.update(play,ctx.ground,dt,ctx.motion!==false)
    this.hud.update()
    this.guide.update(dt,{x:play.x,y:play.y,z:play.z,yaw:play.yaw,speed:play.speed,height:play.height,pitch:play.pitch,roll:play.bank,
      boost:play.boost,boosting:play.boost>.08},undefined,play.phase==='drive'&&action!=='land')
    ctx.draw(camera.eye,camera.aim,this.crash.lens(camera.eye,camera.aim,camera.lens),dt,undefined,play.speed)
  }
  private finish(){
    if(this.phase==='done'&&!this.ended){
      this.ended=true
      // They dance outside now.
      this.model.leave()
      // UNLOCK: heli
      this.ctx.end(flightSummary(this.kind),this.score)
    }
  }
  private parted=false
  advance(){
    if(this.ended)return
    this.play.advance()
    this.finish()
  }
  update(dt:number,input:Drive & {helper?:boolean}){
    if(this.ended)return
    const {play,ctx}=this
    // Only high in the air, and never beside the key of a job: one thing at a time.
    if(this.crash.update(dt,input,crashing&&play.phase==='drive'&&play.target>0&&play.height>6&&play.goal.action!=='land'&&!play.progress&&flightCue(play)!=='press'))return
    play.update(dt,{...input,handbrake:false})
    if(this.voice) {
      const now=performance.now()
      if(input.reset || this.stepped && now-this.stepped>20000)this.voice.repeat()
      this.stepped=now
      this.voice.step(dt,play,input.throttle)
    }
    if(play.phase==='outro'&&!this.parted){this.parted=true;farewell(ctx.kit,{id:`host-${this.kind}-outro-1`,line:play.line})}
    this.finish()
    if(this.ended)return
    this.draw(dt)
    ctx.motor?.(dt,play.speed,MathUtils.clamp(play.rotor,0,1),false,0,play.boost>.08)
  }
  dispose(){this.ended=true;if(this.kind==='heli')headlightsOff();for(const back of this.lawn)back();this.crash.dispose();this.hud.dispose();this.guide.dispose()}
}
