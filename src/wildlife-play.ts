import type { Drive } from './types'

export type WildlifeKind = 'fishing'|'birds'
type Phase = 'intro'|'drive'|'outro'|'done'
type Store = Pick<Storage,'getItem'|'setItem'|'removeItem'>
const clamp=(n:number,limit:number)=>Math.max(-limit,Math.min(limit,n))
const positions=[-.87,.97,-.7]
/** Outside the picture, wherever the lens may stand. */
const edge=2.6
/** Seconds in which a bird only walks, and nothing is asked. */
const free=6
/** Seconds without a hand on the keys before the camera follows by itself. */
const patience=20
export const wildlifeCount=positions.length

function storage() {
  try {return window.localStorage} catch {return undefined}
}

// Move the float along the current or pan the camera. Holding the accelerator
// follows the animal for a younger player. A second after a steady match the
// picture is taken by itself; the action button only takes it at once.
export class WildlifePlay {
  phase:Phase='intro'
  index=0
  aim=0
  target=positions[0]
  focus=0
  time=0
  motion=true
  reward=0
  look=0
  /** The bird that was photographed walks out of the picture. */
  leaving=false
  /** 1 or -1: the way the bird walks. 0: it stands. */
  way=0
  private still=0
  private idle=0
  private canPose=false
  private held=false
  private key:string
  private touched=false
  constructor(readonly kind:WildlifeKind,resume:boolean,private readonly store:Store|undefined=storage()) {
    this.key='sandur.wildlife.v1.'+kind
    try {
      const saved=Number(store?.getItem(this.key))
      if(resume && Number.isInteger(saved) && saved>0 && saved<=wildlifeCount) {
        this.phase=saved===wildlifeCount?'outro':'drive'
        this.index=Math.min(wildlifeCount-1,saved)
        this.target=positions[this.index]
      } else if(!resume)this.save(0)
    } catch { /* An unavailable save never prevents play. */ }
  }
  get count() {return this.index+Number(this.reward>0 || this.leaving || this.phase==='outro' || this.phase==='done')}
  get ready() {return this.phase==='drive' && this.focus>=1 && !this.reward && !this.leaving}
  /** Seconds a bird needs from outside the picture to where it goes to and fro. */
  private get arrival() {return this.kind==='birds' && this.index && this.motion?(edge-Math.abs(positions[this.index]))/this.pace:0}
  private get direction() {return this.index%2===0?1:-1}
  private get range() {return !this.motion?0:this.kind==='birds'?.5+this.index*.1:.24+this.index*.09}
  private get pace() {return .79*(.5+this.index*.1)}
  private get started() {return this.touched || this.idle>=patience}
  /** The next one, from the side where it lives. */
  private next() {
    this.index++
    this.leaving=false
    this.focus=this.time=this.look=this.idle=this.still=0
    this.touched=false
    this.walk()
  }
  private walk() {
    const {arrival,direction,range,time}=this, home=positions[this.index], birds=this.kind==='birds'
    const t=time-arrival
    this.target=t<0?home+direction*this.pace*t:home+direction*range*Math.sin(t*(birds?.79:1.17))
    this.way=!birds||!this.motion?0:t<0?direction:direction*Math.sign(Math.cos(t*.79))
  }
  // A checkpoint holds at most three tiny in-game prints. Keep them separate
  // so a full storage quota cannot prevent saving the next simple count.
  print(index:number,frame?:string) {
    if(this.kind!=='birds' || !Number.isInteger(index) || index<0 || index>=this.count)return
    const key=this.key+'.'+index
    try {
      const data=frame??this.store?.getItem(key)
      if(!data || data.length>96000 || !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(data))return
      if(frame)this.store?.setItem(key,frame)
      return data
    } catch {return undefined}
  }
  private save(count:number) {
    try {
      if(count)this.store?.setItem(this.key,String(count))
      else {
        this.store?.removeItem(this.key)
        if(this.kind==='birds')for(let i=0;i<wildlifeCount;i++)this.store?.removeItem(this.key+'.'+i)
      }
    } catch { /* A full store leaves this session playable. */ }
  }
  advance() {
    if(this.phase==='intro') this.phase='drive'
    else if(this.phase==='outro') {
      this.phase='done'
      this.save(0)
    }
  }
  update(dt:number,input:Drive,itemHeld?:()=>boolean) {
    const pressed=input.item && !this.held
    this.held=!!input.item
    if(this.phase!=='drive' || dt<=0)return
    if(this.leaving) {
      const out=positions[this.index]<0?-1:1
      this.way=out
      this.target+=out*this.pace*dt
      if(Math.abs(this.target)>=edge)this.next()
      return
    }
    if(this.reward) {
      this.reward=Math.min(1,this.reward+dt/1.85)
      if(this.reward<1)return
      this.reward=0
      this.look=0
      if(this.index===wildlifeCount-1)this.phase='outro'
      else if(this.kind==='birds'&&this.motion)this.leaving=true
      else this.next()
      return
    }
    if(this.ready) {
      this.still+=dt
      if(pressed || this.still>=1) {
        this.reward=.001
        this.save(this.count)
        return 'caught'
      }
      // A nudge after centring chooses a pose. Holding the approach turn
      // or the shutter into the gold frame must not choose one.
      if(this.kind==='birds') {
        const amount=Math.abs(input.steer)
        if(input.item)this.canPose=false
        else if(amount<.2)this.canPose=true
        else if(this.canPose && amount>.55 && this.look!==Math.sign(input.steer)) {
          if(itemHeld?.())this.canPose=false
          else this.look=Math.sign(input.steer)
        }
      }
      return
    }
    if(input.reset)this.aim=0
    this.time+=dt
    const steer=clamp(input.steer,1), birds=this.kind==='birds'
    const hand=input.throttle>.08 || Math.abs(steer)>.07
    this.idle=hand?0:this.idle+dt
    this.touched||=hand
    const track=input.throttle>.08 || this.idle>=patience
    this.walk()
    const gap=this.target-this.aim, near=birds?.3:.24
    if(Math.abs(steer)>.07) this.aim=clamp(this.aim+steer*dt*1.37,1.43)
    // The lens does not run after a bird that is not in the picture yet.
    else if(track && (!birds || Math.abs(gap)<1.4)) this.aim+=clamp(gap,dt*1.06)
    // Nor does it lose one that is.
    if(birds && this.time>=this.arrival) {
      const lost=this.target-this.aim-clamp(this.target-this.aim,.62)
      this.aim+=clamp(lost,dt*1.06)
    }
    const close=Math.abs(this.target-this.aim)<near && (!birds || this.time>=free)
    const duration=birds?6:1.28+this.index*.23
    this.focus=close && this.started ? Math.min(1,this.focus+dt/duration) : Math.max(0,this.focus-dt*.35)
    if(this.ready) {
      this.way=this.still=0
      this.canPose=birds && Math.abs(steer)<.2
      return 'ready'
    }
  }
}
