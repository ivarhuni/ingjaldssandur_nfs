import { CatmullRomCurve3, MathUtils, Vector3 } from 'three'
import { makeView, viewTurn, type Ground, type View } from './cutscene-camera'
import { overHouses, ridge, type HouseGap } from './mission-ground'
import { wipeSeconds, type LensTheatre, type Wipe } from './mission-lens'

// Whoever holds the lens. A mission says every frame which view play has; this
// decides what is shown: that view, a flight towards it, a film, or something
// that rolls past while the place behind it changes. A view that jumps without
// a word is caught here too, so no mission can cut hard by accident.

export type V3=readonly [x:number,y:number,z:number]
/** Where something stands. yaw is the game's own: 0 faces north (-z) and grows clockwise. */
export interface Stand {x:number,z:number,yaw:number,y?:number}
type Spot=V3|(()=>{x:number,y:number,z:number})
export interface Look {
  /** In the valley: x, metres above the ground there, z. With `on`: right of it, above it and ahead of it. A function gives a place as it is. */
  readonly eye:Spot
  readonly aim:Spot
  readonly fov?:number
}
export interface KitShot {
  readonly secs:number
  readonly from:Look
  readonly to?:Look
  /** Places for the lens on its way, for a flight round something. */
  readonly via?:readonly V3[]
  /** What the numbers hang on, now: a machine, a person, a house. */
  readonly on?:()=>Stand
  readonly ease?:'soft'|'in'|'out'|'even'
  /** How it comes after the one before: behind a wipe, or the lens flies there (join seconds, .9 unless said). */
  readonly wipe?:Wipe
  readonly join?:number
  /** There is a wall between here and play. Whoever leaves the film here comes through this wipe instead of flying; the mission has it ready (MissionKit.wipes). */
  readonly apart?:Wipe
  /** A line of the host at its start. */
  readonly say?:string
  readonly begin?:()=>void
  /** Every frame, t seconds into the shot. */
  readonly act?:(t:number,dt:number)=>void
}
export interface FilmOptions {
  /** The players have the pedals again. Also called when the film is skipped. */
  readonly after?:()=>void
  /** Seconds to fly from the last shot into the view of play. */
  readonly land?:number
  /** How the film begins, when it does not begin where play stands. */
  readonly wipe?:Wipe
}
export interface CutOptions {
  readonly seconds?:number
  /** The players keep the pedals. */
  readonly play?:boolean
  readonly after?:()=>void
  readonly way?:1|-1
}

const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v))
const eases={soft:(u:number)=>u*u*u*(u*(6*u-15)+10),in:(u:number)=>u*u*(1.6-.6*u),out:(u:number)=>1-(1-u)**2.4,even:(u:number)=>u} as const
/** Soft at the end, and leaves with the speed it has. */
const glide=(u:number)=>1-(1-u)**3*(1+1.6*u)
const copy=(from:View,to:View)=>{to.eye.copy(from.eye);to.aim.copy(from.aim);to.fov=from.fov;return to}
const one=new Vector3(), two=new Vector3(), turn=2*Math.PI
/** Which way round, and how far, the last flight turned the lens. */
export const turned={by:0}
/** Between two views, u from 0 to 1. The lens turns like a head, evenly round its axis, also when it has to look the other way.
 *  `near`: the turn it is already on, so that it never changes its mind half way there. */
export function turnViews(from:View,to:View,u:number,out:View,near=0) {
  one.subVectors(from.aim,from.eye)
  two.subVectors(to.aim,to.eye)
  const a=one.length()||1, b=two.length()||1, y0=Math.atan2(one.x,one.z), y1=Math.atan2(two.x,two.z), p0=Math.asin(clamp(one.y/a,-1,1)), p1=Math.asin(clamp(two.y/b,-1,1))
  const by=turned.by=near+(((y1-y0-near)%turn+turn*1.5)%turn-Math.PI)
  const y=y0+by*u, p=p0+(p1-p0)*u, d=a+(b-a)*u, flat=Math.cos(p)*d
  out.eye.lerpVectors(from.eye,to.eye,u)
  out.aim.set(out.eye.x+Math.sin(y)*flat,out.eye.y+Math.sin(p)*d,out.eye.z+Math.cos(y)*flat)
  out.fov=MathUtils.lerp(from.fov,to.fov,u)
  return out
}
const clearance=.45
/** Seconds of a held press that leaves a film, and the seconds it may not be left. */
const holdToLeave=.65, sure=.5

