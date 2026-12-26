import type { Car, Drive, Tune } from '../../types'
import { Actor } from './acting'
import { Along, ahead, bend, facing, meadow, on, type Place, type Pose, type Round } from './line'
import { Ride } from './ride'

// Three men in a mown meadow, 70 metres apart, and one yellow line. Over the red
// plate: the fan starts and he stands up. Into him: he folds over the bonnet and
// springs up again. Twice, then the line goes on to the next one, who is bigger,
// and from the last one to the hall. Everything that happens is here; the
// pictures and sounds are mission.ts's. No three.js.

export interface Man extends Place {/** Which way the line goes over his plate and into him. */ readonly way:number,readonly size:number,/** Seconds to stand up, and seconds he lies folded. */ readonly fill:number,readonly down:number}
export const men:readonly Man[]=[{x:-618,z:-779,way:.8,size:3.6,fill:5,down:.7},{x:-552,z:-805.5,way:-.35,size:7,fill:7,down:1},{x:-602,z:-751.5,way:-2.7,size:11.5,fill:9,down:1.35}]
/** Beside the hall: where the car sets out, and where it stops. */
export const start:Pose={x:-669.3,z:-729.2,yaw:.8},stop:Pose={x:-636.5,z:-744.2,yaw:-1.78}
/** Where the two of them are thrown in the end, and which way that looks: all three men stand beside the photograph on the last page, and none of them under it. */
export const feast:Pose={...on(stop,5),yaw:stop.yaw-.22}
/** Metres from a plate to its man, and how far past the plate the car rolls out: then it lies behind the lens. */
const before=48,beyond=10.5
/** What stands there already: the poles of the power line. */
const poles:readonly Round[]=[[-641,-875],[-645,-825],[-649,-775],[-629,-730],[-606,-685]].map(([x,z])=>({x,z,r:7}))
/** The mown meadow, inside its ditch. */
const field=meadow([[-683,-836],[-593,-863],[-535,-873],[-493,-778],[-510,-676],[-604,-679],[-677,-697]],8)
export const passes=2
/** Metres a second, the same on the straight and in a bend: an engine that goes up and down all the time sounds like a siren. */
const cruise=7.8,radius=20,contact=15/3.6
const idleHelp=20

export const box={half:.17,rim:1.1,high:.1}
/** How far the fan box of a man lifts whatever drives over it. */
export function over(man:Man,x:number,z:number) {
  const far=Math.max(Math.abs(x-man.x),Math.abs(z-man.z))-Math.max(.75,box.half*man.size),u=Math.min(1,Math.max(0,1-far/box.rim))
  return box.high*u*u*(3-2*u)
}
const angle=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const clamp=(v:number,a:number,b:number)=>v<a?a:v>b?b:v

export type Step='plate'|'rise'|'fold'|'home'|'end'
export type Event='blow'|'up'|'fold'|'done'|'end'
/** A line of the meadow and where it goes. */
export interface Leg {points:Place[],goal:Place}

export class Play {
  readonly actors=men.map((m,i)=>new Actor(m.size,i))
  readonly plates:readonly Pose[]
  readonly ride:Ride
  readonly line=new Along()
  leg!:Leg
  step:Step='plate'
  /** Whose turn it is, and how often he has been driven through. */
  man=0
  passed=0
  /** Seconds in this step, and since anybody touched a pedal or the wheel. */
  t=0
  idle=0
  /** Seconds since somebody last folded, and who. */
  folded=99
  fallen=0
  /** 1 or -1: the side on which the line goes round next. */
  side:1|-1=1
  private astray=0
  /** Metres a second it may go at this moment. It gets less slowly, so no engine falls. */
  private pace=cruise
  /** The car is under him, and he has to be left before he counts again. */
  private readonly inside=men.map(()=>false)
  constructor(land:ConstructorParameters<typeof Ride>[0],car:Car,tune:Tune,private readonly ground:(x:number,z:number)=>number,private readonly tell:(what:Event)=>void=()=>{}) {
    this.ride=new Ride(land,car,tune,this.floor)
    this.plates=men.map(m=>on({...m,yaw:m.way},-before))
    this.skipTo(0)
  }
  /** The meadow with the fan boxes on it. */
  readonly floor=(x:number,z:number)=>{let y=this.ground(x,z);for(const m of men)if(Math.abs(x-m.x)<5&&Math.abs(z-m.z)<5)y+=over(m,x,z);return y}

