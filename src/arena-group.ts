import * as T from 'three'
import type { FieldContext, FieldSeatResult } from './field'
import type { Drive, VehicleModel } from './types'
import { ArenaSeatInput, lensFov, seatColours, seatMark, seatMarkScale, seatRanking, sofaSlots } from './arena-seats'
import { arenaDuration, arenaRadius, arenaRate, reentry, wrapHeading, type ArenaDriver, type ArenaRound, type TownField } from './arena-sim'
import { mostSeats, SofaSound, type SeatsMany } from './seats-many'
import { success } from './field-success'

// Four on one sofa. People sit down in the world: left and right look along
// the dark cars, and whoever presses the gas gets the one they look at or the
// nearest, its lamps and a ring in their colour. One lens with one direction
// holds everybody, the glass holds a number for each and a clock, and at the
// end the cars stand in a row in the middle. One or two people play the round
// under its own lens; this file only sits them down.

const pitch=40*Math.PI/180, sin=Math.sin(pitch), cos=Math.cos(pitch)
const comfortable=.7, hard=.86, nearest=12
/** How fast the lens goes back, comes in, and goes across, a second. */
export const pace={back:3.5,near:2.2,over:4}
/** From the middle of a car to its corners, whichever way it stands, and how high they are. */
const corner=2.42, bonnet=1.25
const smooth=(q:number)=>q*q*(3-2*q)
const toward=(v:number,goal:number,step:number)=>v<goal ? Math.min(goal,v+step) : Math.max(goal,v-step)

/** Cars and their numerals in the lens's own axes: right, up and ahead. No allocation after it is made. */
class Fit {
  private n=0
  private readonly a=new Float64Array(80)
  private readonly b=new Float64Array(80)
  private readonly d=new Float64Array(80)
  private readonly top=new Float64Array(80)
  /** Where the lens may stand across and up, at the last distance asked for. */
  left=0;right=0;low=0;high=0
  clear() { this.n=0 }
  /** top: where the numeral's foot stands over the car's floor; under zero there is none. */
  add(x:number,y:number,z:number,top:number,fx:number,fz:number) {
    const i=this.n++, ahead=x*fx+z*fz
    this.a[i]=z*fx-x*fz
    this.b[i]=ahead*sin+y*cos
    this.d[i]=ahead*cos-y*sin
    this.top[i]=top
  }
  get depth() {
    let sum=0
    for(let i=0;i<this.n;i++) sum+=this.d[i]
    return sum/Math.max(1,this.n)
  }
  /** Whether everything lies inside these shares of the half picture from distance d. */
  within(d:number,tan:number,aspect:number,margin:number,below=margin) {
    const wide=margin*tan*aspect, up=margin*tan, down=below*tan
    // A numeral has one size on the screen, so it takes its share of the angle.
    const mark=(margin-2*seatMark.height)*tan, side=(margin-seatMark.height*seatMark.aspect/aspect)*tan*aspect
    // A corner lies to the side or below, and nearer to the lens than the car's middle.
    const reach=corner*Math.hypot(1,wide*cos)+wide*bonnet*sin, foot=corner*(sin+down*cos)
    let left=-Infinity, right=Infinity, low=-Infinity, high=Infinity, clear=true
    for(let i=0;i<this.n;i++) {
      const a=this.a[i], b=this.b[i], top=this.top[i]
      let far=this.d[i]-d
      if(far<3) {clear=false;far=3}
      const r=top<0 ? 0 : reach, f=top<0 ? 0 : foot
      left=Math.max(left,a+r-wide*far)
      right=Math.min(right,a-r+wide*far)
      high=Math.min(high,b-f+down*far)
      low=Math.max(low,b-up*far)
      if(top<0) continue
      far=Math.max(3,far-top*sin)
      left=Math.max(left,a-side*far)
      right=Math.min(right,a+side*far)
      low=Math.max(low,b+top*cos-mark*far)
    }
    this.left=left;this.right=right;this.low=low;this.high=high
    return clear && left<=right && low<=high
  }
  /** The nearest distance from which it all fits, no nearer than `near` and no farther than `far`. */
  closest(far:number,near:number,tan:number,aspect:number,margin:number,below=margin) {
    if(near<=far) return far
    if(this.within(near,tan,aspect,margin,below)) return near
    let out=far, into=near
    for(let i=0;i<22;i++) {
      const mid=(out+into)/2
      if(this.within(mid,tan,aspect,margin,below)) out=mid
      else into=mid
    }
    return out
  }
}

type Out={x:number,y:number,z:number,set(x:number,y:number,z:number):unknown}

/** A number that goes softly off and softly to its goal, and never past it. */
class Glide {
  at=0
  private speed=0
  put(at:number) {this.at=at;this.speed=0}
  to(goal:number,rate:number,dt:number) {
    const far=this.at-goal, j=this.speed+rate*far, e=Math.exp(-rate*dt)
    this.at=goal+(far+j*dt)*e
    this.speed=(this.speed-rate*j*dt)*e
  }
  /** Inside these bounds, whatever the softness says. */
  hold(low:number,high:number) {
    if(low>high) {this.put((low+high)/2);return}
    if(this.at<low) {this.at=low;this.speed=Math.max(0,this.speed)}
    else if(this.at>high) {this.at=high;this.speed=Math.min(0,this.speed)}
  }
}
type Spot={x:number,y:number,z:number}

/** The ground a round is on, as the lens sees it: how far cars get from the middle, and where they are high up. */
export type Deck={radius:number,high:readonly Spot[]}
export const ringDeck:Deck={radius:arenaRadius,high:[]}
/** The crate town: out to the tyres in its corners, and once round the loop. */
export function townDeck({plan}:TownField):Deck {
  const {loop}=plan, ux=Math.sin(loop.yaw), uz=Math.cos(loop.yaw), top=2*loop.r
  return {radius:plan.apothem/Math.cos(Math.PI/8)-1,
    high:[0,.5,1].map(q=>({x:loop.x+ux*loop.length*q,y:top,z:loop.z+uz*loop.length*q}))}
}

/**
 * One lens for any number of cars. It looks one way the whole round, 40 degrees
 * down, comes in to twelve metres when the cars are together, widens fast when
 * they part and never goes past the whole ring. Every car that was kept and
 * its numeral lie inside 86 % of every picture.
 */
export class GroupLens {
  private readonly a=new Glide()
  private readonly b=new Glide()
  private readonly d=new Glide()
  private set=false
  private readonly all=new Fit()
  private readonly wish=new Fit()
  private readonly rim=new Fit()
  private aspect=0
  private tan=0
  private readonly home={d:0,b:0}
  private readonly sofa={d:0,b:0}
  private readonly fx:number
  private readonly fz:number
  constructor(readonly azimuth=0,private readonly deck:Deck=ringDeck,private readonly fov=55) {
    this.fx=Math.sin(azimuth)
    this.fz=-Math.cos(azimuth)
  }
  /** Metres from the lens to the deck along its middle. */
  get range() { return (this.b.at*cos-this.d.at*sin)/sin }
  /** Metres behind the middle of the deck, the way it looks. */
  get back() { return -this.d.at }
  /** The farthest back it ever goes: the whole ring, with a car and its numeral anywhere on the rim. */
  get farthest() { return -this.home.d }

  clear() { this.all.clear();this.wish.clear() }
  /** A car with a hand on it: in every picture. */
  keep(x:number,y:number,z:number,top:number) {
    this.all.add(x,y,z,top,this.fx,this.fz)
    this.wish.add(x,y,z,top,this.fx,this.fz)
  }
  /** Where something is about to be: the lens makes room for it in good time. */
  expect(x:number,y:number,z:number,top:number) { this.wish.add(x,y,z,top,this.fx,this.fz) }

  private measure(aspect:number) {
    if(aspect===this.aspect) return
    this.aspect=aspect
    this.tan=Math.tan(lensFov(this.fov,aspect)*Math.PI/360)
    const {rim,deck}=this, far=-1000
    const ring=(more:number,top:number)=>{
      const radius=deck.radius+more
      rim.clear()
      for(let i=0;i<72;i++) rim.add(Math.sin(i*Math.PI/36)*radius,0,Math.cos(i*Math.PI/36)*radius,top,this.fx,this.fz)
      for(const p of deck.high) rim.add(p.x,p.y,p.z,top,this.fx,this.fz)
    }
    const {tan,home,sofa}=this
    ring(0,3.6)
    home.d=rim.closest(far,0,tan,aspect,hard)
    rim.within(home.d,tan,aspect,hard)
    home.b=(rim.low+rim.high)/2
    // While people sit down the ring stands higher, clear of the key at the foot
    // of the glass, and the numbers at the far gates have air above them.
    ring(-2,3.6)
    sofa.d=rim.closest(far,0,tan,aspect,.92,.66)
    ring(1,-1)
    sofa.d=Math.min(sofa.d,rim.closest(far,0,tan,aspect,.95,.66))
    rim.within(sofa.d,tan,aspect,.95,.66)
    const foot=rim.high
    ring(-2,3.6)
    rim.within(sofa.d,tan,aspect,.92,.66)
    sofa.b=(rim.low+Math.min(foot,rim.high))/2
  }

  /** Straight to the picture of the empty ring. */
  sit(aspect:number,eye:Out,target:Out) {
    this.measure(aspect)
    this.a.put(0)
    this.d.put(this.sofa.d)
    this.b.put(this.sofa.b)
    this.set=true
    this.write(eye,target)
  }

  frame(dt:number,aspect:number,eye:Out,target:Out) {
    this.measure(aspect)
    const {all,wish,tan,home,a,b,d}=this
    if(!this.set) {d.put(home.d);b.put(home.b);a.put(0);this.set=true}
    const goal=wish.closest(home.d,wish.depth-nearest,tan,aspect,comfortable)
    const most=Math.min(home.d,d.at)
    d.to(goal,goal<d.at ? pace.back : pace.near,dt)
    d.hold(most,Math.max(home.d,all.closest(home.d,all.depth-nearest,tan,aspect,hard)))
    wish.within(d.at,tan,aspect,comfortable)
    a.to((wish.left+wish.right)/2,pace.over,dt)
    b.to((wish.low+wish.high)/2,pace.over,dt)
    // Whatever the softness says, nobody leaves the picture.
    all.within(d.at,tan,aspect,hard)
    a.hold(all.left,all.right)
    b.hold(all.low,all.high)
    this.write(eye,target)
  }
  private write(eye:Out,target:Out) {
    const {fx,fz}=this, a=this.a.at, b=this.b.at, d=this.d.at, ahead=b*sin+d*cos
    const x=-fz*a+fx*ahead, y=b*cos-d*sin, z=fx*a+fz*ahead, range=y/sin
    eye.set(x,y,z)
    target.set(x+fx*cos*range,0,z+fz*cos*range)
  }
}