export interface CutHouse {
  theatre?:LensTheatre
  /** Keep the picture that was last drawn. False when it could not. */
  keep():boolean
  wipes:readonly Wipe[]
  /** What hides a jump that nobody announced, when the mission knows better than turn and turn about. */
  pick?():Wipe|undefined
  swish?(kind:Wipe,seconds:number):void
  mark?():void
  /** Metres to the nearest wall. */
  gap?:HouseGap
}
interface Running {shots:readonly KitShot[], i:number, t:number, options:FilmOptions, /** It begins without a flight. */ fresh:boolean, landing?:number, /** How far the flight under way has to rise. */ rise?:number, path?:CatmullRomCurve3}

export class MissionCut {
  /** The view play has. */
  readonly asked=makeView()
  /** The last picture came from a film that cuts inside itself (CutscenePlayer). */
  filming=false
  private filmed_=false
  private readonly seen=makeView()
  private readonly next=makeView()
  private readonly rush=new Vector3()
  private readonly out=makeView()
  private readonly from=makeView()
  private started=false
  private lastDriver?:unknown
  private running?:Running
  private travel?:{t:number,secs:number,lift:number,held:boolean,after?:()=>void,/** The short way down out of the sky. */ down?:boolean}
  private change?:{run?:()=>void|Promise<void>,after?:()=>void,done:boolean,held:boolean}
  private coming?:{t:number,secs:number,path?:CatmullRomCurve3,aim:Vector3}
  private pressed=0
  private free=true
  private turnOf=0
  private step=0
  /** How far the flight under way had come, and which way round it turns. */
  private swept=1
  private round=0
  /** What play asked for a picture ago, to see it change its mind while the lens is on its way. */
  private readonly was=makeView()
  private sure=false

  constructor(private readonly ground:Ground,private readonly house:CutHouse) {}

  /** The lens is not where play wants it, and the pedals wait. */
  get holding() {return !!this.running||!!this.coming||!!this.travel?.held||!!this.change?.held}
  get filmed() {return !!this.running||!!this.coming}
  get busy() {return this.holding||!!this.travel||!!this.house.theatre?.running}

  /** The first seconds of a mission: down from the sky to where play stands. */
  arrive(secs=5.2) {this.coming={t:0,secs,aim:new Vector3()};this.down=true}
  /** No flight after all: the lens is with play from the first picture. */
  stay() {if(this.down){this.coming=undefined;this.down=false}}
  /** That flight has the lens, also the short way down after a press has left it. */
  get arriving() {return this.down}
  private down=false

  film(shots:readonly KitShot[],options:FilmOptions={}) {
    if(!shots.length) {options.after?.();return}
    this.coming=undefined
    this.down=false
    this.travel=undefined
    this.running={shots,i:0,t:0,options,fresh:!this.started||!!(options.wipe??shots[0].wipe)}
    this.pressed=0
    this.free=false
    const kind=options.wipe??shots[0].wipe
    if(kind&&this.started)this.wipe(kind)
    else copy(this.seen,this.from)
    shots[0].begin?.()
  }
  cut(kind:Wipe|'travel',run?:()=>void|Promise<void>,{seconds,play=false,after,way}:CutOptions={}) {
    if(kind==='travel') {
      void run?.()
      this.fly(seconds,!play,after)
      return
    }
    const {theatre}=this.house
    if(!theatre) {void run?.();after?.();return}
    this.settle()
    // Something that sweeps past needs the old picture at once. Something that
    // covers all of it lets the old place live until then.
    const kept=(kind==='bale'||kind==='page')&&this.house.keep()
    theatre.begin(kind,{still:kept,seconds,way:way??this.side()})
    this.house.swish?.(kind,seconds??wipeSeconds[kind])
    this.change={run,after,done:false,held:!play}
    if(kept)this.turnOver()
  }
  /** Leave the film now, as if its press had been held. */
  leave() {
    const {running,coming}=this
    if(coming) {
      // Straight down from wherever the lens is by now.
      this.coming=undefined
      this.fly(undefined,true)
      this.travel!.down=true
      return
    }
    if(!running||running.landing!==undefined)return
    const {apart}=running.shots[running.i]
    // The lens is with play from now on, and that is no jump to be hidden.
    if(apart) {this.wipe(apart);copy(this.asked,this.seen);this.rush.set(0,0,0)}
    running.i=running.shots.length-1
    running.landing=apart?Infinity:0
    running.rise=undefined
    copy(this.seen,this.from)
  }