  /** As if the men before this one were done: 0 and 1 the first, 3 the last. */
  skipTo(part:number) {
    this.man=clamp(Math.round(part)-1,0,men.length-1)
    this.actors.forEach((a,i)=>{const m=men[i];a.lay(m.x,m.z,m.way+Math.PI,this.floor);if(i<this.man)a.stand(this.floor);this.inside[i]=false})
    // Whoever comes back sees the plate ahead, and the man beyond it.
    const from=this.man?on(this.plates[this.man],-34):start
    this.ride.put(from.x,from.z,from.yaw)
    this.begin('plate')
  }
  private begin(step:Step) {
    this.step=step;this.t=0
    if(step==='plate')this.passed=0
    if(step!=='rise'&&step!=='end')this.plan()
  }
  /** What the line goes round on this leg: the poles, and every man it does not go through. */
  private keep():Round[] {return [...poles,...men.flatMap((m,i)=>this.step==='fold'&&i===this.man?[]:[{x:m.x,z:m.z,r:5+m.size*.35}])]}
  /** The way from here to what is to be done now. short: for whoever left the line, with tighter bends and no long run-up. */
  private plan(short=false) {
    const {ride,step,man}=this,r=short?10.5:radius,run=short?6:24,here={x:ride.x,z:ride.z,yaw:ride.yaw},keep=this.keep()
    // Out from under him first, straight on.
    const near=men.find(m=>Math.hypot(m.x-here.x,m.z-here.z)<14),out=near?20+near.size*.6:4,first=ahead(here,out),from=on(here,out)
    const lead=(to:Pose,run:number,tail:number)=>{const b=bend(from,on(to,-run),r,keep,field);return {points:[{x:here.x,z:here.z},...first,...b.points,...ahead(on(to,-run),run+tail)],cost:b.cost}}
    let best:{points:Place[],cost:number}
    if(step==='fold') {
      const m=men[man],next:Pose=man<men.length-1?on(this.plates[man+1],-6):on(stop,-8),direct=facing(here,m)
      best={points:[],cost:Infinity}
      // From the last man straight to the hall.
      const home=man===men.length-1&&this.passed===passes-1
      for(let i=home?-2:-1;i<24;i++) {
        const yaw=i<-1?facing(m,stop):i<0?direct:i*Math.PI/12,way=i===-1&&!near&&Math.abs(angle(direct-here.yaw))<.25
          ?{points:[{x:here.x,z:here.z},...ahead({...here,yaw},Math.hypot(m.x-here.x,m.z-here.z)+18)],cost:0}:lead({...m,yaw},run,18)
        // Two passes on one and the same line could not be told apart.
        if(near&&Math.abs(angle(yaw-here.yaw))<.25)continue
        // The way on after him counts as well, when this is the last time.
        const cost=way.cost+(this.passed<passes-1?0:bend(on({...m,yaw},20),next,radius,keep,field).cost)
        if(cost<best.cost)best={points:way.points,cost}
      }
    } else if(step==='home')best=lead(stop,8,0)
    else {
      best=lead(this.plates[man],6,2)
      // Whoever left the line comes over the plate from any side.
      if(short)for(let i=0;i<24;i++){const way=lead({...this.plates[man],yaw:i*Math.PI/12},3,2);if(way.cost<best.cost)best=way}
    }
    this.leg={points:best.points,goal:best.points[best.points.length-1]}
    this.line.take(best.points);this.astray=0
    // Which way it turns first.
    const a=here.yaw,b=best.points[Math.min(best.points.length-1,24)],w=angle(facing(here,b)-a);if(Math.abs(w)>.05)this.side=w>0?1:-1
  }
  /** Back on the line, standing: for whoever is lost or asks for it. */
  back() {
    const m=men[this.man],spot=this.step==='plate'?on(this.plates[this.man],-12):this.step==='home'?on({...m,yaw:facing(m,stop)},25):on(this.plates[this.man],8)
    this.ride.put(spot.x,spot.z,spot.yaw);this.inside.fill(false)
    if(this.step!=='rise'&&this.step!=='end')this.plan()
  }
  /** Nobody has touched anything for so long that the game drives by itself. */
  get alone() {return this.idle>=idleHelp}