/** The way to a place and a heading, in two arcs and a straight, like a car. */
type Way={x:number,z:number,turn:number,r:number,first:1|-1,last:1|-1,t:number,p:number,q:number,length:number}
const tau=2*Math.PI, round=(a:number)=>a-tau*Math.floor(a/tau)
export function ways(x:number,z:number,yaw:number,tx:number,tz:number,tyaw:number,r:number):Way[] {
  const from=yaw-Math.PI/2, to=tyaw-Math.PI/2, line=Math.atan2(tz-z,tx-x), d=Math.hypot(tx-x,tz-z)/r
  const a=from-line, b=to-line, sa=Math.sin(a), sb=Math.sin(b), ca=Math.cos(a), cb=Math.cos(b), c=Math.cos(a-b)
  const found:Way[]=[]
  const add=(first:1|-1,last:1|-1,square:number,t:(p:number)=>[number,number])=>{
    if(square<0) return
    const p=Math.sqrt(square), [u,v]=t(p), s=round(u), q=round(v)
    found.push({x,z,turn:from,r,first,last,t:s,p,q,length:(s+p+q)*r})
  }
  add(1,1,2+d*d-2*c+2*d*(sa-sb),()=>{const k=Math.atan2(cb-ca,d+sa-sb);return [k-a,b-k]})
  add(-1,-1,2+d*d-2*c+2*d*(sb-sa),()=>{const k=Math.atan2(ca-cb,d-sa+sb);return [a-k,k-b]})
  add(1,-1,d*d-2+2*c+2*d*(sa+sb),p=>{const k=Math.atan2(-ca-cb,d+sa+sb)-Math.atan2(-2,p);return [k-a,k-b]})
  add(-1,1,d*d-2+2*c-2*d*(sa+sb),p=>{const k=Math.atan2(ca+cb,d-sa-sb)-Math.atan2(2,p);return [a-k,b-k]})
  return found
}
export function along(way:Way,metres:number,out:{x:number,z:number,yaw:number,steer:number}) {
  let left=Math.max(0,metres/way.r), x=0, z=0, h=way.turn
  out.steer=0
  for(let i=0;i<3 && left>0;i++) {
    const s=Math.min(left,i===0 ? way.t : i===1 ? way.p : way.q+1e-9), k=i===0 ? way.first : i===1 ? 0 : way.last
    if(k) {
      x+=k*(Math.sin(h+k*s)-Math.sin(h))
      z-=k*(Math.cos(h+k*s)-Math.cos(h))
      h+=k*s
    } else {x+=s*Math.cos(h);z+=s*Math.sin(h)}
    left-=s
    out.steer=k
  }
  out.x=way.x+x*way.r
  out.z=way.z+z*way.r
  out.yaw=wrapHeading(h+Math.PI/2)
}
const rollTime=3

type Pose={x:number,z:number,yaw:number}
type Place=Pose&{slot:number,speed:number}
type Trail=Pose&{steer:number}
/**
 * One car's way to its place at the end: how fast it comes, how long it brakes,
 * when it goes on and how long that takes. back: so many metres it backs out
 * first, while it waits; stand: so long it lets somebody by before that.
 */
export type Rolling={slot:number,length:number,speed:number,brake:number,time:number,wait:number,back:number,stand:number,at(metres:number,out:Trail):void}
const rolling=(p:Place,length:number,at:Rolling['at'],time=rollTime,brake=1.2,wait=0,back=0,stand=0):Rolling=>{
  const speed=Math.max(0,p.speed)
  return {slot:p.slot,length,at,time,wait,back,stand,speed,brake:Math.min(brake,2.4*length/Math.max(.1,speed))}
}
/** Where a car is so many seconds into its roll; returns the metres behind it. It runs out softly while it sets off again. */
export function rolled({length,speed,brake,time,wait,back,stand,at}:Rolling,seconds:number,out:Trail) {
  const go=smooth(Math.max(0,Math.min(1,(seconds-wait)/time)))
  if(back) {
    const metres=seconds<wait ? back*smooth(Math.max(0,(seconds-stand)/(wait-stand))) : back+length*go
    // Under zero it is still backing out; from zero on it is on its way.
    at(seconds<wait ? Math.min(-metres,-1e-9) : length*go,out)
    return metres
  }
  const off=speed*brake/3, left=1-Math.min(1,Math.max(0,seconds)/Math.max(1e-6,brake)), metres=off*(1-left*left*left)+(length-off)*go
  at(metres,out)
  return metres
}
/** A body as a rounded bar: from its middle to where the ends begin to round, and half its width. */
export type Body={step:number,r:number}
export const carBody:Body={step:1.3,r:1.05}, toyBody:Body={step:.6,r:.75}
/** From a point to a bar's middle line, squared. The bar lies about the origin; ax, az: half of it. */
function off2(x:number,z:number,ax:number,az:number) {
  const q=Math.max(-1,Math.min(1,(x*ax+z*az)/(ax*ax+az*az)))
  return (x-q*ax)**2+(z-q*az)**2
}
/** The same between two such lines; dx, dz: from the second middle to the first. */
function apart2(dx:number,dz:number,ax:number,az:number,bx:number,bz:number) {
  const turn=ax*bz-az*bx
  // Do they cross?
  if(Math.abs(turn)>1e-9 && Math.abs(dx*bz-dz*bx)<=Math.abs(turn) && Math.abs(dx*az-dz*ax)<=Math.abs(turn)) return 0
  return Math.min(off2(dx+ax,dz+az,bx,bz),off2(dx-ax,dz-az,bx,bz),off2(bx-dx,bz-dz,ax,az),off2(-bx-dx,-bz-dz,ax,az))
}
/** Metres of air between two bodies; under zero they are in each other. */
export function air(a:Pose,b:Pose,{step,r}:Body) {
  return Math.sqrt(apart2(a.x-b.x,a.z-b.z,Math.sin(a.yaw)*step,-Math.cos(a.yaw)*step,Math.sin(b.yaw)*step,-Math.cos(b.yaw)*step))-2*r
}

/** When the whole end is looked at, to see who meets whom: closely, until the cars are slow. */
const beats=[...Array.from({length:105},(_,i)=>i/30),...Array.from({length:32},(_,i)=>3.5+i/15)]
/** Where a car is at each of these moments: x, z and the way it points. */
type Track=Float64Array
const draft=new Float64Array(4*beats.length)
/** How long a car whose way is not known yet is taken to stand, and how often the search begins anew. */
export const search={stands:.6,rounds:5}
/**
 * The least air on this way to everybody whose way is known, or undefined as
 * soon as it is under `floor`. Two that stand closer than `want` when the round
 * is over never come closer still, and once they are apart they stay apart.
 * beside: cars close by whose way is not known yet. They stand where they are for
 * a moment, so nobody sets off into them.
 */
function meet(r:Rolling,tracks:readonly Track[],body:Body,want:number,floor:number,beside:readonly Track[]=[],inside?:(x:number,z:number)=>boolean) {
  const {step,r:wide}=body, reach=(2*(step+wide)+want)**2, begin:number[]=[]
  const known=tracks.length
  let near=want
  for(let i=0,at=0;i<beats.length;i++,at+=4) {
    rolled(r,beats[i],spot)
    if(inside && !inside(spot.x,spot.z)) return undefined
    const x=draft[at]=spot.x, z=draft[at+1]=spot.z, ax=draft[at+2]=Math.sin(spot.yaw)*step, az=draft[at+3]=-Math.cos(spot.yaw)*step
    for(let k=0,all=beats[i]<search.stands ? known+beside.length : known;k<all;k++) {
      const o=k<known ? tracks[k] : beside[k-known], dx=x-o[at], dz=z-o[at+1]
      let gap=want
      if(dx*dx+dz*dz<reach) {
        gap=Math.min(want,Math.sqrt(apart2(dx,dz,ax,az,o[at+2],o[at+3]))-2*wide)
      }
      if(!i) begin[k]=gap<want ? want-gap+slack : 0
      else if(gap>=want) begin[k]=0
      near=Math.min(near,gap+begin[k])
      if(near<floor) return undefined
    }
  }
  return near
}
const spot:Trail={x:0,z:0,yaw:0,steer:0}
/** Two that stood side by side may swing this much closer as they part. */
const slack=.05
/** The least air between two ways that are both known, by the same rule. */
function between(a:Track,b:Track,{r:wide}:Body,want:number) {
  let near=want, begin=0
  for(let at=0;at<a.length;at+=4) {
    const gap=Math.min(want,Math.sqrt(apart2(a[at]-b[at],a[at+1]-b[at+1],a[at+2],a[at+3],b[at+2],b[at+3]))-2*wide)
    if(!at) begin=gap<want ? want-gap+slack : 0
    else if(gap>=want) begin=0
    near=Math.min(near,gap+begin)
  }
  return near
}
/** For each car the others close to it, as they stand when the round is over. */
function neighbours(field:readonly Place[],body:Body,want:number) {
  const still=field.map(p=>{
    const track=new Float64Array(4*beats.length), sx=Math.sin(p.yaw)*body.step, sz=-Math.cos(p.yaw)*body.step
    for(let i=0;i<track.length;i+=4) {track[i]=p.x;track[i+1]=p.z;track[i+2]=sx;track[i+3]=sz}
    return track
  })
  return (p:Place,known:(slot:number)=>boolean)=>
    field.filter(o=>o.slot!==p.slot && !known(o.slot) && air(p,o,body)<want+1.5).map(o=>still[o.slot])
}

/**
 * Everybody has a way, but some still come near each other: whoever is worst off
 * looks again, now that all ways are known, and when it finds none alone, the
 * two look together. Returns the least air that is left.
 */
function mend(slots:readonly number[],ways:Rolling[],paths:Track[],body:Body,free:number,offers:(slot:number)=>Iterable<Rolling>,inside?:(slot:number)=>(x:number,z:number)=>boolean) {
  const gaps=paths.map(a=>paths.map(b=>a===b ? free : between(a,b,body,free))), least=(slot:number)=>Math.min(...gaps[slot])
  type Taken={pick:Rolling,path:Track}
  const others=(...but:number[])=>paths.filter((_,s)=>!but.includes(s))
  /** The way with the most air, if it has more than now. */
  const best=(slot:number,known:readonly Track[],now:number)=>{
    let near=now, taken:Taken|undefined
    for(const pick of offers(slot)) {
      const air=meet(pick,known,body,free,near,[],inside?.(slot))
      if(air===undefined || air<=near) continue
      near=air;taken={pick,path:draft.slice()}
      if(near>=free) break
    }
    return taken
  }
  /** Some ways that are all free, and not all alike. */
  const some=(slot:number,known:readonly Track[])=>{
    const found:Taken[]=[], kinds=new Set<number>()
    for(const pick of offers(slot)) {
      const kind=pick.back*1000+pick.wait*10+pick.brake
      if(kinds.has(kind) || meet(pick,known,body,free,free-1e-6,[],inside?.(slot))===undefined) continue
      kinds.add(kind)
      if(found.push({pick,path:draft.slice()})>5) break
    }
    return found
  }
  const take=(slot:number,{pick,path}:Taken)=>{
    ways[slot]=pick;paths[slot]=path
    paths.forEach((other,s)=>{if(s!==slot) gaps[slot][s]=gaps[s][slot]=between(path,other,body,free)})
  }
  const together=(slot:number)=>{
    for(const o of slots) if(o!==slot && gaps[slot][o]<free) for(const [a,b] of [[slot,o],[o,slot]]) {
      const rest=others(a,b)
      for(const first of some(a,rest)) {
        const second=best(b,[...rest,first.path],Math.min(least(slot),least(o)))
        if(second) {take(a,first);take(b,second);return true}
      }
    }
    return false
  }
  const stuck=new Set<number>()
  for(let turn=0;turn<14;turn++) {
    const slot=slots.filter(s=>!stuck.has(s) && least(s)<free).sort((a,b)=>least(a)-least(b))[0]
    if(slot===undefined) break
    const alone=best(slot,others(slot),least(slot))
    if(alone) take(slot,alone)
    else if(!together(slot)) {stuck.add(slot);continue}
    stuck.clear()
  }
  return Math.min(...slots.map(least))
}

