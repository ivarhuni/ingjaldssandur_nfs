import { clamp, covers, gravity, smooth, type Course, type Cover } from './course'

// How a home-made car without an engine runs: gravity, wind, weight and
// cunning. A cart lives in metres along the run (s) and to its right (d) and
// flies free above it. Players and the other children drive the same cart.

/** What the things that were nailed on do to it. 1 is an ordinary crate on pram wheels. */
export interface Traits {
  mass:number
  drag:number
  /** Rolling resistance on each kind of ground. */
  roll:Readonly<Record<Cover,number>>
  /** How soon it goes where it points. */
  grip:number
  /** How quickly it turns. */
  turn:number
  /** 0 falls like a crate, 1 floats like a kite. */
  float:number
  bounce:number
  push:number
}
const even=(k:number):Record<Cover,number>=>Object.fromEntries(covers.map(c=>[c,k])) as Record<Cover,number>
export const plain:Traits={mass:1,drag:1,roll:{...even(1),mud:2.1,hay:1.6,turf:1.25,stubble:1.15,planks:.7,snow:.9},grip:1,turn:1,float:0,bounce:.28,push:1}

/** What the crew does this moment. */
export interface Urge {
  /** -1 left to 1 right. */
  steer:number
  /** Feet on the ground at a crawl, chin on the knees at speed. */
  go:number
  brake:number
  /** This frame's press of the big button. */
  hop:boolean
  /** The big button is held: sail and umbrella open in the air. */
  hold:boolean
  /** Fizz from a shaken bottle, metres a second squared. */
  fizz:number
  /** Where the crew would run by itself, metres right of the middle. */
  line:number
  /** 0 to 1: how much the cart steers itself while nobody does. */
  help:number
  /** Carried by a warm wind: the height it takes the cart to. */
  aloft?:number
  /** The anchor holds a post and slings the cart round it: -1 left, 1 right. more: thrown at the right moment. */
  swing?:number
  more?:boolean
}
export const idle=():Urge=>({steer:0,go:0,brake:0,hop:false,hold:false,fizz:0,line:0,help:1})

export type Happening='hop'|'land'|'thump'|'rim'|'gap'|'kick'|'trick'
export class Cart {
  s=0
  d=0
  y=0
  /** Metres a second the way it points. */
  v=0
  /** Sideways, + to the right, besides where it points. */
  slide=0
  vy=0
  /** Radians the nose points right of the run. */
  psi=0
  air=false
  airTime=0
  /** Eased steering, -1 to 1. */
  lean=0
  /** Seconds left of a spin, and which way. */
  spin=0
  spinWay=1
  /** Turns done in the air. */
  trick=0
  trickWay=0
  tricks=0
  /** Seconds of thrust after a trick or a good landing. */
  surge=0
  wind=0
  /** Metres a second, never more. */
  top=38
  draft=0
  /** 0 to 1, how much of everything shakes. */
  rattle=0
  /** Beat of the pushing feet. */
  stride=0
  pushing=0
  open=0
  /** One corner drags along the ground: -1 the left one, 1 the right one. */
  limp=0
  /** How far the tail is out, radians, while it is slung round a post. */
  drift=0
  /** The last landing, metres a second into the ground. */
  impact=0
  readonly news:Happening[]=[]
  private drop=0
  constructor(public course:Course,public traits:Traits=plain) {}

  put(s:number,d:number,v=0) {
    Object.assign(this,{s,d,v,slide:0,vy:0,psi:0,air:false,airTime:0,lean:0,spin:0,trick:0,trickWay:0,tricks:0,surge:0,open:0,rattle:0,pushing:0,impact:0,limp:0,drift:0})
    this.y=this.course.height(s,d)
    this.drop=0
    this.news.length=0
  }
  get kmh() {return this.v*3.6}
  /** Height over the ground below. */
  get clear() {return this.y-this.course.height(this.s,this.d)}

  /** The warm wind over the river: the height it wants the cart at, once it has jumped. */
  carried(over=0) {
    const g=this.course.flight
    return this.air&&this.s>g.from-2&&this.s<g.to-3?this.course.glide(this.s+4)+over*Math.min(1,(g.to-this.s)/50):undefined
  }
  twist(way=this.d>0?-1:1,seconds=1.05) {
    if(this.spin>0)return
    this.spin=seconds;this.spinWay=way
    this.v*=.72
    this.rattle=1
  }

  update(dt:number,u:Urge) {
    if(dt<=0)return
    // Never so far in one step that a wheel jumps a wave.
    const n=Math.max(1,Math.ceil(dt/.012))
    for(let i=0;i<n;i++)this.step(dt/n,i?{...u,hop:false}:u)
  }

