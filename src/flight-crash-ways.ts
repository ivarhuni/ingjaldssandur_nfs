import * as T from 'three'
import { fastNormals } from './fast-normals'
import type { Height } from './flight-crash-body'
import { gingham, patchwork, Ropes, Sheet } from './flight-crash-cloth'
import type { CrashAir } from './flight-crash-air'
import { straw, white } from './flight-crash-air'
import { poses, type CrashCast, type Flyer } from './flight-crash-heroes'
import type { WayId } from './flight-crash-plan'
import { haystack } from './flight-crash-set'
import { builds, type HeroId } from './story-acting'
import { dark, ivory, Parts, pivot, red, steel, tau, yellow, type Point } from './story-machinery-parts'

// The five ways out. Every one of them takes the two from any place in the air,
// at any speed, to a place on the ground where they stand side by side and
// face the lens, whichever crash goes on beneath them.

const {clamp,lerp,smoothstep}=T.MathUtils
const X=new T.Vector3(1,0,0), Y=new T.Vector3(0,1,0), Z=new T.Vector3(0,0,1)
const plain=(roughness=.62,metalness=.05)=>new T.MeshStandardMaterial({vertexColors:true,roughness,metalness})

export interface Leap {
  readonly from:T.Vector3
  readonly velocity:T.Vector3
  /** Where they stand at the end and the way they look then: 0 is south, +z. */
  readonly to:{readonly x:number,readonly z:number,readonly yaw:number}
  /** From the seat to the ground. */
  readonly seconds:number
}
export type Slot='leave'|'glide'|'land'
export interface WaySound {
  cue(name:import('./scene-cues').SceneCueName,at?:import('./scene-sound').CueAt):void
  boom(kind:import('./impact-kit').ImpactKind,power:number,at?:T.Vector3):void
  cry(who:import('./ear').Call['who'],at:T.Vector3,db?:number):void
}
export interface WayWorld { readonly ground:Height, readonly cast:CrashCast, readonly air:CrashAir, readonly sound:WaySound, readonly root:T.Group }

const rise=1.05, a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), d=new T.Vector3(), q1=new T.Quaternion(), q2=new T.Quaternion()
/** The way through the air: thrown up, then carried down. */
export class Arc {
  private readonly turnAt=new T.Vector3()
  private readonly turnSpeed=new T.Vector3()
  private readonly end=new T.Vector3()
  private readonly arrive=new T.Vector3()
  constructor(readonly leap:Leap,private readonly ground:Height,private readonly low:number,private readonly throwUp=8.5) {
    this.thrown(rise,this.turnAt)
    this.turnSpeed.copy(this.thrown(rise+.02,a)).sub(this.thrown(rise-.02,b)).multiplyScalar(25)
    const {to}=leap
    this.end.set(to.x,Math.max(0,ground(to.x,to.z))+low,to.z)
    d.subVectors(this.end,this.turnAt).setY(0).normalize()
    this.arrive.set(d.x*3.4,-3.2,d.z*3.4)
  }
  private thrown(t:number,out:T.Vector3) {
    const {from,velocity:v}=this.leap, slow=1-.22*t
    return out.set(from.x+v.x*t*slow,from.y+(v.y*.25+this.throwUp)*t-5.2*t*t,from.z+v.z*t*slow)
  }
  at(t:number,out:T.Vector3) {
    if(t<=rise)this.thrown(Math.max(0,t),out)
    else {
      const long=this.leap.seconds-rise, u=clamp((t-rise)/long,0,1), u2=u*u, u3=u2*u, s=Math.min(long,2.2*this.turnAt.distanceTo(this.end)/Math.max(6,this.turnSpeed.length()))
      out.copy(this.turnAt).multiplyScalar(2*u3-3*u2+1).addScaledVector(this.turnSpeed,s*(u3-2*u2+u)).addScaledVector(this.end,-2*u3+3*u2).addScaledVector(this.arrive,long*(u3-u2))
      // Over whatever hill lies in between.
      const clear=Math.max(0,this.ground(out.x,out.z))+this.low+Math.min(9,3.2*(this.leap.seconds-t))*smoothstep(this.leap.seconds-t,0,.7)
      if(out.y<clear)out.y=clear
    }
    return out
  }
  /** The way they go, along the ground. */
  ahead(t:number,out:T.Vector3) {
    this.at(Math.min(this.leap.seconds,t+.15),out).sub(this.at(Math.max(0,Math.min(this.leap.seconds,t+.15)-.3),c)).setY(0)
    if(out.lengthSq()<1e-4)out.set(Math.sin(this.leap.to.yaw),0,Math.cos(this.leap.to.yaw))
    return out.normalize()
  }
}

const armLong=(who:HeroId)=>(builds[who].upper+builds[who].lower)*.01
/** Where a fist is, measured from the middle of the hips, for the arm of a pose. */
const fist=(who:HeroId,i:number,out:number,up:number,ahead:number,to:T.Vector3)=>{
  const s=i?1:-1, [x,y]=builds[who].shoulder, l=armLong(who)
  return to.set(s*(x*.01+out*l),y*.01+up*l,ahead*l)
}
const who=(i:number):HeroId=>i?'joi':'aron'
const hipsOver=[.51,.81] as const, apart=.80

export function ejectorSeat() {
  const root=new T.Group(), p=new Parts()
  root.name='Crash | seat'
  p.box(red,[.56,.13,.52],[0,-.10,.02],.05);p.box(red,[.56,.86,.13],[0,.32,.30],.05,-.12)
  p.box(ivory,[.40,.07,.40],[0,-.02,.0],.03);p.box(ivory,[.40,.60,.06],[0,.30,.225],.03,-.12)
  p.box(red,[.34,.22,.12],[0,.87,.38],.05,-.12);p.box(ivory,[.26,.14,.05],[0,.87,.315],.02,-.12)
  for(const s of [-1,1]) {
    p.box(dark,[.07,.06,.46],[s*.31,.10,.05],.02)
    p.bar(steel,.035,[s*.21,-.18,.34],[s*.21,.95,.46],8)
    p.bar(dark,.05,[s*.15,-.17,.12],[s*.15,-.36,.12],10,.085)
  }
  p.bar(yellow,.018,[-.10,-.03,-.27],[-.06,.09,-.30],6);p.bar(yellow,.018,[.10,-.03,-.27],[.06,.09,-.30],6);p.bar(yellow,.018,[-.06,.09,-.30],[.06,.09,-.30],6)
  p.finish(root,'Crash | seat',plain(.45,.1)).castShadow=true
  return root
}

