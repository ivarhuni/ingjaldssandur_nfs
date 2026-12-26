import type { FieldContext, FieldMode } from './field'
import type { Car, Tune } from './types'
import type { StoryInput } from './story-controls'
import { touched } from './mission-hands'
import type { StoryChapter } from './story-book'
import { terrainFor } from './terrain-height'
import type { StoryVehicle } from './story-vehicle'
import { storyBody } from './story-profiles'
import { dippedBeams } from './roam-lights'
import { grassTracks } from './grass-tracks'
import { feedTracks, woodTracks } from './story-feed-tracks'
import { fieldSpray } from './field-spray'
import { Shadows } from './shadows'
import { munches, StoryPlay } from './story-play'
import { StoryHud } from './story-hud'
import { notes, pitches, stroke } from './story-song'
import { storyFloor } from './story-floor'
import { pageWipes } from './mission-house'
import { lineSeconds, outroVoiceId, storyVoiceId } from './story-voice'
import { closing, farewell } from './closing'
import { StoryWorld } from './story-world'
import { makePasture } from './story-pasture'
import { StoryCinema } from './story-cinema'
import { makeStoryVehicle, storyTool } from './story-machinery'
import { sagaCar } from './saga-car'
import { dressSagaCar } from './saga-dress'
import { StoryImpacts } from './story-impacts'
import { makeView } from './cutscene-camera'
import { heroPedals, threadFilm } from './cutscene-field'
import type { CutscenePlayer } from './cutscene-player'
import { CutsceneUi } from './cutscene-ui'
import type { Film } from './cutscenes'
import { chaseView, framing } from './story-chase'
import { dialOf } from './speedo'
import { rideGuide } from './way-ride'
import { storyWay } from './way-story'

/** Here the second closing line answers the first: they stay together, and wait for the photograph. */
const talks:readonly string[]=['mow','bale','rubbish','feed','snowmobile']

export class Story implements FieldMode {
  readonly story:StoryPlay
  readonly run:StoryVehicle
  private readonly model
  private readonly scene
  private readonly hud
  private readonly grass
  private readonly snow
  private readonly pasture
  private readonly spray
  private readonly headlights
  private readonly guide
  private readonly goal=storyWay()
  private readonly camera
  private readonly cinema
  private readonly view=makeView()
  /** Somebody touches a key himself: the pedal the kit holds down for nobody is not a hand. */
  private hand=false
  // A film in this world holds the lens and the vehicle until it hands over.
  private film?:CutscenePlayer
  private screen?:CutsceneUi
  private bearing=0
  private dialogue=0
  private ended=false
  // The beats of the season hold this drive while they show their own scene.
  sagaBusy?:boolean
  private standing?:string
  private stood=0

  private readonly ride?:[Car,Tune]

