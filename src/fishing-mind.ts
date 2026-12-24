import * as T from 'three'
import { restPose, type FishPose, type Species } from './fishing-fish'

// How a fish of Áin moves and what it wants. It stands behind its stone with
// its nose in the current, sees the bait, comes closer, thinks better of it,
// and comes back. In the metres of the place, where the surface is y 0.
export type Wish='rest'|'look'|'stalk'|'nose'|'shy'|'take'|'held'|'free'

export class Swimmer {
  readonly at=new T.Vector3()
  readonly home=new T.Vector3()
  readonly goal=new T.Vector3()
  readonly pose:FishPose=restPose()
  readonly matrix=new T.Matrix4()
  yaw=0
  pitch=0
  roll=0
  speed=0
  wish:Wish='rest'
  age=0
  /** 0 to 1: how much it wants the bait. */
  keen=0
  /** The side it comes to the bait from, when the lens has a wish of its own. */
  readonly approach=new T.Vector3()
  private turning=0
  private beat=.2
  private shies=0
  constructor(readonly species:Species,readonly cm:number,readonly lot:number,home:T.Vector3) {
    this.pose.lot=lot
    this.pose.phase=lot*20
    this.home.copy(home)
    this.at.copy(home)
  }
  /** Metres from the nose to the tail. */
  get long() { return this.cm/100 }
  want(wish:Wish) {
    if(this.wish===wish)return
    this.wish=wish
    this.age=0
  }
  mouth(out:T.Vector3) { return out.set(.109*this.pose.bend,-.012,.49).applyMatrix4(this.matrix) }
  /** Put it somewhere, for whoever holds it. */
  place(at:T.Vector3,yaw:number,pitch:number,roll:number) {
    this.at.copy(at)
    this.yaw=yaw
    this.pitch=pitch
    this.roll=roll
  }
  /** Turns, swims and breathes. bait is where the lure hangs; flow the current along z. */
  update(dt:number,bait:T.Vector3|undefined,flow:number,time:number,eager=0) {
    this.age+=dt
    const {at,goal,wish,lot,pose}=this, L=this.long
    let pace=0, sharp=2.4, jaw=.06+.05*Math.sin(time*3.1+lot*9), gill=.25+.25*Math.sin(time*3.1+lot*9+1), look=false
    const upstream=flow>0?Math.PI:0
    if(wish==='rest') {
      // Holds its place: a little out, a little back.
      goal.set(this.home.x+.10*Math.sin(time*.5+lot*9),this.home.y+.03*Math.sin(time*.8+lot*5),this.home.z+.12*Math.sin(time*.37+lot*7))
      pace=.12
    } else if(wish==='look'&&bait) {
      goal.copy(at)
      look=true
      if(this.age>(.9-.6*eager))this.want('stalk')
    } else if(wish==='stalk'&&bait) {
      away.subVectors(at,bait)
      const d=away.length()
      if(this.approach.lengthSq()>0)away.lerp(this.approach,.85)
      goal.copy(bait).addScaledVector(away.normalize(),.42+L*.5)
      goal.y=bait.y-.07
      pace=.55+.6*eager
      look=d<.9+L*.5
      if(d<.55+L*.5)this.want('nose')
    } else if(wish==='nose'&&bait) {
      away.subVectors(at,bait).setY(0).normalize()
      if(this.approach.lengthSq()>0)away.lerp(this.approach,.8).normalize()
      const near=.5*L+.07+.22*Math.max(0,1-this.age/1.1)
      goal.copy(bait).addScaledVector(away,near)
      pace=.35
      look=true
      jaw=.10+.16*Math.max(0,Math.sin(time*7+lot))
      this.keen=Math.min(1,this.keen+dt*(.42+.8*eager))
      if(this.age>1.15&&this.shies<1&&this.keen<.95) {
        this.shies++
        this.want('shy')
      }
    } else if(wish==='shy'&&bait) {
      // It lets itself fall back a little, and never takes its eyes off it.
      away.subVectors(at,bait).setY(0).normalize()
      if(this.approach.lengthSq()>0)away.lerp(this.approach,.8).normalize()
      goal.copy(bait).addScaledVector(away,.62+L*.5)
      goal.y=bait.y-.12
      pace=.75
      look=true
      if(this.age>1.3-.5*eager)this.want('stalk')
    } else if(wish==='take'&&bait) {
      away.subVectors(at,bait).normalize()
      goal.copy(bait).addScaledVector(away,L*.44)
      pace=2.6
      sharp=9
      look=true
      jaw=T.MathUtils.smoothstep(this.age,.02,.2)
      gill=jaw
    } else if(wish==='free') {
      pace=this.age<.9?.22:2.4
      sharp=this.age<.9?1.5:5
    }
    if(wish!=='held') {
      dir.subVectors(goal,at)
      const far=dir.length(), brake=wish==='free'?1:Math.min(1,far*2.2)
      this.speed+=(pace*brake-this.speed)*(1-Math.exp(-dt*(wish==='take'||wish==='shy'?11:3.4)))
      if(far>.002)at.addScaledVector(dir.divideScalar(far),Math.min(far,this.speed*dt))
      const aim=look&&bait?dir.subVectors(bait,at):dir
      const flat=Math.hypot(aim.x,aim.z), still=wish==='rest'||(far<.05&&!look)
      const yaw=still?upstream+.10*Math.sin(time*.6+lot*8):Math.atan2(aim.x,aim.z), pitch=still?0:Math.max(-.7,Math.min(.7,Math.atan2(aim.y,Math.max(.05,flat))))
      const d=Math.atan2(Math.sin(yaw-this.yaw),Math.cos(yaw-this.yaw)), turn=d*(1-Math.exp(-dt*sharp))
      this.yaw+=turn
      this.pitch+=(pitch-this.pitch)*(1-Math.exp(-dt*3))
      this.turning+=((dt>0?turn/dt:0)-this.turning)*(1-Math.exp(-dt*8))
      this.roll+=(-.16*this.turning-this.roll)*(1-Math.exp(-dt*5))
    } else this.turning*=Math.exp(-dt*5)
    // The tail works harder the faster it goes, and never quite rests in a current.
    const work=wish==='held'?this.beat:Math.min(1,.16+.42*this.speed)
    this.beat+=(work-this.beat)*(1-Math.exp(-dt*7))
    pose.beat=this.beat
    pose.phase+=dt*(4.2+13*this.beat)*(1.25-.35*Math.min(1,L))
    pose.bend+=(Math.max(-.9,Math.min(.9,-this.turning*.16))-pose.bend)*(1-Math.exp(-dt*9))
    pose.jaw+=(jaw-pose.jaw)*(1-Math.exp(-dt*22))
    pose.gill=gill
    pose.fins=.5+.4*Math.sin(time*1.7+lot*5)*(1-Math.min(1,this.speed))-.25*Math.min(1,this.speed)
    this.settle()
  }
  /** For a fish on the line or in somebody's hands: 0 hangs still to 1 thrashes. */
  thrash(dt:number,force:number,jaw=.15) {
    this.wish='held'
    this.beat=force
    const {pose}=this
    pose.beat=.15+.85*force
    pose.phase+=dt*(5+16*force)
    pose.bend=.55*force*Math.sin(pose.phase*.55)
    pose.jaw+=(jaw-pose.jaw)*(1-Math.exp(-dt*12))
    pose.gill=.4+.3*Math.sin(pose.phase*.4)
    pose.fins=.6
    this.settle()
  }
  settle() {
    e.set(-this.pitch,this.yaw,this.roll,'YXZ')
    this.matrix.compose(this.at,q.setFromEuler(e),s.setScalar(this.long))
  }
}
const away=new T.Vector3(), dir=new T.Vector3(), s=new T.Vector3(), q=new T.Quaternion(), e=new T.Euler()