export abstract class WayOut {
  readonly root=new T.Group()
  arc!:Arc
  /** Seconds after leaving when both stand on the grass. */
  down=0
  /** Metres to the right of the way down, for whoever steers. */
  drift=0
  /** In a basket or on a blanket one jumps and turns over; under a cloth one spins. */
  readonly flips:boolean=false
  protected readonly spots=[new T.Vector3(),new T.Vector3()]
  protected readonly side=new T.Vector3()
  protected readonly hips=[new T.Vector3(),new T.Vector3()]
  protected readonly turns=[new T.Quaternion(),new T.Quaternion()]
  protected readonly ahead=new T.Vector3()
  protected readonly right=new T.Vector3()
  protected readonly middle=new T.Vector3()
  private readonly cues:(readonly [at:number,go:()=>void])[]=[]
  protected yaw=0
  constructor(readonly id:WayId,protected readonly world:WayWorld) {
    this.root.name='Crash | way out '+id
    this.root.visible=false
    world.root.add(this.root)
  }
  protected get cast(){return this.world.cast}
  /** Extra seconds between the ground and standing still. */
  protected get after(){return 0}
  protected get low(){return .7}
  protected get kick(){return 8.5}
  begin(leap:Leap) {
    const {ground}=this.world, {to}=leap
    this.arc=new Arc(leap,ground,this.low,this.kick)
    this.down=leap.seconds+this.after
    this.root.visible=true
    this.cues.length=0
    // Jói stands on Aron's left hand, both face the lens.
    for(const i of [0,1]) {
      const s=(i?1:-1)*apart/2, x=to.x+Math.cos(to.yaw)*s, z=to.z-Math.sin(to.yaw)*s
      this.spots[i].set(x,Math.max(0,ground(x,z)),z)
    }
    this.start(leap)
  }
  protected start(_leap:Leap) {}
  protected at(t:number,go:()=>void){this.cues.push([t,go])}
  /** t: seconds since they left. Before that nothing moves. */
  update(t:number,dt:number) {
    const {arc}=this
    this.ring(t,dt)
    arc.at(t,this.middle)
    arc.ahead(t,this.ahead)
    this.right.set(-this.ahead.z,0,this.ahead.x)
    if(this.drift) {
      this.middle.addScaledVector(this.right,this.drift)
      this.middle.y=Math.max(this.middle.y,Math.max(0,this.world.ground(this.middle.x,this.middle.z))+this.low)
    }
    this.yaw=Math.atan2(this.ahead.x,this.ahead.z)
    this.pose(t,dt)
  }
  /** Whatever is to be heard at this moment, in the air and on the ground. */
  ring(t:number,dt:number){for(const [at,go] of this.cues)if(at<=t&&at>t-dt)go()}
  /** How much room there is to steer: none in the seat, none over the last few metres. */
  room(t:number){const {seconds}=this.arc.leap;return smoothstep(t,1,2)*(1-smoothstep(t,seconds-2.3,seconds-.5))}
  /** Air enough below for a turn. */
  free(t:number){return t>1.25&&t<this.arc.leap.seconds-.85}
  /** Which way is right for them, seen from above. */
  get across(){return this.right}
  mouth(i:number,out:T.Vector3){return out.copy(this.hips[i]).setY(this.hips[i].y+(i?.52:.36))}
  /** Something large and flat comes down on what is left of it. */
  flatten(){this.root.visible=false}
  protected abstract pose(t:number,dt:number):void
  /** Both on their feet: the props have their own last joke. */
  linger(_t:number,_dt:number) {}
  end(){this.root.visible=false}
  protected facing(turn=this.yaw,out=q1){return out.setFromAxisAngle(Y,turn)}
  /** Feet into the grass at their own spot, from wherever they hung before. */
  protected settle(i:number,t:number,from:number,hold=.45) {
    const k=smoothstep(t,from-hold,from), h=this.hips[i]
    h.lerp(a.copy(this.spots[i]).setY(this.spots[i].y+hipsOver[i]),k)
    this.turns[i].slerp(q2.setFromAxisAngle(Y,this.arc.leap.to.yaw),k)
  }
  protected stand(i:number,since:number,t:number) {
    const f=this.cast.both[i], s=this.spots[i]
    f.stand(s.x,s.y,s.z,this.arc.leap.to.yaw,poses.land(f.who,t,since))
  }
  /** Out over an edge and down on to their feet. u 0 to 1. */
  protected hop(i:number,from:T.Vector3,u:number,high:number,t:number) {
    const f=this.cast.both[i], s=this.spots[i]
    b.copy(s).setY(s.y+hipsOver[i])
    b.lerpVectors(from,b,u).setY(lerp(from.y,s.y+hipsOver[i],u)+high*4*u*(1-u))
    f.hang(b,this.facing(this.arc.leap.to.yaw),poses.flail(f.who,t,.8))
  }
  protected thud(){this.world.sound.cue('thump',{gain:.8});this.world.sound.cue('boots-grass',{gain:.7})}
  /** Something the lens should keep in the picture above them. */
  protected tall(_t:number){return 0}
  lens(slot:Slot,t:number,eye:T.Vector3,aim:T.Vector3,rest:T.Vector3):number {
    const {arc}=this, tall=this.tall(t)
    if(slot==='leave') {
      const open=smoothstep(t,.4,1.6), far=lerp(5.3,6.6+tall*1.35,open)
      eye.copy(this.middle).addScaledVector(this.ahead,far*.88).addScaledVector(this.right,far*.42)
      eye.y+=lerp(.5,-.1+tall*.20,open)
      aim.copy(this.middle).setY(this.middle.y+.62+tall*.42*open)
      return lerp(50,46,open)
    }
    if(slot==='glide') {
      // They hang between the lens and the wreck, so that both are in the picture.
      const far=5.3+tall*1.0
      a.subVectors(this.middle,rest).setY(0)
      const off=a.length()
      a.normalize().lerp(b.copy(this.ahead).multiplyScalar(-1),1-smoothstep(off,4,16)).normalize()
      eye.copy(this.middle).addScaledVector(a,far).add(b.set(-a.z,0,a.x).multiplyScalar(far*.34))
      eye.y+=.7+tall*.62
      aim.copy(this.middle).setY(this.middle.y+tall*.46)
      aim.lerp(b.copy(rest).setY(rest.y+1.5),clamp(2.6/Math.max(8,this.middle.distanceTo(rest)),0,.17))
      return 52
    }
    const {to}=arc.leap, far=6.6+tall*.62
    eye.set(to.x+Math.sin(to.yaw)*far+Math.cos(to.yaw)*2,0,to.z+Math.cos(to.yaw)*far-Math.sin(to.yaw)*2)
    eye.y=Math.max(0,this.world.ground(eye.x,eye.z))+.75
    aim.copy(this.middle).setY(Math.min(this.middle.y+tall*.30,eye.y+12))
    return 48
  }
}