  constructor(private readonly ctx:FieldContext,chapter:StoryChapter,resume:boolean,
              opening?:Film,private readonly ending?:Film) {
    const land=terrainFor(ctx.track)
    const tool=storyTool(chapter.id)
    const tune=ctx.tune(ctx.car)
    if(chapter.id==='snowmobile')this.ride=[{...ctx.car,voice:'sled'},tune]
    this.story=new StoryPlay(chapter,resume,()=>ctx.trick?.(0,.6,0),
      undefined,ctx)
    if(chapter.id==='bonfire')for(const fret of pitches)ctx.prepareCue?.('strum',stroke(notes[fret]))
    if(chapter.id==='feed')for(const munch of munches)ctx.prepareCue?.('crunch',munch)
    this.run=storyBody(land,chapter,ctx.car)
    this.story.place(this.run)
    this.camera=framing(chapter.id)
    this.model=makeStoryVehicle(ctx.car,tool==='none'?tune:{...tune,wing:false,neon:false},tool,ctx.ground,ctx.driverHero)
    // The rally car comes home from the road whole and red, with no straws through its roof.
    if(chapter.id==='rally')this.model.clean=true
    if(tool!=='snowmobile')dressSagaCar(ctx.car,this.model,chapter.id)
    ctx.prepareVehicle?.(this.model)
    Shadows.prepare(this.model.root)
    ctx.root.add(this.model.root)
    this.scene=new StoryWorld(ctx,this.story,this.model.wrappingTable,this.model.baler)
    if(chapter.id==='sheep')this.pasture=makePasture(ctx,land)
    this.cinema=ctx.motion===false?undefined:new StoryCinema(ctx,this.story,this.model)
    this.grass=grassTracks(ctx,land)
    if(chapter.id==='feed')this.snow=feedTracks(ctx,land,this.model)
    if(chapter.id==='bonfire')this.snow=woodTracks(ctx,land,this.model)
    this.spray=fieldSpray(ctx,land)
    this.headlights=dippedBeams(ctx,this.model)
    this.hud=new StoryHud(ctx)
    const dial=dialOf(this.ride?.[0]??ctx.car)
    this.guide=rideGuide(ctx,dial==='car'&&chapter.id!=='rally'?'runabout':dial)
    const {way}=this.guide
    if(way)this.story.lead=run=>way.ready&&way.remaining>20?way.ahead(Math.max(9,run.speed*.8)):undefined
    // The blackout ends on the chase camera in spring. Its night set has
    // retired, but the car is still rolling and neither welcome has played.
    if(!opening && chapter.id==='sheep' && this.story.phase==='intro' && ctx.sagaHandoff && ctx.sagaOpening==='s01-myrkrid') {
      Object.assign(this.run,ctx.sagaHandoff)
      this.story.enter(this.run,chapter.intro.map((_,i)=>'sheep-intro-'+(i+1)))
    }
    if(ctx.kit) {
      let pass=pageWipes[chapter.id]
      ctx.kit.pick=()=>{
        if(this.story.phase!=='outro')return 'fade'
        const wipe=pass??'fade'
        pass=undefined
        return wipe
      }
    }
    this.draw(0)
    if(opening && this.story.phase==='intro')this.show(opening)
    // Last, after everything that can throw: a chapter that fails to build
    // leaves no feed open on the field lens.
    this.impacts=new StoryImpacts()
  }

  /** The words of the step at hand, for the pause page. */
  get errand() {const {phase,chapter,step}=this.story;return phase==='drive'?chapter.steps[step]?.label:chapter.title}