/**
 * The places of a row that faces the lens: the best in the middle and half a
 * car in front. off: metres from the middle of the deck towards the lens.
 */
function stands(field:readonly Place[],best:readonly number[],azimuth:number,space:number,front:number,off:number) {
  const across=(p:Place)=>p.x*Math.cos(azimuth)+p.z*Math.sin(azimuth)
  const others=best.slice(1).sort((a,b)=>across(field[a])-across(field[b])), left=Math.floor(others.length/2)
  // An even row has two middles: the best takes the one with fewer beside it on its own side.
  const order=[...others.slice(0,left),best[0],...others.slice(left)], goals=new Map<number,Pose>()
  order.forEach((slot,i)=>{
    const s=(i-(order.length-1)/2)*space, near=off+(slot===best[0]&&order.length>1 ? front : 0)
    goals.set(slot,{x:s*Math.cos(azimuth)-near*Math.sin(azimuth),z:s*Math.sin(azimuth)+near*Math.cos(azimuth),yaw:azimuth+Math.PI})
  })
  return goals
}

/** The air a car keeps from every other on its way: its own width. */
export const width=1.9
/**
 * How a car may go: how long it brakes, how long it takes, how long it lets
 * others by, and what that is worth in metres of a longer way. The plain way
 * comes first; a car in a heap stands still at once, or backs out.
 */
const manners=[[1.2,3,0,0],[.5,3,0,7],[1.2,2.5,0,9],[.5,3.6,0,10],[.5,2.8,.5,14],[.5,2.7,1,20],[.004,2.8,.3,24],[.004,2.7,.7,28],[.004,2.7,1.2,34],[.004,2.7,1.8,42],[.004,2.7,2.5,52]] as const
const backing=[[3.5,.9,0],[5.5,1.2,0],[1.8,.7,0],[3.5,2,0],[7,1.6,0],[3.5,1.9,.9],[5.5,2.6,1.2]] as const
/** back: metres it backs out before its way begins; under zero it goes that far straight on first. */
type Choice={way:Way,brake:number,time:number,wait:number,back:number,stand:number,cost:number}
/**
 * Where everybody goes at the end of a round in the ring: the seats' cars to a
 * row in the middle, the rest out of their way. best: the slots from the best
 * placed down. Of all the ways a car can take, each gets the shortest on which
 * it comes near nobody; whoever finds none chooses before the others.
 */
export function endRow(field:readonly Place[],best:readonly number[],azimuth=0):Rolling[] {
  const goals=stands(field,best,azimuth,5.9,1.6,0), slots=[...best,...field.map(p=>p.slot).filter(s=>!best.includes(s))]
  const choices=field.map(p=>{
    const goal=goals.get(p.slot), list:Choice[]=[], from=Math.hypot(p.x,p.z)>8 ? Math.atan2(p.x,p.z) : p.slot*tau/field.length
    // Nobody's car drives out to the rim and stops there, or a little beside it.
    const ends=goal ? [goal] : [0,.35,-.35,.7,-.7,1.2,-1.2].map(side=>({x:Math.sin(from+side)*62,z:Math.cos(from+side)*62,yaw:wrapHeading(Math.PI-from-side)}))
    const to=(back:number)=>{
      const x=p.x-Math.sin(p.yaw)*back, z=p.z+Math.cos(p.yaw)*back
      return ends.flatMap((end,i)=>(goal ? [8,12,6,17,5] : [8,14,5]).flatMap(r=>ways(x,z,p.yaw,end.x,end.z,end.yaw,r).map(way=>({way,cost:way.length+10*Math.ceil(i/2)}))))
        .sort((a,b)=>a.cost-b.cost).slice(0,goal ? 12 : 14)
    }
    for(const {way,cost} of to(0)) for(const [brake,time,wait,worth] of manners)
      list.push({way,brake,time,wait,back:0,stand:0,cost:cost+worth+4*Math.max(0,way.length/time-22)})
    // Out of a heap: straight on until the tail is free, or back, or, for nobody's car, not at all.
    if(field.some(o=>o!==p && air(p,o,carBody)<width+1.5)) {
      for(const on of [4,8]) for(const {way,cost} of to(-on)) for(const [brake,time,wait,worth] of manners)
        list.push({way,brake,time,wait,back:-on,stand:0,cost:cost+on+8+worth+4*Math.max(0,(way.length+on)/time-22)})
      if(!goal) list.push({way:{x:p.x,z:p.z,turn:p.yaw-Math.PI/2,r:1,first:1,last:1,t:0,p:0,q:0,length:0},brake:.004,time:1,wait:0,back:0,stand:0,cost:Math.hypot(p.x,p.z)>13 ? 95 : 170})
    }
    for(const [back,wait,stand] of backing) for(const {way,cost} of to(back))
      list.push({way,brake:.004,time:2.7,wait,back,stand,cost:cost+34+10*wait+4*Math.max(0,way.length/2.7-22)})
    return list.sort((a,b)=>a.cost-b.cost)
  })
  const go=(p:Place,{way,brake,time,wait,back,stand}:Choice)=>{
    const {x,z,yaw}=p, on=Math.max(0,-back)
    return rolling(p,way.length+on,back ? (m,out)=>{
      if(m>=on) {along(way,m-on,out);return}
      out.x=x+Math.sin(yaw)*m;out.z=z-Math.cos(yaw)*m;out.yaw=yaw;out.steer=0
    } : (m,out)=>along(way,m,out),time,brake,wait,Math.max(0,back),stand)
  }
  const late=field.map(()=>0), close=neighbours(field,carBody,width), free=width+.06
  const rims=field.map(p=>{
    const rim=Math.max(arenaRadius-2,Math.hypot(p.x,p.z)+1)
    return (x:number,z:number)=>x*x+z*z<rim*rim
  })
  const offers=function*(slot:number) {for(const choice of choices[slot]) yield go(field[slot],choice)}
  let found:Rolling[]=[], most=-Infinity
  for(let round=0;round<search.rounds;round++) {
    const ways:Rolling[]=[], paths:Track[]=[], known:Track[]=[], set=new Set<number>()
    let clean=true
    for(const slot of slots) {
      const beside=close(field[slot],other=>set.has(other))
      let pick:Rolling|undefined, path=draft, near=-1e9
      // The first of its ways that comes near nobody, or else the best.
      for(const next of offers(slot)) {
        const air=meet(next,known,carBody,free,near,beside,rims[slot])
        if(air===undefined || air<=near) continue
        near=air;pick=next
        path=draft.slice()
        if(near>=free) break
      }
      if(!pick) {
        pick=go(field[slot],choices[slot][0])
        meet(pick,[],carBody,0,-Infinity)
        path=draft.slice()
      }
      if(near<free) {late[slot]++;clean=false}
      ways[slot]=pick
      known.push(paths[slot]=path)
      set.add(slot)
    }
    const worst=clean ? free : mend(slots,ways,paths,carBody,free,offers,slot=>rims[slot])
    if(worst>most) {most=worst;found=slots.map(slot=>ways[slot])}
    if(worst>=free) break
    // Who found no free way chooses first the next time.
    slots.sort((a,b)=>late[b]-late[a])
  }
  return found
}

type Point={x:number,z:number}
type Disc=Point&{r:number}
/**
 * The ways about the crate town, in squares of a metre: over open ground, over
 * raised ground only when it is much shorter, and never through a wall unless
 * a car already stands in one.
 */
export class TownWays {
  private readonly half:number
  private readonly n:number
  private readonly dear:Uint8Array
  /** The same with everybody to be avoided in it, for one search. */
  private readonly now:Uint16Array
  private readonly spent:Float64Array
  private readonly from:Int32Array
  private readonly heap:number[]=[]
  private readonly keys:number[]=[]
  constructor(readonly town:TownField) {
    const {world,plan}=town, half=this.half=Math.ceil(plan.apothem), n=this.n=2*half+1
    this.dear=new Uint8Array(n*n)
    this.now=new Uint16Array(n*n)
    this.spent=new Float64Array(n*n)
    this.from=new Int32Array(n*n)
    for(let i=0;i<n*n;i++) {
      const x=i%n-half, z=Math.floor(i/n)-half
      this.dear[i]=world.open(x,z,1.5) ? 1 : world.open(x,z,.95) ? 3 : world.free(x,z,.95) ? 9 : 90
    }
  }
  /** What a metre costs here: 1 on open ground. */
  private price(x:number,z:number,avoid:readonly Disc[]) {
    const {half,n,dear}=this, i=Math.round(x)+half, k=Math.round(z)+half
    let price=i<0||k<0||i>=n||k>=n ? 90 : dear[k*n+i]
    for(const o of avoid) if((o.x-x)**2+(o.z-z)**2<o.r*o.r) price+=20
    return price
  }
  private clear(a:Point,b:Point,avoid:readonly Disc[]) {
    const steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*2)
    for(let i=0;i<=steps;i++) if(this.price(a.x+(b.x-a.x)*i/steps,a.z+(b.z-a.z)*i/steps,avoid)>1) return false
    return true
  }
  open(x:number,z:number) { return this.price(x,z,[])<=3 }
  private push(key:number,cell:number) {
    const {keys,heap}=this
    let i=keys.length
    keys.push(key);heap.push(cell)
    while(i>0) {
      const up=(i-1)>>1
      if(keys[up]<=key) break
      keys[i]=keys[up];heap[i]=heap[up]
      i=up
    }
    keys[i]=key;heap[i]=cell
  }
  private pop() {
    const {keys,heap}=this, top=heap[0], key=keys.pop()!, cell=heap.pop()!, n=keys.length
    if(n) {
      let i=0
      for(;;) {
        let next=2*i+1
        if(next>=n) break
        if(next+1<n && keys[next+1]<keys[next]) next++
        if(keys[next]>=key) break
        keys[i]=keys[next];heap[i]=heap[next]
        i=next
      }
      keys[i]=key;heap[i]=cell
    }
    return top
  }
  /** The corners of the cheapest way from here to there. */
  route(a:Point,b:Point,avoid:readonly Disc[]):Point[] {
    const {half,n,spent,from,now}=this, clamp=(v:number)=>Math.max(0,Math.min(n-1,Math.round(v)+half))
    const start=clamp(a.z)*n+clamp(a.x), goal=clamp(b.z)*n+clamp(b.x), gx=goal%n, gz=Math.floor(goal/n)
    now.set(this.dear)
    for(const o of avoid) for(let k=clamp(o.z-o.r);k<=clamp(o.z+o.r);k++) for(let i=clamp(o.x-o.r);i<=clamp(o.x+o.r);i++)
      if((o.x-i+half)**2+(o.z-k+half)**2<o.r*o.r) now[k*n+i]+=20
    spent.fill(Infinity)
    this.heap.length=this.keys.length=0
    spent[start]=0;from[start]=-1
    this.push(0,start)
    while(this.heap.length) {
      const i=this.pop(), x=i%n, z=Math.floor(i/n)
      if(i===goal) break
      const here=spent[i], price=now[i]
      for(let dz=-1;dz<=1;dz++) for(let dx=-1;dx<=1;dx++) if(dx||dz) {
        const u=x+dx, v=z+dz
        if(u<0||v<0||u>=n||v>=n) continue
        const next=v*n+u, cost=here+(dx&&dz ? Math.SQRT2 : 1)*(price+now[next])/2
        if(cost>=spent[next]-1e-9) continue
        spent[next]=cost;from[next]=i
        const ax=Math.abs(u-gx), az=Math.abs(v-gz)
        this.push(cost+Math.max(ax,az)+(Math.SQRT2-1)*Math.min(ax,az),next)
      }
    }
    const cells:Point[]=[]
    for(let i=goal;i>=0;i=from[i]) cells.push({x:i%n-half,z:Math.floor(i/n)-half})
    cells.reverse()
    cells[0]={x:a.x,z:a.z}
    if(cells.length>1) cells[cells.length-1]={x:b.x,z:b.z}
    else cells.push({x:b.x,z:b.z})
    // Straight over open ground.
    const corners=[cells[0]]
    for(let i=0;i<cells.length-1;) {
      let k=i+1
      while(k+1<cells.length && this.clear(cells[i],cells[k+1],avoid)) k++
      corners.push(cells[k])
      i=k
    }
    return corners
  }
}