/** Rocket seats, a round canopy for Afi, and for Aron the quilt from his own bed. */
class Chutes extends WayOut {
  private readonly seats=[ejectorSeat(),ejectorSeat()]
  private readonly quilt=new Sheet('quilt',36,30,patchwork())
  private readonly canopy=new Sheet('canopy',48,12,null,u=>Math.floor(u*12)%2?0xfff8ea:0xff6a1c)
  private readonly lines=new Ropes('lines',4+12,0xf6f0df)
  private readonly smoke
  private readonly corners=Array.from({length:4},()=>new T.Vector3())
  constructor(world:WayWorld) {
    super('chutes',world)
    this.smoke=[world.air.end_(),world.air.end_()]
    this.root.add(...this.seats,this.quilt.mesh,this.canopy.mesh,this.lines.mesh)
  }
  protected override get kick(){return 13}
  protected override tall(t:number){return 3.2*smoothstep(t,1,1.7)}
  protected override start() {
    const {sound}=this.world
    this.smoke[0]=this.world.air.end_();this.smoke[1]=this.world.air.end_()
    this.at(0,()=>{sound.cue('pops',{gain:1});sound.boom('boom',.45,this.middle);sound.cue('launch',{gain:.8,car:'motorbike'})})
    this.at(1.12,()=>{sound.cue('sheet',{gain:1.4});sound.cue('thunk',{gain:.7})})
    this.at(1.42,()=>{sound.cue('cloth',{gain:1.3})})
    this.at(this.arc.leap.seconds,()=>this.thud())
  }
  protected pose(t:number,dt:number) {
    const {world,middle,right,ahead,yaw}=this, land=this.arc.leap.seconds, {air}=world
    for(const i of [0,1]) {
      const f=this.cast.both[i], s=i?1:-1, w=who(i), seat=this.seats[i], open=clamp((t-(i?1.12:1.35))/.55,0,1), k=open<=0?0:1+.22*Math.sin(open*9)*Math.exp(-3.6*open)-Math.exp(-7*open)
      const spread=lerp(.45,2.35,smoothstep(t,.05,1.3)), swing=(.26*Math.exp(-.12*t)*Math.sin(t*1.9+i*2)-.085*this.drift*Math.cos(t*.8))*open, hips=this.hips[i], turn=this.turns[i]
      hips.copy(middle).addScaledVector(right,s*spread).addScaledVector(ahead,s*.9*open)
      hips.y+=i?.9*open:0
      turn.setFromAxisAngle(Y,yaw).multiply(q2.setFromAxisAngle(Z,swing))
      if(t<1.12) {
        // One whole turn over the head while the rocket burns.
        turn.multiply(q2.setFromAxisAngle(X,-tau*smoothstep(t,.15,1.02)*(i?1:-1)))
        seat.position.copy(hips)
        seat.quaternion.copy(turn).multiply(q2.setFromAxisAngle(Y,Math.PI))
        seat.visible=true
        if(dt>0&&t<.75) {
          a.set(0,-.4,-.12).applyQuaternion(turn).add(hips)
          air.trail(this.smoke[i],a.x,a.y,a.z,.22,0xf2efe8,2.2,.7)
          air.light(a.x,a.y,a.z,7,0xffa040,2.2)
          air.sparks(a.x,a.y,a.z,2,3)
        }
      } else {
        // The seat has done its work and drops out of the picture.
        const since=t-1.12
        seat.position.y-=dt*(3+9*since);seat.position.addScaledVector(ahead,dt*6)
        seat.rotateX(dt*4)
        seat.visible=since<2.2
      }
      if(t>=land){turn.setFromAxisAngle(Y,this.arc.leap.to.yaw);hips.copy(this.spots[i]).setY(this.spots[i].y+hipsOver[i]);this.stand(i,t-land,t)}
      else {
        this.settle(i,t,land)
        f.hang(hips,turn,t<1.12?poses.ride(w,t):poses.hang(w,t,'grin'))
      }
      this.cloth(i,t,k,t-land)
    }
  }
  override linger(t:number){for(const i of [0,1]){this.hips[i].copy(this.spots[i]).setY(this.spots[i].y+hipsOver[i]);this.cloth(i,t,1,t-this.arc.leap.seconds)}}
  private cloth(i:number,t:number,open:number,gone:number) {
    const {hips,turns,lines,corners}=this, mesh=(i?this.canopy:this.quilt).mesh, w=who(i), turn=turns[i]
    mesh.visible=open>.01
    // On the ground it sinks down behind them and lies there.
    const fall=smoothstep(gone,0,.9), high=lerp(i?3.1:2.15,.12,fall)
    mesh.quaternion.copy(turn)
    mesh.position.copy(hips[i]).add(a.set((i?1.1:-1.0)*fall,high,-(i?3.3:2.5)*fall).applyQuaternion(turn))
    if(!i)this.quilt.form((u,v,out)=>{
      const edge=Math.max(Math.abs(u),Math.abs(v)), k=.12+.88*open, flutter=(.03+.05*edge)*Math.sin(t*12+u*4+v*3)*(1-fall)
      out.set(1.75*u*k*(1-.12*v*v),(.82*(1-.55*(u*u+v*v))-.55*u*u*v*v)*open*(1-.93*fall)+.06*Math.abs(Math.sin(u*Math.PI*4)*Math.sin(v*Math.PI*4))+flutter,1.4*v*k*(1-.12*u*u))
    })
    else this.canopy.form((u,v,out)=>{
      const angle=(u+1)*Math.PI, r=(v+1)/2, gore=Math.abs(Math.sin(angle*6)), k=.10+.90*open, bow=r*Math.PI*.46
      const rim=1-.09*r*r*(1-gore)
      out.set(Math.sin(angle)*Math.sin(bow)*2.05*k*rim,(Math.cos(bow)*1.35+.10*gore*r+.05*Math.sin(t*14+angle*3)*r)*open*(1-.93*fall),Math.cos(angle)*Math.sin(bow)*2.05*k*rim)
    })
    const from=i?4:0, count=i?12:4
    for(let n=0;n<count;n++) {
      if(open<.02||fall>.5){lines.none(from+n);continue}
      const p=corners[0]
      if(i) {
        const angle=(n+.5)*tau/12
        p.set(Math.sin(angle)*2.0*(.1+.9*open),.18*open,Math.cos(angle)*2.0*(.1+.9*open))
      } else p.set((n&1?1:-1)*1.55*(.12+.88*open),-.62*open,(n&2?1:-1)*1.22*(.12+.88*open))
      p.applyQuaternion(mesh.quaternion).add(mesh.position)
      const hand=i?n%2:n&1
      fist(w,hand,.26,.93,.10,corners[1]).applyQuaternion(turn).add(hips[i])
      lines.set(from+n,corners[1],p,i?.008:.014)
    }
  }
}

