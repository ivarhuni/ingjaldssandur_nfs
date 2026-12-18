import { FixedClock, fixedStep } from './fixed-clock'
import type { Drive } from './types'

// lift is the story seat's height axis (decision P12): up means up.
type Controls=Drive & {lift?:number}
// A hand on the height moves the drone at this many m/s between a floor
// and a ceiling. Let go, she stays at that height (hands off means
// hover); guidance takes the height back once the pedal flies her again.
const liftRate=5,lowest=2.5,highest=24,handHold=1.5

// Temporary pens and grazing spots for this episode in the Brekka coordinate
// frame. The opening faces +X. Keep all three approaches in the meadow.
export const fold = {x:42, z:17}
const groups = [
  {x:77,z:23,count:2},
  {x:89,z:104,count:3},
  {x:181,z:7,count:4},
]
export const flockSize=groups.reduce((sum,g)=>sum+g.count,0)
type Point={x:number,z:number}
type Progress={groups:0|1|2,completed:boolean}
type Store=Pick<Storage,'getItem'|'setItem'>
const key='sandur.shepherd.v1'
const pending=new WeakMap<Store,string>()
let session:string|null=null
const memory:Store={getItem:()=>session,setItem:(_,s)=>{session=s}}
function storage() {
  try {return window.localStorage} catch {return memory}
}

export function shepherdProgress(store:Store=storage()):Progress {
  try {
    const value=JSON.parse(pending.get(store)??store.getItem(key)??'null')
    if(value && typeof value.completed==='boolean' &&
      (value.groups===0||value.groups===1||value.groups===2))return value
  } catch { /* No saved flight. */ }
  return {groups:0,completed:false}
}
function save(store:Store,progress:Progress) {
  const text=JSON.stringify(progress)
  try {store.setItem(key,text);pending.delete(store)}
  catch {pending.set(store,text)}
}
const clamp=(x:number,min:number,max:number)=>Math.min(max,Math.max(min,x))
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
const heading=(a:Point,b:Point)=>Math.atan2(b.x-a.x,a.z-b.z)
const angle=(n:number)=>Math.atan2(Math.sin(n),Math.cos(n))
function grazing(round:number) {
  return groups.flatMap(({x,z,count},group)=>Array.from({length:count},(_,i)=>{
    const slot=(i-(count-1)/2)*2.35
    const home={x:fold.x-9+group*3,z:fold.z+slot}
    const start={x:x+(i%2)*2.7,z:z+slot*(group===2?1.9:1.32)}
    const safe=group<round
    return {...(safe?home:start),group,home,start,safe,slot,vx:0,vz:0,
      yaw:angle(i*2.4+group),cycle:i*2.1,black:i===0 && group!==0}
  }))
}

export class ShepherdPlay {
  phase:'intro'|'drive'|'outro'|'done'='intro'
  round:number
  readonly flock
  private readonly journal
  readonly drone={x:fold.x+1,z:fold.z,altitude:5,yaw:0,vx:0,vz:0}
  readonly target={x:0,z:0}
  private readonly center={x:0,z:0}
  private readonly rear={x:0,z:0}
  private manual=0
  private held=false
  private action=false
  private turn=0
  private callTime=0
  private readonly clock=new FixedClock()
  private handAlt?:number
  private handIdle=0
  private holding=false
  free=false
  found=false
  guided=false
  time=0
  pulse=0
  celebration=0
  constructor(resume:boolean,private readonly store:Store=storage()) {
    this.journal=shepherdProgress(store)
    this.round=resume?this.journal.groups:0
    this.flock=grazing(this.round)
    if(!resume)this.saveProgress()
    this.aim()
    this.drone.yaw=heading(this.drone,this.target)
  }

  get safe(){return this.flock.reduce((n,a)=>n+Number(a.safe),0)}
  get remaining(){return this.flock.reduce((n,a)=>n+Number(a.group===this.round&&!a.safe),0)}
  get distance(){return dist(this.drone,this.target)}
  get bearing(){return angle(heading(this.drone,this.target)-this.drone.yaw)}
  get herding(){return this.found && dist(this.drone,this.rear)<6}
  get calling(){return this.callTime>0}