/** Corners into a line a car can take: points at even steps, the corners rounded. */
function rounded(corners:readonly Point[]) {
  const even=(list:readonly Point[],step:number)=>{
    let length=0
    for(let i=1;i<list.length;i++) length+=Math.hypot(list[i].x-list[i-1].x,list[i].z-list[i-1].z)
    const n=Math.max(1,Math.round(length/step)), out:Point[]=[{...list[0]}]
    let i=1, done=0
    for(let k=1;k<n;k++) {
      const want=length*k/n
      let leg=Math.hypot(list[i].x-list[i-1].x,list[i].z-list[i-1].z)
      while(done+leg<want && i<list.length-1) {done+=leg;i++;leg=Math.hypot(list[i].x-list[i-1].x,list[i].z-list[i-1].z)}
      const q=leg>0 ? Math.min(1,(want-done)/leg) : 0
      out.push({x:list[i-1].x+(list[i].x-list[i-1].x)*q,z:list[i-1].z+(list[i].z-list[i-1].z)*q})
    }
    out.push({...list[list.length-1]})
    return {out,length}
  }
  const {out}=even(corners,.5)
  for(let pass=0;pass<14;pass++) {
    let px=out[0].x, pz=out[0].z
    for(let i=1;i<out.length-1;i++) {
      const p=out[i], x=p.x, z=p.z
      p.x=(px+2*x+out[i+1].x)/4;p.z=(pz+2*z+out[i+1].z)/4
      px=x;pz=z
    }
  }
  return even(out,.5)
}

/** The air between two soapbox cars on their way, and how a car lets others by: slower, later, or standing still at once. */
export const toyWidth=1.1
const townManners=[[1,0,1.2,0],[1.2,0,.5,0],[.85,0,1.2,0],[1.45,0,.5,0],[1.3,0,.004,0],[1,.3,.004,0],[1,.7,.004,0],[.85,1.2,.004,0],[.85,1.8,.004,0],[.85,2.4,.004,0],[.9,.7,.004,1.6],[.9,1,.004,3]] as const
/**
 * The same in the crate town: the row stands before the castle. Nobody's car
 * just rolls to a stand, or makes room when it is in the way. A seat's car takes
 * the shortest way round everything, slides into its place and turns to the
 * lens. Crates give way.
 */
export function castleRow(about:TownWays,field:readonly Place[],best:readonly number[],azimuth=0):Rolling[] {
  const goals=stands(field,best,azimuth,3.9,1.4,20.5), free=toyWidth+.06, late=field.map(()=>0)
  const clear=(x:number,z:number)=>{
    let near=Infinity
    for(const g of goals.values()) near=Math.min(near,Math.hypot(g.x-x,g.z-z))
    return near
  }
  /** On from where it is, the way it goes, then to the place; yaw: how it stands there, or as it comes. */
  const drive=(p:Place,to:Point,yaw:number|undefined,avoid:readonly Disc[],on=1)=>{
    const run=Math.min(3.5,Math.max(0,p.speed)*.22)*on, off={x:p.x+Math.sin(p.yaw)*run,z:p.z-Math.cos(p.yaw)*run}
    const open=run>.5 && about.open(off.x,off.z) && Math.hypot(to.x-p.x,to.z-p.z)>6
    const corners=about.route(open ? off : p,to,avoid)
    if(open) corners.unshift({x:p.x,z:p.z})
    const {out:line,length}=rounded(corners), last=line.length-1, h=length/Math.max(1,last)
    const tangent=(i:number)=>{
      const a=line[Math.max(0,i-1)], b=line[Math.min(last,i+1)], dx=b.x-a.x, dz=b.z-a.z
      return length<.3 || Math.hypot(dx,dz)<1e-6 ? p.yaw : Math.atan2(dx,-dz)
    }
    const turn=yaw===undefined ? 0 : wrapHeading(yaw-tangent(last)), lead=Math.min(6,length*.6)
    // Whoever has to go another way than it looks slides round, and never jumps.
    const begin=wrapHeading(p.yaw-tangent(0)), swing=Math.min(4,length*.4)
    const time=Math.max(1.6,Math.min(4.6,Math.max(length>4 ? rollTime : 1.6,length/13)))
    return rolling(p,length,(metres,out)=>{
      const f=h>0 ? Math.min(last,Math.max(0,metres/h)) : last, i=Math.min(last-1,Math.floor(f)), q=f-i
      if(last<1) {out.x=p.x;out.z=p.z;out.yaw=yaw??p.yaw;out.steer=0;return}
      if(metres<0) {out.x=p.x+Math.sin(p.yaw)*metres;out.z=p.z-Math.cos(p.yaw)*metres;out.yaw=p.yaw;out.steer=0;return}
      out.x=line[i].x+(line[i+1].x-line[i].x)*q
      out.z=line[i].z+(line[i+1].z-line[i].z)*q
      const a=tangent(i), bend=wrapHeading(tangent(i+1)-a)
      out.steer=h>0 ? Math.max(-1,Math.min(1,bend/h*4)) : 0
      out.yaw=wrapHeading(a+bend*q+turn*(lead>0 ? smooth(Math.max(0,Math.min(1,(metres-length+lead)/lead))) : 1)+
        (swing>0 ? begin*(1-smooth(Math.min(1,metres/swing))) : 0))
    },time)
  }
  // Nobody's cars first: the rest go round them.
  const slots=[...field.map(p=>p.slot).filter(s=>!goals.has(s)),...best], close=neighbours(field,toyBody,toyWidth)
  const paced=(way:Rolling)=>townManners.filter(([,,,back])=>!back || rear[way.slot]>=back).map(([slow,wait,brake,back])=>
    ({...way,time:Math.min(4.9-wait,way.time*slow),wait,brake:Math.min(way.brake,brake),back,length:way.length+back,
      at:back ? (metres:number,out:Trail)=>way.at(metres<0 ? metres : metres-back,out) : way.at}))
  /** So far a car can back out before it meets a wall. */
  const rear=field.map(p=>[1.6,3].filter(m=>about.open(p.x-Math.sin(p.yaw)*m,p.z+Math.cos(p.yaw)*m)).pop()??0)
  let found:Rolling[]=[], most=-Infinity
  for(let round=0;round<5;round++) {
    const chosen:Rolling[]=[], tracks:Track[]=[], still:Disc[]=[], roads:Rolling[][]=field.map(()=>[])
    let worst=Infinity
    for(const slot of slots) {
      const p=field[slot], goal=goals.get(slot), beside=close(p,other=>chosen.some(r=>r.slot===other))
      let pick:Rolling|undefined, path:Track|undefined, near=-Infinity
      /** The first way of going there on which it meets nobody. */
      const go=(way:Rolling)=>{
        roads[p.slot].push(way)
        for(const next of paced(way)) {
          const air=meet(next,tracks,toyBody,free,near,beside)
          if(air===undefined || pick && air<=near) continue
          near=air;pick=next
          path=draft.slice()
          if(near>=free) return true
        }
        return false
      }
      if(!goal) {
        // To a stand where it is going; from where the row will be, to the nearest open place beside it.
        const spots:Point[]=[1,.6,.3,.1,0].map(share=>({x:p.x+Math.sin(p.yaw)*Math.max(0,p.speed)*share,z:p.z-Math.cos(p.yaw)*Math.max(0,p.speed)*share}))
        for(let i=0;i<48;i++) {
          const a=p.yaw+i*tau/16, r=5+3*Math.floor(i/16)
          spots.push({x:p.x+Math.sin(a)*r,z:p.z-Math.cos(a)*r})
        }
        const stay=rolling(p,0,(_,out)=>{out.x=p.x;out.z=p.z;out.yaw=p.yaw;out.steer=0})
        let to:Point=p, tries=0
        // Once two ends of the search went wrong it only stands, and the others go round it.
        if(round<2 || !go(stay)) for(const spot of spots) {
          if(clear(spot.x,spot.z)<4.6 || !about.open(spot.x,spot.z) || still.some(o=>Math.hypot(o.x-spot.x,o.z-spot.z)<4)) continue
          to=spot
          if(go(drive(p,spot,undefined,still)) || ++tries>7) break
        }
        if(round<2) {
          if(near<free) go(stay)
          else roads[slot].push(stay)
        }
        still.push({x:to.x,z:to.z,r:2.6})
      } else {
        const avoid:Disc[]=[...still]
        for(const [other,g] of goals) if(other!==slot) avoid.push({x:g.x,z:g.z,r:2.2})
        for(let round=0;round<4 && !go(drive(p,goal,goal.yaw,avoid)) && path;round++) {
          // Somebody is always in the way there: round it.
          let least=Infinity
          const at={x:0,z:0,r:3.2}
          for(const other of tracks) for(let i=0;i<other.length;i+=4) {
            const far=Math.hypot(path[i]-other[i],path[i+1]-other[i+1])
            if(far<least) {least=far;at.x=other[i];at.z=other[i+1]}
          }
          if(Math.hypot(at.x-p.x,at.z-p.z)<4 || Math.hypot(at.x-goal.x,at.z-goal.z)<3) break
          avoid.push(at)
        }
        if(near<free) for(const about of [avoid,[]]) if(go(drive(p,goal,goal.yaw,about,0))) break
      }
      if(!pick || !path) {
        pick=drive(p,goal ?? p,goal?.yaw,[])
        meet(pick,[],toyBody,0,-Infinity)
        path=draft.slice()
      }
      if(near<free) late[slot]++
      worst=Math.min(worst,near)
      chosen.push(pick)
      tracks.push(path)
    }
    if(worst<free) {
      const ways:Rolling[]=[], paths:Track[]=[]
      chosen.forEach((way,i)=>{ways[way.slot]=way;paths[way.slot]=tracks[i]})
      worst=mend(slots,ways,paths,toyBody,free,slot=>roads[slot].flatMap(paced))
      chosen.splice(0,chosen.length,...ways)
    }
    if(worst>most) {most=worst;found=chosen}
    if(worst>=free) break
    // Who found no free way chooses first the next time.
    slots.sort((a,b)=>late[b]-late[a])
  }
  return found
}