/** Skin between arms and legs, a bushy tail, and a haystack to stop in. */
class Wings extends WayOut {
  private readonly suits:{root:T.Group,sheets:Sheet[],tail:T.Group}[]
  private readonly stack=haystack(2.3,1.9)
  constructor(world:WayWorld) {
    super('wings',world)
    this.suits=world.cast.both.map(f=>this.suit(f))
    this.root.add(this.stack)
  }
  protected override get after(){return 1.75}
  protected override get low(){return 1.5}
  protected override tall(){return .6}
  private suit(f:Flyer) {
    const root=new T.Group(), child=f.who==='aron', main=child?0xf28a1e:0xb5562a, stripe=child?0xfff0cf:0xf2b98a
    const sheets=[0,1,2].map(k=>new Sheet('suit '+k,10,10,null,(u,v)=>Math.floor((k===2?v:u+v)*7)%3===1?stripe:main))
    const tail=pivot(root,'Tail',0,builds[f.who].hip*.01-.02,-.12), p=new Parts(), s=child?.72:1
    for(let i=0;i<9;i++) {
      const u=i/8, r=(.055+.135*Math.sin(Math.min(1,u*1.12)*Math.PI*.86))*s
      p.oval(i%2?stripe:main,[r,r,r*1.2],[0,-.10*s-u*.72*s,-.05*s-.42*s*u*u])
    }
    p.finish(tail,'Crash | squirrel tail',plain(.95)).castShadow=true
    root.add(...sheets.map(x=>x.mesh))
    root.visible=false
    f.rig.add(root)
    return {root,sheets,tail}
  }
  private flap(i:number,t:number,open:number) {
    const {sheets,tail}=this.suits[i], w=who(i), {shoulder:[sx,sy],hip}=builds[w], l=armLong(w), y0=(hip+sy)*.01, hx=(i?.17:.11)
    for(const s of [-1,1])sheets[s<0?0:1].form((u,v,out)=>{
      // u: from the body out to the wrist. v: from the arm down to the boot.
      const o=(u+1)/2, dn=(v+1)/2, reach=sx*.01+o*.93*l*open, x=lerp(reach,hx+o*(i?.10:.06)*open,dn), arch=Math.sin(o*Math.PI)*Math.sin(Math.min(1,dn*1.1)*Math.PI*.9)
      out.set(s*(x-.10*l*arch*0),lerp(y0+.10*l*o,.14,dn),-.02-.13*(i?1.3:1)*arch*open*(1+.35*Math.sin(t*23+dn*7+o*3)))
    })
    sheets[2].form((u,v,out)=>{const dn=(v+1)/2;out.set(u*(hx+.04*dn),lerp(hip*.01-.05,.12,dn),-.05-.08*(1-u*u)*Math.sin(dn*Math.PI)*(1+.4*Math.sin(t*21+dn*6)))})
    tail.rotation.set(.35+.25*Math.sin(t*7+i),0,.35*Math.sin(t*5.2+i*2))
  }
  protected override start() {
    const {world}=this, {sound,ground,air}=world, {to,seconds}=this.arc.leap
    // The haystack stands behind the spot where they will end up.
    const x=to.x-Math.sin(to.yaw)*2.7-Math.cos(to.yaw)*3.0, z=to.z-Math.cos(to.yaw)*2.7+Math.sin(to.yaw)*3.0
    this.stack.position.set(x,Math.max(0,ground(x,z))-.05,z)
    this.stack.scale.setScalar(1)
    for(const {root} of this.suits)root.visible=true
    this.at(0,()=>{sound.cue('hatch',{gain:.8});sound.cue('gust',{gain:.9})})
    this.at(.95,()=>sound.cue('sheet',{gain:1.5}))
    this.at(seconds,()=>{
      sound.cue('crunch',{gain:1.4});sound.boom('landing',.55,this.stack.position)
      for(let n=0;n<4;n++)air.clods(x,this.stack.position.y+1.6,z,Math.sin(to.yaw)*n*1.6,6+n,Math.cos(to.yaw)*n*1.6,38,straw,1,6,.17,4.5)
      for(let n=0;n<7;n++)air.cloud(x,this.stack.position.y+1.2,z,Math.sin(n)*3,2.4,Math.cos(n)*3,1.6,.6,1.6,straw)
    })
    this.at(seconds+1.75,()=>this.thud())
  }
  protected pose(t:number) {
    const {middle,right,yaw,arc}=this, {seconds}=arc.leap
    const open=smoothstep(t,.8,1.15), since=t-seconds
    // The stack takes the blow: down, up, and still.
    if(since>0)this.stack.scale.set(1+.18*Math.exp(-5*since)*Math.cos(since*15),1-.34*Math.exp(-5*since)*Math.cos(since*15),1+.18*Math.exp(-5*since)*Math.cos(since*15))
    for(const i of [0,1]) {
      const f=this.cast.both[i], s=i?1:-1, hips=this.hips[i], turn=this.turns[i], gone=smoothstep(t,seconds-.8,seconds)
      if(t<seconds) {
        const weave=Math.sin(t*1.5)*2.0*open*(1-gone), wide=lerp(.45,2.0,open)*(1-.72*gone)
        hips.copy(middle).addScaledVector(right,s*wide*Math.cos(weave*.6)+weave*.4)
        hips.y+=s*.8*Math.sin(weave)*open*(1-gone)
        hips.lerp(a.copy(this.stack.position).setY(this.stack.position.y+1.7).addScaledVector(right,s*.5),gone)
        const roll=tau*smoothstep(t,i?2.0:1.6,i?3.0:2.6)*s+.35*Math.sin(t*1.5+i)*open
        turn.setFromAxisAngle(Y,yaw).multiply(q2.setFromAxisAngle(X,lerp(.2,1.42,open)+.5*gone)).multiply(q2.setFromAxisAngle(Y,roll))
        f.hang(hips,turn,open>.3?poses.soar(f.who,t):poses.flail(f.who,t))
        this.flap(i,t,Math.max(.1,open))
      } else if(since<.55+.22*i) {
        // Only the boots stick out, and they kick.
        hips.copy(this.stack.position).addScaledVector(right,s*.55).setY(this.stack.position.y+1.12+.05*Math.sin(t*30+i))
        turn.setFromAxisAngle(Y,arc.leap.to.yaw+s*.3).multiply(q2.setFromAxisAngle(X,Math.PI*.93))
        const p=poses.flail(f.who,t*1.4,.4)
        f.hang(hips,turn,p)
      } else {
        const u=clamp((since-.55-.22*i)/.85,0,1)
        if(u<1)this.hop(i,b.copy(this.stack.position).setY(this.stack.position.y+1.5).addScaledVector(right,s*.55).clone(),u,1.0,t)
        else this.stand(i,since-1.4-.22*i,t)
      }
    }
  }
  override linger(t:number){for(const i of [0,1])this.flap(i,t*.35,.35)}
  override end(){super.end();for(const {root} of this.suits)root.visible=false}
  override lens(slot:Slot,t:number,eye:T.Vector3,aim:T.Vector3,rest:T.Vector3) {
    const fov=super.lens(slot,t,eye,aim,rest)
    if(slot==='land'&&t>this.arc.leap.seconds-.4)aim.lerp(a.copy(this.stack.position).setY(this.stack.position.y+1.2),smoothstep(t,this.arc.leap.seconds-.4,this.arc.leap.seconds))
    return fov
  }
}

