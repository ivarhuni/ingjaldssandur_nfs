import { FogExp2, type Group, type Scene } from 'three'
import { sceneCues, worldLight, type Cutscene } from './cutscene'
import { CutscenePlayer } from './cutscene-player'
import { CutsceneUi } from './cutscene-ui'
import type { Film } from './cutscenes'
import type { FieldContext, FieldMode } from './field'
import { framing } from './story-chase'
import type { StoryId } from './story-book'
import type { StoryInput } from './story-controls'
import { storyVoiceClips } from './story-voices'

const clipLength=(cue:string)=>storyVoiceClips[cue]?.duration
/** A film in a running game: its screen layer, its sound and the recorded lines. */
export function threadFilm(ctx:FieldContext,{scene,set,bed,room}:Film,chapter:StoryId,ui:CutsceneUi,
                           stands?:CutscenePlayer['set'],own?:CutscenePlayer['set']['driver']) {
  return new CutscenePlayer(ctx,scene,stands??set,{framing:framing(chapter),ui,clip:clipLength,own,
    audio:ctx.film?.(sceneCues(scene),bed,scene.total,room)})
}
/** Fog drawn in so that nothing shows past `metres`. Returns the way back. */
export function drawFogIn(root:Group,metres?:number) {
  const fog=(root.parent as Scene|null)?.fog
  if(!metres || !(fog instanceof FogExp2))return ()=>{}
  const was=fog.density
  fog.density=2/metres
  return ()=>{fog.density=was}
}
export const heroPedals=(ctx:FieldContext,{throttle}:StoryInput)=>ctx.heroPedals?.()??{aron:throttle,joi:throttle}

// Films in a world of their own: the opening of a chapter whose night or season
// is not the chapter's, and every reel of the film page. It is a field like any
// other, so pause, seats, sound and the way out need nothing new.
export class SceneField implements FieldMode {
  readonly phase='scene'
  /** A film asks for nothing. */
  readonly errand=''
  private readonly ui:CutsceneUi
  private player:CutscenePlayer
  private reel=0
  private ended=false
  private readonly clear:()=>void

  constructor(private readonly ctx:FieldContext,private readonly films:readonly Film[],private readonly chapter:StoryId,
              private readonly done:()=>void,private readonly clock?:(scene:string,t:number)=>void) {
    this.ui=new CutsceneUi(ctx.hud)
    const {world}=films[0].scene
    this.clear=drawFogIn(ctx.root,world&&worldLight(world).fog)
    this.player=threadFilm(ctx,films[0],chapter,this.ui)
    this.player.frame(0)
  }
  get scene():Cutscene {return this.player.scene}
  get time() {return this.player.time}
  get handoff() {
    if(!this.ended)return
    const {set,time}=this.player,{x,z,yaw}=set.pose('car',time)
    return {x,z,yaw,speed:set.speed(time)}
  }

  /** Confirm belongs to conversations. Only a held pedal leaves a film. */
  advance() {}
  /** The pause menu's way out: as if the pedal had been held. */
  skip() {this.player.jump();this.clock?.(this.scene.id,this.time);this.next()}

  update(dt:number,input:StoryInput) {
    if(this.ended)return
    if(input.kvitta)this.player.answer()
    const live=this.player.update(dt,heroPedals(this.ctx,input))
    this.clock?.(this.scene.id,this.time)
    if(!live)this.next()
  }
  // A skip leaves the whole reel, cards too. A film that ran to its end goes
  // on to the next one, on the set that already stands.
  private next() {
    if(this.ended)return
    const {player,films,ctx,chapter,ui}=this
    const next=player.skipped?undefined:films[++this.reel]
    if(next) {
      player.stop()
      this.player=threadFilm(ctx,next,chapter,ui,next.set===films[this.reel-1].set?player.set:undefined)
      if(this.player.set!==player.set)player.set.dispose?.()
      this.player.frame(0)
      return
    }
    this.ended=true
    this.done()
  }

  dispose() {
    this.ended=true
    this.clear()
    this.player.dispose()
    this.ui.remove()
  }
}
