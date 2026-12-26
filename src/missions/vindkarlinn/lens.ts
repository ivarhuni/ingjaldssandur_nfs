import { Vector3 } from 'three'
import { men, type Play } from './play'

// The lens behind the car. It runs on the car's own track, so whatever the car
// has passed the lens passes too, a few metres later. Close behind the car on
// the way; before a big man it draws back, so that he and the car both fit. When
// he folds it slows down beside him until he has sprung up again, and closes up.

const clamp=(v:number,a=0,b=1)=>v<a?a:v>b?b:v
const smooth=(v:number,a:number,b:number)=>{const u=clamp((v-a)/(b-a));return u*u*(3-2*u)}
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const at=new Vector3(),look=new Vector3()
/** Metres between two marks of the track, the most it falls behind, and the size for which it stands closest. */
const mark=.5,most=12,small=men[0].size

export class Lens {
  readonly eye=new Vector3()
  readonly aim=new Vector3()
  fov=54
  private size=3.6
  /** Metres it stands back, how much farther it has fallen behind, and how fast it does. */
  private back=8
  private lag=0
  private rate=0
  /** Where the car has been, the newest last. */
  private readonly track:{x:number,z:number}[]=[]
  /** Which way the car stood, and radians a second it turns. */
  private yaw=0
  private turning=0
  /** The man it goes past, on which side, and metres beside the track. */
  private past=-1
  private hand=1
  private wish=0
  private shift=0
  constructor(private readonly play:Play) {this.cut()}
  /** There at once. */
  cut() {
    const {ride}=this.play,{track}=this,s=Math.sin(ride.yaw),c=Math.cos(ride.yaw)
    this.size=small;this.back=this.far();this.lag=this.rate=this.turning=0;this.yaw=ride.yaw;this.past=-1;this.wish=this.shift=0
    track.length=0;for(let d=40;d>=0;d-=mark)track.push({x:ride.x-s*d,z:ride.z+c*d})
    this.place(at);this.eye.copy(at);this.look(look);this.aim.copy(look)
  }
  private far() {return 5.4+.74*this.size}
  /** For whom there has to be room: whoever has just folded, and the one the car drives up to. */
  private get wants() {
    const {ride,step,man,folded,fallen}=this.play,m=men[man],dx=m.x-ride.x,dz=m.z-ride.z,far=Math.hypot(dx,dz)
    if(folded<this.rests-.6)return men[fallen].size
    return step==='rise'||step==='fold'&&far<52&&dx*Math.sin(ride.yaw)-dz*Math.cos(ride.yaw)>.75*far?m.size:small
  }
  /** Seconds until he stands again. */
  private get rests() {return 1.4+.08*men[this.play.fallen].size}

