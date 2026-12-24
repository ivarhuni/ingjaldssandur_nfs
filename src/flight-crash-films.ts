import * as T from 'three'
import { fastNormals } from './fast-normals'
import type { CrashAir } from './flight-crash-air'
import { bales, earth, straw, turf, white } from './flight-crash-air'
import { corners, fixed, HeavyBody, Trail, type Height } from './flight-crash-body'
import { nearest, slopes, strips, waters, type CrashId, type Place, type Slope, type Strip } from './flight-crash-plan'
import { barn as shed, hatch, type CrashBarn, type SnowTongue } from './flight-crash-set'
import { GoggleSeal } from './flight-crash-seal'
import { ejectorSeat, type Slot, type WaySound } from './flight-crash-ways'
import type { PartName, Wreck } from './flight-crash-wreck'
import { Parts } from './story-machinery-parts'
import { baleSize, type Wrap } from './toy-bale'
import { Fleck } from './toy-flecks'

// The five crashes. A film says where the machine is at any moment of its own
// clock, what comes off it and flies about, how fast time runs and where the
// lens stands. The two people in it leave at `leave`; what becomes of them is
// the business of the way out they have.

const {clamp,lerp,smoothstep}=T.MathUtils
const X=new T.Vector3(1,0,0), Y=new T.Vector3(0,1,0), Z=new T.Vector3(0,0,1)
const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), q1=new T.Quaternion(), m=new T.Matrix4(), one=new T.Vector3(1,1,1)
const turn=new T.Euler(0,0,0,'YXZ')
export interface Stand { readonly x:number, readonly z:number, readonly yaw:number }
export type Lens=(t:number,eye:T.Vector3,aim:T.Vector3)=>number
export interface Shot { readonly from:number, readonly slot?:Slot, readonly lens?:Lens, /** How much the ground shakes it. */ readonly shake?:number }
export interface FilmWorld {
  readonly ground:Height, readonly wreck:Wreck, readonly air:CrashAir, readonly barn:CrashBarn, readonly snow:SnowTongue
  readonly sound:WaySound, readonly root:T.Group
}

export abstract class CrashFilm {
  /** Seconds at which the two leave the machine, and at which the crash itself is over. */
  leave=.9
  over=11
  /** How long the way out has, from the seat to the ground. */
  abstract readonly flight:number
  readonly rest=new T.Vector3()
  readonly land:Stand={x:0,z:0,yaw:0}
  abstract readonly shots:readonly Shot[]
  /** Seconds since both of them stood on their feet, or less than nothing. */
  since=-1
  /** When they will be down, by the clock of the film. */
  due=99
  /** Seconds after both stand at which something large and flat comes down on whatever they came with. */
  readonly flat:number=Infinity
  /** Where the new machine lands, metres behind them and to their left. */
  readonly gift:{readonly back:number,readonly side:number}={back:6.5,side:5.6}
  /** The moment somebody took the picture, by the clock of the film. */
  photo=3
  /** The best few seconds by themselves, for the flight in which everything happens. */
  abstract readonly best:readonly [number,number]
  protected site:Strip={x:0,z:0,yaw:0}
  protected readonly d=new T.Vector3()
  protected readonly r=new T.Vector3()
  private readonly cues:(readonly [at:number,go:()=>void])[]=[]
  private readonly last:(readonly [at:number,go:()=>void])[]=[]
  private smoke
  protected readonly drift=new T.Vector3()
  private readonly before=new T.Vector3()
  private once=false
  constructor(readonly id:CrashId,protected readonly world:FilmWorld){this.smoke=world.air.end_()}
  /** A film near a place, though never on the same ground as the one before. */
  begin(place:Place) {
    this.cues.length=this.last.length=0
    this.since=-1
    this.once=false
    this.smoke=this.world.air.end_()
    this.world.wreck.whole()
    this.world.wreck.root.visible=true
    this.stage(place)
    this.step(0,0)
  }
  protected abstract stage(place:Place):void
  protected lay(site:Strip) {
    this.site=site
    this.d.set(Math.sin(site.yaw),0,-Math.cos(site.yaw))
    this.r.set(Math.cos(site.yaw),0,Math.sin(site.yaw))
  }
  /** Metres along the strip and to the right of it. */
  protected along(s:number,side:number,out:T.Vector3){return out.set(this.site.x+this.d.x*s+this.r.x*side,0,this.site.z+this.d.z*s+this.r.z*side)}
  protected floor(p:{x:number,z:number}){return Math.max(0,this.world.ground(p.x,p.z))}
  /** They stand so that the lens sees the wreck behind them. */
  protected landAt(x:number,z:number){(this as {land:Stand}).land={x,z,yaw:Math.atan2(x-this.rest.x,z-this.rest.z)}}
  protected at(t:number,go:()=>void){this.cues.push([t,go])}
  /** Seconds after both are down: the last small joke. */
  protected afterwards(t:number,go:()=>void){this.last.push([t,go])}
  protected put(x:number,y:number,z:number,yaw:number,pitch:number,bank:number) {
    const {frame}=this.world.wreck
    frame.position.set(x,y,z)
    frame.quaternion.setFromEuler(turn.set(pitch,-yaw,-bank))
  }
  step(t:number,dt:number) {
    const {wreck}=this.world, {frame}=wreck
    for(const [at,go] of this.cues)if(at<=t&&at>t-dt)go()
    this.move(t,dt)
    if(dt>0){this.drift.copy(frame.position).sub(this.before).multiplyScalar(this.once?1/dt:0);this.once=true}
    this.before.copy(frame.position)
    this.effects(t,dt)
    if(this.since>=0) {
      const was=this.since
      this.since+=dt
      for(const [at,go] of this.last)if(at<=this.since&&at>was)go()
    }
    for(const part of wreck.parts.values())part.step(dt,(x,z)=>this.partFloor(x,z),(p,hard)=>this.knock(p.group.position,hard,p.name))
  }
  protected partFloor(x:number,z:number){return this.world.ground(x,z)}
  protected abstract move(t:number,dt:number):void
  protected effects(_t:number,_dt:number) {}
  rate(_t:number){return 1}
  protected knock(p:T.Vector3,hard:number,name:PartName) {
    const {air,sound}=this.world
    air.clods(p.x,this.floor(p)+.05,p.z,0,2+hard*.4,0,Math.min(26,6+hard*2),turf,Fleck.Clod,2.5)
    air.dust(p.x,p.z,.8,0,0,Math.min(.4,.06*hard),1)
    if(hard>3)sound.cue(name==='wheel'?'thump':'clatter',{gain:Math.min(1,hard/11),pitch:name==='spin'?1.2:.9})
  }
  /** Black smoke with a little fire in it, from the engine. */
  protected fume(dt:number,power=1,heat=.25) {
    if(dt<=0)return
    const {wreck,air}=this.world
    a.set(0,wreck.half.y*.35,-wreck.half.z*.55).applyQuaternion(wreck.frame.quaternion).add(wreck.frame.position)
    air.trail(this.smoke,a.x,a.y,a.z,.42*power,0x4a4543,2.6,heat)
  }
  /** The middle of the machine, moved in its own frame. */
  protected from(x:number,y:number,z:number,out:T.Vector3){const {frame}=this.world.wreck;return out.set(x,y,z).applyQuaternion(frame.quaternion).add(frame.position)}
  /** An aeroplane is twelve metres wide and a flying tractor eight: the lens stands back for it. */
  protected get big(){return this.world.wreck.kind==='plane'?1.28:1}
  /** Beside, before or behind it, level whatever it does: ahead, right, up in metres. */
  protected beside(ahead:number,right:number,up:number,out:T.Vector3) {
    const {frame}=this.world.wreck
    ahead*=this.big;right*=this.big
    out.copy(frame.position).addScaledVector(this.d,ahead).addScaledVector(this.r,right)
    out.y=Math.max(out.y+up,this.floor(out)+.5)
    return out
  }
  protected still(s:number,side:number,up:number,out:T.Vector3){this.along(s,side,out);out.y=this.floor(out)+up;return out}
  protected look(out:T.Vector3,up=0){return out.copy(this.world.wreck.frame.position).setY(this.world.wreck.frame.position.y+up)}
  /** Metres a second it goes, as a way and as a number. */
  get pace(){return this.drift}
  get drift_(){return this.drift.length()}
  /** The last small joke has a picture of its own: from and to in seconds after both stand. */
  readonly joke:{readonly from:number,readonly to:number}={from:2.85,to:4.35}
  /** Where the lens is among the shots when the way out has the picture again. */
  get glideFrom(){return this.shots.find(s=>s.slot==='glide')?.from??this.leave+1}
  abstract gag(u:number,eye:T.Vector3,aim:T.Vector3):number
  /** Where a hero sits once his seat is all he has: hips and turn. False while he sits in the machine. */
  seat(_i:number,_t:number,_at:T.Vector3,_turn:T.Quaternion){return false}
  /** 1 they cheer, 0 they hold on with round mouths. */
  mood(_t:number){return 1}
  end() {}
}

/** Where a sliding thing is after t seconds, for a speed that changes. */
class Run {
  private readonly s:number[]=[]
  speeds:number[]=[]
  constructor(s0:number,v0:number,seconds:number,slow:(t:number,s:number,v:number)=>number) {
    let s=s0, v=v0
    for(let i=0;i<=seconds*120;i++){this.s.push(s);this.speeds.push(v);v=Math.max(0,v+slow(i/120,s,v)/120);s+=v/120}
  }
  at(t:number){const f=clamp(t*120,0,this.s.length-1.001), i=Math.floor(f);return lerp(this.s[i],this.s[i+1],f-i)}
  speed(t:number){return this.speeds[Math.round(clamp(t*120,0,this.speeds.length-1))]}
  when(s:number){const i=this.s.findIndex(x=>x>=s);return (i<0?this.s.length-1:i)/120}
}

