import type { FieldContext } from '../../field'
import type { HeldCue } from '../../scene-sound'
import type { SceneCueName } from '../../scene-cues'
import type { KidCue, KidSound } from '../../kid-voices'

// Nothing here has an engine: wind, wood and tin. The wind holds and grows
// with the speed, but stays under everything else; the road knocks now and then.

export class Noise {
  private wind?:HeldCue
  private way=0
  private last=new Map<string,number>()
  private clock=0
  constructor(private readonly ctx:FieldContext) {
    for(const kid of ['vala','vesteinn','soley','gisli','disa','bjossi'] as const)ctx.prepareCue?.(`kid-${kid}-laugh`)
    for(const c of ['wind','gust','clatter','thunk','bell','cloth','sheet','thump','crunch','plip','boots'] as const)ctx.prepareCue?.(c)
  }
  /** One sound, never twice within gap seconds. */
  play(name:SceneCueName,gain=1,{gap=.12,pan=0,pitch,distance}:{gap?:number,pan?:number,pitch?:number,distance?:number}={}) {
    const was=this.last.get(name)??-9
    if(this.clock-was<gap)return
    this.last.set(name,this.clock)
    this.ctx.sceneCue?.(name,{gain,pan,pitch,distance})
  }
  /** A child, heard from where it sits. */
  child(id:string,s:KidSound,pan=0,distance=0) {this.ctx.sceneCue?.(`${id}-${s}` as KidCue,{pan,distance,gain:1})}
  hit(kind:'landing',hard:number,pan=0,distance=2) {this.ctx.impact?.(kind,Math.min(1,hard),{pan,distance})}
  ride(dt:number,v:number,air:boolean,rattle:number,floor:string) {
    this.clock+=dt
    if(!this.wind)this.wind=this.ctx.sceneCue?.('wind',{gain:.01,hold:true})
    this.wind?.move({gain:Math.min(.5,.06+.34*(v/24)**1.7*(air?1.35:1)),pitch:1})
    if(air)return
    // The road knocks every twelve metres, and at the planks of the tower and the barn:
    // wood on wood and then nothing. Tin and creaking timber sing, so they are not heard here.
    this.way+=v*dt
    if(this.way>(floor==='planks'?3.4:12)) {
      this.way=0
      this.play('thunk',(floor==='planks'?.2:.13)*Math.min(1,.1+rattle*.55+v*.008),{gap:.1,pitch:1})
    }
  }
  tick(dt:number) {this.clock+=dt}
  hush() {this.wind?.stop(.4);this.wind=undefined}
  dispose() {this.hush()}
}