  private follow() {
    const {track}=this,{x,z}=this.play.ride,far=(p:{x:number,z:number})=>Math.hypot(p.x-x,p.z-z)
    // Backwards it goes back along the same track.
    while(track.length>2&&far(track[track.length-2])<=mark)track.pop()
    if(far(track[track.length-1])>=mark)track.push({x,z})
    if(track.length>400)track.splice(0,160)
  }
  /** Where it stands on the track behind the car, and beside the man on the way: never through him. */
  private place(out:Vector3,dt=0) {
    const {track}=this,{ride,floor,side,folded,fallen}=this.play;let left=this.back+this.lag,i=track.length-1,x=ride.x,z=ride.z,dx=Math.sin(ride.yaw),dz=-Math.cos(ride.yaw)
    for(;i>=0&&left>0;i--) {
      const p=track[i],d=Math.hypot(x-p.x,z-p.z)
      if(d<1e-3)continue
      dx=(x-p.x)/d;dz=(z-p.z)/d;const go=Math.min(left,d);x-=dx*go;z-=dz*go;left-=go
    }
    x-=dx*left;z-=dz*left
    // He has just folded: it begins to go round him, on the side where the car will be seen beyond him.
    if(folded<.1&&this.past!==fallen){this.past=fallen;this.hand=-side}
    let goal=0
    if(this.past>=0) {
      const m=men[this.past],along=(x-m.x)*dx+(z-m.z)*dz,clear=this.clear(m.size)
      goal=this.hand*clear*(1-smooth(along,clear*.5,clear*.5+14))
      if(along>clear*.5+14||along<-60)this.past=-1
    }
    const k=1-Math.exp(-dt*3);this.wish+=(goal-this.wish)*k;this.shift+=(this.wish-this.shift)*k
    x-=dz*this.shift;z+=dx*this.shift
    for(const m of men){const ox=x-m.x,oz=z-m.z,d=Math.hypot(ox,oz)||1,r=.8*this.clear(m.size);if(d<r){x=m.x+ox/d*r;z=m.z+oz/d*r}}
    out.set(x,Math.max(floor(ride.x,ride.z)+1.75+.16*this.size,floor(x,z)+1.4),z)
  }
  /** Metres from the middle of a man: his arms go over it, or do not reach it. */
  private clear(size:number) {return 5+.26*size}
  private look(out:Vector3) {
    const {play}=this,{ride,step,man,folded}=play,yaw=ride.yaw+clamp(this.turning*.6,-.45,.45)
    out.set(ride.x+Math.sin(yaw)*5,ride.y+1,ride.z-Math.cos(yaw)*5)
    // He belongs in the picture as well: the one who lies there, and the one it is about.
    const fallen=folded<this.rests+.8,m=men[fallen?play.fallen:man]
    if(!fallen&&step!=='fold'&&step!=='rise')return
    const dx=m.x-this.eye.x,dz=m.z-this.eye.z,far=Math.hypot(dx,dz)||1,off=Math.abs(wrap(Math.atan2(dx,dz)-Math.atan2(out.x-this.eye.x,out.z-this.eye.z)))
    const near=1-smooth(far,46,70),much=(1-smooth(off,.35,1.25))*near*(fallen?.42:.25)
    out.x+=(m.x-out.x)*much;out.z+=(m.z-out.z)*much
    // The big one from his feet to his hair.
    const flat=Math.hypot(out.x-this.eye.x,out.z-this.eye.z)||1,feet=ride.y-this.eye.y,tall=.5*(Math.atan(feet/far)+Math.atan((feet+m.size*1.08)/far)),now=Math.atan((out.y-this.eye.y)/flat)
    out.y=this.eye.y+Math.tan(now+(tall-now)*smooth(m.size/far,.12,.5)*(1-smooth(off,.5,1.1))*near)*flat
  }
  update(dt:number) {
    if(dt<=0)return
    const {play,eye,aim}=this,{ride,folded}=play
    this.follow()
    this.turning+=(wrap(ride.yaw-this.yaw)/dt-this.turning)*(1-Math.exp(-dt*4));this.yaw=ride.yaw
    this.size+=(this.wants-this.size)*(1-Math.exp(-dt*1.1));this.back+=(this.far()-this.back)*(1-Math.exp(-dt*2))
    // Slowly past him while he lies there, and then a little faster than the car until it has it again.
    const want=folded<this.rests?Math.min(.9*Math.max(0,ride.speed),(most-this.lag)*1.6):-Math.min(4.6,this.lag*1.1)
    this.rate+=(want-this.rate)*(1-Math.exp(-dt*(folded<this.rests?4:1.6)));this.lag=clamp(this.lag+this.rate*dt,0,most)
    this.place(at,dt)
    eye.lerp(at,1-Math.exp(-dt*8));eye.y=Math.max(eye.y,play.floor(eye.x,eye.z)+1.4)
    this.look(look);aim.lerp(look,1-Math.exp(-dt*4))
    this.fov+=(54+.7*(this.size-3.6)-this.fov)*(1-Math.exp(-dt*2))
  }
}