/** A long skid through the hay harvest; it ends on its nose, and the tail wags. */
class Hay extends CrashFilm {
  readonly flight=9.6
  private trail=new Trail()
  private readonly touch=3.3
  private stop=8
  private readonly hits:{i:number,t:number,x:number,y:number,z:number,wrap:Wrap,gone:boolean}[]=[]
  private readonly nose=new T.Vector3()
  private yaw=0
  private rolls=0
  override readonly joke={from:2.7,to:4.95}
  constructor(world:FilmWorld){super('hay',world)}
  protected stage(p:Place) {
    const {world,touch}=this, {wreck,ground,air,sound}=world, {half}=wreck
    this.lay(nearest(strips,s=>[s.x,s.z],p.x,p.z,this.site))
    // The skid, worked out in one go: every bale it meets takes some of the way off it.
    const wing=wreck.kind==='plane'?5.6:wreck.kind==='haywing'?3.6:1.5
    const body=new HeavyBody([...corners({x:half.x,y:half.y,z:half.z},.30),{at:new T.Vector3(-wing,-half.y*.2,0),grip:.12},{at:new T.Vector3(wing,-half.y*.2,0),grip:.12}],{x:half.x+wing*.35,y:half.y,z:half.z},{stiff:190,damp:9,air:.045,calm:1.3})
    this.along(14,0,a)
    body.p.set(a.x,this.floor(a)+half.y+.12,a.z)
    body.q.setFromEuler(turn.set(.10,-this.site.yaw,.05))
    body.v.copy(this.d).multiplyScalar(33).setY(-3.2)
    this.trail=new Trail()
    this.hits.length=0
    this.trail.add(body.p,body.q)
    let next=.62, k=0
    for(let step=1;step<=8*240;step++) {
      const t=step*fixed
      if(t>next&&body.v.length()>9) {
        const s=k%2?1:-1
        body.v.multiplyScalar(.93)
        body.v.y+=1.1
        body.w.y+=s*.32
        body.w.z+=s*.4
        // Three that burst, one that is thrown whole.
        a.set(s*.7,0,-half.z-.2).applyQuaternion(body.q).add(body.p)
        this.hits.push({i:k,t:touch+t,x:a.x,y:this.floor(a)+baleSize.radius,z:a.z,wrap:(['hay','hay','pink','hay','white','hay','green'] as const)[k%7],gone:false})
        k++;next=t+.44+.06*k
      }
      // It never leaves the field: the nose is led back to the middle of the strip.
      a.copy(body.p).sub(b.set(this.site.x,body.p.y,this.site.z))
      const side=a.dot(this.r)
      body.v.addScaledVector(this.r,-side*.012)
      body.step(ground)
      if(step%4===0)this.trail.add(body.p,body.q)
      if(body.v.length()<4.2)break
    }
    this.stop=touch+this.trail.seconds
    this.trail.at(99,a,q1)
    b.set(0,0,-1).applyQuaternion(q1)
    this.yaw=Math.atan2(b.x,-b.z)
    b.setY(0).normalize()
    this.nose.copy(a).addScaledVector(b,half.z)
    this.nose.y=this.floor(this.nose)
    this.rest.copy(this.nose)
    // The last heap: six bales that do not give way.
    const heap:[number,number,number][]=[[-1.25,0,0],[0,0,.15],[1.25,0,0],[-.62,1,0],[.62,1,.1],[0,2,0]]
    for(const [x,row,z] of heap) {
      c.copy(this.nose).addScaledVector(b,1.35+z).add(a.set(-b.z*x,0,b.x*x))
      this.hits.push({i:k++,t:1e9,x:c.x,y:this.floor(c)+baleSize.radius*(1+1.72*row),z:c.z,wrap:row===2?'pink':'hay',gone:false})
    }
    // And the rest of the harvest, in two rows to the left and the right.
    for(let n=0;k<bales;n++,k++) {
      this.along(26+n*8.5,(n%2?1:-1)*(7.5+1.5*Math.sin(n*5)),c)
      this.hits.push({i:k,t:1e9,x:c.x,y:this.floor(c)+baleSize.radius,z:c.z,wrap:n%5===2?'white':'hay',gone:false})
    }
    const {stop}=this
    this.leave=.8
    this.over=stop+2.4
    this.photo=stop+.10
    this.trail.at(this.trail.seconds,a)
    this.along(0,0,b)
    const s=a.sub(b).dot(this.d)
    this.along(s-5,this.r.dot(this.nose.clone().sub(this.along(s,0,c)))>0?-13:13,c)
    this.landAt(c.x,c.z)
    this.at(touch,()=>{
      sound.boom('crash',.8,wreck.frame.position);sound.cue('slide',{gain:1.1})
      const f=wreck.frame.position
      for(let n=0;n<9;n++)air.dust(f.x+this.r.x*(n-4),f.z+this.r.z*(n-4),1.6,this.d.x*9,this.d.z*9,.34,1.5)
      air.clods(f.x,this.floor(f)+.1,f.z,this.d.x*14,7,this.d.z*14,60,earth,Fleck.Clod,5,.13)
    })
    this.at(touch+.75,()=>{
      if(wreck.kind==='heli')return
      // One wheel has somewhere else to be.
      wreck.lose('wheel',this.drift,a.copy(this.d).multiplyScalar(6).addScaledVector(this.r,2.4).setY(4),b.copy(this.r).multiplyScalar(-14),{calm:.02,air:.01})
      sound.cue('pop',{gain:.9})
    })
    this.at(stop,()=>{
      sound.boom('crash',1,this.nose);sound.cue('crunch',{gain:1.3});sound.cue('creak',{gain:1,pitch:.7})
      air.bang(this.nose.x,this.nose.y+.6,this.nose.z,2.4,'M')
      for(let n=0;n<4;n++)air.clods(this.nose.x,this.nose.y+.7,this.nose.z,this.d.x*5,8,this.d.z*5,30,straw,Fleck.Straw,6,.13,4)
      a.set(0,0,1).applyQuaternion(wreck.frame.quaternion)
      wreck.lose('spin',b.copy(this.d).multiplyScalar(6),c.copy(this.r).multiplyScalar(5).setY(9),X.clone().multiplyScalar(9),{calm:.06})
    })
    this.at(stop+1.1,()=>sound.cry('dog',this.nose,2))
    this.at(stop+1.75,()=>sound.cry('dog',this.nose,0))
    if(wreck.kind!=='heli') {
      this.afterwards(2.7,()=>sound.cue('horn-tractor',{gain:.5,pitch:2}))
      this.afterwards(3.95,()=>{sound.cue('thump',{gain:.7,pitch:1.3});sound.cry('dog',this.nose,2)})
    }
    this.afterwards(wreck.kind==='heli'?3.05:4.45,()=>{
      sound.cue('creak',{gain:.8,pitch:1.4})
      wreck.lose('tail',new T.Vector3(),a.copy(this.d).multiplyScalar(-1.4).setY(1.6),b.copy(this.r).multiplyScalar(-1.2),{})
    })
    if(wreck.kind==='heli')this.afterwards(4.0,()=>{sound.cue('horn-tractor',{gain:.6,pitch:1.6})})
  }
  override rate(t:number) {
    const {touch,stop}=this
    const slow=(at:number,from:number,to:number,deep:number)=>1-(1-deep)*smoothstep(t,at-from,at)*(1-smoothstep(t,at+to*.5,at+to))
    return Math.min(slow(touch,.10,.30,.30),slow(stop+.18,.16,.55,.34),slow(this.leave+.35,.25,.65,.5))
  }
  protected move(t:number,dt:number) {
    const {world,touch,stop,trail,hits}=this, {wreck,air,sound}=world, {frame,half}=wreck
    if(t<touch) {
      // Down out of the sky, one wing low and then the other.
      const left=touch-t
      trail.at(0,a,q1)
      this.put(a.x-this.d.x*33*left,a.y+3.2*left+1.55*left*left,a.z-this.d.z*33*left,this.site.yaw,lerp(.10,-.20,smoothstep(left,.3,1.8)),.26*Math.sin(t*3.1)*smoothstep(left,0,1)+.05)
    } else if(t<stop)trail.at(t-touch,frame.position,frame.quaternion)
    else {
      // Nose in, tail up, a wobble, and then it wags.
      const s=t-stop, tip=1.30*(1-Math.exp(-3.4*s)*(Math.cos(s*5.2)+.65*Math.sin(s*5.2)))
      trail.at(99,a,q1)
      frame.quaternion.setFromEuler(turn.set(-tip,-this.yaw,.10*Math.sin(s*4)*Math.exp(-1.2*s)))
      frame.quaternion.slerp(q1,1-smoothstep(s,0,.22))
      // The nose stays where it dug in.
      b.set(0,-half.y*.25,-half.z*.95).applyQuaternion(frame.quaternion)
      c.copy(this.nose).setY(this.nose.y-.18*smoothstep(s,0,.4)).sub(b)
      frame.position.copy(a).lerp(c,smoothstep(s,0,.25))
    }
    // The wheel that ran away has thought better of it: back it comes, once round, and leans on the old nose.
    const lost=wreck.kind==='heli'?undefined:wreck.part('wheel'), home=this.since-2.6
    if(lost?.body&&home>0) {
      const u=clamp(home/1.35,0,1), k=1-(1-u)**2, an=lerp(-2.5,.55,k), wide=lerp(8,1.55,k), r=Math.max(lost.half.y,lost.half.z), lean=home>1.35?.30*(1-Math.exp(-5*(home-1.35))*Math.cos((home-1.35)*13)):0
      const x=Math.cos(an)*wide, y=Math.sin(an)*wide, bx=this.nose.x-this.r.x*x-this.d.x*(y+.6), bz=this.nose.z-this.r.z*x-this.d.z*(y+.6)
      a.set(bx,0,bz);a.y=this.floor(a)+r*Math.cos(lean)
      c.copy(a).sub(lost.body.p).setY(0)
      if(u<1&&c.lengthSq()>1e-6)this.rolls=Math.atan2(c.x,-c.z)
      lost.body.p.copy(a)
      lost.body.q.setFromAxisAngle(Y,-this.rolls).multiply(q1.setFromAxisAngle(Z,.22*Math.sin(home*7)*(1-u)+lean)).multiply(q1.setFromAxisAngle(X,-wide*3.2/r))
      lost.settled=1
      if(u<1&&dt>0&&Math.random()<.5)air.clods(a.x,a.y-r,a.z,0,1.6,0,2,turf,Fleck.Clod,1.2,.06)
    }
    const joy=smoothstep(t,stop+.95,stop+1.2)
    wreck.wag('tail',joy*.52*Math.sin((t-stop)*(this.since>2.7?26:17)),joy*.06*Math.sin((t-stop)*34))
    wreck.spin(dt,t<touch+.4?9:lerp(5,0,smoothstep(t,stop-1,stop)))
    for(const h of hits) {
      if(!h.gone&&t>=h.t) {
        h.gone=true
        const v=this.trail.speed(t-touch), {d}=this
        air.set?.hide(h.i)
        air.set?.burst(h.x,h.y,h.z,d.x*v*.8,d.z*v*.8,h.wrap,1.25)
        if(!air.set)air.clods(h.x,h.y,h.z,d.x*v*.6,6,d.z*v*.6,40,straw,Fleck.Straw,5,.12)
        sound.cue('thump',{gain:1.1,pitch:.9+.05*(h.i%4)});sound.cue('crunch',{gain:.7})
      }
      if(!h.gone&&air.set) {
        const heap=h.t>1e8&&Math.hypot(h.x-this.nose.x,h.z-this.nose.z)<4, s=heap?t-stop:-1
        m.compose(a.set(h.x,h.y,h.z),q1.setFromAxisAngle(Y,-this.site.yaw+(heap?0:h.i*1.3)),b.setScalar(1.25))
        if(heap&&s>0){const u=1-Math.exp(-4*s);m.compose(a.addScaledVector(this.d,.9*u*(1+.3*Math.sin(h.i*7))).setY(h.y-.10*u),q1.multiply(new T.Quaternion().setFromAxisAngle(X,.35*u*Math.sin(h.i*9))),b)}
        air.set.set(h.i,m,h.wrap,s>0?.2:0,Math.max(0,s))
      }
    }
  }
  protected override effects(t:number,dt:number) {
    const {world,touch,stop}=this, {air,wreck}=world, f=wreck.frame.position, v=this.drift
    this.fume(dt,t>stop?.6:1,t>stop?0:.3)
    if(t>touch&&t<stop&&dt>0) {
      const fast=Math.hypot(v.x,v.z)
      air.dust(f.x-this.d.x*2,f.z-this.d.z*2,1.3,v.x*.25,v.z*.25,fast*.012,1.1)
      if(Math.random()<.8) {
        this.from((Math.random()-.5)*2,-wreck.half.y,-wreck.half.z*.8,a)
        air.clods(a.x,this.floor(a)+.05,a.z,v.x*.5,fast*.22,v.z*.5,5,Math.random()<.5?earth:straw,Math.random()<.5?Fleck.Clod:Fleck.Straw,3.4,.11)
      }
      if(Math.random()<.35)air.sparks(f.x,this.floor(f)+.1,f.z,3,4)
    }
  }
  get shots():readonly Shot[] {
    const {touch,stop}=this
    this.trail.at(99,a)
    this.along(0,0,b)
    const end=a.clone().sub(b).dot(this.d)
    return [
      {from:0,lens:(_t,eye,aim)=>{this.from(3.2,1.7,-9.5,eye);this.look(aim,.5);return 40}},
      {from:this.leave,slot:'leave'},
      // In the stubble, right where it comes down.
      {from:touch-.62,shake:1,lens:(_t,eye,aim)=>{this.still(30,2.9,.65,eye);this.look(aim,.35);return 44}},
      {from:touch+.62,shake:.6,lens:(_t,eye,aim)=>{this.beside(5.5,9.5,.1,eye);eye.y=this.floor(eye)+1.15;this.look(aim,.35).addScaledVector(this.d,1.8);return 50}},
      {from:touch+2.0,shake:.6,lens:(_t,eye,aim)=>{this.beside(-13,2.2,3.2,eye);this.look(aim,.3).addScaledVector(this.d,4);return 47}},
      {from:Math.max(touch+3.0,stop-1.15),shake:1,lens:(_t,eye,aim)=>{this.still(end+13.5,-5.8,.85,eye);this.look(aim,.6);return 42}},
      {from:stop+1.0,lens:(t,eye,aim)=>{eye.copy(this.nose).addScaledVector(this.r,(-6.2+.35*(t-stop))*this.big).addScaledVector(this.d,-10.5*this.big);eye.y=this.floor(eye)+1.6;aim.copy(this.nose).setY(this.nose.y+4.1);return 50}},
      {from:stop+2.4,slot:'glide'},
    ]
  }
  gag(u:number,eye:T.Vector3,aim:T.Vector3) {
    eye.copy(this.nose).addScaledVector(this.r,-7.5*this.big).addScaledVector(this.d,-7*this.big);eye.y=this.floor(eye)+1.2
    aim.copy(this.nose).addScaledVector(this.d,-1).setY(this.nose.y+4.6-2.4*smoothstep(u,.35,1.0))
    return 52
  }
  get best():readonly [number,number]{return [this.touch-.5,this.stop+.9]}
  override end(){this.world.air.set?.reset()}
}

