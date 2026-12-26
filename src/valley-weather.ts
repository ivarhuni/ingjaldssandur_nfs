import type { FieldContext } from './field'
import { setFront } from './aerial-fog'
import { activeGraphics } from './graphics'
import { bowTimes } from './rain-front'
import { seaward } from './roam-lookout'
import { calmShowers } from './sky-mood'

// Free roam under the sky of showers: dry and sunny first, then one shower comes
// in from the sea, goes over the valley and on inland, and leaves a rainbow. A
// table of seconds and a clock, nothing else: the pictures and the sounds are
// those of any rain (sky-show.ts, rain-front.ts, wet-air.ts), told how hard.

/** The bow keeps its own clock (rain-front.ts). The sun comes out as it does, so the shower begins a hundred seconds before. */
export const pass=100
export const round=3*bowTimes.round
export const first=bowTimes.first+bowTimes.round-pass
/** Seconds of a shower after which nothing of it is left. */
export const over=160

/** Seconds into the shower that is on its way or was the last, counted from its first sign. Before the first there are less than none. */
export const showerSecond=(age:number)=>{
  const t=age<first?age-first:(age-first)%round
  // The last eight seconds of a round are the first sign of the next.
  return t>round-8?t-round:t
}

const ramp=(t:number,...knots:readonly (readonly [number,number])[])=>{
  let [at,from]=knots[0]
  if(t<=at)return from
  for(const [to,value] of knots) {
    if(t<to)return from+(value-from)*(t-at)/(to-at)
    at=to;from=value
  }
  return from
}
export interface ShowerState {
  /** Clouds and light, 0 the sun and 1 the pouring rain. */
  light:number
  /** How much of it falls here. */
  falling:number
  /** Metres up the valley from the car: where the rain begins and where it ends, and how strong it is there. */
  from:number, to:number, strong:number
  /** 1 a dry road. */
  dry:number
}
/** The same second gives the same shower. */
export function showerAt(t:number):ShowerState {
  return {
    light:ramp(t,[20,0],[50,.55],[58,.85],[pass,.85],[pass+30,0]),
    // Its first drops fall when it is here, and the last of it are single drops in the sun.
    falling:ramp(t,[49,0],[51,.12],[58,1],[pass+4,1],[pass+15,.22],[pass+30,.12],[pass+31,0]),
    // It stands over the sea, comes in, and lies over all of the valley until the sun runs up behind it.
    from:t<0?-1500:ramp(t,[0,-1300],[20,-1000],[55,0],[64,1800],[80,6000]),
    to:ramp(t,[pass-6,-6000],[pass-4,-2600],[pass+12,0],[pass+34,1150],[over,2100]),
    strong:ramp(t,[-8,0],[6,1],[pass+34,1],[over-4,0]),
    dry:ramp(t,[50,1],[62,0],[pass+30,0],[pass+50,1]),
  }
}
/** What the sky is asked for: a goal, and the seconds that a whole turn from sun to rain would take at this pace. */
const orders=[[20,.55,30/.55],[50,.85,8/.3],
  // The bed of the rain is let go only when no more is heard of it.
  [pass,.31,30/.85],[pass+19.1,0,30/.85]] as const

/** The bearing of the bow: away from the low sun of this sky (sky.ts). */
const bow=Math.atan2(.38,-.915)
/** What is worth looking at now, or nothing in particular. */
const bowSeen=(t:number)=>t>=pass&&t<pass+40
export const showerSubject=(t:number)=>t>=0&&t<50?seaward:bowSeen(t)?bow:undefined

export class ValleyWeather {
  private age=0
  private told=0
  constructor(private readonly ctx:Pick<FieldContext,'weather'>) {
    // Behind the loading card: every cloud is drawn again, for a dry beginning.
    ctx.weather!(0)
    this.lay()
  }
  get second() {return showerSecond(this.age)}
  get subject() {return showerSubject(this.second)}
  /** Its two feet stand 83 degrees apart: that takes a wider lens. */
  get wide() {return bowSeen(this.second)?8:0}
  update(dt:number) {
    if(!(dt>0))return
    // The sky's own step (sky-show.ts), so that the bow comes with the sun.
    this.age+=Math.min(dt,.1)
    const t=this.second
    if(t<this.last)this.told=0
    this.last=t
    for(;this.told<orders.length&&t>=orders[this.told][0];this.told++)this.ctx.weather!(orders[this.told][1],orders[this.told][2])
    this.lay()
  }
  private last=-Infinity
  private lay() {
    const {falling,from,to,strong,dry}=showerAt(this.second)
    calmShowers(falling,0,0)
    setFront(from,to,strong,dry)
  }
  dispose() {
    calmShowers()
    setFront()
  }
}

/** Only the rainy sky of High can turn. Everywhere else it rains as it always did. */
export const valleyWeather=(ctx:FieldContext)=>ctx.light==='rain'&&ctx.weather&&activeGraphics().shader==='high'?new ValleyWeather(ctx):undefined