  private draw(dt:number,coop=false,picked=-1) {
    const {run,model,ctx,story}=this
    this.guide.update(dt,run,this.goal(story),story.phase==='drive'&&!story.game)
    // Draw the final transfer once under the page, just like a resumed page.
    // A vehicle rolling out under a new page keeps moving until it rests.
    if(story.game && dt>0 && picked<0 && run.speed===0 && !model.wrappingTable?.visible && !model.baler?.roll.visible) {
      this.hud.update(story,0,coop,dt,this.hand)
      return
    }
    const {x,z,yaw,speed,recovered}=run
    const motion=ctx.motion!==false
    const dx=Math.sin(yaw), dz=-Math.cos(yaw)
    const front=-model.axles.front, rear=model.axles.rear
    const f=ctx.ground(x+front*dx,z+front*dz), b=ctx.ground(x-rear*dx,z-rear*dz)
    const slope=ctx.ground(x-dz,z+dx)-ctx.ground(x+dz,z-dx)
    const h=(b*front+f*rear)/(front+rear)+.023
    model.root.position.set(x,h,z)
    model.root.rotation.set(Math.atan2(f-b,front+rear),-yaw,Math.atan2(slope,2),'YXZ')
    if(recovered)model.resetMotion?.()
    const id=story.chapter.id
    if(story.phase!=='intro')model.setLoad(id==='wrap'?(story.step?0:story.progress):id==='bale'?story.progress:story.cargo)
    model.update(dt,speed,run.steer,run.braking,run.boosting,motion)
    model.haul?.(story,picked,motion && !recovered)
    this.grass?.(dt,model,speed,recovered)
    // Leave the tracks in the closing shot while the family talks.
    this.snow?.(story.phase==='outro'?0:dt,speed,recovered,story.cargo)
    this.pasture?.(dt,x,z)
    this.spray?.(dt,model,speed,recovered)
    this.headlights(run)
    this.scene.update(dt,run)
    this.hud.update(story,speed,coop,dt,this.hand)
    if(this.cinema?.draw(dt,speed)) {
      this.bearing=yaw
      return
    }

    // At the lookout the adults light the fire well beyond the rope.
    // The view faces their gathering even if the car reversed into its bay.
    const watch=id==='bonfire' && story.phase==='outro'
    const welcome=id==='rally' && story.phase==='outro'
    const direction=watch?Math.atan2(story.goal.x-17-x,z-story.goal.z+12):
      welcome?Math.atan2(story.goal.x-7.8-x,z-story.goal.z+1.54):yaw
    const gap=direction-this.bearing
    this.bearing=!dt||!motion||recovered?direction:
      this.bearing+Math.atan2(Math.sin(gap),Math.cos(gap))*-Math.expm1(-dt*7)
    // Make room for the wide dialogue panel under the car and its trailer.
    const spoken=Number(story.phase!=='drive' && !watch)
    this.dialogue=!dt||!motion||recovered?spoken:this.dialogue+(spoken-this.dialogue)*-Math.expm1(-dt*6)
    const {eye,aim,fov}=chaseView({x,z,h,bearing:this.bearing,speed,dialogue:this.dialogue,watch,motion},this.camera,ctx.ground,this.view)
    ctx.draw(eye,aim,fov,dt,model,speed)
  }

  /** The place lives on while a beat of the season has the lens: a fire burns, a flag waves. */
  live(dt:number) {this.scene.update(dt,this.run)}

  /** A film is showing, and the drive, its panels and its lines wait. */
  get filming() {return !!this.film}
  private show(film:Film) {
    this.cinema?.hide()
    this.guide.show(false)
    this.screen??=new CutsceneUi(this.ctx.hud)
    this.film=threadFilm(this.ctx,film,this.story.chapter.id,this.screen,undefined,this.model)
    this.film.frame(0)
  }
  // The film moves the chapter's own vehicle, so the world, the flock and the
  // tracks follow it, and the drive begins where and how fast it stopped.
  private reel(film:CutscenePlayer,dt:number,input:StoryInput) {
    const {run,ctx,story}=this
    if(input.kvitta)film.answer()
    const runs=film.update(dt,heroPedals(ctx,input))
    const {x,z,yaw}=film.set.pose('car',film.time)
    Object.assign(run,{x,z,yaw,speed:film.set.speed(film.time)})
    this.scene.update(dt,run)
    this.pasture?.(dt,x,z)
    if(runs)return
    film.dispose()
    this.film=undefined
    this.bearing=yaw
    if(story.phase==='outro')story.close()
    else story.enter(run,film.unheard.map(line=>line.cue))
    this.draw(0,!!input.helper)
    this.finish()
  }

  private finish() {
    if(!this.ended && this.story.phase==='done') {
      this.ended=true
      // The two of the closing picture dance now, and stand nowhere else.
      this.cinema?.hide()
      this.ctx.parkMotor?.()
      const {kit}=this.ctx
      if(kit) {
        const {id}=this.story.chapter
        kit.floor=storyFloor(id,this.run,this.story.goal)
        if(id==='bonfire')kit.alive=dt=>this.live(dt)
      }
      this.ctx.end(this.story.chapter.title)
    }
  }

  advance() {
    if(this.ended || this.film)return
    if(this.story.parted)this.story.close()
    else this.story.advance()
    this.settle()
  }

