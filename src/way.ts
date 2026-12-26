import * as T from 'three'
import type { FieldContext } from './field'
import { landAt } from './terrain-height'
import { WayBeacon } from './way-beacon'
import { WayEdge } from './way-edge'
import { wayAlong, wayMap, type Place, type Way, type WayMap } from './way-map'
import { toward, wayPaint, WayRibbon, type Curve } from './way-ribbon'

// One sign for "that way" in the whole game: a yellow line on the ground one
// would drive, and a still light where it ends. When the line is out of the
// picture, an arrowhead stands at that edge. Nothing in it is alive, nothing
// makes a sound, nothing moves by itself: things only fade in and out.
//
//   const way=wayFinder(ctx)                   // while the mission is built
//   way.to({x,z,radius:9,picture:icon})        // any time, also every frame
//   way.update(dt,{x,z,yaw,speed})             // every frame, after the car moved
//   way.dispose()

export type { Place } from './way-map'
export interface WayGoal extends Place {
  /** How close counts as there, and how wide the ring is. 0 or ring:false for none. */
  radius?:number
  /** Height, for a goal in the air. */
  y?:number
  /** An SVG as the panels draw them: it stands in white over the goal. */
  picture?:string
  /** 0 to 1: how far the job at the goal has come. The ring fills. */
  progress?:number
  ring?:boolean
  /** The light with the picture. */
  beacon?:boolean
  /** Straight over the open, for short hops across a farm. */
  open?:boolean
  /** The mission's own line, when it has one: the yellow line lies on that and ends
      beside the goal. Hand over the same array as long as the line is the same. */
  along?:readonly Place[]
}
export interface WayRider extends Place {
  yaw:number
  /** Metres a second. */
  speed:number
  /** Height, for whatever flies. */
  y?:number
  /** No wheel on the ground: the line waits until it stands again. */
  airborne?:boolean
  /** Set down somewhere else: a new way from there. */
  recovered?:boolean
}
export interface WayOptions {
  /** On the sea and in the air there are no roads: the line runs in one curve from the nose to the goal. */
  space?:'land'|'sea'|'air'
  /** Every way over the open rather than along the roads. */
  open?:boolean
  /** The surface under it, where that is not the ground: the sea and its waves. */
  surface?:(x:number,z:number)=>number
  /** For free play: whoever drives off is left alone. The line comes back when
      they stand still or come back to it. */
  calm?:boolean
  /** false: only the light and the ring at the goal, no line on the way to it. */
  line?:boolean
}

const clamp=T.MathUtils.clamp
const turned=(angle:number)=>Math.atan2(Math.sin(angle),Math.cos(angle))
/** Metres from the middle of a vehicle to its nose, and to where a curve begins. */
const nose=2.2,start=7
/** Points of the line, in metres ahead, of which one at least must be in the picture. */
const looks=[6,12,20,30,45,60]

export class WayFinder {
  readonly root=new T.Group()
  private readonly ribbon:WayRibbon
  private readonly beacon:WayBeacon
  private readonly edge:WayEdge
  private readonly map?:WayMap
  private readonly ground:(x:number,z:number)=>number
  private goal?:WayGoal
  private way?:Way
  private planned?:Place
  private work?:Generator<void,Way>
  private joined?:{old:Way,at:number}
  private index=0
  private along=0
  private off=0
  private seen=true
  private line?:readonly Place[]
  /** How far along the way the goal lies. */
  private end=0
  /** 0 to 1: the light of the line, and how far along the car is on the one still drawn. */
  private light=0
  private drawn=0
  // Seconds: since the last plan, beside the line, standing, off the ground, on it again, without a line in the picture.
  private since=9
  private lost=0
  private still=0
  private aloft=0
  private ashore=0
  private behind=0
  private there=false
  /** No way yet: the very first is thought out at once, every later one a little in each frame. */
  private fresh=true
  /** Free play: he has other plans. */
  private alone=false
  /** The lens looks round and not along the way: all of it fades out for as long, and in again (roam-lookout.ts). */
  hush=false
  /** Metres still to go along the way. */
  remaining=0
  /** The way seen from the nose of the vehicle: 0 ahead, positive to the right. */
  bearing=0
  private readonly eye=new T.Vector3()
  private readonly point=new T.Vector3()
  private readonly rider={x:0,z:0,y:0,yaw:0,speed:0}
  private readonly curve:Curve&{step:number}

