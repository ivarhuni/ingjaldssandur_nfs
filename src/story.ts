import { MathUtils, Vector3 } from 'three'
import type { FieldContext, FieldMode } from './field'
import type { StoryInput } from './story-controls'
import type { StoryChapter, StoryId } from './story-book'
import { terrainFor } from './terrain-height'
import type { StoryVehicle } from './story-vehicle'
import { storyBody } from './story-profiles'
import { dippedBeams } from './roam-lights'
import { grassTracks } from './grass-tracks'
import { feedTracks, woodTracks } from './story-feed-tracks'
import { fieldSpray } from './field-spray'
import { Shadows } from './shadows'
import { StoryPlay } from './story-play'
import { StorySong } from './story-song'
import { StoryHud } from './story-hud'
import { StoryWorld } from './story-world'
import { makePasture } from './story-pasture'
import { StoryCinema } from './story-cinema'
import { makeStoryVehicle, storyTool } from './story-machinery'
import { StoryImpacts } from './story-impacts'

// Allow for the hitch and the longer trailer, keeping the last bale visible.
// A lower, closer camera leaves more sky above the snowmobile and the Mazda.
function framing(id:StoryId) {
  switch(id) {
    case 'feed':return {boom:15.2,rise:7.5,lead:3}
    case 'rubbish':case 'bonfire':return {boom:12.7,rise:6.35,lead:4.5}
    case 'mow':case 'rake':case 'bale':case 'wrap':return {boom:11.6,rise:5.75,lead:4}
    case 'snowmobile':return {boom:6.9,rise:2.82,lead:6}
    case 'sheep':return {boom:10.5,rise:5.6,lead:6}
    case 'rally':return {boom:8.2,rise:3.5,lead:6}
  }
}

export class Story implements FieldMode {
  readonly story:StoryPlay
  readonly run:StoryVehicle
  private readonly model
  private readonly song?:StorySong
  private readonly scene
  private readonly hud
  private readonly grass
  private readonly snow
  private readonly pasture
  private readonly spray
  private readonly headlights
  private readonly camera
  private readonly cinema
  private readonly eye=new Vector3()
  private readonly aim=new Vector3()
  private bearing=0
  private dialogue=0
  private ended=false

  constructor(private readonly ctx:FieldContext,chapter:StoryChapter,resume:boolean,confirm:()=>string) {
    const land=terrainFor(ctx.track)
    const tool=storyTool(chapter.id)
    const tune=ctx.tune(ctx.car)
    this.story=new StoryPlay(chapter,resume,()=>ctx.trick?.(0,Math.min(.95,.6+.07*this.story.streak),0),
      undefined,ctx)
    this.run=storyBody(land,chapter,ctx.car)
    this.story.place(this.run)
    this.camera=framing(chapter.id)
    this.model=makeStoryVehicle(ctx.car,tool==='none'?tune:{...tune,wing:false,neon:false},tool,ctx.ground,ctx.driverHero)
    ctx.prepareVehicle?.(this.model)
    if(this.model.song)this.song=new StorySong(ctx,this.model.song)
    Shadows.prepare(this.model.root)
    ctx.root.add(this.model.root)
    this.scene=new StoryWorld(ctx,this.story,this.model.wrappingTable,this.model.baler)
    if(chapter.id==='sheep')this.pasture=makePasture(ctx,land)
    this.cinema=ctx.motion===false?undefined:new StoryCinema(ctx,this.story,this.model)
    this.grass=grassTracks(ctx,land)
    if(chapter.id==='feed')this.snow=feedTracks(ctx,land,this.model)
    if(chapter.id==='bonfire')this.snow=woodTracks(ctx,land,this.model)
    this.spray=fieldSpray(ctx,land)
    this.headlights=dippedBeams(ctx)
    this.hud=new StoryHud(ctx,()=>this.advance(),confirm)
    this.draw(0)
    // Last, after everything that can throw: a chapter that fails to build
    // leaves no feed open on the field lens.
    this.impacts=new StoryImpacts()
  }

