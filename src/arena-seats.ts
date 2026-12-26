import { arenaRoster } from './arena-sim'
import type { Car, Drive } from './types'

// Karmageddon with two people on one screen (K13): which seats they take,
// how their drives reach the round, and the one lens that frames both cars.
// Pure: no DOM, and three.js only through the vectors it writes.

export type ArenaView = 'shared'|'split'
export type ArenaSeats = 1|2

/** The seats people drive: the first one or two cars; bots fill the rest. */
export const arenaHumans = (seats:ArenaSeats):number[]=>seats===2 ? [0,1] : [0]

/** The second person's car: the one a bot would have driven in seat two. */
export const arenaPartner = (first:Car['id']):Car['id']=>arenaRoster([first])[1].id

// Seat one is the circuits' own cyan. Seat two is lime: far from the cyan,
// the bots' orange and the tape's yellow (rule A5), on every sky. Pink and
// violet are the third and fourth on the sofa.
export const seatColours = ['#6bf8ff','#9dff4a','#ff7ad9','#b28cff'] as const

/**
 * Which car a seat on the sofa drives. The first two are the pair's own; then
 * the gates go away from the lens, left and right, so the next to sit down
 * always gets the nearest car that is still dark.
 */
export const sofaSlots = [0,1,5,2] as const

// The seat marker over each person's car on the shared screen keeps one
// size on screen at every zoom (a sprite without size attenuation): this
// share of the view's height, the seat number about `digit` of it. Its foot
// sits seatMarkBase above the car's floor unless the car says how tall it is.
export const seatMark = {height:.085, digit:.55, aspect:192/224}
export const seatMarkBase = 2.6

/** The marker sprite's y scale (sizeAttenuation off) for a lens of fov degrees. */
export const seatMarkScale = (fov:number, aspect:number)=>2*seatMark.height*Math.tan(lensFov(fov,aspect)*Math.PI/360)

/**
 * The result screen's seat rows: the better-placed seat first, with the
 * trophy; seats tied in place keep their order and both get it.
 */
export function seatRanking<R extends {seat:number,place:number}>(rows:readonly R[]):(R&{trophy:boolean})[] {
  const best=Math.min(...rows.map(r=>r.place))
  return [...rows].sort((a,b)=>a.place-b.place || a.seat-b.seat).map(r=>({...r,trophy:r.place===best}))
}

/** The stage's vertical field of view for a lens of fov degrees (stage.ts landscapeView). */
export function lensFov(fov:number, aspect:number) {
  return 2*Math.atan(Math.tan(fov*Math.PI/360)*Math.max(1,1.23/aspect))*180/Math.PI
}

const wrap = (a:number)=>Math.atan2(Math.sin(a),Math.cos(a))

// top: the height over the car's floor where its seat marker stands.
type Seat = {x:number,y:number,z:number,yaw:number,top?:number}
type Out = {x:number,y:number,z:number,set(x:number,y:number,z:number):unknown}

// The lens looks down on the pair at a fixed pitch, from as close as frames
// both cars and their seat markers. It turns slowly towards where both are heading,
// holds when they face apart, eases in, widens fast, and never lets either
// car leave the picture: the hard fit below is applied every frame.
const pitch = 40*Math.PI/180, lead = 2, nearest = 12, farthest = 240
const comfortable = .7, hard = .86

export class SharedLens {
  range = nearest
  /**
   * The farthest the lens may pull back (dynamic split, design 5.8). Past
   * it the pair splits; One screen leaves it unlimited.
   */
  cap = Infinity
  /**
   * The separation, along the pair's direction this frame, at which one
   * capped lens stops fitting both cars: S_cap. Unlimited without a cap.
   */
  reach = Infinity
  constructor(public azimuth:number) {}