/** How a car is seen from far above at night: its paint so many times brighter, a little light of its own, and its lamps as points. */
export const night={paint:11,lift:.06,glow:1.3}
const nightOf={aurora:1,sunset:.2,rain:.13,day:0} as const
/** A soft round light, once for all lamps of a round. */
function halo() {
  const size=64, pixels=new Uint8Array(size*size*4).fill(255)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const r=Math.hypot(x+.5-size/2,y+.5-size/2)/(size/2), edge=Math.max(0,1-r)
    pixels[(x+y*size)*4+3]=Math.min(255,(Math.exp(-r*r*70)*.95+Math.exp(-r*5.2)*.62)*Math.min(1,edge*4)*255)
  }
  const map=new T.DataTexture(pixels,size,size)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

/**
 * A car's lamps and its paint under the lens of the sofa. Dark until somebody
 * takes the car, whatever the car itself wants to show. From far away a lamp
 * is a point of light one can see, in front of the car and never through it,
 * and at night the paint stands out from the deck. Only colours change.
 */
class Lamps {
  share=1
  /** What stays of a dark lamp, whose glass keeps a little of the sky. */
  private rest=.07
  private readonly colours:{on:T.Color,base:T.Color,left:T.Color,paint:boolean}[]=[]
  private readonly glows:{on:T.Material,base:number,left:number}[]=[]
  private readonly lifts:{on:T.Color,base:T.Color}[]=[]
  /** Front and rear, where they are on the car. */
  private readonly points:{sprite:T.Sprite,ahead:number,high:number,front:boolean}[]=[]
  /** 1 as it comes on, then 0: a lamp that is lit flares up once. */
  private flash=0
  /** From near, 0, to far, 1; and how dark the night is. */
  private far=1
  constructor(private readonly root:T.Object3D,private readonly whole:boolean,private readonly dark:number,stage:T.Object3D,map:T.Texture,seen:Set<T.Material>) {
    const at=new T.Vector3(), sum={front:[0,0,0],rear:[0,0,0]}
    // A soapbox car has no lamps: all of it stands in the dark until it is taken.
    if(whole) this.rest=.3
    root.updateWorldMatrix(true,true)
    root.traverse(o=>{
      const m=(o as T.Mesh).material
      if((o as T.Sprite).isSprite && /^(Headlight|Taillight) glow$/.test(o.name)) {
        root.worldToLocal(o.getWorldPosition(at))
        const s=o.name[0]==='H' ? sum.front : sum.rear
        s[0]-=at.z;s[1]+=at.y;s[2]++
      }
      for(const mat of Array.isArray(m) ? m : m ? [m] : []) {
        if(seen.has(mat)) continue
        seen.add(mat)
        const {color,emissive,emissiveMap}=mat as T.MeshStandardMaterial
        if(/^(Headlight|Taillight|Brake) glow$/.test(o.name) || /^(Headlight|Taillight|Brake) glow$/.test(mat.name)) this.glows.push({on:mat,base:mat.opacity,left:NaN})
        else if(/^(Projectors|Running lamps|Stop lamps|Turn signals|Headlights|Markers|Brake lights)$/.test(mat.name)) this.keep(color,false)
        else if(emissive && color) {
          this.keep(color,true)
          if(!whole && !emissiveMap && !mat.transparent) this.lifts.push({on:emissive,base:emissive.clone()})
        }
      }
    })
    if(whole) return
    for(const front of [true,false]) {
      const [ahead,high,n]=front ? sum.front : sum.rear
      const sprite=new T.Sprite(new T.SpriteMaterial({map,color:front ? 0xd2e6ff : 0xff2a22,transparent:true,opacity:0,
        blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}))
      sprite.name='Arena lamp'
      stage.add(sprite)
      this.points.push({sprite,front,ahead:n ? ahead/n : front ? 2.1 : -2.1,high:n ? high/n : .8})
    }
  }
  private keep(on:T.Color,paint:boolean) { this.colours.push({on,base:on.clone(),left:new T.Color(NaN,NaN,NaN),paint}) }
  lit() { this.flash=1 }
  /** Seen from the lens of the sofa, once it stands where it stands in this frame. */
  shine(eye:T.Vector3,yaw:number,dt:number) {
    this.flash=Math.max(0,this.flash-dt/.7)
    const {root,flash}=this, dx=eye.x-root.position.x, dy=eye.y-root.position.y, dz=eye.z-root.position.z, metres=Math.hypot(dx,dy,dz)
    this.far=smooth(Math.max(0,Math.min(1,(metres-15)/35)))
    const fx=Math.sin(yaw), fz=-Math.cos(yaw), strong=night.glow*this.share*this.far*Math.min(1,.3+.7*this.dark+.7*flash*flash)
    for(const {sprite,ahead,high,front} of this.points) {
      // Seen from its own side; past the car's flank it fades.
      const facing=(fx*dx+fz*dz)/metres*(front ? 1 : -1), seen=smooth(Math.max(0,Math.min(1,(facing+.3)/.55)))
      sprite.visible=root.visible && strong*seen>.004
      if(!sprite.visible) continue
      sprite.material.opacity=strong*seen
      const near=2/metres, size=Math.min(5.2,metres*.056)*(1+.55*flash*flash)
      sprite.position.set(root.position.x+fx*ahead+dx*near,root.position.y+high+dy*near,root.position.z+fz*ahead+dz*near)
      sprite.scale.set(size,size,1)
    }
  }
  /** No lens above it any more. */
  put(share=this.share,strength=1) {
    const boost=this.dark*strength*(.09+.91*this.far*this.far), lamp=this.rest+(1-this.rest)*share
    const paint=(this.whole ? lamp : .7+.3*share)*(1+(night.paint-1)*boost*(this.whole ? .3 : 1))
    for(const c of this.colours) {
      // What the car did not touch still holds what was left here.
      if(!c.on.equals(c.left)) c.base.copy(c.on)
      c.on.copy(c.base).multiplyScalar(!c.paint ? lamp : strength ? paint : 1)
      c.left.copy(c.on)
    }
    for(const g of this.glows) {
      if(g.on.opacity!==g.left) g.base=g.on.opacity
      g.left=g.on.opacity=g.base*share
    }
    const lift=night.lift*boost*(.6+.4*share)
    for(const {on,base} of this.lifts) on.setRGB(base.r+lift*.8,base.g+lift*.9,base.b+lift*1.15)
  }
  /** As the car has it. */
  leave() {
    this.share=1
    this.put(1,0)
    for(const {sprite} of this.points) sprite.visible=false
  }
}

const pedal='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.500V8" stroke="currentColor" stroke-width="3.200" stroke-linecap="round"/><path d="M8.600 6H15.400Q17 6 17.250 7.600L19 19.700Q19.300 22.500 16.500 22.500H7.500Q4.700 22.500 5 19.700L6.750 7.600Q7 6 8.600 6Z" fill="currentColor"/><path d="M9.300 10H14.700M8.900 13.200H15.100M8.500 16.400H15.500M8.100 19.500H15.900" stroke="#fff" stroke-width="1.500" stroke-linecap="round"/></svg>'

/** What lies on the glass: the pedal and a dot for each seat while people sit down, then a number in each corner and the clock. */
class GroupGlass {
  readonly root=document.createElement('div')
  private readonly cap:HTMLElement
  /** One for each seat: it fills when somebody sits down. */
  private readonly dots:HTMLElement[]=[]
  private filled=0
  private readonly clock:HTMLElement
  private readonly tiles:HTMLElement[]=[]
  private readonly shown=Array.from({length:mostSeats},()=>-1)
  private left=-1
  private wait=0
  constructor(hud:HTMLElement,private readonly points:(n:number)=>string) {
    const {root}=this
    root.className='arena-group'
    root.dataset.phase='sit'
    root.innerHTML='<div class="arena-sit"><kbd class="arena-gas">'+pedal+'</kbd><span class="arena-dots" aria-hidden="true">'+
      seatColours.map(c=>'<i style="--seat:'+c+'"></i>').join('')+'</span></div><div class="arena-group-clock">1:30</div>'+
      seatColours.map((c,i)=>'<div class="arena-tile" data-seat="'+(i+1)+'" style="--seat:'+c+'"><b>'+(i+1)+'</b><strong>0</strong></div>').join('')
    this.cap=root.querySelector<HTMLElement>('.arena-gas')!
    this.clock=root.querySelector<HTMLElement>('.arena-group-clock')!
    for(const tile of root.querySelectorAll<HTMLElement>('.arena-tile')) this.tiles.push(tile)
    for(const dot of root.querySelectorAll<HTMLElement>('.arena-dots i')) this.dots.push(dot)
    hud.append(root)
  }
  sit(dt:number,down:boolean,sofa:SeatsMany) {
    this.cap.classList.toggle('down',down)
    let filled=0
    for(let i=0;i<mostSeats;i++) if(sofa.taken(i)) filled|=1<<i
    if(filled!==this.filled) this.dots.forEach((dot,i)=>dot.classList.toggle('on',(filled>>i&1)===1))
    this.filled=filled
    // It nods for whoever has not found it yet, more often while one waits for the next.
    if((this.wait+=dt)<(sofa.count===1 ? 2.4 : 6)) return
    this.wait=0
    this.cap.animate?.([{translate:'0 0'},{translate:'0 9%'},{translate:'0 0'}],{duration:420,easing:'ease-in-out'})
  }
  begin(sofa:SeatsMany) {
    this.root.dataset.phase='round'
    this.tiles.forEach((tile,i)=>{tile.hidden=!sofa.taken(i)})
  }
  round(game:ArenaRound) {
    for(let i=0;i<mostSeats;i++) {
      const score=game.field[sofaSlots[i]].score
      if(this.tiles[i].hidden || score===this.shown[i]) continue
      this.shown[i]=score
      this.tiles[i].lastElementChild!.textContent=this.points(score)
    }
    const left=Math.min(arenaDuration,Math.max(0,Math.ceil(arenaDuration-game.time)))
    if(left===this.left) return
    this.left=left
    this.clock.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
  }
  end() { this.root.dataset.phase='end' }
  dispose() { this.root.remove() }
}

/**
 * Where a car comes back is settled when it goes out, and kept: the numeral and
 * the lens are there before it. Only when somebody stands there by then, it is
 * the nearest place beside it that is free.
 */
export function settled(game:ArenaRound) {
  const free=game.sector.bind(game), kept=game.field.map(()=>({until:0,angle:0})), radius=arenaRadius-7
  // Towards the end only a car that would be met counts, so the number does not have to run again.
  const crowded=(d:ArenaDriver,angle:number)=>{
    const x=Math.sin(angle)*radius, z=Math.cos(angle)*radius, left=Math.max(0,d.outUntil-game.time)
    for(const o of game.field) if(o!==d && !o.outUntil && Math.hypot(o.x+o.vx*left-x,o.z+o.vz*left-z)<(left>.5 ? 8 : 4)) return true
    return false
  }
  game.sector=d=>{
    if(!d.outUntil) return free(d)
    const k=kept[d.slot]
    if(k.until!==d.outUntil) {k.until=d.outUntil;k.angle=free(d)}
    else if(crowded(d,k.angle)) for(let i=2;i<17;i++) {
      const angle=k.angle+(i&1 ? -1 : 1)*(i>>1)*tau/16
      if(!crowded(d,angle)) {k.angle=angle;break}
    }
    return k.angle
  }
}