/** Three skips over the bay like a flat stone, a great splash, and a burp. */
class Sea extends CrashFilm {
  readonly flight=9.8
  private run=new Run(0,1,1,()=>0)
  private readonly touch=2.7
  private readonly hops=[[2.7,1.25,2.1],[3.95,.95,1.35],[4.9,.62,.6]] as const
  private readonly down=5.52
  private readonly bubble:T.Mesh<T.SphereGeometry,T.MeshStandardMaterial>
  private readonly drip={t:0}
  private readonly seal=new GoggleSeal()
  override readonly joke={from:2.85,to:5.0}
  constructor(world:FilmWorld) {
    super('sea',world)
    world.root.add(this.seal.root)
    this.bubble=new T.Mesh(new T.SphereGeometry(1,32,20),new T.MeshStandardMaterial({color:0xcff4ff,roughness:.05,metalness:.1,transparent:true,opacity:.42,emissive:0x5fb8d8,emissiveIntensity:.25,depthWrite:false}))
    this.bubble.name='Crash | the last bubble'
    this.bubble.visible=false
    world.root.add(this.bubble)
  }
  protected override partFloor(x:number,z:number){return Math.max(-.12,this.world.ground(x,z))}
  protected stage(p:Place) {
    const {world,touch,down}=this, {ground,air,sound,wreck}=world, w=nearest(waters,s=>[s.x,s.z],p.x,p.z,this.site.z?this.site:undefined), dir=Math.sin(w.yaw)>0?1:-1
    // It comes to rest just off the beach, in water that has no bottom to speak of.
    const x1=w.x+dir*190
    let z1=w.z
    for(let z=w.z;z<w.z+140;z+=2)if(ground(x1,z)>-1.7){z1=z-4;break}
    const x0=w.x, z0=z1-46, yaw=Math.atan2(x1-x0,-(z1-z0))
    this.lay({x:x0,z:z0,yaw})
    this.site={x:x0,z:z0,yaw}
    this.run=new Run(-90,34,9,(t,_s,v)=>t<touch?0:t<down?-3.6:-v*1.9)
    const end=this.run.at(9)
    this.along(end,0,a)
    this.rest.set(a.x,0,a.z)
    let zb=a.z
    while(ground(a.x,zb)<1.0&&zb<a.z+130)zb+=2
    this.landAt(a.x+dir*6,zb+3)
    this.leave=.8
    this.over=11.2
    this.photo=down+.30
    const splash=(power:number)=>{
      const f=wreck.frame.position
      air.splash(f.x+this.d.x*2,f.z+this.d.z*2,this.drift.x,this.drift.z,power)
      sound.boom('landing',.5+.5*power,f);sound.cue('surf',{gain:.4+.7*power,pitch:1.2});sound.cue('pour',{gain:.6+.4*power})
    }
    this.at(touch,()=>splash(.55));this.at(3.95,()=>splash(.65));this.at(4.9,()=>splash(.7))
    this.at(down,()=>{splash(1.5);sound.boom('crash',.9,wreck.frame.position)
      wreck.lose('spin',this.drift,a.copy(this.d).multiplyScalar(3).addScaledVector(this.r,3).setY(8),b.copy(this.r).multiplyScalar(-6),{air:.5})})
    this.at(down+.12,()=>splash(1.1))
    this.at(8.3,()=>{sound.cue('creak',{gain:.8,pitch:.8});sound.cue('steam',{gain:.6})})
    this.afterwards(3.25,()=>{sound.cue('plip',{gain:1,pitch:.45});sound.cue('pop',{gain:.45,pitch:.5})})
    this.afterwards(3.9,()=>{sound.cue('pop',{gain:1.2});sound.cue('plip',{gain:1.2});const {x,z}=this.bubble.position;for(let n=0;n<7;n++)air.cloud(x+Math.sin(n*.9)*.9,.25,z+Math.cos(n*.9)*.9,Math.sin(n*.9)*2,1.4,Math.cos(n*.9)*2,.35,.3,.6,white)})
    this.afterwards(4.45,()=>sound.cue('horn',{gain:.35,pitch:.62}))
  }
  override rate(t:number) {
    const slow=(at:number,to:number,deep:number)=>1-(1-deep)*smoothstep(t,at-.1,at+.04)*(1-smoothstep(t,at+to*.5,at+to))
    return Math.min(slow(this.touch+.02,.4,.42),slow(this.down+.03,.75,.30),slow(this.leave+.3,.6,.5))
  }
  protected move(t:number,dt:number) {
    const {touch,hops,down,run,world}=this, {wreck}=world, {half}=wreck, s=run.at(t), draught=half.y*.55
    this.along(s,0,a)
    let y=draught, pitch=.06, bank=0
    if(t<touch){const left=touch-t;y+=1.4*left+3.1*left*left;pitch=lerp(.12,-.22,smoothstep(left,.2,1.6));bank=.22*Math.sin(t*2.6)*smoothstep(left,0,1)}
    else if(t<down) {
      for(const [from,long,high] of hops)if(t>=from&&t<from+long){const u=(t-from)/long;y+=high*4*u*(1-u);pitch=lerp(.30,-.16,u);bank=.16*Math.sin(u*Math.PI*2)*(from>3?-1:1)}
    } else {
      const w=t-down, sink=this.since<0?0:.80*smoothstep(this.since,.2,2.8)+.20*smoothstep(this.since,2.8,3.2)
      // It digs in, comes up again, and lies there breathing.
      y+=-1.25*Math.exp(-2.1*w)*Math.sin(w*5.2)+.10*Math.sin(t*1.9)-.30*smoothstep(w,2,5)
      pitch=-.34*Math.exp(-1.5*w)*Math.cos(w*4.4)-.10*smoothstep(w,2,5)+.05*Math.sin(t*1.5)
      bank=.20*Math.exp(-.8*w)*Math.sin(w*3.4)+.05*Math.sin(t*1.2)
      // The tail goes last, straight up, and turns once like a dancer.
      pitch=lerp(pitch,-1.38,smoothstep(this.since,.0,1.5))
      y-=sink*(half.z*2+3.4)-1.6*smoothstep(this.since,0,1.4)*(1-sink)
    }
    this.put(a.x,y,a.z,this.site.yaw+(this.since>0?2.6*smoothstep(this.since,.9,3):0),pitch,bank)
    wreck.root.visible=this.since<3.25
    wreck.spin(dt,t<down?9:0)
    const {bubble}=this, u=this.since
    bubble.visible=u>3.25&&u<3.9
    // Out of the bubble, and with the flying goggles on: the seal of the bay.
    const up=u>3.9?1+.20*Math.exp(-3*(u-3.9))*Math.sin((u-3.9)*9)-Math.exp(-7*(u-3.9)):0, face=Math.atan2(this.land.x-this.rest.x,this.land.z-this.rest.z)
    this.seal.show(this.rest.x,this.rest.z,up,face+.30+.5*Math.sin((u-3.9)*2.2)*smoothstep(u,4.2,4.6),t)
    if(bubble.visible) {
      const k=smoothstep(u,3.25,3.85), wob=.10*Math.sin(u*19)
      bubble.scale.set(1.25*k*(1+wob),1.15*k*(1-wob),1.25*k*(1+wob))
      bubble.position.set(this.rest.x,.55*k+.25*(u-3.25),this.rest.z)
    }
  }
  protected override effects(t:number,dt:number) {
    const {air,wreck}=this.world, f=wreck.frame.position, {drift}=this
    if(this.since<1.4)this.fume(dt,t>this.down?.55:1,t>this.down?0:.3)
    if(dt<=0)return
    const fast=Math.hypot(drift.x,drift.z)
    if(t>this.down&&t<this.down+1.6)air.splash(f.x+this.d.x*3,f.z+this.d.z*3,drift.x,drift.z,.10+.012*fast)
    // Spray that streams off it while it hops.
    if(t>this.touch&&t<this.down)air.clods(f.x,f.y-.4,f.z,drift.x*.7,1,drift.z*.7,4,[.8,.9,.95],Fleck.Drop,1.6,.05,1.2)
    this.drip.t+=dt
    if(this.since>0&&this.since<3.2&&this.drip.t>.09) {
      this.drip.t=0
      const an=Math.random()*6.28
      air.cloud(this.rest.x+Math.cos(an)*1.6,.1,this.rest.z+Math.sin(an)*1.6,Math.cos(an),1.4,Math.sin(an),.8,.5,.8,white)
    }
  }
  get shots():readonly Shot[] {
    const {touch,down}=this
    return [
      {from:0,lens:(_t,eye,aim)=>{this.from(-3.4,1.6,-9.5,eye);this.look(aim,.4);return 41}},
      {from:this.leave,slot:'leave'},
      {from:touch-.35,shake:.3,lens:(_t,eye,aim)=>{this.beside(7,-13,-.5,eye);eye.y=1.3;this.look(aim,.2).addScaledVector(this.d,1.5);return 46}},
      {from:3.95-.2,shake:.4,lens:(_t,eye,aim)=>{this.along(this.run.at(this.down)+15,-4.5,eye).setY(1.15);this.look(aim,.5);return 38}},
      {from:down-.12,shake:1,lens:(_t,eye,aim)=>{this.along(this.run.at(9)+13,8.5,eye).setY(2.0);this.along(this.run.at(9)-3,0,aim).setY(2.6);return 52}},
      {from:down+2.1,lens:(t,eye,aim)=>{const an=.5+.09*(t-down);eye.set(this.rest.x+Math.sin(an)*10.5*this.big,2.1,this.rest.z+Math.cos(an)*10.5*this.big);aim.copy(this.rest).setY(.9);return 44}},
      {from:down+3.5,slot:'glide'},
    ]
  }
  gag(_u:number,eye:T.Vector3,aim:T.Vector3) {
    const near=smoothstep(this.since,3.85,4.4)
    b.set(this.land.x-this.rest.x,0,this.land.z-this.rest.z).normalize()
    eye.copy(this.rest).addScaledVector(b,lerp(7.2,4.4,near)).add(a.set(b.z*2.6,0,-b.x*2.6).multiplyScalar(1-.6*near)).setY(lerp(1.15,.95,near))
    aim.copy(this.rest).setY(lerp(.95,.62,near))
    return 42
  }
  get best():readonly [number,number]{return [this.touch-.35,this.down+1.1]}
  override end(){this.bubble.visible=this.seal.root.visible=false;this.world.wreck.root.visible=true}
}