  constructor(private readonly ctx:FieldContext, private readonly options:WayOptions={}) {
    const {space='land'}=options,paint=wayPaint(ctx.light,ctx.winter)
    this.ground=options.surface??ctx.ground
    if(space==='land')this.map=wayMap(ctx.track)
    this.ribbon=new WayRibbon(this.ground,paint,space)
    this.beacon=new WayBeacon(this.ground,paint,space==='air')
    this.edge=new WayEdge(ctx.hud)
    this.root.name='The way'
    this.root.add(this.ribbon.mesh,this.beacon.root)
    ctx.root.add(this.root)
    const {rider}=this
    this.curve={step:2,at:(row,out)=>{
      // Out of the nose, round, and in at the goal.
      const goal=this.goal!,sx=Math.sin(rider.yaw),sz=-Math.cos(rider.yaw)
      const ax=rider.x+sx*start,az=rider.z+sz*start,gx=goal.x-ax,gz=goal.z-az,long=Math.max(1,Math.hypot(gx,gz))
      const t=Math.min(1,row*this.curve.step/long),u=1-t,pull=Math.min(long*.45,70)
      const bx=ax+sx*pull,bz=az+sz*pull,cx=goal.x-gx/long*pull*.6,cz=goal.z-gz/long*pull*.6
      const a=u*u*u,b=3*u*u*t,c=3*u*t*t,d=t*t*t
      out.x=a*ax+b*bx+c*cx+d*goal.x
      out.z=a*az+b*bz+c*cz+d*goal.z
      out.y=space==='air'?rider.y-3.4+((goal.y??rider.y)-rider.y+3.4)*(t*t*(3-2*t)):this.ground(out.x,out.z)
    }}
  }

  /** Where to. The same goal again costs nothing, so a mission may ask every frame. */
  to(goal:WayGoal|undefined) {
    const was=this.goal
    this.goal=goal
    if(!goal) {
      this.work=undefined
      return
    }
    const moved=was?Math.hypot(goal.x-was.x,goal.z-was.z):Infinity
    if(moved>9)this.there=false
    this.beacon.show(goal.x,goal.z,goal.radius??5,goal.y,goal.picture)
    if(goal.along) {
      const anew=this.line!==goal.along
      if(!anew&&moved<.5)return
      this.work=this.joined=undefined
      this.planned=goal
      if(anew) {
        this.line=goal.along
        this.take(wayAlong(goal.along))
        this.index=-1
      }
      this.end=this.reach(this.way!,goal)
      return
    }
    if(this.line) {
      this.line=undefined
      this.planned=undefined
    }
    if(moved>9||!this.planned) {
      this.planned={x:goal.x,z:goal.z}
      this.way=undefined
      this.joined=undefined
      this.work=undefined
    } else if(Math.hypot(goal.x-this.planned.x,goal.z-this.planned.z)>14&&!this.work&&this.since>3) {
      this.planned={x:goal.x,z:goal.z}
      this.plan(this.rider)
    }
  }
  /** How far along a way a place lies. */
  private reach(way:Way,to:Place) {
    let best=Infinity,at=way.count-1
    for(let i=Math.max(0,this.index);i<way.count;i++) {
      const d=(way.x[i]-to.x)**2+(way.z[i]-to.z)**2
      // The line may pass a goal twice: the first time counts.
      if(d<best-9) {best=d;at=i}
      if(best<100&&d>3600)break
    }
    return at*way.step
  }
  /** Out of sight for a film or a page, and back again. A film begins with a cut, so all of it goes at once. */
  show(on:boolean) {
    if(!on&&this.seen) {
      this.light=0
      this.ribbon.mesh.visible=false
      this.beacon.hide()
    }
    this.seen=on
    if(!on)this.edge.update(false)
  }
  /** There is a way, and whoever drives is on it or close by: a hand on the wheel may follow it. */
  get ready() {return this.map?!!this.way?.found&&!this.work&&this.off<14&&!this.alone:!!this.goal}
  /** Metres beside the way. */
  get astray() {return this.off}
  /** The place so many metres ahead on the way: for a hand on the wheel. */
  ahead(metres:number,out:{x:number,z:number}={x:0,z:0}) {
    const {way,goal}=this
    if(!this.map&&goal) {
      const p=this.point
      this.curve.at(Math.max(0,metres-start)/this.curve.step,p)
      out.x=p.x
      out.z=p.z
      return out
    }
    if(!way) {
      out.x=goal?.x??this.rider.x
      out.z=goal?.z??this.rider.z
      return out
    }
    const s=clamp(Math.min(this.along+metres,this.end)/way.step,0,way.count-1),i=Math.min(way.count-2,Math.floor(s)),t=s-i
    out.x=way.x[i]+(way.x[i+1]-way.x[i])*t
    out.z=way.z[i]+(way.z[i+1]-way.z[i])*t
    return out
  }