  private saveProgress() {
    const done=this.round===groups.length
    save(this.store,{groups:done?0:this.round as Progress['groups'],completed:done||this.journal.completed})
  }
  advance() {
    if(this.phase==='intro')this.phase='drive'
    else if(this.phase==='outro')this.phase='done'
  }

  // Swing around the side instead of flying directly over grazing sheep.
  // Update the centre as they enter the pen so a straggler keeps the guide.
  private aim() {
    const {center,rear,target,drone}=this
    center.x=center.z=0
    let n=0
    for(const a of this.flock)if(a.group===this.round&&!a.safe) {
      center.x+=a.x; center.z+=a.z; n++
    }
    if(!n)return
    center.x/=n; center.z/=n
    const dx=Math.max(3,center.x-fold.x),dz=center.z-fold.z
    const r=Math.hypot(dx,dz),ux=dx/r,uz=dz/r
    rear.x=Math.max(fold.x+7,center.x+ux*10.5)
    rear.z=center.z+uz*10.5
    if(!this.found && dist(drone,center)<(this.calling?26:16))this.found=true
    Object.assign(target,this.found?rear:center)
    if(this.found && (drone.x-center.x)*ux+(drone.z-center.z)*uz<1) {
      target.x=center.x+ux*3-uz*11
      target.z=center.z+uz*3+ux*11
    }
  }

  update(dt:number,input:Controls) {
    if(this.phase!=='drive')return
    if(input.handbrake&&!this.held)this.free=!this.free
    this.held=input.handbrake
    if(input.reset) {
      this.free=false
      this.manual=0
      this.turn=0
      this.drone.yaw=heading(this.drone,this.target)
      this.drone.vx=this.drone.vz=0
      this.handAlt=undefined
    }
    if(input.item&&!this.action) {
      this.callTime=4
      this.pulse=1
    }
    this.action=!!input.item
    const lift=Number.isFinite(input.lift)?clamp(input.lift!,-1,1):0
    this.holding=Math.abs(lift)>(this.holding?.06:.1)
    // The flock and the drone step on the shared fixed 120 Hz clock.
    this.clock.add(Math.min(.1,dt))
    const step=fixedStep
    while(this.phase==='drive' && this.clock.step()) {
      this.time+=step
      this.callTime=Math.max(0,this.callTime-step)
      this.pulse=Math.max(0,this.pulse-step*.7)
      this.celebration=Math.max(0,this.celebration-step)
      this.aim()
      this.fly(step,input,this.holding?lift:0)
      this.gather(step)
    }
    this.clock.settle()
  }

  private fly(dt:number,input:Drive,lift=0) {
    const d=this.drone
    const steering=Math.abs(input.steer)>.08
    this.manual=steering?.95:Math.max(0,this.manual-dt)
    this.guided=!this.free && !this.manual && input.throttle>.01 && !input.brake
    const throttle=input.throttle*(1-input.brake)
    const cruise=(input.boost?23:14)*(this.guided?Math.max(.24,throttle):throttle)
    let vx=0,vz=0
    if(this.guided) {
      // A quad can strafe while looking at the sheep. Near the rear position
      // the camera looks over the flock all the way into the pen.
      const range=this.distance
      const speed=Math.min(cruise,range*2.35)
      const motion=speed/Math.max(.01,range)
      vx=(this.target.x-d.x)*motion; vz=(this.target.z-d.z)*motion
      const watch=this.found&&dist(d,this.center)<24?this.center:this.target
      const gap=angle(heading(d,watch)-d.yaw)
      this.turn=clamp(gap*4,-2.55,2.55)
    } else {
      this.turn+=(input.steer*2.36-this.turn)*Math.min(1,dt*12)
      vx=Math.sin(d.yaw)*cruise; vz=-Math.cos(d.yaw)*cruise
    }
    d.yaw=angle(d.yaw+this.turn*dt)
    const response=dt*(input.brake?10:5)
    d.vx+=(vx-d.vx)*response; d.vz+=(vz-d.vz)*response
    d.x=clamp(d.x+d.vx*dt,-390,395)
    d.z=clamp(d.z+d.vz*dt,-445,465)
    // Climb over Brekka, the barns and wires, and come low in the pasture.
    const clearance=clamp((106-Math.hypot(d.x-12,d.z+31))/36,0,1)*
      clamp((12-d.z)/18,0,1)
    if(lift) {
      this.handAlt=clamp((this.handAlt??d.altitude)+lift*liftRate*dt,lowest,highest)
      this.handIdle=0
    } else if(this.handAlt!==undefined) {
      this.handIdle+=dt
      if(this.guided && this.handIdle>handHold)this.handAlt=undefined
    }
    const preset=this.guided&&this.found&&this.distance<13?4.25:input.boost?14:input.brake?3.5:6
    const height=this.handAlt??preset
    d.altitude+=((Math.max(height,height+(19-height)*clearance))-d.altitude)*dt*2
  }