  private side():1|-1 {return ++this.turnOf%2?1:-1}
  private wipe(kind:Wipe,seconds=wipeSeconds[kind]) {
    const {theatre}=this.house
    if(!theatre)return
    this.settle()
    const still=this.house.keep()
    theatre.begin(kind,{still,seconds,way:this.side()})
    this.house.swish?.(kind,seconds)
  }
  /** A change that was still under way is over at once. */
  private settle() {
    const {change}=this
    this.change=undefined
    if(!change)return
    if(!change.done)void change.run?.()
    change.after?.()
  }
  private turnOver() {
    const {change}=this, {theatre}=this.house
    if(!change||change.done)return
    change.done=true
    const later=change.run?.()
    if(!later)return
    theatre?.wait(true)
    void Promise.resolve(later).catch(error=>console.error(error)).then(()=>theatre?.wait(false))
  }
  private fly(seconds?:number,held=false,after?:()=>void) {
    copy(this.seen,this.from)
    this.travel={t:0,secs:seconds??0,lift:0,held,after}
  }

  /** Before the mission's update. */
  frame(dt:number,press:boolean) {
    const {change,running}=this, {theatre}=this.house
    if(change) {
      if(!change.done&&theatre?.covered)this.turnOver()
      if(change.done&&theatre?.progress!==undefined&&theatre.progress>.62)change.held=false
      if(change.done&&!theatre?.running) {this.change=undefined;change.after?.()}
    }
    if(this.filmed) {
      // A pedal held from before does not leave the film: it has to be a new one.
      if(!press)this.free=true
      const age=running?running.t+running.i:this.coming!.t
      this.pressed=press&&this.free&&age>sure?this.pressed+dt:0
      if(this.pressed>=holdToLeave) {this.pressed=0;this.free=false;this.leave()}
    } else {this.pressed=0;this.free=false}
    if(running)this.run(running,dt)
    if(this.coming) {
      this.coming.t+=dt
      if(this.coming.t>=this.coming.secs)this.coming=undefined
    }
    if(this.travel) {
      const {travel}=this
      travel.t+=dt
      if(travel.secs&&travel.t>=travel.secs) {this.travel=undefined;travel.after?.()}
    }
    if(!this.coming&&!this.travel)this.down=false
  }
  private run(film:Running,dt:number) {
    const {options,shots}=film
    if(film.landing!==undefined) {
      film.landing+=dt
      if(film.landing>=(options.land??1.4)) {this.running=undefined;options.after?.()}
      return
    }
    film.t+=dt
    const shot=shots[film.i]
    shot.act?.(film.t,dt)
    if(film.t<shot.secs)return
    if(film.i===shots.length-1) {
      copy(this.seen,this.from)
      film.landing=0
      film.rise=undefined
      return
    }
    film.t-=shot.secs
    film.i++
    film.path=undefined
    const next=shots[film.i]
    if(next.wipe)this.wipe(next.wipe)
    copy(this.seen,this.from)
    film.rise=undefined
    next.begin?.()
  }

