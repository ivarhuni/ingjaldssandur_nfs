import { write } from './party/album'
import type { ValleyJournal } from './story-journal'
import type { Drive } from './types'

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
export const birdsKey='sandur.wildlife.v1.birds'

function storage() {
  try {return window.localStorage} catch {return undefined}
}

function pictures(store:Pick<Storage,'getItem'>|undefined) {
  try {const n=Number(store?.getItem(birdsKey));return Number.isInteger(n)&&n>0&&n<=wildlifeCount?n:0} catch {return 0}
}
/** How many birds they have a picture of, while there is one left to take. */
export const birdsAt=(store:Pick<Storage,'getItem'>|undefined=storage())=>pictures(store)%wildlifeCount
/** Three pictures are the whole album, also where nobody stayed for the last word. */
export function tellAlbum(valley:Pick<ValleyJournal,'finish'>,store:Pick<Storage,'getItem'>|undefined=storage()) {
  if(pictures(store)===wildlifeCount)valley.finish('birds',wildlifeCount)
}

// Pan the camera. Holding the accelerator follows the bird for a younger
// player. A second after a steady match the picture is taken by itself; the
// action button only takes it at once.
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
  private touched=false
  constructor(resume:boolean,private readonly store:Store|undefined=storage()) {
    try {
      const saved=resume?birdsAt(store):0
      if(saved) {
        this.phase='drive'
        this.index=saved
        this.target=positions[this.index]
      } else if(!resume||pictures(store))this.save(0)
    } catch { /* An unavailable save never prevents play. */ }
  }
  get count() {return this.index+Number(this.reward>0 || this.leaving || this.phase==='outro' || this.phase==='done')}
  get ready() {return this.phase==='drive' && this.focus>=1 && !this.reward && !this.leaving}
  /** Seconds a bird needs from outside the picture to where it goes to and fro. */
  private get arrival() {return this.index && this.motion?(edge-Math.abs(positions[this.index]))/this.pace:0}
  private get direction() {return this.index%2===0?1:-1}
  private get range() {return this.motion?.5+this.index*.1:0}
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
    const {arrival,direction,range,time}=this, home=positions[this.index]
    const t=time-arrival
    this.target=t<0?home+direction*this.pace*t:home+direction*range*Math.sin(t*.79)
    this.way=!this.motion?0:t<0?direction:direction*Math.sign(Math.cos(t*.79))
  }
  // A checkpoint holds at most three tiny in-game prints. Keep them separate
  // so a full storage quota cannot prevent saving the next simple count.
  print(index:number,frame?:string) {
    if(!Number.isInteger(index) || index<0 || index>=this.count)return
    const key=birdsKey+'.'+index
    try {
      const data=frame??this.store?.getItem(key)
      if(!data || data.length>96000 || !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(data))return
      if(frame)this.store?.setItem(key,frame)
      return data
    } catch {return undefined}
  }
  private save(count:number) {
    try {
      if(count){if(this.store)write(this.store,birdsKey,String(count))}
      else {
        this.store?.removeItem(birdsKey)
        for(let i=0;i<wildlifeCount;i++)this.store?.removeItem(birdsKey+'.'+i)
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
      else if(this.motion)this.leaving=true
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
      const amount=Math.abs(input.steer)
      if(input.item)this.canPose=false
      else if(amount<.2)this.canPose=true
      else if(this.canPose && amount>.55 && this.look!==Math.sign(input.steer)) {
        if(itemHeld?.())this.canPose=false
        else this.look=Math.sign(input.steer)
      }
      return
    }
    if(input.reset)this.aim=0
    this.time+=dt
    const steer=clamp(input.steer,1)
    const hand=input.throttle>.08 || Math.abs(steer)>.07
    this.idle=hand?0:this.idle+dt
    this.touched||=hand
    const track=input.throttle>.08 || this.idle>=patience
    this.walk()
    const gap=this.target-this.aim
    if(Math.abs(steer)>.07) this.aim=clamp(this.aim+steer*dt*1.37,1.43)
    // The lens does not run after a bird that is not in the picture yet.
    else if(track && Math.abs(gap)<1.4) this.aim+=clamp(gap,dt*1.06)
    // Nor does it lose one that is.
    if(this.time>=this.arrival) {
      const lost=this.target-this.aim-clamp(this.target-this.aim,.62)
      this.aim+=clamp(lost,dt*1.06)
    }
    const close=Math.abs(this.target-this.aim)<.3 && this.time>=free
    this.focus=close && this.started ? Math.min(1,this.focus+dt/6) : Math.max(0,this.focus-dt*.35)
    if(this.ready) {
      this.way=this.still=0
      this.canPose=Math.abs(steer)<.2
      return 'ready'
    }
  }
}
