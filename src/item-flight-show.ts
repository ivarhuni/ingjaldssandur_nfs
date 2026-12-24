import * as T from 'three'
import { flightCentre, flightOf, touchdowns, blows } from './item-flight'
import { grains } from './flames'
import type { ShowLayer } from './item-show'
import type { ReactionMark } from './reaction-pose'
import { threadEnd, type ThreadEnd } from './smoke-thread'

// What a thrown car leaves behind it: a smoking spiral through the air, sparks
// and dust where it comes down, and more sparks while it slides back into line.
// The thread and the sparks are thrown once, whoever looks; the dust stands on
// the road where the car touched it and is drawn for each lens.

const clouds=20, dustLife=1.5
interface Cloud { x:number; y:number; z:number; wx:number; wz:number; at:number; power:number; lot:number }
interface Seen { mark?:ReactionMark; react:number; x:number; y:number; z:number; ends:[ThreadEnd,ThreadEnd] }

const at=new T.Vector3(), way=new T.Vector3(), corner=new T.Vector3(), up=new T.Vector3(0,1,0)
const spark=0xffb45a, soot=0x8f8880

export class FlightFx {
  private readonly cars=new Map<T.Object3D,Seen>()
  private readonly dust:Cloud[]=Array.from({length:clouds},()=>({x:0,y:0,z:0,wx:0,wz:0,at:-99,power:0,lot:0}))
  private next=0
  // How hard each touchdown of this frame was, for whoever makes the noise.
  readonly touched:{root:T.Object3D, blow:number, height:number}[]=[]

  constructor(private readonly layer:ShowLayer, private readonly ground:()=>number) {}

  reset() {
    this.cars.clear()
    for(const c of this.dust)c.at=-99
    this.next=0
  }
  begin() {this.touched.length=0}

  /** After the car is posed. dt is 0 for a second lens on the same instant. */
  car(root:T.Object3D, mark:ReactionMark|null, react:number, speed:number, time:number, dt:number) {
    let seen=this.cars.get(root)
    if(!seen)this.cars.set(root,seen={react:0,x:0,y:0,z:0,ends:[threadEnd(),threadEnd()]})
    const f=mark ? flightOf(mark) : undefined
    if(!mark || !f){seen.mark=undefined;return}
    const last=seen.mark===mark ? seen.react : 0, {sparks,threads}=this.layer
    // The guest gets a fresh copy of the mark with every packet.
    if(seen.mark && seen.mark!==mark && (seen.mark.seed!==mark.seed || seen.mark.pose!==mark.pose))seen.react=0
    const from=seen.mark && seen.mark.seed===mark.seed && seen.mark.pose===mark.pose ? seen.react : last
    seen.mark=mark
    seen.react=react
    if(react<from)return
    way.set(0,0,-1).applyQuaternion(root.quaternion).setY(0).normalize()
    const down=touchdowns(f), strong=Math.min(1.5,.45+f.height/5)
    for(let i=0;i<3;i++){
      if(!(from<down[i] && react>=down[i]))continue
      const blow=blows[i]*strong
      this.touched.push({root,blow,height:f.height})
      const c=this.dust[this.next++%clouds]
      c.x=root.position.x;c.y=root.position.y;c.z=root.position.z
      c.wx=way.x*Math.min(9,speed*.25);c.wz=way.z*Math.min(9,speed*.25)
      c.at=time;c.power=blow;c.lot=this.next*.618%1
      if(sparks)for(const x of [-.8,.8]){
        at.set(x,.08,1.2).applyQuaternion(root.quaternion).add(root.position)
        grains(sparks,.03,(i ? 700 : 1700)*Math.min(1.2,blow),at,way,speed*.45,speed*.95,4.2,.95,spark,.08,1.5)
      }
    }
    if(!(dt>0))return
    if(threads && f.turn && react<f.air && (mark.kind==='flip' || mark.kind==='spin')){
      // Two corners smoke, so the car draws a corkscrew where it went.
      for(let i=0;i<2;i++){
        corner.set(i ? .8 : -.8,flightCentre+(i ? .3 : -.2),i ? 1.9 : -1.6).applyQuaternion(root.quaternion).add(root.position)
        threads.to(seen.ends[i],corner.x,corner.y,corner.z,{width:.13,grow:.55,life:1.7,color:soot,heat:react<.35 ? .8 : 0,thick:.75,lot:i*.4+(mark.seed ?? 0)/256},.55)
      }
      if(sparks){
        at.copy(root.position).addScaledVector(up,flightCentre)
        grains(sparks,dt,130*Math.max(0,1-react/f.air),at,way,speed*.5,speed*.9,3.4,.8,spark,Math.max(.2,at.y-this.ground()),1.2)
      }
    }
    // The skid: metal and gravel until it has found its line.
    if(sparks && react>f.air && react<f.length-.25 && speed>6){
      const x=(mark.side ?? 1)*.85
      at.set(x,.06,1.1).applyQuaternion(root.quaternion).add(root.position)
      grains(sparks,dt,260*(1-(react-f.air)/(f.length-f.air)),at,way,speed*.5,speed*.9,1.9,.6,spark,.06,1.1)
    }
  }

  /** The dust, for the lens that draws now. */
  draw(time:number, color:number) {
    const {smoke}=this.layer
    if(!smoke)return
    for(const c of this.dust){
      const age=(time-c.at)/(dustLife*(.6+.5*c.power))
      if(!(age>=0 && age<1))continue
      const open=1-(1-age)**2.4, n=c.power>.5 ? 11 : 6, fade=(1-age)**1.4*Math.min(1,age*14)
      for(let i=0;i<n;i++){
        const a=i*2.39996+c.lot*6.283, r=(.7+.5*((i*.618+c.lot)%1))*(.6+2.9*open)*c.power**.6, late=c.at*0+(time-c.at)
        const drift=(1-Math.exp(-2.2*late))/2.2
        smoke.puff(c.x+Math.cos(a)*r+c.wx*drift,c.y+.18+.85*open*((i*.37+c.lot)%1+.25)*c.power,c.z+Math.sin(a)*r+c.wz*drift,
          (.55+1.5*open)*(.75+.5*((i*.27+c.lot)%1))*c.power**.5,i*5+c.lot*16,a+age*.7,.62*fade,color)
      }
    }
  }
}