/**
 * Where a seat's numeral is. It stays with its car. While the car is out it
 * glides to where the car comes back, so the eye is there before it and the
 * lens makes room for it in good time instead of jumping.
 */
/** So many seconds ahead of a car the lens looks. */
export const lead={ahead:.5}
export class SeatSpot {
  x=0
  z=0
  private ox=0
  private oz=0
  private out=false
  step(d:ArenaDriver,game:ArenaRound,dt:number) {
    if(d.outUntil) {
      // Softly off and softly there, wherever the place is by now.
      const a=game.sector(d), q=Math.max(0,1-(d.outUntil-game.time)/reentry)
      const k=-Math.expm1(-Math.min(20,6*q/((1.04-Math.min(1,q))*(1+2*q)*reentry))*dt)
      this.x+=(Math.sin(a)*(arenaRadius-7)-this.x)*k
      this.z+=(Math.cos(a)*(arenaRadius-7)-this.z)*k
      this.out=true
      return
    }
    if(this.out) {this.ox=this.x-d.x;this.oz=this.z-d.z}
    this.out=false
    const k=Math.exp(-10*dt)
    this.ox*=k;this.oz*=k
    if(Math.abs(this.ox)+Math.abs(this.oz)<.01) this.ox=this.oz=0
    this.x=d.x+this.ox
    this.z=d.z+this.oz
  }
  /**
   * Tells the lens about it. more: how much higher the numeral stands because
   * of others. While the car is out only the place it comes back to counts: the
   * lens goes there in good time, and the numeral stays on the glass meanwhile.
   */
  show(lens:GroupLens,d:ArenaDriver,game:ArenaRound,lift:number,top:number,more=0) {
    if(d.outUntil) {
      const a=game.sector(d)
      lens.expect(Math.sin(a)*(arenaRadius-7),0,Math.cos(a)*(arenaRadius-7),top)
      return
    }
    lens.keep(d.x,lift,d.z,top)
    // Where it will be in a moment: the lens goes along instead of being pulled.
    const {ahead}=lead, x=d.x+d.vx*ahead, z=d.z+d.vz*ahead, k=Math.min(1,arenaRadius/Math.max(1,Math.hypot(x,z)))
    lens.expect(x*k,lift,z*k,top)
    if(more>.05) lens.expect(d.x,lift,d.z,top+more)
  }
}

const where=(d:ArenaDriver):Place=>({slot:d.slot,x:d.x,z:d.z,yaw:d.yaw,speed:d.speed})

const tall=2*seatMark.height, half=seatMark.height*seatMark.aspect
/**
 * How softly a numeral follows, how fast it steps out of another's way, from
 * what distance above or below, and how far two cars pass each other before
 * their numerals change sides, in half widths.
 */
const tag={rate:10,push:2,ramp:.1,keep:1.2}
/**
 * Where the numerals stand in the picture: over their own car, over every other
 * seat's car that stands behind it, and side by side where they would cover
 * each other. They go there softly and never leave the picture's own bounds.
 * Half the picture's height is 1, both ways; y counts up.
 */
export class Numbers {
  private readonly seats=Array.from({length:mostSeats},()=>({
    shown:false, x:0, y:0, size:1, car:false, cx:0, wide:0, low:0, high:0,
    was:false, up:0, side:0, rise:new Glide(), step:new Glide(),
  }))
  /** Which numeral already stands over which car, and who stands left of whom: neither flips to and fro. */
  private readonly over=new Uint8Array(mostSeats*mostSeats)
  private readonly order=Array.from({length:mostSeats},(_,i)=>i)
  clear() { for(const s of this.seats) s.shown=s.car=false }
  /** Where a numeral's foot would stand by itself. */
  number(i:number,x:number,y:number,size=1) {
    const s=this.seats[i]
    s.shown=true;s.x=x;s.y=y;s.size=size
  }
  /** What of a seat's car the picture shows: its middle, half its width, its foot and its top. */
  car(i:number,x:number,wide:number,low:number,high:number) {
    const s=this.seats[i]
    s.car=true;s.cx=x;s.wide=wide;s.low=low;s.high=high
  }
  /** Up from its place, and to the side, now. */
  up(i:number) { return this.seats[i].up }
  side(i:number) { return this.seats[i].side }
  /** How far up it is on its way to. */
  goal=new Float64Array(mostSeats)
  step(dt:number,aspect:number) {
    const {seats,over,order,goal}=this, n=mostSeats, room=hard*aspect
    for(const s of seats) s.side=0
    for(let i=1;i<n;i++) for(let k=i;k>0;k--) {
      const s=seats[order[k-1]], o=seats[order[k]], slack=s.was&&o.was ? half*tag.keep : 0
      if(o.x-s.x>=-slack) break
      swap(order,k-1,k)
    }
    for(let pass=0;pass<30;pass++) {
      for(let i=0;i<n;i++) {
        const s=seats[i], high=tall*s.size, w=half*s.size
        if(!s.shown) continue
        let up=s.car ? Math.max(0,s.high+.008-s.y) : 0
        for(let again=0;again<n;again++) for(let k=0;k<n;k++) {
          const o=seats[k]
          if(k===i || !o.car) continue
          const beside=Math.abs(s.x+s.side-o.cx)-w-o.wide, at=i*n+k
          if(beside>=.09 || o.high+.008<=s.y+up || o.low-(s.y+up+high)>(over[at] ? .06 : .008)) continue
          up=Math.max(up,(o.high+.008-s.y)*Math.min(1,(.09-beside)/.08))
        }
        s.up=Math.min(up,Math.max(0,hard-high-s.y))
      }
      for(let i=0;i<n;i++) for(let k=i+1;k<n;k++) {
        const s=seats[order[i]], o=seats[order[k]]
        if(!s.shown || !o.shown) continue
        const apart=Math.max(s.y+s.up-(o.y+o.up+tall*o.size),o.y+o.up-(s.y+s.up+tall*s.size))
        if(apart>=.03) continue
        const need=(half*(s.size+o.size)+.012)*Math.min(1,(.03-apart)/.03)-(o.x+o.side-s.x-s.side)
        if(need<=0) continue
        s.side-=need/2
        o.side+=need/2
      }
      for(const s of seats) if(s.shown) s.side=Math.max(-room+half*s.size-s.x,Math.min(room-half*s.size-s.x,s.side))
    }
    // Whatever is left over goes to the right, and then back from the edge.
    for(let way=0;way<2;way++) for(let i=0;i<n;i++) for(let k=0;k<i;k++) {
      const o=seats[order[way ? n-1-i : i]], s=seats[order[way ? n-1-k : k]]
      if(!s.shown || !o.shown || Math.max(s.y+s.up-(o.y+o.up+tall*o.size),o.y+o.up-(s.y+s.up+tall*s.size))>=0) continue
      const far=half*(s.size+o.size)+.004
      if(!way) o.side=Math.min(room-half*o.size-o.x,Math.max(o.side,s.x+s.side+far-o.x))
      else o.side=Math.min(o.side,s.x+s.side-far-o.x)
    }
    for(let i=0;i<n;i++) {
      const s=seats[i], high=tall*s.size, w=half*s.size
      goal[i]=s.shown ? s.up : 0
      for(let k=0;k<n;k++) {
        const o=seats[k]
        over[i*n+k]=k!==i && s.shown && o.car && o.high+.008>s.y && s.up>0 && o.high<=s.y+s.up &&
          Math.abs(s.x+s.side-o.cx)-w-o.wide<.09 ? 1 : 0
      }
      if(!s.shown) {s.was=false;s.up=s.side=0;continue}
      if(s.was) {
        s.rise.to(s.up,tag.rate,dt)
        s.step.to(s.side,tag.rate,dt)
      } else {s.rise.put(s.up);s.step.put(s.side)}
      s.was=true
      // On its way, too, it stays inside.
      s.up=Math.max(-hard-s.y,Math.min(hard-high-s.y,s.rise.at))
      s.side=Math.max(-room+w-s.x,Math.min(room-w-s.x,s.step.at))
    }
    // What the softness still leaves on each other steps aside at once, though never in a jump.
    const most=tag.push*dt
    for(let pass=0;pass<8;pass++) for(let i=0;i<n;i++) for(let k=i+1;k<n;k++) {
      const s=seats[order[i]], o=seats[order[k]]
      if(!s.shown || !o.shown) continue
      const apart=Math.max(s.y+s.up-(o.y+o.up+tall*o.size),o.y+o.up-(s.y+s.up+tall*s.size))
      const need=(half*(s.size+o.size)+.004)*Math.min(1,(tag.ramp-apart)/tag.ramp)-(o.x+o.side-s.x-s.side)
      if(apart>=tag.ramp || need<=0) continue
      const left=half*s.size-room-s.x, right=room-half*o.size-o.x
      s.side=Math.max(left,s.step.at-most,s.side-need/2)
      o.side=Math.min(right,o.step.at+most,o.side+need/2)
    }
    for(const s of seats) s.step.at=s.side
  }
}

/** What the arena lends: its cars as they are drawn, and how it paints a mark. */
type Entry={car:{root:T.Object3D},model?:VehicleModel,tag?:T.Sprite,ring?:T.Mesh,name:string,height:number,lift:number,seat:number}
export type DeckLamps={car:VehicleModel,lit:number}[]
/** Whose lamps burn on the deck and how much. A seat has now the car that was chosen for it, not the one it began with. */
export function deckLamps(out:DeckLamps,cars:readonly Pick<Entry,'model'>[],group?:{lit(slot:number):number}) {
  let n=0
  cars.forEach(({model:car},slot)=>{
    if(!car) return
    const lit=group?.lit(slot) ?? 1
    if(out[n]) Object.assign(out[n],{car,lit})
    else out.push({car,lit})
    n++
  })
  out.length=n
  return out
}
export type GroupArt={marker(seat:number):T.Sprite,ring(seat:number):T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>,points(n:number):string}
type Mark={spot:SeatSpot,ring:number,rise:number,tag:T.Sprite,disc:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>}
/** Where a car waits, how far it has come out, and its turn: the nearest to the lens first. */
type Gate=Pose&{in:number,rank:number}
/** Somebody who has not sat down yet looks at a car. */
type Look={id:string,gate:Gate,age:number}

const creepTime=1.1, together=1.5, stand=8, blendTime=1.4, lookTime=10
/** How strongly a ring shows under a car that is taken, where a car comes back, and under one somebody looks at. */
const takenRing=.9, outRing=.5, lookRing=.55
/** The seat marker's foot stands this far over the car's roof, as in the arena. */
const markLift=.2

function swap<T>(list:T[],a:number,b:number) {const kept=list[a];list[a]=list[b];list[b]=kept}
/** Two drivers change cars and places; each keeps its number and its power. */
export function exchange(a:ArenaDriver,b:ArenaDriver) {
  const kept={...a}
  Object.assign(a,{...b,slot:a.slot,trick:a.trick})
  Object.assign(b,{...kept,slot:b.slot,trick:b.trick})
}

