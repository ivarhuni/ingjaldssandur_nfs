// What a drive leaves on the windscreen, and when the wipers take it away
// again. Only numbers live here; the shader in glass.ts draws them.
import * as T from 'three'
import { mix } from './trim'

/** One stroke of the wipers up and home again, seconds. */
export const strokeTime=1.25
/** How many clods of mud the glass can hold. */
export const spots=5

export interface Weather {
  /** 0 dry .. 1 full rain. */
  wet:number
  time:number
  speed:number
  /** Winter outside. */
  cold?:boolean
  /** How rough the road is under the car, 0..1, and how hard it came down in this frame, m/s. */
  rough?:number
  slam?:number
}

const hash=(k:number, salt:number)=>{ const q=Math.sin((k+1)*12.9898+salt*78.233)*43758.5453; return q-Math.floor(q) }

export class Weathering {
  /** Dust outside the arcs of the blades and inside them, 0..1. */
  outside=.30
  inside=.10
  ice=0
  /** Where, how big, and 1 fresh .. 0 dry and gone. */
  readonly mud=Array.from({length:spots},()=>new T.Vector4(0,0,0,0))
  /** How far the blades are in their stroke, or -1 at rest. */
  phase=-1
  /** Seconds since they set off, and how long they lay still before that. */
  since=99
  rested=99
  private wait=.9
  private owed=0
  private gravel=0
  private clods=0

  /** `reaches`: does a blade pass this point of the glass? */
  constructor(private readonly wide:number, private readonly tall:number, private readonly reaches:(x:number, y:number)=>boolean) {}

  /** The start of a race: a glass that has seen the way here. */
  reset() {
    this.outside=.30; this.inside=.10; this.ice=0
    this.phase=-1; this.since=this.rested=99; this.wait=.9; this.owed=this.gravel=0
    for (const m of this.mud) m.w=0
  }

  update(dt:number, w:Weather) {
    const raining=w.wet>.02
    // A rough road at speed takes about a minute to cloud the glass. Rain washes it.
    this.gravel+=((w.rough ?? 0)-this.gravel)*(1-Math.exp(-dt*1.5))
    const rate=raining ? -.12*w.wet : w.cold ? .002 : .016*this.gravel*Math.min(1.2,w.speed/45)
    this.outside=T.MathUtils.clamp(this.outside+rate*dt,raining ? .02 : .12,1)
    this.inside=T.MathUtils.clamp(this.inside+rate*dt,.03,1)
    this.ice+=((w.cold ? 1 : 0)-this.ice)*(this.ice ? 1-Math.exp(-dt*.6) : 1)
    if (!raining && !w.cold && (w.slam ?? 0)>4.5) this.splash(w.slam!)
    for (const m of this.mud) m.w=Math.max(0,m.w-dt/24)
    if (this.inside>.62) { this.owed=Math.max(this.owed,2); this.wait=0 }

    // Light rain gets a stroke now and then, snow a slow one, a dry glass only when it needs it.
    const gap=raining ? Math.max(0,.5-w.wet)*8 : w.cold ? 6.5 : Infinity
    if (gap===Infinity && !this.owed) this.wait=.9
    else this.wait=Math.min(this.wait-dt,gap)
    if (this.phase<0) {
      this.rested+=dt
      if (this.wait>0) return
      this.phase=this.since=0
    }
    this.since+=dt
    this.phase+=dt/strokeTime
    if (this.phase<1) return
    // Home again: the blades have been everywhere in their arcs.
    this.inside=.03
    for (const m of this.mud) if (this.reaches(m.x,m.y)) m.w=0
    this.owed=Math.max(0,this.owed-1)
    if (this.owed || gap===0) this.phase%=1
    else { this.phase=-1; this.rested=0; this.wait=gap }
  }

  /** Coming down hard throws up what lies on the road. The driver wipes a moment later. */
  private splash(slam:number) {
    for (let i=Math.min(3,1+Math.floor((slam-4.5)/2.5));i--;) {
      const k=this.clods++, m=this.mud[k%spots]!, side=hash(k,3)<.5 ? -1 : 1
      m.set(side*mix(.10,.42,hash(k,7))*this.wide,mix(.10,.62,hash(k,11))*this.tall,mix(.008,.021,hash(k,17)**2),1)
      // Never straight in front of the driver's eyes.
      if (Math.abs(m.x+.26*this.wide)<.10) m.x+=.20
    }
    this.owed=Math.max(this.owed,2)
  }
}
