import * as T from 'three'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { tr } from './i18n'
import { Shadows } from './shadows'
import { terrainFor } from './terrain-height'
import { WildlifePlay, type WildlifeKind } from './wildlife-play'
import { fishingKit, visitors } from './wildlife-models'
import { WildlifeHud } from './wildlife-hud'
import './wildlife.css'

// Both stops use the same 624 terrain, shore and stream profile as Free Roam.
// The three encounters and their positions on this stretch are invented.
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
  private stopped=false

  constructor(private readonly ctx:FieldContext,resume:boolean,confirm:()=>string,kind:WildlifeKind) {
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
    this.hud=new WildlifeHud(ctx,this.play,confirm,()=>this.advance())
    this.draw(0)
  }
  get phase(){return this.play.phase}
  get cue(){return this.play.ready?'item' as const:'none' as const}
  advance() {
    if(this.stopped)return
    this.play.advance()
    if(this.phase==='done') {
      this.stopped=true
      this.ctx.end(this.birds?tr('Three seaside portraits','Þrjár fuglamyndir'):
        tr('Three fish released','Þremur fiskum sleppt'),this.play.count)
    }
  }

  update(dt:number,input:Drive) {
    if(this.stopped)return
    const event=this.play.update(dt,input,this.ctx.itemHeld)
    if(event==='ready') this.ctx.trick?.(0,.46,0)
    if(event==='caught') this.ctx.trick?.(this.play.index===2?2:1,.83,0)
    this.draw(dt,event==='caught')
  }

  private draw(dt:number,caught=false) {
    const {play,ctx,animals,eye,look,site}=this
    const motion=ctx.motion!==false
    if(motion)this.clock+=dt
    const {reward,aim,target,index,ready}=play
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
      actor.rotation.y=index===1?Math.PI+.24:-.23
      const walking=animate && !ready && !reward ? Math.cos(play.time*.79) : 0
      // The album copies this draw. Keep the last visible pose even if
      // the shutter interrupts a turn, then ease back into the celebration.
      if(!caught || !play.look) {
        const blend=animate && play.look && reward<.15 ? -Math.expm1(-dt*21) : 1
        subject.pose(this.clock,delight,walking,ready?play.look:0,blend)
      }
      // Centre the bird for the opening portrait and each photograph.
      // During play even full steering lock keeps the subject in sight.
      const pan=playing && !reward ? at+T.MathUtils.clamp((aim-target)*.715,-.89,.89) : at
      eye.set(x+pan,actor.position.y+.82,z+4.31)
      look.set(x+pan,actor.position.y+.39,z)
      fov=playing ? 30-5*play.focus-delight*2 : 24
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
    this.hud.update()
  }

  dispose() {
    this.stopped=true
    this.hud.dispose()
    // Stage owns the field's geometry, materials and textures.
  }
}
