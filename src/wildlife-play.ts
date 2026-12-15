import type { Drive } from './types'

export type WildlifeKind = 'fishing'|'birds'
type Phase = 'intro'|'drive'|'outro'|'done'
type Store = Pick<Storage,'getItem'|'setItem'|'removeItem'>
const clamp=(n:number,limit:number)=>Math.max(-limit,Math.min(limit,n))
const positions=[-.87,.97,-.7]
export const wildlifeCount=positions.length

function storage() {
  try {return window.localStorage} catch {return undefined}
}

// Move the float along the current or pan the camera. Holding the accelerator
// follows the animal for a younger player. A steady match gives their partner
// an unlimited turn, even after the driver lets go to reach the action button.
export class WildlifePlay {
  phase:Phase='intro'
  index=0
  aim=0
  target=positions[0]
  focus=0
  time=0
  motion=true
  reward=0
  tip=0
  look=0
  private canPose=false
  private held=false
  private key:string
  private started=false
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
  get count() {return this.index+Number(this.reward>0 || this.phase==='outro' || this.phase==='done')}
  get ready() {return this.phase==='drive' && this.focus>=1 && !this.reward}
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
    if(this.reward) {
      this.reward=Math.min(1,this.reward+dt/1.85)
      if(this.reward<1)return
      this.reward=0
      this.look=0
      if(this.index===wildlifeCount-1) {
        this.phase='outro'
        return
      }
      this.index++
      this.target=positions[this.index]
      this.focus=this.time=0
      this.started=false
      return
    }
    if(this.ready) {
      if(pressed) {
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
    this.tip=pressed ? 1.35 : Math.max(0,this.tip-dt)
    const steer=clamp(input.steer,1)
    const track=input.throttle>.08
    const direction=this.index%2===0?1:-1
    // Keep the first sighting easy to find. Later subjects range farther.
    const range=this.motion?.24+this.index*.09:0
    this.target=positions[this.index]+direction*range*Math.sin(this.time*(this.kind==='birds'?.79:1.17))
    if(Math.abs(steer)>.07) this.aim=clamp(this.aim+steer*dt*1.37,1.43)
    else if(track) this.aim+=clamp(this.target-this.aim,dt*1.06)
    this.started ||= track || Math.abs(steer)>.07
    const close=Math.abs(this.target-this.aim)<.24
    const duration=(this.kind==='birds'?.78:1.28)+this.index*.23
    this.focus=close && this.started ? Math.min(1,this.focus+dt/duration) : Math.max(0,this.focus-dt*.35)
    if(this.ready) {
      this.tip=0
      this.canPose=this.kind==='birds' && Math.abs(steer)<.2
      return 'ready'
    }
  }
}
