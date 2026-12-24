import type { Group, Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { MissionCut, type CutOptions, type FilmOptions, type KitShot, type Stand } from './mission-cut'
import { MissionGuide } from './mission-guide'
import { ArrivalHands, IdleHands } from './mission-hands'
import { MissionHost, type Speaker } from './mission-host'
import { LensTheatre, type Wipe } from './mission-lens'
import { MissionWin, flavours, type Flavour, type Win } from './mission-win'
import { houseGap } from './mission-ground'
import { takeFocus } from './focus'
import type { View } from './cutscene-camera'
import type { FieldContext } from './field'
import type { MissionGroup } from './missions/mission'
import type { Drive, VehicleModel } from './types'

// The frame round every mission: what comes before play, between its parts and
// after it. One kit a field, made by main.ts, which also runs it, so an old
// mission has it without knowing. A mission asks for it in its constructor:
//
//   private readonly kit=missionKit(ctx)
//
// and then
//   kit.film(shots)            an opening, or a film between two parts
//   kit.cut('bale',change)     another place, hidden by something that passes
//   kit.say('dig-1')           a line of the host
//   kit.guide.step(...)        shows what to do, more and more clearly
//   kit.win({...})             the celebration, instead of ctx.end
// While kit.playing is false the pedals are already let go for you: go on
// drawing, and stop your clocks. Call ctx.draw once in every update with the
// view play would have. The kit takes the lens from there and gives it back.

export type { KitShot, Look, Stand, V3 } from './mission-cut'
export type { Wipe } from './mission-lens'
export type { GuideStep } from './mission-guide'
export type { Line, Speaker } from './mission-host'
export type { Win } from './mission-win'

/** What the game gives the kit. Every part may be absent: then the kit runs without a picture. */
export interface KitHouse {
  id:string
  title:string
  group?:MissionGroup
  /** The mission's own drawing: what stands inside an SVG of 72 by 72. */
  picture?:string
  /** Two people play. */
  pair?:boolean
  /** Arrive from the air in the first seconds. */
  arrive?:boolean
  /** The pedal throws here instead of driving. */
  throws?:boolean
  /** Whoever touches no key is driven to the end. */
  idles?:boolean
  /** false: nothing is won here, so no celebration is made ready. */
  feast?:boolean
  /** What this mission's celebration has of its own, when the game knows it better than the mission. */
  flavour?:Partial<Flavour>
  over?(draw:(r:WebGLRenderer,view:PerspectiveCamera,scene:Scene)=>void):void
  /** The last picture once more on the canvas. False when there is none. */
  again?():boolean
  sound?:KitSound
  /** The save: called as soon as it is won, before anything is shown. */
  won?(score:number|undefined):void
  /** The show has reached its card. */
  card?(summary:string,score:number|undefined):void
}
export interface KitSound {
  cheer?():void
  cue?(name:import('./scene-cues').SceneCueName,gain?:number,pan?:number):void
  note?(hz:number):void
  swish?(kind:Wipe,seconds:number):void
  /** The valley itself falls silent for the end, and is back for the next beginning. */
  still?(on:boolean):void
}

/** What a mission that stands still gets as its seconds. Not nothing: some of them divide by it. */
const standing=1e-4

export class MissionKit {
  readonly theatre?:LensTheatre
  readonly cuts:MissionCut
  readonly guide:MissionGuide
  readonly host:MissionHost
  readonly party?:MissionWin
  /** What hides a jump of the lens nobody announced. */
  pick?:()=>Wipe
  private readonly layer?:HTMLElement
  private readonly send:FieldContext['draw']
  private readonly flavour:Flavour
  private ended=false
  private prepared=false
  private driver?:VehicleModel
  private speed=0
  private seconds=0
  private readonly hands:ArrivalHands
  private readonly idle=new IdleHands()

  constructor(private readonly ctx:FieldContext,readonly house:KitHouse) {
    this.send=ctx.draw
    this.hands=new ArrivalHands(house.throws)
    this.flavour={...flavours[house.group??(ctx.winter?'winter':'farm')],...house.flavour}
    const seen=!!house.over&&typeof document!=='undefined'
    if(seen) {
      this.layer=document.createElement('div')
      this.layer.className='mission-kit'
      ctx.hud.append(this.layer)
      this.theatre=new LensTheatre()
      this.theatre.stock([...new Set([...this.flavour.wipes,...house.group?['page' as const]:[]])])
    }
    this.cuts=new MissionCut((x,z)=>ctx.ground(x,z),{theatre:this.theatre,keep:()=>this.keep(),wipes:this.flavour.wipes,pick:()=>this.pick?.(),
      swish:(kind,seconds)=>house.sound?.swish?.(kind,seconds),mark:()=>this.dress(),gap:seen?houseGap(ctx.track):undefined})
    this.host=new MissionHost(this.layer,ctx)
    this.guide=new MissionGuide(this.layer,ctx)
    if(seen&&house.feast!==false)this.party=new MissionWin(ctx,house,this.flavour,this.theatre!,this.cuts)
    if(house.arrive&&seen)this.cuts.arrive()
    house.sound?.still?.(false)
    this.dress()
  }

  /** The players play: no film, no change of place and no celebration has the lens. */
  get playing() {return !this.cuts.holding&&!this.winning}
  get winning() {return this.ended}
  /** The flight down out of the sky has the lens. The mission stands so long: it is only drawn. */
  get arriving() {return this.cuts.arriving}
  /** The beat of the celebration, for a machine that dances by itself. It stops with the dance. */
  get beat() {return this.party?.beat??0}
  /** Seconds since the win began. */
  get winTime() {return this.party?.time??0}

  // ---------- for a mission ----------
  /** Get wipes ready that the group does not bring by itself. In the constructor: it links their programs. */
  wipes(...kinds:Wipe[]) {this.theatre?.stock(kinds)}
  /** A film in the running world. Its last shot flies into the view play has. */
  film(shots:readonly KitShot[],options:FilmOptions={}) {
    if(!this.theatre) {options.after?.();return}
    this.cuts.film(shots.map(shot=>shot.say?{...shot,begin:()=>{shot.begin?.();this.say(shot.say!)}}:shot),options)
    this.dress()
  }
  /** To another place or another part. change runs once nothing of the old place shows; it may take its time. */
  cut(wipe:Wipe|'travel',change?:()=>void|Promise<void>,options:CutOptions={}) {
    if(!this.theatre) {void change?.();return}
    this.cuts.cut(wipe,change,options)
    this.dress()
  }
  /** Who says what. Once, in the constructor. */
  words(lines:Readonly<Record<string,Speaker>>) {this.host.words(lines)}
  /** One line at a time, after those already waiting. now: it goes first. */
  say(id:string,now=false) {this.host.say(id,now)}
  /** Keep a picture from here now, before anything has changed, and fly back to the same spot in the end. */
  before(view:{eye:Vector3,aim:Vector3,fov?:number}) {this.party?.keepBefore({eye:view.eye.clone(),aim:view.aim.clone(),fov:view.fov??42})}
  /** It is done. Everything after this is the kit's: the celebration, the medal, the way on. */
  win(win:Win) {
    if(this.ended)return
    this.ended=true
    this.guide.clear()
    this.house.won?.(win.score)
    if(!this.party) {this.house.card?.(win.summary,win.score);return}
    this.house.sound?.still?.(true)
    this.party.start(win,this.driver,()=>this.house.card?.(win.summary,win.score))
    if(this.flavour.dissolve||win.dissolve)this.cuts.dissolve()
    this.dress()
  }

  // ---------- for main.ts ----------
  /** Where the mission begins. One that goes on where it was left does not come down out of the sky again. */
  begins(phase:string|undefined) {
    if(phase!=='intro')this.cuts.stay()
    this.dress()
  }
  /** Where they dance after ctx.end, for a mission whose own ending stands in the way of the title. */
  floor?:Stand
  /** What lives on around them while they dance and stand there: a fire burns. */
  alive?:(dt:number)=>void
  /** Their dance begins with a short dissolve: the ending is a film whose lens has the machine between itself and them. Call wipes('fade') first. */
  dissolve=false
  /** ctx.end of a mission that knows nothing of the kit. */
  finish(summary:string,score?:number) {this.still=true;this.win({summary,score,at:this.floor,dissolve:this.dissolve})}
  /** The mission does not draw any more, so the kit does. */
  still=false
  /** Before the mission's update. Returns the seconds the mission may use. */
  frame(dt:number,input:Drive&{confirm?:boolean}) {
    // With two seats the pedals of a film are let go in the merged drive; each seat still tells of its own.
    const pressed=input.throttle>.5||input.item||!!input.confirm||!!this.ctx.pedals?.()?.some(Boolean)
    this.cuts.frame(dt,pressed)
    this.seconds=dt
    const {arriving}=this
    if(!arriving)this.host.frame(dt)
    this.guide.frame(dt,this.playing&&!this.host.busy)
    this.party?.frame(dt,pressed)
    this.dress()
    if(this.still)this.alive?.(dt)
    if(this.still&&this.party)this.draw(this.cuts.asked.eye,this.cuts.asked.aim,this.cuts.asked.fov,dt,this.driver,0)
    return arriving?Math.min(dt,standing):dt
  }
  /** The pedals the mission gets to see. */
  pedals<D extends Drive>(input:D):D {
    if(this.arriving)return this.hands.flying(input)
    if(this.playing) {
      const own=this.hands.landed(input)
      return this.house.idles?this.idle.press(own,this.seconds):own
    }
    return {...input,throttle:0,brake:this.ended?0:input.brake>0?0:0,steer:0,boost:false,item:false,handbrake:false,reset:false}
  }
  /** A film places the lens itself, and may cut inside itself. */
  filming() {this.cuts.filming=true}
  /** In place of the stage's own draw. */
  draw=(eye:Vector3,aim:Vector3,fov:number,dt:number,driver?:VehicleModel,speed=0)=>{
    this.driver=driver??this.driver
    this.speed=speed
    if(this.arriving)dt=this.seconds
    // The celebration has a lens of its own: where the mission would look now is neither a flight nor a change of place.
    const view:View=this.party?.on?this.party.view(this.cuts.rest(eye,aim,fov),dt):this.cuts.view(eye,aim,fov,dt,driver)
    this.cuts.shown(view)
    // The mission set the sharp stretch for its own view. From anywhere else all is sharp.
    if(view.eye.distanceToSquared(eye)>1)takeFocus()
    this.send(view.eye,view.aim,view.fov,dt,driver??(this.still?this.driver:undefined),this.speed)
    const {theatre}=this
    if(!theatre)return
    theatre.update(dt)
    this.house.over?.((r,camera,scene)=>{
      this.party?.shot(r)
      if(this.prepared)theatre.render(r,camera,scene)
    })
  }
  /** Behind the loading screen, after the stage has linked the field. */
  prepare() {
    if(!this.theatre)return
    this.house.over?.((r,camera,scene)=>this.theatre!.warm(r,camera,scene))
    this.party?.sleep(this.send)
    if(this.layer&&!this.layer.isConnected)this.ctx.hud.append(this.layer)
    this.guide.sleep()
    this.prepared=true
  }
  private keep() {
    let kept=false
    if(this.prepared&&this.house.again?.())this.house.over?.(r=>{this.theatre!.keep(r);kept=true})
    return kept
  }
  private worn=''
  private dress() {
    const {hud}=this.ctx, now=this.ended?'win':this.cuts.filmed?'film':this.cuts.holding?'cut':''
    if(!this.layer||now===this.worn)return
    this.worn=now
    if(now)hud.dataset.kit=now
    else delete hud.dataset.kit
  }
  dispose() {
    this.party?.dispose()
    this.guide.dispose()
    this.host.dispose()
    this.theatre?.dispose()
    this.layer?.remove()
    delete this.ctx.hud?.dataset?.kit
  }
}

/** The mission's kit. In a test, or anywhere without a picture, one that lets everything happen at once. */
export function missionKit(ctx:FieldContext):MissionKit {
  return ctx.kit??=new MissionKit(ctx,{id:'',title:'',card:(summary,score)=>ctx.end(summary,score)})
}
export type KitProp=Group|Object3D