/** A sheep, sewn from old quilts, that blows itself up out of the cockpit. */
class Balloon extends WayOut {
  private readonly sheep=new T.Group()
  private readonly basket=new T.Group()
  private readonly legs:T.Group[]=[]
  private readonly head:T.Group
  private readonly lines=new Ropes('balloon lines',8,0xe8dcc0)
  private readonly off=new T.Vector3()
  private readonly behind=new T.Vector3()
  private hiss=0
  constructor(world:WayWorld) {
    super('balloon',world)
    this.root.add(this.sheep,this.basket,this.lines.mesh)
    const map=patchwork(), skin=new T.MeshStandardMaterial({roughness:.6,emissive:0xffffff,emissiveIntensity:.10,...(map?{map,emissiveMap:map}:{color:0xffc22e})})
    if(map)map.repeat.set(2,1)
    const g=new T.SphereGeometry(1,64,32), p=g.attributes.position
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i), angle=Math.atan2(z,x), bulge=1+.055*Math.abs(Math.sin(angle*8))*(1-y*y)+.045*Math.sin(angle*5+y*8)
      p.setXYZ(i,x*2.15*bulge,y*1.95*(1+.02*Math.sin(angle*9)),z*2.7*bulge)
    }
    fastNormals(g)
    const body=new T.Mesh(g,skin)
    body.name='Crash | sheep balloon';body.castShadow=true
    this.sheep.add(body)
    const face=plain(.55)
    this.head=pivot(this.sheep,'Head',0,.75,2.75)
    const h=new Parts(), coal=0x2c2f38
    h.oval(coal,[.62,.80,.72],[0,0,.18],.35);h.oval(0x3b3f4a,[.42,.36,.36],[0,-.42,.62])
    for(const s of [-1,1]) {
      h.oval(coal,[.48,.13,.22],[s*.82,.30,-.05]);h.oval(0xff9db4,[.30,.05,.13],[s*.84,.27,.09])
      h.oval(0xffffff,[.23,.27,.14],[s*.27,.22,.76]);h.oval(0x14171d,[.10,.13,.08],[s*.23,.20,.88]);h.oval(0xffffff,[.035,.04,.03],[s*.20,.26,.955])
      h.oval(0x14171d,[.05,.035,.03],[s*.12,-.36,.97])
    }
    for(const [x,y,z,r] of [[0,.86,.05,.42],[-.34,.74,.0,.32],[.34,.74,0,.32],[0,.72,.32,.30]])h.oval(ivory,[r,r*.8,r],[x,y,z])
    h.pipe(0xff9db4,.035,[[-.24,-.62,.88],[0,-.70,.94],[.24,-.62,.88]] as Point[])
    h.finish(this.head,'Crash | balloon head',face).castShadow=true
    for(const [x,z] of [[-1,1.35],[1,1.35],[-1,-1.35],[1,-1.35]]) {
      const leg=pivot(this.sheep,'Leg',x,-1.45,z), l=new Parts()
      l.bar(coal,.27,[0,.3,0],[0,-.75,0],14,.22);l.oval(0x14171d,[.27,.16,.30],[0,-.80,.04])
      l.finish(leg,'Crash | balloon leg',face).castShadow=true
      this.legs.push(leg)
    }
    const tail=new Parts()
    for(const [x,y,z] of [[0,.35,-2.75],[-.14,.22,-2.9],[.14,.22,-2.9],[0,.1,-2.95]])tail.oval(ivory,[.27,.27,.27],[x,y,z])
    tail.finish(this.sheep,'Crash | balloon tail',face)
    // A basket of willow: woven rows, a padded rim and four corner posts.
    const w=new Parts()
    for(let row=0;row<9;row++) {
      const y=.06+row*.085, r=.72+.10*row/9, ring:Point[]=[]
      for(let n=0;n<=40;n++){const an=n/40*tau;ring.push([Math.sin(an)*(r+.022*(n%2===row%2?1:-1)),y,Math.cos(an)*(r+.022*(n%2===row%2?1:-1))])}
      w.pipe(row%3===2?0xa9713a:0xc98d4c,.047,ring,80)
    }
    for(let n=0;n<16;n++){const an=n/16*tau;w.bar(0x8d5a2b,.022,[Math.sin(an)*.72,0,Math.cos(an)*.72],[Math.sin(an)*.83,.80,Math.cos(an)*.83],6)}
    const rim:Point[]=[]
    for(let n=0;n<=32;n++)rim.push([Math.sin(n/32*tau)*.85,.84,Math.cos(n/32*tau)*.85])
    w.pipe(red,.075,rim,64)
    w.add(0x9a6632,new T.CylinderGeometry(.74,.70,.06,28).translate(0,.02,0))
    w.finish(this.basket,'Crash | basket',plain(.85)).castShadow=true
  }
  override readonly flips=true
  protected override get after(){return 1.25}
  protected override get low(){return .12}
  protected override tall(t:number){return 4.6*smoothstep(t,.7,1.8)}
  protected override start() {
    const {sound,air}=this.world, {seconds}=this.arc.leap
    this.hiss=0
    // The basket comes down a step behind the place where they will stand.
    const {to}=this.arc.leap, {ground}=this.world
    this.behind.set(-Math.sin(to.yaw)*1.65,0,-Math.cos(to.yaw)*1.65)
    this.behind.y=Math.max(0,ground(to.x+this.behind.x,to.z+this.behind.z))-Math.max(0,ground(to.x,to.z))
    this.sheep.visible=this.basket.visible=true
    this.at(0,()=>{sound.cue('hatch',{gain:.9});sound.cue('steam',{gain:1.1});sound.cue('pop',{gain:.8})})
    this.at(.75,()=>sound.cue('creak',{gain:.9,pitch:1.5}))
    this.at(1.35,()=>{sound.boom('landing',.4,this.middle);sound.cry('ewe',this.sheep.position,4)})
    this.at(seconds,()=>{sound.cue('thump',{gain:1});for(let n=0;n<6;n++)air.cloud(this.middle.x,this.middle.y+.1,this.middle.z,Math.sin(n)*2,.7,Math.cos(n)*2,.7,.5,1,straw)})
    this.at(seconds+1.25,()=>this.thud())
    this.at(seconds+1.7,()=>{sound.cue('pop',{gain:1});sound.cue('hiss',{gain:1.2});sound.cue('launch',{gain:.35,car:'motorbike',pitch:1.8})})
  }
  private inflate(t:number,big:number) {
    const wob=.10*Math.sin(t*8)*Math.exp(-.9*Math.max(0,t-1.2))
    this.sheep.scale.set(big*(1+wob),big*(1-wob),big*(1+wob*.6))
    for(const [i,leg] of this.legs.entries())leg.rotation.set(.35*Math.sin(t*4.4+i*1.6),0,(i%2?1:-1)*.12)
    this.head.rotation.set(.10*Math.sin(t*2.2),.16*Math.sin(t*1.4),.06*Math.sin(t*3))
  }
  protected pose(t:number) {
    const {middle,right,yaw,basket,sheep,arc}=this, {seconds}=arc.leap, since=t-seconds
    middle.addScaledVector(this.behind,smoothstep(t,seconds-3.5,seconds))
    // It fills in three gasps, each one bigger.
    const big=t<.25?.05:lerp(.05,1,Math.min(1,.30*smoothstep(t,.25,.55)+.30*smoothstep(t,.7,1.0)+.40*smoothstep(t,1.15,1.6)))
    const sway=.09*Math.sin(t*1.7)*Math.exp(-.1*t)*(since>0?.3:1)
    basket.position.copy(middle)
    basket.quaternion.setFromAxisAngle(Y,yaw).multiply(q2.setFromAxisAngle(Z,-sway*1.6))
    basket.scale.setScalar(.35+.65*smoothstep(t,.15,.5))
    sheep.position.copy(middle).addScaledVector(right,sway*4)
    sheep.position.y+=1.1+big*3.1+.05*Math.sin(t*3)
    sheep.quaternion.setFromAxisAngle(Y,yaw).multiply(q2.setFromAxisAngle(Z,sway))
    this.inflate(t,big)
    this.tie(true)
    for(const i of [0,1]) {
      const f=this.cast.both[i], s=i?1:-1, hips=this.hips[i]
      hips.copy(basket.position).addScaledVector(right,-s*.36).addScaledVector(this.ahead,.08)
      hips.y+=(i?.84:.94)+.05*Math.abs(Math.sin(t*6+i))
      const u=clamp((since-.15-.28*i)/.8,0,1)
      if(since<=.15+.28*i)f.hang(hips,this.facing(yaw+(i?-.25:.25)),t<1?poses.flail(f.who,t):poses.ride(f.who,t))
      else if(u<1)this.hop(i,b.copy(hips).clone(),u,.75,t)
      else this.stand(i,since-.95-.28*i,t)
    }
    this.off.copy(sheep.position)
  }
  private tie(on:boolean) {
    const {basket,sheep,lines}=this
    for(let n=0;n<8;n++) {
      if(!on){lines.none(n);continue}
      const an=(n+.5)*tau/8
      c.set(Math.sin(an)*.85,.86,Math.cos(an)*.85).multiplyScalar(basket.scale.x).applyQuaternion(basket.quaternion).add(basket.position)
      d.set(Math.sin(an)*1.5*sheep.scale.x,-1.25*sheep.scale.y,Math.cos(an)*1.9*sheep.scale.z).applyQuaternion(sheep.quaternion).add(sheep.position)
      lines.set(n,c,d,.013)
    }
  }
  /** Somebody has let go of the knot: off it goes, round and round and smaller and smaller. */
  override linger(t:number,dt:number) {
    const {sheep,off,arc}=this, since=t-arc.leap.seconds-1.7
    if(since<0){this.tie(true);this.inflate(t,1);sheep.position.copy(off).setY(off.y+.05*Math.sin(t*3));return}
    this.tie(false)
    const u=clamp(since/2.6,0,1), r=2+7*u, an=since*(4.2+2.6*u), {yaw}=arc.leap.to
    sheep.position.set(off.x-Math.sin(yaw)*(3+9*u)+Math.cos(an)*r-r,off.y+1.2*Math.sin(an*1.3)+since*3.2,off.z-Math.cos(yaw)*(3+9*u)+Math.sin(an)*r)
    sheep.rotation.set(Math.sin(an*1.7)*1.1,-an+Math.PI,Math.cos(an*1.3)*1.2)
    this.inflate(t*3,lerp(1,.12,smoothstep(u,0,1)))
    sheep.visible=u<1
    if(dt>0&&u<1&&(this.hiss+=dt)>.03){this.hiss=0;this.world.air.cloud(sheep.position.x,sheep.position.y,sheep.position.z,0,-1,0,.5,.45,.5,white)}
  }
}

