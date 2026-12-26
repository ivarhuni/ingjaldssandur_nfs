import * as T from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { tr } from './i18n'
import { Shadows } from './shadows'
import { terrainFor } from './terrain-height'
import { WildlifePlay, wildlifeCount } from './wildlife-play'
import { visitors } from './wildlife-models'
import { caption, WildlifeHud, wildlifeConversation } from './wildlife-hud'
import { farewell } from './closing'
import { SoftAnswer, VisitClock } from './visit-clock'
import { CameraClick, Photographer } from './wildlife-film'
import './wildlife.css'

// The shore is the same 624 terrain as in Free Roam. The three encounters and
// their positions on it are invented.
/** The third print has flown into the album by then; Bettý speaks as soon as it is taken, and on over the leap. */
const looked=.1
export class Wildlife implements FieldMode {
  readonly play:WildlifePlay
  private readonly hud
  private readonly site=new T.Group()
  private readonly animals
  private readonly eye=new T.Vector3()
  private readonly look=new T.Vector3()
  private clock=0
  private turn=0
  private zoom=0
  private readonly words
  private readonly answer
  private readonly photographer
  private stopped=false
  private placed=-1
  private pan?:number

  constructor(private readonly ctx:FieldContext,resume:boolean) {
    const land=terrainFor(ctx.track)
    this.site.position.set(-920,0,land.shoreline(-920)+5.4)
    this.animals=visitors()
    this.site.add(...this.animals.map(a=>a.root))
    Shadows.prepare(this.site)
    ctx.root.add(this.site)
    this.play=new WildlifePlay(resume)
    this.play.motion=ctx.motion!==false
    if(ctx.kit?.arriving) {
      // To the right of the bird, where his long shadow falls out of the picture.
      const {x,z}=this.site.position, bird=x+this.play.target*1.43
      this.photographer=new Photographer(ctx.ground,bird+2,z+2.2,{x:bird,z})
      Shadows.prepare(this.photographer.root)
      ctx.root.add(this.photographer.root)
    }
    this.words=new VisitClock(looked)
    this.answer=new SoftAnswer(hz=>ctx.chime?.(hz))
    this.hud=new WildlifeHud(ctx,this.play)
    this.draw(0)
  }
  get phase(){return this.play.phase}
  /** The bird that is wanted now, in words for the pause page. */
  get errand(){return tr('Photograph: ','Takið mynd: ')+caption(this.play.index)}
  get cue(){return this.play.ready?'item' as const:'none' as const}
  advance() {
    if(this.stopped||this.ctx.kit?.playing===false)return
    this.play.advance()
    if(this.phase==='done') {
      this.stopped=true
      this.ctx.end(tr('Three seaside portraits','Þrjár fuglamyndir'),this.play.count)
    }
  }

  update(dt:number,input:Drive) {
    if(this.stopped)return
    // While the lens is on its way nobody walks and nothing is photographed.
    const {kit}=this.ctx
    if(kit?.playing===false || this.phase!=='drive' && kit?.cuts.busy) {this.draw(dt,false,true);return}
    if(this.words.due(this.phase,dt,input)) {
      this.advance()
      if(this.phase==='done')return
    }
    const event=this.play.update(dt,input,this.ctx.itemHeld)
    if(event==='caught') {
      // The third picture is the whole album: whoever leaves before Bettý has said her line has it.
      if(this.play.count===wildlifeCount) {
        this.ctx.kit?.won(wildlifeCount)
        farewell(this.ctx.kit,{id:'host-birds-outro-1',line:{speaker:'betty',text:wildlifeConversation(true)}})
      }
      this.ctx.soundKit?.('camera',(c,out)=>new CameraClick(c,out))?.play()
      this.answer.play()
    } else this.answer.frame(dt)
    this.draw(dt,event==='caught',false,input.throttle>.08||Math.abs(input.steer)>.07)
  }

  private draw(dt:number,caught=false,film=false,hand=false) {
    const {play,ctx,animals,eye,look,site}=this
    const motion=ctx.motion!==false
    if(this.photographer)this.photographer.root.visible=!!ctx.kit?.arriving
    if(motion)this.clock+=dt
    const {reward,aim,target,index,ready,way}=play
    const {x,z}=site.position
    const playing=this.phase==='drive'
    const animate=motion && playing
    const delight=animate?Math.sin(reward*Math.PI):0
    const subject=animals[index]
    for(const animal of animals)animal.root.visible=animal===subject
    const actor=subject.root
    actor.visible=this.phase!=='outro'
    const at=target*1.43
    actor.position.set(at,ctx.ground(x+at,z),0)
    // It turns towards the lens to go the other way, and half towards it
    // when it stops to be photographed.
    const stands=playing && (ready || reward>0)
    if(way)this.turn=way>0?0:1
    else if(!playing)this.turn=index===1?1:0
    const wish=this.turn?-Math.PI+(stands?.52:.24):stands?-.52:-.23
    const ease=motion && dt>0 ? -Math.expm1(-dt*6) : 1
    actor.rotation.y=this.placed===index ? actor.rotation.y+(wish-actor.rotation.y)*ease : wish
    const facing=actor.rotation.y<-Math.PI/2?-1:1
    const walking=animate && way ? .8 : 0
    // The album copies this draw: the pose of the catch is the one that was seen.
    if(!caught)subject.pose(this.clock,delight,walking,stands?play.look||-facing:0,this.placed===index?ease:1,facing)
    this.placed=index
    const pan=playing ? (reward ? at : aim*1.43) : at
    // The photograph is centred; the lens gets there and away without a jump.
    const from=this.pan??pan
    this.pan=playing && motion && dt>0 ? from+(pan-from)*-Math.expm1(-dt*14) : pan
    eye.set(x+this.pan,ctx.ground(x+this.pan,z)+.82,z+4.31)
    look.set(x+this.pan,eye.y-.43,z)
    const close=playing ? play.leaving || reward ? 1 : play.focus : 1.2
    this.zoom=motion && dt>0 && !film ? this.zoom+(close-this.zoom)*-Math.expm1(-dt*3) : close
    ctx.draw(eye,look,30-5*this.zoom,dt)
    this.hud.update(dt,hand,film)
  }

  dispose() {
    this.stopped=true
    this.hud.dispose()
    // Stage owns the field's geometry, materials and textures.
  }
}