  private step(dt:number,u:Urge) {
    const {course,traits:t}=this, floor=course.floorAt(this.s), k=course.bendAt(this.s), half=course.width(this.s)
    const spinning=this.spin>0
    this.spin=Math.max(0,this.spin-dt)
    this.surge=Math.max(0,this.surge-dt)
    this.rattle=Math.max(0,this.rattle-dt*1.4)
    const wanted=clamp(u.steer,-1,1), quiet=1-smooth(Math.abs(wanted),.05,.4)
    // Left alone it follows the ruts. A child who steers is helped a little less, never fought.
    const own=clamp((u.line-this.d)*.13-this.psi*2.4-this.slide*.05,-1,1)*u.help*quiet
    const steer=clamp(wanted+own,-1,1)
    this.lean+=(steer-this.lean)*(1-Math.exp(-dt*7*t.turn))

    // Which way it points. The ruts carry most of a bend; the rest has to be leaned into.
    const quick=(this.air?.45:1)*t.turn*Math.min(1,this.v/3.5)*1.5/(1+this.v*.028)
    this.psi+=(this.lean*quick-this.psi*(this.air?.4:1.15)*(1-.35*Math.abs(wanted)))*dt
    this.psi=clamp(this.psi,-.62,.62)
    const ahead=this.v*Math.cos(this.psi)/clamp(1-this.d*k,.6,1.6)
    const rise=(d:number)=>course.rise(this.s,d)
    if(!this.air) {
      // A bend throws it outwards and the bank rolls it back.
      const bank=(rise(this.d+.45)-rise(this.d-.45))/.9
      const thrown=-k*this.v*this.v*.42
      this.slide+=(thrown-bank*gravity*.86)*dt
      this.slide*=Math.exp(-dt*2.6*t.grip*(spinning?.35:1))
    } else this.slide*=Math.exp(-dt*.5)
    this.s+=ahead*dt
    this.d+=(this.v*Math.sin(this.psi)+this.slide)*dt
    const swing=this.air?0:u.swing??0
    this.drift+=(swing*.62-this.drift)*(1-Math.exp(-dt*(swing?7:3.4)))
    if(swing) {
      // On the rope it neither slides out nor steers: it goes round.
      this.slide*=Math.exp(-dt*9)
      this.psi*=Math.exp(-dt*5)
      this.d+=(swing*1.3-this.d)*(1-Math.exp(-dt*2.2))
    }
    if(this.limp&&!this.air)this.d+=this.limp*.35*Math.sin(this.s*.9)*dt
    const edge=course.edge(this.s)-.55
    if(Math.abs(this.d)>edge&&!course.gapAt(this.s)) {
      const side=Math.sign(this.d), into=(this.v*Math.sin(this.psi)+this.slide)*side
      this.d=side*edge
      if(into>1.2) {this.news.push('rim');this.rattle=Math.min(1,this.rattle+.25+into*.05)}
      this.slide=-side*Math.max(.8,into*.55)
      this.psi*=.55
    }

    const ground=course.height(this.s,this.d)
    if(this.air) {
      this.airTime+=dt
      // The wind spills out of a sail before long.
      const sail=(u.hold?t.float:t.float*.25)*(1-.85*smooth(this.airTime,1.1,2.3))
      this.open+=((u.hold?1:0)-this.open)*(1-Math.exp(-dt*9))
      this.vy-=gravity*(1-.5*sail)*dt
      if(sail>.25&&this.vy<-7+5*sail)this.vy+=(-7+5*sail-this.vy)*(1-Math.exp(-dt*3*sail))
      if(u.aloft!==undefined)this.vy+=(clamp((u.aloft-this.y)*.9,-9,9)-this.vy)*(1-Math.exp(-dt*2.6))
      this.y+=this.vy*dt
      if(this.trickWay) {
        this.trick+=dt*1.75
        if(this.trick>=1) {this.trick=0;this.tricks++;this.trickWay=0}
      } else if(u.hop&&this.airTime>.12) {this.trickWay=wanted<-.2?-1:wanted>.2?1:this.tricks%2?-1:1;this.trick=.001;this.news.push('trick')}
      if(this.y<=ground) this.touch(ground,dt)
    } else {
      this.open*=Math.exp(-dt*5)
      const up=(ground-this.y)/dt
      // Over a crest the ground falls away faster than the cart can.
      const free=this.drop-gravity*dt
      if(u.hop&&!spinning) {
        this.vy=Math.max(0,Math.min(up,6))+5.1
        this.lift()
        this.news.push('hop')
      } else if(up<free-.35&&this.y-ground>.004) {
        this.vy=free
        this.lift()
      } else {
        this.y=ground
        this.drop=clamp(up,-30,12)
      }
    }

    // Along the way it points.
    const slope=this.air?0:clamp(course.fall(this.s,.9)*Math.cos(this.psi),-.9,1.2), sin=slope/Math.hypot(1,slope)
    const tuck=u.go>.3&&this.v>8.5?.76:1
    let a=gravity*sin*(sin<0?.62:1)
    if(!this.air)a-=.42*t.roll[floor]*(spinning?2:1)
    a-=.0050*this.v*this.v*t.drag*tuck*(this.air?.55:1)*(this.open>.3&&this.air?1+t.float*.5:1)
    if(this.surge>0)a+=5.5
    if(swing)a+=u.more?8:3.5
    if(this.limp&&!this.air)a-=.9
    // The warm wind takes everybody along.
    if(u.aloft!==undefined)a+=clamp(((course.name==='wild'?30:23)-this.v)*.7,0,7)
    a+=u.fizz+this.wind+this.draft
    if(!this.air&&u.go>.1&&this.v<9.5) {
      const was=Math.floor(this.stride)
      this.stride+=dt*(1.5+this.v*.16)
      if(Math.floor(this.stride)!==was)this.news.push('kick')
      const beat=Math.max(0,Math.sin(this.stride*Math.PI*2))
      a+=t.push*u.go*(2.1+4.6*beat)*(1-smooth(this.v,7.5,9.5))/Math.sqrt(t.mass)
      this.pushing=Math.min(1,this.pushing+dt*5)
    } else this.pushing=Math.max(0,this.pushing-dt*3)
    if(u.brake>.1&&!this.air)a-=u.brake*7.5*Math.min(1,this.v)
    // Weight carries on: a heavy cart is slower to gain and slower to lose.
    this.v=clamp(this.v+a*dt/(.8+.2*t.mass),0,this.top)
    if(!this.air)this.rattle=Math.max(this.rattle,clamp(this.v/34,0,.6)*(floor==='scree'||floor==='planks'?1.4:floor==='snow'||floor==='hay'?.4:1))
  }