  private draw(dt:number,coop=false,picked=-1) {
    const {run,model,ctx,story}=this
    // Draw the final transfer once under the page, just like a resumed page.
    // A vehicle rolling out under a new page keeps moving until it rests.
    if(story.game && dt>0 && picked<0 && run.speed===0 && !model.wrappingTable?.visible && !model.baler?.roll.visible) {
      this.hud.update(story,0,coop)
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
    this.hud.update(story,speed,coop)
    if(this.cinema?.draw(dt,speed)) {
      this.bearing=yaw
      return
    }

    const {boom,rise,lead}=this.camera
    // At the lookout the adults light the fire well beyond the rope.
    // The view faces their gathering even if the car reversed into its bay.
    const watch=id==='bonfire' && story.phase==='outro'
    const welcome=id==='rally' && story.phase==='outro'
    const direction=watch?Math.atan2(story.goal.x-17-x,z-story.goal.z+12):
      welcome?Math.atan2(story.goal.x-7.8-x,z-story.goal.z+1.54):yaw
    const gap=direction-this.bearing
    this.bearing=!dt||!motion||recovered?direction:
      this.bearing+Math.atan2(Math.sin(gap),Math.cos(gap))*-Math.expm1(-dt*7)
    const sx=Math.sin(this.bearing),sz=-Math.cos(this.bearing)
    // Make room for the wide dialogue panel under the car and its trailer.
    const spoken=Number(story.phase!=='drive' && !watch)
    this.dialogue=!dt||!motion||recovered?spoken:this.dialogue+(spoken-this.dialogue)*-Math.expm1(-dt*6)
    const length=boom+this.dialogue
    const ex=x-length*sx,ez=z-length*sz,ax=x+lead*sx,az=z+lead*sz
    const lift=watch?2.75:.84-this.dialogue*(lead<5?1.15:.65)
    this.eye.set(ex,Math.max(ctx.ground(ex,ez)+2.25,h+(watch?4.4:rise)),ez)
    this.aim.set(ax,h+lift+MathUtils.clamp((ctx.ground(ax,az)-h)*.8,-1.4,.45),az)
    ctx.draw(this.eye,this.aim,58+(motion?Math.min(6,Math.abs(speed)*.15):0),dt,model,speed)
  }

  private finish() {
    if(!this.ended && this.story.phase==='done') {
      this.ended=true
      this.ctx.end(this.story.chapter.title)
    }
  }

  advance() {
    if(this.ended)return
    this.story.advance()
    this.settle()
  }

  // The voice or its caption timer finished the current line.
  lineEnded() {
    if(this.ended)return
    this.story.lineEnded()
    this.settle()
  }

  private settle() {
    if(this.story.phase==='drive'||this.story.phase==='done')this.cinema?.hide()
    this.finish()
  }

  // Landings, splashes and every story event on the impact bus: sound,
  // the field lens and the pad's bump from one call.
  readonly impacts:StoryImpacts

  update(dt:number,input:StoryInput) {
    if(this.ended)return
    const {story,run}=this
    const page=story.game
    const collecting=this.model.haul && story.phase==='drive' && !story.step && !story.game?story.target:-1
    const controls=story.controls(dt,run,input)
    run.update(dt,controls)
    story.update(dt,run,input)
    // After the story's turn, so a vehicle it re-placed reads as recovered.
    this.impacts.step(dt,run,this.ctx.ground(run.x,run.z))
    this.song?.update(dt,story,run,page)
    // Only a pickup completed this tick can start a landing. Draw the
    // third one once so the trailer is full beneath the illustrated page.
    const picked=collecting>=0 && story.spark===1 && story.cargo===collecting+1?collecting:-1
    this.draw(dt,!!input.helper,picked)
    this.ctx.motor?.(dt,Math.abs(run.speed),run.braking?0:controls.throttle,
      controls.handbrake && Math.abs(run.speed)>6,run.impact,run.boosting)
    this.finish()
  }

  dispose() {
    this.ended=true
    this.impacts.dispose()
    this.cinema?.hide()
    this.hud.dispose()
    this.scene.dispose()
    // Stage retires the complete field, including this chapter’s textures.
  }
}
