import type { Object3D } from 'three'
import { Vector3 } from 'three'
import type { FieldContext } from '../../field'
import type { Drive } from '../../types'
import type { MissionField } from '../mission'
import { missionKit, type MissionKit } from '../../mission-kit'
import { Places } from '../../sub-place'
import { lampsOut, soakAll, waters } from '../../sub-light'
import { SubBoat } from '../../sub-boat'
import { SubSound } from '../../sub-sound'
import { Hands } from '../../sub-hands'
import { clamp, stuff } from '../../sub-make'
import { tr } from '../../i18n'
import { Gift, giftSizes, snowLight } from './gifts'
import { Pack } from './pack'
import { Heath } from './heath'
import { bed, Fjord } from './fjord'
import { Door, wholeShadow } from './door'
import { floor, Shore } from './shore'
import { Sledge } from './sledge'
import { skyFov, type Part } from './part'
import { keepTrip, readTrip } from './trip'
import { lines } from './words'
import { storyVoiceClips } from '../../story-voices'
import { closing } from '../../closing'

// The Christmas submarine. Four steps, one after the other: wrap the presents
// at home, over the heath, under the ice, and to the door. Held W does all of
// it. The lens never cuts: between two steps it goes up to the sky and comes
// down again somewhere else.

export function begin(ctx:FieldContext,resume:boolean,_confirm:()=>string):MissionField {return new Jolakafbatur(ctx,resume)}

/** Seconds up to the sky, and down again: two at most. Out of the room it takes a little longer, for there the lens must first come to the window. */
const rise=(from:number)=>from===1?1.2:.95, down=1.05
/** Seconds the players have to themselves before the first line is told, and into the third step before the second one. */
const quiet=3
/** Seconds without a word before another line, at least. */
const apart=8