/** Seconds after both stand at which the front of the barn begins to lean. */
const tips=3.0
interface Flying { readonly o:T.Object3D, readonly v:T.Vector3, readonly w:T.Vector3, floor:number, done:boolean }
/** In at one door and out through a hole of its own shape, with the washing on. */
class Barn extends CrashFilm {
  readonly flight=9.4
  private run=new Run(0,1,1,()=>0)
  private readonly door=62
  private inAt=4
  private outAt=5
  private stopAt=8
  private base=0
  private readonly flying:Flying[]=[]
  private readonly hens:{from:T.Vector3,v:T.Vector3,t:number,lot:number}[]=[]
  private cockAt=-1
  constructor(world:FilmWorld){super('barn',world)}
  protected stage(p:Place) {
    const {world,door}=this, {barn,air,sound,wreck}=world, {half,frame}=wreck
    this.lay(nearest(strips,s=>[s.x,s.z],p.x,p.z,this.site))
    this.flying.length=0
    this.cockAt=-1
    this.run=new Run(-88,34,14,(_t,s,v)=>v<=0?0:s<10?0:s<door+shed.long?-3.4:-8.2)
    this.inAt=this.run.when(door-half.z)
    this.outAt=this.run.when(door+shed.long-half.z)
    this.stopAt=this.run.when(this.run.at(14)-.05)
    const mid=door+shed.long/2
    this.along(mid,0,a)
    this.base=Infinity
    for(const s of [door,mid,door+shed.long])for(const x of [-4,0,4])this.base=Math.min(this.base,this.floor(this.along(s,x,b)))
    barn.reset()
    barn.root.visible=true
    barn.root.position.set(a.x,this.base+.06,a.z)
    barn.root.rotation.set(0,-this.site.yaw,0)
    barn.root.updateMatrixWorld(true)
    this.hens.length=0
    const end=this.run.at(14)
    barn.hens.forEach((h,i)=>{
      h.root.getWorldPosition(a)
      this.world.root.add(h.root)
      h.root.position.copy(a)
      this.hens.push({from:a.clone(),v:new T.Vector3().copy(this.r).multiplyScalar((i%2?1:-1)*(1.6+i*.35)).addScaledVector(this.d,3.4+1.5*(i%3)).setY(5.2+.5*(i%4)),t:this.inAt-.16+.03*i,lot:i*1.7})
    })
    this.along(end,0,this.rest)
    this.rest.y=this.floor(this.rest)
    // They come down before the front of it, just where the hatch will be.
    this.along(door-hatch.middle,0,c)
    this.landAt(c.x,c.z)
    this.lie=Math.PI/2-Math.atan2(this.floor(this.along(door-hatch.middle,0,b))-this.base-.02,hatch.middle)
    this.leave=.8
    this.over=this.stopAt+2.3
    this.photo=this.outAt+.16
    const {inAt,outAt}=this
    this.at(this.run.when(10),()=>{sound.boom('crash',.6,frame.position);sound.cue('slide',{gain:1})})
    this.at(inAt-.35,()=>{sound.cue('beep',{gain:.5,pitch:1.2})})
    this.at(inAt+.10,()=>{
      sound.boom('crash',1,frame.position);sound.cue('tin-door',{gain:1.4});sound.cue('clatter',{gain:1.2})
      const back=a.copy(this.d).multiplyScalar(-19)
      wreck.lose('wingL',this.drift,back.clone().addScaledVector(this.r,-6).setY(5.5),new T.Vector3(2,5,3),{})
      wreck.lose('wingR',this.drift,back.clone().addScaledVector(this.r,6).setY(6.5),new T.Vector3(-3,-6,2),{})
      if(wreck.kind==='heli')wreck.lose('spin',this.drift,back.clone().setY(13),new T.Vector3(0,16,0),{air:.6,calm:.02})
      for(const s of [-1,1]){this.along(door,s*3.3,b);air.sparks(b.x,this.base+2,b.z,26,8);air.clods(b.x,this.base+2,b.z,0,5,0,18,[.5,.4,.28],Fleck.Splinter,5,.16)}
      for(let n=0;n<10;n++){this.along(door,(n-4.5)*1.1,b);air.dust(b.x,b.z,1.4,this.d.x*6,this.d.z*6,.4,1.6)}
    })
    this.at(inAt+.16,()=>{this.squawk()})
    this.at(outAt,()=>{
      sound.boom('crash',1,frame.position);sound.cue('barn-door',{gain:1.5});sound.cue('crunch',{gain:1.2})
      const {plug}=barn
      plug.updateWorldMatrix(true,false)
      const o=new T.Vector3(), q=new T.Quaternion()
      plug.matrixWorld.decompose(o,q,b)
      this.loose.position.copy(o);this.loose.quaternion.copy(q)
      this.world.root.add(this.loose)
      this.loose.add(plug)
      plug.position.set(0,-1.7,shed.long/2)
      this.loose.position.addScaledVector(this.d,shed.long/2).setY(this.loose.position.y+1.7)
      this.flying.push({o:this.loose,v:this.d.clone().multiplyScalar(this.run.speed(outAt)*1.12).setY(7.5),w:this.r.clone().multiplyScalar(-3.6),floor:.25,done:false})
      this.along(door+shed.long,0,b)
      for(let n=0;n<4;n++)air.clods(b.x+this.r.x*(n-1.5)*1.1,this.base+1.3+.4*n,b.z+this.r.z*(n-1.5)*1.1,this.d.x*19,5,this.d.z*19,30,[.55,.44,.30],Fleck.Splinter,6,.24,4)
      for(let n=0;n<12;n++){this.along(door+shed.long+1,(n-5.5)*.8,b);air.cloud(b.x,this.base+.8+2*Math.random(),b.z,this.d.x*9,1.6,this.d.z*9,1.9,.6,1.6,[.62,.52,.38])}
      air.feathers(b.x,this.base+2,b.z,this.d.x*12,3,this.d.z*12,90)
    })
    this.at(outAt+.42,()=>{this.cockAt=outAt+.42})
    this.at(outAt+1.05,()=>{sound.cue('bell',{gain:1.1,pitch:1.3})})
    this.at(this.stopAt,()=>{sound.cue('thump',{gain:.9});sound.cue('winddown',{gain:.7})})
    this.at(this.stopAt+1.0,()=>sound.cue('creak',{gain:.8}))
    this.afterwards(2.55,()=>sound.cue('creak',{gain:1.1,pitch:.6}))
    this.afterwards(tips+.05,()=>sound.cue('creak',{gain:1.2,pitch:.45}))
    this.afterwards(tips+.55,()=>sound.cue('gust',{gain:.8}))
    this.afterwards(this.flat,()=>{
      const {land}=this
      sound.boom('crash',1,barn.root.position);sound.cue('tin-door',{gain:1.4});sound.cue('clatter',{gain:1.1})
      // The dust goes out from under it on three sides, and up through the hatch.
      for(let n=0;n<26;n++) {
        const s=n<13?-1:1, u=(n%13)/12
        this.along(door-u*8,s*5.1,b)
        air.dust(b.x,b.z,1.3,this.r.x*s*7,this.r.z*s*7,.36,1.1)
        this.along(door-8.2,s*u*5,b)
        air.dust(b.x,b.z,1.3,-this.d.x*7,-this.d.z*7,.34,1.0)
      }
      for(let n=0;n<14;n++){const an=n*.45;air.cloud(land.x+Math.sin(an)*.9,this.base+.2,land.z+Math.cos(an)*.9,Math.sin(an)*.6,3.2,Math.cos(an)*.6,.6,.35,1.1,[.62,.52,.38])}
      air.feathers(land.x,this.base+1.2,land.z,0,2,0,40)
    })
    this.afterwards(this.flat+.75,()=>{sound.cue('pop',{gain:.5,pitch:1.5});this.squawk()})
  }
  private readonly loose=new T.Group()
  private lie=Math.PI/2
  override readonly flat=tips+1.12
  override readonly gift={back:.6,side:8.4}
  override readonly joke={from:2.6,to:4.9}
  get best():readonly [number,number]{return [this.inAt-1.0,this.outAt+1.15]}
  private squawk(){const {sound}=this.world;for(const [i,p] of [1.5,1.9,1.3].entries())sound.cue('chirp',{gain:.8,pitch:p*.6,pan:i-1})}
  override rate(t:number) {
    const {inAt,outAt}=this, slow=(at:number,before:number,to:number,deep:number)=>1-(1-deep)*smoothstep(t,at-before-.12,at-before)*(1-smoothstep(t,at+to*.6,at+to))
    return Math.min(slow(this.leave+.3,0,.6,.5),slow(inAt,0,.34,.45),slow(outAt,.05,.50,.27))
  }
  protected move(t:number,dt:number) {
    const {world,run,inAt,outAt,door}=this, {wreck,barn}=world, {frame,half}=wreck, s=run.at(t), v=run.speed(t), low=half.y+.02
    this.along(s,0,a)
    const inside=smoothstep(s,door-9,door-half.z)*(1-smoothstep(s,door+shed.long+2,door+shed.long+12)), soft=(this.floor(this.along(s+3,0,b))+this.floor(this.along(s-3,0,c)))/2
    let y=lerp(soft,this.base+.08,inside)+low
    const left=Math.max(0,this.run.when(10)-t)
    y+=1.5*left+1.45*left*left
    const shiver=.03*Math.sin(t*47)*clamp(v/20,0,1), after=t-outAt
    let bank=.20*Math.sin(t*2.8)*smoothstep(left,0,1)+shiver, pitch=lerp(.05,-.20,smoothstep(left,.4,1.8))+shiver*.7, yaw=this.site.yaw
    if(after>0){bank+=.16*Math.sin(after*4)*Math.exp(-after);pitch+=.13*Math.sin(after*6)*Math.exp(-1.6*after);yaw+=.5*smoothstep(t,outAt+.6,this.stopAt)}
    this.along(s,0,a)
    this.put(a.x,y,a.z,yaw,pitch,bank)
    wreck.spin(dt,t<inAt+.1?9:4*clamp(v/20,0,1))
    // The washing: it hangs, blows, and then it is a scarf, a moustache and a flag.
    const line=run.when(door+shed.long/2+1.2-half.z)
    for(const [i,cloth] of barn.cloths.entries()) {
      if(t>=line&&cloth.mesh.parent===barn.line) {
        frame.add(cloth.mesh)
        // Johns for a beard, the shirt on the back, the sheet as a scarf, the sock for the weathercock.
        const z=-half.z*[.93,-.30,.42,.80][i], x=[0,0,0,half.x*.25][i], yy=half.y*[.42,1.02,1.0,1.35][i]
        cloth.mesh.position.set(x,yy,z)
        cloth.mesh.rotation.set(0,[0,0,.12,.4][i],0)
        if(!i)world.sound.cue('sheet',{gain:1.3})
      }
      const flying=cloth.mesh.parent===frame
      cloth.wave(t,flying?clamp(v/16,.0,1)*.93+.03*Math.sin(t*3+i):t>inAt?.35:.06+.05*Math.sin(t*1.7+i))
    }
    // The roof jumps, and thinks about it.
    const hop=t-outAt
    barn.roof.position.y=hop>0&&hop<.62?1.0*4*(hop/.62)*(1-hop/.62):0
    barn.roof.rotation.z=hop>0?.045*Math.exp(-1.6*hop)*Math.sin(hop*11):0
    if(this.cockAt>=0) {
      const u=clamp((t-this.cockAt)/.62,0,1)
      if(barn.cock.parent===barn.root&&u<1) {
        b.copy(barn.cock.position.set(0,shed.ridge+.1,-shed.long/2+1.2)).applyMatrix4(barn.root.matrixWorld)
        this.world.root.add(barn.cock)
        this.cockFrom.copy(b)
      }
      if(u<1) {
        this.from(0,half.y*.75,-half.z*.86,c)
        barn.cock.position.lerpVectors(this.cockFrom,c,u)
        barn.cock.position.y+=2.4*u*(1-u)*2
        barn.cock.rotation.set(u*6.28,t*9,0)
      } else {
        if(barn.cock.parent!==frame){frame.add(barn.cock);barn.cock.position.set(0,half.y*.62,-half.z*.86)}
        barn.cock.rotation.set(0,(t-this.cockAt)*8*Math.exp(-.35*(t-this.cockAt))+.3*Math.sin(t*2),0)
      }
    }
    for(const f of this.flying)if(!f.done&&dt>0) {
      f.v.y-=9.81*dt
      f.o.position.addScaledVector(f.v,dt)
      f.o.quaternion.premultiply(q1.setFromAxisAngle(a.copy(f.w).normalize(),f.w.length()*dt))
      const floor=this.floor(f.o.position)+f.floor
      if(f.o.position.y<floor) {
        f.o.position.y=floor
        if(Math.abs(f.v.y)<2.5){f.done=true;f.o.quaternion.setFromEuler(turn.set(-Math.PI/2+.02,-this.site.yaw,0))}
        else {world.sound.cue('clatter',{gain:.8});world.air.dust(f.o.position.x,f.o.position.z,2,f.v.x*.2,f.v.z*.2,.4,1);f.v.y*=-.32;f.v.x*=.45;f.v.z*=.45;f.w.multiplyScalar(.4)}
      }
    }
    // The front has thought about it long enough. It takes its time, and then it does not.
    const tip=clamp((this.since-tips)/(this.flat-tips),0,1), after_=this.since-this.flat
    barn.fall(this.since<2.55?0:tip<1?.012*Math.sin((this.since-2.55)*21)*(1-tip)+tip**2.6:1-.022*Math.abs(Math.sin(after_*17))*Math.exp(-6*after_),this.lie)
    this.coop(t)
  }
  private readonly cockFrom=new T.Vector3()
  private coop(t:number) {
    const {hens,world,stopAt}=this, {barn,wreck,air}=world, {half}=wreck
    for(const [i,h] of hens.entries()) {
      const hen=barn.hens[i], u=t-h.t
      if(u<0){hen.pose(t+h.lot,0,smoothstep(Math.sin(t*2.3+h.lot),.5,.8));continue}
      // One of them rides along and has something to say about it.
      if(i===0) {
        const at=smoothstep(t,stopAt+.1,stopAt+1.0), seat=this.from(0,half.y*.98,half.z*.05,c)
        a.copy(h.from).addScaledVector(h.v,Math.min(u,1.1)).setY(this.base+1+3.2*Math.min(1,u))
        a.lerp(seat,clamp(u*1.4,0,1))
        a.y+=1.3*(1-at)
        hen.root.position.copy(a)
        hen.root.rotation.set(0,-this.site.yaw+Math.PI*(.5+.5*at)+.3*Math.sin(t*1.2),0)
        hen.pose(t,1-at,0)
        continue
      }
      const g=5.4, land=(h.v.y+Math.sqrt(h.v.y**2+2*g*.2))/g, w=Math.min(u,land)
      a.copy(h.from).addScaledVector(h.v,w).setY(h.from.y+h.v.y*w-.5*g*w*w)
      const f=this.floor(a)
      if(u>=land||a.y<f)a.y=f
      // Down again they walk off as if nothing had happened.
      const walk=Math.max(0,u-land)
      a.addScaledVector(this.r,(i%2?1:-1)*.7*walk)
      a.y=walk>0?this.floor(a):a.y
      hen.root.position.copy(a)
      hen.root.rotation.set(0,Math.atan2(-h.v.x,-h.v.z)+(walk>0?.5*Math.sin(t+h.lot):0),0)
      hen.pose(t+h.lot,walk>0?0:1,0)
      if(u<.9&&Math.random()<.5)air.feathers(a.x,a.y+.3,a.z,0,1,0,2,i%3?white:[.72,.42,.22],.08)
    }
  }
  protected override effects(t:number,dt:number) {
    const {air,wreck}=this.world, f=wreck.frame.position, v=this.drift, fast=Math.hypot(v.x,v.z)
    this.fume(dt,t>this.stopAt?.5:1,t>this.stopAt?0:.3)
    if(dt>0&&fast>2&&t>this.run.when(10)) {
      air.dust(f.x-this.d.x*2,f.z-this.d.z*2,1.2,v.x*.2,v.z*.2,fast*.011,1)
      if(Math.random()<.6){this.from(0,-wreck.half.y,-wreck.half.z*.5,a);air.clods(a.x,this.floor(a)+.05,a.z,v.x*.45,fast*.2,v.z*.45,4,Math.random()<.6?earth:turf,Fleck.Clod,3,.10)}
      if(Math.random()<.4)air.sparks(f.x,this.floor(f)+.1,f.z,4,5)
    }
  }
  /** They stand there, and behind them the whole front of the barn makes up its mind. */
  gag(u:number,eye:T.Vector3,aim:T.Vector3) {
    const far=13.6-.5*u, down=smoothstep(this.since,tips+.3,this.flat)
    this.along(this.door-hatch.middle-far,-3.4,eye);eye.y=this.floor(eye)+1.15
    this.along(this.door-hatch.middle,0,aim);aim.y=this.floor(aim)+lerp(2.75,1.5,down)
    return lerp(47,38,down)
  }
  private readonly in_=new T.Matrix4()
  /** A place in the barn, seen from its own middle: it is flown through from +z to -z. */
  private room(x:number,y:number,z:number,out:T.Vector3){return out.set(x,y,z).applyMatrix4(this.in_.copy(this.world.barn.root.matrixWorld))}
  get shots():readonly Shot[] {
    const {inAt,outAt,door}=this
    return [
      {from:0,lens:(_t,eye,aim)=>{this.from(-3.0,1.6,-9,eye);this.look(aim,.4);return 41}},
      {from:this.leave,slot:'leave'},
      // Over its shoulder: the barn stands there and gets bigger.
      {from:inAt-1.35,shake:.5,lens:(_t,eye,aim)=>{this.beside(-9.5,1.4,2.7,eye);this.along(door,0,aim).setY(this.base+2.2);return 52}},
      {from:inAt-.42,shake:.8,lens:(_t,eye,aim)=>{this.room(-3.5,1.35,-5.2,eye);this.room(.2,1.9,5,aim);return 62}},
      {from:outAt-.16,shake:1,lens:(_t,eye,aim)=>{this.still(door+shed.long+17,-6.2,.9,eye);this.look(aim,.8);aim.lerp(this.room(0,2.6,-shed.long/2,a),.45);return 46}},
      {from:outAt+.95,shake:.4,lens:(_t,eye,aim)=>{this.beside(8.2,-3.6,.4,eye);this.look(aim,.5);return 46}},
      {from:this.stopAt+.5,lens:(t,eye,aim)=>{this.beside(5.4-.2*(t-this.stopAt),4.0,1.4,eye);this.look(aim,.6);return 44}},
      {from:this.stopAt+2.1,slot:'glide'},
    ]
  }
  override end() {
    const {barn}=this.world
    this.loose.removeFromParent()
    barn.root.add(barn.plug)
    barn.plug.position.set(0,0,0);barn.plug.quaternion.identity()
    barn.reset()
    barn.root.visible=false
  }
}