  /** Off a lip nobody falls short: the slower it comes, the higher it is thrown. */
  private leap() {
    const {course}=this, gap=course.gaps.find(g=>this.s>g.from-4&&this.s<g.from+1.5)
    if(!gap||gap.name==='river')return
    this.v=Math.max(this.v,9)
    const t=(gap.to+4-this.s)/(this.v*.94)
    this.vy=Math.max(this.vy,(course.middle(gap.to+4)+.6-this.y)/t+gravity*t/2)
  }
  private lift() {
    this.leap()
    this.air=true
    this.airTime=0
    this.trick=this.trickWay=this.tricks=0
  }
  private touch(ground:number,dt:number) {
    const {course}=this, open=course.gapAt(this.s)
    const floor=open?(course.height(this.s+.5,this.d)-course.height(this.s-.5,this.d))*this.v:-course.fall(this.s,1)*this.v, hard=Math.max(0,floor-this.vy)
    this.impact=hard
    this.y=ground
    if(course.gapAt(this.s))this.news.push('gap')
    if(this.trickWay) {
      // Half round when it lands: a wobble, never a crash.
      if(this.trick<.62)this.twist(this.trickWay,.7)
      else this.tricks++
      this.trick=this.trickWay=0
    }
    if(this.tricks)this.surge=Math.max(this.surge,.5+.45*this.tricks)
    if(hard>5.5&&this.airTime>.3&&this.traits.bounce>0) {
      this.vy=floor+Math.min(4.2,hard*this.traits.bounce)
      this.airTime=0
      this.tricks=0
      this.y+=this.vy*dt
      this.news.push('thump')
    } else {
      this.air=false
      this.drop=clamp(floor,-30,12)
      this.news.push('land')
    }
    this.rattle=Math.min(1,this.rattle+hard*.07)
  }
}

/** Two carts that touch bounce apart like dodgems. True when they do. */
export function bump(a:Cart,b:Cart) {
  const ds=b.s-a.s, dd=b.d-a.d
  if(Math.abs(ds)>1.9||Math.abs(dd)>1.25||Math.abs(a.y-b.y)>1.2)return false
  const side=dd||.01, push=1.25-Math.abs(dd), wa=b.traits.mass/(a.traits.mass+b.traits.mass), way=Math.sign(side)
  a.d-=way*push*wa*.6;b.d+=way*push*(1-wa)*.6
  const hard=2.2+Math.abs(a.v-b.v)*.25
  a.slide-=way*hard*wa*1.4;b.slide+=way*hard*(1-wa)*1.4
  if(Math.abs(ds)>1.1) {
    const front=ds>0?b:a, back=ds>0?a:b, over=back.v-front.v
    if(over>0) {back.v-=over*.45;front.v+=over*.5}
  }
  a.rattle=Math.min(1,a.rattle+.35);b.rattle=Math.min(1,b.rattle+.35)
  return true
}