  /** film: somebody else has the lens, and the car rolls out. fan: the second seat holds its pedal. */
  update(dt:number,input:Drive,film=false,fan=false) {
    if(dt<=0)return
    const {ride,line,step,man}=this
    this.t+=dt;this.folded+=dt
    if(input.throttle>.1||input.brake>.1||Math.abs(input.steer)>.2)this.idle=0
    else if(!film)this.idle+=dt
    line.follow(ride.x,ride.z)
    // Whoever leaves the film is not kept waiting.
    if(step==='rise'&&!film)this.actors[man].hurry()
    const rolling=film||this.step==='rise'||this.step==='end',mine=this.alone&&!rolling
    this.pace+=clamp(this.most(mine)-this.pace,-2.6*dt,6*dt)
    ride.update(dt,step==='rise'?rollsOut:rolling?still:this.steered(input,mine),this.pace)
    this.away(dt)
    this.touch()
    this.actors.forEach((a,i)=>{
      a.extra+=((fan&&i===this.man?1:0)-a.extra)*Math.min(1,dt*3)
      a.eyeing.x=ride.x;a.eyeing.y=ride.y+1;a.eyeing.z=ride.z
      const was=a.mood;a.update(dt,this.floor,this.under(i))
      if(was==='breathe'&&a.up){this.tell('up');if(i===this.man&&this.step==='rise')this.begin('fold')}
    })
    this.forward()
  }
  /** The wheel follows the line, the more the less anybody touches it, and more again when a step has taken far too long: nobody drives round for minutes. */
  private steered(input:Drive,mine:boolean):Drive {
    const {ride,line}=this,to=line.at(5+Math.abs(ride.speed)*.42)
    const wish=clamp(angle(facing(ride,to)-ride.yaw)*2.6,-1,1),own=input.steer*(1-.8*clamp((this.t-35)/15,0,1)),hand=Math.min(1,Math.abs(own)*1.7),back=ride.speed<-.1||input.brake>.1
    return {...input,throttle:mine?1:input.throttle,steer:clamp(own+(back?0:wish*(1-hand)),-1,1),boost:false,handbrake:false,item:false,reset:false}
  }
  /** Metres a second the car goes at most: slower when the game drives by itself, and to a stand at the hall. */
  private most(mine:boolean) {
    const {line,step,ride}=this,p=this.plates[this.man]
    if(step==='rise')return Math.sqrt(2*2.2*Math.max(0,beyond-(ride.x-p.x)*Math.sin(ride.yaw)+(ride.z-p.z)*Math.cos(ride.yaw)))
    if(step==='home'&&line.left<21)return Math.max(1.2,Math.sqrt(2*1.7*Math.max(0,line.left-1)))
    return mine?cruise*.72:cruise
  }
  private away(dt:number) {
    this.astray=this.line.off>12?this.astray+dt:0
    if(this.astray>1&&this.step!=='rise'&&this.step!=='end')this.plan(true)
  }
  private under(i:number) {const m=men[i],{ride}=this;return Math.hypot(m.x-ride.x,m.z-ride.z)<3.1+m.size*.2}
  /** The car in his feet: he folds, and the car goes on as if there were nothing. */
  private touch() {
    const {ride}=this,s=Math.sin(ride.yaw),c=Math.cos(ride.yaw),v=ride.speed
    men.forEach((m,i)=>{
      const a=this.actors[i],{lumps}=a.body,dx=m.x-ride.x,dz=m.z-ride.z,far=Math.hypot(dx,dz)
      lumps.forEach((l,k)=>{const d=k?-1.05:1.05;l.x=ride.x+s*d;l.y=ride.y+.35;l.z=ride.z-c*d;l.vx=s*v;l.vz=-c*v;l.r=far<4+m.size?1.28:0})
      const along=(dx*s-dz*c)*Math.sign(v||1),beside=Math.abs(dx*c+dz*s),reach=2.4+.05*m.size+Math.abs(v)*.05
      const hit=along<reach&&along>-2.4&&beside<1.05+.08*m.size
      if(hit&&!this.inside[i]&&a.up&&Math.abs(v)>=contact) {
        this.inside[i]=true;a.flop(s*v,-c*v,m.down);this.folded=0;this.fallen=i;this.tell('fold')
        if(i===this.man&&this.step==='fold')this.through()
      } else if(!hit&&!this.under(i))this.inside[i]=false
    })
  }
  private through() {
    this.passed++
    if(this.passed<passes){this.plan();return}
    this.tell('done')
    if(this.man<men.length-1){this.man++;this.begin('plate')}
    else this.begin('home')
  }
  private forward() {
    const {ride,step,man}=this
    if(step==='plate') {
      const p=this.plates[man]
      if(Math.hypot(p.x-ride.x,p.z-ride.z)<3.2){this.begin('rise');this.actors[man].blow(men[man].fill);this.tell('blow')}
      // The line ends on the plate: whoever went past it gets a new one.
      else if(this.line.left<=0)this.plan(true)
    } else if(step==='fold'&&this.line.left<=0)this.plan(true)
    else if(step==='home'&&Math.hypot(stop.x-ride.x,stop.z-ride.z)<3.2&&this.line.left<=4&&Math.abs(ride.speed)<4){this.begin('end');this.tell('end')}
    else if(step==='home'&&this.line.left<=0&&this.t>3)this.plan(true)
  }
}
const still:Drive={throttle:0,brake:0,clutch:0,steer:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false},rollsOut:Drive={...still,throttle:1}