const jobs=[
  ()=>tr('Wrap the Christmas presents','Pakkið inn jólagjöfunum'),()=>tr('Drive over the heath with the presents','Keyrið með pakkana yfir heiðina'),
  ()=>tr('Sail under the ice','Siglið undir ísinn'),()=>tr('Take the presents to Viðar and Ragnar Flóki','Farið með pakkana til Viðars og Ragnars Flóka'),
]
export class Jolakafbatur implements MissionField {
  phase:'intro'|'drive'|'outro'|'done'='drive'
  get errand() {return jobs[this.part-1]()}
  readonly parts=4
  /** The step that is played, from 1. */
  part=1
  private readonly kit:MissionKit
  private readonly places:Places
  private readonly hands:Hands
  private readonly sound:SubSound
  readonly steps:readonly Part[]
  readonly pack:Pack
  readonly gifts:readonly Gift[]
  /** The place behind the lens was exchanged in this frame. */
  changed=false
  readonly heath:Heath
  readonly fjord:Fjord
  readonly door:Door
  private travel?:{t:number,readonly up:number}
  /** Seconds the players have had in this step. */
  private age=0
  private note=0
  /** Seconds since everything was done: the picture stands, then comes the frame's own end. */
  private ended=0
  private won=false
  private greeted=false
  /** The first line is still to come. */
  private untold=false
  /** Why it takes a boat is still to be told, once in the whole mission. */
  private unexplained=true
  /** Seconds since somebody spoke. */
  private hushed=apart
  /** Whoever has done nothing for twelve seconds hears once more where they are going. Once in the whole mission. */
  private reminded=false
  /** Nothing that lives in the valley is out on this evening. */
  private readonly alive?:Object3D
  private readonly eye=new Vector3()
  private readonly aim=new Vector3()
  private readonly tune
  constructor(private readonly ctx:FieldContext,resume:boolean) {
    this.tune=ctx.tune(ctx.car)
    const kit=this.kit=missionKit(ctx), of=stuff('Things of the mission')
    kit.words(lines);kit.wipes('surface','fade')
    this.places=new Places(ctx)
    this.hands=new Hands(ctx)
    this.sound=new SubSound(ctx,['paper','thump']);ctx.prepareCue?.('kid-vidar-laugh');ctx.prepareCue?.('kid-ragnar-squeal')
    const gifts=this.gifts=giftSizes.map(s=>new Gift(s,of))
    const room=this.places.add('room',{sky:true,key:.02,edge:.02,fill:.18,mirror:.5,fillTint:0xffd8a8,groundTint:0x8a5a34},()=>0)
    // The window looks the way the snowmobile will go.
    room.rotation.y=-Math.PI/2
    this.pack=new Pack(room,of,gifts,this.sound);this.pack.lead=ctx.driverHero?.()??'aron'
    const sledge=new Sledge(of,gifts);this.heath=new Heath(ctx,sledge)
    // One shore for the third step and the last one, and the water under it.
    const night={sky:true,fog:.00052,mirror:.9} as const, shore=new Shore(this.places.add('shore',night,floor),of), boat=SubBoat.now('snowmobile')
    this.door=new Door(shore,of,boat,sledge,gifts,this.sound,(name,pan)=>{ctx.sceneCue?.(name,{gain:.8,pan,distance:6})})
    this.fjord=new Fjord(ctx,shore,this.places.add('under',{water:waters.ice,mirror:.4},bed),of,boat,sledge,this.heath,this.sound,this.door,way=>this.surface(way))
    this.steps=[this.pack,this.heath,this.fjord,this.door]
    this.alive=(ctx.root.parent??ctx.root).getObjectByName('Wildlife')
    // The two who are glad at the end stand in the light of this house.
    const glad=ctx.root.getObjectByName('Celebration');if(glad) {soakAll(glad);wholeShadow(glad)}
    // The first step is the beginning, also for whoever comes from the shelf: with its film and the errand. Only a later one is resumed.
    const {part}=readTrip()
    this.skipTo(resume&&part>1?part:0)
  }
  private get step() {return this.steps[this.part-1]}
  advance() {}
  /** 0 is the opening. */
  skipTo(part:number) {
    this.travel=undefined;this.ended=0;this.greeted=this.untold=false;this.unexplained=true
    this.begin(clamp(Math.round(part),1,this.steps.length))
    if(part>0)return
    const {eye,via,aim,last,table}=this.pack.opening
    this.phase='intro'
    this.kit.film([{secs:2.1,from:{eye,aim,fov:46},to:{eye:via,aim,fov:44}},{secs:2.0,join:1.2,ease:'out',from:{eye:via,aim:table,fov:44},to:{eye:last,aim:table,fov:42}}],
      {land:1.2,after:()=>{this.phase='drive';this.untold=true}})
  }
  private begin(part:number) {
    this.part=part;this.age=0;this.heath.show(false);this.fjord.rest()
    // The heath stands on the valley's own ground.
    if(this.step===this.heath)this.places.go(undefined)
    this.step.enter()
    keepTrip({part})
  }
  update(dt:number,input:Drive) {
    const d=Math.min(.05,dt), {kit,places,travel}=this, playing=kit.playing&&!travel&&!this.ended
    this.hands.read(input,d,playing)
    lampsOut();snowLight.value.set(0,0,0)
    // My own ways between the places are no jump.
    kit.filming()
    if(this.note>0&&(this.note-=d)<=0)this.ctx.chime?.(698)
    let {step}=this
    if(playing) {this.age+=kit.host.busy?0:d;this.sign()}
    if(this.untold&&playing&&this.age>=quiet) {this.untold=false;this.tell('sub-xmas-start')}
    this.hushed=kit.host.busy?0:this.hushed+d
    if(this.unexplained&&playing&&step===this.fjord&&this.age>=quiet&&this.hushed>=apart&&this.fjord.calm) {this.unexplained=false;this.tell('sub-xmas-ice')}
    const up=travel?.up??0
    if(travel) {
      travel.t+=d
      // The ridge of the one place melts into the ridge of the other.
      if(travel.t-d<up&&travel.t>=up) {this.melt('fade',.6);this.begin(this.part+1);step=this.step}
      if(travel.t>=up+down)this.travel=undefined
    }
    step.update(d,this.hands);step.light()
    if(this.part<3)this.sound.run(0,0,0)
    let {fov}=step
    this.eye.copy(step.eye);this.aim.copy(step.aim)
    if(this.travel) {
      const out=travel!.t<up, u=clamp(out?travel!.t/up:(travel!.t-up)/down), k=u*u*(3-2*u)
      if(out)step.leave?.(u,this.eye,this.aim)
      else step.arrive?.(u,this.eye,this.aim)
      if(out?step.leave:step.arrive)fov+=(skyFov-fov)*(out?k:1-k)
    } else if(this.ended) {
      // By the clock on the wall: the words and the music go by it too.
      this.ended+=dt
      if(this.ended>.3&&!this.greeted) {this.greeted=true;this.tell('sub-xmas-end')}
      if(this.ended>closing&&!this.won)this.finish()
    } else if(step.done) {
      this.answer()
      if(this.part<this.steps.length)this.travel={t:0,up:rise(this.part)}
      else {this.ended=.001;this.phase='outro';this.kit.won();keepTrip({part:1,given:true})}
    }
    if((playing||travel)&&this.phase==='drive')kit.steps(travel&&travel.t<up?this.part:this.part-1,this.parts,{title:tr('The submarine','Jólakafbáturinn')})
    if(this.alive)this.alive.visible=false
    this.changed=places.now!==step.place
    if(this.changed)places.go(step.place)
    if(step.place) {const root=places.root(step.place);root.updateMatrixWorld();root.localToWorld(this.eye);root.localToWorld(this.aim)}
    if(step!==this.heath)this.ctx.motor?.(d,0,0,false,0,false,this.ctx.car,this.tune,{x:0,z:0,parked:true})
    this.ctx.draw(this.eye,this.aim,fov,dt,step.driver,step.speed??0)
    places.hold()
  }
  /** The frame's own way through the surface: the last picture is kept, and the line of the water parts it from the new one. */
  private surface(way:1|-1) {this.melt('surface',1.3,way)}
  /** The picture that stands goes over into the next one. */
  private melt(how:'surface'|'fade',seconds:number,way:1|-1=1) {
    const {theatre,house}=this.kit
    if(theatre&&house.again?.())house.over?.(r=>{theatre.keep(r);theatre.begin(how,{still:true,seconds,way})})
  }
  /** A line, once somebody has spoken it. Who cannot read has nothing from words on the glass. */
  private tell(id:string) {if(storyVoiceClips[id])this.kit.say(id)}
  /** One soft answer when a step is done: two struck notes, a fourth apart. */
  private answer() {this.kit.guide.clear();this.ctx.chime?.(523);this.note=.22}
  /** W, for three seconds at the start of a step, and again when nothing has been held for six. */
  private sign() {
    const {still}=this.hands, on=this.age<3||still>6
    if(still>12&&this.part<4&&!this.reminded&&this.hushed>=apart) {this.reminded=true;this.tell('sub-xmas-start')}
    if(on)this.kit.guide.step('work',{key:'throttle',press:'hold',waited:still>6,after:[1e9,1e9]})
    else this.kit.guide.clear()
  }
  private finish() {
    this.won=true
    this.kit.win({summary:tr('The presents have arrived.','Pakkarnir eru komnir.'),who:[],...this.door.over()})
  }
  dispose() {this.fjord.dispose();this.heath.dispose();this.places.dispose()}
}