  // The voice or its caption timer finished the current line.
  lineEnded() {
    // While a song has the floor its page waits: a line that ends beneath it must not end the page.
    if(this.ended || this.film || this.sagaBusy)return
    this.story.lineEnded()
    this.settle()
  }

  // No line waits for a key: when neither voice nor caption moved it on, it
  // leaves by itself in the game's own time. So does one carried onto the road.
  private overstayed(dt:number) {
    const {phase,carried}=this.story
    const id=(carried||phase==='intro'||phase==='outro')&&!this.story.quietLeg?storyVoiceId(this.story):undefined
    this.stood=id===this.standing?this.stood+dt:0
    this.standing=id
    return !!id && !this.sagaBusy && this.stood>=lineSeconds(id)
  }

  private left=closing
  /** The last thing is done. It is seen for a moment, and then the blanket has them. The bonfire and a film end in their own time. */
  private part(dt:number) {
    const {story,ctx:{kit}}=this,{chapter}=story
    if(story.phase!=='outro' || this.ending || !kit || chapter.id==='bonfire')return
    story.parted=true
    // Whoever speaks finishes first.
    if(!story.quietLeg)return
    if(this.left===closing) {
      const lines=chapter.outro.map((line,i)=>({id:outroVoiceId(chapter,i),line})), now=talks.includes(chapter.id)?0:1
      farewell(kit,now?lines[0]:undefined,lines.slice(now))
    }
    this.left-=dt
    if(this.left<=0)story.close()
  }

  /** A beat has the lens over the last picture. Only the words and the clock run on; when it is over the lens goes back first, and then the blanket has them. */
  closes(dt:number,back:()=>void) {
    if(this.ended)return
    if(this.overstayed(dt))this.lineEnded()
    this.part(dt)
    if(this.story.phase==='done') {back();this.finish()}
  }

  private settle() {
    if(this.story.phase==='drive')this.cinema?.hide()
    this.finish()
  }

  // Landings, splashes and every story event on the impact bus: sound,
  // the field lens and the pad's bump from one call.
  readonly impacts:StoryImpacts

  update(dt:number,input:StoryInput) {
    if(this.ended)return
    if(this.film) {this.reel(this.film,dt,input);return}
    this.hand=touched(input) && !this.ctx.kit?.alone
    const {story,run}=this
    const collecting=this.model.haul && story.phase==='drive' && !story.step && !story.game?story.target:-1
    const controls=story.controls(dt,run,input)
    run.update(dt,controls)
    const playing=story.phase!=='outro'
    story.flying=!!this.ctx.kit?.arriving
    story.update(dt,run,input)
    if(playing && (story.phase==='outro'||story.phase==='done'))sagaCar.light(story.chapter.id)
    if(this.overstayed(dt))this.lineEnded()
    this.part(dt)
    if(story.phase==='done') {this.finish();return}
    // After the story's turn, so a vehicle it re-placed reads as recovered.
    this.impacts.step(dt,run,this.ctx.ground(run.x,run.z))
    // Only a pickup completed this tick can start a landing. Draw the
    // third one once so the trailer is full beneath the illustrated page.
    const picked=collecting>=0 && story.spark===1 && story.cargo===collecting+1?collecting:-1
    if(this.ending && story.phase==='outro' && !story.rolling) {this.show(this.ending);return}
    this.draw(dt,!!input.helper,picked)
    this.ctx.motor?.(dt,Math.abs(run.speed),run.braking?0:controls.throttle,
      controls.handbrake && Math.abs(run.speed)>6,run.impact,run.boosting,this.ride?.[0],this.ride?.[1],run)
    this.finish()
  }

  dispose() {
    this.ended=true
    this.film?.dispose()
    this.screen?.remove()
    this.impacts.dispose()
    this.cinema?.hide()
    this.hud.dispose()
    this.guide.dispose()
    this.scene.dispose()
    // Stage retires the complete field, including this chapter’s textures.
  }
}