  frame(a:Seat, b:Seat, dt:number, motion:boolean, aspect:number, fov:number, eye:Out, target:Out) {
    const sx=Math.sin(a.yaw)+Math.sin(b.yaw), sz=-Math.cos(a.yaw)-Math.cos(b.yaw)
    if(Math.hypot(sx,sz)>.6) {
      const goal=Math.atan2(sx,-sz)
      this.azimuth=wrap(this.azimuth+wrap(goal-this.azimuth)*(motion ? -Math.expm1(-1.6*dt) : 1))
    }
    const fx=Math.sin(this.azimuth), fz=-Math.cos(this.azimuth)
    const cx=(a.x+b.x)/2, cy=(a.y+b.y)/2, cz=(a.z+b.z)/2
    // The pair as a direction and a separation about its midpoint, so a
    // capped lens can test the same two cars closer together.
    const gap=Math.hypot(b.x-a.x,b.z-a.z)
    const ux=gap>0 ? (b.x-a.x)/gap : 1, uz=gap>0 ? (b.z-a.z)/gap : 0
    const tan=Math.tan(lensFov(fov,aspect)*Math.PI/360)
    const fits=(span:number,r:number,margin:number)=>{
      const ex=cx-fx*r*Math.cos(pitch), ey=cy+r*Math.sin(pitch), ez=cz-fz*r*Math.cos(pitch)
      // View basis: w forward, u right, v up.
      let wx=cx+fx*lead-ex, wy=cy+.6-ey, wz=cz+fz*lead-ez
      const wl=Math.hypot(wx,wy,wz); wx/=wl; wy/=wl; wz/=wl
      let rx=-wz, rz=wx
      const rl=Math.hypot(rx,rz); rx/=rl; rz/=rl
      const vx=-rz*wy, vy=rz*wx-rx*wz, vz=rx*wy
      for(const car of [a,b]) for(const top of [0,car.top ?? seatMarkBase]) {
        const side=car===a ? -span/2 : span/2
        const dx=cx+ux*side-ex, dy=car.y+top-ey, dz=cz+uz*side-ez
        const depth=dx*wx+dy*wy+dz*wz
        if(depth<1) return false
        const across=(dx*rx+dz*rz)/(depth*tan*aspect), up=(dx*vx+dy*vy+dz*vz)/(depth*tan)
        // The marker stands on the car's top at a fixed share of the view.
        const mark=top ? 2*seatMark.height : 0
        if(Math.abs(across)>margin || up<-margin || up+mark>margin) return false
      }
      return true
    }
    // With a cap, bisect the separation where the capped lens stops fitting
    // and frame the pair as if it were no farther apart than that.
    let span=gap
    if(this.cap<Infinity) {
      let low=0, high=2*farthest
      if(fits(0,this.cap,comfortable)) for(let i=0;i<22;i++) {
        const mid=(low+high)/2
        if(fits(mid,this.cap,comfortable)) low=mid
        else high=mid
      }
      this.reach=low
      span=Math.min(gap,low)
    }
    const solve=(margin:number)=>{
      if(fits(span,nearest,margin)) return nearest
      let low=nearest, high=farthest
      for(let i=0;i<18;i++) {
        const mid=(low+high)/2
        if(fits(span,mid,margin)) high=mid
        else low=mid
      }
      return high
    }
    const goal=solve(comfortable)
    this.range=motion ? this.range+(goal-this.range)*-Math.expm1(-(goal>this.range ? 6 : 1.2)*dt) : goal
    this.range=Math.min(this.cap,farthest,Math.max(this.range,solve(hard)))
    const r=this.range
    eye.set(cx-fx*r*Math.cos(pitch),cy+r*Math.sin(pitch),cz-fz*r*Math.cos(pitch))
    target.set(cx+fx*lead,cy+.6,cz+fz*lead)
  }
}

// Karmageddon's dynamic split (design 5.8): the lens's range cap in metres
// (R_cap, a tune), and how many metres past the reach the divider takes to open.
export const lensCap = 40, splitOpen = 8

type Ground = {x:number,z:number}
/**
 * The two lens centres for cars a and b (design 5.8): one point, their
 * midpoint, up to reach apart; beyond it each sits reach/2 from its own car
 * towards the other, so each car keeps the place it had at the split and
 * the two pictures meet at the divider without a seam.
 */