  private spot(at:Spot,on:Stand|undefined,out:Vector3) {
    if(typeof at==='function') {const {x,y,z}=at();return out.set(x,y,z)}
    const [x,y,z]=at
    if(!on)return out.set(x,this.ground(x,z)+y,z)
    const s=Math.sin(on.yaw),c=Math.cos(on.yaw), px=on.x+x*c+z*s, pz=on.z+x*s-z*c
    return out.set(px,(on.y??this.ground(on.x,on.z))+y,pz)
  }
  private readonly a=new Vector3()
  private readonly b=new Vector3()
  private shotView(film:Running,out:View) {
    const shot=film.shots[film.i], on=shot.on?.(), u=eases[shot.ease??'soft'](clamp(film.t/shot.secs))
    const {a,b}=this, {from}=shot, to=shot.to??from
    this.spot(from.eye,on,out.eye)
    this.spot(to.eye,on,b)
    if(shot.via?.length) {
      if(!film.path||on)film.path=new CatmullRomCurve3([out.eye.clone(),...shot.via.map(p=>this.spot(p,on,new Vector3())),b.clone()],false,'centripetal')
      film.path.getPoint(u,out.eye)
    } else out.eye.lerp(b,u)
    this.spot(from.aim,on,out.aim)
    out.aim.lerp(this.spot(to.aim,on,a),u)
    out.fov=MathUtils.lerp(from.fov??44,to.fov??from.fov??44,u)
    return out
  }
  private over(from:View,to:View) {return this.house.gap?overHouses(this.house.gap,from.eye,to.eye,this.ground):0}
  private lift(view:View) {view.eye.y=Math.max(view.eye.y,this.ground(view.eye.x,view.eye.z)+clearance);return view}