  private plan(from:{x:number,z:number,yaw:number},rejoin=false) {
    const {map,planned}=this
    if(!map||!planned)return
    this.since=0
    const open=this.goal?.open??this.options.open,old=this.way
    if(rejoin&&old) {
      // Back to the old way, a little further on, rather than all of it anew.
      let best=Infinity,at=0
      for(let i=0;i<old.count;i+=4) {
        const d=(old.x[i]-from.x)**2+(old.z[i]-from.z)**2
        if(d<best) {best=d;at=i}
      }
      const on=Math.min(old.count-1,at+Math.ceil((40+Math.sqrt(best)*.7)/old.step))
      if(on<old.count-20) {
        this.joined={old,at:on}
        this.work=map.search(from,{x:old.x[on],z:old.z[on]},{yaw:from.yaw,open})
        return
      }
    }
    this.joined=undefined
    this.work=map.search(from,planned,{yaw:from.yaw,open})
  }
  private think(whole:boolean) {
    const {work,joined}=this
    if(!work)return
    const until=performance.now()+.3
    do {
      const step=work.next()
      if(!step.done)continue
      this.work=this.joined=undefined
      // Where no dry way leads back, the old line stays where it is.
      if(!step.value.found&&this.way)this.since=-6
      else this.take(joined?joinWays(step.value,joined.old,joined.at):step.value)
      return
    } while(whole||performance.now()<until)
  }
  private take(way:Way) {
    this.way=way
    this.fresh=false
    this.end=way.length
    this.index=this.along=this.off=this.lost=0
  }

  /** Always 0: the way adds nothing to the speed. */
  update(dt:number,rider:WayRider) {
    const {ctx,goal,map,edge}=this,me=this.rider
    const jumped=Math.hypot(rider.x-me.x,rider.z-me.z)>30||!!rider.recovered
    me.x=rider.x
    me.z=rider.z
    me.y=rider.y??this.ground(rider.x,rider.z)
    me.yaw=rider.yaw
    me.speed=rider.speed
    this.since+=dt
    const lens=ctx.lens?.()
    if(lens)this.eye.setFromMatrixPosition(lens.matrixWorld)
    else this.eye.set(me.x-Math.sin(me.yaw)*7,me.y+3,me.z+Math.cos(me.yaw)*7)
    const on=!!goal&&this.seen&&!this.hush,far=goal?Math.hypot(goal.x-me.x,goal.z-me.z):0,radius=goal?.radius??5
    this.there=on&&far<(this.there?radius+12:radius)
    const loose=!!map&&this.afloat(dt,rider)
    if(goal&&map)this.steer(dt,far,radius,jumped)
    else {
      this.remaining=far
      this.off=0
      this.curve.step=clamp((far-start)/70,.5,2)
    }
    if(goal) {
      // Close to the goal, and where there is no road, only the goal itself counts.
      const to=far<radius+4||!map?goal:this.ahead(clamp(8+Math.abs(me.speed)*.6,12,26))
      this.bearing=turned(Math.atan2(to.x-me.x,me.z-to.z)-me.yaw)
    }
    this.paint(dt,on,loose,far)
    this.beacon.update(dt,{on,there:this.there,far,filled:goal?.progress,ring:goal?.ring!==false,column:goal?.beacon!==false},this.eye)
    const sight=on&&!loose&&!this.alone&&!this.there&&far>radius+3
    this.behind=sight&&(Math.abs(this.bearing)>1.745||!!lens&&!this.inPicture(lens))?this.behind+dt:0
    edge.update(this.behind>1,this.bearing)
    return 0
  }

