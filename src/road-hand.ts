import type { Drive } from './types'

// The hand on the wheel in the valley: whoever only presses the throttle is
// taken along the yellow line. Steering is always his, and the hand comes back
// when he has let go of the wheel for a moment.

const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
/** The fastest the hand drives: 120 km/h. */
export const handPace=33
/** What it allows with the way so far to one side of the nose, m/s. */
export const bendPace=(bearing:number)=>{
  const error=Math.abs(bearing)
  return error>.54?7:error>.28?15:handPace
}
export function guided(input:Drive,speed:number,bearing:number,limit:number):Drive {
  return {...input,steer:clamp(2.5*bearing,-1,1),boost:input.boost&&limit>25&&speed<limit-3,
    throttle:Math.min(Math.max(input.throttle,.25),limit/64),brake:speed>limit*1.055+.2?1:0}
}
/** His own steering keeps the hand away for .85 s. */
export class HandRest {
  private manual=0
  /** Whether the hand may steer with this input. */
  free(dt:number,input:Drive) {
    this.manual=Math.abs(input.steer)>.09?.85:Math.max(0,this.manual-dt)
    return this.manual===0 && input.throttle>.01 && !input.brake && !input.handbrake
  }
  reset() {this.manual=0}
}
