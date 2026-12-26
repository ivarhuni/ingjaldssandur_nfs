import type { Drive } from './types'

// The hands on the keys while the lens still comes down out of the sky. The
// mission stands until it has landed, so nothing pressed on the way counts, and
// a key that is still down then means nothing until it has been let go once.
// The pedal is the exception: held in, it simply drives on.

type Hands=Drive&{go?:boolean,kvitta?:boolean}
const held=['boost','handbrake'] as const

export class ArrivalHands {
  private readonly stuck=new Set<'throttle'|typeof held[number]>()
  private goes=false
  /** throws: the pedal is no pedal here but a throw, and waits like the others. */
  constructor(private readonly throws=false) {}

  /** On the way down: what the mission sees. */
  flying<D extends Hands>(input:D):D {
    for(const key of held)if(input[key])this.stuck.add(key);else this.stuck.delete(key)
    const down=input.throttle>.25
    if(down&&this.throws)this.stuck.add('throttle')
    else this.stuck.delete('throttle')
    this.goes=down&&!this.throws
    return {...input,throttle:0,brake:0,steer:0,boost:false,handbrake:false,item:false,itemHold:false,reset:false,
      ...'go' in input?{go:false}:{},...'kvitta' in input?{kvitta:false}:{}}
  }
  /** Afterwards. The same object when nothing hangs over from the flight. */
  landed<D extends Hands>(input:D):D {
    const goes=this.goes&&input.throttle>.25
    this.goes=false
    if(input.throttle<=.25)this.stuck.delete('throttle')
    for(const key of held)if(!input[key])this.stuck.delete(key)
    if(!this.stuck.size&&!goes)return input
    const out={...input}
    if(goes&&'go' in input)out.go=true
    if(this.stuck.has('throttle')) {out.throttle=0;if('go' in input)out.go=false}
    for(const key of held)if(this.stuck.has(key))out[key]=false
    return out
  }
}

/** Somebody has a key or a stick in his own hand. */
export const touched=(input:Hands)=>input.throttle>.25||input.brake>.25||Math.abs(input.steer)>.25||!!(input.boost||input.handbrake||input.item||input.itemHold||input.reset||input.go||input.kvitta)

/** Seconds without a key before the game drives by itself. */
export const idleSeconds=20

/** Whoever presses nothing is taken along: the pedal goes down by itself and stays down until he touches a key. */
export class IdleHands {
  private still=0
  /** The pedal is down by itself: nobody has touched a key for so long. */
  get alone() {return this.still>=idleSeconds}
  /** Only while he has the pedals. A film in between neither counts nor lets go. */
  press<D extends Hands>(input:D,dt:number):D {
    if(touched(input)) {this.still=0;return input}
    const before=this.still
    this.still+=dt
    if(this.still<idleSeconds)return input
    return {...input,throttle:1,...'go' in input&&before<idleSeconds?{go:true}:{}}
  }
}