/** Seconds on the ground before the wind takes the umbrella after all. */
const gust=2.75
/** Afi's own umbrella, and Aron on his elastic braces beneath it, up and down. */
class Umbrella extends WayOut {
  private readonly brolly=new T.Group()
  private readonly cover=new Sheet('umbrella',48,10,null,u=>[0xe6342f,0xff8a24,0xffc22e,0x46b04a,0x2f8fe0,0x8a56d6,0xff7fb0,0xfff6e0][Math.floor(u*8)%8])
  private readonly ribs=new Ropes('ribs',8,steel)
  private readonly straps=new Ropes('braces',2,0xd81f2a)
  constructor(world:WayWorld) {
    super('umbrella',world)
    const p=new Parts()
    p.bar(0x5c3417,.022,[0,-.02,0],[0,1.42,0],10);p.bar(steel,.012,[0,1.42,0],[0,1.66,0],8,.004)
    p.pipe(0x8a4d20,.030,[[0,.02,0],[0,-.14,0],[.02,-.20,0],[.08,-.23,0],[.13,-.18,0],[.13,-.12,0]])
    p.finish(this.brolly,'Crash | umbrella stick',plain(.4,.1)).castShadow=true
    this.brolly.add(this.cover.mesh,this.ribs.mesh)
    this.root.add(this.brolly,this.straps.mesh)
  }
  protected override get low(){return .82}
  protected override tall(t:number){return 4.0*smoothstep(t,.9,1.4)}
  protected override start() {
    const {sound}=this.world, {seconds}=this.arc.leap
    this.at(0,()=>{sound.cue('hatch',{gain:.8});sound.cue('jacket',{gain:1.2})})
    this.at(.85,()=>{sound.cue('ratchet',{gain:.7,pitch:1.6});sound.cue('sheet',{gain:1.2})})
    for(let t=1.7;t<seconds-1;t+=1.55)this.at(t,()=>sound.cue('rope',{gain:.9,pitch:1.3}))
    this.at(seconds-.62,()=>{sound.cue('sheet',{gain:1.6,pitch:.8});sound.cue('pop',{gain:.8})})
    this.at(seconds,()=>this.thud())
    this.at(seconds+gust,()=>{sound.cue('sheet',{gain:1.4,pitch:1.2});sound.cue('pop',{gain:.7})})
    this.brolly.visible=true
  }
  protected pose(t:number) {
    const {middle,right,ahead,yaw,arc,hips,turns}=this, {seconds}=arc.leap, land=seconds, since=t-land
    const open=clamp((t-.85)/.4,0,1), k=open*(1+.2*Math.sin(open*8)*(1-open)), flip=smoothstep(t,land-.62,land-.40)
    const swing=.20*Math.sin(t*1.5)*open*(1-smoothstep(t,land-1,land-.3)), joi=hips[1], aron=hips[0]
    joi.copy(middle).addScaledVector(right,.35*(1-open)+1.6*swing)
    joi.y+=2.6*open*(1-smoothstep(t,land-.9,land))
    turns[1].setFromAxisAngle(Y,yaw).multiply(q2.setFromAxisAngle(Z,swing))
    // The yo-yo: a long way down, and up again until they are nose to nose.
    const bounce=Math.abs(Math.sin((t-1.0)*Math.PI/1.55)), drop=lerp(.2,.75+1.55*bounce,smoothstep(t,.9,1.5))
    aron.copy(joi).addScaledVector(ahead,.42).addScaledVector(right,-.55*(1-open)-.9*swing)
    aron.y-=drop*(1-.5*smoothstep(t,land-.7,land))
    turns[0].setFromAxisAngle(Y,yaw).multiply(q2.setFromAxisAngle(Z,-1.6*swing))
    for(const i of [1,0]) {
      const f=this.cast.both[i]
      if(since>=0)this.stand(i,since,t)
      else {
        this.settle(i,t,land,.5)
        f.hang(hips[i],turns[i],open<.2?poses.flail(f.who,t):i?poses.mast(f.who,t):poses.cling(f.who,t))
      }
    }
    this.cover_(t,k,flip,Math.max(0,since))
    const gone=since>0
    for(const s of [0,1]) {
      if(open<.3||gone){this.straps.none(s);continue}
      const x=s?1:-1
      a.set(x*.12,.12,.10).applyQuaternion(turns[1]).add(joi)
      fist('aron',s,.05,.99,.12,b).applyQuaternion(turns[0]).add(aron)
      this.straps.set(s,a,b,.022/Math.sqrt(Math.max(.6,drop)))
    }
  }
  private cover_(t:number,open:number,flip:number,since:number) {
    const {brolly,cover,ribs,hips,turns}=this
    fist('joi',0,-.02,.99,.16,a)
    brolly.quaternion.copy(turns[1])
    // He keeps hold of it, inside out as it is, over his shoulder.
    if(since>0){a.set(-.34,.42,.18);brolly.quaternion.multiply(q2.setFromAxisAngle(Z,.55*smoothstep(since,0,.5))).multiply(q1.setFromAxisAngle(X,-.35*smoothstep(since,0,.5)))}
    brolly.position.copy(a.applyQuaternion(turns[1]).add(hips[1]))
    const curve=lerp(1,-1.15,flip), wide=1.38*(.10+.90*open)
    const shape=(u:number,v:number,out:T.Vector3)=>{
      const angle=(u+1)*Math.PI, r=(v+1)/2, gore=Math.abs(Math.sin(angle*4)), rim=1-.10*r*r*gore
      out.set(Math.sin(angle)*r*wide*rim,1.40-(.62*r*r*curve)*(.25+.75*open)-(1-open)*r*.9-.05*gore*r*curve+.025*Math.sin(t*17+angle*4)*r*r,Math.cos(angle)*r*wide*rim)
    }
    cover.form(shape)
    for(let n=0;n<8;n++){shape((n/4)-1,1,d);ribs.set(n,c.set(0,.92,0),d,.006)}
  }
  override linger(t:number){
    const since=t-this.arc.leap.seconds, u=clamp((since-gust)/1.7,0,1), {brolly}=this, {yaw}=this.arc.leap.to
    this.cover_(t,1,1,since)
    if(u<=0)return
    // One gust too many: off it goes, over the fields and round and round.
    brolly.visible=u<1
    brolly.position.x-=(Math.sin(yaw)*15+Math.cos(yaw)*5)*u*u;brolly.position.z-=(Math.cos(yaw)*15-Math.sin(yaw)*5)*u*u;brolly.position.y+=1.1*u+8*u*u
    brolly.quaternion.multiply(q2.setFromAxisAngle(Z,7*u*u)).multiply(q1.setFromAxisAngle(X,-4*u*u))
  }
}