export class ArenaGroup {
  /** Its lens, its marks and its glass are the ones on the screen. */
  wide=true
  /** Nothing moves by the rules yet: people sit down, or the lens of a round for two is on its way. */
  get waiting() { return this.phase==='sit' || !this.wide && this.blend<1 }
  /** The round is over and the cars roll to their row. */
  get ending() { return this.phase==='end' }
  /** The cars have stood in their row; the board may come. */
  over=false
  /** Who plays: a round for two as it always was, or more. */
  kind:'two'|'many'='many'
  readonly lens:GroupLens
  private phase:'sit'|'round'|'end'='sit'
  private readonly glass:GroupGlass
  private readonly marks:Mark[]=[]
  /** By slot, as the cars are. */
  private readonly gates:Gate[]
  /** The same gates from the nearest round to the right. */
  private readonly circle:Gate[]
  private readonly own=Array.from({length:mostSeats},()=>false)
  private readonly looks:Look[]=[]
  /** From behind the mark, metres, and onto it. */
  private readonly back:number
  private readonly fore:number
  private readonly lamps:Lamps[]
  private readonly input:ArenaSeatInput
  private readonly controls:(Drive|undefined)[]
  private readonly eye=new T.Vector3()
  private readonly target=new T.Vector3()
  private readonly numbers=new Numbers()
  /** Metres to one unit of the picture, where each numeral is. */
  private readonly deep=new Float64Array(mostSeats).fill(1)
  private readonly half:number
  private readonly side:number
  private held=0
  private blend=0
  private knocked=0
  private clock=0
  private rolling:Rolling[]=[]
  private readonly about:TownWays|undefined
  /** The seats that won, once the round is over. */
  private best:number[]=[]
  private readonly at={x:0,z:0,yaw:0,steer:0}

  private readonly plane:T.Object3D|undefined
  private readonly flags:{mesh:T.InstancedMesh,at:T.Matrix4[]}|undefined

  constructor(private readonly ctx:FieldContext,private readonly game:ArenaRound,root:T.Object3D,
      private readonly cars:Entry[],private readonly sofa:SeatsMany,art:GroupArt) {
    const {town}=game
    this.lens=new GroupLens(0,town ? townDeck(town) : ringDeck)
    this.about=town && new TownWays(town)
    this.input=new ArenaSeatInput(mostSeats,!town)
    // Between the crates there is less room behind a car, and more before it.
    this.back=town ? 1.5 : 3
    this.fore=town ? 1.5 : 0
    // Half a car's length and width.
    this.half=town ? 1.35 : 2.3
    this.side=town ? .75 : 1
    this.glass=new GroupGlass(ctx.hud,art.points)
    // The flags of the gate under this lens would flutter along the foot of the picture.
    const mesh=root.getObjectByName('Karmageddon · pennants')
    if(mesh instanceof T.InstancedMesh) {
      this.flags={mesh,at:[0,1].map(i=>{const at=new T.Matrix4();mesh.getMatrixAt(i,at);return at})}
      this.flags.at.forEach((at,i)=>mesh.setMatrixAt(i,at.clone().scale(new T.Vector3())))
    }
    // The plane of the town would fly between this lens and the cars.
    this.plane=root.getObjectByName('Kassaborgin · plane')
    if(this.plane) this.plane.visible=false
    this.controls=game.field.map(()=>undefined)
    const dark=nightOf[ctx.light] ?? 0, light=halo(), seen=new Set<T.Material>()
    this.lamps=cars.map(c=>new Lamps(c.car.root,!!town,dark,root,light,seen))
    for(const lamp of this.lamps) lamp.share=0
    // Every mark a round could need is made now and drawn once behind the menu.
    for(let seat=0;seat<mostSeats;seat++) {
      const tag=art.marker(seat), disc=art.ring(seat)
      root.add(tag,disc)
      tag.visible=disc.visible=false
      this.marks.push({spot:new SeatSpot(),ring:0,rise:0,tag,disc})
    }
    // The cars wait a few steps behind their marks, the first seat's own the
    // nearest to the lens, then left and right in turn.
    const {azimuth}=this.lens, right=(p:Pose)=>p.x*Math.cos(azimuth)+p.z*Math.sin(azimuth)
    const near=(p:Pose)=>p.z*Math.cos(azimuth)-p.x*Math.sin(azimuth)
    const places=game.field.map(({x,z,yaw})=>({x,z,yaw}))
      .sort((a,b)=>Math.abs(near(a)-near(b))>1 ? near(b)-near(a) : right(b)-right(a))
    const deal=[...sofaSlots,...game.field.map(d=>d.slot).filter(slot=>!sofaSlots.includes(slot as 0))]
    this.gates=game.field.map(d=>{const rank=deal.indexOf(d.slot);return {...places[rank],in:0,rank}})
    const turn=(p:Pose)=>round(Math.atan2(right(p),near(p))-Math.atan2(right(places[0]),near(places[0]))+1e-6)
    this.circle=[...this.gates].sort((a,b)=>turn(a)-turn(b))
    for(const d of game.field) {
      d.yaw=this.gates[d.slot].yaw
      this.place(d)
    }
  }

  /** Once a frame, before the round moves. True on the frame it begins. */
  before(dt:number) {
    const {sofa,game}=this
    if(this.phase==='sit') {
      // The menu said two: nobody begins alone.
      const changed=sofa.sat.length+sofa.rose.length>0, all=sofa.count>1 && sofa.together
      for(const seat of sofa.rose) this.own[seat]=false
      // The last one got up: the engine goes with them.
      if(sofa.rose.length && this.lead<0) this.ctx.parkMotor?.()
      this.look(dt)
      for(const seat of sofa.sat) this.claim(seat)
      if(sofa.sat.length) this.sound?.tick()
      this.held=!all||changed ? 0 : this.held+dt
      this.glass.sit(dt,all,sofa)
      this.creep(dt)
      if(this.held<together) return false
      this.begin()
      return true
    }
    if(!this.wide && this.blend<1) {
      // The count waits for the lens.
      this.blend=Math.min(1,this.blend+dt/blendTime)
      return false
    }
    if(game.time<0) {
      this.creep(dt)
      if(this.knocked<3 && game.time>=-3+this.knocked) {this.knocked++;this.sound?.knock()}
    }
    if(!this.wide) return false
    if(this.phase==='round') {
      this.glass.round(game)
      if(game.done) this.finish()
    }
    if(this.phase==='end') this.roll(dt)
    return false
  }

  private get sound() { return this.ctx.soundKit?.('sofa',(ctx,out)=>new SofaSound(ctx,out)) }

  /** Nobody sits in this car. */
  private free(gate:Gate) {
    const seat=sofaSlots.indexOf(this.gates.indexOf(gate) as 0)
    return seat<0 || !this.own[seat]
  }
  private get nearest() { return this.gates.filter(g=>this.free(g)).sort((a,b)=>a.rank-b.rank)[0] }
  /** The next car on this side that nobody sits in and nobody else looks at. */
  private beside(gate:Gate,step:-1|1) {
    const {circle,looks}=this, n=circle.length
    for(let k=1,i=circle.indexOf(gate);k<n;k++) {
      const next=circle[(i+k*step+n*n)%n]
      if(this.free(next) && !looks.some(l=>l.gate===next)) return next
    }
    return gate
  }
  // Left and right on a device that has not sat down go from car to car.
  private look(dt:number) {
    const {looks}=this
    for(const {id,step} of this.sofa.looks) {
      let look=looks.find(l=>l.id===id)
      if(!look) looks.push(look={id,gate:this.nearest,age:0})
      look.gate=this.beside(look.gate,step)
      look.age=0
    }
    for(let i=looks.length-1;i>=0;i--) if((looks[i].age+=dt)>lookTime) looks.splice(i,1)
  }
  // Somebody sat down: in the car they look at, or the nearest dark one. A
  // seat always drives the same slot, so the two cars change slots.
  private claim(seat:number) {
    const {looks,gates}=this, id=this.sofa.device(seat), at=looks.findIndex(l=>l.id===id), gate=at<0 ? this.nearest : looks[at].gate
    if(at>=0) looks.splice(at,1)
    const slot=sofaSlots[seat], from=gates.indexOf(gate)
    if(from!==slot) {
      swap(this.cars,slot,from)
      swap(gates,slot,from)
      swap(this.lamps,slot,from)
      exchange(this.game.field[slot],this.game.field[from])
    }
    this.own[seat]=true
    this.marks[seat].ring=this.marks[seat].rise=at<0 ? 0 : .5
    for(const look of looks) if(look.gate===gate) look.gate=this.beside(gate,1)
  }

  private begin() {
    const {sofa,cars,marks}=this
    this.phase='round'
    this.looks.length=0
    sofa.close()
    this.kind=sofa.count===2 && sofa.taken(0) && sofa.taken(1) ? 'two' : 'many'
    if(this.kind==='many') {settled(this.game);this.glass.begin(sofa);return}
    this.wide=false
    this.flags?.at.forEach((at,i)=>this.flags!.mesh.setMatrixAt(i,at))
    if(this.flags) this.flags.mesh.instanceMatrix.needsUpdate=true
    this.glass.dispose()
    for(const m of marks) m.tag.visible=m.disc.visible=false
    for(let i=0;i<2;i++) {
      cars[i].tag=marks[i].tag
      cars[i].ring=marks[i].disc
      cars[i].seat=i
    }
  }

  // A car stands behind its mark until somebody takes it, or the round does.
  private creep(dt:number) {
    for(const d of this.game.field) {
      const gate=this.gates[d.slot], seat=sofaSlots.indexOf(d.slot as 0), mine=seat>=0 && this.own[seat]
      const goal=mine || !this.waiting && this.game.time>-3+gate.rank*.07 ? 1 : 0
      const before=gate.in
      gate.in=toward(gate.in,goal,dt/creepTime)
      const lamp=this.lamps[d.slot]
      if(goal && !lamp.share) lamp.lit()
      lamp.share=toward(lamp.share,goal,dt/.14)
      if(gate.in===before && !d.vx && !d.vz) continue
      this.place(d)
      // The wheels turn with it, and stop with it.
      const pace=dt>0 ? (this.back+this.fore)*(smooth(gate.in)-smooth(before))/dt : 0
      d.vx=Math.sin(gate.yaw)*pace
      d.vz=-Math.cos(gate.yaw)*pace
    }
  }
  private place(d:ArenaDriver) {
    const gate=this.gates[d.slot], ahead=(this.back+this.fore)*smooth(gate.in)-this.back
    d.x=gate.x+Math.sin(gate.yaw)*ahead
    d.z=gate.z-Math.cos(gate.yaw)*ahead
  }

