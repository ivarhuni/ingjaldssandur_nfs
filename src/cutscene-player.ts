import type { VehicleModel } from './types'
import { clamp, eased, matchSeconds, sceneActs, shotIndex, tapEvery, type Cutscene } from './cutscene'
import { blendViews, makeView, shotView, turnView, type View } from './cutscene-camera'
import { noTaps, type SceneSet, type SetBuilder } from './cutscene-set'
import { HoldToSkip, markSeen, readSeen, SeatTap } from './cutscene-seen'
import { lineAt, screenAt, worldTime, type ClipLength, type SceneScreen } from './cutscene-timeline'
import type { CutsceneUi } from './cutscene-ui'
import type { FieldContext } from './field'
import { filmFocus, focusNext } from './focus'
import { chaseView, type Framing } from './story-chase'

/** The voice and the sound bus of a running game. Every part may be absent:
 *  a scene then runs on captions and its own clock. */
export interface SceneAudio {
  /** Seeks and pauses with the scene. */
  frame(t:number,eye:{x:number,y:number,z:number},rightX:number,rightZ:number):void
  /** 80 ms fade; nothing keeps ringing. */
  stop():void
  voice?:{
    play(id:string,onEnd?:()=>void,radio?:boolean):void
    clear():void
    readonly position:number|undefined
    readonly level?:number
  }
}

export interface PlayerOptions {
  framing:Framing
  ui?:CutsceneUi
  audio?:SceneAudio
  clip?:ClipLength
  seen?:boolean
  /** The chapter's own vehicle, when the film hands over to it. */
  own?:VehicleModel
}

export class CutscenePlayer {
  readonly set:SceneSet
  time=0
  done=false
  skipped=false
  private readonly seen:boolean
  private readonly skip:Record<'aron'|'joi',HoldToSkip>
  private readonly taps={aron:new SeatTap(),joi:new SeatTap()}
  private readonly history={aron:[] as number[],joi:[] as number[]}
  private readonly from=makeView()
  private readonly view=makeView()
  private readonly rest=makeView()
  private spoken=-1
  private readonly lines

  constructor(private readonly ctx:FieldContext,readonly scene:Cutscene,build:SetBuilder|SceneSet,private readonly options:PlayerOptions) {
    this.set=typeof build==='function'?build(ctx,scene,options.own):build
    this.seen=options.seen??readSeen().includes(scene.id)
    this.skip={aron:new HoldToSkip(this.seen),joi:new HoldToSkip(this.seen)}
    // Title cards speak their own words without drawing a second caption.
    this.lines=scene.shots.flatMap(s=>{
      const card=s.card
      if(!card?.say||s.lines?.some(l=>l.cue===card.say?.cue))return s.lines??[]
      return [...s.lines??[],{...card.say,via:'over' as const,t:s.t0+.2,is:card.is,en:card.en}]
    }).sort((a,b)=>a.t-b.t)
    options.ui?.open(scene)
  }

  get pedalLive() {return this.time>=this.scene.handoff.liveAt}
  get ring() {return Math.max(this.skip.aron.progress,this.skip.joi.progress)}
  get shot() {return this.scene.shots[shotIndex(this.scene,this.time)]}
  /** Lines nobody heard because the film was skipped, for the radio. */
  get unheard() {return this.lines.slice(this.spoken+1)}

  /** The camera at t: the shot's own, or the way into the chase camera. */
  viewAt(t:number,out:View):View {
    const {scene,set}=this
    const i=shotIndex(scene,t), shot=scene.shots[i]
    shotView(shot,t,set,out)
    const last=i===scene.shots.length-1
    const span=shot.cam.move==='chase'?shot.dur:shot.out==='match'||last&&scene.open!==0&&!shot.card?matchSeconds:0
    if(span) {
      const u=eased(clamp((t-(shot.t0+shot.dur-span))/span),shot.cam.ease)
      if(u>0) {
        this.chase(t,this.rest)
        this.from.eye.copy(out.eye)
        this.from.aim.copy(out.aim)
        this.from.fov=out.fov
        if(u>=1) {
          out.eye.copy(this.rest.eye)
          out.aim.copy(this.rest.aim)
          out.fov=this.rest.fov
        } else blendViews(this.from,this.rest,u,out)
      }
    }
    return out
  }
  private chase(t:number,out:View) {
    const {x,z,y,yaw}=this.set.pose('car',t)
    return chaseView({x,z,h:y,bearing:yaw,speed:this.set.speed(t),motion:this.ctx.motion},this.options.framing,this.set.ground,out)
  }