/** Sixteen terns that would rather carry a picnic home than chase anybody. */
class Birds extends WayOut {
  private static readonly many=16
  private readonly bodies:T.InstancedMesh
  private readonly wings:T.InstancedMesh[]
  private readonly blanket=new Sheet('blanket',28,24,gingham(),undefined,2)
  private readonly hamper=new T.Group()
  private readonly lines=new Ropes('threads',Birds.many,0xf6f0df)
  private readonly m=new T.Matrix4()
  private readonly one=new T.Vector3(1,1,1)
  private cry=0
  constructor(world:WayWorld) {
    super('birds',world)
    const {many}=Birds, grey=0xc9d3dc, snow=0xfafcff, cap=0x15181e, bill=0xd9202a, material=plain(.7)
    const b_=new Parts()
    b_.oval(snow,[.075,.07,.19],[0,0,0]);b_.oval(grey,[.07,.045,.16],[0,.035,-.02]);b_.oval(snow,[.055,.055,.065],[0,.035,.17]);b_.oval(cap,[.054,.036,.064],[0,.062,.172])
    b_.bar(bill,.014,[0,.03,.22],[0,.015,.33],6,.002)
    for(const s of [-1,1]){b_.add(snow,new T.ConeGeometry(.022,.34,4).rotateX(-Math.PI/2).translate(s*.035,.02,-.30));b_.bar(bill,.008,[s*.03,-.05,-.02],[s*.03,-.12,-.05],5)}
    const holder=new T.Group(), body=b_.finish(holder,'Crash | tern',material)
    this.bodies=new T.InstancedMesh(body.geometry,material,many)
    this.wings=[-1,1].map(s=>{
      const p=new Parts()
      const shape=new T.Shape([[0,.07],[.22,.10],[.62,-.05],[.36,-.075],[.12,-.07],[0,-.06]].map(([x,y])=>new T.Vector2(s*x,y)))
      p.add(grey,new T.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:false}).rotateX(Math.PI/2).translate(s*.05,.03,0))
      const mesh=p.finish(holder,'Crash | tern wing',material)
      return new T.InstancedMesh(mesh.geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.7,side:T.DoubleSide}),many)
    })
    for(const mesh of [this.bodies,...this.wings]){mesh.name='Crash | terns';mesh.frustumCulled=false;mesh.castShadow=true;this.root.add(mesh)}
    const h=new Parts(), willow=0xc98d4c
    h.box(willow,[.52,.26,.34],[0,.14,0],.04);h.box(0xa9713a,[.55,.05,.37],[0,.28,0],.02);h.box(0xfffaf0,[.40,.03,.28],[.03,.31,.02],.01)
    h.pipe(0x8d5a2b,.022,[[-.24,.26,0],[-.18,.50,0],[0,.58,0],[.18,.50,0],[.24,.26,0]])
    h.bar(0xe6342f,.055,[.40,.02,.05],[.40,.30,.05],12);h.bar(steel,.045,[.40,.30,.05],[.40,.38,.05],12)
    h.finish(this.hamper,'Crash | hamper',plain(.8)).castShadow=true
    this.root.add(this.blanket.mesh,this.hamper,this.lines.mesh)
  }
  override readonly flips=true
  protected override get after(){return .75}
  protected override get low(){return .22}
  protected override tall(t:number){return 1.8*smoothstep(t,.8,1.6)}
  protected override start() {
    const {sound}=this.world, {seconds}=this.arc.leap
    this.cry=0
    this.at(0,()=>{sound.cue('hatch',{gain:.8});sound.cue('jacket',{gain:1.1})})
    this.at(1.05,()=>{sound.cue('sheet',{gain:1.2});sound.cue('thump',{gain:.6})})
    this.at(seconds,()=>{sound.cue('thump',{gain:.8});sound.cue('clatter',{gain:.35})})
    this.at(seconds+.75,()=>this.thud())
  }
  private flock(t:number,mid:T.Vector3,facing:T.Quaternion,meet:number,leave:number) {
    const {many}=Birds, {m,one,bodies,wings,lines,blanket}=this
    for(let n=0;n<many;n++) {
      const an=(n+.5)/many*tau, ring=n%2, lot=Math.sin(n*37.7)
      // Its place at the edge of the blanket, and where it comes from and goes to.
      c.set(Math.sin(an)*(1.55+.45*ring),1.15+.55*ring+.09*Math.sin(t*5+n*1.7),Math.cos(an)*(1.35+.45*ring))
      const away=(1-meet)*(16+6*lot)+leave*(26+8*lot), up=(1-meet)*(7+3*lot)+leave*(9+5*lot)
      c.x+=Math.sin(an)*away;c.z+=Math.cos(an)*away*.9+leave*8;c.y+=up
      c.applyQuaternion(facing).add(mid)
      // They look the way they fly, and outwards when they come and go.
      q2.setFromAxisAngle(Y,(1-meet)*(an+Math.PI)+leave*an).premultiply(facing).multiply(q1.setFromAxisAngle(X,-.22))
      bodies.setMatrixAt(n,m.compose(c,q2,one))
      const beat=Math.sin(t*(15+2*lot)+n*2.1)
      for(const s of [0,1])wings[s].setMatrixAt(n,m.compose(c,q1.copy(q2).multiply(new_.setFromAxisAngle(Z,(s?1:-1)*(.18+.62*beat))),one))
      if(meet>.96&&leave<.01){d.set(Math.sin(an)*.98,.34,Math.cos(an)*.84).applyQuaternion(facing).add(blanket.mesh.position);lines.set(n,d,c.setY(c.y-.08),.005)}
      else lines.none(n)
    }
    for(const mesh of [bodies,...wings])mesh.instanceMatrix.needsUpdate=true
  }
  private spread(t:number,open:number,flat:number) {
    this.blanket.form((u,v,out)=>{
      const x=u*Math.sqrt(1-v*v/2), z=v*Math.sqrt(1-u*u/2), r2=x*x+z*z, k=.15+.85*open
      const px=lerp(x,u*1.05,flat)*1.02*k, pz=lerp(z,v*1.05,flat)*.90*k, front=1-.72*smoothstep(z,.25,.85)*(1-flat)
      let y=((.42*r2)*front-.06+.02*Math.sin(t*9+u*5+v*4)*r2)*open*(1-flat)
      if(flat>0) {
        // On the ground it lies as the ground lies.
        a.set(px,0,pz).applyQuaternion(this.blanket.mesh.quaternion).add(this.blanket.mesh.position)
        y+=(Math.max(0,this.world.ground(a.x,a.z))+.035+.012*Math.sin(u*9)*Math.sin(v*7)-this.blanket.mesh.position.y)*flat
      }
      out.set(px,y,pz)
    })
  }
  protected pose(t:number,dt:number) {
    const {middle,right,ahead,yaw,arc,hips,blanket,hamper}=this, {seconds}=arc.leap, since=t-seconds
    const meet=smoothstep(t,.15,1.0), open=smoothstep(t,.55,1.05), leave=clamp(since/2.2,0,1)**1.4, sag=.35*Math.exp(-3.4*Math.max(0,t-1.05))*Math.cos(Math.max(0,t-1.05)*9)*open
    const facing=new_2.setFromAxisAngle(Y,yaw).multiply(q2.setFromAxisAngle(Z,.10*Math.sin(t*1.3)*(since<0?1:0)))
    blanket.mesh.position.copy(middle).setY(middle.y-sag)
    blanket.mesh.quaternion.copy(facing)
    if(since>0){const g=Math.max(0,this.world.ground(middle.x,middle.z));blanket.mesh.position.y=lerp(middle.y,g+.04,smoothstep(since,0,.4))}
    this.spread(t,open,smoothstep(since,0,.5))
    hamper.position.copy(blanket.mesh.position).add(a.set(-.25,.04,-.45).applyQuaternion(facing))
    if(since>0) {
      // Down on the ground it slides to the side of the small one.
      const {to}=arc.leap, k=smoothstep(since,.1,.8)
      a.set(to.x-Math.cos(to.yaw)*1.25-Math.sin(to.yaw)*.45,0,to.z+Math.sin(to.yaw)*1.25-Math.cos(to.yaw)*.45)
      a.y=Math.max(0,this.world.ground(a.x,a.z))+.04
      hamper.position.lerp(a,k)
    }
    hamper.quaternion.copy(facing)
    this.flock(t,middle,facing,meet,leave)
    for(const i of [0,1]) {
      const f=this.cast.both[i], s=i?1:-1, sit=smoothstep(t,.6,1.1)
      // They sit on the front edge of it, with their legs over the valley.
      hips[i].copy(blanket.mesh.position).addScaledVector(right,-s*.40).addScaledVector(ahead,.56)
      hips[i].y+=(i?.30:.26)+(1-sit)*1.0
      const u=clamp((since-.05-.1*i)/.6,0,1)
      if(since<=.05+.1*i)f.hang(hips[i],this.facing(yaw+(i?-.2:.2)),t<.8?poses.flail(f.who,t):poses.sit(f.who,t))
      else if(u<1)this.hop(i,b.copy(hips[i]).clone(),u,.35,t)
      else this.stand(i,since-.65-.1*i,t)
    }
    if((this.cry-=dt)<0){this.cry=.55+.5*Math.random();this.world.sound.cry('tern',middle,since>0?-4:0)}
  }
  override linger(t:number){const {yaw}=this.arc.leap.to;this.flock(t,this.middle,new_2.setFromAxisAngle(Y,yaw),1,clamp((t-this.arc.leap.seconds)/2.2,0,1)**1.4)}
}
const new_=new T.Quaternion(), new_2=new T.Quaternion()

export const makeWays=(world:WayWorld):Record<WayId,WayOut>=>({
  chutes:new Chutes(world),wings:new Wings(world),balloon:new Balloon(world),umbrella:new Umbrella(world),birds:new Birds(world),
})
