import * as T from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { tr } from './i18n'
import { Shadows } from './shadows'
import { terrainFor } from './terrain-height'
import { WildlifePlay, type WildlifeKind } from './wildlife-play'
import { fishingKit, visitors } from './wildlife-models'
import { WildlifeHud } from './wildlife-hud'
import { SoftAnswer, VisitClock } from './visit-clock'
import './wildlife.css'

// Both stops use the same 624 terrain, shore and stream profile as Free Roam.
// The three encounters and their positions on this stretch are invented.
// The last picture stands until Bettý has said all of her line.
const bettyEnds=6.6
export class Wildlife implements FieldMode {
  readonly play:WildlifePlay
  private readonly hud
  private readonly site=new T.Group()
  private readonly animals
  private readonly kit
  private readonly eye=new T.Vector3()
  private readonly look=new T.Vector3()
  private readonly birds:boolean
  private clock=0
  private turn=0
  private zoom=0
  private readonly words
  private readonly answer
  private stopped=false
  private placed=-1
  private pan?:number

  constructor(private readonly ctx:FieldContext,resume:boolean,_confirm:()=>string,kind:WildlifeKind) {
    const land=terrainFor(ctx.track)
    this.birds=kind==='birds'
    if(this.birds) {
      this.site.position.set(-920,0,land.shoreline(-920)+5.4)
    } else {
      const pool=land.streams[0].points.find(p=>Math.abs(p.x+72)<1 && Math.abs(p.z-78)<1)!
      this.site.position.set(pool.x,pool.y+.04,pool.z)
      this.site.rotation.y=1.29
      this.kit=fishingKit()
      this.site.add(this.kit.root)
    }
    this.animals=visitors(this.birds)
    this.site.add(...this.animals.map(a=>a.root))
    Shadows.prepare(this.site)
    ctx.root.add(this.site)
    this.play=new WildlifePlay(kind,resume)
    this.play.motion=ctx.motion!==false
    this.words=new VisitClock(this.birds?bettyEnds:3)
    this.answer=new SoftAnswer(hz=>ctx.chime?.(hz))
    this.hud=new WildlifeHud(ctx,this.play)
    this.draw(0)
  }
  get phase(){return this.play.phase}
  get cue(){return this.play.ready?'item' as const:'none' as const}
  advance() {
    if(this.stopped||this.ctx.kit?.playing===false)return
    this.play.advance()
    if(this.phase==='done') {
      this.stopped=true
      this.ctx.end(this.birds?tr('Three seaside portraits','Þrjár fuglamyndir'):
        tr('Three fish released','Þremur fiskum sleppt'),this.play.count)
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
    if(event==='caught')this.answer.play()
    else this.answer.frame(dt)
    this.draw(dt,event==='caught',false,input.throttle>.08||Math.abs(input.steer)>.07)
  }

  private draw(dt:number,caught=false,film=false,hand=false) {
    const {play,ctx,animals,eye,look,site}=this
    const motion=ctx.motion!==false
    if(motion)this.clock+=dt
    const {reward,aim,target,index,ready,way}=play
    const {x,z}=site.position
    const playing=this.phase==='drive'
    const animate=motion && playing
    const delight=animate?Math.sin(reward*Math.PI):0
    const subject=animals[index]
    for(const animal of animals)animal.root.visible=animal===subject
    const actor=subject.root
    let fov:number
    if(this.birds) {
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
      fov=30-5*this.zoom
    } else {
      const at=target*1.94
      const arc=reward<.68?Math.sin(Math.PI*reward/.68):0
      const leap=animate ? arc : 0
      const retreat=animate ? T.MathUtils.smoothstep(reward,.58,1) : 0
      actor.position.set(at+(index===1?-1:1)*(reward*.8+1.1*retreat),
        .047+.026*Math.sin(this.clock*3)+leap*.84-retreat*.56, -.08-reward*.23)
      actor.rotation.y=index===1?Math.PI:0
      actor.rotation.z=leap*(.67-1.95*reward)
      subject.pose(this.clock,reward,0)
      const outro=this.phase==='outro'
      const pan=outro?0:playing?(target+aim)*.59:at*.83
      this.kit!.root.visible=!outro
      this.kit!.update(aim*1.94,actor.position.x,this.clock,ready,animate?reward:0,pan)
      if(outro) {
        // All three have rejoined the shoal. Stay for as long as the family likes.
        for(const [i,fish] of animals.entries()) {
          fish.root.visible=true
          fish.root.position.set((i-1)*1.23+.18*Math.sin(this.clock+i),.067,-.6*Math.cos(i*2))
          fish.root.rotation.set(0,-.25,0)
          fish.pose(this.clock+i,0,0)
        }
      }
      eye.set(.62,1.57,6.69).applyQuaternion(site.quaternion).add(site.position)
      look.set(pan,.16+leap*.26,0).applyQuaternion(site.quaternion).add(site.position)
      fov=playing?31-3.4*play.focus-delight*2:30
    }
    ctx.draw(eye,look,fov,dt)
    this.hud.update(dt,hand,film)
  }

  dispose() {
    this.stopped=true
    this.hud.dispose()
    // Stage owns the field's geometry, materials and textures.
  }
}