  /** The drives of a round for three or four, one per car; the game drives the rest. */
  drives(live:boolean,items?:{drive(slot:number,drive:Drive):Drive}) {
    const routed=this.input.route(this.sofa.drives,live)
    for(let i=0;i<mostSeats;i++) {
      const drive=this.sofa.drives[i] ? routed[i] : undefined, slot=sofaSlots[i]
      // Nobody jumps across the ring: the lens and the family follow every car.
      if(drive) drive.reset=false
      this.controls[slot]=drive && items ? items.drive(slot,drive) : drive
    }
    return this.controls
  }
  hold() { this.input.hold() }
  /** What the hands whose motor is heard do: nothing while the cars roll home. */
  get hands():Drive|undefined { return this.ending ? undefined : this.sofa.drives[this.lead] }
  /** The slots somebody drives. */
  get slots():number[] { return sofaSlots.filter((_,i)=>this.sofa.taken(i)) }
  /** The seat whose motor is heard: the first one that is taken. */
  get lead() {
    for(let i=0;i<mostSeats;i++) if(this.sofa.taken(i)) return i
    return -1
  }

  // The round is over: two soft notes, and everybody rolls to the middle.
  private finish() {
    this.phase='end'
    this.clock=0
    this.glass.end()
    success(this.ctx)
    for(const d of this.game.field) if(d.outUntil) {
      const a=this.game.sector(d)
      d.x=Math.sin(a)*(arenaRadius-7)
      d.z=Math.cos(a)*(arenaRadius-7)
      d.yaw=wrapHeading(-a)
      d.vx=d.vz=d.outUntil=0
    }
    const {game,lens}=this, field=game.field.map(where), ranks=this.ranking(), best=ranks.map(r=>sofaSlots[r.seat])
    this.best=ranks.filter(r=>r.trophy).map(r=>r.seat)
    this.rolling=this.about ? castleRow(this.about,field,best,lens.azimuth) : endRow(field,best,lens.azimuth)
    for(const d of game.field) {
      d.air=d.looping=false
      d.pitch=wrapHeading(d.pitch)
    }
  }
  private roll(dt:number) {
    const {at,game}=this
    this.clock+=dt
    // Hay and foam that were in the air come down: only the scoring has stopped.
    game.tick+=Math.round(dt*arenaRate)
    for(const go of this.rolling) {
      const d=game.field[go.slot], q=Math.max(0,Math.min(1,(this.clock-go.wait)/go.time))
      rolled(go,this.clock,at)
      d.vx=dt>0 ? (at.x-d.x)/dt : 0
      d.vz=dt>0 ? (at.z-d.z)/dt : 0
      d.x=at.x;d.z=at.z
      // In the town a car slides round into its way and into its place.
      if(game.town) {
        const far=wrapHeading(at.yaw-d.yaw), most=6.5*dt
        d.yaw=wrapHeading(d.yaw+Math.max(-most,Math.min(most,far*-Math.expm1(-10*dt))))
      } else d.yaw=at.yaw
      d.steer+=((q<1 ? at.steer*.7 : 0)-d.steer)*-Math.expm1(-9*dt)
      d.brake=q>.72&&q<1
      d.boosting=false
      d.impact=0
      this.level(d,dt)
      // A crate in the way gives way, as it always does; it scores nothing now.
      game.town?.breakables.touch(game.tick,d)
    }
    if(this.clock>=stand) this.over=true
  }
  /** On the ground of the town, down from wherever the end found it, and lying as the ground does. */
  private level(d:ArenaDriver,dt:number) {
    const {town}=this.game
    if(!town) return
    const g=town.world.ground(d.x,d.z), fx=Math.sin(d.yaw), fz=-Math.cos(d.yaw), k=-Math.expm1(-14*dt)
    d.vy=d.y>g.height+.25 ? d.vy-20*dt : 0
    d.y=Math.max(g.height,d.y>g.height+.25 ? d.y+d.vy*dt : g.height)
    d.pitch+=(Math.atan(g.gx*fx+g.gz*fz)-d.pitch)*k
    d.roll+=(Math.atan(g.gx*-fz+g.gz*fx)-d.roll)*k
  }

  private ranking() {
    const seats:{seat:number,place:number}[]=[]
    for(let i=0;i<mostSeats;i++) if(this.sofa.taken(i)) seats.push({seat:i,place:this.game.place(sofaSlots[i])})
    return seatRanking(seats)
  }
  /** The board: one row per seat, the best first. Places among all six cars say nothing here. */
  rows(result:(slot:number)=>Pick<FieldSeatResult,'finish'|'did'|'points'>):FieldSeatResult[] {
    return this.ranking().map(({seat,trophy})=>({seat,colour:seatColours[seat],trophy,...result(sofaSlots[seat]),finish:''}))
  }

  /** How much of its lamps this car has lit. */
  lit(slot:number) { return this.left ? 1 : this.lamps[slot].share }

  /** Lamps and paint as this lens shows them, after the cars have set their own. */
  dim() {
    if(this.wide) for(const lamp of this.lamps) lamp.put()
    else if(this.blend<1) for(const lamp of this.lamps) lamp.put(lamp.share,1-smooth(this.blend))
    else if(!this.left) {
      this.left=true
      for(const lamp of this.lamps) lamp.leave()
      for(const car of this.cars) car.ring?.scale.setScalar(1)
      if(this.plane) this.plane.visible=true
    }
  }
  private left=false

  /** The lens and the marks of a wide picture. */
  frame(dt:number,aspect:number,eye:T.Vector3,target:T.Vector3) {
    const {game,lens}=this
    for(let i=0;i<mostSeats;i++) this.follow(i,dt)
    if(this.phase==='sit') lens.sit(aspect,eye,target)
    else {
      lens.clear()
      for(let i=0;i<mostSeats;i++) if(this.sofa.taken(i)) {
        const car=this.cars[sofaSlots[i]]
        this.marks[i].spot.show(lens,game.field[sofaSlots[i]],game,car.lift,car.height+markLift,this.numbers.goal[i]*this.deep[i]/cos)
      }
      lens.frame(dt,aspect,eye,target)
    }
    this.eye.copy(eye)
    this.target.copy(target)
    const far=eye.distanceTo(target), scale=seatMarkScale(55,aspect)
    // A soapbox car is small: near the lens its ring is small as well.
    const wide=Math.max(game.town ? .64 : 1,far/70)
    // In the row the best grows a little: that one won.
    const won=this.phase==='end' ? smooth(Math.max(0,Math.min(1,(this.clock-3.2)/.7))) : 0
    this.numbers.clear()
    for(let i=0;i<mostSeats;i++) {
      const m=this.marks[i], slot=sofaSlots[i], car=this.cars[slot], d=game.field[slot], rise=1-(1-m.rise)**3, ring=1-(1-m.ring)**3
      const more=this.best.includes(i) ? won : 0, size=rise*(1+.35*more)
      m.tag.visible=m.rise>0
      m.disc.visible=m.ring>0
      if(m.disc.visible) {
        // While the car is out its ring lies where the numeral is, on the way to the place it comes back to.
        m.disc.position.set(d.outUntil ? m.spot.x : d.x,car.lift+.05,d.outUntil ? m.spot.z : d.z)
        m.disc.scale.setScalar(ring*wide*(1+.12*more))
        m.disc.material.opacity=m.disc.material.opacity+((d.outUntil ? outRing : takenRing)-m.disc.material.opacity)*-Math.expm1(-9*dt)
      }
      if(!m.tag.visible) continue
      m.tag.material.opacity=1
      m.tag.position.set(m.spot.x,(car.height+markLift)*rise+car.lift,m.spot.z)
      m.tag.scale.set(scale*seatMark.aspect*size,scale*size,1)
      this.stand(i,m.tag.position,d,car,size,aspect)
    }
    this.numbers.step(dt,aspect)
    const {right,up,numbers,deep}=this
    for(let i=0;i<mostSeats;i++) if(this.marks[i].tag.visible) {
      const p=this.marks[i].tag.position
      p.addScaledVector(right,numbers.side(i)*deep[i]).addScaledVector(up,numbers.up(i)*deep[i])
    }
    for(const d of game.field) this.lamps[d.slot].shine(eye,d.yaw,dt)
    // On a car somebody looks at: the ring and the number they would get, paler.
    let seat=-1
    for(const {gate,age} of this.looks) {
      do seat++
      while(seat<mostSeats && this.sofa.taken(seat))
      if(seat>=mostSeats) break
      const {disc,tag}=this.marks[seat], slot=this.gates.indexOf(gate), d=game.field[slot], car=this.cars[slot]
      const pale=lookRing*Math.min(1,(lookTime-age)*4)
      tag.visible=disc.visible=true
      tag.material.opacity=pale
      tag.position.set(d.x,car.height+markLift+car.lift,d.z)
      tag.scale.set(scale*seatMark.aspect,scale,1)
      disc.position.set(d.x,.05,d.z)
      disc.scale.setScalar(wide*(1+.12*Math.exp(-9*age)))
      disc.material.opacity=pale
    }
  }
  /** Tells the numerals where this one and its car are in the picture. */
  private stand(i:number,foot:T.Vector3,d:ArenaDriver,car:Entry,size:number,aspect:number) {
    const {numbers,half:long,side}=this, tan=Math.tan(lensFov(55,aspect)*Math.PI/360), a=this.lens.azimuth
    this.right.set(Math.cos(a),0,Math.sin(a))
    this.ahead.subVectors(this.target,this.eye).normalize()
    this.up.crossVectors(this.right,this.ahead)
    const deep=this.deep[i]=this.from(foot.x,foot.y,foot.z)*tan
    numbers.number(i,this.px/deep,this.py/deep,size)
    if(d.outUntil) return
    const lies=this.from(d.x,car.lift,d.z)*tan, turn=d.yaw-a, across=Math.abs(Math.sin(turn)), along=Math.abs(Math.cos(turn))
    const wide=across*long+along*side, away=(along*long+across*side)*sin, high=car.height*cos
    numbers.car(i,this.px/lies,wide/lies,(this.py-away)/lies,(this.py+Math.max(high+.42*away,.6*high+away))/lies)
  }
  /** Across and up from the middle of the picture, in metres; returns how far ahead it is. */
  private from(x:number,y:number,z:number) {
    const {eye,right,up,ahead}=this, px=x-eye.x, py=y-eye.y, pz=z-eye.z
    this.px=px*right.x+pz*right.z
    this.py=px*up.x+py*up.y+pz*up.z
    return Math.max(1,px*ahead.x+py*ahead.y+pz*ahead.z)
  }
  private px=0
  private py=0
  private readonly right=new T.Vector3()
  private readonly up=new T.Vector3()
  private readonly ahead=new T.Vector3()

  private follow(i:number,dt:number) {
    const m=this.marks[i], d=this.game.field[sofaSlots[i]], taken=this.sofa.taken(i)
    m.ring=toward(m.ring,taken ? 1 : 0,dt/.3)
    m.rise=toward(m.rise,taken ? 1 : 0,dt/.36)
    m.spot.step(d,this.game,dt)
  }

  /** From the picture of the sofa into the round's own lens. */
  settle(eye:T.Vector3,target:T.Vector3) {
    if(this.wide || this.blend>=1) return
    const k=smooth(this.blend), far=this.eye.distanceTo(this.target)
    eye.lerpVectors(this.eye,eye,k)
    target.lerpVectors(this.target,target,k)
    for(const car of this.cars) car.ring?.scale.setScalar(1+(Math.max(1,far/70)-1)*(1-k))
    for(const d of this.game.field) this.lamps[d.slot].shine(eye,d.yaw,0)
  }

  dispose() {
    this.glass.dispose()
    // Whoever leaves while the lamps are dark leaves no dark lamps behind.
    for(const lamp of this.lamps) lamp.leave()
  }
}
