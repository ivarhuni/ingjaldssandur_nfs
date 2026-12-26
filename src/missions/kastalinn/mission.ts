import type * as T from 'three'
import type { FieldContext } from '../../field'
import type { Drive } from '../../types'
import { tr } from '../../i18n'
import type { MissionField } from '../mission'
import { BuildStep } from './build'
import { Evening, FlagStep } from './flag'
import { HaulStep } from './haul'
import { PaintStep } from './paint'
import { clearSilo, fetchHut, raiseHut } from '../../kept-hut'
import { keepHut, readHut, type Kept } from './save'
import { bench, SawStep } from './saw'
import { words } from './words'
import { Yard, clamp, site, type Step } from './yard'

// Kofinn á turninum: a small hut on top of the old silo at Brekka. Saw the wood,
// drive it up with the tractor, nail four walls and a roof, paint, raise the flag.

const jobs=[
  ()=>tr('Saw the boards','Sagið borðin'),()=>tr('Hoist the wood up on the tower','Hífið viðinn upp á turninn'),()=>tr('Nail the hut together','Neglið kofann saman'),
  ()=>tr('Paint the hut','Málið kofann'),()=>tr('Raise the flag','Dragið fánann að húni'),
]
export class HutMission implements MissionField {
  phase:'intro'|'drive'|'outro'|'done'='intro'
  get errand() {return jobs[this.now]()}
  readonly parts=5
  readonly y:Yard
  readonly saw:SawStep
  readonly haul:HaulStep
  readonly build:BuildStep
  readonly paint:PaintStep
  readonly flag:FlagStep
  readonly evening:Evening
  readonly steps:readonly Step[]
  /** The step they are at, from 0. */
  now=0
  private readonly kept:Kept
  /** Top left: the picture of the mission and a pip for every step. */
  private film=true
  /** Brings back the silo of the valley, and on it the hut once it is built. */
  private readonly back:()=>void
  /** The hut that stays is made ready while the film of the end runs, a little in each picture. */
  private stays?:ReturnType<typeof fetchHut>
  constructor(readonly ctx:FieldContext,resume:boolean) {
    const y=this.y=new Yard(ctx), kept=this.kept=readHut()
    let top:T.Object3D=ctx.root;while(top.parent)top=top.parent
    const back=clearSilo(top)
    this.back=()=>{back();raiseHut(top)}
    y.kit.words(words);y.kit.wipes('fade')
    // The coat measures the walls where they stand in the end, before anybody lays them down.
    this.paint=new PaintStep(y);this.evening=new Evening(y);this.flag=new FlagStep(y)
    this.saw=new SawStep(y);this.haul=new HaulStep(y);this.build=new BuildStep(y,this.haul)
    this.saw.leave=dt=>this.haul.gather(dt)
    this.build.hidden=()=>this.paint.ready()
    this.steps=[this.saw,this.haul,this.build,this.paint,this.flag]
    this.paint.colour=kept.colour
    this.paint.chosen=colour=>{kept.colour=colour;keepHut(kept)}
    if(!resume)kept.part=0
    if(kept.part)this.skipTo(kept.part+1)
    else this.begin(0,true)
  }
  private begin(i:number,jumped:boolean) {
    this.now=i;this.kept.part=i;keepHut(this.kept)
    this.evening.shown(i>2)
    this.steps[i].enter(jumped)
  }
  get sagaBusy() {return !this.y.kit.playing||this.phase==='outro'}
  advance() {}
  /** The beginning of a step, with everything before it done. 0: the opening. */
  skipTo(part:number) {
    const i=clamp(Math.floor(part)-1,0,this.steps.length-1)
    for(let k=0;k<i;k++)this.steps[k].whole()
    this.film=part<1
    if(part>0){this.phase='drive';if(this.y.kit.cuts.filmed)this.y.kit.cuts.leave()}
    this.y.cut();this.begin(i,true)
  }
  /** Down from the air to the saw, in one flight. */
  private open() {
    this.film=false
    let told=false
    this.y.kit.film([{secs:5.2,from:{eye:[site.x+37,33,site.z+42],aim:[site.x,13,site.z],fov:44},to:{eye:[bench.x+7.2,4.6,bench.z+6.4],aim:[bench.x-.2,.9,bench.z],fov:46},
      act:t=>{if(!told&&t>3){told=true;this.y.kit.say('kofi-1')}}}],{after:()=>{this.phase='drive'},land:1.6})
  }
  update(real:number,input:Drive) {
    if(this.phase==='done')return
    const {y,steps}=this, dt=Math.min(.05,real)
    if(this.film)this.open()
    y.read(input,dt);y.fx.begin(dt)
    if(this.phase==='outro') {
      if(this.stays?.next().done)this.stays=undefined
      if(!y.kit.winning&&this.evening.update(dt,real))this.win()
    } else if(steps[this.now].update(dt)) {
      const next=this.now+1
      if(next===1)y.kit.cut('travel',()=>{y.cut();this.begin(1,false)},{seconds:3.4})
      else if(next<steps.length)this.begin(next,false)
      // The flag is at the top: that is the hut done. Langamma has seen it from the yard.
      else {this.phase='outro';y.kit.won();y.kit.say('kofi-3');this.kept.part=0;this.kept.done=true;keepHut(this.kept);y.rest();this.stays=fetchHut(this.kept.colour)}
    }
    if(this.now>2)this.haul.park(dt)
    if(this.now>3)this.flag.tick(dt)
    this.paint.tick(dt);y.hut.update(dt);y.fx.end(dt,typeof innerHeight==='number'?innerHeight:900)
    y.draw(dt);if(this.phase==='drive')y.kit.steps(this.now,this.parts,{title:tr('The tower hut','Kofinn á turninum')})
  }
  private win() {
    const {y}=this
    y.kit.win({summary:tr('The hut on the tower is ready.','Kofinn á turninum er tilbúinn.'),at:{x:85.9,z:26.4,yaw:2.65},who:['arelia'],dissolve:true})
    this.evening.leave()
    if(!y.kit.party)this.phase='done'
  }
  dispose() {
    this.ctx.parkMotor?.()
    for(const s of this.steps)s.dispose?.()
    this.evening.dispose();this.y.dispose();this.back()
  }
}
export const begin=(ctx:FieldContext,resume:boolean)=>new HutMission(ctx,resume)