/** Up the mountain, a moment of peace, and then all the way down again, backwards. */
class Snow extends CrashFilm {
  readonly flight=5.2
  get best():readonly [number,number]{return [this.go+2.55,this.hit+.45]}
  private readonly path:{x:number,z:number}[]=[]
  private long=150
  private readonly lip=2.1
  private readonly touch=.95
  private readonly still_=2.3
  private readonly go=3.15
  private lipAt=10
  private hit=11.5
  private down=new Run(0,1,1,()=>0)
  private readonly stack=new T.Vector3()
  private readonly launch=new T.Vector3()
  private speed=36
  private slope?:Slope
  constructor(world:FilmWorld){super('snow',world)}
  protected stage(p:Place) {
    const {world}=this, {snow,sound,air,wreck,ground}=world, {frame}=wreck
    const slope=this.slope=nearest(slopes,s=>[s.to[0],s.to[1]],p.x,p.z,this.slope), [x0,z0]=slope.from, [x1,z1]=slope.to, whole=Math.hypot(x1-x0,z1-z0), dx=(x1-x0)/whole, dz=(z1-z0)/whole
    this.lay({x:x0,z:z0,yaw:Math.atan2(dx,-dz)})
    this.path.length=0
    const {long}=this, start=whole-long-46
    for(let i=0;i<=180;i++) {
      const s=start+i/180*long, bend=5*Math.sin(i/180*tau_*1.25)*Math.sin(i/180*Math.PI)
      this.path.push({x:x0+dx*s-dz*bend,z:z0+dz*s+dx*bend})
    }
    snow.lay(this.path,ground,this.lip)
    snow.root.visible=true
    this.down=new Run(14,0,12,(_t,_s,v)=>v<37?3.2+7*smoothstep(v,1,9):0)
    this.lipAt=this.go+this.down.when(long)
    this.speed=this.down.speed(this.lipAt-this.go)
    this.place(long-.4,this.launch)
    const gap=1.15
    this.stack.set(this.launch.x+dx*this.speed*gap,0,this.launch.z+dz*this.speed*gap)
    this.stack.y=this.floor(this.stack)
    this.hit=this.lipAt+gap
    snow.stack.position.copy(this.stack).setY(this.stack.y-.1)
    snow.stack.scale.setScalar(1)
    this.rest.copy(this.stack)
    this.leave=this.hit+.05
    this.landAt(this.stack.x+dx*17+dz*3,this.stack.z+dz*17-dx*3)
    this.over=this.hit+1.4
    this.photo=this.lipAt+.58
    const {touch,still_,go}=this
    this.at(touch,()=>{
      sound.boom('landing',.8,frame.position);sound.cue('crunch',{gain:1.1})
      for(let n=0;n<26;n++)air.snow(frame.position.x,frame.position.y-wreck.half.y,frame.position.z,this.d.x*-9,this.d.z*-9,1.5)
    })
    this.at(still_,()=>sound.cue('hush',{gain:.7}))
    this.at(still_+.25,()=>sound.cue('creak',{gain:1}))
    this.at(go,()=>{sound.cue('creak',{gain:1,pitch:1.4});sound.cue('snowfall',{gain:.5})})
    this.at(go+.7,()=>sound.cue('slide',{gain:.9}))
    this.at(go+2.2,()=>sound.cue('gust',{gain:1}))
    this.at(go+3.6,()=>sound.cue('slide',{gain:1.1,pitch:1.2}))
    this.at(this.lipAt,()=>{sound.cue('launch',{gain:.7,car:'motorbike'});for(let n=0;n<22;n++)air.snow(this.launch.x,this.launch.y,this.launch.z,this.d.x*20,this.d.z*20,1.6)})
    this.at(this.hit,()=>{
      sound.boom('crash',1,this.stack);sound.cue('crunch',{gain:1.5});sound.cue('thump',{gain:1.2})
      for(let n=0;n<5;n++)air.clods(this.stack.x,this.stack.y+2.4,this.stack.z,this.d.x*7,9,this.d.z*7,46,straw,Fleck.Straw,8,.15,4.5)
      for(let n=0;n<14;n++){const an=n*.45;air.cloud(this.stack.x,this.stack.y+1.5,this.stack.z,Math.cos(an)*7,3.4,Math.sin(an)*7,2.5,.62,2.1,straw)}
      wreck.lose('spin',new T.Vector3(),a.copy(this.d).multiplyScalar(9).setY(14),new T.Vector3(7,3,0),{})
    })
    this.afterwards(2.95,()=>sound.cue('creak',{gain:.8,pitch:.8}))
    this.afterwards(3.55,()=>{sound.cue('pop',{gain:1});sound.cue('thump',{gain:1});air.clods(this.stack.x,this.stack.y+3.4,this.stack.z,0,5,0,40,straw,Fleck.Straw,4,.13,3)})
    this.afterwards(3.8,()=>{sound.cue('horn',{gain:.35,pitch:1.5})})
  }
  /** On the snow, s metres from the top of it. */
  private place(s:number,out:T.Vector3) {
    const {path,long,lip}=this, {snow,ground}=this.world, f=clamp(s/long,0,1)*(path.length-1), i=Math.min(path.length-2,Math.floor(f)), k=f-i, p=path[i], n=path[i+1]
    out.set(lerp(p.x,n.x,k),0,lerp(p.z,n.z,k))
    out.y=ground(out.x,out.z)+snow.over(clamp(s/long,0,1),lip,long)
    return out
  }
  override rate(t:number) {
    const slow=(at:number,to:number,deep:number)=>1-(1-deep)*smoothstep(t,at-.12,at)*(1-smoothstep(t,at+to*.6,at+to))
    return Math.min(slow(this.touch,.3,.4),slow(this.lipAt+.10,.9,.36),slow(this.hit+.05,.55,.34))
  }
  protected move(t:number,dt:number) {
    const {world,touch,still_,go,long,lipAt,hit}=this, {wreck,snow}=world, {half,frame}=wreck
    let s:number, up=0, more=0, bank=0
    if(t<still_) {
      // It arrives uphill, and the hill takes all of its speed.
      const left=still_-t, brake=still_-touch, v=2*(44-14)/brake
      s=t>touch?14+30*(left/brake)**2:44+v*(touch-t)
      up=t<touch?6.5*(touch-t)+2*(touch-t)**2:0
      more=t<touch?-.16*smoothstep(touch-t,0,.4):.10*Math.sin((t-touch)*9)*Math.exp(-3*(t-touch))
      bank=t<touch?.2*Math.sin(t*4):0
    } else if(t<go){s=14;more=.05*Math.sin((t-still_)*5.5)*smoothstep(t,still_,go)}
    else s=this.down.at(Math.min(t,lipAt)-go)
    // Two places on the snow give the lie of it: they are as far apart as the machine is long.
    const h=half.z*.75
    this.place(s,c);this.place(Math.min(long,s+h),a);this.place(Math.max(0,s-h),b)
    const fall=Math.atan2(b.y-a.y,Math.hypot(a.x-b.x,a.z-b.z)||1), yaw=Math.atan2(a.x-b.x,-(a.z-b.z))+Math.PI
    // The bend throws it from side to side.
    const swing=t>go?.30*Math.sin((t-go)*2.3)*smoothstep(t,go+.6,go+2)*(t<lipAt?1:.6):0
    if(t<lipAt) {
      const y=Math.max(c.y,(a.y+b.y)/2)+half.y*.96+up
      this.put(c.x,y,c.z,yaw+swing,fall+more,bank+swing*.45)
      this.gone.copy(frame.position)
    } else if(t<hit) {
      // Off the lip: tail first, over the farmyard.
      const w=t-lipAt, g=hit-lipAt, u=w/g, rise=(this.stack.y+2.2-this.gone.y+.5*13*g*g)/g
      this.put(this.gone.x+(this.stack.x-this.gone.x)*u,this.gone.y+rise*w-.5*13*w*w,this.gone.z+(this.stack.z-this.gone.z)*u,yaw+swing*(1-u),lerp(fall,-.34,u),.5*Math.sin(u*Math.PI))
    } else {
      // Deep in the hay, with its nose out, as if it lived there.
      const w=t-hit, settle=Math.exp(-3.2*w)*Math.cos(w*13), h=this.since-3.55, hop=h>0&&h<.55?Math.sin(h/.55*Math.PI):0
      this.put(this.stack.x-this.d.x*1.0,this.stack.y+2.0+.35*settle+1.1*hop,this.stack.z-this.d.z*1.0,yaw,.42+.12*settle+.30*hop,.05)
      snow.stack.scale.set(1+.14*settle,1-.22*settle,1+.14*settle)
    }
    wreck.spin(dt,t<touch?9:t<go?1.6*(1-smoothstep(t,touch,still_)):lerp(0,4,smoothstep(t,go+1,go+4)))
  }
  private readonly gone=new T.Vector3()
  protected override effects(t:number,dt:number) {
    const {air,wreck}=this.world, f=wreck.frame.position, v=this.drift, fast=v.length()
    if(t<this.hit)this.fume(dt,.8,t<this.still_?.25:0)
    if(dt<=0||t<this.touch||t>this.lipAt||fast<2)return
    for(const s of [-1,1]) {
      this.from(s*wreck.half.x,-wreck.half.y,wreck.half.z*.6*(t>this.go?1:-1),a)
      air.snow(a.x,a.y+.1,a.z,v.x+s*this.r.x*fast*.35,v.z+s*this.r.z*fast*.35,Math.min(1.3,fast*.04))
    }
  }
  get shots():readonly Shot[] {
    const {touch,still_,go,lipAt,hit}=this
    return [
      {from:0,shake:.7,lens:(_t,eye,aim)=>{this.place(24,eye);eye.addScaledVector(this.r,-6.5);eye.y=this.world.ground(eye.x,eye.z)+2.2;this.look(aim,.2);return 48}},
      // Nothing moves. They look at each other, and at the lens.
      {from:still_-.25,lens:(t,eye,aim)=>{this.from(1.15,this.headsUp+.42+.03*Math.sin(t),this.headsAt-2.35,eye);this.from(0,this.headsUp-.12,this.headsAt+.1,aim);return 44}},
      // Bolted to the nose: their faces, and behind them the whole valley coming up.
      {from:go+.55,shake:.25,lens:(_t,eye,aim)=>{this.from(-1.05,this.headsUp+.62,this.headsAt-2.3,eye);this.from(.1,this.headsUp-.05,this.headsAt+.7,aim);return 60}},
      {from:go+2.5,shake:.3,lens:(_t,eye,aim)=>{this.beside(3.5,-14,5.5,eye);this.look(aim,0).addScaledVector(this.d,2.5);return 50}},
      {from:go+4.1,shake:.6,lens:(_t,eye,aim)=>{this.beside(-11.5,1.6,2.4,eye);this.look(aim,.2).addScaledVector(this.d,5);return 60}},
      {from:lipAt-.75,shake:.6,lens:(_t,eye,aim)=>{eye.copy(this.launch).addScaledVector(this.d,15).addScaledVector(this.r,-8.5);eye.y=this.floor(eye)+1.3;this.look(aim,.4);return 56}},
      {from:hit-.38,shake:1,lens:(_t,eye,aim)=>{eye.copy(this.stack).addScaledVector(this.d,-1.5).addScaledVector(this.r,15.5);eye.y=this.floor(eye)+1.7;aim.copy(this.stack).addScaledVector(this.d,-1.5).setY(this.stack.y+3.4);return 54}},
      {from:hit+.55,slot:'leave'},
    ]
  }
  override mood(t:number){return t>this.still_-.3&&t<this.go+1.1?0:1}
  /** The haystack has a hiccup. */
  gag(_u:number,eye:T.Vector3,aim:T.Vector3) {
    eye.copy(this.stack).addScaledVector(this.d,-5).addScaledVector(this.r,-14);eye.y=this.floor(eye)+1.6
    aim.copy(this.stack).addScaledVector(this.d,-2).setY(this.stack.y+3)
    return 48
  }
  private get headsUp(){return this.world.wreck.heads[0]?.y??1}
  private get headsAt(){return this.world.wreck.heads.reduce((s,h)=>s+h.z,0)/Math.max(1,this.world.wreck.heads.length)}
  override end(){this.world.snow.root.visible=false;this.world.snow.stack.scale.setScalar(1)}
}
const tau_=Math.PI*2

