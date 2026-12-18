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
// the bots' orange and the tape's yellow (rule A5), on every sky.
export const seatColours = ['#6bf8ff','#9dff4a'] as const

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
  constructor(public azimuth:number) {}

  frame(a:Seat, b:Seat, dt:number, motion:boolean, aspect:number, fov:number, eye:Out, target:Out) {
    const sx=Math.sin(a.yaw)+Math.sin(b.yaw), sz=-Math.cos(a.yaw)-Math.cos(b.yaw)
    if(Math.hypot(sx,sz)>.6) {
      const goal=Math.atan2(sx,-sz)
      this.azimuth=wrap(this.azimuth+wrap(goal-this.azimuth)*(motion ? -Math.expm1(-1.6*dt) : 1))
    }
    const fx=Math.sin(this.azimuth), fz=-Math.cos(this.azimuth)
    const cx=(a.x+b.x)/2, cy=(a.y+b.y)/2, cz=(a.z+b.z)/2
    const tan=Math.tan(lensFov(fov,aspect)*Math.PI/360)
    const fits=(r:number,margin:number)=>{
      const ex=cx-fx*r*Math.cos(pitch), ey=cy+r*Math.sin(pitch), ez=cz-fz*r*Math.cos(pitch)
      // View basis: w forward, u right, v up.
      let wx=cx+fx*lead-ex, wy=cy+.6-ey, wz=cz+fz*lead-ez
      const wl=Math.hypot(wx,wy,wz); wx/=wl; wy/=wl; wz/=wl
      let ux=-wz, uz=wx
      const ul=Math.hypot(ux,uz); ux/=ul; uz/=ul
      const vx=-uz*wy, vy=uz*wx-ux*wz, vz=ux*wy
      for(const car of [a,b]) for(const top of [0,car.top ?? seatMarkBase]) {
        const dx=car.x-ex, dy=car.y+top-ey, dz=car.z-ez
        const depth=dx*wx+dy*wy+dz*wz
        if(depth<1) return false
        const across=(dx*ux+dz*uz)/(depth*tan*aspect), up=(dx*vx+dy*vy+dz*vz)/(depth*tan)
        // The marker stands on the car's top at a fixed share of the view.
        const mark=top ? 2*seatMark.height : 0
        if(Math.abs(across)>margin || up<-margin || up+mark>margin) return false
      }
      return true
    }
    const solve=(margin:number)=>{
      if(fits(nearest,margin)) return nearest
      let low=nearest, high=farthest
      for(let i=0;i<18;i++) {
        const mid=(low+high)/2
        if(fits(mid,margin)) high=mid
        else low=mid
      }
      return high
    }
    const goal=solve(comfortable)
    this.range=motion ? this.range+(goal-this.range)*-Math.expm1(-(goal>this.range ? 6 : 1.2)*dt) : goal
    this.range=Math.min(farthest,Math.max(this.range,solve(hard)))
    const r=this.range
    eye.set(cx-fx*r*Math.cos(pitch),cy+r*Math.sin(pitch),cz-fz*r*Math.cos(pitch))
    target.set(cx+fx*lead,cy+.6,cz+fz*lead)
  }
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