  /** What the lens shows, now that play asks for this. */
  view(eye:Vector3,aim:Vector3,fov:number,dt:number,driver?:unknown):View {
    const {asked,out,from}=this
    asked.eye.copy(eye)
    asked.aim.copy(aim)
    asked.fov=fov
    if(!this.started) {this.started=true;copy(asked,this.seen);this.lastDriver=driver}
    this.step=dt
    // It changed its mind on the way: a new flight, from where the lens is now.
    if(this.travel&&this.sure&&dt>0&&(this.was.eye.distanceTo(eye)>2.6+dt*70||viewTurn(this.was,asked)>16+dt*260))
      this.fly(undefined,this.travel.held,this.travel.after)
    copy(asked,this.was)
    this.sure=true
    const film=this.filming
    this.filming=false
    if(this.coming)return this.fall(this.coming)
    const {running,travel}=this
    if(running) {
      if(running.landing!==undefined) {
        const land=running.options.land??1.4, u=land>0?clamp(running.landing/land):1
        this.sweep(from,asked,eases.soft(u),out,u,running.rise??=this.over(from,asked))
        return this.lift(out)
      }
      this.shotView(running,out)
      const shot=running.shots[running.i], join=(running.i?shot.wipe:running.fresh)?0:shot.join??.9
      if(running.t<join)this.sweep(from,copy(out,this.next),eases.soft(running.t/join),out,running.t/join,running.rise??=this.over(from,out))
      return this.lift(out)
    }
    if(travel) {
      if(!travel.secs) {
        const far=from.eye.distanceTo(eye)
        travel.secs=clamp(.65+far*.014+viewTurn(from,asked)*.005,.7,2.6)
        travel.lift=Math.max(far>14?Math.min(22,far*.13):0,this.over(from,asked))
      }
      const u=clamp(travel.t/travel.secs)
      this.sweep(from,asked,glide(u),out,u,travel.lift)
      // Down there somebody stands: they stay in the picture all the way.
      if(travel.down)out.aim.lerpVectors(from.aim,asked.aim,glide(u))
      return this.lift(out)
    }
    // Nobody announced anything. Does the view jump all the same?
    const jumped=!film&&!this.filmed_&&this.jumps(asked,dt)
    const cutIn=film!==this.filmed_&&this.jumps(asked,dt)
    this.filmed_=film
    if((jumped||cutIn)&&!this.house.theatre?.running&&!this.change) {
      const far=this.seen.eye.distanceTo(eye), hide=this.house.pick?.()
      if(!hide&&far<46&&!cutIn&&(driver===this.lastDriver||far<16)) {
        this.fly()
        this.lastDriver=driver
        return this.view(eye,aim,fov,0,driver)
      }
      this.wipe(hide??this.house.wipes[this.turnOf%this.house.wipes.length])
    }
    this.lastDriver=driver
    return copy(asked,out)
  }
  /** The next picture may stand anywhere: this one goes over into it. */
  dissolve(seconds?:number) {this.wipe('fade',seconds)}
  /** Play is over and somebody else has the lens: keeps what play asks for, and tells where the lens is. */
  rest(eye:Vector3,aim:Vector3,fov:number):View {
    const {asked}=this
    asked.eye.copy(eye)
    asked.aim.copy(aim)
    asked.fov=fov
    if(!this.started) {this.started=true;copy(asked,this.seen)}
    return copy(this.seen,this.out)
  }
  /** Play begins anew somewhere: the next picture stands there at once, and nothing is laid over the jump. */
  here() {this.travel=undefined;this.started=false;this.rush.set(0,0,0)}
  /** Whether a view stands somewhere the lens cannot have come to in one frame. */
  private jumps(view:View,dt:number) {
    const {seen,rush}=this, step=Math.max(dt,1/240)
    const reach=this.a.copy(seen.eye).addScaledVector(rush,step).distanceTo(view.eye), allowed=1.6+rush.length()*step*1.5+step*30
    return reach>allowed||viewTurn(seen,view)>14+step*260
  }
  /** From one view to another round a rising arc. u is eased, raw is time. */
  private sweep(from:View,to:View,u:number,out:View,raw:number,lift=0) {
    // Every flight begins at 0 and picks its side there.
    turnViews(from,to,u,out,raw<this.swept?0:this.round)
    this.swept=raw
    this.round=turned.by
    if(lift) {
      const up=Math.sin(Math.PI*clamp(raw))*lift
      out.eye.y+=up
      out.aim.y+=up*.55
    }
    return out
  }
  /** Whether a way down keeps off every roof and wall. */
  private clears(path:CatmullRomCurve3) {
    const {gap}=this.house, p=this.a
    if(gap)for(let i=0;i<60;i++) {
      path.getPoint(i/60,p)
      if(gap(p.x,p.z)<1.2&&p.y<this.ground(p.x,p.z)+ridge)return false
    }
    return true
  }
  // Out of the sky: over the valley, in a bend, and down behind whoever is there.
  private fall(coming:{t:number,secs:number,path?:CatmullRomCurve3,aim:Vector3}) {
    const {asked,out,ground}=this, {eye,aim,fov}=asked
    const dx=aim.x-eye.x, dz=aim.z-eye.z, d=Math.hypot(dx,dz)||1, fx=dx/d, fz=dz/d
    if(!coming.path) {
      const way=(turn:number,side:number)=>{
        const c=Math.cos(turn), s=Math.sin(turn), gx=fx*c-fz*s, gz=fz*c+fx*s
        const at=(back:number,side:number,up:number)=>{
          const x=eye.x-gx*back-gz*side, z=eye.z-gz*back+gx*side
          return new Vector3(x,Math.max(ground(x,z)+up*.5,ground(eye.x,eye.z)+up),z)
        }
        return new CatmullRomCurve3([at(175,side*96,78),at(112,side*66,52),at(52,side*30,24),at(16,side*8,8),new Vector3().copy(eye)],false,'centripetal')
      }
      // With a house at its back the lens comes down from further round, never through the roof.
      const side=(eye.x*7+eye.z*3)%2>0?1:-1, ways=[0,.45,.9,1.35,1.8].flatMap(a=>[[a*side,side],[-a*side,side],[a*side,-side],[-a*side,-side]] as const)
      const free=ways.find(([turn,side])=>this.clears(way(turn,side)))??ways[0]
      coming.path=way(...free)
      coming.aim.set(eye.x+fx*(d+18),ground(eye.x+fx*(d+18),eye.z+fz*(d+18))+4,eye.z+fz*(d+18))
    }
    const raw=clamp(coming.t/coming.secs), u=1-(1-raw)**2.1*(1+.5*raw), {points}=coming.path
    points[points.length-1].copy(eye)
    coming.path.getPoint(clamp(u),out.eye)
    out.aim.copy(coming.aim).lerp(aim,eases.soft(clamp((u-.45)/.55)))
    out.fov=MathUtils.lerp(52,fov,eases.soft(raw))
    return this.lift(out)
  }
  /** The view of the last picture. Motocross and the birthday cake let their own lens go along with it at the end
   *  (they know the kit through src/missions/motokross/frame.ts). */
  get last():Readonly<View> {return this.seen}
  /** What was drawn in the end, for the next jump to be measured from. */
  shown(view:View) {
    if(this.step>0)this.rush.subVectors(view.eye,this.seen.eye).divideScalar(this.step)
    if(this.rush.lengthSq()>140*140)this.rush.setLength(20)
    copy(view,this.seen)
  }
}
