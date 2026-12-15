import type { FieldContext } from './field'
import type { RoamDrive } from './roam-drive'
import type { StoryPage } from './story-games'
import type { StoryPlay } from './story-play'

// Page chimes share a scale. Only the four guitar frets travel on the trailer.
export const notes=[392,440,493.88,523.25,587.33,659.26,783.99]
export const pitches=[0,2,4,5]
export const noteColors=['#5af4c7','#ffca50','#ff817f','#a9a5ff']
export type SongDisplay=(keys:readonly number[]|undefined,active:number)=>void

export class StorySong {
  private keys?:readonly number[]
  private active=-1
  private elapsed=0
  private beat=0
  private departed=false

  constructor(private readonly ctx:Pick<FieldContext,'motion'|'chime'>,private readonly display:SongDisplay) {}

  update(dt:number,story:StoryPlay,run:Pick<RoamDrive,'recovered'|'speed'>,page?:StoryPage) {
    if(story.game) {
      // Opening another page retires the previous song, even during its echo.
      if(this.keys) {
        this.keys=undefined
        this.display(undefined,-1)
      }
      return
    }
    if(story.goal.action!=='watch')return
    if(page?.won && story.quietLeg) {
      // The save records a win before the cheer ends. Only a page actually
      // closed here has a tune, and only a restart at the stop has a full leg.
      this.keys=page.play.melody
      if(!this.keys)return
      this.elapsed=0
      this.active=this.departed?this.keys.length:-1
      this.display(this.keys,this.ctx.motion===false?this.keys.length:this.active)
    }
    if(run.recovered)this.departed=false
    else if(Math.abs(run.speed)>.4)this.departed=true
    const {keys,active}=this
    if(!keys || active===keys.length || dt<=0)return
    // A driver can cut the corner. Leave the .54 s chime room to decay
    // before the welcome, including two metres for acceleration from rest.
    const near=story.distance-story.goal.radius<Math.max(0,run.speed)*.6+2
    if(run.recovered || !story.quietLeg || near)this.active=keys.length
    else {
      if(active<0) {
        if(run.speed<=.4)return
        // The delivery ends facing away from the lookout. A checkpoint
        // already faces it, losing over a second of the turning approach.
        this.beat=Math.abs(story.bearing)>2?.34:.18
      } else this.elapsed+=dt
      if(this.elapsed<(active+1)*this.beat)return
      this.active++
      if(this.active<keys.length)this.ctx.chime?.(notes[pitches[keys[this.active]]])
    }
    if(this.ctx.motion!==false)this.display(keys,this.active)
  }
}