  private gather(dt:number) {
    const {drone,round,center,flock}=this
    const range=dist(drone,this.rear)
    // The bell carries a little farther. Off the rear quarter the flock
    // curves away from the drone and slows until the pilot swings back.
    const pressure=this.found?clamp(((this.calling?23:15)-range)/9,0,1):0
    let left=0
    for(const a of flock) {
      if(a.safe) {
        a.yaw+=clamp(angle(Math.PI/2+.45*Math.sin(a.slot*3)-a.yaw),-dt*1.8,dt*1.8)
        continue
      }
      if(a.group!==round)continue
      let tx=a.start.x,tz=a.start.z
      const near=a.x<fold.x+6
      const inside=a.x<=fold.x
      const walking=this.found&&(pressure>0||inside)
      if(walking) {
        // Line up with the open gate before crossing the fence line, even
        // after a long sideways detour or a shallow approach from the south.
        const aligned=Math.abs(a.z-a.home.z)<1.6
        tx=inside||near&&aligned?a.home.x:fold.x+3
        tz=a.home.z
      } else if(this.found) {
        tx=a.x;tz=a.z
      } else {
        tx+=1.1*Math.sin(this.time*.32+a.slot)
        tz+=.8*Math.cos(this.time*.41+a.slot)
      }
      const dx=tx-a.x,dz=tz-a.z
      const r=Math.hypot(dx,dz)
      const pace=inside?2.9:(this.calling?5.5:4.15)*pressure
      const speed=Math.min(walking?pace:.48,r*1.8)
      const pull=speed/Math.max(.05,r)
      let vx=dx*pull,vz=dz*pull
      if(walking&&!near) {
        const crowd=dist(a,center)
        // Separation, cohesion and a small sideways response to the pilot
        // preserve the flock without ever steering it back toward the sheds.
        const drift=clamp((this.rear.z-drone.z)*.14,-.7,.7)
        vz+=drift*pressure*clamp((a.x-fold.x-8)/15,0,1)
        const join=clamp((crowd-4)*.06,0,.27)*pressure
        vx+=(center.x-a.x)*join
        vz+=(center.z+a.slot-a.z)*join
        for(const b of flock)if(b!==a&&!b.safe&&b.group===round) {
          const gap=dist(a,b)
          if(gap>=2)continue
          const spread=(2-gap)*2/Math.max(.05,gap)
          vx+=(a.x-b.x)*spread;vz+=(a.z-b.z)*spread
        }
      }
      a.vx+=(vx-a.vx)*dt*6
      a.vz+=(vz-a.vz)*dt*6
      const stride=Math.hypot(a.vx,a.vz)*dt
      if(stride>.001)a.yaw+=clamp(angle(Math.atan2(a.vx,a.vz)-a.yaw),-dt*5,dt*5)
      a.cycle+=stride*4.5
      a.x+=a.vx*dt;a.z+=a.vz*dt
      if(inside&&r<.18) {
        a.safe=true
        a.vx=a.vz=0
      } else left++
    }
    if(left)return
    this.round++
    this.found=false
    this.celebration=2
    this.saveProgress()
    if(this.round===groups.length)this.phase='outro'
    else this.aim()
  }
}