/** High up everything says goodbye, one after the other, until there are two seats. */
class Bits extends CrashFilm {
  readonly flight=6
  get best():readonly [number,number]{return [1.55,7.5]}
  readonly seats=[ejectorSeat(),ejectorSeat()]
  private readonly speed=27
  private readonly high=58
  private readonly bye:(readonly [PartName,number])[]=[['glass',1.0],['wheel',1.85],['wingL',2.75],['wingR',3.45],['tail',4.25],['spin',5.05],['body',5.95]]
  private readonly heap=new T.Vector3()
  private readonly fallen:{name:PartName,at:number,p:T.Vector3,q:T.Quaternion,done:boolean}[]=[]
  private gone=false
  private readonly chutes=politeChutes(7)
  override readonly joke={from:2.6,to:4.95}
  constructor(world:FilmWorld) {
    super('bits',world)
    world.root.add(this.chutes)
    for(const s of this.seats){s.visible=false;world.root.add(s)}
  }
  protected stage(p:Place) {
    const {world,speed}=this, {air,sound,wreck}=world, {frame}=wreck
    this.lay(nearest(strips,s=>[s.x,s.z],p.x,p.z,this.site))
    this.gone=false
    this.chutes.visible=false
    this.fallen.length=0
    this.leave=7.75
    this.over=this.leave+3.4
    this.photo=6.95
    this.along(150,0,c)
    this.along(160,3,b)
    this.heap.copy(this.along(142,-3,a)).setY(this.floor(a))
    this.rest.copy(this.heap)
    this.landAt(b.x,b.z)
    const colours:readonly (readonly [number,number,number])[]=[[1.3,.35,.25],[1.3,1.0,.2],[.3,.9,1.4],[1.3,.45,.95],[.45,1.25,.4],[1.35,.65,.15],[1.2,1.2,1.3]]
    for(const [n,[name,when]] of this.bye.entries()) {
      const part=wreck.part(name)
      if(!part)continue
      this.at(when-.30,()=>sound.cue(n%2?'ratchet':'creak',{gain:.8,pitch:1+.12*n}))
      this.at(when,()=>{
        const s=name==='wingL'?-1:name==='wingR'?1:0
        a.copy(part.home).applyQuaternion(frame.quaternion).add(frame.position)
        // Fireworks, not a fire: every part leaves in a colour of its own.
        const [r,g,bl]=colours[n%colours.length]
        for(let k=0;k<16;k++){const an=k*.39+n;air.cloud(a.x,a.y,a.z,Math.cos(an)*8+this.d.x*speed*.8,Math.sin(an)*8,Math.sin(an*2)*4+this.d.z*speed*.8,1.0,.8,.8,[r,g,bl])}
        air.clods(a.x,a.y,a.z,this.d.x*speed,3,this.d.z*speed,44,[r,g,bl],Fleck.Petal,8,.12,3.6)
        air.sparks(a.x,a.y,a.z,34,11)
        air.light(a.x,a.y,a.z,30,new T.Color(r,g,bl),14)
        sound.boom('boom',.34+.07*n,a);sound.cue('pop',{gain:1,pitch:.8+.1*n})
        const kick=name==='spin'?b.copy(this.d).multiplyScalar(15).setY(3.5):name==='tail'?b.copy(this.d).multiplyScalar(-8).setY(4):name==='body'?b.copy(this.d).multiplyScalar(-2).setY(-1.5):b.copy(this.r).multiplyScalar(s*8+(name==='wheel'?3:0)).addScaledVector(this.d,-5).setY(name==='glass'?8:2.5)
        wreck.lose(name,this.drift,kick,name==='spin'?c.copy(this.d).multiplyScalar(13):name==='body'?c.copy(this.r).multiplyScalar(.5):c.set(1.4*(n%2?1:-1),2.2*(s||1),1.3),{air:.22,calm:.12})
      })
    }
    this.at(6.75,()=>sound.cue('hush',{gain:.5}))
    this.at(7.0,()=>sound.cue('plip',{gain:.6}))
    // On the ground it all comes together again, more or less.
    const order=(['body','wingL','wingR','tail','glass','spin','wheel'] as const).filter(n=>wreck.part(n)), {half}=wreck, turnTo=(x:number,y:number,z:number)=>new T.Quaternion().setFromEuler(turn.set(x,-this.site.yaw+y,z)).clone()
    let y=0
    for(const [n,name] of order.entries()) {
      const part=wreck.part(name)!, spot=this.heap.clone()
      if(name==='body'){y=half.y;spot.y+=y;this.fallen.push({name,at:1.55,p:spot,q:turnTo(.04,.5,.06),done:false});y=half.y*1.9;continue}
      if(name==='wingL'||name==='wingR'){const s=name==='wingL'?-1:1;spot.addScaledVector(this.r,s*(half.x+1.0));spot.y+=part.half.x*.72;this.fallen.push({name,at:2.0+.28*n,p:spot,q:turnTo(0,.5,s*-1.05),done:false});continue}
      if(name==='wheel'){spot.addScaledVector(this.d,4.4).addScaledVector(this.r,2.8);spot.y+=part.half.y;this.fallen.push({name,at:4.35,p:spot,q:turnTo(0,.9,0),done:false});continue}
      y+=part.half.y;spot.y+=y-.1;y+=part.half.y*.86
      this.fallen.push({name,at:name==='spin'?3.75:2.0+.34*n,p:spot,q:turnTo(0,n*1.9,.08),done:false})
    }
  }
  override rate(t:number) {
    let k=1
    for(const [,when] of this.bye)k=Math.min(k,1-.52*smoothstep(t,when-.05,when)*(1-smoothstep(t,when+.16,when+.34)))
    return k
  }
  protected move(t:number,dt:number) {
    const {world,speed,high,bye}=this, {wreck,air,sound}=world, {frame}=wreck
    const lost=wreck.lost('body'), s=-62+speed*Math.min(t,this.leave)
    this.along(s,0,a)
    this.along(60,0,b)
    // It shudders before each of them goes.
    let shake=0
    for(const [,when] of bye)shake+=smoothstep(t,when-.32,when-.02)*(1-smoothstep(t,when,when+.05))
    const y=this.floor(b)+high+.6*Math.sin(t*1.7)
    this.put(a.x,y,a.z,this.site.yaw,.03+.05*Math.sin(t*1.3)+.012*shake*Math.sin(t*61),.08*Math.sin(t*1.1)+.02*shake*Math.sin(t*53))
    wreck.spin(dt,6)
    // The parts that are loose go on being loose until nobody sees them any more.
    this.chutes.visible=t>1&&this.since<5.2
    for(let n=0;n<7;n++)this.chutes.setMatrixAt(n,nothing)
    const now=this.since>=0?this.since:t-this.due
    if(now<-1.7) {
      // Each of them has a parachute of its own and hangs there for a while.
      for(const [n,[name,when]] of bye.entries()) {
        const p=wreck.part(name), body=p?.body, open=smoothstep(t,when+.55,when+.95)
        if(!p||!body||open<=0)continue
        if(dt>0) {
          const slow=Math.exp(-1.1*dt*open)
          body.v.x*=slow;body.v.z*=slow;body.w.multiplyScalar(Math.exp(-2.4*dt*open))
          if(body.v.y<-3.4)body.v.y+=(-3.4-body.v.y)*(1-Math.exp(-5*dt*open))
        }
        this.hangs(n,body.p,p.half.y,open*(1+.25*Math.exp(-4*(t-when-.55))*Math.sin((t-when-.55)*16)),t)
      }
    } else {
      if(!this.gone){this.gone=true;for(const [name] of bye){const p=wreck.part(name);if(p){p.group.visible=false;p.settled=1}}}
      for(const [n,f] of this.fallen.entries()) {
        const p=wreck.part(f.name)!, u=now-f.at
        if(u<.6)this.hangs(n,a.copy(f.p).setY(f.p.y+(u<0?-u*6.5:0)),p.half.y,1-smoothstep(u,0,.55),t)
        p.group.visible=true
        p.settled=1
        const k=Math.min(0,u), w=Math.max(0,u), ring=Math.exp(-6*w)*Math.cos(w*22)
        p.group.position.copy(f.p)
        p.group.position.y+=-k*6.5+(u>0?.16*Math.abs(ring):0)
        p.group.quaternion.copy(f.q)
        if(u<0)p.group.quaternion.multiply(q1.setFromAxisAngle(Z,.22*Math.sin(t*2.2+n)*Math.min(1,-u)))
        else if(f.name==='spin')p.group.quaternion.multiply(q1.setFromAxisAngle(wreck.kind==='heli'?Y:Z,7*(1-Math.exp(-.9*w))*2))
        // Its own weight has nothing more to say.
        p.body?.p.copy(p.group.position);p.body?.q.copy(p.group.quaternion)
        if(u>=0&&!f.done) {
          f.done=true
          const big=f.name==='body'
          sound.boom(big?'crash':'landing',big?.9:.45,f.p);sound.cue(f.name==='wheel'?'thump':'clatter',{gain:big?1:.8,pitch:1+.1*(this.fallen.indexOf(f)%4)})
          if(f.name==='spin')sound.cue('bell',{gain:.9,pitch:1.5})
          if(f.name==='wheel')sound.cue('winddown',{gain:.7,pitch:1.4})
          for(let n=0;n<(big?10:3);n++){const an=n*.63;air.dust(this.heap.x+Math.cos(an)*2,this.heap.z+Math.sin(an)*2,1.5,Math.cos(an)*4,Math.sin(an)*4,big?.4:.2,1.3)}
        }
      }
    }
    this.chutes.instanceMatrix.needsUpdate=true
    for(const [i,seat] of this.seats.entries()) {
      const mine=t<this.leave&&lost
      seat.visible=mine
      if(!mine)continue
      const head=wreck.heads[i]??wreck.heads[0]
      const gone=t-(bye.at(-1)![1])
      // From one behind the other they slide until they sit side by side.
      const side=smoothstep(gone,.05,.6), mid=(wreck.heads[0].z+(wreck.heads[1]??wreck.heads[0]).z)/2
      this.from(lerp(head.x,(i?1:-1)*.62,side),head.y-.62+.06*Math.sin(t*6+i),lerp(head.z,mid,side),seat.position)
      seat.quaternion.copy(frame.quaternion)
    }
  }
  private hangs(n:number,at:T.Vector3,half:number,open:number,t:number) {
    const size=Math.max(.001,open)*(1.25+.5*Math.min(1.6,half))
    this.chutes.setMatrixAt(n,m.compose(b.copy(at).setY(at.y+half*.8),q1.setFromEuler(turn.set(.16*Math.sin(t*2+n),n*1.3,.16*Math.sin(t*1.7+n*2))),c.setScalar(size)))
  }
  override seat(i:number,t:number,at:T.Vector3,turn:T.Quaternion) {
    if(t>=this.leave||!this.world.wreck.lost('body'))return false
    const seat=this.seats[i]
    at.set(0,.06,-.02).applyQuaternion(seat.quaternion).add(seat.position)
    turn.setFromAxisAngle(Y,Math.PI).premultiply(seat.quaternion)
    return true
  }
  override mood(t:number){return t>6.6&&t<7.5?0:1}
  gag(_u:number,eye:T.Vector3,aim:T.Vector3) {
    eye.copy(this.heap).addScaledVector(this.d,10.5*this.big).addScaledVector(this.r,-6*this.big);eye.y=this.floor(eye)+1.3
    aim.copy(this.heap).setY(this.heap.y+2.6)
    return 48
  }
  protected override effects(t:number,dt:number){if(!this.world.wreck.lost('spin')&&t<5)this.fume(dt,.7,.2)}
  get shots():readonly Shot[] {
    const near=(ahead:number,right:number,up:number,fov:number,lift=.3):Lens=>(_t,eye,aim)=>{this.from(right,up,-ahead,eye);this.look(aim,lift);return fov}
    return [
      {from:0,lens:near(9.5,-4.5,1.5,42)},
      {from:1.55,shake:.2,lens:near(1.5,10.5,-1.4,46,-.2)},
      {from:2.45,shake:.2,lens:near(8,-9,3.4,50)},
      {from:3.95,shake:.2,lens:near(-10,5.5,2.2,48)},
      {from:4.8,shake:.2,lens:near(11,3.5,-.6,46)},
      {from:5.7,shake:.2,lens:near(5.5,-6,1.2,44)},
      // Two seats, sixty metres up, and it takes them a moment.
      {from:6.45,lens:(t,eye,aim)=>{const h=this.world.wreck.heads[0];this.from(.5,h.y-.15,h.z-3.6+.35*(t-6.45),eye);this.from(0,h.y-.45,h.z+.5,aim);return 46}},
      {from:this.leave,slot:'leave'},
      {from:this.leave+2.6,slot:'glide'},
    ]
  }
  override end(){for(const s of this.seats)s.visible=false;this.chutes.visible=false}
}
const nothing=new T.Matrix4().makeScale(0,0,0)
/** Little parachutes with eight panels each, one colour for every part of the machine. */
function politeChutes(many:number) {
  const p=new Parts(), cap=new T.SphereGeometry(1,24,7,0,tau_,0,Math.PI*.42).toNonIndexed(), at=cap.attributes.position
  // Scalloped along the rim, and every other panel a shade darker.
  for(let i=0;i<at.count;i++){const x=at.getX(i), y=at.getY(i), z=at.getZ(i), an=Math.atan2(z,x), low=1-smoothstep(y,.25,.6);at.setXYZ(i,x*(1-.07*low*Math.abs(Math.cos(an*4))),y*.85+1.45,z*(1-.07*low*Math.abs(Math.cos(an*4))))}
  cap.computeBoundingSphere()
  p.add(0xffffff,fastNormals(cap))
  for(let i=0;i<8;i++){const an=(i+.5)/8*tau_;p.bar(0xfff6e0,.011,[0,0,0],[Math.cos(an)*.95,1.67,Math.sin(an)*.95],4)}
  const holder=new T.Group(), one_=p.finish(holder,'Crash | polite parachute',new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.75,emissive:0xffffff,emissiveIntensity:.05}))
  const colour=one_.geometry.attributes.color as T.BufferAttribute, where=one_.geometry.attributes.position
  for(let i=0;i<cap.attributes.position.count;i+=3) {
    const an=Math.atan2(where.getZ(i)+where.getZ(i+1)+where.getZ(i+2),where.getX(i)+where.getX(i+1)+where.getX(i+2))
    if(Math.floor((an+Math.PI)/tau_*8)%2)for(let k=0;k<3;k++)colour.setXYZ(i+k,.55,.55,.55)
  }
  const mesh=new T.InstancedMesh(one_.geometry,one_.material,many)
  mesh.name='Crash | polite parachutes';mesh.frustumCulled=false;mesh.castShadow=true;mesh.visible=false
  for(let n=0;n<many;n++){mesh.setMatrixAt(n,nothing);mesh.setColorAt(n,new T.Color([0xff5a4d,0xffc22e,0x3fa0ff,0xff7fb8,0x58c457,0xff8f2a,0xa678ff][n]))}
  return mesh
}

export const makeFilms=(world:FilmWorld):Record<CrashId,CrashFilm>=>({hay:new Hay(world),sea:new Sea(world),barn:new Barn(world),snow:new Snow(world),bits:new Bits(world)})
