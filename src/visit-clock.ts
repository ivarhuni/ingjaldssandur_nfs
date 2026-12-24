import type { Drive } from './types'

// The words of a visit never wait for a key. The opening gives way after four
// seconds, or to a pedal after one; an ending goes on when its time is up.

export class VisitClock {
  private phase=''
  private time=0
  constructor(private readonly ending:number) {}
  /** Seconds in this phase. */
  get age() {return this.time}
  /** True on the frame in which the phase is over by itself. */
  due(phase:string,dt:number,input:Pick<Drive,'throttle'|'item'>) {
    if(phase!==this.phase) {this.phase=phase;this.time=0}
    this.time+=dt
    if(phase==='intro')return this.time>=4||this.time>=1&&(input.throttle>.3||!!input.item)
    return phase==='outro'&&this.time>=this.ending
  }
}

/** Two soft notes, a fourth apart: something was done. */
export class SoftAnswer {
  private wait=-1
  constructor(private readonly chime?:(hz:number)=>void) {}
  play(delay=0) {
    this.wait=delay+.25
    if(!delay)this.chime?.(392)
  }
  frame(dt:number) {
    if(this.wait<0)return
    const before=this.wait
    this.wait-=dt
    if(before>.25&&this.wait<=.25)this.chime?.(392)
    if(this.wait<0)this.chime?.(523.25)
  }
}
