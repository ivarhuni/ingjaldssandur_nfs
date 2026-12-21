import { MathUtils } from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { FlightPlay } from './flight-play'
import { flightTitle, type FlightId } from './flight-routes'
import { flightPanel } from './flight-hud'
import { FlightCraft } from './flight-craft'
import { makeFlightWorld } from './flight-world'
import { FlightCamera } from './flight-world-camera'
import { plateNames } from './plates'
import { Shadows } from './shadows'
import { FlightVoice } from './flight-voice'
import { heliCues, heliSummary } from './flight-heli-cues'
import { storyVoiceClips } from './story-voices'

export class Flight implements FieldMode {
  readonly play:FlightPlay
  private readonly model:FlightCraft
  private readonly camera=new FlightCamera()
  private readonly hud
  private readonly world
  private time=0
  private ended=false
  private readonly follow
  // The heli's cue director (spec heli 9) and the wall clock of the last update.
  readonly voice?:FlightVoice
  private stepped=0

  constructor(private readonly ctx:FieldContext,resume:boolean,confirm:()=>string,readonly kind:FlightId){
    this.play=new FlightPlay(kind,ctx.ground,resume,ctx.chime)
    if(kind==='heli') {
      this.voice=new FlightVoice(heliCues,id=>storyVoiceClips[id]?.duration)
      if(resume && this.play.phase==='drive')this.voice.repeat()
    }
    this.model=new FlightCraft(kind,ctx.driverHero?.()??'aron',plateNames[ctx.car.id])
    ctx.root.add(this.model.root)
    Shadows.prepare(this.model.root)
    this.follow=ctx.prepareCraft?.(this.model.root)
    this.world=makeFlightWorld(ctx,this.play,this.model.root)
    this.hud=flightPanel(ctx,this.play,confirm,()=>this.advance(),this.voice)
    this.draw(0)
  }
  get phase(){return this.play.phase}
  get score(){return this.play.score}
  get hostIndex(){
    const {voice,play}=this
    if(!voice || play.phase==='intro')return play.hostIndex??0
    if(play.phase==='outro')return heliCues[voice.index]?.kind==='outro'?0:-1
    return voice.index
  }
  get hasFollowingLine(){return this.play.hasFollowingLine}

  private draw(dt:number){
    const {ctx,model,play,camera}=this
    this.time+=dt
    model.root.position.set(play.x,play.y,play.z)
    model.root.rotation.set(play.pitch,-play.yaw,-play.bank,'YXZ')
    const cues=model.update(this.time,play.speed,MathUtils.smoothstep(play.height,0,2),ctx.driverHero?.()??'aron',play)
    for(const cue of cues??[])ctx.flightCue?.(cue)
    this.follow?.(play.x,play.z)
    this.world(this.time,dt)
    camera.update(play,ctx.ground,dt,ctx.motion!==false)
    this.hud.update()
    ctx.draw(camera.eye,camera.aim,camera.fov,dt,undefined,play.speed)
  }
  private finish(){
    if(this.phase==='done'&&!this.ended){
      this.ended=true
      // UNLOCK: heli
      this.ctx.end(this.kind==='heli'?heliSummary():flightTitle(this.kind),this.score)
    }
  }
  advance(){
    if(this.ended)return
    this.play.advance()
    this.finish()
  }
  update(dt:number,input:Drive & {helper?:boolean}){
    if(this.ended)return
    const {play,ctx}=this
    play.update(dt,input)
    if(this.voice) {
      const now=performance.now()
      if(input.reset || this.stepped && now-this.stepped>20000)this.voice.repeat()
      this.stepped=now
      this.voice.step(dt,play,input.throttle)
    }
    this.finish()
    if(this.ended)return
    this.draw(dt)
    ctx.motor?.(dt,play.speed,MathUtils.clamp(play.rotor,0,1),false,0,play.boost>.08)
  }
  dispose(){this.ended=true;this.hud.dispose()}
}
