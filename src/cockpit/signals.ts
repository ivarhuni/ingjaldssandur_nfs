import * as T from 'three'
import type { CabinLight } from './material'

// What the lamps in a cabin say. They speak in pictures, so somebody who does
// not read yet knows what they mean: a rocket is coming, the bottle is full,
// the road turns left, this is the last lap.

/** What the driver carries: the front pocket first. */
export interface Pockets {
  kinds:(string|null)[]
  /** Seconds until the front one is decided, 0 once it is. */
  rolling:number
}
export interface Reading {
  speed:number, gear:number, rpm:number, redline:number, nitro:number, boost:boolean, brake:boolean
  place:number, field:number, time:number, night:number
  /** The slide: how full, 0..1, what it is worth, 0..3, and what is left of the push it gave. */
  drift:number, tier:number, push:number, sliding:boolean
  /** Something flies at this car, and it is safe behind a shield. */
  danger:boolean, safe:boolean
  /** The lap it is on, and how many there are. */
  lap:number, laps:number
  /** The bend ahead: radians within a second, right is positive. */
  bend:number
  wet:boolean, cold:boolean
  pockets:Pockets
}
export const quietReading=():Reading=>({ speed:0, gear:1, rpm:900, redline:7200, nitro:1, boost:false, brake:false, place:1, field:1, time:0, night:0,
  drift:0, tier:0, push:0, sliding:false, danger:false, safe:false, lap:1, laps:1, bend:0, wet:false, cold:false, pockets:{kinds:[],rolling:0} })

/** The order of the lamps. */
export const signs=['rocket','shield','flame','skid','drop','beam','crown','flag','left','right','brake','shift','ready','guard','attack','speed'] as const
export type Sign=typeof signs[number]
export const signOf=(name:Sign)=>signs.indexOf(name)

/** Rows of lights. */
export const revs=0, slide=1, bottle=2

const tierInk=['#8fd4ff','#2fd2ff','#ffb52e','#ff62b8'].map(c=>new T.Color(c)), blue=new T.Color('#1fc4ff'), white=new T.Color(1.6,1.75,1.9)

/** Which lamps burn for a reading. Blinking follows the clock given, in seconds. */
export function lampsFor(r:Reading, clock:number):Record<Sign,number> {
  const blink=(hz:number)=>Math.sin(clock*hz*2*Math.PI)>-.2 ? 1 : 0, turn=Math.abs(r.bend)>.30 && r.speed>8
  return {
    rocket:r.danger ? blink(3.2) : 0, shield:r.safe ? 1 : 0, flame:r.boost ? blink(6) : r.nitro>.98 ? 1 : 0, skid:r.sliding ? blink(4) : 0,
    drop:r.wet || r.cold ? 1 : 0, beam:r.night>.5 ? 1 : 0, crown:r.place===1 && r.field>1 && r.time>0 ? 1 : 0, flag:r.laps>1 && r.lap>=r.laps ? 1 : 0,
    left:turn && r.bend<0 ? blink(2.4) : 0, right:turn && r.bend>0 ? blink(2.4) : 0, brake:r.brake ? 1 : 0, shift:r.rpm>r.redline*.95 ? blink(9) : 0,
    ready:0, guard:0, attack:0, speed:0,
  }
}

/** Keeps the lamps and rows of one cabin. A lamp warms up and cools down, and all of them wake at the start line. */
export class Signals {
  private clock=0
  private wake=0
  constructor(private readonly light:CabinLight) {}

  /** The key is turned: every lamp shows that it works. */
  reset() { this.wake=1.5 }
  /** 0..1..0 while the needles swing over their dials at the start. */
  get sweep() { return this.wake>0 ? Math.sin(Math.PI*Math.min(1,this.wake/1.5))**2 : 0 }

  update(dt:number, r:Reading) {
    const {signs:out,bars,reels}=this.light
    this.clock+=dt
    // The race is on: whoever sits down now sees what is so, not the lamps at their test.
    this.wake=r.time>0 ? 0 : Math.max(0,this.wake-dt)
    const lit=lampsFor(r,this.clock), quick=1-Math.exp(-dt*26)
    signs.forEach((name,i)=>{ if (name!=='ready' && name!=='guard' && name!=='attack' && name!=='speed') out.value[i]+=(Math.max(lit[name],this.wake>.25 ? 1 : 0)-out.value[i])*quick })
    const rev=bars.value[revs], turned=T.MathUtils.clamp((r.rpm/r.redline-.50)/.46,0,1)
    const hot=r.rpm>r.redline*.965 && Math.sin(this.clock*60)<0
    rev.set(hot ? .15 : 1,0,0,Math.max(turned,this.sweep))
    const side=bars.value[slide], ink=tierInk[Math.min(3,r.tier)]
    if (r.push>0) { const beat=.75+.45*Math.sin(this.clock*34); side.set(ink.r*beat+.12,ink.g*beat+.12,ink.b*beat+.12,r.push) }
    else side.set(ink.r,ink.g,ink.b,r.drift)
    const tank=bars.value[bottle], c=r.boost && Math.sin(this.clock*44)>0 ? white : blue
    tank.set(c.r,c.g,c.b,r.nitro)
    reels.value.set(Math.min(9,Math.max(0,r.gear)),r.place>9 ? 10 : r.place,Math.min(9,r.lap),0)
  }
}