  /** In a river, under the helicopter or in a long jump there is no line, and for a second after. */
  private afloat(dt:number,{x,z,airborne}:WayRider) {
    const {ctx,ground}=this
    this.aloft=airborne||ctx.rescuing?.()||landAt(ctx.track).wet(x,z,ground(x,z))?this.aloft+dt:0
    if(this.aloft>.35)this.ashore=1
    else if(this.ashore>0&&(this.ashore-=dt)<=0&&!this.line&&this.off>4)this.plan(this.rider,true)
    return this.ashore>0
  }
  private steer(dt:number,far:number,radius:number,jumped:boolean) {
    const me=this.rider
    if(this.line) {
      if(jumped)this.index=-1
    } else if(jumped&&this.way)this.plan(me)
    if(!this.way&&!this.work)this.plan(me)
    this.think(jumped||this.fresh)
    if(!this.way) {
      this.remaining=far
      return
    }
    if(this.alone)this.index=-1
    this.follow(this.way)
    this.remaining=Math.max(far,this.end-this.along)
    this.still=Math.abs(me.speed)<1.2?this.still+dt:0
    const beside=this.off>(this.options.calm?20:12)&&!this.line&&!this.ashore&&far>radius+14
    this.lost=beside?this.lost+dt:0
    if(!this.options.calm) {
      if(this.lost>2&&this.since>3&&!this.work)this.plan(me,true)
    } else if(this.alone) {
      // It comes back to whoever stands still or finds it again.
      if(this.off<12||this.still>2) {
        this.alone=false
        if(this.off>=12)this.plan(me)
      }
    } else this.alone=this.lost>3&&this.still<2
  }
  /** The old line goes before a new one comes: there is never a jump, and never two. */
  private paint(dt:number,on:boolean,loose:boolean,far:number) {
    const {ribbon,way,map}=this,lit=on&&!loose&&!this.alone&&!this.there
    const fade=(shown:boolean)=>this.light=toward(this.light,shown?1:0,dt/(shown?.8:loose?.3:this.alone?1:this.there?.6:.4))
    if(!map) {
      fade(lit)
      if(this.goal&&this.options.line!==false)ribbon.fly(this.curve,this.light,Math.min(far-start,140*this.curve.step),start-nose)
      else ribbon.mesh.visible=false
      return
    }
    if(ribbon.way!==way) {
      this.drawn+=Math.max(0,this.rider.speed)*dt
      if(!fade(false))ribbon.lay(way)
    }
    if(way&&ribbon.way===way) {
      this.drawn=this.along
      ribbon.stop(this.end)
      fade(lit&&way.found)
    }
    ribbon.update(this.drawn+nose,this.light)
  }
  private inPicture(lens:T.PerspectiveCamera) {
    const p=this.point,{x,z,y,yaw}=this.rider
    for(const metres of looks) {
      this.ahead(metres,p)
      p.y=this.map?this.ground(p.x,p.z):y-3.4
      // Only what lies before the car: it does not see through its own seat.
      if((p.x-x)*Math.sin(yaw)-(p.z-z)*Math.cos(yaw)<0)continue
      p.applyMatrix4(lens.matrixWorldInverse)
      if(p.z>-1)continue
      p.applyMatrix4(lens.projectionMatrix)
      if(Math.abs(p.x)<1&&Math.abs(p.y)<1)return true
    }
    return false
  }

  private follow(way:Way) {
    const {x,z}=this.rider
    let best=Infinity,at=Math.max(0,this.index)
    // Where it was a moment ago, a little on. Anywhere, after a jump or a long way off.
    const all=this.index<0||this.line&&this.off>40,from=all?0:Math.max(0,this.index-4),to=all?way.count-1:Math.min(way.count-1,this.index+16)
    for(let i=from;i<=to;i++) {
      const d=(way.x[i]-x)**2+(way.z[i]-z)**2
      if(d<best) {best=d;at=i}
    }
    this.index=at
    // Between the points, so the line flows and does not step.
    const i=Math.min(at,way.count-2),dx=way.x[i+1]-way.x[i],dz=way.z[i+1]-way.z[i],long=dx*dx+dz*dz||1
    const t=clamp(((x-way.x[i])*dx+(z-way.z[i])*dz)/long,-1,1)
    this.along=Math.max(0,(i+t)*way.step)
    this.off=Math.hypot(way.x[i]+dx*t-x,way.z[i]+dz*t-z)
  }

  /** Nothing of it is seen any more. It stays in the scene: the stage gives back its shapes, its paints and its picture. */
  dispose() {
    this.edge.dispose()
    this.root.visible=false
  }
}

/** A short way back onto the rest of the old one. */
export function joinWays(first:Way,old:Way,at:number):Way {
  const rest=old.count-at-1,count=first.count+rest
  const x=new Float32Array(count),z=new Float32Array(count),road=new Uint8Array(count)
  x.set(first.x)
  z.set(first.z)
  road.set(first.road)
  x.set(old.x.subarray(at+1),first.count)
  z.set(old.z.subarray(at+1),first.count)
  road.set(old.road.subarray(at+1),first.count)
  let length=0
  for(let i=1;i<count;i++)length+=Math.hypot(x[i]-x[i-1],z[i]-z[i-1])
  return {x,z,road,count,step:length/(count-1),length,found:first.found&&old.found}
}

export const wayFinder=(ctx:FieldContext,options?:WayOptions)=>new WayFinder(ctx,options)