  /** Draw scene time t. The same t always gives the same picture. */
  frame(t:number,dt=0,taps=noTaps):SceneScreen {
    const {scene,set,ctx,options}=this
    const screen=screenAt(scene,t,options.clip)
    const shot=scene.shots[shotIndex(scene,t)]
    const view=this.viewAt(t,this.view)
    if(screen.whip)turnView(view,screen.whip)
    set.frame(worldTime(scene,t),dt,shot,taps,view.eye)
    focusNext(filmFocus(view.eye,view.aim,view.fov))
    ctx.kit?.filming()
    ctx.draw(view.eye,view.aim,view.fov,dt,set.driver as VehicleModel,set.speed(t))
    options.ui?.show(screen,{ring:this.ring,meter:this.meter(t),seen:this.seen})
    return screen
  }
  /** 0 to 1 while a radio line sounds: its own level, or a speaking rhythm. */
  private meter(t:number) {
    const said=lineAt(this.scene,t,this.options.clip)
    if(!said||said.line.via!=='radio'||said.age>said.length)return 0
    return this.options.audio?.voice?.level??.35+.6*Math.abs(Math.sin(said.age*11.3)*Math.sin(said.age*4.1+.6))
  }

  /** One frame of play. Returns false once the film has handed over. */
  update(dt:number,pedals:{aron:number,joi:number}) {
    if(this.done)return false
    const {scene,set,options}=this
    const before=this.time
    this.time=Math.min(scene.total,before+Math.max(0,dt))
    const still=this.shot.still, hush=!!still&&this.time>=still[0]&&this.time<=still[1]
    for(const who of ['aron','joi'] as const)if(this.taps[who].update(dt,pedals[who],tapEvery,hush)) {
      this.history[who].push(this.time)
      this.ctx.horn?.('radio')
    }
    // A pedal held from the drive cannot block the other seat or add to its hold.
    if(this.skip.aron.update(dt,pedals.aron,this.time)||this.skip.joi.update(dt,pedals.joi,this.time)) {
      this.jump()
      return false
    }
    this.speak()
    this.frame(this.time,dt,{aron:this.taps.aron.age,joi:this.taps.joi.age,history:this.history})
    const view=this.view, s=Math.hypot(view.aim.x-view.eye.x,view.aim.z-view.eye.z)||1
    options.audio?.frame(this.time,view.eye,-(view.aim.z-view.eye.z)/s,(view.aim.x-view.eye.x)/s)
    const speed=set.speed(this.time)
    if(this.time>=(sceneActs(scene).find(a=>a.who==='car'&&a.do==='launch')?.t??scene.total))
      this.ctx.motor?.(dt,speed,this.pedalLive?Math.max(pedals.aron,pedals.joi):.7,false,0,false)
    if(this.time>=scene.total)this.close()
    return !this.done
  }

  private speak() {
    const {lines}=this
    const next=lines[this.spoken+1]
    if(!next||this.time<next.t)return
    this.spoken++
    const voice=this.options.audio?.voice
    voice?.play(next.cue,undefined,next.via==='radio')
  }

  /** Kvitta: the handset answers and both heroes nod. It never skips. */
  answer() {
    const {still}=this.shot
    if(still&&this.time>=still[0]&&this.time<=still[1])return
    for(const who of ['aron','joi'] as const)if(this.taps[who].age>=tapEvery) {
      this.taps[who].answer(tapEvery)
      this.history[who].push(this.time)
    }
  }

  /** The last frame at once: the vehicle on its mark, at its speed. */
  jump() {
    if(this.done)return
    this.skipped=true
    this.time=this.scene.total
    this.options.audio?.stop()
    this.options.audio?.voice?.clear()
    this.frame(this.time)
    this.close()
  }

  private close() {
    this.done=true
    markSeen(this.scene.id)
    this.options.ui?.close()
  }

  /** Sound and voice end; the picture and the set stay. */
  stop() {
    this.options.audio?.stop()
    this.options.audio?.voice?.clear()
  }
  dispose() {
    this.stop()
    this.options.ui?.close()
    this.set.dispose?.()
  }
}