export function pairCentres(a:Ground, b:Ground, reach:number):[Ground,Ground] {
  const mid={x:(a.x+b.x)/2,z:(a.z+b.z)/2}
  const gap=Math.hypot(b.x-a.x,b.z-a.z)
  if(!(gap>reach)) return [mid,{...mid}]
  const ux=(b.x-a.x)/gap, uz=(b.z-a.z)/gap, half=reach/2
  return [{x:a.x+ux*half,z:a.z+uz*half},{x:b.x-ux*half,z:b.z-uz*half}]
}

/**
 * The divider for a pair seen by a lens at azimuth: its normal is the pair's
 * direction on screen (degrees, counter-clockwise from screen right, seat two
 * on the side it points to), and w opens it from 0 at the reach to 1.
 */
export function pairSplit(a:Ground, b:Ground, azimuth:number, reach:number) {
  const dx=b.x-a.x, dz=b.z-a.z
  const fx=Math.sin(azimuth), fz=-Math.cos(azimuth)
  // Screen right is (-fz, fx) on the ground; ground ahead rises on screen
  // foreshortened by the lens's pitch.
  const across=-dx*fz+dz*fx, ahead=(dx*fx+dz*fz)*Math.sin(pitch)
  const gap=Math.hypot(dx,dz)
  return {w:Math.min(1,Math.max(0,(gap-reach)/splitOpen)),
    angle:gap>0 ? Math.atan2(ahead,across)*180/Math.PI : 0, centres:pairCentres(a,b,reach)}
}

const buttons = ['boost','handbrake','item','itemBack','reset','shiftUp','shiftDown'] as const
type Button = typeof buttons[number]
type SeatDrive = Drive & {itemBack?:boolean}
const idle = ():SeatDrive=>({steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,
  shiftUp:false,shiftDown:false,reset:false,item:false,itemBack:false})

/**
 * Each seat's drive on its way to the round. Before GO and after the
 * whistle nothing reaches the cars. A button held when play starts or
 * resumes after a pause waits for its release; the pedal and the wheel
 * count at once, so a child holding the gas from GO is away (G3).
 * In the ring a seat's Use item is the power's Use; with Aim behind held
 * it switches the power.
 */
export class ArenaSeatInput {
  private readonly out:SeatDrive[]
  private readonly wait:Record<Button,boolean>[]
  private readonly armed:boolean[]
  readonly controls:(Drive|undefined)[]

  constructor(readonly seats:number, private readonly ring=false) {
    this.out=Array.from({length:seats},idle)
    this.wait=Array.from({length:seats},()=>({boost:false,handbrake:false,item:false,itemBack:false,reset:false,shiftUp:false,shiftDown:false}))
    this.armed=Array.from({length:seats},()=>true)
    this.controls=Array.from({length:seats},()=>undefined)
  }

  /** After a pause: whatever is held on the next live frame waits for a release. */
  hold() { this.armed.fill(true) }

  route(drives:readonly (SeatDrive|undefined)[], live:boolean, items?:{drive(seat:number,drive:Drive):Drive}) {
    for(let i=0;i<this.seats;i++) {
      const out=Object.assign(this.out[i],idle())
      const wait=this.wait[i], drive=drives[i]
      if(live && drive) {
        Object.assign(out,drive)
        if(this.ring) {
          out.shiftUp=!!drive.item && !drive.itemBack
          out.shiftDown=!!drive.item && !!drive.itemBack
        }
        if(this.armed[i]) for(const b of buttons) wait[b]=!!out[b]
        this.armed[i]=false
        for(const b of buttons) {
          if(!out[b]) wait[b]=false
          else if(wait[b]) out[b]=false
        }
      } else if(!live) this.armed[i]=true
      this.controls[i]=items ? items.drive(i,out) : out
    }
    return this.controls
  }
}
